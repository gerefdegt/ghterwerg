use async_trait::async_trait;
use serde_json::Value;
use std::time::Duration;

use crate::traits::{EnrichmentResult, NewEntity, NewRelation, OsintError, OsintProvider};

pub struct IpqsProvider;

#[async_trait]
impl OsintProvider for IpqsProvider {
    fn name(&self) -> &'static str { "ipqs" }

    fn supports(&self, kind: &str) -> bool {
        kind == "phone"
    }

    async fn enrich(&self, data: &str) -> Result<EnrichmentResult, OsintError> {
        let api_key = std::env::var("IPQS_API_KEY").unwrap_or_default();
        if api_key.is_empty() {
            return Ok(EnrichmentResult {
                notes: vec!["[ipqs] Не задан IPQS_API_KEY".into()],
                ..Default::default()
            });
        }

        let client = reqwest::Client::builder()
            .user_agent("OSINT-Graph-Studio/0.1")
            .timeout(Duration::from_secs(15))
            .build()?;

        let url = format!(
            "https://ipqualityscore.com/api/json/phone/{}?phone={}&strictness=0",
            api_key,
            urlencoding::encode(data)
        );

        let resp = client.get(&url).send().await?;
        if !resp.status().is_success() {
            return Ok(EnrichmentResult {
                notes: vec![format!("[ipqs] HTTP {}", resp.status())],
                ..Default::default()
            });
        }

        let v: Value = resp.json().await?;
        let mut new_entities = Vec::new();
        let mut new_relations = Vec::new();

        // Оператор
        if let Some(carrier) = v.get("carrier").and_then(|x| x.as_str()) {
            if !carrier.is_empty() && carrier != "N/A" {
                new_entities.push(NewEntity {
                    kind: "company".into(),
                    data: carrier.to_string(),
                    confidence: 0.95,
                });
                new_relations.push(NewRelation {
                    from_kind: "phone".into(),
                    to_kind: "company".into(),
                    label: "оператор (IPQS)".into(),
                });
            }
        }

        // Тип линии
        if let Some(lt) = v.get("line_type").and_then(|x| x.as_str()) {
            if !lt.is_empty() && lt != "N/A" {
                new_entities.push(NewEntity {
                    kind: "note".into(),
                    data: format!("Тип линии (IPQS): {}", lt),
                    confidence: 0.9,
                });
                new_relations.push(NewRelation {
                    from_kind: "phone".into(),
                    to_kind: "note".into(),
                    label: "тип".into(),
                });
            }
        }

        // Гео
        let country = v.get("country").and_then(|x| x.as_str()).unwrap_or("");
        let region  = v.get("region").and_then(|x| x.as_str()).unwrap_or("");
        let city    = v.get("city").and_then(|x| x.as_str()).unwrap_or("");
        let geo_parts: Vec<&str> = [city, region, country].iter()
            .filter(|s| !s.is_empty() && **s != "N/A")
            .copied().collect();
        if !geo_parts.is_empty() {
            new_entities.push(NewEntity {
                kind: "location".into(),
                data: geo_parts.join(", "),
                confidence: 0.9,
            });
            new_relations.push(NewRelation {
                from_kind: "phone".into(),
                to_kind: "location".into(),
                label: "регион (IPQS)".into(),
            });
        }

        // Флаги риска — одним узлом note
        let fraud = v.get("fraud_score").and_then(|x| x.as_i64()).unwrap_or(0);
        let voip  = v.get("VOIP").and_then(|x| x.as_bool()).unwrap_or(false);
        let prepaid = v.get("prepaid").and_then(|x| x.as_bool()).unwrap_or(false);
        let risky = v.get("risky").and_then(|x| x.as_bool()).unwrap_or(false);
        let active = v.get("active").and_then(|x| x.as_bool());

        let mut flags = Vec::new();
        if voip    { flags.push("VOIP"); }
        if prepaid { flags.push("Prepaid"); }
        if risky   { flags.push("Risky"); }
        if let Some(a) = active {
            flags.push(if a { "Active" } else { "Inactive" });
        }

        if !flags.is_empty() || fraud > 0 {
            let mut txt = String::new();
            if fraud > 0 { txt.push_str(&format!("Fraud score: {}/100", fraud)); }
            if !flags.is_empty() {
                if !txt.is_empty() { txt.push_str(" · "); }
                txt.push_str(&flags.join(", "));
            }
            new_entities.push(NewEntity {
                kind: "note".into(),
                data: format!("Риск (IPQS): {}", txt),
                confidence: 0.9,
            });
            new_relations.push(NewRelation {
                from_kind: "phone".into(),
                to_kind: "note".into(),
                label: "риск".into(),
            });
        }

        Ok(EnrichmentResult { new_entities, new_relations, notes: vec![] })
    }
}