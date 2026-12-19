use crate::traits::*;
use reqwest::Client;
use std::time::Duration;
use md5::{Md5, Digest};

pub struct EmailProvider;

#[async_trait::async_trait]
impl OsintProvider for EmailProvider {
    fn name(&self) -> &'static str { "Email" }

    fn supports(&self, kind: &str) -> bool {
        kind == "email"
    }

    async fn enrich(&self, data: &str) -> Result<EnrichmentResult, OsintError> {
        let email = data.trim().to_lowercase();
        if !email.contains('@') {
            return Err(OsintError::Parse("Нет символа @ в email".into()));
        }

        let client = Client::builder()
            .timeout(Duration::from_secs(8))
            .user_agent("OSINT-Graph-Studio/0.1")
            .build()?;

        let mut notes = Vec::new();
        let mut new_entities = Vec::new();

        // 1. Проверка утечек через XposedOrNot (бесплатный API)
        let url = format!("https://api.xposedornot.com/v1/check-email/{}", email);
        if let Ok(resp) = client.get(&url).send().await {
            if resp.status().is_success() {
                if let Ok(json) = resp.json::<serde_json::Value>().await {
                    if let Some(breaches) = json.get("breaches").and_then(|v| v.as_array()) {
                        let flat: Vec<String> = breaches
                            .iter()
                            .flat_map(|v| v.as_array().cloned().unwrap_or_default())
                            .filter_map(|v| v.as_str().map(String::from))
                            .collect();
                        if !flat.is_empty() {
                            notes.push(format!("Найден в утечках ({}): {}", flat.len(), flat.join(", ")));
                        } else {
                            notes.push("В публичных утечках не найден".to_string());
                        }
                    }
                }
            }
        }

        // 2. Домен email — отдельным узлом
        if let Some(domain) = email.split('@').nth(1) {
            notes.push(format!("Домен: {}", domain));
            new_entities.push(NewEntity {
                kind: "ip".to_string(),
                data: domain.to_string(),
                confidence: 0.9,
            });
        }

        // 3. Gravatar
        let mut hasher = Md5::new();
        hasher.update(email.as_bytes());
        let hash = format!("{:x}", hasher.finalize());
        notes.push(format!("Gravatar: https://www.gravatar.com/avatar/{}", hash));

        Ok(EnrichmentResult {
            new_entities,
            new_relations: vec![],
            notes,
        })
    }
}