mod db;

use db::{DbHandle, FileKeySource, Method};
use std::time::Duration;
use tauri::Manager;

#[tauri::command]
async fn db_begin(db: tauri::State<'_, DbHandle>) -> Result<u64, String> {
    let db = db.inner().clone();
    tauri::async_runtime::spawn_blocking(move || db.begin())
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn db_exec(
    db: tauri::State<'_, DbHandle>,
    sql: String,
    params: Vec<serde_json::Value>,
    method: Method,
    tx_id: Option<u64>,
) -> Result<db::ExecResult, String> {
    let db = db.inner().clone();
    tauri::async_runtime::spawn_blocking(move || db.exec(sql, params, method, tx_id))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn db_commit(db: tauri::State<'_, DbHandle>, tx_id: u64) -> Result<(), String> {
    let db = db.inner().clone();
    tauri::async_runtime::spawn_blocking(move || db.commit(tx_id))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn db_rollback(db: tauri::State<'_, DbHandle>, tx_id: u64) -> Result<(), String> {
    let db = db.inner().clone();
    tauri::async_runtime::spawn_blocking(move || db.rollback(tx_id))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
fn db_status(db: tauri::State<'_, DbHandle>) -> db::DbStatus {
    db.status()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let directory = app
                .path()
                .app_data_dir()
                .map_err(|error| std::io::Error::other(error.to_string()))?;
            std::fs::create_dir_all(&directory)
                .map_err(|error| std::io::Error::other(error.to_string()))?;
            let database = DbHandle::open(
                directory.join("finance.sqlite"),
                &FileKeySource::new(directory.join("db.key")),
                Duration::from_secs(30),
            )
            .map_err(std::io::Error::other)?;
            app.manage(database);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            db_begin,
            db_exec,
            db_commit,
            db_rollback,
            db_status
        ])
        .run(tauri::generate_context!())
        .expect("error while running the app");
}
