mod commands;
mod models;

#[cfg(not(target_os = "android"))]
mod desktop;
#[cfg(target_os = "android")]
mod mobile;

#[cfg(not(target_os = "android"))]
use desktop::{init as init_platform, Sms};
#[cfg(target_os = "android")]
use mobile::{init as init_platform, Sms};

use tauri::{
    plugin::{Builder, TauriPlugin},
    Manager, Runtime,
};

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::<R>::new("sms")
        .invoke_handler(tauri::generate_handler![
            commands::read_inbox,
            commands::check_permissions,
            commands::request_permissions
        ])
        .setup(|app, api| {
            app.manage(init_platform(api)?);
            Ok(())
        })
        .build()
}
