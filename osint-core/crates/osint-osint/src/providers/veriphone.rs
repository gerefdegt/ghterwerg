use async_trait::async_trait;
use serde_json::Value;
use std::time::Duration;

use crate::traits::{EnrichmentResult, NewEntity, NewRelation, OsintError, OsintProvider};

pub struct VeriphoneProvider;

#[async_trait]
impl OsintProvider for VeriphoneProvider {
    fn name(&self) -> &'static str { "veriphone" }

    fn supports(&self, kind: &str) -> bool {
        kind == "phone"
    }

    async fn enrich(&self, data: &str) -> Result<EnrichmentResult, OsintError> {
        let api_key = std::env::var("VERIPHONE_API_KEY").unwrap_or_default();
        if api_key.is_empty() {
            return Ok(EnrichmentResult {
                notes: vec!["[veriphone] Не задан VERIPHONE_API_KEY".into()],
                ..Default::default()
            });
        }

        let client = reqwest::Client::builder()
            .user_agent("OSINT-Graph-Studio/0.1")
            .timeout(Duration::from_secs(15))
            .build()?;

        let url = format!(
            "https://api.veriphone.io/v3/verify?phone={}&key={}",
            urlencoding::encode(data),
            urlencoding::encode(&api_key)
        );

        let resp = client.get(&url).send().await?;
        if !resp.status().is_success() {
            return Ok(EnrichmentResult {
                notes: vec![format!("[veriphone] HTTP {}", resp.status())],
                ..Default::default()
            });
        }

        let v: Value = resp.json().await?;
        let status = v.get("status").and_then(|x| x.as_str()).unwrap_or("");
        if status != "success" {
            let msg = v.get("message").and_then(|x| x.as_str()).unwrap_or("неизвестная ошибка");
            return Ok(EnrichmentResult {
                notes: vec![format!("[veriphone] {}", msg)],
                ..Default::default()
            });
        }

        let mut new_entities = Vec::new();
        let mut new_relations = Vec::new();

        let valid = v.get("phone_valid").and_then(|x| x.as_bool()).unwrap_or(false);

        // Оператор
        if let Some(carrier) = v.get("carrier").and_then(|x| x.as_str()) {
            if !carrier.is_empty() {
                new_entities.push(NewEntity {
                    kind: "company".into(),
                    data: carrier.to_string(),
                    confidence: 0.95,
                });
                new_relations.push(NewRelation {
                    from_kind: "phone".into(),
                    to_kind: "company".into(),
                    label: "оператор (Veriphone)".into(),
                });
            }
        }

        // Тип линии
        if let Some(pt) = v.get("phone_type").and_then(|x| x.as_str()) {
            if !pt.is_empty() {
                new_entities.push(NewEntity {
                    kind: "note".into(),
                    data: format!("Тип (Veriphone): {} · valid: {}", pt, valid),
                    confidence: 0.9,
                });
                new_relations.push(NewRelation {
                    from_kind: "phone".into(),
                    to_kind: "note".into(),
                    label: "тип".into(),
                });
            }
        }

        // Регион
        if let Some(region) = v.get("phone_region").and_then(|x| x.as_str()) {
            if !region.is_empty() {
                new_entities.push(NewEntity {
                    kind: "location".into(),
                    data: region.to_string(),
                    confidence: 0.85,
                });
                new_relations.push(NewRelation {
                    from_kind: "phone".into(),
                    to_kind: "location".into(),
                    label: "регион".into(),
                });
            }
        }

        // Страна
        if let Some(country) = v.get("country").and_then(|x| x.as_str()) {
            if !country.is_empty() {
                new_entities.push(NewEntity {
                    kind: "region".into(),
                    data: country.to_string(),
                    confidence: 0.9,
                });
                new_relations.push(NewRelation {
                    from_kind: "phone".into(),
                    to_kind: "region".into(),
                    label: "страна".into(),
                });
            }
        }

        Ok(EnrichmentResult { new_entities, new_relations, notes: vec![] })
    }
}