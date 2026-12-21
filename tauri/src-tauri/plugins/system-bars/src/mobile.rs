use serde::{de::DeserializeOwned, Serialize};
use tauri::{
    plugin::{PluginApi, PluginHandle},
    Runtime,
};

pub struct SystemBars<R: Runtime>(PluginHandle<R>);

#[derive(Serialize)]
struct SetAppearanceArgs {
    light: bool,
}

pub fn init<R: Runtime, C: DeserializeOwned>(api: PluginApi<R, C>) -> tauri::Result<SystemBars<R>> {
    let handle = api.register_android_plugin("app.personal_finance.systembars", "SystemBarsPlugin")?;
    Ok(SystemBars(handle))
}

impl<R: Runtime> SystemBars<R> {
    pub fn set_appearance(&self, light: bool) -> Result<(), String> {
        self.0
            .run_mobile_plugin::<()>("setAppearance", SetAppearanceArgs { light })
            .map_err(|error| error.to_string())
    }
}
