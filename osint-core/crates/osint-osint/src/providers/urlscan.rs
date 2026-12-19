use async_trait::async_trait;
use serde_json::Value;
use std::time::Duration;

use crate::traits::{EnrichmentResult, NewEntity, NewRelation, OsintError, OsintProvider};

pub struct UrlscanProvider;

#[async_trait]
impl OsintProvider for UrlscanProvider {
    fn name(&self) -> &'static str { "urlscan" }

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
            .timeout(Duration::from_secs(20))
            .build()?;

        // Публичный поиск: /api/v1/search/?q=domain:example.com
        let url = format!(
            "https://urlscan.io/api/v1/search/?q=domain%3A{}&size=10",
            urlencoding::encode(&domain)
        );

        let resp = client.get(&url).send().await?;
        if !resp.status().is_success() {
            return Ok(EnrichmentResult {
                notes: vec![format!("[urlscan] HTTP {}", resp.status())],
                ..Default::default()
            });
        }

        let v: Value = resp.json().await?;
        let mut new_entities = Vec::new();
        let mut new_relations = Vec::new();

        if let Some(results) = v.get("results").and_then(|x| x.as_array()) {
            for r in results.iter().take(10) {
                // IP страницы
                if let Some(ip) = r.get("page").and_then(|p| p.get("ip")).and_then(|x| x.as_str()) {
                    new_entities.push(NewEntity {
                        kind: "ip".into(),
                        data: ip.to_string(),
                        confidence: 0.9,
                    });
                    new_relations.push(NewRelation {
                        from_kind: "url".into(),
                        to_kind: "ip".into(),
                        label: "размещён на".into(),
                    });
                }
                // ASN / сервер
                if let Some(asn) = r.get("page").and_then(|p| p.get("asnname")).and_then(|x| x.as_str()) {
                    new_entities.push(NewEntity {
                        kind: "company".into(),
                        data: asn.to_string(),
                        confidence: 0.85,
                    });
                    new_relations.push(NewRelation {
                        from_kind: "ip".into(),
                        to_kind: "company".into(),
                        label: "ASN".into(),
                    });
                }
                // Скриншот
                if let Some(shot) = r.get("screenshot").and_then(|x| x.as_str()) {
                    if !shot.is_empty() {
                        new_entities.push(NewEntity {
                            kind: "image".into(),
                            data: shot.to_string(),
                            confidence: 0.85,
                        });
                        new_relations.push(NewRelation {
                            from_kind: "url".into(),
                            to_kind: "image".into(),
                            label: "скриншот".into(),
                        });
                    }
                }
            }
        }

        if new_entities.is_empty() {
            return Ok(EnrichmentResult {
                notes: vec![format!("[urlscan] сканов для «{}» не найдено", domain)],
                ..Default::default()
            });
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