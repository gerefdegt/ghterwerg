use async_trait::async_trait;
use serde_json::Value;
use std::time::Duration;

use crate::traits::{EnrichmentResult, NewEntity, NewRelation, OsintError, OsintProvider};

pub struct AbstractApiProvider;

#[async_trait]
impl OsintProvider for AbstractApiProvider {
    fn name(&self) -> &'static str { "abstract_api" }

    fn supports(&self, kind: &str) -> bool {
        kind == "phone"
    }

    async fn enrich(&self, data: &str) -> Result<EnrichmentResult, OsintError> {
        let api_key = std::env::var("b5e3af238b56417ebab92b4d328564eb").unwrap_or_default();
        if api_key.is_empty() {
            return Ok(EnrichmentResult {
                notes: vec!["[abstract_api] API-ключ не задан. Установите ABSTRACT_API_KEY.".into()],
                ..Default::default()
            });
        }

        let client = reqwest::Client::builder()
            .user_agent("OSINT-Graph-Studio/0.1")
            .timeout(Duration::from_secs(15))
            .build()?;

        let url = format!(
            "https://phonevalidation.abstractapi.com/v1/?api_key={}&phone={}",
            api_key,
            urlencoding::encode(data)
        );

        let resp = client.get(&url).send().await?;
        if !resp.status().is_success() {
            return Ok(EnrichmentResult {
                notes: vec![format!("[abstract_api] HTTP {}", resp.status())],
                ..Default::default()
            });
        }

        let v: Value = resp.json().await?;

        if !v.get("valid").and_then(|b| b.as_bool()).unwrap_or(false) {
            return Ok(EnrichmentResult {
                notes: vec![format!("[abstract_api] номер «{}» невалиден", data)],
                ..Default::default()
            });
        }

        let mut new_entities = Vec::new();
        let mut new_relations = Vec::new();

        // Оператор
        if let Some(carrier) = v.get("carrier").and_then(|x| x.as_str()) {
            if !carrier.is_empty() {
                new_entities.push(NewEntity {
                    kind: "company".into(),
                    data: carrier.to_string(),
                    confidence: 0.9,
                });
                new_relations.push(NewRelation {
                    from_kind: "phone".into(),
                    to_kind: "company".into(),
                    label: "оператор".into(),
                });
            }
        }

        // Локация
        if let Some(loc) = v.get("location").and_then(|x| x.as_str()) {
            if !loc.is_empty() {
                new_entities.push(NewEntity {
                    kind: "location".into(),
                    data: loc.to_string(),
                    confidence: 0.85,
                });
                new_relations.push(NewRelation {
                    from_kind: "phone".into(),
                    to_kind: "location".into(),
                    label: "регион".into(),
                });
            }
        }

        // Тип линии
        if let Some(line_type) = v.get("line_type").and_then(|x| x.as_str()) {
            new_entities.push(NewEntity {
                kind: "note".into(),
                data: format!("Тип линии: {}", line_type),
                confidence: 0.9,
            });
            new_relations.push(NewRelation {
                from_kind: "phone".into(),
                to_kind: "note".into(),
                label: "тип".into(),
            });
        }

        // Риск
        if let Some(risk) = v.get("risk_score").and_then(|x| x.as_f64()) {
            if risk > 0.5 {
                new_entities.push(NewEntity {
                    kind: "note".into(),
                    data: format!("Риск: {:.0}%", risk * 100.0),
                    confidence: 0.85,
                });
                new_relations.push(NewRelation {
                    from_kind: "phone".into(),
                    to_kind: "note".into(),
                    label: "риск".into(),
                });
            }
        }

        Ok(EnrichmentResult { new_entities, new_relations, notes: vec![] })
    }
}