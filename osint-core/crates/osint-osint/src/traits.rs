use async_trait::async_trait;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NewEntity {
    pub kind: String,
    pub data: String,
    #[serde(default = "default_confidence")]
    pub confidence: f32,
}

fn default_confidence() -> f32 { 0.8 }

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NewRelation {
    #[serde(default)]
    pub from_kind: String,
    #[serde(default)]
    pub to_kind: String,
    #[serde(default)]
    pub label: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct EnrichmentResult {
    #[serde(default)]
    pub new_entities: Vec<NewEntity>,
    #[serde(default)]
    pub new_relations: Vec<NewRelation>,
    #[serde(default)]
    pub notes: Vec<String>,
}

#[derive(Debug, thiserror::Error)]
pub enum OsintError {
    #[error("провайдер не поддерживает этот тип")]
    Unsupported,

    #[error("ничего не найдено")]
    NotFound,

    #[error("сетевая ошибка: {0}")]
    Network(String),

    #[error("ошибка разбора: {0}")]
    Parse(String),

    #[error("превышен лимит запросов")]
    RateLimit,

    #[error("{0}")]
    Other(String),
}

/// Позволяет старым провайдерам использовать `?` на `reqwest::Error`.
impl From<reqwest::Error> for OsintError {
    fn from(e: reqwest::Error) -> Self {
        OsintError::Network(e.to_string())
    }
}

/// Позволяет `?` на `serde_json::Error`.
impl From<serde_json::Error> for OsintError {
    fn from(e: serde_json::Error) -> Self {
        OsintError::Parse(e.to_string())
    }
}

#[async_trait]
pub trait OsintProvider: Send + Sync {
    /// Короткое имя провайдера — попадает в notes при ошибке.
    fn name(&self) -> &'static str;

    /// Поддерживает ли провайдер данный тип узла.
    /// kind совпадает с типом узла в config.js: phone, email, username,
    /// ip, url, document, business, company, address, ...
    fn supports(&self, kind: &str) -> bool;

    /// Основной метод. Возвращает новые узлы и связи.
    async fn enrich(&self, data: &str) -> Result<EnrichmentResult, OsintError>;
}