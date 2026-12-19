use std::collections::HashMap;

use serde::{Deserialize, Serialize};

use crate::{Canvas, CanvasId, CoreError, EntityId, RelationId};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum WorkspaceEvent {
    CanvasCreated(CanvasId),
    CanvasClosed(CanvasId),
    CanvasSwitched(CanvasId),
    EntityAdded(CanvasId, EntityId),
    EntityRemoved(CanvasId, EntityId),
    EntityUpdated(CanvasId, EntityId),
    RelationAdded(CanvasId, RelationId),
    RelationRemoved(CanvasId, RelationId),
    RelationUpdated(CanvasId, RelationId),
    DirtyChanged(CanvasId, bool),
}

type WorkspaceListener = Box<dyn Fn(&WorkspaceEvent) + Send + Sync + 'static>;

#[derive(Default)]
pub struct Workspace {
    canvases: HashMap<CanvasId, Canvas>,
    active: Option<CanvasId>,
    listeners: Vec<WorkspaceListener>,
}

impl Workspace {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn create_canvas(&mut self, name: &str) -> CanvasId {
        let canvas = Canvas::new(name);
        let id = canvas.id;
        self.canvases.insert(id, canvas);
        self.active = Some(id);
        self.emit(WorkspaceEvent::CanvasCreated(id));
        self.emit(WorkspaceEvent::CanvasSwitched(id));
        id
    }

    pub fn open_canvas(&mut self, id: CanvasId) {
        if self.canvases.contains_key(&id) {
            self.active = Some(id);
            self.emit(WorkspaceEvent::CanvasSwitched(id));
        }
    }

    pub fn close_canvas(&mut self, id: CanvasId) {
        self.canvases.remove(&id);
        if self.active == Some(id) {
            self.active = self.canvases.keys().next().copied();
        }
        self.emit(WorkspaceEvent::CanvasClosed(id));
    }

    pub fn active_canvas(&self) -> Option<&Canvas> {
        self.active.and_then(|id| self.canvases.get(&id))
    }

    pub fn active_canvas_mut(&mut self) -> Option<&mut Canvas> {
        let id = self.active?;
        let _ = self.canvases.get_mut(&id)?;
        self.canvases.get_mut(&id)
    }

    pub fn rename_canvas(&mut self, id: CanvasId, name: &str) -> Result<(), CoreError> {
        let canvas = self
            .canvases
            .get_mut(&id)
            .ok_or_else(|| CoreError::CanvasNotFound(id.to_string()))?;
        canvas.rename(name);
        Ok(())
    }

    pub fn mark_dirty(&mut self, id: CanvasId) {
        if let Some(canvas) = self.canvases.get_mut(&id) {
            canvas.set_dirty(true);
            self.emit(WorkspaceEvent::DirtyChanged(id, true));
        }
    }

    pub fn mark_saved(&mut self, id: CanvasId) {
        if let Some(canvas) = self.canvases.get_mut(&id) {
            canvas.set_dirty(false);
            self.emit(WorkspaceEvent::DirtyChanged(id, false));
        }
    }

    pub fn all_canvases(&self) -> Vec<&Canvas> {
        let mut canvases: Vec<_> = self.canvases.values().collect();
        canvases.sort_by_key(|canvas| canvas.name.clone());
        canvases
    }

    pub fn subscribe(&mut self, callback: impl Fn(&WorkspaceEvent) + Send + Sync + 'static) {
        self.listeners.push(Box::new(callback));
    }

    fn emit(&self, event: WorkspaceEvent) {
        for listener in &self.listeners {
            listener(&event);
        }
    }

    pub fn canvas_by_id(&self, id: CanvasId) -> Option<&Canvas> {
        self.canvases.get(&id)
    }

    pub fn canvas_by_id_mut(&mut self, id: CanvasId) -> Option<&mut Canvas> {
        self.canvases.get_mut(&id)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::EntityKind;

    #[test]
    fn workspace_creates_canvas_and_sets_active() {
        let mut workspace = Workspace::new();
        let id = workspace.create_canvas("Canvas 1");

        assert_eq!(workspace.all_canvases().len(), 1);
        assert_eq!(workspace.active_canvas().unwrap().id, id);
    }

    #[test]
    fn workspace_tracks_dirty_state() {
        let mut workspace = Workspace::new();
        let id = workspace.create_canvas("Canvas 1");
        let entity_id =
            workspace
                .active_canvas_mut()
                .unwrap()
                .add_entity(EntityKind::Person, 1.0, 2.0);
        workspace.mark_dirty(id);
        assert!(workspace.active_canvas().unwrap().dirty);
        assert!(workspace
            .canvas_by_id(id)
            .unwrap()
            .graph
            .get_entity(entity_id)
            .is_some());
    }

    #[test]
    fn workspace_can_rename_canvas() {
        let mut workspace = Workspace::new();
        let id = workspace.create_canvas("Old");
        workspace.rename_canvas(id, "New").unwrap();
        assert_eq!(workspace.canvas_by_id(id).unwrap().name, "New");
    }
}
