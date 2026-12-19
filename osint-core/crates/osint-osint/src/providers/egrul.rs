use async_trait::async_trait;
use serde_json::Value;
use std::time::Duration;

use crate::traits::{EnrichmentResult, NewEntity, NewRelation, OsintError, OsintProvider};

pub struct EgrulProvider;

#[async_trait]
impl OsintProvider for EgrulProvider {
    fn name(&self) -> &'static str { "egrul" }

    fn supports(&self, kind: &str) -> bool {
        matches!(kind, "business" | "company" | "government")
    }

    async fn enrich(&self, data: &str) -> Result<EnrichmentResult, OsintError> {
        let client = reqwest::Client::builder()
            .user_agent("OSINT-Graph-Studio/0.1 (contact: user@local)")
            .timeout(Duration::from_secs(20))
            .build()?;

        // 1) Первичный POST — токен поиска.
        let resp = client
            .post("https://egrul.nalog.ru/")
            .header("X-Requested-With", "XMLHttpRequest")
            .header("Referer", "https://egrul.nalog.ru/index.html")
            .form(&[
                ("vyp3CaptchaToken", ""),
                ("page", ""),
                ("query", data),
                ("region", ""),
                ("PreventChromeAutocomplete", ""),
            ])
            .send()
            .await?;

        let j: Value = resp.json().await?;
        let token = j.get("t").and_then(|v| v.as_str()).unwrap_or("").to_string();
        if token.is_empty() {
            return Ok(EnrichmentResult {
                notes: vec!["[egrul] пустой токен. Возможно, ФНС запросила капчу.".into()],
                ..Default::default()
            });
        }

        // 2) Поллинг результата. ФНС готовит ответ 1-3 секунды.
        let mut last: Value = Value::Null;
        for _ in 0..6 {
            tokio::time::sleep(Duration::from_millis(700)).await;

            let r = client
                .get(format!("https://egrul.nalog.ru/search-result/{}", token))
                .header("X-Requested-With", "XMLHttpRequest")
                .send()
                .await?;

            let v: Value = r.json().await?;

            // Копируем строку статуса — снимаем borrow с v до перемещения.
            let status: String = v
                .get("status")
                .and_then(|s| s.as_str())
                .unwrap_or("")
                .to_string();

            last = v;

            if status != "wait" {
                break;
            }
        }

        let mut new_entities = Vec::new();
        let mut new_relations = Vec::new();

        let empty = vec![];
        let rows = last.get("rows").and_then(|r| r.as_array()).unwrap_or(&empty);

        for row in rows.iter().take(10) {
            let name     = row.get("n").and_then(|v| v.as_str()).unwrap_or("").trim();
            let inn      = row.get("i").and_then(|v| v.as_str()).unwrap_or("").trim();
            let ogrn     = row.get("o").and_then(|v| v.as_str()).unwrap_or("").trim();
            let addr     = row.get("a").and_then(|v| v.as_str()).unwrap_or("").trim();
            let reg_date = row.get("r").and_then(|v| v.as_str()).unwrap_or("").trim();

            if name.is_empty() { continue; }

            let company_label = if !inn.is_empty() {
                format!("{} (ИНН {})", name, inn)
            } else {
                name.to_string()
            };

            new_entities.push(NewEntity {
                kind: "company".into(),
                data: company_label.clone(),
                confidence: 0.95,
            });

            if !ogrn.is_empty() {
                new_entities.push(NewEntity {
                    kind: "document".into(),
                    data: format!("ОГРН {}", ogrn),
                    confidence: 0.9,
                });
                new_relations.push(NewRelation {
                    from_kind: "company".into(),
                    to_kind: "document".into(),
                    label: "ОГРН".into(),
                });
            }

            if !inn.is_empty() {
                new_entities.push(NewEntity {
                    kind: "document".into(),
                    data: format!("ИНН {}", inn),
                    confidence: 0.9,
                });
                new_relations.push(NewRelation {
                    from_kind: "company".into(),
                    to_kind: "document".into(),
                    label: "ИНН".into(),
                });
            }

            if !addr.is_empty() {
                new_entities.push(NewEntity {
                    kind: "address".into(),
                    data: addr.to_string(),
                    confidence: 0.85,
                });
                new_relations.push(NewRelation {
                    from_kind: "company".into(),
                    to_kind: "address".into(),
                    label: "адрес".into(),
                });
            }

            if !reg_date.is_empty() {
                new_entities.push(NewEntity {
                    kind: "event".into(),
                    data: format!("Регистрация: {}", reg_date),
                    confidence: 0.9,
                });
                new_relations.push(NewRelation {
                    from_kind: "company".into(),
                    to_kind: "event".into(),
                    label: "дата регистрации".into(),
                });
            }
        }

        if new_entities.is_empty() {
            return Ok(EnrichmentResult {
                notes: vec![format!("[egrul] по запросу «{}» ничего не найдено", data)],
                ..Default::default()
            });
        }

        Ok(EnrichmentResult { new_entities, new_relations, notes: vec![] })
    }
}