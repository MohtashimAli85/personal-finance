mod commands;
mod models;

#[cfg(not(target_os = "android"))]
mod desktop;
#[cfg(target_os = "android")]
mod mobile;

#[cfg(not(target_os = "android"))]
use desktop::{init as init_platform, Share};
#[cfg(target_os = "android")]
use mobile::{init as init_platform, Share};

use tauri::{
    plugin::{Builder, TauriPlugin},
    Manager, Runtime,
};

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::<R>::new("share")
        .invoke_handler(tauri::generate_handler![commands::take_shared_text])
        .setup(|app, api| {
            app.manage(init_platform(api)?);
            Ok(())
        })
        .build()
}
