use async_trait::async_trait;
use grammers_client::{Client, Config, InitParams};
use grammers_session::Session;
use grammers_tl_types as tl;

use crate::traits::{EnrichmentResult, NewEntity, NewRelation, OsintError, OsintProvider};

pub struct TelegramPhoneProvider;

#[async_trait]
impl OsintProvider for TelegramPhoneProvider {
    fn name(&self) -> &'static str { "telegram_phone" }

    fn supports(&self, kind: &str) -> bool {
        kind == "phone"
    }

    async fn enrich(&self, data: &str) -> Result<EnrichmentResult, OsintError> {
        let api_id: i32 = std::env::var("TG_API_ID").ok()
            .and_then(|s| s.parse().ok()).unwrap_or(0);
        let api_hash = std::env::var("TG_API_HASH").unwrap_or_default();
        let session_path = std::env::var("TG_SESSION_PATH")
            .unwrap_or_else(|_| "osint_session.session".into());

        if api_id == 0 || api_hash.is_empty() {
            return Ok(EnrichmentResult {
                notes: vec!["[telegram_phone] Не заданы TG_API_ID / TG_API_HASH".into()],
                ..Default::default()
            });
        }

        let session = Session::load_file_or_create(&session_path)
            .map_err(|e| OsintError::Other(format!("session: {}", e)))?;

        let client = Client::connect(Config {
            session,
            api_id,
            api_hash,
            params: InitParams::default(),
        }).await.map_err(|e| OsintError::Other(format!("connect: {}", e)))?;

        let authorized = client.is_authorized().await
            .map_err(|e| OsintError::Other(format!("auth check: {}", e)))?;

        if !authorized {
            return Ok(EnrichmentResult {
                notes: vec![
                    "[telegram_phone] Сессия Telegram не авторизована. \
                     Нужно один раз войти в аккаунт. См. раздел про авторизацию.".into()
                ],
                ..Default::default()
            });
        }

        let req = tl::functions::contacts::ResolvePhone {
            phone: data.to_string(),
        };

        let result = client.invoke(&req).await;

        let mut new_entities = Vec::new();
        let mut new_relations = Vec::new();

        match result {
            Ok(tl::enums::contacts::ResolvedPeer::Peer(resolved)) => {
                // Вытаскиваем user_id из Peer::User
                let user_id = match resolved.peer {
                    tl::enums::Peer::User(u) => Some(u.user_id),
                    _ => None,
                };

                if let Some(id) = user_id {
                    new_entities.push(NewEntity {
                        kind: "social".into(),
                        data: format!("Telegram (id:{})", id),
                        confidence: 0.9,
                    });
                    new_relations.push(NewRelation {
                        from_kind: "phone".into(),
                        to_kind: "social".into(),
                        label: "зарегистрирован в Telegram".into(),
                    });

                    new_entities.push(NewEntity {
                        kind: "note".into(),
                        data: format!("tg://user?id={}", id),
                        confidence: 0.9,
                    });
                    new_relations.push(NewRelation {
                        from_kind: "social".into(),
                        to_kind: "note".into(),
                        label: "ссылка".into(),
                    });
                } else {
                    return Ok(EnrichmentResult {
                        notes: vec!["[telegram_phone] Номер принадлежит чату/каналу, а не пользователю".into()],
                        ..Default::default()
                    });
                }
            }
            Err(e) => {
                return Ok(EnrichmentResult {
                    notes: vec![format!("[telegram_phone] {}", e)],
                    ..Default::default()
                });
            }
        }

        Ok(EnrichmentResult { new_entities, new_relations, notes: vec![] })
    }
}