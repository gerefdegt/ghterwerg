use async_trait::async_trait;
use serde::Deserialize;
use std::process::Command;

use crate::traits::{EnrichmentResult, NewEntity, NewRelation, OsintError, OsintProvider};

pub struct TruecallerProvider;

#[derive(Deserialize)]
struct TruecallerOut {
    ok: bool,
    #[serde(default)]
    error: String,
    #[serde(default)]
    name: String,
    #[serde(default)]
    tags: Vec<String>,
    #[serde(default)]
    phones: Vec<String>,
    #[serde(default)]
    emails: Vec<String>,
    #[serde(default)]
    addresses: Vec<String>,
}

#[async_trait]
impl OsintProvider for TruecallerProvider {
    fn name(&self) -> &'static str { "truecaller" }

    fn supports(&self, kind: &str) -> bool {
        kind == "phone"
    }

    async fn enrich(&self, data: &str) -> Result<EnrichmentResult, OsintError> {
        // Installation ID берём из переменной окружения.
        let installation_id = std::env::var("TRUECALLER_ID").unwrap_or_default();
        if installation_id.is_empty() {
            return Ok(EnrichmentResult {
                notes: vec!["[truecaller] TRUECALLER_ID не задан. Получи через `truecallerpy -i`.".into()],
                ..Default::default()
            });
        }

        // Страна — из номера или дефолт RU.
        let country = std::env::var("TRUECALLER_COUNTRY").unwrap_or_else(|_| "RU".into());

        let script = std::env::current_exe()
            .ok()
            .and_then(|p| p.parent().map(|d| d.join("python").join("truecaller_lookup.py")))
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_else(|| "python/truecaller_lookup.py".to_string());

        let python = std::env::var("PYTHON_BIN").unwrap_or_else(|_| "python".into());

        let output = Command::new(&python)
            .arg(&script)
            .arg(data)
            .arg(&country)
            .arg(&installation_id)
            .output()
            .map_err(|e| OsintError::Other(format!("Не удалось запустить Python: {}", e)))?;

        let stdout = String::from_utf8_lossy(&output.stdout);

        let parsed: TruecallerOut = serde_json::from_str(&stdout).map_err(|e| {
            OsintError::Parse(format!(
                "Не удалось распарсить ответ Truecaller: {}. Stdout: {}",
                e,
                stdout.chars().take(200).collect::<String>()
            ))
        })?;

        if !parsed.ok {
            return Ok(EnrichmentResult {
                notes: vec![format!("[truecaller] {}", parsed.error)],
                ..Default::default()
            });
        }

        let mut new_entities = Vec::new();
        let mut new_relations = Vec::new();

        if !parsed.name.is_empty() {
            new_entities.push(NewEntity {
                kind: "person".into(),
                data: parsed.name.clone(),
                confidence: 0.85,
            });
            new_relations.push(NewRelation {
                from_kind: "phone".into(),
                to_kind: "person".into(),
                label: "Truecaller name".into(),
            });
        }

        if !parsed.tags.is_empty() {
            new_entities.push(NewEntity {
                kind: "note".into(),
                data: format!("Truecaller tags ({}): {}", parsed.tags.len(), parsed.tags.join(", ")),
                confidence: 0.9,
            });
            new_relations.push(NewRelation {
                from_kind: "phone".into(),
                to_kind: "note".into(),
                label: "как записан".into(),
            });
        }

        for ph in parsed.phones.iter().take(3) {
            new_entities.push(NewEntity {
                kind: "phone".into(),
                data: ph.clone(),
                confidence: 0.85,
            });
            new_relations.push(NewRelation {
                from_kind: "person".into(),
                to_kind: "phone".into(),
                label: "доп. номер".into(),
            });
        }

        for em in parsed.emails.iter().take(3) {
            new_entities.push(NewEntity {
                kind: "email".into(),
                data: em.clone(),
                confidence: 0.85,
            });
            new_relations.push(NewRelation {
                from_kind: "person".into(),
                to_kind: "email".into(),
                label: "email".into(),
            });
        }

        for addr in parsed.addresses.iter().take(3) {
            new_entities.push(NewEntity {
                kind: "address".into(),
                data: addr.clone(),
                confidence: 0.8,
            });
            new_relations.push(NewRelation {
                from_kind: "person".into(),
                to_kind: "address".into(),
                label: "адрес".into(),
            });
        }

        Ok(EnrichmentResult { new_entities, new_relations, notes: vec![] })
    }
}