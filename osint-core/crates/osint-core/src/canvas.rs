use std::path::PathBuf;

use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::{Entity, Graph};

pub type CanvasId = Uuid;

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct ViewState {
    pub pan_x: f32,
    pub pan_y: f32,
    pub scale: f32,
}

impl Default for ViewState {
    fn default() -> Self {
        Self {
            pan_x: 0.0,
            pan_y: 0.0,
            scale: 1.0,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Canvas {
    pub id: CanvasId,
    pub name: String,
    pub graph: Graph,
    pub dirty: bool,
    pub file_path: Option<PathBuf>,
    pub view: ViewState,
}

impl Canvas {
    pub fn new(name: impl Into<String>) -> Self {
        Self {
            id: Uuid::new_v4(),
            name: name.into(),
            graph: Graph::new(),
            dirty: false,
            file_path: None,
            view: ViewState::default(),
        }
    }

    pub fn set_dirty(&mut self, dirty: bool) {
        self.dirty = dirty;
    }

    pub fn rename(&mut self, name: impl Into<String>) {
        self.name = name.into();
    }

    pub fn add_entity(&mut self, kind: crate::EntityKind, x: f32, y: f32) -> crate::EntityId {
        let id = self.graph.add_entity(kind, x, y);
        self.dirty = true;
        id
    }

    pub fn update_entity_data(&mut self, id: crate::EntityId, data: String) {
        self.graph.update_entity_data(id, data);
        self.dirty = true;
    }

    pub fn add_relation(
        &mut self,
        from: crate::EntityId,
        to: crate::EntityId,
    ) -> crate::RelationId {
        let id = self.graph.add_relation(from, to);
        self.dirty = true;
        id
    }

    pub fn remove_relation(&mut self, id: crate::RelationId) {
        self.graph.remove_relation(id);
        self.dirty = true;
    }

    pub fn set_relation_state(&mut self, id: crate::RelationId, state: crate::RelationState) {
        self.graph.set_relation_state(id, state);
        self.dirty = true;
    }

    pub fn remove_entity(&mut self, id: crate::EntityId) {
        self.graph.remove_entity(id);
        self.dirty = true;
    }

    pub fn snapshot(&self) -> CanvasSnapshot {
        CanvasSnapshot {
            id: self.id,
            name: self.name.clone(),
            dirty: self.dirty,
            file_path: self.file_path.clone(),
            entities: self.graph.entities.clone(),
            relations: self.graph.relations.clone(),
            view: self.view,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct CanvasSnapshot {
    pub id: CanvasId,
    pub name: String,
    pub dirty: bool,
    pub file_path: Option<PathBuf>,
    pub entities: Vec<Entity>,
    pub relations: Vec<crate::Relation>,
    pub view: ViewState,
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::EntityKind;

    #[test]
    fn canvas_creates_with_default_state() {
        let canvas = Canvas::new("Alpha");
        assert_eq!(canvas.name, "Alpha");
        assert_eq!(canvas.graph.entities.len(), 0);
        assert!(!canvas.dirty);
    }

    #[test]
    fn canvas_mutations_mark_dirty() {
        let mut canvas = Canvas::new("Alpha");
        let id = canvas.add_entity(EntityKind::Person, 10.0, 20.0);
        let relation_id = canvas.add_relation(id, id);
        canvas.set_relation_state(relation_id, crate::RelationState::Confirmed);
        assert!(canvas.dirty);
        assert_eq!(canvas.graph.relations.len(), 1);
    }

    #[test]
    fn canvas_snapshot_contains_state() {
        let mut canvas = Canvas::new("Sheet");
        let entity_id = canvas.add_entity(EntityKind::Email, 3.0, 5.0);
        canvas.update_entity_data(entity_id, "alice@example.com".to_string());
        let snapshot = canvas.snapshot();
        assert_eq!(snapshot.name, "Sheet");
        assert_eq!(snapshot.entities.len(), 1);
        assert_eq!(snapshot.entities[0].data, "alice@example.com");
    }
}
