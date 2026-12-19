use async_trait::async_trait;
use serde::Deserialize;
use std::collections::BTreeSet;
use std::time::Duration;

use crate::traits::{EnrichmentResult, NewEntity, NewRelation, OsintError, OsintProvider};

pub struct CrtShProvider;

#[derive(Deserialize)]
struct CrtRow {
    #[serde(default)]
    name_value: String,
    #[serde(default)]
    common_name: String,
}

#[async_trait]
impl OsintProvider for CrtShProvider {
    fn name(&self) -> &'static str { "crtsh" }

    fn supports(&self, kind: &str) -> bool {
        matches!(kind, "ip" | "url")
    }

    async fn enrich(&self, data: &str) -> Result<EnrichmentResult, OsintError> {
        let domain = extract_domain(data);
        if domain.is_empty() {
            return Ok(EnrichmentResult::default());
        }

        let client = reqwest::Client::builder()
            .user_agent("OSINT-Graph-Studio/0.1")
            .timeout(Duration::from_secs(25))
            .build()
            .map_err(|e| OsintError::Network(e.to_string()))?;

        let url = format!(
            "https://crt.sh/?q=%25.{}&output=json",
            urlencoding::encode(&domain)
        );

        let resp = client.get(&url).send().await
            .map_err(|e| OsintError::Network(e.to_string()))?;

        if !resp.status().is_success() {
            return Ok(EnrichmentResult {
                notes: vec![format!("[crtsh] {} → HTTP {}", domain, resp.status())],
                ..Default::default()
            });
        }

        let rows: Vec<CrtRow> = resp.json().await.unwrap_or_default();

        let mut uniq: BTreeSet<String> = BTreeSet::new();
        for r in rows.iter() {
            for line in r.name_value.split('\n') {
                let name = line.trim().to_lowercase();
                if name.is_empty() { continue; }
                if name.contains('*') { continue; }
                if name.ends_with(&domain) { uniq.insert(name); }
            }
            let cn = r.common_name.trim().to_lowercase();
            if !cn.is_empty() && !cn.contains('*') && cn.ends_with(&domain) {
                uniq.insert(cn);
            }
        }

        if uniq.is_empty() {
            return Ok(EnrichmentResult {
                notes: vec![format!("[crtsh] поддомены для {} не найдены", domain)],
                ..Default::default()
            });
        }

        let mut new_entities = Vec::new();
        let mut new_relations = Vec::new();

        for sub in uniq.iter().take(30) {
            if sub == &domain { continue; }
            new_entities.push(NewEntity {
                kind: "url".into(),
                data: sub.clone(),
                confidence: 0.85,
            });
            new_relations.push(NewRelation {
                from_kind: "url".into(),
                to_kind: "url".into(),
                label: "поддомен".into(),
            });
        }

        Ok(EnrichmentResult { new_entities, new_relations, notes: vec![] })
    }
}

fn extract_domain(input: &str) -> String {
    let s = input.trim().trim_start_matches("http://").trim_start_matches("https://");
    let s = s.split('/').next().unwrap_or(s);
    let s = s.split('?').next().unwrap_or(s);
    let s = s.trim_start_matches("www.");
    s.to_lowercase()
}