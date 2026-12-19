use serde::Serialize;

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("Не .osin файл")]
    NotOsin,
    #[error("Файл повреждён или подменён")]
    FileTampered,
    #[error("Неверный пароль")]
    WrongPassword,
    #[error("Ошибка чтения файла: {0}")]
    Io(String),
    #[error("Ошибка базы данных: {0}")]
    Database(String),
    #[error("Ошибка сериализации: {0}")]
    Serialization(String),
    #[error("Ошибка шифрования: {0}")]
    Crypto(String),
    #[error("Не удалось открыть диалог: {0}")]
    #[allow(dead_code)]
    Dialog(String),
    #[error("Параметры неверны: {0}")]
    InvalidInput(String),
}

impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        serializer.serialize_str(self.to_string().as_str())
    }
}

impl From<std::io::Error> for AppError {
    fn from(value: std::io::Error) -> Self {
        Self::Io(value.to_string())
    }
}

impl From<rusqlite::Error> for AppError {
    fn from(value: rusqlite::Error) -> Self {
        Self::Database(value.to_string())
    }
}

impl From<serde_json::Error> for AppError {
    fn from(value: serde_json::Error) -> Self {
        Self::Serialization(value.to_string())
    }
}
