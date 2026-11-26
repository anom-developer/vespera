use crate::models::Snapshot;
use std::process::Command;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_shell::ShellExt;

pub async fn restore_snapshot_context(app: &AppHandle, snapshot: &Snapshot) -> Result<(), String> {
    let mut opened_apps: Vec<String> = Vec::new();

    for win in &snapshot.windows {
        if let Some(url) = &win.url {
            if url.starts_with("http://") || url.starts_with("https://") {
                let _ = app.shell().open(url, None);
            }
        }

        let app_key = win.app.to_lowercase();
        if !opened_apps.contains(&app_key) {
            opened_apps.push(app_key);
            activate_or_launch_app(&win.app, win.process_path.as_deref());
        }
    }

    // Show floating toast overlay
    if let Some(toast_win) = app.get_webview_window("toast") {
        let _ = toast_win.show();
        let _ = app.emit("show-toast", serde_json::json!({
            "title": snapshot.ai_title,
            "next_step": snapshot.ai_next_step
        }));

        let toast_clone = toast_win.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(Duration::from_secs(5)).await;
            let _ = toast_clone.hide();
        });
    }

    Ok(())
}

fn activate_or_launch_app(app_name: &str, process_path: Option<&str>) {
    #[cfg(target_os = "windows")]
    {
        if let Some(path) = process_path {
            if !path.is_empty() && std::path::Path::new(path).exists() {
                let _ = Command::new(path).spawn();
                return;
            }
        }
        // Fallback: try activating or starting by app name
        let safe_name = app_name.replace('"', "");
        let _ = Command::new("cmd")
            .args(["/C", "start", "", &safe_name])
            .spawn();
    }

    #[cfg(target_os = "macos")]
    {
        let _ = process_path;
        let _ = Command::new("open").args(["-a", app_name]).spawn();
    }

    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        let _ = process_path;
        let _ = Command::new(app_name.to_lowercase()).spawn();
    }
}
