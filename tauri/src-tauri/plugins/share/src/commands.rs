use tauri::{command, AppHandle, Manager, Runtime};

use crate::{models::SharedText, Share};

#[command]
pub(crate) async fn take_shared_text<R: Runtime>(app: AppHandle<R>) -> Result<SharedText, String> {
    app.state::<Share<R>>().take_shared_text()
}
