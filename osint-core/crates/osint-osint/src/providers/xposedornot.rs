use async_trait::async_trait;
use serde_json::Value;
use std::time::Duration;

use crate::traits::{EnrichmentResult, NewEntity, NewRelation, OsintError, OsintProvider};

pub struct XposedOrNotProvider;

#[async_trait]
impl OsintProvider for XposedOrNotProvider {
    fn name(&self) -> &'static str { "xposedornot" }

    fn supports(&self, kind: &str) -> bool {
        kind == "email"
    }

    async fn enrich(&self, data: &str) -> Result<EnrichmentResult, OsintError> {
        let client = reqwest::Client::builder()
            .user_agent("OSINT-Graph-Studio/0.1")
            .timeout(Duration::from_secs(15))
            .build()?;

        let url = format!(
            "https://api.xposedornot.com/v1/check-email/{}",
            urlencoding::encode(data)
        );

        let resp = client.get(&url).send().await?;
        if resp.status() == reqwest::StatusCode::NOT_FOUND {
            return Ok(EnrichmentResult {
                notes: vec![format!("[xposedornot] email «{}» не найден в утечках", data)],
                ..Default::default()
            });
        }
        if !resp.status().is_success() {
            return Ok(EnrichmentResult {
                notes: vec![format!("[xposedornot] HTTP {}", resp.status())],
                ..Default::default()
            });
        }

        let v: Value = resp.json().await?;
        let mut new_entities = Vec::new();
        let mut new_relations = Vec::new();

        // API отдаёт { "breaches": [ "Adobe", "LinkedIn", ... ] }
        if let Some(arr) = v.get("breaches").and_then(|x| x.as_array()) {
            for breach in arr.iter().take(20) {
                if let Some(name) = breach.as_str() {
                    new_entities.push(NewEntity {
                        kind: "event".into(),
                        data: format!("Утечка: {}", name),
                        confidence: 0.9,
                    });
                    new_relations.push(NewRelation {
                        from_kind: "email".into(),
                        to_kind: "event".into(),
                        label: "утечка".into(),
                    });
                }
            }
        }

        if new_entities.is_empty() {
            return Ok(EnrichmentResult {
                notes: vec![format!("[xposedornot] утечек для «{}» не найдено", data)],
                ..Default::default()
            });
        }

        Ok(EnrichmentResult { new_entities, new_relations, notes: vec![] })
    }
}