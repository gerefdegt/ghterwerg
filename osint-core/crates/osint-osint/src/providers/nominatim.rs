use async_trait::async_trait;
use serde::Deserialize;
use std::time::Duration;

use crate::traits::{EnrichmentResult, NewEntity, NewRelation, OsintError, OsintProvider};

pub struct NominatimProvider;

#[derive(Deserialize)]
struct NominatimHit {
    #[serde(default)]
    display_name: String,
    #[serde(default)]
    lat: String,
    #[serde(default)]
    lon: String,
}

#[async_trait]
impl OsintProvider for NominatimProvider {
    fn name(&self) -> &'static str { "nominatim" }

    fn supports(&self, kind: &str) -> bool {
        matches!(kind, "address" | "location" | "region")
    }

    async fn enrich(&self, data: &str) -> Result<EnrichmentResult, OsintError> {
        if data.trim().is_empty() {
            return Ok(EnrichmentResult::default());
        }

        let client = reqwest::Client::builder()
            // Nominatim требует идентифицирующий User-Agent с контактом.
            .user_agent("OSINT-Graph-Studio/0.1 (contact: user@local)")
            .timeout(Duration::from_secs(15))
            .build()
            .map_err(|e| OsintError::Network(e.to_string()))?;

        let url = format!(
            "https://nominatim.openstreetmap.org/search?format=json&limit=5&q={}",
            urlencoding::encode(data)
        );

        let resp = client.get(&url).send().await
            .map_err(|e| OsintError::Network(e.to_string()))?;

        if !resp.status().is_success() {
            return Ok(EnrichmentResult {
                notes: vec![format!("[nominatim] HTTP {}", resp.status())],
                ..Default::default()
            });
        }

        let hits: Vec<NominatimHit> = resp.json().await.unwrap_or_default();
        if hits.is_empty() {
            return Ok(EnrichmentResult {
                notes: vec![format!("[nominatim] адрес «{}» не найден", data)],
                ..Default::default()
            });
        }

        let mut new_entities = Vec::new();
        let mut new_relations = Vec::new();

        for h in hits.iter().take(3) {
            if h.display_name.is_empty() { continue; }
            new_entities.push(NewEntity {
                kind: "location".into(),
                data: h.display_name.clone(),
                confidence: 0.8,
            });
            new_relations.push(NewRelation {
                from_kind: "address".into(),
                to_kind: "location".into(),
                label: "геокод".into(),
            });

            if !h.lat.is_empty() && !h.lon.is_empty() {
                new_entities.push(NewEntity {
                    kind: "coordinates".into(),
                    data: format!("{}, {}", h.lat, h.lon),
                    confidence: 0.85,
                });
                new_relations.push(NewRelation {
                    from_kind: "location".into(),
                    to_kind: "coordinates".into(),
                    label: "координаты".into(),
                });
            }
        }

        Ok(EnrichmentResult { new_entities, new_relations, notes: vec![] })
    }
}