use std::fs;
use std::path::Path;
use std::sync::Mutex;

use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};

use crate::{
    error::AppError,
    osin_format::Graph,
};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DraftMeta {
    pub canvas_id: String,
    pub name: String,
    pub modified_at: i64,
    pub dirty: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecentFile {
    pub path: String,
    pub name: String,
    pub opened_at: i64,
}

pub struct Db {
    conn: Mutex<Connection>,
}

impl Db {
    pub fn new(path: &Path) -> Result<Self, AppError> {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }

        let conn = Connection::open(path)?;
        conn.execute_batch(
            r#"
            CREATE TABLE IF NOT EXISTS canvases (
              id TEXT PRIMARY KEY,
              name TEXT NOT NULL,
              created_at INTEGER NOT NULL,
              modified_at INTEGER NOT NULL,
              dirty INTEGER DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS graphs (
              canvas_id TEXT PRIMARY KEY,
              data TEXT NOT NULL,
              FOREIGN KEY(canvas_id) REFERENCES canvases(id) ON DELETE CASCADE
            );
            CREATE TABLE IF NOT EXISTS recent_files (
              path TEXT PRIMARY KEY,
              name TEXT NOT NULL,
              opened_at INTEGER NOT NULL
            );
            "#,
        )?;

        Ok(Self {
            conn: Mutex::new(conn),
        })
    }

    pub fn save_draft(&self, canvas_id: &str, name: &str, graph: &Graph) -> Result<(), AppError> {
        let conn = self.conn.lock().map_err(|err| AppError::Database(err.to_string()))?;
        let json = serde_json::to_string(graph)?;
        let now = chrono::Utc::now().timestamp_millis();

        conn.execute(
            "INSERT INTO canvases (id, name, created_at, modified_at, dirty) VALUES (?1, ?2, ?3, ?4, 0)
             ON CONFLICT(id) DO UPDATE SET name = excluded.name, modified_at = excluded.modified_at, dirty = 0",
            params![canvas_id, name, now, now],
        )?;

        conn.execute(
            "INSERT INTO graphs (canvas_id, data) VALUES (?1, ?2)
             ON CONFLICT(canvas_id) DO UPDATE SET data = excluded.data",
            params![canvas_id, json],
        )?;

        Ok(())
    }

    pub fn load_drafts(&self) -> Result<Vec<DraftMeta>, AppError> {
        let conn = self.conn.lock().map_err(|err| AppError::Database(err.to_string()))?;
        let mut stmt = conn.prepare(
            "SELECT c.id, c.name, c.modified_at, c.dirty FROM canvases c ORDER BY c.modified_at DESC",
        )?;

        let rows = stmt.query_map([], |row| {
            Ok(DraftMeta {
                canvas_id: row.get(0)?,
                name: row.get(1)?,
                modified_at: row.get(2)?,
                dirty: row.get::<_, i64>(3)? != 0,
            })
        })?;

        let mut out = Vec::new();
        for item in rows {
            out.push(item?);
        }

        Ok(out)
    }

    pub fn load_draft(&self, canvas_id: &str) -> Result<Graph, AppError> {
        let conn = self.conn.lock().map_err(|err| AppError::Database(err.to_string()))?;
        let mut stmt = conn.prepare(
            "SELECT g.data FROM graphs g WHERE g.canvas_id = ?1",
        )?;

        let json = stmt
            .query_row(params![canvas_id], |row| row.get::<_, String>(0))
            .map_err(|err| AppError::Database(format!("Черновик не найден: {err}")))?;

        serde_json::from_str::<Graph>(&json).map_err(AppError::from)
    }

    pub fn delete_draft(&self, canvas_id: &str) -> Result<(), AppError> {
        let conn = self.conn.lock().map_err(|err| AppError::Database(err.to_string()))?;
        conn.execute("DELETE FROM graphs WHERE canvas_id = ?1", params![canvas_id])?;
        conn.execute("DELETE FROM canvases WHERE id = ?1", params![canvas_id])?;
        Ok(())
    }

    pub fn get_recent_files(&self) -> Result<Vec<RecentFile>, AppError> {
        let conn = self.conn.lock().map_err(|err| AppError::Database(err.to_string()))?;
        let mut stmt = conn.prepare(
            "SELECT path, name, opened_at FROM recent_files ORDER BY opened_at DESC LIMIT 20",
        )?;

        let rows = stmt.query_map([], |row| {
            Ok(RecentFile {
                path: row.get(0)?,
                name: row.get(1)?,
                opened_at: row.get(2)?,
            })
        })?;

        let mut out = Vec::new();
        for item in rows {
            out.push(item?);
        }

        Ok(out)
    }

    #[allow(dead_code)]
    pub fn add_recent_file(&self, path: &str, name: &str) -> Result<(), AppError> {
        let conn = self.conn.lock().map_err(|err| AppError::Database(err.to_string()))?;
        let now = chrono::Utc::now().timestamp_millis();

        conn.execute(
            "INSERT INTO recent_files (path, name, opened_at) VALUES (?1, ?2, ?3)
             ON CONFLICT(path) DO UPDATE SET name = excluded.name, opened_at = excluded.opened_at",
            params![path, name, now],
        )?;

        Ok(())
    }
}
