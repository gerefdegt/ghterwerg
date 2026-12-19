use async_trait::async_trait;
use md5::{Digest, Md5};
use serde_json::Value;
use std::time::Duration;

use crate::traits::{EnrichmentResult, NewEntity, NewRelation, OsintError, OsintProvider};

pub struct GravatarProvider;

#[async_trait]
impl OsintProvider for GravatarProvider {
    fn name(&self) -> &'static str { "gravatar" }

    fn supports(&self, kind: &str) -> bool {
        kind == "email"
    }

    async fn enrich(&self, data: &str) -> Result<EnrichmentResult, OsintError> {
        let email = data.trim().to_lowercase();

        // Gravatar использует MD5 от нормализованного email
        let mut hasher = Md5::new();
        hasher.update(email.as_bytes());
        let hash = hex::encode(hasher.finalize());

        let client = reqwest::Client::builder()
            .user_agent("OSINT-Graph-Studio/0.1")
            .timeout(Duration::from_secs(15))
            .build()?;

        let url = format!("https://gravatar.com/{}.json", hash);
        let resp = client.get(&url).send().await?;

        if !resp.status().is_success() {
            return Ok(EnrichmentResult {
                notes: vec![format!("[gravatar] профиль для «{}» не найден", data)],
                ..Default::default()
            });
        }

        let v: Value = resp.json().await?;
        let entry = v.get("entry").and_then(|e| e.as_array()).and_then(|a| a.first());
        let entry = match entry {
            Some(e) => e,
            None => {
                return Ok(EnrichmentResult {
                    notes: vec!["[gravatar] профиль пустой".into()],
                    ..Default::default()
                });
            }
        };

        let mut new_entities = Vec::new();
        let mut new_relations = Vec::new();

        if let Some(name) = entry.get("displayName").and_then(|x| x.as_str()) {
            if !name.is_empty() {
                new_entities.push(NewEntity {
                    kind: "person".into(),
                    data: name.to_string(),
                    confidence: 0.9,
                });
                new_relations.push(NewRelation {
                    from_kind: "email".into(),
                    to_kind: "person".into(),
                    label: "владелец".into(),
                });
            }
        }

        if let Some(about) = entry.get("aboutMe").and_then(|x| x.as_str()) {
            if !about.is_empty() {
                new_entities.push(NewEntity {
                    kind: "note".into(),
                    data: format!("About: {}", about),
                    confidence: 0.85,
                });
                new_relations.push(NewRelation {
                    from_kind: "person".into(),
                    to_kind: "note".into(),
                    label: "bio".into(),
                });
            }
        }

        if let Some(urls) = entry.get("urls").and_then(|x| x.as_array()) {
            for u in urls.iter().take(5) {
                if let Some(link) = u.get("value").and_then(|x| x.as_str()) {
                    new_entities.push(NewEntity {
                        kind: "url".into(),
                        data: link.to_string(),
                        confidence: 0.85,
                    });
                    new_relations.push(NewRelation {
                        from_kind: "person".into(),
                        to_kind: "url".into(),
                        label: "ссылка".into(),
                    });
                }
            }
        }

        if let Some(photo) = entry.get("thumbnailUrl").and_then(|x| x.as_str()) {
            new_entities.push(NewEntity {
                kind: "image".into(),
                data: photo.to_string(),
                confidence: 0.9,
            });
            new_relations.push(NewRelation {
                from_kind: "person".into(),
                to_kind: "image".into(),
                label: "аватар".into(),
            });
        }

        Ok(EnrichmentResult { new_entities, new_relations, notes: vec![] })
    }
}