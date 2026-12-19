pub mod canvas;
pub mod entity;
pub mod graph;
pub mod relation;
pub mod workspace;

pub use canvas::{Canvas, CanvasId, CanvasSnapshot, ViewState};
pub use entity::{Entity, EntityId, EntityKind};
pub use graph::Graph;
pub use relation::{Relation, RelationId, RelationState};
pub use workspace::{Workspace, WorkspaceEvent};

use thiserror::Error;

#[derive(Debug, Error)]
pub enum CoreError {
    #[error("canvas not found: {0}")]
    CanvasNotFound(String),
    #[error("entity not found: {0}")]
    EntityNotFound(String),
    #[error("relation not found: {0}")]
    RelationNotFound(String),
    #[error("invalid operation: {0}")]
    InvalidOperation(String),
    #[error("workspace is empty")]
    EmptyWorkspace,
    #[error("invalid entity kind: {0}")]
    InvalidEntityKind(String),
    #[error("invalid relation state: {0}")]
    InvalidRelationState(String),
}
