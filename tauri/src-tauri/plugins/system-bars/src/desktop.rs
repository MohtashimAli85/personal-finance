use std::marker::PhantomData;

use serde::de::DeserializeOwned;
use tauri::{plugin::PluginApi, Runtime};

pub struct SystemBars<R: Runtime>(PhantomData<fn() -> R>);

pub fn init<R: Runtime, C: DeserializeOwned>(_api: PluginApi<R, C>) -> tauri::Result<SystemBars<R>> {
    Ok(SystemBars(PhantomData))
}

impl<R: Runtime> SystemBars<R> {
    pub fn set_appearance(&self, _light: bool) -> Result<(), String> {
        Ok(())
    }
}
