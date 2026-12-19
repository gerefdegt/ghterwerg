use crate::traits::*;
use reqwest::Client;
use std::time::Duration;

pub struct PhoneProvider;

const PREFIXES: &[(&str, &str)] = &[
    ("+1","США / Канада"),("+44","Великобритания"),("+49","Германия"),
    ("+33","Франция"),("+39","Италия"),("+34","Испания"),("+48","Польша"),
    ("+380","Украина"),("+375","Беларусь"),("+371","Латвия"),("+370","Литва"),
    ("+372","Эстония"),("+995","Грузия"),("+374","Армения"),("+994","Азербайджан"),
    ("+998","Узбекистан"),("+90","Турция"),("+86","Китай"),("+81","Япония"),
    ("+82","Южная Корея"),("+91","Индия"),("+55","Бразилия"),("+61","Австралия"),
    ("+971","ОАЭ"),("+972","Израиль"),
];

fn is_plausible(digits: &str) -> bool {
    (7..=15).contains(&digits.len())
}

fn country_by_plus7(rest: &str) -> &'static str {
    match rest.chars().next() {
        Some('6') | Some('7') => "Казахстан",
        _ => "Россия",
    }
}

/// Локальная таблица операторов РФ (fallback, если API недоступен)
fn ru_operator_fallback(code3: &str) -> &'static str {
    match code3.parse::<u16>() {
        Ok(n) => match n {
            900..=902 | 904 | 908 | 950..=953 | 958 | 977 | 991 | 994 | 999 => "Tele2",
            903 | 905 | 906 | 909 | 960..=969 => "Билайн",
            910..=919 | 980..=984 | 986..=989 => "МТС",
            920..=939 => "МегаФон",
            940..=949 => "МТС / МегаФон",
            970..=979 => "МТС / Билайн",
            990..=998 => "разные операторы",
            _ => "оператор неизвестен",
        },
        Err(_) => "оператор неизвестен",
    }
}

/// Запрос к Numverify (100 бесплатных запросов/месяц).
/// Ключ хранится в настройках и читается из переменной окружения
/// NUMVERIFY_API_KEY или из файла settings.json.
async fn query_numverify(phone: &str) -> Option<NumverifyResult> {
    let key = std::env::var("NUMVERIFY_API_KEY").ok()?;
    if key.is_empty() { return None; }

    let url = format!(
        "http://apilayer.net/api/validate?access_key={}&number={}&format=1",
        key, phone
    );

    let client = Client::builder()
        .timeout(Duration::from_secs(8))
        .build().ok()?;

    let json: serde_json::Value = client.get(&url).send().await.ok()?.json().await.ok()?;

    if json["valid"].as_bool() != Some(true) { return None; }

    Some(NumverifyResult {
        country: json["country_name"].as_str().unwrap_or("").to_string(),
        location: json["location"].as_str().unwrap_or("").to_string(),
        carrier: json["carrier"].as_str().unwrap_or("").to_string(),
        line_type: json["line_type"].as_str().unwrap_or("").to_string(),
    })
}

struct NumverifyResult {
    country: String,
    location: String,
    carrier: String,
    line_type: String,
}

#[async_trait::async_trait]
impl OsintProvider for PhoneProvider {
    fn name(&self) -> &'static str { "Phone" }

    fn supports(&self, kind: &str) -> bool { kind == "phone" }

    async fn enrich(&self, data: &str) -> Result<EnrichmentResult, OsintError> {
        let cleaned: String = data.chars()
            .filter(|c| c.is_ascii_digit() || *c == '+')
            .collect();

        if !cleaned.starts_with('+') {
            return Err(OsintError::Parse("Номер должен начинаться с + и кода страны".into()));
        }
        let digits = &cleaned[1..];
        if !is_plausible(digits) {
            return Err(OsintError::Parse("Слишком короткий или длинный номер".into()));
        }

        let mut notes = Vec::new();
        let mut new_entities = Vec::new();

        // 1) Пытаемся через Numverify
        if let Some(nv) = query_numverify(&cleaned).await {
            notes.push(format!("Страна: {}", nv.country));
            if !nv.location.is_empty() { notes.push(format!("Регион: {}", nv.location)); }
            if !nv.carrier.is_empty()  { notes.push(format!("Оператор: {}", nv.carrier)); }
            if !nv.line_type.is_empty(){ notes.push(format!("Тип линии: {}", nv.line_type)); }

            if !nv.country.is_empty() {
                new_entities.push(NewEntity {
                    kind: "location".into(),
                    data: nv.country,
                    confidence: 0.95,
                });
            }
            if !nv.carrier.is_empty() {
                new_entities.push(NewEntity {
                    kind: "carrier".into(),
                    data: nv.carrier,
                    confidence: 0.9,
                });
            }
            if !nv.location.is_empty() {
                new_entities.push(NewEntity {
                    kind: "location".into(),
                    data: nv.location,
                    confidence: 0.75,
                });
            }
        } else {
            // 2) Fallback: локальная таблица
            let (country, carrier) = if let Some(rest) = cleaned.strip_prefix("+7") {
                let c = country_by_plus7(rest).to_string();
                let op = if c == "Россия" && rest.len() >= 3 {
                    Some(ru_operator_fallback(&rest[..3]).to_string())
                } else { None };
                (c, op)
            } else {
                let mut found: Option<&str> = None;
                for len in (1..=4).rev() {
                    if cleaned.len() < len { continue; }
                    let prefix = &cleaned[..len];
                    if let Some((_, name)) = PREFIXES.iter().find(|(p, _)| *p == prefix) {
                        found = Some(name); break;
                    }
                }
                (found.unwrap_or("Неизвестная страна").to_string(), None)
            };

            notes.push(format!("Страна: {}", country));
            notes.push("Источник: локальная таблица".into());

            new_entities.push(NewEntity {
                kind: "location".into(),
                data: country.clone(),
                confidence: 0.75,
            });

            if let Some(op) = carrier {
                notes.push(format!("Оператор: {}", op));
                new_entities.push(NewEntity {
                    kind: "carrier".into(),
                    data: op,
                    confidence: 0.7,
                });
            }
        }

        notes.push(format!("Очищенный номер: {}", cleaned));

        // 3) Поиск по открытым источникам (ссылки)
        notes.push(format!("Поиск: https://www.google.com/search?q={}", cleaned));
        notes.push(format!("VK: https://vk.com/search?c%5Bsection%5D=people&c%5Bq%5D={}", cleaned));

        Ok(EnrichmentResult {
            new_entities,
            new_relations: vec![],
            notes,
        })
    }
}