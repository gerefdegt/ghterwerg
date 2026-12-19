use async_trait::async_trait;
use serde_json::Value;
use std::time::Duration;

use crate::traits::{EnrichmentResult, NewEntity, NewRelation, OsintError, OsintProvider};

pub struct RdapProvider;

#[async_trait]
impl OsintProvider for RdapProvider {
    fn name(&self) -> &'static str { "rdap" }

    fn supports(&self, kind: &str) -> bool {
        matches!(kind, "ip" | "url")
    }

    async fn enrich(&self, data: &str) -> Result<EnrichmentResult, OsintError> {
        let domain = extract_domain(data);
        if domain.is_empty() {
            return Ok(EnrichmentResult::default());
        }

        let client = reqwest::Client::builder()
            .user_agent("OSINT-Graph-Studio/0.1")
            .timeout(Duration::from_secs(15))
            .build()
            .map_err(|e| OsintError::Network(e.to_string()))?;

        let resp = client
            .get(format!("https://rdap.org/domain/{}", domain))
            .header("Accept", "application/rdap+json, application/json")
            .send()
            .await
            .map_err(|e| OsintError::Network(e.to_string()))?;

        if !resp.status().is_success() {
            return Ok(EnrichmentResult {
                notes: vec![format!("[rdap] {} → HTTP {}", domain, resp.status())],
                ..Default::default()
            });
        }

        let v: Value = resp.json().await.map_err(|e| OsintError::Parse(e.to_string()))?;
        let mut new_entities = Vec::new();
        let mut new_relations = Vec::new();

        new_entities.push(NewEntity {
            kind: "url".into(),
            data: domain.clone(),
            confidence: 1.0,
        });

        // Registrant / Admin / Tech — vCard парсинг
        if let Some(arr) = v.get("entities").and_then(|x| x.as_array()) {
            for ent in arr.iter().take(5) {
                let roles: Vec<&str> = ent.get("roles")
                    .and_then(|r| r.as_array())
                    .map(|a| a.iter().filter_map(|v| v.as_str()).collect())
                    .unwrap_or_default();

                if let Some(vcard) = ent.get("vcardArray")
                    .and_then(|v| v.as_array())
                    .and_then(|a| a.get(1))
                {
                    if let Some(props) = vcard.as_array() {
                        for p in props {
                            if let Some(tuple) = p.as_array() {
                                if tuple.first().and_then(|v| v.as_str()) == Some("fn") {
                                    if let Some(name) = tuple.get(3).and_then(|v| v.as_str()) {
                                        if !name.trim().is_empty() {
                                            let label = if roles.contains(&"registrant") {
                                                format!("Registrant: {}", name)
                                            } else if roles.contains(&"administrative") {
                                                format!("Admin: {}", name)
                                            } else if roles.contains(&"technical") {
                                                format!("Tech: {}", name)
                                            } else {
                                                name.to_string()
                                            };
                                            new_entities.push(NewEntity {
                                                kind: "company".into(),
                                                data: label,
                                                confidence: 0.9,
                                            });
                                            new_relations.push(NewRelation {
                                                from_kind: "url".into(),
                                                to_kind: "company".into(),
                                                label: roles.first().copied().unwrap_or("owner").into(),
                                            });
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // Nameservers
        if let Some(arr) = v.get("nameservers").and_then(|x| x.as_array()) {
            for ns in arr.iter().take(4) {
                if let Some(ldh) = ns.get("ldhName").and_then(|v| v.as_str()) {
                    new_entities.push(NewEntity {
                        kind: "url".into(),
                        data: ldh.to_string(),
                        confidence: 0.85,
                    });
                    new_relations.push(NewRelation {
                        from_kind: "url".into(),
                        to_kind: "url".into(),
                        label: "NS".into(),
                    });
                }
            }
        }

        // Events (registration, expiration)
        if let Some(arr) = v.get("events").and_then(|x| x.as_array()) {
            for ev in arr.iter().take(4) {
                let action = ev.get("eventAction").and_then(|v| v.as_str()).unwrap_or("");
                let date   = ev.get("eventDate").and_then(|v| v.as_str()).unwrap_or("");
                if !action.is_empty() && !date.is_empty() {
                    new_entities.push(NewEntity {
                        kind: "event".into(),
                        data: format!("{}: {}", action, date),
                        confidence: 0.9,
                    });
                    new_relations.push(NewRelation {
                        from_kind: "url".into(),
                        to_kind: "event".into(),
                        label: action.into(),
                    });
                }
            }
        }

        Ok(EnrichmentResult { new_entities, new_relations, notes: vec![] })
    }
}

fn extract_domain(input: &str) -> String {
    let s = input.trim().trim_start_matches("http://").trim_start_matches("https://");
    let s = s.split('/').next().unwrap_or(s);
    let s = s.split('?').next().unwrap_or(s);
    let s = s.trim_start_matches("www.");
    s.to_lowercase()
}