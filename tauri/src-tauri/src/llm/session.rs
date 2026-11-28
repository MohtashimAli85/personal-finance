use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use llama_cpp_2::context::params::LlamaContextParams;
use llama_cpp_2::llama_backend::LlamaBackend;
use llama_cpp_2::llama_batch::LlamaBatch;
use llama_cpp_2::model::params::LlamaModelParams;
use llama_cpp_2::model::{LlamaChatMessage, LlamaModel};
use llama_cpp_2::sampling::LlamaSampler;
use serde_json::Value;

use super::grammar::json_schema_to_gbnf;

const DEFAULT_IDLE_TIMEOUT: Duration = Duration::from_secs(5 * 60);
const DEFAULT_MAX_TOKENS: i32 = 256;
const DEFAULT_TIMEOUT: Duration = Duration::from_secs(30);
const N_CTX: u32 = 1024;
const N_BATCH: u32 = 512;

static BACKEND: OnceLock<LlamaBackend> = OnceLock::new();

fn backend() -> &'static LlamaBackend {
    BACKEND.get_or_init(|| {
        let mut backend = LlamaBackend::init().expect("llama backend init");
        backend.void_logs();
        backend
    })
}

fn threads() -> i32 {
    let available = std::thread::available_parallelism().map_or(4, |n| n.get());
    let cap = if cfg!(target_os = "android") { 4 } else { 8 };
    available.min(cap) as i32
}

struct LoadedModel {
    model: LlamaModel,
    path: PathBuf,
}

struct SessionInner {
    loaded: Option<LoadedModel>,
    last_used: Option<Instant>,
}

pub struct SessionManager {
    inner: Mutex<SessionInner>,
    idle_timeout: Duration,
}

impl SessionManager {
    pub fn new() -> Self {
        Self::with_idle_timeout(DEFAULT_IDLE_TIMEOUT)
    }

    pub fn with_idle_timeout(idle_timeout: Duration) -> Self {
        Self {
            inner: Mutex::new(SessionInner {
                loaded: None,
                last_used: None,
            }),
            idle_timeout,
        }
    }

    pub fn idle_timeout(&self) -> Duration {
        self.idle_timeout
    }

    pub fn is_loaded(&self, model_path: &Path) -> bool {
        let inner = self.inner.lock().unwrap();
        inner
            .loaded
            .as_ref()
            .is_some_and(|loaded| loaded.path == model_path)
    }

    #[allow(dead_code)]
    pub fn is_any_loaded(&self) -> bool {
        self.inner.lock().unwrap().loaded.is_some()
    }

    pub fn unload(&self) -> bool {
        let mut inner = self.inner.lock().unwrap();
        let was_loaded = inner.loaded.take().is_some();
        inner.last_used = None;
        was_loaded
    }

    pub fn unload_if_idle_at(&self, now: Instant) -> bool {
        let mut inner = self.inner.lock().unwrap();
        let idle = inner
            .last_used
            .is_some_and(|last_used| now.saturating_duration_since(last_used) >= self.idle_timeout);
        if idle {
            inner.loaded = None;
            inner.last_used = None;
            return true;
        }
        false
    }

    pub fn unload_if_idle(&self) -> bool {
        self.unload_if_idle_at(Instant::now())
    }

    pub fn complete_json(
        &self,
        model_path: &Path,
        system: &str,
        prompt: &str,
        schema: &Value,
        max_tokens: Option<i32>,
        timeout: Option<Duration>,
    ) -> Result<String, String> {
        let max_tokens = max_tokens.unwrap_or(DEFAULT_MAX_TOKENS);
        if max_tokens <= 0 {
            return Err("max tokens must be positive".to_string());
        }
        let timeout = timeout.unwrap_or(DEFAULT_TIMEOUT);
        let grammar = json_schema_to_gbnf(schema)?;
        let deadline = Instant::now() + timeout;

        let mut inner = self.inner.lock().unwrap();
        self.ensure_loaded(&mut inner, model_path)?;
        let model = &inner.loaded.as_ref().expect("model loaded").model;
        let result = generate_json(model, system, prompt, &grammar, max_tokens, deadline);
        inner.last_used = Some(Instant::now());
        result
    }

    fn ensure_loaded(&self, inner: &mut SessionInner, model_path: &Path) -> Result<(), String> {
        let needs_load = inner
            .loaded
            .as_ref()
            .is_none_or(|loaded| loaded.path != model_path);
        if !needs_load {
            return Ok(());
        }
        inner.loaded = None;
        inner.last_used = None;
        let model = load_model(model_path)?;
        inner.loaded = Some(LoadedModel {
            model,
            path: model_path.to_path_buf(),
        });
        inner.last_used = Some(Instant::now());
        Ok(())
    }
}

impl Default for SessionManager {
    fn default() -> Self {
        Self::new()
    }
}

fn load_model(path: &Path) -> Result<LlamaModel, String> {
    let params = LlamaModelParams::default();
    LlamaModel::load_from_file(backend(), path, &params)
        .map_err(|error| format!("failed to load model: {error}"))
}

fn generate_json(
    model: &LlamaModel,
    system: &str,
    prompt: &str,
    grammar: &str,
    max_tokens: i32,
    deadline: Instant,
) -> Result<String, String> {
    if Instant::now() >= deadline {
        return Err("generation timed out".to_string());
    }

    let template = model
        .chat_template(None)
        .map_err(|error| format!("failed to read chat template: {error}"))?;
    let messages = [
        LlamaChatMessage::new("system".into(), system.to_owned())
            .map_err(|error| format!("failed to create system message: {error}"))?,
        LlamaChatMessage::new("user".into(), prompt.to_owned())
            .map_err(|error| format!("failed to create user message: {error}"))?,
    ];
    let prompt_text = model
        .apply_chat_template(&template, &messages, true)
        .map_err(|error| format!("failed to apply chat template: {error}"))?;
    let vocab = model.vocab();
    let tokens = vocab.tokenize(prompt_text.as_bytes(), false, true);
    let prompt_tokens = tokens.len() as i32;

    let thread_count = threads();
    let params = LlamaContextParams::default()
        .with_n_ctx(std::num::NonZeroU32::new(N_CTX))
        .with_n_batch(N_BATCH)
        .with_n_threads(thread_count)
        .with_n_threads_batch(thread_count);
    let mut ctx = model
        .new_context(backend(), params)
        .map_err(|error| format!("failed to create model context: {error}"))?;

    let mut batch = LlamaBatch::new(N_BATCH as usize, 1);
    for (index, token) in tokens.iter().enumerate() {
        if Instant::now() >= deadline {
            return Err("generation timed out".to_string());
        }
        let last = index == tokens.len() - 1;
        batch
            .add(*token, index as i32, &[0], last)
            .map_err(|error| format!("failed to build prompt batch: {error}"))?;
    }
    ctx.decode(&mut batch)
        .map_err(|error| format!("failed to decode prompt: {error}"))?;

    let mut sampler = LlamaSampler::chain_simple([
        LlamaSampler::grammar(model, grammar, "root")
            .map_err(|error| format!("failed to create grammar sampler: {error}"))?,
        LlamaSampler::greedy(),
    ]);

    let mut output = Vec::new();
    let mut position = prompt_tokens;
    let mut generated_tokens = 0i32;
    while generated_tokens < max_tokens {
        if Instant::now() >= deadline {
            return Err("generation timed out".to_string());
        }
        let token = sampler.sample(&ctx, batch.n_tokens() - 1);
        if vocab.is_eog(token) {
            break;
        }
        let piece = vocab.token_to_piece(token, false, None);
        output.extend_from_slice(&piece);
        generated_tokens += 1;
        if serde_json::from_slice::<Value>(&output).is_ok() {
            return String::from_utf8(output)
                .map_err(|error| format!("model returned invalid utf-8: {error}"));
        }
        batch.clear();
        batch
            .add(token, position, &[0], true)
            .map_err(|error| format!("failed to build generation batch: {error}"))?;
        position += 1;
        ctx.decode(&mut batch)
            .map_err(|error| format!("failed to decode token: {error}"))?;
    }

    if serde_json::from_slice::<Value>(&output).is_ok() {
        return String::from_utf8(output)
            .map_err(|error| format!("model returned invalid utf-8: {error}"));
    }

    Err(generation_failure(&output, prompt_tokens, generated_tokens))
}

fn visible_preview(bytes: &[u8], max_chars: usize) -> String {
    let text = String::from_utf8_lossy(bytes);
    let mut out = String::new();
    for ch in text.chars().take(max_chars) {
        match ch {
            '\\' => out.push_str("\\\\"),
            '"' => out.push_str("\\\""),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if c.is_control() => {
                out.push_str(&format!("\\u{{{:X}}}", c as u32));
            }
            c => out.push(c),
        }
    }
    out
}

fn generation_failure(output: &[u8], prompt_tokens: i32, generated_tokens: i32) -> String {
    let preview = visible_preview(output, 200);
    let message = format!(
        "generation failed: model did not produce valid JSON within limits (prompt_tokens={prompt_tokens}, generated_tokens={generated_tokens}, preview=\"{preview}\")"
    );
    eprintln!("{message}");
    message
}

#[cfg(test)]
mod tests {
    use super::SessionManager;
    use std::time::{Duration, Instant};

    #[test]
    fn unload_if_idle_respects_timeout() {
        let session = SessionManager::with_idle_timeout(Duration::from_secs(60));
        let now = Instant::now();
        {
            let mut inner = session.inner.lock().unwrap();
            inner.last_used = Some(now);
        }
        assert!(!session.unload_if_idle_at(now + Duration::from_secs(59)));
        assert!(session.unload_if_idle_at(now + Duration::from_secs(60)));
    }

    #[test]
    fn unload_when_not_loaded_is_false() {
        let session = SessionManager::with_idle_timeout(Duration::from_secs(1));
        assert!(!session.unload());
    }

    #[test]
    fn generation_failure_includes_preview_and_token_counts() {
        let msg = super::generation_failure(b"{\"category\":\"Food", 42, 7);
        assert!(msg.contains("prompt_tokens=42"));
        assert!(msg.contains("generated_tokens=7"));
        assert!(msg.contains("preview=\"{\\\"category\\\":\\\"Food\""));
    }

    #[test]
    fn visible_preview_escapes_control_chars_and_truncates() {
        let bytes = b"line1\nline2\t\"q\"\\z\x01";
        let preview = super::visible_preview(bytes, 200);
        assert_eq!(preview, "line1\\nline2\\t\\\"q\\\"\\\\z\\u{1}");

        let long = "a".repeat(210);
        let truncated = super::visible_preview(long.as_bytes(), 200);
        assert_eq!(truncated.chars().count(), 200);
    }
}
