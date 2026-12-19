use async_trait::async_trait;
use serde_json::Value;
use std::time::Duration;

use crate::traits::{EnrichmentResult, NewEntity, NewRelation, OsintError, OsintProvider};

pub struct WaybackProvider;

#[async_trait]
impl OsintProvider for WaybackProvider {
    fn name(&self) -> &'static str { "wayback" }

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

        // Проверка доступности в архиве
        let url = format!(
            "https://archive.org/wayback/available?url={}",
            urlencoding::encode(&domain)
        );

        let resp = client.get(&url).send().await?;
        if !resp.status().is_success() {
            return Ok(EnrichmentResult {
                notes: vec![format!("[wayback] HTTP {}", resp.status())],
                ..Default::default()
            });
        }

        let v: Value = resp.json().await?;
        let mut new_entities = Vec::new();
        let mut new_relations = Vec::new();

        if let Some(snapshot) = v.get("archived_snapshots").and_then(|x| x.get("closest")) {
            if let Some(snap_url) = snapshot.get("url").and_then(|x| x.as_str()) {
                new_entities.push(NewEntity {
                    kind: "url".into(),
                    data: snap_url.to_string(),
                    confidence: 0.9,
                });
                new_relations.push(NewRelation {
                    from_kind: "url".into(),
                    to_kind: "url".into(),
                    label: "архив".into(),
                });
            }
            if let Some(timestamp) = snapshot.get("timestamp").and_then(|x| x.as_str()) {
                new_entities.push(NewEntity {
                    kind: "event".into(),
                    data: format!("Снимок Wayback: {}", timestamp),
                    confidence: 0.9,
                });
                new_relations.push(NewRelation {
                    from_kind: "url".into(),
                    to_kind: "event".into(),
                    label: "архивирование".into(),
                });
            }
        } else {
            return Ok(EnrichmentResult {
                notes: vec![format!("[wayback] снимков для «{}» нет", domain)],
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