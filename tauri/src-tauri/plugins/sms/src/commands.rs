use tauri::{command, plugin::PermissionState, AppHandle, Manager, Runtime};

use crate::{models::InboxResponse, Sms};

#[command]
pub(crate) async fn read_inbox<R: Runtime>(
    app: AppHandle<R>,
    since_ms: i64,
) -> Result<InboxResponse, String> {
    app.state::<Sms<R>>().read_inbox(since_ms)
}

#[command]
pub(crate) async fn check_permissions<R: Runtime>(
    app: AppHandle<R>,
) -> Result<PermissionState, String> {
    app.state::<Sms<R>>().check_permissions()
}

#[command]
pub(crate) async fn request_permissions<R: Runtime>(
    app: AppHandle<R>,
) -> Result<PermissionState, String> {
    app.state::<Sms<R>>().request_permissions()
}
