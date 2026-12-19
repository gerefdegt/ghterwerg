use serde::{Deserialize, Serialize};
use std::str::FromStr;
use uuid::Uuid;

pub type EntityId = Uuid;

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
pub enum EntityKind {
    #[default]
    Person,
    Phone,
    Email,
    Username,
    Location,
    Company,
    Bank,
    Crypto,
    Ip,
    Vehicle,
    Document,
}

impl std::fmt::Display for EntityKind {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let value = match self {
            Self::Person => "person",
            Self::Phone => "phone",
            Self::Email => "email",
            Self::Username => "username",
            Self::Location => "location",
            Self::Company => "company",
            Self::Bank => "bank",
            Self::Crypto => "crypto",
            Self::Ip => "ip",
            Self::Vehicle => "vehicle",
            Self::Document => "document",
        };
        write!(f, "{value}")
    }
}

impl FromStr for EntityKind {
    type Err = String;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s.trim().to_ascii_lowercase().as_str() {
            "person" => Ok(Self::Person),
            "phone" => Ok(Self::Phone),
            "email" => Ok(Self::Email),
            "username" => Ok(Self::Username),
            "location" => Ok(Self::Location),
            "company" => Ok(Self::Company),
            "bank" => Ok(Self::Bank),
            "crypto" => Ok(Self::Crypto),
            "ip" => Ok(Self::Ip),
            "vehicle" => Ok(Self::Vehicle),
            "document" => Ok(Self::Document),
            _ => Err(format!("unsupported entity kind: {s}")),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Entity {
    pub id: EntityId,
    pub kind: EntityKind,
    pub x: f32,
    pub y: f32,
    pub data: String,
    pub created_at: i64,
}

impl Entity {
    pub fn new(kind: EntityKind, x: f32, y: f32, data: impl Into<String>) -> Self {
        Self {
            id: Uuid::new_v4(),
            kind,
            x,
            y,
            data: data.into(),
            created_at: chrono::Utc::now().timestamp_millis(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn entity_kind_display_roundtrip() {
        assert_eq!(EntityKind::Phone.to_string(), "phone");
        assert_eq!("email".parse::<EntityKind>().unwrap(), EntityKind::Email);
    }

    #[test]
    fn entity_has_created_timestamp() {
        let entity = Entity::new(EntityKind::Person, 12.0, 34.0, "Alice");
        assert_eq!(entity.kind, EntityKind::Person);
        assert_eq!(entity.data, "Alice");
        assert!(entity.created_at > 0);
    }

    #[test]
    fn entity_serializes_and_deserializes() {
        let entity = Entity::new(EntityKind::Location, 10.0, 20.0, "Moscow");
        let json = serde_json::to_string(&entity).unwrap();
        let decoded: Entity = serde_json::from_str(&json).unwrap();
        assert_eq!(decoded.id, entity.id);
        assert_eq!(decoded.data, "Moscow");
    }
}
