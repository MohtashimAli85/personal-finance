use std::marker::PhantomData;

use serde::de::DeserializeOwned;
use tauri::{plugin::PluginApi, Runtime};

use crate::models::SharedText;

pub struct Share<R: Runtime>(PhantomData<fn() -> R>);

pub fn init<R: Runtime, C: DeserializeOwned>(_api: PluginApi<R, C>) -> tauri::Result<Share<R>> {
    Ok(Share(PhantomData))
}

impl<R: Runtime> Share<R> {
    pub fn take_shared_text(&self) -> Result<SharedText, String> {
        Ok(SharedText { text: None })
    }
}
