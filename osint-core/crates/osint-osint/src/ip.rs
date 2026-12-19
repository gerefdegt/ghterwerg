use crate::traits::*;
use reqwest::Client;
use std::time::Duration;

pub struct IpProvider;

#[async_trait::async_trait]
impl OsintProvider for IpProvider {
    fn name(&self) -> &'static str { "IP/Domain" }

    fn supports(&self, kind: &str) -> bool {
        kind == "ip" || kind == "url"
    }

    async fn enrich(&self, data: &str) -> Result<EnrichmentResult, OsintError> {
        let target = data.trim()
            .trim_start_matches("http://")
            .trim_start_matches("https://")
            .split('/')
            .next()
            .unwrap_or("")
            .to_string();

        if target.is_empty() {
            return Err(OsintError::Parse("Пустая цель".into()));
        }

        let client = Client::builder()
            .timeout(Duration::from_secs(8))
            .user_agent("OSINT-Graph-Studio/0.1")
            .build()?;

        let url = format!(
            "http://ip-api.com/json/{}?fields=status,country,regionName,city,isp,org,as,query",
            target
        );

        let json: serde_json::Value = client.get(&url).send().await?.json().await?;

        if json["status"] != "success" {
            return Err(OsintError::NotFound);
        }

        let country = json["country"].as_str().unwrap_or("").to_string();
        let city    = json["city"].as_str().unwrap_or("").to_string();
        let isp     = json["isp"].as_str().unwrap_or("").to_string();
        let org     = json["org"].as_str().unwrap_or("").to_string();
        let asn     = json["as"].as_str().unwrap_or("").to_string();
        let query   = json["query"].as_str().unwrap_or("").to_string();

        let mut notes = vec![
            format!("Страна: {}", country),
            format!("Город: {}", city),
            format!("Провайдер: {}", isp),
        ];
        if !org.is_empty() { notes.push(format!("Организация: {}", org)); }
        if !asn.is_empty() { notes.push(format!("AS: {}", asn)); }
        if query != target { notes.push(format!("IP: {}", query)); }

        let mut new_entities = Vec::new();
        if !country.is_empty() {
            new_entities.push(NewEntity {
                kind: "location".to_string(),
                data: if city.is_empty() { country.clone() } else { format!("{}, {}", city, country) },
                confidence: 0.9,
            });
        }
        if !org.is_empty() && org != isp {
            new_entities.push(NewEntity {
                kind: "company".to_string(),
                data: org,
                confidence: 0.7,
            });
        }

        Ok(EnrichmentResult {
            new_entities,
            new_relations: vec![],
            notes,
        })
    }
}