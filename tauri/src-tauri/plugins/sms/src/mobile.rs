use serde::{de::DeserializeOwned, Deserialize, Serialize};
use tauri::{
    plugin::{PermissionState, PluginApi, PluginHandle},
    Runtime,
};

use crate::models::InboxResponse;

pub struct Sms<R: Runtime>(PluginHandle<R>);

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ReadInboxArgs {
    since_ms: i64,
}

#[derive(Deserialize)]
struct PermissionResponse {
    sms: PermissionState,
}

pub fn init<R: Runtime, C: DeserializeOwned>(api: PluginApi<R, C>) -> tauri::Result<Sms<R>> {
    let handle = api.register_android_plugin("app.personal_finance.sms", "SmsPlugin")?;
    Ok(Sms(handle))
}

impl<R: Runtime> Sms<R> {
    pub fn read_inbox(&self, since_ms: i64) -> Result<InboxResponse, String> {
        self.0
            .run_mobile_plugin("readInbox", ReadInboxArgs { since_ms })
            .map_err(|error| error.to_string())
    }

    pub fn check_permissions(&self) -> Result<PermissionState, String> {
        self.permission("checkPermissions")
    }

    pub fn request_permissions(&self) -> Result<PermissionState, String> {
        self.permission("requestPermissions")
    }

    fn permission(&self, command: &str) -> Result<PermissionState, String> {
        self.0
            .run_mobile_plugin::<PermissionResponse>(command, ())
            .map(|response| response.sms)
            .map_err(|error| error.to_string())
    }
}
