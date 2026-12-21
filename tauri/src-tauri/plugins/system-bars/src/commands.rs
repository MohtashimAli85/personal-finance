use tauri::{command, AppHandle, Manager, Runtime};

use crate::SystemBars;

#[command]
pub(crate) async fn set_appearance<R: Runtime>(app: AppHandle<R>, light: bool) -> Result<(), String> {
    app.state::<SystemBars<R>>().set_appearance(light)
}
