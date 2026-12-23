mod db;
mod llm;
mod mail;
mod profile;

use db::{DbHandle, KeySource, Method};
use llm::LlmState;
use std::path::Path;
use std::time::Duration;
use tauri::Manager;

#[cfg(debug_assertions)]
#[derive(Clone)]
struct DevBenchConfig {
    import_path: Option<String>,
    output_path: Option<String>,
}

#[cfg(debug_assertions)]
#[derive(serde::Serialize)]
struct DevBenchConfigPayload {
    import_path: String,
    output_path: Option<String>,
}

#[derive(Clone)]
enum DatabaseState {
    Ready(DbHandle),
    Unavailable(String),
}

impl DatabaseState {
    fn handle(&self) -> Result<DbHandle, String> {
        match self {
            DatabaseState::Ready(db) => Ok(db.clone()),
            DatabaseState::Unavailable(message) => Err(message.clone()),
        }
    }
}

#[tauri::command]
async fn db_begin(db: tauri::State<'_, DatabaseState>) -> Result<u64, String> {
    let db = db.inner().handle()?;
    tauri::async_runtime::spawn_blocking(move || db.begin())
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn db_exec(
    db: tauri::State<'_, DatabaseState>,
    sql: String,
    params: Vec<serde_json::Value>,
    method: Method,
    tx_id: Option<u64>,
) -> Result<db::ExecResult, String> {
    let db = db.inner().handle()?;
    tauri::async_runtime::spawn_blocking(move || db.exec(sql, params, method, tx_id))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn db_commit(db: tauri::State<'_, DatabaseState>, tx_id: u64) -> Result<(), String> {
    let db = db.inner().handle()?;
    tauri::async_runtime::spawn_blocking(move || db.commit(tx_id))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn db_rollback(db: tauri::State<'_, DatabaseState>, tx_id: u64) -> Result<(), String> {
    let db = db.inner().handle()?;
    tauri::async_runtime::spawn_blocking(move || db.rollback(tx_id))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn db_import(
    db: tauri::State<'_, DatabaseState>,
    source_path: String,
    replace: bool,
) -> Result<db::import::ImportResult, String> {
    let db = db.inner().handle()?;
    let source_path = std::path::PathBuf::from(source_path);
    tauri::async_runtime::spawn_blocking(move || db.import(source_path, None, replace))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn db_import_plan(
    db: tauri::State<'_, DatabaseState>,
    source_path: String,
) -> Result<db::import::ImportPlan, String> {
    let db = db.inner().handle()?;
    let source_path = std::path::PathBuf::from(source_path);
    tauri::async_runtime::spawn_blocking(move || db.import_plan(source_path, None))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn db_backup(
    db: tauri::State<'_, DatabaseState>,
    dest_path: String,
    passphrase: String,
) -> Result<(), String> {
    let db = db.inner().handle()?;
    let dest_path = std::path::PathBuf::from(dest_path);
    tauri::async_runtime::spawn_blocking(move || db.backup(dest_path, passphrase))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn db_restore_plan(
    db: tauri::State<'_, DatabaseState>,
    source_path: String,
    passphrase: String,
) -> Result<db::import::ImportPlan, String> {
    let db = db.inner().handle()?;
    let source_path = std::path::PathBuf::from(source_path);
    tauri::async_runtime::spawn_blocking(move || {
        if passphrase.chars().count() < db::backup::PASSPHRASE_MIN_LEN {
            return Err(format!(
                "passphrase must be at least {} characters",
                db::backup::PASSPHRASE_MIN_LEN
            ));
        }
        db.import_plan(source_path, Some(passphrase))
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn db_restore(
    db: tauri::State<'_, DatabaseState>,
    source_path: String,
    passphrase: String,
) -> Result<db::import::ImportResult, String> {
    let db = db.inner().handle()?;
    let source_path = std::path::PathBuf::from(source_path);
    tauri::async_runtime::spawn_blocking(move || {
        if passphrase.chars().count() < db::backup::PASSPHRASE_MIN_LEN {
            return Err(format!(
                "passphrase must be at least {} characters",
                db::backup::PASSPHRASE_MIN_LEN
            ));
        }
        db.import(source_path, Some(passphrase), true)
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn db_erase_all(db: tauri::State<'_, DatabaseState>, confirm: String) -> Result<(), String> {
    let db = db.inner().handle()?;
    tauri::async_runtime::spawn_blocking(move || db.erase_all(confirm))
        .await
        .map_err(|error| error.to_string())?
}

#[cfg(debug_assertions)]
#[tauri::command]
fn dev_bench_config(config: tauri::State<'_, DevBenchConfig>) -> Option<DevBenchConfigPayload> {
    config
        .import_path
        .clone()
        .map(|import_path| DevBenchConfigPayload {
            import_path,
            output_path: config.output_path.clone(),
        })
}

#[cfg(debug_assertions)]
#[tauri::command]
fn dev_bench_finish(
    config: tauri::State<'_, DevBenchConfig>,
    app: tauri::AppHandle,
    json: String,
) -> Result<(), String> {
    let output = config
        .output_path
        .clone()
        .or_else(|| std::env::var("PF_BENCH_OUT").ok());
    if let Some(path) = output {
        std::fs::write(&path, json).map_err(|error| error.to_string())?;
    }
    app.exit(0);
    Ok(())
}

#[cfg(debug_assertions)]
#[tauri::command]
fn dev_sample_data_allowed() -> bool {
    true
}

#[tauri::command]
fn db_status(db: tauri::State<'_, DatabaseState>) -> Result<db::DbStatus, String> {
    Ok(db.inner().handle()?.status())
}

#[tauri::command]
async fn secret_get(name: String) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || db::secret_get(&name))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn secret_set(name: String, value: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || db::secret_set(&name, &value))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn secret_delete(name: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || db::secret_delete(&name))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
async fn mail_test_connection(email: String, app_password: String) -> Result<(), mail::MailError> {
    mail::test_connection(mail::ConnectRequest {
        host: mail::GMAIL_HOST.to_string(),
        port: mail::GMAIL_PORT,
        email,
        app_password,
    })
    .await
}

#[tauri::command]
async fn mail_fetch(
    email: String,
    app_password: String,
    senders: Vec<String>,
    max_messages: Option<u32>,
    folder: Option<String>,
    since_date: Option<String>,
    since_uid: Option<u32>,
) -> Result<Vec<mail::FetchedMessage>, mail::MailError> {
    mail::fetch(mail::FetchRequest {
        connect: mail::ConnectRequest {
            host: mail::GMAIL_HOST.to_string(),
            port: mail::GMAIL_PORT,
            email,
            app_password,
        },
        senders,
        max_messages: max_messages.unwrap_or(mail::MAX_MESSAGES),
        folder,
        since_date,
        since_uid,
    })
    .await
}

#[tauri::command]
async fn mail_sender_candidates(
    email: String,
    app_password: String,
    query: String,
    max_messages: Option<u32>,
) -> Result<Vec<mail::SenderCandidate>, mail::MailError> {
    mail::sender_candidates(mail::CandidatesRequest {
        connect: mail::ConnectRequest {
            host: mail::GMAIL_HOST.to_string(),
            port: mail::GMAIL_PORT,
            email,
            app_password,
        },
        query,
        max_messages: max_messages.unwrap_or(mail::MAX_MESSAGES),
    })
    .await
}

#[cfg(target_os = "macos")]
fn init_secure_store() -> Result<(), String> {
    let store = apple_native_keyring_store::keychain::Store::new()
        .map_err(|error| format!("failed to initialize macOS Keychain: {error}"))?;
    keyring_core::set_default_store(store);
    Ok(())
}

#[cfg(target_os = "android")]
fn init_secure_store() -> Result<(), String> {
    let store = android_native_keyring_store::Store::new()
        .map_err(|error| format!("failed to initialize Android Keystore: {error}"))?;
    keyring_core::set_default_store(store);
    Ok(())
}

#[cfg(target_os = "windows")]
fn init_secure_store() -> Result<(), String> {
    let store = windows_native_keyring_store::Store::new()
        .map_err(|error| format!("failed to initialize Windows Credential Manager: {error}"))?;
    keyring_core::set_default_store(store);
    Ok(())
}

#[cfg(target_os = "linux")]
fn init_secure_store() -> Result<(), String> {
    match zbus_secret_service_keyring_store::Store::new() {
        Ok(store) => keyring_core::set_default_store(store),
        Err(error) => eprintln!("Secret Service unavailable, API keys cannot be saved: {error}"),
    }
    Ok(())
}

#[cfg(not(any(
    target_os = "macos",
    target_os = "android",
    target_os = "windows",
    target_os = "linux"
)))]
fn init_secure_store() -> Result<(), String> {
    Ok(())
}

#[cfg(any(target_os = "macos", target_os = "android"))]
fn key_source(directory: std::path::PathBuf) -> Box<dyn KeySource> {
    Box::new(db::KeychainKeySource::new(directory))
}

#[cfg(not(any(target_os = "macos", target_os = "android")))]
fn key_source(directory: std::path::PathBuf) -> Box<dyn KeySource> {
    Box::new(db::FileKeySource::new(directory.join("db.key")))
}

fn open_database(directory: &Path) -> Result<DbHandle, String> {
    std::fs::create_dir_all(directory).map_err(|error| {
        format!(
            "failed to create app data directory {}: {error}",
            directory.display()
        )
    })?;
    init_secure_store()?;
    DbHandle::open(
        directory.join("finance.sqlite"),
        key_source(directory.to_path_buf()).as_ref(),
        Duration::from_secs(30),
    )
}

#[cfg(desktop)]
fn set_dev_window_title(app: &tauri::App) -> tauri::Result<()> {
    if cfg!(debug_assertions) {
        if let Some(window) = app.get_webview_window("main") {
            window.set_title("Personal Finance (Dev)")?;
        }
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
		.plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_share::init())
        .plugin(tauri_plugin_sms::init())
        .plugin(tauri_plugin_system_bars::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let directory = app
                .path()
                .app_data_dir()
                .map(profile::data_dir)
                .map_err(|error| format!("failed to resolve app data directory: {error}"));
            app.manage(
                match directory
                    .as_deref()
                    .map_err(Clone::clone)
                    .and_then(open_database)
                {
                    Ok(database) => DatabaseState::Ready(database),
                    Err(message) => DatabaseState::Unavailable(message),
                },
            );
            let models_dir = directory
                .unwrap_or_else(|_| std::env::temp_dir())
                .join("models");
            if let Err(error) = std::fs::create_dir_all(&models_dir) {
                eprintln!("failed to create models directory: {error}");
            }
            let llm_state = LlmState::new(models_dir);
            app.manage(llm_state.clone());
            llm::start_idle_unload_task(app.handle().clone(), llm_state);
            #[cfg(debug_assertions)]
            {
                let bench = DevBenchConfig {
                    import_path: std::env::var("PF_BENCH_IMPORT").ok(),
                    output_path: std::env::var("PF_BENCH_OUT").ok(),
                };
                app.manage(bench);
            }
            // Last, because the page can call commands while setup is still running.
            for config in &app.config().app.windows {
                tauri::WebviewWindowBuilder::from_config(app.handle(), config)?.build()?;
            }
            #[cfg(desktop)]
            set_dev_window_title(app)?;
            Ok(())
        });

    #[cfg(debug_assertions)]
    let builder = builder.invoke_handler(tauri::generate_handler![
        db_begin,
        db_exec,
        db_commit,
        db_rollback,
        db_status,
        db_import,
        db_import_plan,
        db_backup,
        db_restore_plan,
        db_restore,
        db_erase_all,
        secret_get,
        secret_set,
        secret_delete,
        mail_test_connection,
        mail_fetch,
        mail_sender_candidates,
        llm::llm_status,
        llm::llm_download,
        llm::llm_cancel_download,
        llm::llm_delete,
        llm::llm_unload,
        llm::llm_complete_json,
        dev_bench_config,
        dev_bench_finish,
        dev_sample_data_allowed
    ]);

    #[cfg(not(debug_assertions))]
    let builder = builder.invoke_handler(tauri::generate_handler![
        db_begin,
        db_exec,
        db_commit,
        db_rollback,
        db_status,
        db_import,
        db_import_plan,
        db_backup,
        db_restore_plan,
        db_restore,
        db_erase_all,
        secret_get,
        secret_set,
        secret_delete,
        mail_test_connection,
        mail_fetch,
        mail_sender_candidates,
        llm::llm_status,
        llm::llm_download,
        llm::llm_cancel_download,
        llm::llm_delete,
        llm::llm_unload,
        llm::llm_complete_json
    ]);

    builder
        .run(tauri::generate_context!())
        .expect("error while running the app");
}

#[cfg(test)]
mod tests {
    #[test]
    fn windows_wait_for_setup() {
        let config: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        let windows = config["app"]["windows"].as_array().unwrap();
        assert!(windows.iter().all(|window| window["create"] == false));
    }
}
