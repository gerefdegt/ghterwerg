mod commands;
mod crypto;
mod error;
mod osin_format;
mod storage;

use std::path::PathBuf;

use env_logger::Builder;
use log::LevelFilter;
use tauri::{generate_handler, Builder as TauriBuilder};

use crate::{
    commands::{
        delete_draft, get_recent_files, load_draft, load_drafts, read_osin_file, save_draft,
        save_osin_file,
    },
    storage::Db,
};

const DB_NAME_BYTES: [u8; 14] = *b"graph-store.db";

fn db_path() -> Result<PathBuf, std::io::Error> {
    let app_dir = std::env::var_os("APPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(std::env::temp_dir);

    Ok(app_dir.join(
        String::from_utf8_lossy(&DB_NAME_BYTES)
            .trim_matches('\0'),
    ))
}

fn main() {
    Builder::new()
        .filter_level(LevelFilter::Error)
        .format_timestamp(None)
        .format_module_path(false)
        .write_style(env_logger::WriteStyle::Never)
        .init();

    let db_path = db_path().expect("database path initialized");
    let db = Db::new(&db_path).expect("database initialize");

    TauriBuilder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .manage(db)
        .invoke_handler(generate_handler![
            save_osin_file,
            read_osin_file,
            save_draft,
            load_drafts,
            load_draft,
            delete_draft,
            get_recent_files,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
