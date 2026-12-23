mod db;
mod llm;
mod mail;
mod profile;

use db::{DbHandle, KeySource, Method};
use llm::LlmState;
use std::panic::{catch_unwind, AssertUnwindSafe};
use std::path::{Path, PathBuf};
use std::sync::{Arc, OnceLock};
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

struct Opening<T>(Arc<OnceLock<Result<T, String>>>);

type DatabaseState = Opening<DbHandle>;

impl<T> Clone for Opening<T> {
    fn clone(&self) -> Self {
        Opening(self.0.clone())
    }
}

impl<T: Clone + Send + Sync + 'static> Opening<T> {
    fn start(open: impl FnOnce() -> Result<T, String> + Send + 'static) -> Self {
        let cell = Arc::new(OnceLock::new());
        let opened = cell.clone();
        let spawned = std::thread::Builder::new()
            .name("db-open".to_string())
            .spawn(move || {
                let result = catch_unwind(AssertUnwindSafe(open)).unwrap_or_else(|_| {
                    Err("the database could not be opened: unexpected error".to_string())
                });
                let _ = opened.set(result);
            });
        if let Err(error) = spawned {
            let _ = cell.set(Err(format!(
                "failed to start opening the database: {error}"
            )));
        }
        Opening(cell)
    }

    fn wait(&self) -> Result<T, String> {
        self.0.wait().clone()
    }
}

async fn blocking<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|error| error.to_string())?
}

async fn with_db<T: Send + 'static>(
    state: tauri::State<'_, DatabaseState>,
    work: impl FnOnce(DbHandle) -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    let state = state.inner().clone();
    blocking(move || work(state.wait()?)).await
}

// The secure store is set up by the opening thread, so wait for it even if opening failed.
async fn with_secrets<T: Send + 'static>(
    state: tauri::State<'_, DatabaseState>,
    work: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    let state = state.inner().clone();
    blocking(move || {
        let _ = state.wait();
        work()
    })
    .await
}

fn check_passphrase(passphrase: &str) -> Result<(), String> {
    if passphrase.chars().count() < db::backup::PASSPHRASE_MIN_LEN {
        return Err(format!(
            "passphrase must be at least {} characters",
            db::backup::PASSPHRASE_MIN_LEN
        ));
    }
    Ok(())
}

#[tauri::command]
async fn db_begin(db: tauri::State<'_, DatabaseState>) -> Result<u64, String> {
    with_db(db, |db| db.begin()).await
}

#[tauri::command]
async fn db_exec(
    db: tauri::State<'_, DatabaseState>,
    sql: String,
    params: Vec<serde_json::Value>,
    method: Method,
    tx_id: Option<u64>,
) -> Result<db::ExecResult, String> {
    with_db(db, move |db| db.exec(sql, params, method, tx_id)).await
}

#[tauri::command]
async fn db_commit(db: tauri::State<'_, DatabaseState>, tx_id: u64) -> Result<(), String> {
    with_db(db, move |db| db.commit(tx_id)).await
}

#[tauri::command]
async fn db_rollback(db: tauri::State<'_, DatabaseState>, tx_id: u64) -> Result<(), String> {
    with_db(db, move |db| db.rollback(tx_id)).await
}

#[tauri::command]
async fn db_import(
    db: tauri::State<'_, DatabaseState>,
    source_path: String,
    replace: bool,
) -> Result<db::import::ImportResult, String> {
    with_db(db, move |db| {
        db.import(PathBuf::from(source_path), None, replace)
    })
    .await
}

#[tauri::command]
async fn db_import_plan(
    db: tauri::State<'_, DatabaseState>,
    source_path: String,
) -> Result<db::import::ImportPlan, String> {
    with_db(db, move |db| {
        db.import_plan(PathBuf::from(source_path), None)
    })
    .await
}

#[tauri::command]
async fn db_backup(
    db: tauri::State<'_, DatabaseState>,
    dest_path: String,
    passphrase: String,
) -> Result<(), String> {
    with_db(db, move |db| {
        db.backup(PathBuf::from(dest_path), passphrase)
    })
    .await
}

#[tauri::command]
async fn db_restore_plan(
    db: tauri::State<'_, DatabaseState>,
    source_path: String,
    passphrase: String,
) -> Result<db::import::ImportPlan, String> {
    with_db(db, move |db| {
        check_passphrase(&passphrase)?;
        db.import_plan(PathBuf::from(source_path), Some(passphrase))
    })
    .await
}

#[tauri::command]
async fn db_restore(
    db: tauri::State<'_, DatabaseState>,
    source_path: String,
    passphrase: String,
) -> Result<db::import::ImportResult, String> {
    with_db(db, move |db| {
        check_passphrase(&passphrase)?;
        db.import(PathBuf::from(source_path), Some(passphrase), true)
    })
    .await
}

#[tauri::command]
async fn db_erase_all(db: tauri::State<'_, DatabaseState>, confirm: String) -> Result<(), String> {
    with_db(db, move |db| db.erase_all(confirm)).await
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
async fn db_status(db: tauri::State<'_, DatabaseState>) -> Result<db::DbStatus, String> {
    with_db(db, |db| Ok(db.status())).await
}

#[tauri::command]
async fn secret_get(
    db: tauri::State<'_, DatabaseState>,
    name: String,
) -> Result<Option<String>, String> {
    with_secrets(db, move || db::secret_get(&name)).await
}

#[tauri::command]
async fn secret_set(
    db: tauri::State<'_, DatabaseState>,
    name: String,
    value: String,
) -> Result<(), String> {
    with_secrets(db, move || db::secret_set(&name, &value)).await
}

#[tauri::command]
async fn secret_delete(db: tauri::State<'_, DatabaseState>, name: String) -> Result<(), String> {
    with_secrets(db, move || db::secret_delete(&name)).await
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
            let database_directory = directory.clone();
            app.manage(DatabaseState::start(move || {
                open_database(&database_directory?)
            }));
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
            // Last: the page calls commands right away, so their state must already be managed.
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
    use super::Opening;
    use std::sync::mpsc;
    use std::time::Duration;

    fn wait_in_background(opening: &Opening<u8>) -> mpsc::Receiver<Result<u8, String>> {
        let opening = opening.clone();
        let (sender, receiver) = mpsc::channel();
        std::thread::spawn(move || sender.send(opening.wait()));
        receiver
    }

    fn receive(receiver: &mpsc::Receiver<Result<u8, String>>) -> Result<u8, String> {
        receiver.recv_timeout(Duration::from_secs(5)).unwrap()
    }

    #[test]
    fn waiter_gets_the_result_once_opening_finishes() {
        let (finish, finished) = mpsc::channel::<()>();
        let opening = Opening::start(move || {
            finished.recv().unwrap();
            Ok(7)
        });
        let waiter = wait_in_background(&opening);
        assert!(waiter.recv_timeout(Duration::from_millis(50)).is_err());
        finish.send(()).unwrap();
        assert_eq!(receive(&waiter), Ok(7));
        assert_eq!(opening.wait(), Ok(7));
    }

    #[test]
    fn every_waiter_gets_the_opening_error() {
        let opening = Opening::<u8>::start(|| Err("locked".to_string()));
        let waiters = [wait_in_background(&opening), wait_in_background(&opening)];
        for waiter in &waiters {
            assert_eq!(receive(waiter), Err("locked".to_string()));
        }
    }

    #[test]
    fn panicking_open_gives_an_error_instead_of_hanging() {
        let opening = Opening::<u8>::start(|| panic!("boom"));
        let error = receive(&wait_in_background(&opening)).unwrap_err();
        assert!(error.contains("could not be opened"));
    }

    #[test]
    fn windows_wait_for_setup() {
        let config: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        let windows = config["app"]["windows"].as_array().unwrap();
        assert!(windows.iter().all(|window| window["create"] == false));
    }
}
