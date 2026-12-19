use crate::{Entity, EntityId, EntityKind, Relation, RelationId, RelationState};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Graph {
    pub entities: Vec<Entity>,
    pub relations: Vec<Relation>,
}

impl Graph {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn add_entity(&mut self, kind: EntityKind, x: f32, y: f32) -> EntityId {
        let entity = Entity::new(kind, x, y, "");
        let id = entity.id;
        self.entities.push(entity);
        id
    }

    pub fn remove_entity(&mut self, id: EntityId) {
        self.entities.retain(|entity| entity.id != id);
        self.relations
            .retain(|relation| relation.from != id && relation.to != id);
    }

    pub fn update_entity_data(&mut self, id: EntityId, data: String) {
        if let Some(entity) = self.entities.iter_mut().find(|entity| entity.id == id) {
            entity.data = data;
        }
    }

    pub fn add_relation(&mut self, from: EntityId, to: EntityId) -> RelationId {
        let relation = Relation::new(from, to, "related");
        let id = relation.id;
        self.relations.push(relation);
        id
    }

    pub fn remove_relation(&mut self, id: RelationId) {
        self.relations.retain(|relation| relation.id != id);
    }

    pub fn set_relation_state(&mut self, id: RelationId, state: RelationState) {
        if let Some(relation) = self.relations.iter_mut().find(|relation| relation.id == id) {
            relation.state = state;
        }
    }

    pub fn get_entity(&self, id: EntityId) -> Option<&Entity> {
        self.entities.iter().find(|entity| entity.id == id)
    }

    pub fn entities_at(&self, x: f32, y: f32, radius: f32) -> Vec<EntityId> {
        self.entities
            .iter()
            .filter(|entity| {
                let dx = entity.x - x;
                let dy = entity.y - y;
                dx * dx + dy * dy <= radius * radius
            })
            .map(|entity| entity.id)
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn graph_can_add_and_find_entity() {
        let mut graph = Graph::new();
        let id = graph.add_entity(EntityKind::Person, 1.0, 2.0);
        assert!(graph.get_entity(id).is_some());
        assert_eq!(graph.entities.len(), 1);
    }

    #[test]
    fn graph_can_add_relation_and_update_state() {
        let mut graph = Graph::new();
        let a = graph.add_entity(EntityKind::Person, 0.0, 0.0);
        let b = graph.add_entity(EntityKind::Company, 10.0, 0.0);
        let relation_id = graph.add_relation(a, b);
        graph.set_relation_state(relation_id, RelationState::Confirmed);

        let relation = graph
            .relations
            .iter()
            .find(|r| r.id == relation_id)
            .unwrap();
        assert_eq!(relation.state, RelationState::Confirmed);
    }

    #[test]
    fn graph_removes_entity_and_its_relations() {
        let mut graph = Graph::new();
        let a = graph.add_entity(EntityKind::Person, 0.0, 0.0);
        let b = graph.add_entity(EntityKind::Company, 10.0, 0.0);
        let relation_id = graph.add_relation(a, b);

        graph.remove_entity(a);

        assert!(graph.get_entity(a).is_none());
        assert!(graph.relations.iter().all(|r| r.id != relation_id));
    }
}
