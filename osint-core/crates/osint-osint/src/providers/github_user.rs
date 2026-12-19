use async_trait::async_trait;
use serde_json::Value;
use std::time::Duration;

use crate::traits::{EnrichmentResult, NewEntity, NewRelation, OsintError, OsintProvider};

pub struct GithubUserProvider;

#[async_trait]
impl OsintProvider for GithubUserProvider {
    fn name(&self) -> &'static str { "github_user" }

    fn supports(&self, kind: &str) -> bool {
        kind == "username"
    }

    async fn enrich(&self, data: &str) -> Result<EnrichmentResult, OsintError> {
        let username = data.trim().trim_start_matches('@');
        if username.is_empty() {
            return Ok(EnrichmentResult::default());
        }

        let client = reqwest::Client::builder()
            // GitHub API требует User-Agent
            .user_agent("OSINT-Graph-Studio/0.1")
            .timeout(Duration::from_secs(15))
            .build()?;

        let resp = client
            .get(format!("https://api.github.com/users/{}", username))
            .send()
            .await?;

        if resp.status() == reqwest::StatusCode::NOT_FOUND {
            return Ok(EnrichmentResult {
                notes: vec![format!("[github] пользователь «{}» не найден", username)],
                ..Default::default()
            });
        }
        if !resp.status().is_success() {
            return Ok(EnrichmentResult {
                notes: vec![format!("[github] HTTP {}", resp.status())],
                ..Default::default()
            });
        }

        let v: Value = resp.json().await?;
        let mut new_entities = Vec::new();
        let mut new_relations = Vec::new();

        if let Some(name) = v.get("name").and_then(|x| x.as_str()) {
            if !name.is_empty() {
                new_entities.push(NewEntity {
                    kind: "person".into(),
                    data: name.to_string(),
                    confidence: 0.9,
                });
                new_relations.push(NewRelation {
                    from_kind: "username".into(),
                    to_kind: "person".into(),
                    label: "ФИО".into(),
                });
            }
        }

        if let Some(bio) = v.get("bio").and_then(|x| x.as_str()) {
            if !bio.is_empty() {
                new_entities.push(NewEntity {
                    kind: "note".into(),
                    data: format!("Bio: {}", bio),
                    confidence: 0.85,
                });
                new_relations.push(NewRelation {
                    from_kind: "username".into(),
                    to_kind: "note".into(),
                    label: "описание".into(),
                });
            }
        }

        if let Some(company) = v.get("company").and_then(|x| x.as_str()) {
            if !company.is_empty() {
                new_entities.push(NewEntity {
                    kind: "company".into(),
                    data: company.to_string(),
                    confidence: 0.85,
                });
                new_relations.push(NewRelation {
                    from_kind: "username".into(),
                    to_kind: "company".into(),
                    label: "работает в".into(),
                });
            }
        }

        if let Some(loc) = v.get("location").and_then(|x| x.as_str()) {
            if !loc.is_empty() {
                new_entities.push(NewEntity {
                    kind: "location".into(),
                    data: loc.to_string(),
                    confidence: 0.8,
                });
                new_relations.push(NewRelation {
                    from_kind: "username".into(),
                    to_kind: "location".into(),
                    label: "локация".into(),
                });
            }
        }

        if let Some(blog) = v.get("blog").and_then(|x| x.as_str()) {
            if !blog.is_empty() {
                new_entities.push(NewEntity {
                    kind: "url".into(),
                    data: blog.to_string(),
                    confidence: 0.85,
                });
                new_relations.push(NewRelation {
                    from_kind: "username".into(),
                    to_kind: "url".into(),
                    label: "сайт".into(),
                });
            }
        }

        if let Some(email) = v.get("email").and_then(|x| x.as_str()) {
            if !email.is_empty() {
                new_entities.push(NewEntity {
                    kind: "email".into(),
                    data: email.to_string(),
                    confidence: 0.9,
                });
                new_relations.push(NewRelation {
                    from_kind: "username".into(),
                    to_kind: "email".into(),
                    label: "email".into(),
                });
            }
        }

        // Аватар
        if let Some(avatar) = v.get("avatar_url").and_then(|x| x.as_str()) {
            new_entities.push(NewEntity {
                kind: "image".into(),
                data: avatar.to_string(),
                confidence: 0.9,
            });
            new_relations.push(NewRelation {
                from_kind: "username".into(),
                to_kind: "image".into(),
                label: "аватар".into(),
            });
        }

        // Дата регистрации
        if let Some(created) = v.get("created_at").and_then(|x| x.as_str()) {
            new_entities.push(NewEntity {
                kind: "event".into(),
                data: format!("GitHub создан: {}", created),
                confidence: 0.9,
            });
            new_relations.push(NewRelation {
                from_kind: "username".into(),
                to_kind: "event".into(),
                label: "регистрация".into(),
            });
        }

        Ok(EnrichmentResult { new_entities, new_relations, notes: vec![] })
    }
}