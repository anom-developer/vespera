mod ai;
mod commands;
mod db;
mod models;
mod restore;
mod tracker;
mod tray;

use commands::*;
use db::Database;
use tauri::{Manager, WindowEvent};
use tauri_plugin_autostart::MacosLauncher;
use tracker::{start_tracker, TrackerState};
use tray::setup_tray;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec!["--minimized"]),
        ))
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .map_err(|e| format!("Failed to resolve app_data_dir: {e}"))?;
            let db_path = app_data_dir.join("vespera.db");
            let database = Database::init(db_path)?;
            let settings = database.get_settings().unwrap_or_default();

            let tracker_state = TrackerState::new();
            tracker_state.update_thresholds(
                settings.switch_threshold,
                settings.continuous_minutes_threshold,
            );
            app.manage(database);
            app.manage(tracker_state);

            setup_tray(app.handle())?;

            if let Err(err) = register_global_hotkey(app.handle(), &settings.hotkey) {
                eprintln!("Warning: {err}");
            }

            // Keep main window in background when user clicks close button
            if let Some(main_win) = app.get_webview_window("main") {
                let win_clone = main_win.clone();
                main_win.on_window_event(move |event| {
                    if let WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        let _ = win_clone.hide();
                    }
                });
            }

            start_tracker(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_recent_windows,
            get_focus_status,
            list_snapshots,
            get_latest_unrestored,
            delete_snapshot,
            update_snapshot,
            toggle_snapshot_restored,
            restore_snapshot,
            save_snapshot,
            test_ai_connection,
            reset_focus_session,
            set_focus_pause,
            get_today_activity,
            get_today_hourly_activity,
            get_settings,
            save_settings,
            hide_hud,
            open_hud,
            open_main,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Vespera");
}
