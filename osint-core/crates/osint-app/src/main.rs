#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use osint_ui::commands::StorageState;

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(StorageState::default())
        .invoke_handler(tauri::generate_handler![
            osint_ui::commands::save_osin_dialog,
            osint_ui::commands::save_osin,
            osint_ui::commands::pick_osin_file,
            osint_ui::commands::open_osin,
            osint_ui::commands::import_attachment,
            osint_ui::commands::store_attachment_data,
            osint_ui::commands::read_attachment_data,
            osint_ui::commands::export_attachment_dialog,
            osint_ui::commands::save_export_dialog,
            osint_ui::commands::extract_photo_metadata,
            osint_ui::commands::open_map_coordinates,
            osint_ui::commands::window_minimize,
            osint_ui::commands::window_toggle_maximize,
            osint_ui::commands::window_close,
        ])
        .run(tauri::generate_context!())
        .expect("failed to run OSINT Graph Studio");
}
