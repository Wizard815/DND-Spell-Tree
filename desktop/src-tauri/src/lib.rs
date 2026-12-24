//! Manaweave as an installed app. The web app (../../dist) is bundled inside, so it
//! runs with no network; its book stays in the webview's own storage on this device.
//! The only native piece is saving a backup file, which a webview can't do alone.

/// Opens the system's Save dialog and writes `text` there. Returns the path, or
/// None when the person cancels. Phones have no Save dialog here: the page copies
/// the backup to the clipboard instead (src/native.ts).
#[tauri::command]
async fn save_file(app: tauri::AppHandle, name: String, text: String) -> Result<Option<String>, String> {
    #[cfg(desktop)]
    {
        use tauri_plugin_dialog::DialogExt;
        let picked = app
            .dialog()
            .file()
            .set_file_name(&name)
            .add_filter("Manaweave backup", &["json"])
            .blocking_save_file();
        let Some(picked) = picked else { return Ok(None) };
        let path = picked.into_path().map_err(|e| e.to_string())?;
        std::fs::write(&path, text).map_err(|e| e.to_string())?;
        Ok(Some(path.display().to_string()))
    }
    #[cfg(mobile)]
    {
        let _ = (app, name, text);
        Err("no Save dialog on phones".into())
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![save_file])
        .run(tauri::generate_context!())
        .expect("error while running Manaweave");
}
