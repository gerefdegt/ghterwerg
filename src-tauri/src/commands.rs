use std::path::Path;

use tauri::{command, State};

use crate::{
    error::AppError,
    osin_format::{read_osin, write_osin, Graph},
    storage::{Db, DraftMeta, RecentFile},
};

#[command]
pub async fn save_osin_file(path: String, graph: Graph, password: String) -> Result<(), AppError> {
    if path.trim().is_empty() {
        return Err(AppError::InvalidInput("Путь к файлу не может быть пустым".to_string()));
    }

    write_osin(Path::new(&path), &graph, &password)
}

#[command]
pub async fn read_osin_file(path: String, password: String) -> Result<Graph, AppError> {
    if path.trim().is_empty() {
        return Err(AppError::InvalidInput("Путь к файлу не может быть пустым".to_string()));
    }

    read_osin(Path::new(&path), &password)
}

#[command]
pub async fn save_draft(
    canvas_id: String,
    name: String,
    graph: Graph,
    db: State<'_, Db>,
) -> Result<(), AppError> {
    if canvas_id.trim().is_empty() {
        return Err(AppError::InvalidInput("ID холста не может быть пустым".to_string()));
    }

    db.save_draft(&canvas_id, &name, &graph)
}

#[command]
pub async fn load_drafts(db: State<'_, Db>) -> Result<Vec<DraftMeta>, AppError> {
    db.load_drafts()
}

#[command]
pub async fn load_draft(canvas_id: String, db: State<'_, Db>) -> Result<Graph, AppError> {
    if canvas_id.trim().is_empty() {
        return Err(AppError::InvalidInput("ID холста не может быть пустым".to_string()));
    }

    db.load_draft(&canvas_id)
}

#[command]
pub async fn delete_draft(canvas_id: String, db: State<'_, Db>) -> Result<(), AppError> {
    if canvas_id.trim().is_empty() {
        return Err(AppError::InvalidInput("ID холста не может быть пустым".to_string()));
    }

    db.delete_draft(&canvas_id)
}

#[command]
pub async fn get_recent_files(db: State<'_, Db>) -> Result<Vec<RecentFile>, AppError> {
    db.get_recent_files()
}
