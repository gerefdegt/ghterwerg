use async_trait::async_trait;
use serde_json::Value;
use std::time::Duration;

use crate::traits::{EnrichmentResult, NewEntity, NewRelation, OsintError, OsintProvider};

pub struct WikidataProvider;

#[async_trait]
impl OsintProvider for WikidataProvider {
    fn name(&self) -> &'static str { "wikidata" }

    fn supports(&self, kind: &str) -> bool {
        kind == "person"
    }

    async fn enrich(&self, data: &str) -> Result<EnrichmentResult, OsintError> {
        let query = data.trim();
        if query.is_empty() {
            return Ok(EnrichmentResult::default());
        }

        let client = reqwest::Client::builder()
            .user_agent("OSINT-Graph-Studio/0.1")
            .timeout(Duration::from_secs(15))
            .build()?;

        // Поиск сущностей в Wikidata
        let url = format!(
            "https://www.wikidata.org/w/api.php?action=wbsearchentities&search={}&language=ru&format=json&limit=5",
            urlencoding::encode(query)
        );

        let resp = client.get(&url).send().await?;
        if !resp.status().is_success() {
            return Ok(EnrichmentResult {
                notes: vec![format!("[wikidata] HTTP {}", resp.status())],
                ..Default::default()
            });
        }

        let v: Value = resp.json().await?;
        let mut new_entities = Vec::new();
        let mut new_relations = Vec::new();

        if let Some(arr) = v.get("search").and_then(|x| x.as_array()) {
            for item in arr.iter().take(5) {
                if let Some(label) = item.get("label").and_then(|x| x.as_str()) {
                    let desc = item.get("description").and_then(|x| x.as_str()).unwrap_or("");
                    let id = item.get("id").and_then(|x| x.as_str()).unwrap_or("");

                    new_entities.push(NewEntity {
                        kind: "person".into(),
                        data: format!("{} ({})", label, id),
                        confidence: 0.85,
                    });
                    new_relations.push(NewRelation {
                        from_kind: "person".into(),
                        to_kind: "person".into(),
                        label: "Wikidata".into(),
                    });

                    if !desc.is_empty() {
                        new_entities.push(NewEntity {
                            kind: "note".into(),
                            data: desc.to_string(),
                            confidence: 0.8,
                        });
                        new_relations.push(NewRelation {
                            from_kind: "person".into(),
                            to_kind: "note".into(),
                            label: "описание".into(),
                        });
                    }

                    // Ссылка на Wikidata
                    if !id.is_empty() {
                        new_entities.push(NewEntity {
                            kind: "url".into(),
                            data: format!("https://www.wikidata.org/wiki/{}", id),
                            confidence: 0.9,
                        });
                        new_relations.push(NewRelation {
                            from_kind: "person".into(),
                            to_kind: "url".into(),
                            label: "страница".into(),
                        });
                    }
                }
            }
        }

        if new_entities.is_empty() {
            return Ok(EnrichmentResult {
                notes: vec![format!("[wikidata] «{}» не найдено", query)],
                ..Default::default()
            });
        }

        Ok(EnrichmentResult { new_entities, new_relations, notes: vec![] })
    }
}