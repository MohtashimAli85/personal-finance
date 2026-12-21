mod commands;

#[cfg(not(target_os = "android"))]
mod desktop;
#[cfg(target_os = "android")]
mod mobile;

#[cfg(not(target_os = "android"))]
use desktop::{init as init_platform, SystemBars};
#[cfg(target_os = "android")]
use mobile::{init as init_platform, SystemBars};

use tauri::{
    plugin::{Builder, TauriPlugin},
    Manager, Runtime,
};

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::<R>::new("system-bars")
        .invoke_handler(tauri::generate_handler![commands::set_appearance])
        .setup(|app, api| {
            app.manage(init_platform(api)?);
            Ok(())
        })
        .build()
}
