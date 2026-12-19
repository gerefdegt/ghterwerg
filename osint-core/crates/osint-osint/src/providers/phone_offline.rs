use async_trait::async_trait;
use phonenumber::country::Id;
use phonenumber::Mode;

use crate::traits::{EnrichmentResult, NewEntity, NewRelation, OsintError, OsintProvider};

pub struct PhoneOfflineProvider;

#[async_trait]
impl OsintProvider for PhoneOfflineProvider {
    fn name(&self) -> &'static str { "phone_offline" }

    fn supports(&self, kind: &str) -> bool {
        kind == "phone"
    }

    async fn enrich(&self, data: &str) -> Result<EnrichmentResult, OsintError> {
        let data = data.trim();

        // Пробуем распарсить без указания страны — phonenumber попробует по формату
        // Если номер без +, надо знать страну. Пробуем разные для СНГ.
        let parsed = phonenumber::parse(None, data)
            .or_else(|_| phonenumber::parse(Some(Id::RU), data))
            .or_else(|_| phonenumber::parse(Some(Id::KZ), data))
            .or_else(|_| phonenumber::parse(Some(Id::BY), data))
            .or_else(|_| phonenumber::parse(Some(Id::UA), data));

        let phone = match parsed {
            Ok(p) => p,
            Err(_) => {
                return Ok(EnrichmentResult {
                    notes: vec![format!("[phone_offline] не удалось распарсить номер «{}»", data)],
                    ..Default::default()
                });
            }
        };

        let mut new_entities = Vec::new();
        let mut new_relations = Vec::new();

        // Валидность
        let valid = phonenumber::is_valid(&phone);

        // Страна
        let country_code = phone.country().id();
        if let Some(c) = country_code {
            let country_name = format!("{:?}", c);
            new_entities.push(NewEntity {
                kind: "region".into(),
                data: country_name,
                confidence: 0.9,
            });
            new_relations.push(NewRelation {
                from_kind: "phone".into(),
                to_kind: "region".into(),
                label: "страна".into(),
            });
        }

        // Форматированный номер в E.164
        let e164 = phone.format().mode(Mode::E164).to_string();
        new_entities.push(NewEntity {
            kind: "note".into(),
            data: format!("E.164: {} (валиден: {})", e164, valid),
            confidence: 0.95,
        });
        new_relations.push(NewRelation {
            from_kind: "phone".into(),
            to_kind: "note".into(),
            label: "формат".into(),
        });

        // Международный формат
        let intl = phone.format().mode(Mode::International).to_string();
        new_entities.push(NewEntity {
            kind: "note".into(),
            data: format!("International: {}", intl),
            confidence: 0.95,
        });

        Ok(EnrichmentResult { new_entities, new_relations, notes: vec![] })
    }
}