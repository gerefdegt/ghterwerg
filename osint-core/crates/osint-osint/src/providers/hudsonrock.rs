use async_trait::async_trait;
use serde_json::Value;
use std::time::Duration;

use crate::traits::{EnrichmentResult, NewEntity, NewRelation, OsintError, OsintProvider};

pub struct HudsonRockProvider;

#[async_trait]
impl OsintProvider for HudsonRockProvider {
    fn name(&self) -> &'static str { "hudsonrock" }

    fn supports(&self, kind: &str) -> bool {
        kind == "email"
    }

    async fn enrich(&self, data: &str) -> Result<EnrichmentResult, OsintError> {
        let client = reqwest::Client::builder()
            .user_agent("OSINT-Graph-Studio/0.1")
            .timeout(Duration::from_secs(15))
            .build()?;

        let url = format!(
            "https://cavalier.hudsonrock.com/api/json/v2/osint-tools/search-by-email?email={}",
            urlencoding::encode(data)
        );

        let resp = client.get(&url).send().await?;
        if !resp.status().is_success() {
            return Ok(EnrichmentResult {
                notes: vec![format!("[hudsonrock] HTTP {}", resp.status())],
                ..Default::default()
            });
        }

        let v: Value = resp.json().await?;

        // Проверяем сообщение об отсутствии
        if let Some(msg) = v.get("message").and_then(|m| m.as_str()) {
            if msg.to_lowercase().contains("no results") {
                return Ok(EnrichmentResult {
                    notes: vec![format!("[hudsonrock] email «{}» не найден в утечках", data)],
                    ..Default::default()
                });
            }
        }

        let mut new_entities = Vec::new();
        let mut new_relations = Vec::new();

        // Stealers — заражённые машины
        if let Some(arr) = v.get("stealers").and_then(|x| x.as_array()) {
            for s in arr.iter().take(10) {
                if let Some(machine) = s.get("computer_name").and_then(|x| x.as_str()) {
                    if !machine.is_empty() {
                        new_entities.push(NewEntity {
                            kind: "device".into(),
                            data: machine.to_string(),
                            confidence: 0.9,
                        });
                        new_relations.push(NewRelation {
                            from_kind: "email".into(),
                            to_kind: "device".into(),
                            label: "заражён (stealer)".into(),
                        });
                    }
                }

                if let Some(date) = s.get("date_compromised").and_then(|x| x.as_str()) {
                    new_entities.push(NewEntity {
                        kind: "event".into(),
                        data: format!("Компрометация: {}", date),
                        confidence: 0.9,
                    });
                    new_relations.push(NewRelation {
                        from_kind: "email".into(),
                        to_kind: "event".into(),
                        label: "дата".into(),
                    });
                }

                if let Some(av) = s.get("operating_system").and_then(|x| x.as_str()) {
                    if !av.is_empty() {
                        new_entities.push(NewEntity {
                            kind: "note".into(),
                            data: format!("OS: {}", av),
                            confidence: 0.85,
                        });
                        new_relations.push(NewRelation {
                            from_kind: "device".into(),
                            to_kind: "note".into(),
                            label: "ОС".into(),
                        });
                    }
                }
            }
        }

        // Employees — корпоративные утечки
        if let Some(arr) = v.get("employees").and_then(|x| x.as_array()) {
            for e in arr.iter().take(5) {
                if let Some(company) = e.get("company_name").and_then(|x| x.as_str()) {
                    if !company.is_empty() {
                        new_entities.push(NewEntity {
                            kind: "company".into(),
                            data: company.to_string(),
                            confidence: 0.9,
                        });
                        new_relations.push(NewRelation {
                            from_kind: "email".into(),
                            to_kind: "company".into(),
                            label: "работал (утечка)".into(),
                        });
                    }
                }
            }
        }

        if new_entities.is_empty() {
            return Ok(EnrichmentResult {
                notes: vec![format!("[hudsonrock] утечек для «{}» не найдено", data)],
                ..Default::default()
            });
        }

        Ok(EnrichmentResult { new_entities, new_relations, notes: vec![] })
    }
}