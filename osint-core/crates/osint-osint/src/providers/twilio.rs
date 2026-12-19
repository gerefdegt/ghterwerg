use async_trait::async_trait;
use serde_json::Value;
use std::time::Duration;

use crate::traits::{EnrichmentResult, NewEntity, NewRelation, OsintError, OsintProvider};

pub struct TwilioProvider;

#[async_trait]
impl OsintProvider for TwilioProvider {
    fn name(&self) -> &'static str { "twilio" }

    fn supports(&self, kind: &str) -> bool {
        kind == "phone"
    }

    async fn enrich(&self, data: &str) -> Result<EnrichmentResult, OsintError> {
        let sid = std::env::var("TWILIO_SID").unwrap_or_default();
        let token = std::env::var("TWILIO_TOKEN").unwrap_or_default();
        if sid.is_empty() || token.is_empty() {
            return Ok(EnrichmentResult {
                notes: vec!["[twilio] Задайте TWILIO_SID и TWILIO_TOKEN.".into()],
                ..Default::default()
            });
        }

        let client = reqwest::Client::builder()
            .user_agent("OSINT-Graph-Studio/0.1")
            .timeout(Duration::from_secs(15))
            .build()?;

        // Запрашиваем Caller Name + Line Type Intelligence
        let url = format!(
            "https://lookups.twilio.com/v2/PhoneNumbers/{}?Fields=caller_name,line_type_intelligence",
            urlencoding::encode(data)
        );

        let resp = client
            .get(&url)
            .basic_auth(&sid, Some(&token))
            .send()
            .await?;

        if !resp.status().is_success() {
            return Ok(EnrichmentResult {
                notes: vec![format!("[twilio] HTTP {}", resp.status())],
                ..Default::default()
            });
        }

        let v: Value = resp.json().await?;
        let mut new_entities = Vec::new();
        let mut new_relations = Vec::new();

        // Caller Name — реальное имя владельца (CNAM)
        if let Some(caller) = v.get("caller_name") {
            if let Some(name) = caller.get("caller_name").and_then(|x| x.as_str()) {
                if !name.is_empty() {
                    new_entities.push(NewEntity {
                        kind: "person".into(),
                        data: name.to_string(),
                        confidence: 0.9,
                    });
                    new_relations.push(NewRelation {
                        from_kind: "phone".into(),
                        to_kind: "person".into(),
                        label: "владелец (CNAM)".into(),
                    });
                }
            }
            if let Some(t) = caller.get("caller_type").and_then(|x| x.as_str()) {
                new_entities.push(NewEntity {
                    kind: "note".into(),
                    data: format!("Тип владельца: {}", t),
                    confidence: 0.85,
                });
            }
        }

        // Line Type Intelligence
        if let Some(lti) = v.get("line_type_intelligence") {
            if let Some(carrier) = lti.get("carrier_name").and_then(|x| x.as_str()) {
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
            if let Some(ltype) = lti.get("type").and_then(|x| x.as_str()) {
                new_entities.push(NewEntity {
                    kind: "note".into(),
                    data: format!("Тип: {}", ltype),
                    confidence: 0.9,
                });
            }
        }

        Ok(EnrichmentResult { new_entities, new_relations, notes: vec![] })
    }
}