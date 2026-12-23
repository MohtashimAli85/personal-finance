use serde::de::DeserializeOwned;
use tauri::{
    plugin::{PluginApi, PluginHandle},
    Runtime,
};

use crate::models::SharedText;

pub struct Share<R: Runtime>(PluginHandle<R>);

pub fn init<R: Runtime, C: DeserializeOwned>(api: PluginApi<R, C>) -> tauri::Result<Share<R>> {
    let handle = api.register_android_plugin("app.personal_finance.share", "SharePlugin")?;
    Ok(Share(handle))
}

impl<R: Runtime> Share<R> {
    pub fn take_shared_text(&self) -> Result<SharedText, String> {
        self.0
            .run_mobile_plugin::<SharedText>("takeSharedText", ())
            .map_err(|error| error.to_string())
    }
}
