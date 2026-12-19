use async_trait::async_trait;
use quick_xml::events::Event;
use quick_xml::Reader;
use std::time::Duration;

use crate::traits::{EnrichmentResult, NewEntity, NewRelation, OsintError, OsintProvider};

pub struct YandexSearchProvider;

#[async_trait]
impl OsintProvider for YandexSearchProvider {
    fn name(&self) -> &'static str { "yandex_search" }

    fn supports(&self, kind: &str) -> bool {
        matches!(kind, "phone" | "person" | "email" | "username")
    }

    async fn enrich(&self, data: &str) -> Result<EnrichmentResult, OsintError> {
        let user = std::env::var("YANDEX_USER").unwrap_or_default();
        let key  = std::env::var("YANDEX_KEY").unwrap_or_default();
        if user.is_empty() || key.is_empty() {
            return Ok(EnrichmentResult {
                notes: vec!["[yandex_search] Не заданы YANDEX_USER / YANDEX_KEY".into()],
                ..Default::default()
            });
        }

        // Разные варианты форматирования номера
        let queries = build_queries(data);
        let client = reqwest::Client::builder()
            .user_agent("OSINT-Graph-Studio/0.1")
            .timeout(Duration::from_secs(20))
            .build()?;

        let mut new_entities = Vec::new();
        let mut new_relations = Vec::new();

        for q in queries.iter().take(4) {
            let url = format!(
                "https://yandex.ru/search/xml?user={}&key={}&query={}&lr=213&l10n=ru",
                urlencoding::encode(&user),
                urlencoding::encode(&key),
                urlencoding::encode(q)
            );

            let resp = match client.get(&url).send().await {
                Ok(r) => r,
                Err(e) => {
                    new_entities.push(NewEntity {
                        kind: "note".into(),
                        data: format!("[yandex_search] ошибка запроса: {}", e),
                        confidence: 1.0,
                    });
                    continue;
                }
            };

            if !resp.status().is_success() {
                continue;
            }
            let xml = resp.text().await.unwrap_or_default();
            parse_yandex_results(&xml, q, &mut new_entities, &mut new_relations);
        }

        Ok(EnrichmentResult { new_entities, new_relations, notes: vec![] })
    }
}

fn build_queries(data: &str) -> Vec<String> {
    let trimmed = data.trim();
    let digits: String = trimmed.chars().filter(|c| c.is_ascii_digit()).collect();

    let mut out = vec![
        format!("\"{}\"", trimmed),       // "как ввели"
        format!("\"{}\"", digits),        // только цифры
    ];

    // Если РФ номер — добавим варианты с 7/8
    if digits.len() == 11 {
        let with_7 = format!("7{}", &digits[1..]);
        let with_8 = format!("8{}", &digits[1..]);
        out.push(format!("\"{}\"", with_7));
        out.push(format!("\"{}\"", with_8));
    }

    out
}

fn parse_yandex_results(
    xml: &str,
    query: &str,
    entities: &mut Vec<NewEntity>,
    relations: &mut Vec<NewRelation>,
) {
    let mut reader = Reader::from_str(xml);
    reader.config_mut().trim_text(true);

    let mut buf = Vec::new();
    let mut in_url = false;
    let mut in_title = false;
    let mut in_passage = false;
    let mut cur_url = String::new();
    let mut cur_title = String::new();
    let mut cur_passage = String::new();
    let mut count = 0;

    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Start(e)) => {
                match e.name().as_ref() {
                    b"url" => { in_url = true; cur_url.clear(); }
                    b"title" => { in_title = true; cur_title.clear(); }
                    b"passage" => { in_passage = true; cur_passage.clear(); }
                    _ => {}
                }
            }
            Ok(Event::Text(e)) => {
                if let Ok(t) = e.unescape() {
                    if in_url { cur_url.push_str(&t); }
                    else if in_title { cur_title.push_str(&t); }
                    else if in_passage { cur_passage.push_str(&t); }
                }
            }
            Ok(Event::End(e)) => {
                match e.name().as_ref() {
                    b"url" => in_url = false,
                    b"title" => in_title = false,
                    b"passage" => in_passage = false,
                    b"doc" => {
                        if !cur_url.is_empty() {
                            entities.push(NewEntity {
                                kind: "url".into(),
                                data: cur_url.clone(),
                                confidence: 0.7,
                            });
                            relations.push(NewRelation {
                                from_kind: "phone".into(),
                                to_kind: "url".into(),
                                label: format!("упоминание [{}]", query),
                            });

                            if !cur_title.is_empty() {
                                entities.push(NewEntity {
                                    kind: "note".into(),
                                    data: format!("Заголовок: {}", cur_title),
                                    confidence: 0.6,
                                });
                            }
                            if !cur_passage.is_empty() {
                                // Сниппет обрезаем — может содержать ФИО
                                let snippet: String = cur_passage.chars().take(180).collect();
                                entities.push(NewEntity {
                                    kind: "note".into(),
                                    data: format!("Сниппет: {}", snippet),
                                    confidence: 0.6,
                                });
                            }
                            count += 1;
                        }
                        cur_url.clear();
                        cur_title.clear();
                        cur_passage.clear();
                    }
                    _ => {}
                }
            }
            Ok(Event::Eof) => break,
            _ => {}
        }
        if count >= 5 { break; } // не больше 5 документов
        buf.clear();
    }
}