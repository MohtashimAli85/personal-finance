use std::collections::HashMap;
use std::fs;
use std::io::Write;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use futures_util::StreamExt;
use serde::Serialize;
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Emitter};

use super::catalog::ModelEntry;

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadProgress {
    pub model_id: String,
    pub bytes_downloaded: u64,
    pub total_bytes: u64,
}

#[derive(Clone, Debug)]
struct ActiveDownload {
    cancel: Arc<AtomicBool>,
    progress: Arc<Mutex<DownloadProgress>>,
}

#[derive(Clone, Default)]
pub struct DownloadManager {
    active: Arc<Mutex<HashMap<String, ActiveDownload>>>,
    completed: Arc<Mutex<HashMap<String, Result<DownloadProgress, String>>>>,
}

impl DownloadManager {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn progress(&self, model_id: &str) -> Option<DownloadProgress> {
        let active = self.active.lock().unwrap();
        active
            .get(model_id)
            .map(|entry| entry.progress.lock().unwrap().clone())
    }

    pub fn is_downloading(&self, model_id: &str) -> bool {
        self.active.lock().unwrap().contains_key(model_id)
    }

    pub fn cancel(&self, model_id: &str) -> bool {
        let active = self.active.lock().unwrap();
        if let Some(entry) = active.get(model_id) {
            entry.cancel.store(true, Ordering::Relaxed);
            true
        } else {
            false
        }
    }

    pub fn start(
        &self,
        app: Option<AppHandle>,
        model: &'static ModelEntry,
        models_dir: &Path,
    ) -> Result<DownloadProgress, String> {
        if let Some(progress) = self.progress(model.id) {
            return Ok(progress);
        }

        let cancel = Arc::new(AtomicBool::new(false));
        let progress = Arc::new(Mutex::new(DownloadProgress {
            model_id: model.id.to_string(),
            bytes_downloaded: 0,
            total_bytes: model.size_bytes,
        }));
        {
            let mut active = self.active.lock().unwrap();
            if let Some(existing) = active.get(model.id) {
                return Ok(existing.progress.lock().unwrap().clone());
            }
            self.completed.lock().unwrap().remove(model.id);
            active.insert(
                model.id.to_string(),
                ActiveDownload {
                    cancel: cancel.clone(),
                    progress: progress.clone(),
                },
            );
        }

        let models_dir = models_dir.to_path_buf();
        let active_map = self.active.clone();
        let completed_map = self.completed.clone();
        let progress_handle = progress.clone();
        let model_id = model.id.to_string();
        tokio::spawn(async move {
            let result =
                download_inner(app.as_ref(), model, &models_dir, cancel, progress_handle).await;
            {
                let mut completed = completed_map.lock().unwrap();
                completed.insert(model_id.clone(), result);
            }
            let mut active = active_map.lock().unwrap();
            active.remove(&model_id);
        });

        let snapshot = progress.lock().unwrap().clone();
        Ok(snapshot)
    }

    pub async fn download(
        &self,
        app: Option<AppHandle>,
        model: &'static ModelEntry,
        models_dir: &Path,
    ) -> Result<DownloadProgress, String> {
        let _ = self.start(app, model, models_dir)?;
        loop {
            if self.progress(model.id).is_some() {
                tokio::time::sleep(std::time::Duration::from_millis(50)).await;
                continue;
            }
            if let Some(result) = self.completed.lock().unwrap().remove(model.id) {
                return result;
            }
            let destination = models_dir.join(model.file_name);
            if model_file_ready(&destination, model.size_bytes) {
                return Ok(DownloadProgress {
                    model_id: model.id.to_string(),
                    bytes_downloaded: model.size_bytes,
                    total_bytes: model.size_bytes,
                });
            }
            return Err("download failed".to_string());
        }
    }
}

async fn download_inner(
    app: Option<&AppHandle>,
    model: &ModelEntry,
    models_dir: &Path,
    cancel: Arc<AtomicBool>,
    progress: Arc<Mutex<DownloadProgress>>,
) -> Result<DownloadProgress, String> {
    fs::create_dir_all(models_dir)
        .map_err(|error| format!("failed to create models directory: {error}"))?;
    let destination = models_dir.join(model.file_name);
    let part_path = models_dir.join(format!("{}.part", model.file_name));

    let outcome = download_to_part(app, model, &part_path, &cancel, &progress).await;
    if let Err(error) = outcome {
        let _ = fs::remove_file(&part_path);
        return Err(error);
    }

    if cancel.load(Ordering::Relaxed) {
        let _ = fs::remove_file(&part_path);
        return Err("download cancelled".to_string());
    }

    let verify = verify_file(&part_path, model.size_bytes, model.sha256);
    if let Err(error) = verify {
        let _ = fs::remove_file(&part_path);
        return Err(error);
    }

    fs::rename(&part_path, &destination)
        .map_err(|error| format!("failed to finalize downloaded model: {error}"))?;

    let final_progress = progress.lock().unwrap().clone();
    emit_progress(app, &final_progress);
    Ok(final_progress)
}

async fn download_to_part(
    app: Option<&AppHandle>,
    model: &ModelEntry,
    part_path: &Path,
    cancel: &AtomicBool,
    progress: &Arc<Mutex<DownloadProgress>>,
) -> Result<(), String> {
    let client = reqwest::Client::new();
    let response = client
        .get(model.url)
        .send()
        .await
        .and_then(|response| response.error_for_status())
        .map_err(|error| format!("failed to start download: {error}"))?;

    let total = response.content_length().unwrap_or(model.size_bytes);
    {
        let mut guard = progress.lock().unwrap();
        guard.total_bytes = total;
        guard.bytes_downloaded = 0;
    }
    emit_progress(app, &progress.lock().unwrap().clone());

    let mut file = fs::File::create(part_path)
        .map_err(|error| format!("failed to create download file: {error}"))?;
    let mut stream = response.bytes_stream();
    let mut downloaded: u64 = 0;
    let mut last_emit = 0u64;

    while let Some(chunk) = stream.next().await {
        if cancel.load(Ordering::Relaxed) {
            return Err("download cancelled".to_string());
        }
        let chunk = chunk.map_err(|error| format!("download failed: {error}"))?;
        file.write_all(&chunk)
            .map_err(|error| format!("failed to write download: {error}"))?;
        downloaded += chunk.len() as u64;
        {
            let mut guard = progress.lock().unwrap();
            guard.bytes_downloaded = downloaded;
            guard.total_bytes = total;
        }
        if downloaded.saturating_sub(last_emit) >= 8 * 1024 * 1024 || downloaded == total {
            last_emit = downloaded;
            emit_progress(app, &progress.lock().unwrap().clone());
        }
    }

    file.flush()
        .map_err(|error| format!("failed to flush download: {error}"))?;
    file.sync_all()
        .map_err(|error| format!("failed to persist download: {error}"))?;

    let snapshot = progress.lock().unwrap().clone();
    emit_progress(app, &snapshot);
    Ok(())
}

fn emit_progress(app: Option<&AppHandle>, progress: &DownloadProgress) {
    if let Some(app) = app {
        let _ = app.emit("llm-download-progress", progress);
    }
}

pub fn verify_file(path: &Path, expected_size: u64, expected_sha256: &str) -> Result<(), String> {
    let metadata =
        fs::metadata(path).map_err(|error| format!("failed to read downloaded model: {error}"))?;
    if metadata.len() != expected_size {
        return Err(format!(
            "downloaded model size mismatch: expected {expected_size}, got {}",
            metadata.len()
        ));
    }
    let actual = sha256_file(path)?;
    if !actual.eq_ignore_ascii_case(expected_sha256) {
        return Err("downloaded model checksum mismatch".to_string());
    }
    Ok(())
}

pub fn sha256_file(path: &Path) -> Result<String, String> {
    let mut file =
        fs::File::open(path).map_err(|error| format!("failed to open model: {error}"))?;
    let mut hasher = Sha256::new();
    let mut buffer = vec![0u8; 1024 * 1024];
    loop {
        let read = std::io::Read::read(&mut file, &mut buffer)
            .map_err(|error| format!("failed to read model: {error}"))?;
        if read == 0 {
            break;
        }
        hasher.update(&buffer[..read]);
    }
    Ok(hex::encode(hasher.finalize()))
}

pub fn model_file_ready(path: &Path, expected_size: u64) -> bool {
    fs::metadata(path)
        .map(|metadata| metadata.is_file() && metadata.len() == expected_size)
        .unwrap_or(false)
}
