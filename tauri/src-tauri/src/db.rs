use std::collections::VecDeque;
use std::fs::{self, File};
use std::io::Read;

#[cfg(not(any(target_os = "macos", target_os = "android")))]
use std::fs::OpenOptions;
#[cfg(not(any(target_os = "macos", target_os = "android")))]
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use hex::encode as hex_encode;
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use serde_json::Value as JsonValue;

pub mod backup;
pub mod erase;
pub mod import;

pub trait KeySource: Send + Sync {
    fn key(&self) -> Result<Vec<u8>, String>;

    fn on_database_opened(&self, _key: &[u8]) -> Result<(), String> {
        Ok(())
    }
}

pub trait SecureStore: Send + Sync {
    fn get_secret(&self, service: &str, user: &str) -> Result<Option<Vec<u8>>, String>;
    fn set_secret(&self, service: &str, user: &str, secret: &[u8]) -> Result<(), String>;
    #[allow(dead_code)]
    fn delete(&self, service: &str, user: &str) -> Result<(), String>;
}

pub struct KeyringStore;

impl SecureStore for KeyringStore {
    fn get_secret(&self, service: &str, user: &str) -> Result<Option<Vec<u8>>, String> {
        let entry = keyring_core::Entry::new(service, user)
            .map_err(|error| format!("secure store unavailable: {error}"))?;
        match entry.get_secret() {
            Ok(secret) => Ok(Some(secret)),
            Err(keyring_core::Error::NoEntry) => Ok(None),
            Err(error) => Err(format!("secure store read failed: {error}")),
        }
    }

    fn set_secret(&self, service: &str, user: &str, secret: &[u8]) -> Result<(), String> {
        let entry = keyring_core::Entry::new(service, user)
            .map_err(|error| format!("secure store unavailable: {error}"))?;
        entry
            .set_secret(secret)
            .map_err(|error| format!("secure store write failed: {error}"))
    }

    fn delete(&self, service: &str, user: &str) -> Result<(), String> {
        let entry = keyring_core::Entry::new(service, user)
            .map_err(|error| format!("secure store unavailable: {error}"))?;
        match entry.delete_credential() {
            Ok(()) => Ok(()),
            Err(keyring_core::Error::NoEntry) => Ok(()),
            Err(error) => Err(format!("secure store delete failed: {error}")),
        }
    }
}

const MAX_SECRET_VALUE_BYTES: usize = 8192;

fn validate_secret_name(name: &str) -> Result<(), String> {
    let mut chars = name.chars();
    let Some(first) = chars.next() else {
        return Err("secret name is invalid".to_string());
    };
    if !first.is_ascii_lowercase() {
        return Err("secret name is invalid".to_string());
    }
    let mut len = 1usize;
    for c in chars {
        if !(c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_') {
            return Err("secret name is invalid".to_string());
        }
        len += 1;
        if len > 64 {
            return Err("secret name is invalid".to_string());
        }
    }
    if len < 2 {
        return Err("secret name is invalid".to_string());
    }
    Ok(())
}

fn secret_user(name: &str) -> Result<String, String> {
    validate_secret_name(name)?;
    Ok(format!("secret:{name}"))
}

pub fn secret_get_with_store(
    store: &dyn SecureStore,
    name: &str,
) -> Result<Option<String>, String> {
    let user = secret_user(name)?;
    let value = store.get_secret(crate::profile::secret_service(), &user)?;
    match value {
        Some(bytes) => String::from_utf8(bytes)
            .map(Some)
            .map_err(|_| "stored secret is not valid UTF-8".to_string()),
        None => Ok(None),
    }
}

pub fn secret_set_with_store(
    store: &dyn SecureStore,
    name: &str,
    value: &str,
) -> Result<(), String> {
    let user = secret_user(name)?;
    if value.len() > MAX_SECRET_VALUE_BYTES {
        return Err("secret value is too large".to_string());
    }
    store.set_secret(crate::profile::secret_service(), &user, value.as_bytes())
}

pub fn secret_delete_with_store(store: &dyn SecureStore, name: &str) -> Result<(), String> {
    let user = secret_user(name)?;
    store.delete(crate::profile::secret_service(), &user)
}

pub fn secret_get(name: &str) -> Result<Option<String>, String> {
    secret_get_with_store(&KeyringStore, name)
}

pub fn secret_set(name: &str, value: &str) -> Result<(), String> {
    secret_set_with_store(&KeyringStore, name, value)
}

pub fn secret_delete(name: &str) -> Result<(), String> {
    secret_delete_with_store(&KeyringStore, name)
}

pub struct KeychainKeySource {
    store: Box<dyn SecureStore>,
    service: String,
    user: String,
    interim_key_path: PathBuf,
    database_path: PathBuf,
}

impl KeychainKeySource {
    pub fn new(app_data: impl Into<PathBuf>) -> Self {
        Self::with_store(Box::new(KeyringStore), app_data)
    }

    pub fn with_store(store: Box<dyn SecureStore>, app_data: impl Into<PathBuf>) -> Self {
        let app_data = app_data.into();
        Self {
            store,
            service: crate::profile::secret_service().to_string(),
            user: "sqlcipher-db-key".to_string(),
            interim_key_path: app_data.join("db.key"),
            database_path: app_data.join("finance.sqlite"),
        }
    }

    fn read_interim_key(&self) -> Result<Vec<u8>, String> {
        let key = fs::read(&self.interim_key_path)
            .map_err(|error| format!("failed to read interim key file: {error}"))?;
        validate_key_len(&key, &self.interim_key_path.display().to_string())?;
        Ok(key)
    }

    fn write_and_verify_key(&self, key: &[u8]) -> Result<(), String> {
        self.store.set_secret(&self.service, &self.user, key)?;
        let read_back = self
            .store
            .get_secret(&self.service, &self.user)?
            .ok_or_else(|| "secure store returned no key after writing".to_string())?;
        validate_key_len(&read_back, "secure store")?;
        if read_back != key {
            return Err("secure store read-back did not match the stored key".to_string());
        }
        Ok(())
    }
}

impl KeySource for KeychainKeySource {
    fn key(&self) -> Result<Vec<u8>, String> {
        if let Some(key) = self.store.get_secret(&self.service, &self.user)? {
            validate_key_len(&key, "secure store")?;
            return Ok(key);
        }
        if self.interim_key_path.exists() {
            let key = self.read_interim_key()?;
            self.write_and_verify_key(&key)?;
            return Ok(key);
        }
        if self.database_path.exists() {
            return Err(format!(
                "database exists at {} but its key is missing from the secure store and no db.key exists; refusing to generate a new key",
                self.database_path.display()
            ));
        }
        let mut key = vec![0u8; 32];
        getrandom::fill(&mut key)
            .map_err(|error| format!("failed to generate database key: {error}"))?;
        self.write_and_verify_key(&key)?;
        Ok(key)
    }

    fn on_database_opened(&self, _key: &[u8]) -> Result<(), String> {
        if self.interim_key_path.exists() {
            if let Err(error) = fs::remove_file(&self.interim_key_path) {
                eprintln!(
                    "failed to delete interim key file {}: {error}",
                    self.interim_key_path.display()
                );
            }
        }
        Ok(())
    }
}

fn validate_key_len(key: &[u8], source: &str) -> Result<(), String> {
    if key.len() != 32 {
        return Err(format!(
            "database key from {source} must be exactly 32 bytes"
        ));
    }
    Ok(())
}

#[cfg(not(any(target_os = "macos", target_os = "android")))]
pub struct FileKeySource {
    path: PathBuf,
}

#[cfg(not(any(target_os = "macos", target_os = "android")))]
impl FileKeySource {
    pub fn new(path: impl Into<PathBuf>) -> Self {
        Self { path: path.into() }
    }
}

#[cfg(not(any(target_os = "macos", target_os = "android")))]
impl KeySource for FileKeySource {
    fn key(&self) -> Result<Vec<u8>, String> {
        if self.path.exists() {
            let key = fs::read(&self.path)
                .map_err(|error| format!("failed to read database key: {error}"))?;
            if key.len() != 32 {
                return Err(format!(
                    "database key file {} must contain 32 bytes",
                    self.path.display()
                ));
            }
            set_private_permissions(&self.path)?;
            return Ok(key);
        }
        let mut key = vec![0u8; 32];
        getrandom::fill(&mut key)
            .map_err(|error| format!("failed to generate database key: {error}"))?;
        let mut file = create_key_file(&self.path)?;
        file.write_all(&key)
            .map_err(|error| format!("failed to write database key: {error}"))?;
        Ok(key)
    }
}

#[cfg(all(not(any(target_os = "macos", target_os = "android")), unix))]
fn create_key_file(path: &Path) -> Result<File, String> {
    use std::os::unix::fs::OpenOptionsExt;
    OpenOptions::new()
        .write(true)
        .create_new(true)
        .mode(0o600)
        .open(path)
        .map_err(|error| format!("failed to write database key: {error}"))
}

#[cfg(all(not(any(target_os = "macos", target_os = "android")), not(unix)))]
fn create_key_file(path: &Path) -> Result<File, String> {
    OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(path)
        .map_err(|error| format!("failed to write database key: {error}"))
}

#[cfg(all(not(any(target_os = "macos", target_os = "android")), unix))]
fn set_private_permissions(path: &Path) -> Result<(), String> {
    use std::os::unix::fs::PermissionsExt;
    let permissions = fs::Permissions::from_mode(0o600);
    fs::set_permissions(path, permissions)
        .map_err(|error| format!("failed to set database key permissions: {error}"))
}

#[cfg(all(not(any(target_os = "macos", target_os = "android")), not(unix)))]
fn set_private_permissions(_path: &Path) -> Result<(), String> {
    Ok(())
}

#[derive(Clone, Serialize)]
pub struct DbStatus {
    pub path: String,
    pub encrypted: bool,
    pub cipher_version: String,
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Method {
    Run,
    All,
    Get,
    Values,
}

#[derive(Debug, Serialize)]
pub struct ExecResult {
    pub rows: JsonValue,
}

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum RequestKind {
    Begin,
    Exec {
        sql: String,
        params: Vec<JsonValue>,
        method: Method,
        tx_id: Option<u64>,
    },
    Commit {
        tx_id: u64,
    },
    Rollback {
        tx_id: u64,
    },
    Import {
        source_path: PathBuf,
        source_key: Option<String>,
        replace: bool,
    },
    ImportPlan {
        source_path: PathBuf,
        source_key: Option<String>,
    },
    Backup {
        dest_path: PathBuf,
        passphrase: String,
    },
    Erase {
        confirm: String,
    },
    Shutdown,
}

struct Request {
    kind: RequestKind,
    reply: Sender<Result<Reply, String>>,
}

enum Reply {
    Begin(u64),
    Exec(ExecResult),
    Import(import::ImportResult),
    ImportPlan(import::ImportPlan),
    Ok,
}

struct ActiveTransaction {
    id: u64,
    last_activity: Instant,
}

struct Inner {
    tx: Mutex<Sender<Request>>,
    path: PathBuf,
    cipher_version: String,
    worker: Mutex<Option<thread::JoinHandle<()>>>,
}

#[derive(Clone)]
pub struct DbHandle {
    inner: Arc<Inner>,
}

impl DbHandle {
    pub fn open(
        path: PathBuf,
        key_source: &dyn KeySource,
        timeout: Duration,
    ) -> Result<Self, String> {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)
                .map_err(|error| format!("failed to create app data directory: {error}"))?;
        }
        let key = key_source.key()?;
        let (connection, cipher_version) = open_connection(&path, &key)?;
        key_source.on_database_opened(&key)?;
        let database_path = path.clone();
        let (tx, rx) = mpsc::channel();
        let worker = thread::Builder::new()
            .name("personal-finance-db".to_string())
            .spawn(move || worker_loop(connection, timeout, rx, database_path))
            .map_err(|error| format!("failed to start database worker: {error}"))?;
        Ok(Self {
            inner: Arc::new(Inner {
                tx: Mutex::new(tx),
                path,
                cipher_version,
                worker: Mutex::new(Some(worker)),
            }),
        })
    }

    fn send(&self, kind: RequestKind) -> Result<Reply, String> {
        let (reply_tx, reply_rx) = mpsc::channel();
        {
            let sender = self
                .inner
                .tx
                .lock()
                .map_err(|_| "database worker lock poisoned".to_string())?;
            sender
                .send(Request {
                    kind,
                    reply: reply_tx,
                })
                .map_err(|_| "database worker stopped".to_string())?;
        }
        reply_rx
            .recv()
            .map_err(|_| "database worker stopped".to_string())?
    }

    pub fn begin(&self) -> Result<u64, String> {
        match self.send(RequestKind::Begin)? {
            Reply::Begin(id) => Ok(id),
            _ => Err("database worker returned an unexpected reply".to_string()),
        }
    }

    pub fn exec(
        &self,
        sql: String,
        params: Vec<JsonValue>,
        method: Method,
        tx_id: Option<u64>,
    ) -> Result<ExecResult, String> {
        match self.send(RequestKind::Exec {
            sql,
            params,
            method,
            tx_id,
        })? {
            Reply::Exec(result) => Ok(result),
            _ => Err("database worker returned an unexpected reply".to_string()),
        }
    }

    pub fn commit(&self, tx_id: u64) -> Result<(), String> {
        match self.send(RequestKind::Commit { tx_id })? {
            Reply::Ok => Ok(()),
            _ => Err("database worker returned an unexpected reply".to_string()),
        }
    }

    pub fn rollback(&self, tx_id: u64) -> Result<(), String> {
        match self.send(RequestKind::Rollback { tx_id })? {
            Reply::Ok => Ok(()),
            _ => Err("database worker returned an unexpected reply".to_string()),
        }
    }

    pub fn import(
        &self,
        source_path: PathBuf,
        source_key: Option<String>,
        replace: bool,
    ) -> Result<import::ImportResult, String> {
        match self.send(RequestKind::Import {
            source_path,
            source_key,
            replace,
        })? {
            Reply::Import(result) => Ok(result),
            _ => Err("database worker returned an unexpected reply".to_string()),
        }
    }

    pub fn import_plan(
        &self,
        source_path: PathBuf,
        source_key: Option<String>,
    ) -> Result<import::ImportPlan, String> {
        match self.send(RequestKind::ImportPlan {
            source_path,
            source_key,
        })? {
            Reply::ImportPlan(result) => Ok(result),
            _ => Err("database worker returned an unexpected reply".to_string()),
        }
    }

    pub fn backup(&self, dest_path: PathBuf, passphrase: String) -> Result<(), String> {
        self.send(RequestKind::Backup {
            dest_path,
            passphrase,
        })?;
        Ok(())
    }

    pub fn erase_all(&self, confirm: String) -> Result<(), String> {
        self.send(RequestKind::Erase { confirm })?;
        Ok(())
    }

    pub fn status(&self) -> DbStatus {
        DbStatus {
            path: self.inner.path.display().to_string(),
            encrypted: is_encrypted(&self.inner.path),
            cipher_version: self.inner.cipher_version.clone(),
        }
    }
}

impl Drop for Inner {
    fn drop(&mut self) {
        if let Ok(sender) = self.tx.lock() {
            let (reply_tx, _) = mpsc::channel();
            let _ = sender.send(Request {
                kind: RequestKind::Shutdown,
                reply: reply_tx,
            });
        }
        if let Ok(mut handle) = self.worker.lock() {
            if let Some(worker) = handle.take() {
                let _ = worker.join();
            }
        }
    }
}

fn open_connection(path: &Path, key: &[u8]) -> Result<(Connection, String), String> {
    let connection =
        Connection::open(path).map_err(|error| format!("failed to open database: {error}"))?;
    connection
        .pragma_update(None, "key", format!("x'{}'", hex_encode(key)))
        .map_err(|error| format!("failed to apply database key: {error}"))?;
    connection
        .query_row("SELECT count(*) FROM sqlite_master", [], |row| {
            row.get::<_, i64>(0)
        })
        .map_err(|error| format!("failed to open database (wrong key?): {error}"))?;
    connection
        .busy_timeout(Duration::from_secs(5))
        .map_err(|error| format!("failed to set busy timeout: {error}"))?;
    connection
        .pragma_update(None, "journal_mode", "WAL")
        .map_err(|error| format!("failed to set journal_mode: {error}"))?;
    connection
        .pragma_update(None, "foreign_keys", "ON")
        .map_err(|error| format!("failed to set foreign_keys: {error}"))?;
    if !connection.is_autocommit() {
        connection
            .execute_batch("ROLLBACK")
            .map_err(|error| format!("failed to roll back unfinished transaction: {error}"))?;
    }
    let cipher_version = connection
        .query_row("PRAGMA cipher_version", [], |row| row.get::<_, String>(0))
        .map_err(|error| format!("failed to read cipher_version: {error}"))?;
    Ok((connection, cipher_version))
}

fn tx_id(request: &Request) -> Option<u64> {
    match &request.kind {
        RequestKind::Exec { tx_id, .. } => *tx_id,
        RequestKind::Commit { tx_id } => Some(*tx_id),
        RequestKind::Rollback { tx_id } => Some(*tx_id),
        _ => None,
    }
}

fn has_runnable(pending: &VecDeque<Request>, active: Option<&ActiveTransaction>) -> bool {
    if pending.is_empty() {
        return false;
    }
    match active {
        Some(_) => pending.iter().any(|request| tx_id(request).is_some()),
        None => true,
    }
}

fn worker_loop(
    mut connection: Connection,
    timeout: Duration,
    rx: Receiver<Request>,
    database_path: PathBuf,
) {
    let mut active: Option<ActiveTransaction> = None;
    let mut pending: VecDeque<Request> = VecDeque::new();
    let mut next_tx_id: u64 = 1;
    'worker: loop {
        if pending
            .iter()
            .any(|request| matches!(request.kind, RequestKind::Shutdown))
        {
            if active.is_some() {
                let _ = connection.execute_batch("ROLLBACK");
            }
            break 'worker;
        }
        if !has_runnable(&pending, active.as_ref()) {
            let wait = active
                .as_ref()
                .map(|transaction| timeout.saturating_sub(transaction.last_activity.elapsed()))
                .unwrap_or(Duration::from_secs(3600));
            match rx.recv_timeout(wait) {
                Ok(request) => pending.push_back(request),
                Err(RecvTimeoutError::Timeout) => {}
                Err(RecvTimeoutError::Disconnected) => break 'worker,
            }
        }
        loop {
            if let Some(active_transaction) = active.as_ref() {
                let active_id = active_transaction.id;
                // Requests carrying a tx id run before queued statements that must wait for the transaction.
                if let Some(index) = pending
                    .iter()
                    .position(|request| tx_id(request) == Some(active_id))
                {
                    let request = pending.remove(index).unwrap();
                    handle_active(request, &mut active, &mut connection);
                    continue;
                }
                if let Some(index) = pending
                    .iter()
                    .position(|request| matches!(tx_id(request), Some(id) if id != active_id))
                {
                    let request = pending.remove(index).unwrap();
                    let id = tx_id(&request).unwrap_or(active_id);
                    let _ = request.reply.send(Err(format!("unknown transaction {id}")));
                    continue;
                }
                break;
            }
            let Some(request) = pending.pop_front() else {
                break;
            };
            if tx_id(&request).is_some() {
                let id = tx_id(&request).unwrap_or(0);
                let _ = request.reply.send(Err(format!("unknown transaction {id}")));
                continue;
            }
            match request.kind {
                RequestKind::Begin => match connection.execute_batch("BEGIN IMMEDIATE") {
                    Ok(()) => {
                        let id = next_tx_id;
                        next_tx_id = next_tx_id.wrapping_add(1);
                        active = Some(ActiveTransaction {
                            id,
                            last_activity: Instant::now(),
                        });
                        let _ = request.reply.send(Ok(Reply::Begin(id)));
                    }
                    Err(error) => {
                        let _ = request
                            .reply
                            .send(Err(format!("failed to begin transaction: {error}")));
                    }
                },
                RequestKind::Exec {
                    sql,
                    params,
                    method,
                    ..
                } => {
                    let result = execute(&connection, &sql, &params, method);
                    let _ = request.reply.send(result.map(Reply::Exec));
                }
                RequestKind::Commit { tx_id } => {
                    let _ = request
                        .reply
                        .send(Err(format!("unknown transaction {tx_id}")));
                }
                RequestKind::Rollback { tx_id } => {
                    let _ = request
                        .reply
                        .send(Err(format!("unknown transaction {tx_id}")));
                }
                RequestKind::Import {
                    source_path,
                    source_key,
                    replace,
                } => {
                    let result = import::run_import(
                        &mut connection,
                        &source_path,
                        source_key.as_deref(),
                        replace,
                    );
                    let _ = request.reply.send(result.map(Reply::Import));
                }
                RequestKind::ImportPlan {
                    source_path,
                    source_key,
                } => {
                    let result =
                        import::build_plan(&connection, &source_path, source_key.as_deref());
                    let _ = request.reply.send(result.map(Reply::ImportPlan));
                }
                RequestKind::Backup {
                    dest_path,
                    passphrase,
                } => {
                    let result = backup::backup_database(
                        &connection,
                        &dest_path,
                        &passphrase,
                        &database_path,
                    );
                    let _ = request.reply.send(result.map(|_| Reply::Ok));
                }
                RequestKind::Erase { confirm } => {
                    let result = erase::erase_all_data(&mut connection, &confirm);
                    let _ = request.reply.send(result.map(|_| Reply::Ok));
                }
                RequestKind::Shutdown => break 'worker,
            }
        }
        if let Some(transaction) = active.as_ref() {
            if transaction.last_activity.elapsed() > timeout {
                let _ = connection.execute_batch("ROLLBACK");
                active = None;
            }
        }
    }
}

fn handle_active(
    request: Request,
    active: &mut Option<ActiveTransaction>,
    connection: &mut Connection,
) {
    let active_id = active
        .as_ref()
        .map(|transaction| transaction.id)
        .unwrap_or(0);
    match request.kind {
        RequestKind::Exec {
            sql,
            params,
            method,
            tx_id,
            ..
        } => {
            if tx_id != Some(active_id) {
                let _ = request
                    .reply
                    .send(Err(format!("unknown transaction {tx_id:?}")));
                return;
            }
            let result = execute(connection, &sql, &params, method);
            if let Some(transaction) = active.as_mut() {
                transaction.last_activity = Instant::now();
            }
            let _ = request.reply.send(result.map(Reply::Exec));
        }
        RequestKind::Commit { tx_id } => {
            if tx_id != active_id {
                let _ = request
                    .reply
                    .send(Err(format!("unknown transaction {tx_id}")));
                return;
            }
            let result = connection.execute_batch("COMMIT");
            if result.is_ok() {
                *active = None;
            } else if let Some(transaction) = active.as_mut() {
                transaction.last_activity = Instant::now();
            }
            let _ = request
                .reply
                .send(result.map(|_| Reply::Ok).map_err(|error| error.to_string()));
        }
        RequestKind::Rollback { tx_id } => {
            if tx_id != active_id {
                let _ = request
                    .reply
                    .send(Err(format!("unknown transaction {tx_id}")));
                return;
            }
            let result = connection.execute_batch("ROLLBACK");
            *active = None;
            let _ = request
                .reply
                .send(result.map(|_| Reply::Ok).map_err(|error| error.to_string()));
        }
        RequestKind::Import { .. }
        | RequestKind::ImportPlan { .. }
        | RequestKind::Backup { .. }
        | RequestKind::Erase { .. }
        | RequestKind::Begin
        | RequestKind::Shutdown => {
            let _ = request.reply.send(Err(
                "unexpected request while a transaction is active".to_string()
            ));
        }
    }
}

fn execute(
    connection: &Connection,
    sql: &str,
    params: &[JsonValue],
    method: Method,
) -> Result<ExecResult, String> {
    let params = to_sql_params(params)?;
    let mut statement = connection.prepare(sql).map_err(|error| error.to_string())?;
    match method {
        Method::Run => {
            statement
                .execute(rusqlite::params_from_iter(params))
                .map_err(|error| error.to_string())?;
            Ok(ExecResult {
                rows: JsonValue::Array(Vec::new()),
            })
        }
        Method::All | Method::Values => {
            let mut rows = statement
                .query(rusqlite::params_from_iter(params))
                .map_err(|error| error.to_string())?;
            let mut result = Vec::new();
            while let Some(row) = rows.next().map_err(|error| error.to_string())? {
                result.push(JsonValue::Array(read_row(row)?));
            }
            Ok(ExecResult {
                rows: JsonValue::Array(result),
            })
        }
        Method::Get => {
            let mut rows = statement
                .query(rusqlite::params_from_iter(params))
                .map_err(|error| error.to_string())?;
            if let Some(row) = rows.next().map_err(|error| error.to_string())? {
                Ok(ExecResult {
                    rows: JsonValue::Array(read_row(row)?),
                })
            } else {
                Ok(ExecResult {
                    rows: JsonValue::Null,
                })
            }
        }
    }
}

fn read_row(row: &rusqlite::Row<'_>) -> Result<Vec<JsonValue>, String> {
    let mut values = Vec::new();
    for index in 0..row.as_ref().column_count() {
        let value: rusqlite::types::Value = row.get(index).map_err(|error| error.to_string())?;
        values.push(sql_to_json(value));
    }
    Ok(values)
}

fn to_sql_params(params: &[JsonValue]) -> Result<Vec<rusqlite::types::Value>, String> {
    params.iter().map(json_to_sql).collect()
}

fn json_to_sql(value: &JsonValue) -> Result<rusqlite::types::Value, String> {
    match value {
        JsonValue::Null => Ok(rusqlite::types::Value::Null),
        JsonValue::Bool(value) => Ok(rusqlite::types::Value::Integer(if *value { 1 } else { 0 })),
        JsonValue::Number(value) => {
            if let Some(integer) = value.as_i64() {
                Ok(rusqlite::types::Value::Integer(integer))
            } else if let Some(real) = value.as_f64() {
                Ok(rusqlite::types::Value::Real(real))
            } else {
                Err(format!("unsupported SQL number parameter: {value}"))
            }
        }
        JsonValue::String(value) => Ok(rusqlite::types::Value::Text(value.clone())),
        _ => Err(format!("unsupported SQL parameter: {value}")),
    }
}

fn sql_to_json(value: rusqlite::types::Value) -> JsonValue {
    match value {
        rusqlite::types::Value::Null => JsonValue::Null,
        rusqlite::types::Value::Integer(value) => JsonValue::Number(value.into()),
        rusqlite::types::Value::Real(value) => serde_json::Number::from_f64(value)
            .map(JsonValue::Number)
            .unwrap_or(JsonValue::Null),
        rusqlite::types::Value::Text(value) => JsonValue::String(value),
        rusqlite::types::Value::Blob(value) => JsonValue::Array(
            value
                .into_iter()
                .map(|byte| JsonValue::Number(byte.into()))
                .collect(),
        ),
    }
}

fn is_encrypted(path: &Path) -> bool {
    let mut header = [0u8; 16];
    match File::open(path).and_then(|mut file| file.read_exact(&mut header)) {
        Ok(_) => &header != b"SQLite format 3\0",
        Err(_) => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::BTreeMap;
    use std::sync::mpsc::channel;
    use tempfile::tempdir;

    struct FixedKeySource {
        key: Vec<u8>,
    }

    impl KeySource for FixedKeySource {
        fn key(&self) -> Result<Vec<u8>, String> {
            Ok(self.key.clone())
        }
    }

    fn test_db(timeout: Duration) -> (tempfile::TempDir, DbHandle) {
        let directory = tempdir().unwrap();
        let path = directory.path().join("finance.sqlite");
        let handle = DbHandle::open(path, &FixedKeySource { key: vec![7; 32] }, timeout).unwrap();
        (directory, handle)
    }

    fn run(handle: &DbHandle, sql: &str, params: Vec<JsonValue>) -> ExecResult {
        handle
            .exec(sql.to_string(), params, Method::Run, None)
            .unwrap()
    }

    fn count(handle: &DbHandle, table: &str) -> i64 {
        let result = handle
            .exec(
                format!("SELECT count(*) FROM {table}"),
                Vec::new(),
                Method::Values,
                None,
            )
            .unwrap();
        result.rows[0][0].as_i64().unwrap()
    }

    type Secrets = BTreeMap<(String, String), Vec<u8>>;

    #[derive(Clone, Default)]
    struct MemoryStore {
        secrets: Arc<Mutex<Secrets>>,
        fail: Arc<Mutex<Option<String>>>,
    }

    impl MemoryStore {
        fn stored_key(&self) -> Option<Vec<u8>> {
            self.secrets
                .lock()
                .unwrap()
                .get(&(
                    crate::profile::secret_service().to_string(),
                    "sqlcipher-db-key".to_string(),
                ))
                .cloned()
        }
    }

    impl SecureStore for MemoryStore {
        fn get_secret(&self, service: &str, user: &str) -> Result<Option<Vec<u8>>, String> {
            if let Some(error) = self.fail.lock().unwrap().clone() {
                return Err(error);
            }
            Ok(self
                .secrets
                .lock()
                .unwrap()
                .get(&(service.to_string(), user.to_string()))
                .cloned())
        }

        fn set_secret(&self, service: &str, user: &str, secret: &[u8]) -> Result<(), String> {
            if let Some(error) = self.fail.lock().unwrap().clone() {
                return Err(error);
            }
            self.secrets
                .lock()
                .unwrap()
                .insert((service.to_string(), user.to_string()), secret.to_vec());
            Ok(())
        }

        fn delete(&self, service: &str, user: &str) -> Result<(), String> {
            if let Some(error) = self.fail.lock().unwrap().clone() {
                return Err(error);
            }
            self.secrets
                .lock()
                .unwrap()
                .remove(&(service.to_string(), user.to_string()));
            Ok(())
        }
    }

    #[test]
    fn keychain_first_run_stores_random_key() {
        let directory = tempdir().unwrap();
        let store = MemoryStore::default();
        let source = KeychainKeySource::with_store(Box::new(store.clone()), directory.path());
        let key = source.key().unwrap();
        assert_eq!(key.len(), 32);
        assert_eq!(store.stored_key(), Some(key));
    }

    #[test]
    fn keychain_second_run_returns_same_key() {
        let directory = tempdir().unwrap();
        let store = MemoryStore::default();
        let first = KeychainKeySource::with_store(Box::new(store.clone()), directory.path())
            .key()
            .unwrap();
        let second = KeychainKeySource::with_store(Box::new(store.clone()), directory.path())
            .key()
            .unwrap();
        assert_eq!(first, second);
    }

    #[test]
    fn keychain_interim_migration_deletes_db_key_after_open() {
        let directory = tempdir().unwrap();
        let db_key = directory.path().join("db.key");
        let key = vec![4; 32];
        std::fs::write(&db_key, &key).unwrap();
        let store = MemoryStore::default();
        let source = KeychainKeySource::with_store(Box::new(store.clone()), directory.path());
        let database = DbHandle::open(
            directory.path().join("finance.sqlite"),
            &source,
            Duration::from_secs(30),
        )
        .unwrap();
        drop(database);
        assert!(!db_key.exists());
        assert_eq!(store.stored_key(), Some(key));
    }

    #[test]
    fn keychain_interim_migration_does_not_delete_db_key_when_open_fails() {
        let directory = tempdir().unwrap();
        let db_key = directory.path().join("db.key");
        let database_path = directory.path().join("finance.sqlite");
        let key = vec![5; 32];
        std::fs::write(&db_key, &key).unwrap();
        std::fs::write(&database_path, b"not a sqlcipher database").unwrap();
        let store = MemoryStore::default();
        let source = KeychainKeySource::with_store(Box::new(store.clone()), directory.path());
        assert!(DbHandle::open(database_path, &source, Duration::from_secs(30)).is_err());
        assert!(db_key.exists());
    }

    #[test]
    fn keychain_existing_database_without_key_anywhere_fails_without_generating() {
        let directory = tempdir().unwrap();
        std::fs::write(
            directory.path().join("finance.sqlite"),
            b"SQLite format 3\0",
        )
        .unwrap();
        let store = MemoryStore::default();
        let source = KeychainKeySource::with_store(Box::new(store.clone()), directory.path());
        assert!(source.key().is_err());
        assert!(store.stored_key().is_none());
    }

    #[test]
    fn keychain_store_unavailable_fails_without_file_fallback() {
        let directory = tempdir().unwrap();
        let db_key = directory.path().join("db.key");
        let store = MemoryStore::default();
        *store.fail.lock().unwrap() = Some("secure store unavailable".to_string());
        let source = KeychainKeySource::with_store(Box::new(store.clone()), directory.path());
        let error = source.key().unwrap_err();
        assert!(error.contains("secure store unavailable"));
        assert!(!db_key.exists());
    }

    #[test]
    fn keychain_wrong_length_secure_store_key_fails() {
        let directory = tempdir().unwrap();
        let store = MemoryStore::default();
        store.secrets.lock().unwrap().insert(
            (
                crate::profile::secret_service().to_string(),
                "sqlcipher-db-key".to_string(),
            ),
            vec![1; 31],
        );
        let source = KeychainKeySource::with_store(Box::new(store.clone()), directory.path());
        assert!(source.key().is_err());
    }

    #[test]
    fn keychain_wrong_length_interim_key_fails() {
        let directory = tempdir().unwrap();
        std::fs::write(directory.path().join("db.key"), vec![1; 31]).unwrap();
        let store = MemoryStore::default();
        let source = KeychainKeySource::with_store(Box::new(store.clone()), directory.path());
        assert!(source.key().is_err());
        assert!(store.stored_key().is_none());
    }

    #[test]
    fn keychain_db_key_delete_failure_does_not_stop_startup() {
        let directory = tempdir().unwrap();
        let db_key = directory.path().join("db.key");
        std::fs::create_dir(&db_key).unwrap();
        let store = MemoryStore::default();
        store.secrets.lock().unwrap().insert(
            (
                crate::profile::secret_service().to_string(),
                "sqlcipher-db-key".to_string(),
            ),
            vec![8; 32],
        );
        let source = KeychainKeySource::with_store(Box::new(store.clone()), directory.path());
        let database = DbHandle::open(
            directory.path().join("finance.sqlite"),
            &source,
            Duration::from_secs(30),
        )
        .unwrap();
        drop(database);
        assert!(db_key.exists());
    }

    #[test]
    fn commit_and_rollback() {
        let (_directory, handle) = test_db(Duration::from_secs(30));
        run(&handle, "CREATE TABLE t (id TEXT PRIMARY KEY)", Vec::new());
        let tx = handle.begin().unwrap();
        handle
            .exec(
                "INSERT INTO t (id) VALUES (?1)".to_string(),
                vec![JsonValue::String("one".to_string())],
                Method::Run,
                Some(tx),
            )
            .unwrap();
        handle.commit(tx).unwrap();
        assert_eq!(count(&handle, "t"), 1);

        let tx = handle.begin().unwrap();
        handle
            .exec(
                "INSERT INTO t (id) VALUES (?1)".to_string(),
                vec![JsonValue::String("two".to_string())],
                Method::Run,
                Some(tx),
            )
            .unwrap();
        handle.rollback(tx).unwrap();
        assert_eq!(count(&handle, "t"), 1);
    }

    #[test]
    fn outside_statement_waits_while_transaction_is_open() {
        let (_directory, handle) = test_db(Duration::from_secs(30));
        run(&handle, "CREATE TABLE t (id TEXT PRIMARY KEY)", Vec::new());
        let tx = handle.begin().unwrap();
        handle
            .exec(
                "INSERT INTO t (id) VALUES (?1)".to_string(),
                vec![JsonValue::String("inside".to_string())],
                Method::Run,
                Some(tx),
            )
            .unwrap();

        let (sender, receiver) = channel();
        let worker = handle.clone();
        thread::spawn(move || {
            let result = worker.exec(
                "SELECT count(*) FROM t".to_string(),
                Vec::new(),
                Method::Values,
                None,
            );
            let _ = sender.send(result);
        });
        thread::sleep(Duration::from_millis(100));
        assert!(receiver.try_recv().is_err());
        handle.commit(tx).unwrap();
        let result = receiver
            .recv_timeout(Duration::from_secs(2))
            .unwrap()
            .unwrap();
        assert_eq!(result.rows[0][0], JsonValue::Number(1.into()));
    }

    #[test]
    fn auto_rollback_after_idle_timeout() {
        let (_directory, handle) = test_db(Duration::from_millis(100));
        run(&handle, "CREATE TABLE t (id TEXT PRIMARY KEY)", Vec::new());
        let tx = handle.begin().unwrap();
        handle
            .exec(
                "INSERT INTO t (id) VALUES (?1)".to_string(),
                vec![JsonValue::String("inside".to_string())],
                Method::Run,
                Some(tx),
            )
            .unwrap();
        let (sender, receiver) = channel();
        let worker = handle.clone();
        thread::spawn(move || {
            let result = worker.exec(
                "SELECT count(*) FROM t".to_string(),
                Vec::new(),
                Method::Values,
                None,
            );
            let _ = sender.send(result);
        });
        let result = receiver
            .recv_timeout(Duration::from_secs(2))
            .unwrap()
            .unwrap();
        assert_eq!(result.rows[0][0], JsonValue::Number(0.into()));
        assert!(handle.commit(tx).is_err());
    }

    #[test]
    fn integer_params_are_preserved() {
        let (_directory, handle) = test_db(Duration::from_secs(30));
        run(
            &handle,
            "CREATE TABLE t (amount INTEGER NOT NULL)",
            Vec::new(),
        );
        run(
            &handle,
            "INSERT INTO t (amount) VALUES (?1)",
            vec![JsonValue::Number(9007199254740991i64.into())],
        );
        let result = handle
            .exec(
                "SELECT amount FROM t".to_string(),
                Vec::new(),
                Method::Values,
                None,
            )
            .unwrap();
        assert_eq!(
            result.rows[0][0],
            JsonValue::Number(9007199254740991i64.into())
        );
    }

    #[test]
    fn wrong_key_fails_to_open() {
        let directory = tempdir().unwrap();
        let path = directory.path().join("finance.sqlite");
        let first = DbHandle::open(
            path.clone(),
            &FixedKeySource { key: vec![1; 32] },
            Duration::from_secs(30),
        )
        .unwrap();
        run(&first, "CREATE TABLE t (id TEXT PRIMARY KEY)", Vec::new());
        drop(first);
        let second = DbHandle::open(
            path,
            &FixedKeySource { key: vec![2; 32] },
            Duration::from_secs(30),
        );
        assert!(second.is_err());
    }

    #[test]
    fn encrypted_header() {
        let directory = tempdir().unwrap();
        let path = directory.path().join("finance.sqlite");
        let handle = DbHandle::open(
            path.clone(),
            &FixedKeySource { key: vec![9; 32] },
            Duration::from_secs(30),
        )
        .unwrap();
        run(&handle, "CREATE TABLE t (id TEXT PRIMARY KEY)", Vec::new());
        drop(handle);
        let bytes = fs::read(path).unwrap();
        assert!(!bytes.starts_with(b"SQLite format 3\0"));
    }

    #[test]
    fn get_no_row_is_null() {
        let (_directory, handle) = test_db(Duration::from_secs(30));
        run(&handle, "CREATE TABLE t (id TEXT PRIMARY KEY)", Vec::new());
        let result = handle
            .exec(
                "SELECT id FROM t WHERE id = ?1".to_string(),
                vec![JsonValue::String("missing".to_string())],
                Method::Get,
                None,
            )
            .unwrap();
        assert_eq!(result.rows, JsonValue::Null);
    }

    #[test]
    fn get_matching_row_is_flat_array() {
        let (_directory, handle) = test_db(Duration::from_secs(30));
        run(
            &handle,
            "CREATE TABLE t (id TEXT PRIMARY KEY, amount INTEGER NOT NULL)",
            Vec::new(),
        );
        run(
            &handle,
            "INSERT INTO t (id, amount) VALUES (?1, ?2)",
            vec![
                JsonValue::String("a".to_string()),
                JsonValue::Number(42.into()),
            ],
        );
        let result = handle
            .exec(
                "SELECT id, amount FROM t WHERE id = ?1".to_string(),
                vec![JsonValue::String("a".to_string())],
                Method::Get,
                None,
            )
            .unwrap();
        assert_eq!(result.rows, serde_json::json!(["a", 42]));
    }

    #[test]
    fn exec_with_finished_tx_id_errors() {
        let (_directory, handle) = test_db(Duration::from_secs(30));
        run(&handle, "CREATE TABLE t (id TEXT PRIMARY KEY)", Vec::new());
        let tx = handle.begin().unwrap();
        handle.commit(tx).unwrap();
        let result = handle.exec(
            "SELECT count(*) FROM t".to_string(),
            Vec::new(),
            Method::Values,
            Some(tx),
        );
        assert!(result.is_err());
    }

    #[test]
    fn commit_of_unknown_tx_id_errors() {
        let (_directory, handle) = test_db(Duration::from_secs(30));
        assert!(handle.commit(999).is_err());
    }

    #[test]
    fn second_begin_waits_until_first_transaction_ends() {
        let (_directory, handle) = test_db(Duration::from_secs(30));
        let first = handle.begin().unwrap();
        let (sender, receiver) = channel();
        let worker = handle.clone();
        thread::spawn(move || {
            let _ = sender.send(worker.begin());
        });
        thread::sleep(Duration::from_millis(100));
        assert!(receiver.try_recv().is_err());
        handle.commit(first).unwrap();
        let second = receiver
            .recv_timeout(Duration::from_secs(2))
            .unwrap()
            .unwrap();
        assert!(second > first);
        handle.commit(second).unwrap();
    }

    #[test]
    fn failed_statement_leaves_transaction_usable_for_rollback() {
        let (_directory, handle) = test_db(Duration::from_secs(30));
        run(&handle, "CREATE TABLE t (id TEXT PRIMARY KEY)", Vec::new());
        let tx = handle.begin().unwrap();
        handle
            .exec(
                "INSERT INTO t (id) VALUES (?1)".to_string(),
                vec![JsonValue::String("a".to_string())],
                Method::Run,
                Some(tx),
            )
            .unwrap();
        let failed = handle.exec(
            "INSERT INTO t (id) VALUES (?1)".to_string(),
            vec![JsonValue::String("a".to_string())],
            Method::Run,
            Some(tx),
        );
        assert!(failed.is_err());
        handle.rollback(tx).unwrap();
        assert_eq!(count(&handle, "t"), 0);
    }

    #[test]
    fn secret_store_round_trip_with_fake_store() {
        let store = MemoryStore::default();
        assert_eq!(secret_get_with_store(&store, "groq_api_key").unwrap(), None);
        secret_set_with_store(&store, "groq_api_key", "gsk_test_value").unwrap();
        assert_eq!(
            secret_get_with_store(&store, "groq_api_key").unwrap(),
            Some("gsk_test_value".to_string())
        );
        secret_set_with_store(&store, "groq_api_key", "gsk_new_value").unwrap();
        assert_eq!(
            secret_get_with_store(&store, "groq_api_key").unwrap(),
            Some("gsk_new_value".to_string())
        );
        secret_delete_with_store(&store, "groq_api_key").unwrap();
        assert_eq!(secret_get_with_store(&store, "groq_api_key").unwrap(), None);
    }

    #[test]
    fn secret_store_rejects_invalid_name() {
        let store = MemoryStore::default();
        assert!(secret_get_with_store(&store, "BAD").is_err());
        assert!(secret_get_with_store(&store, "").is_err());
        assert!(secret_get_with_store(&store, "1bad").is_err());
        assert!(secret_set_with_store(&store, "bad-name", "x").is_err());
        assert!(secret_delete_with_store(&store, "bad name").is_err());
    }
}
