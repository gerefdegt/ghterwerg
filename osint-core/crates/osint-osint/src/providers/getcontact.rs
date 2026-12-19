use async_trait::async_trait;
use serde::Deserialize;
use std::process::Command;

use crate::traits::{EnrichmentResult, NewEntity, NewRelation, OsintError, OsintProvider};

pub struct GetContactProvider;

#[derive(Deserialize)]
struct GetContactOut {
    ok: bool,
    #[serde(default)]
    error: String,
    #[serde(default)]
    name: String,
    #[serde(default)]
    tags: Vec<String>,
    #[serde(default)]
    email: String,
}

#[async_trait]
impl OsintProvider for GetContactProvider {
    fn name(&self) -> &'static str { "getcontact" }

    fn supports(&self, kind: &str) -> bool {
        kind == "phone"
    }

    async fn enrich(&self, data: &str) -> Result<EnrichmentResult, OsintError> {
        // Путь к Python-скрипту (относительно рабочей директории приложения).
        // При сборке exe — скрипт лежит рядом с exe в папке python/.
        let script = std::env::current_exe()
            .ok()
            .and_then(|p| p.parent().map(|d| d.join("python").join("getcontact_lookup.py")))
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_else(|| "python/getcontact_lookup.py".to_string());

        // Python-интерпретатор. Можно задать PYTHON_BIN в env.
        let python = std::env::var("PYTHON_BIN").unwrap_or_else(|_| "python".into());

        let output = Command::new(&python)
            .arg(&script)
            .arg(data)
            .output()
            .map_err(|e| OsintError::Other(format!("Не удалось запустить Python: {}", e)))?;

        let stdout = String::from_utf8_lossy(&output.stdout);

        let parsed: GetContactOut = serde_json::from_str(&stdout).map_err(|e| {
            OsintError::Parse(format!(
                "Не удалось распарсить ответ GetContact: {}. Stdout: {}",
                e,
                stdout.chars().take(200).collect::<String>()
            ))
        })?;

        if !parsed.ok {
            return Ok(EnrichmentResult {
                notes: vec![format!("[getcontact] {}", parsed.error)],
                ..Default::default()
            });
        }

        let mut new_entities = Vec::new();
        let mut new_relations = Vec::new();

        // Имя — если найдено
        if !parsed.name.is_empty() {
            new_entities.push(NewEntity {
                kind: "person".into(),
                data: parsed.name.clone(),
                confidence: 0.85,
            });
            new_relations.push(NewRelation {
                from_kind: "phone".into(),
                to_kind: "person".into(),
                label: "записан как".into(),
            });
        }

        // Теги — как заметки с list в data
        if !parsed.tags.is_empty() {
            let tags_joined = parsed.tags.join(", ");
            new_entities.push(NewEntity {
                kind: "note".into(),
                data: format!("Теги GetContact ({}): {}", parsed.tags.len(), tags_joined),
                confidence: 0.9,
            });
            new_relations.push(NewRelation {
                from_kind: "phone".into(),
                to_kind: "note".into(),
                label: "как записан у других".into(),
            });
        }

        if !parsed.email.is_empty() {
            new_entities.push(NewEntity {
                kind: "email".into(),
                data: parsed.email.clone(),
                confidence: 0.85,
            });
            new_relations.push(NewRelation {
                from_kind: "phone".into(),
                to_kind: "email".into(),
                label: "email".into(),
            });
        }

        Ok(EnrichmentResult { new_entities, new_relations, notes: vec![] })
    }
}