use serde::{Deserialize, Serialize};
use std::str::FromStr;
use uuid::Uuid;

pub type RelationId = Uuid;

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
pub enum RelationState {
    #[default]
    Default,
    Confirmed,
    Question,
}

impl std::fmt::Display for RelationState {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let value = match self {
            Self::Default => "default",
            Self::Confirmed => "confirmed",
            Self::Question => "question",
        };
        write!(f, "{value}")
    }
}

impl FromStr for RelationState {
    type Err = String;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s.trim().to_ascii_lowercase().as_str() {
            "default" => Ok(Self::Default),
            "confirmed" => Ok(Self::Confirmed),
            "question" => Ok(Self::Question),
            _ => Err(format!("unsupported relation state: {s}")),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Relation {
    pub id: RelationId,
    pub from: Uuid,
    pub to: Uuid,
    pub state: RelationState,
    pub label: String,
    pub bend: i8,
}

impl Relation {
    pub fn new(from: Uuid, to: Uuid, label: impl Into<String>) -> Self {
        Self {
            id: Uuid::new_v4(),
            from,
            to,
            state: RelationState::Default,
            label: label.into(),
            bend: 1,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn relation_state_roundtrip() {
        assert_eq!(RelationState::Confirmed.to_string(), "confirmed");
        assert_eq!(
            "question".parse::<RelationState>().unwrap(),
            RelationState::Question
        );
    }

    #[test]
    fn relation_defaults_are_stable() {
        let relation = Relation::new(Uuid::new_v4(), Uuid::new_v4(), "knows");
        assert_eq!(relation.state, RelationState::Default);
        assert_eq!(relation.bend, 1);
    }

    #[test]
    fn relation_serializes() {
        let relation = Relation::new(Uuid::new_v4(), Uuid::new_v4(), "works at");
        let json = serde_json::to_string(&relation).unwrap();
        let decoded: Relation = serde_json::from_str(&json).unwrap();
        assert_eq!(decoded.label, relation.label);
        assert_eq!(decoded.from, relation.from);
    }
}
