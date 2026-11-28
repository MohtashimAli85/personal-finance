mod catalog;
mod download;
mod grammar;
mod session;

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{AppHandle, Manager};

use catalog::{find_model, ModelEntry, MODELS};
use download::{model_file_ready, DownloadManager, DownloadProgress};
use session::SessionManager;

const DEFAULT_IDLE_TIMEOUT: Duration = Duration::from_secs(5 * 60);

#[derive(Clone)]
pub struct LlmState {
    inner: Arc<LlmInner>,
}

struct LlmInner {
    models_dir: PathBuf,
    downloads: DownloadManager,
    session: SessionManager,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LlmStatus {
    pub models: Vec<ModelStatus>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelStatus {
    pub id: String,
    pub name: String,
    pub file_name: String,
    pub size_bytes: u64,
    pub state: ModelState,
}

#[derive(Clone, Debug, Serialize)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum ModelState {
    NotDownloaded,
    Downloading {
        bytes_downloaded: u64,
        total_bytes: u64,
    },
    Ready,
    Loaded,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompleteJsonRequest {
    pub model_id: String,
    pub system: String,
    pub prompt: String,
    pub schema: Value,
    pub max_tokens: Option<i32>,
    pub timeout_ms: Option<u64>,
}

impl LlmState {
    pub fn new(models_dir: PathBuf) -> Self {
        Self::with_idle_timeout(models_dir, DEFAULT_IDLE_TIMEOUT)
    }

    pub fn with_idle_timeout(models_dir: PathBuf, idle_timeout: Duration) -> Self {
        Self {
            inner: Arc::new(LlmInner {
                models_dir,
                downloads: DownloadManager::new(),
                session: SessionManager::with_idle_timeout(idle_timeout),
            }),
        }
    }

    pub fn models_dir(&self) -> &Path {
        &self.inner.models_dir
    }

    pub fn status(&self) -> LlmStatus {
        let models = MODELS
            .iter()
            .map(|model| self.model_status(model))
            .collect();
        LlmStatus { models }
    }

    fn model_status(&self, model: &ModelEntry) -> ModelStatus {
        let state = if let Some(progress) = self.inner.downloads.progress(model.id) {
            ModelState::Downloading {
                bytes_downloaded: progress.bytes_downloaded,
                total_bytes: progress.total_bytes,
            }
        } else {
            let path = self.model_path(model);
            let ready = model_file_ready(&path, model.size_bytes);
            if ready && self.inner.session.is_loaded(&path) {
                ModelState::Loaded
            } else if ready {
                ModelState::Ready
            } else {
                ModelState::NotDownloaded
            }
        };
        ModelStatus {
            id: model.id.to_string(),
            name: model.name.to_string(),
            file_name: model.file_name.to_string(),
            size_bytes: model.size_bytes,
            state,
        }
    }

    fn model_path(&self, model: &ModelEntry) -> PathBuf {
        self.inner.models_dir.join(model.file_name)
    }

    pub async fn download(
        &self,
        app: Option<AppHandle>,
        model_id: &str,
    ) -> Result<ModelStatus, String> {
        let model = find_model(model_id).ok_or_else(|| "unknown model".to_string())?;
        if let Some(progress) = self.inner.downloads.progress(model_id) {
            return Ok(status_from_progress(model, progress));
        }
        let path = self.model_path(model);
        if model_file_ready(&path, model.size_bytes) {
            return Ok(self.model_status(model));
        }
        self.inner
            .downloads
            .download(app, model, &self.inner.models_dir)
            .await?;
        Ok(self.model_status(model))
    }

    pub fn cancel_download(&self, model_id: &str) -> Result<ModelStatus, String> {
        let model = find_model(model_id).ok_or_else(|| "unknown model".to_string())?;
        self.inner.downloads.cancel(model_id);
        Ok(self.model_status(model))
    }

    pub fn delete(&self, model_id: &str) -> Result<ModelStatus, String> {
        let model = find_model(model_id).ok_or_else(|| "unknown model".to_string())?;
        if self.inner.downloads.is_downloading(model_id) {
            return Err("model download is in progress".to_string());
        }
        let path = self.model_path(model);
        if self.inner.session.is_loaded(&path) {
            self.inner.session.unload();
        }
        if path.exists() {
            fs::remove_file(&path).map_err(|error| format!("failed to delete model: {error}"))?;
        }
        let part_path = self
            .inner
            .models_dir
            .join(format!("{}.part", model.file_name));
        if part_path.exists() {
            let _ = fs::remove_file(part_path);
        }
        Ok(self.model_status(model))
    }

    pub fn unload(&self, model_id: &str) -> Result<ModelStatus, String> {
        let model = find_model(model_id).ok_or_else(|| "unknown model".to_string())?;
        let path = self.model_path(model);
        if self.inner.session.is_loaded(&path) {
            self.inner.session.unload();
        }
        Ok(self.model_status(model))
    }

    pub fn unload_if_idle(&self) -> bool {
        self.inner.session.unload_if_idle()
    }

    #[allow(dead_code)]
    pub fn unload_if_idle_at(&self, now: std::time::Instant) -> bool {
        self.inner.session.unload_if_idle_at(now)
    }

    pub fn complete_json(&self, request: CompleteJsonRequest) -> Result<String, String> {
        validate_request(&request)?;
        let model = find_model(&request.model_id).ok_or_else(|| "unknown model".to_string())?;
        let path = self.model_path(model);
        if !model_file_ready(&path, model.size_bytes) {
            if self.inner.downloads.is_downloading(model.id) {
                return Err("model download is in progress".to_string());
            }
            return Err("model not downloaded".to_string());
        }
        let timeout = request.timeout_ms.map(Duration::from_millis);
        self.inner.session.complete_json(
            &path,
            &request.system,
            &request.prompt,
            &request.schema,
            request.max_tokens,
            timeout,
        )
    }
}

fn status_from_progress(model: &ModelEntry, progress: DownloadProgress) -> ModelStatus {
    ModelStatus {
        id: model.id.to_string(),
        name: model.name.to_string(),
        file_name: model.file_name.to_string(),
        size_bytes: model.size_bytes,
        state: ModelState::Downloading {
            bytes_downloaded: progress.bytes_downloaded,
            total_bytes: progress.total_bytes,
        },
    }
}

fn validate_request(request: &CompleteJsonRequest) -> Result<(), String> {
    if request.model_id.trim().is_empty() {
        return Err("modelId is required".to_string());
    }
    if request.system.len() > 32_000 {
        return Err("system prompt is too large".to_string());
    }
    if request.prompt.trim().is_empty() {
        return Err("prompt is required".to_string());
    }
    if request.prompt.len() > 32_000 {
        return Err("prompt is too large".to_string());
    }
    if let Some(max_tokens) = request.max_tokens {
        if !(1..=2048).contains(&max_tokens) {
            return Err("maxTokens must be between 1 and 2048".to_string());
        }
    }
    if let Some(timeout_ms) = request.timeout_ms {
        if !(1..=120_000).contains(&timeout_ms) {
            return Err("timeoutMs must be between 1 and 120000".to_string());
        }
    }
    validate_schema(&request.schema, 0)?;
    Ok(())
}

fn validate_schema(schema: &Value, depth: usize) -> Result<(), String> {
    if depth > 32 {
        return Err("schema is too deep".to_string());
    }
    match schema {
        Value::Object(map) => {
            if map.len() > 128 {
                return Err("schema has too many properties".to_string());
            }
            for value in map.values() {
                validate_schema(value, depth + 1)?;
            }
            Ok(())
        }
        Value::Array(values) => {
            if values.len() > 128 {
                return Err("schema array is too large".to_string());
            }
            for value in values {
                validate_schema(value, depth + 1)?;
            }
            Ok(())
        }
        Value::String(text) if text.len() > 4096 => Err("schema string is too large".to_string()),
        _ => Ok(()),
    }
}

pub fn start_idle_unload_task(app: AppHandle, state: LlmState) {
    let timeout = state.inner.session.idle_timeout();
    let tick = (timeout / 2).clamp(Duration::from_secs(5), Duration::from_secs(60));
    tauri::async_runtime::spawn(async move {
        let mut interval = tokio::time::interval(tick);
        loop {
            interval.tick().await;
            if !app_has_llm_state(&app) {
                break;
            }
            state.unload_if_idle();
        }
    });
}

fn app_has_llm_state(app: &AppHandle) -> bool {
    app.try_state::<LlmState>().is_some()
}

#[tauri::command]
pub async fn llm_status(state: tauri::State<'_, LlmState>) -> Result<LlmStatus, String> {
    Ok(state.status())
}

#[tauri::command]
pub async fn llm_download(
    app: AppHandle,
    state: tauri::State<'_, LlmState>,
    model_id: String,
) -> Result<ModelStatus, String> {
    let model_id = validate_model_id(&model_id)?;
    let models_dir = state.models_dir().to_path_buf();
    state
        .download(Some(app), &model_id)
        .await
        .map_err(|error| sanitize_error(error, &models_dir))
}

#[tauri::command]
pub async fn llm_cancel_download(
    state: tauri::State<'_, LlmState>,
    model_id: String,
) -> Result<ModelStatus, String> {
    let model_id = validate_model_id(&model_id)?;
    let models_dir = state.models_dir().to_path_buf();
    state
        .cancel_download(&model_id)
        .map_err(|error| sanitize_error(error, &models_dir))
}

#[tauri::command]
pub async fn llm_delete(
    state: tauri::State<'_, LlmState>,
    model_id: String,
) -> Result<ModelStatus, String> {
    let model_id = validate_model_id(&model_id)?;
    let models_dir = state.models_dir().to_path_buf();
    state
        .delete(&model_id)
        .map_err(|error| sanitize_error(error, &models_dir))
}

#[tauri::command]
pub async fn llm_unload(
    state: tauri::State<'_, LlmState>,
    model_id: String,
) -> Result<ModelStatus, String> {
    let model_id = validate_model_id(&model_id)?;
    let models_dir = state.models_dir().to_path_buf();
    state
        .unload(&model_id)
        .map_err(|error| sanitize_error(error, &models_dir))
}

#[tauri::command]
pub async fn llm_complete_json(
    state: tauri::State<'_, LlmState>,
    model_id: String,
    system: String,
    prompt: String,
    schema: Value,
    max_tokens: Option<i32>,
    timeout_ms: Option<u64>,
) -> Result<String, String> {
    let llm = state.inner().clone();
    let models_dir = llm.models_dir().to_path_buf();
    tauri::async_runtime::spawn_blocking(move || {
        llm.complete_json(CompleteJsonRequest {
            model_id,
            system,
            prompt,
            schema,
            max_tokens,
            timeout_ms,
        })
        .map_err(|error| sanitize_error(error, &models_dir))
    })
    .await
    .map_err(|_| "generation task failed".to_string())?
}

fn validate_model_id(model_id: &str) -> Result<String, String> {
    let model_id = model_id.trim();
    if model_id.is_empty() || model_id.len() > 128 {
        return Err("modelId is invalid".to_string());
    }
    if !model_id
        .chars()
        .all(|ch| ch.is_ascii_alphanumeric() || matches!(ch, '.' | '_' | '-'))
    {
        return Err("modelId is invalid".to_string());
    }
    Ok(model_id.to_string())
}

fn sanitize_error(message: String, models_dir: &Path) -> String {
    let dir = models_dir.display().to_string();
    if dir.is_empty() {
        return message;
    }
    message.replace(&dir, "<models-dir>")
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::io::{Read, Write};
    use std::net::TcpListener;
    use std::thread;
    use tempfile::tempdir;

    fn make_state(dir: &Path) -> LlmState {
        LlmState::with_idle_timeout(dir.to_path_buf(), Duration::from_millis(50))
    }

    fn serve_bytes(body: Vec<u8>, initial_delay: Duration, chunk_delay: Duration) -> String {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = listener.local_addr().unwrap();
        thread::spawn(move || {
            if let Ok((mut stream, _)) = listener.accept() {
                let mut buf = [0u8; 1024];
                let _ = stream.read(&mut buf);
                if !initial_delay.is_zero() {
                    thread::sleep(initial_delay);
                }
                let response = format!("HTTP/1.1 200 OK\r\nContent-Length: {}\r\n\r\n", body.len());
                let _ = stream.write_all(response.as_bytes());
                for chunk in body.chunks(16 * 1024) {
                    if stream.write_all(chunk).is_err() {
                        return;
                    }
                    let _ = stream.flush();
                    if !chunk_delay.is_zero() {
                        thread::sleep(chunk_delay);
                    }
                }
            }
        });
        format!("http://{addr}/model.gguf")
    }

    #[test]
    fn status_not_downloaded() {
        let dir = tempdir().unwrap();
        let state = make_state(dir.path());
        let status = state.status();
        assert_eq!(status.models.len(), 1);
        assert!(matches!(status.models[0].state, ModelState::NotDownloaded));
    }

    #[test]
    fn part_file_is_not_treated_as_ready() {
        let dir = tempdir().unwrap();
        let state = make_state(dir.path());
        let model = &MODELS[0];
        let part = dir.path().join(format!("{}.part", model.file_name));
        fs::write(&part, vec![0u8; model.size_bytes as usize]).unwrap();
        let status = state.status();
        assert!(matches!(status.models[0].state, ModelState::NotDownloaded));
    }

    #[test]
    fn delete_removes_file_and_part() {
        let dir = tempdir().unwrap();
        let state = make_state(dir.path());
        let model = &MODELS[0];
        let path = dir.path().join(model.file_name);
        let part = dir.path().join(format!("{}.part", model.file_name));
        fs::write(&path, vec![0u8; model.size_bytes as usize]).unwrap();
        fs::write(&part, b"partial").unwrap();
        let status = state.delete(model.id).unwrap();
        assert!(matches!(status.state, ModelState::NotDownloaded));
        assert!(!path.exists());
        assert!(!part.exists());
    }

    #[test]
    fn unload_reports_ready_when_file_exists() {
        let dir = tempdir().unwrap();
        let state = make_state(dir.path());
        let model = &MODELS[0];
        let path = dir.path().join(model.file_name);
        fs::write(&path, vec![0u8; model.size_bytes as usize]).unwrap();
        let status = state.unload(model.id).unwrap();
        assert!(matches!(status.state, ModelState::Ready));
    }

    #[test]
    fn schema_validation_rejects_deep_schema() {
        let mut schema = json!({"type":"string"});
        for _ in 0..40 {
            schema = json!({"type":"array","items": schema});
        }
        let request = CompleteJsonRequest {
            model_id: "qwen2.5-0.5b-instruct-q4_k_m".to_string(),
            system: "s".to_string(),
            prompt: "p".to_string(),
            schema,
            max_tokens: None,
            timeout_ms: None,
        };
        let err = validate_request(&request).unwrap_err();
        assert!(err.contains("too deep"));
    }

    #[test]
    fn complete_json_rejects_missing_model() {
        let dir = tempdir().unwrap();
        let state = make_state(dir.path());
        let request = CompleteJsonRequest {
            model_id: MODELS[0].id.to_string(),
            system: "s".to_string(),
            prompt: "p".to_string(),
            schema: json!({"type":"object","properties":{"a":{"type":"string"}},"required":["a"],"additionalProperties":false}),
            max_tokens: None,
            timeout_ms: None,
        };
        let err = state.complete_json(request).unwrap_err();
        assert!(err.contains("not downloaded"));
    }

    #[tokio::test]
    async fn download_hash_mismatch_cleans_up() {
        let dir = tempdir().unwrap();
        let body = b"abcd".to_vec();
        let url = serve_bytes(body.clone(), Duration::ZERO, Duration::ZERO);
        let model = ModelEntry {
            id: "test-model",
            name: "Test",
            file_name: "test.gguf",
            url: Box::leak(url.into_boxed_str()),
            size_bytes: body.len() as u64,
            sha256: "0000",
        };
        let manager = DownloadManager::new();
        let err = manager
            .download(None, Box::leak(Box::new(model)), dir.path())
            .await
            .unwrap_err();
        assert!(err.contains("checksum mismatch"));
        assert!(!dir.path().join("test.gguf").exists());
        assert!(!dir.path().join("test.gguf.part").exists());
    }

    #[tokio::test]
    async fn download_size_mismatch_cleans_up() {
        let dir = tempdir().unwrap();
        let body = b"abcd".to_vec();
        let url = serve_bytes(body.clone(), Duration::ZERO, Duration::ZERO);
        let model = ModelEntry {
            id: "test-model-size",
            name: "Test",
            file_name: "test-size.gguf",
            url: Box::leak(url.into_boxed_str()),
            size_bytes: 99,
            sha256: "ignore",
        };
        let manager = DownloadManager::new();
        let err = manager
            .download(None, Box::leak(Box::new(model)), dir.path())
            .await
            .unwrap_err();
        assert!(err.contains("size mismatch"));
        assert!(!dir.path().join("test-size.gguf").exists());
        assert!(!dir.path().join("test-size.gguf.part").exists());
    }

    #[tokio::test]
    async fn second_download_returns_running_status() {
        let dir = tempdir().unwrap();
        let body = vec![7u8; 128 * 1024];
        let url = serve_bytes(body.clone(), Duration::ZERO, Duration::from_millis(30));
        let sha = super::download::sha256_file(&{
            let p = dir.path().join("src.bin");
            fs::write(&p, &body).unwrap();
            p
        })
        .unwrap();
        let model: &'static ModelEntry = Box::leak(Box::new(ModelEntry {
            id: "test-model-concurrent",
            name: "Test",
            file_name: "test-concurrent.gguf",
            url: Box::leak(url.into_boxed_str()),
            size_bytes: body.len() as u64,
            sha256: Box::leak(sha.into_boxed_str()),
        }));
        let manager = Arc::new(DownloadManager::new());
        let manager1 = manager.clone();
        let dir_path = dir.path().to_path_buf();
        let h1 = tokio::spawn(async move { manager1.download(None, model, &dir_path).await });
        tokio::time::sleep(Duration::from_millis(50)).await;
        let second = manager.progress(model.id);
        assert!(second.is_some());
        let second_start = manager.start(None, model, dir.path()).unwrap();
        assert_eq!(second_start.model_id, model.id);
        let result = h1.await.unwrap();
        assert!(result.is_ok());
        assert!(dir.path().join(model.file_name).exists());
        assert!(!dir
            .path()
            .join(format!("{}.part", model.file_name))
            .exists());
    }

    #[tokio::test]
    async fn cancel_download_removes_part() {
        let dir = tempdir().unwrap();
        let body = vec![1u8; 128 * 1024];
        let url = serve_bytes(body.clone(), Duration::ZERO, Duration::from_millis(30));
        let sha = super::download::sha256_file(&{
            let p = dir.path().join("src.bin");
            fs::write(&p, &body).unwrap();
            p
        })
        .unwrap();
        let model: &'static ModelEntry = Box::leak(Box::new(ModelEntry {
            id: "test-model-cancel",
            name: "Test",
            file_name: "test-cancel.gguf",
            url: Box::leak(url.into_boxed_str()),
            size_bytes: body.len() as u64,
            sha256: Box::leak(sha.into_boxed_str()),
        }));
        let manager = Arc::new(DownloadManager::new());
        let manager1 = manager.clone();
        let dir_path = dir.path().to_path_buf();
        let h1 = tokio::spawn(async move { manager1.download(None, model, &dir_path).await });
        tokio::time::sleep(Duration::from_millis(50)).await;
        assert!(manager.cancel(model.id));
        let result = h1.await.unwrap();
        assert!(result.is_err());
        assert!(!dir.path().join(model.file_name).exists());
        assert!(!dir.path().join("test-cancel.gguf.part").exists());
    }

    #[tokio::test]
    #[ignore]
    async fn real_model_quick_add_accuracy() {
        let cache_dir = std::env::var("PF_LLM_TEST_DIR").unwrap_or_else(|_| {
            std::env::temp_dir()
                .join("pf-llm-test")
                .to_string_lossy()
                .to_string()
        });
        let cache_dir = std::path::PathBuf::from(cache_dir);
        std::fs::create_dir_all(&cache_dir).unwrap();
        let state = LlmState::with_idle_timeout(cache_dir.clone(), Duration::from_secs(300));
        let model = &MODELS[0];
        let status = state.download(None, model.id).await.unwrap();
        assert!(matches!(
            status.state,
            ModelState::Ready | ModelState::Loaded
        ));

        let schema = json!({
            "type": "object",
            "additionalProperties": false,
            "required": ["amount", "type", "category", "notes"],
            "properties": {
                "amount": { "type": "number" },
                "type": { "type": "string", "enum": ["payment", "deposit"] },
                "category": {
                    "type": "string",
                    "enum": ["Groceries", "Food", "Transport", "Bills", "Shopping", "Health", "Family", "Salary", "Other"]
                },
                "notes": { "type": "string" }
            }
        });
        let system = "You turn one sentence about money into JSON. amount is the number in the sentence, without commas or currency. type is \"deposit\" for money received (salary, refund, got paid) and \"payment\" otherwise. category is the closest of the allowed categories. notes is a short description such as the shop or item, in the user's words.";

        let cases = vec![
            (
                "spent 1,400 on groceries at Imtiaz",
                1400.0,
                "payment",
                "Groceries",
            ),
            ("uber ride 650", 650.0, "payment", "Transport"),
            ("got my salary 250000", 250000.0, "deposit", "Salary"),
            ("paid electricity bill 3200", 3200.0, "payment", "Bills"),
            ("lunch at kfc for 1850", 1850.0, "payment", "Food"),
            ("doctor visit 2500", 2500.0, "payment", "Health"),
            ("received 5000 from Ali", 5000.0, "deposit", "Other"),
            (
                "bought shoes for my son 4,999",
                4999.0,
                "payment",
                "Shopping",
            ),
        ];

        let mut correct = 0usize;
        for (sentence, amount, kind, category) in &cases {
            let started = std::time::Instant::now();
            let result = state.complete_json(CompleteJsonRequest {
                model_id: model.id.to_string(),
                system: system.to_string(),
                prompt: sentence.to_string(),
                schema: schema.clone(),
                max_tokens: Some(96),
                timeout_ms: Some(60_000),
            });
            let elapsed = started.elapsed().as_millis();
            match result {
                Ok(json_text) => {
                    let value: serde_json::Value = serde_json::from_str(&json_text).unwrap();
                    let got_amount = value["amount"].as_f64().unwrap_or(-1.0);
                    let got_type = value["type"].as_str().unwrap_or("");
                    let got_category = value["category"].as_str().unwrap_or("");
                    let ok = (got_amount - amount).abs() < 0.01
                        && got_type == *kind
                        && got_category == *category;
                    if ok {
                        correct += 1;
                    }
                    println!("{sentence:40} -> {json_text} ({elapsed} ms) ok={ok}");
                }
                Err(error) => {
                    println!("{sentence:40} -> ERROR: {error} ({elapsed} ms)");
                }
            }
        }
        println!("accuracy: {correct}/{}", cases.len());
        assert!(
            correct >= 7,
            "expected >=7/8 correct, got {correct}/{}",
            cases.len()
        );

        let category_names = vec![
            "Groceries",
            "Food",
            "Transport",
            "Bills",
            "Shopping",
            "Health",
            "Family",
            "Salary",
            "Entertainment",
            "Other",
        ];
        let category_schema = json!({
            "type": "object",
            "additionalProperties": false,
            "required": ["category"],
            "properties": {
                "category": {
                    "type": "string",
                    "enum": category_names,
                }
            }
        });
        let category_system = "You file a personal finance transaction. Pick the one budget category that fits what the user describes best. Use only the categories listed.";
        let sentences = [
            "pizza with friends",
            "uber to office",
            "bought milk and eggs",
            "doctor visit",
            "new shoes",
            "electricity bill",
            "netflix subscription",
            "salary received",
        ];
        for sentence in sentences {
            let prompt = format!(
                "Categories: {}\nTransaction: {sentence}",
                category_names.join(", ")
            );
            let started = std::time::Instant::now();
            let result = state.complete_json(CompleteJsonRequest {
                model_id: model.id.to_string(),
                system: category_system.to_string(),
                prompt,
                schema: category_schema.clone(),
                max_tokens: Some(64),
                timeout_ms: Some(3_000),
            });
            let elapsed = started.elapsed();
            let json_text = result
                .unwrap_or_else(|error| panic!("{sentence}: {error} ({} ms)", elapsed.as_millis()));
            let value: serde_json::Value = serde_json::from_str(&json_text).unwrap();
            let got_category = value["category"].as_str().unwrap_or("");
            assert!(
                category_names.contains(&got_category),
                "{sentence}: invalid category {got_category:?} ({json_text})"
            );
            assert!(
                elapsed.as_millis() < 3_000,
                "{sentence}: took {} ms",
                elapsed.as_millis()
            );
            println!("{sentence:24} -> {json_text} ({} ms)", elapsed.as_millis());
        }
    }
}
