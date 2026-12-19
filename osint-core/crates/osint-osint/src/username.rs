use crate::traits::*;
use reqwest::Client;
use std::time::Duration;

pub struct UsernameProvider;

const SITES: &[(&str, &str)] = &[
    ("GitHub",    "https://github.com/{}"),
    ("Twitter",   "https://twitter.com/{}"),
    ("Instagram", "https://www.instagram.com/{}"),
    ("VK",        "https://vk.com/{}"),
    ("Telegram",  "https://t.me/{}"),
    ("Reddit",    "https://www.reddit.com/user/{}"),
    ("TikTok",    "https://www.tiktok.com/@{}"),
    ("Twitch",    "https://www.twitch.tv/{}"),
    ("Pinterest", "https://www.pinterest.com/{}"),
    ("YouTube",   "https://www.youtube.com/@{}"),
];

#[async_trait::async_trait]
impl OsintProvider for UsernameProvider {
    fn name(&self) -> &'static str { "Username" }

    fn supports(&self, kind: &str) -> bool {
        kind == "username"
    }

    async fn enrich(&self, data: &str) -> Result<EnrichmentResult, OsintError> {
        let user = data.trim().trim_start_matches('@');
        if user.is_empty() {
            return Err(OsintError::Parse("Пустой никнейм".into()));
        }

        let client = Client::builder()
            .timeout(Duration::from_secs(6))
            .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) OSINT-Graph-Studio")
            .build()?;

        let mut new_entities = Vec::new();
        let mut found_names = Vec::new();

        for (name, tpl) in SITES {
            let url = tpl.replace("{}", user);
            if let Ok(resp) = client.get(&url).send().await {
                if resp.status().is_success() {
                    new_entities.push(NewEntity {
                        kind: "social".to_string(),
                        data: format!("{}: {}", name, url),
                        confidence: 0.7,
                    });
                    found_names.push(*name);
                }
            }
        }

        if new_entities.is_empty() {
            return Err(OsintError::NotFound);
        }

        Ok(EnrichmentResult {
            new_entities,
            new_relations: vec![],
            notes: vec![format!("Найден в {} сервисах: {}", found_names.len(), found_names.join(", "))],
        })
    }
}