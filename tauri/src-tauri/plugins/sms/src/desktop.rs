use std::marker::PhantomData;

use serde::de::DeserializeOwned;
use tauri::{plugin::PermissionState, plugin::PluginApi, Runtime};

use crate::models::InboxResponse;

const UNAVAILABLE: &str = "SMS isn't available on this device";

pub struct Sms<R: Runtime>(PhantomData<fn() -> R>);

pub fn init<R: Runtime, C: DeserializeOwned>(_api: PluginApi<R, C>) -> tauri::Result<Sms<R>> {
    Ok(Sms(PhantomData))
}

impl<R: Runtime> Sms<R> {
    pub fn read_inbox(&self, _since_ms: i64) -> Result<InboxResponse, String> {
        Err(UNAVAILABLE.into())
    }

    pub fn check_permissions(&self) -> Result<PermissionState, String> {
        Err(UNAVAILABLE.into())
    }

    pub fn request_permissions(&self) -> Result<PermissionState, String> {
        Err(UNAVAILABLE.into())
    }
}
