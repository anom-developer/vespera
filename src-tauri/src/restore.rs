use crate::models::Snapshot;
use std::process::Command;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition};
use tauri_plugin_shell::ShellExt;

static TOAST_SEQ: AtomicU64 = AtomicU64::new(0);

pub async fn restore_snapshot_context(app: &AppHandle, snapshot: &Snapshot) -> Result<(), String> {
    let mut opened_apps: Vec<String> = Vec::new();

    for win in &snapshot.windows {
        let mut opened_url = false;
        if let Some(url_str) = &win.url {
            if let Ok(parsed) = url::Url::parse(url_str) {
                if parsed.scheme() == "http" || parsed.scheme() == "https" {
                    let _ = app.shell().open(parsed.as_str(), None);
                    opened_url = true;
                }
            }
        }

        if !opened_url {
            let app_key = win.app.to_lowercase();
            if !opened_apps.contains(&app_key) {
                opened_apps.push(app_key);
                activate_or_launch_app(&win.app, win.process_path.as_deref());
            }
        }
    }

    // Show floating toast overlay at bottom-right (or center fallback)
    if let Some(toast_win) = app.get_webview_window("toast") {
        if let Ok(Some(monitor)) = toast_win.current_monitor() {
            let size = monitor.size();
            let scale = monitor.scale_factor();
            let toast_w = (480.0 * scale) as i32;
            let toast_h = (96.0 * scale) as i32;
            let margin = (24.0 * scale) as i32;
            let x = (size.width as i32 - toast_w - margin).max(0);
            let y = (size.height as i32 - toast_h - margin * 2).max(0);
            let _ = toast_win.set_position(PhysicalPosition::new(x, y));
        } else {
            let _ = toast_win.center();
        }

        let _ = toast_win.show();
        let _ = app.emit("show-toast", serde_json::json!({
            "title": snapshot.ai_title,
            "next_step": snapshot.ai_next_step
        }));

        let seq = TOAST_SEQ.fetch_add(1, Ordering::Relaxed) + 1;
        let toast_clone = toast_win.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(Duration::from_secs(5)).await;
            if TOAST_SEQ.load(Ordering::Relaxed) == seq {
                let _ = toast_clone.hide();
            }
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
        // Fallback: sanitize app_name to prevent cmd.exe metacharacter injection
        let safe_name: String = app_name
            .chars()
            .filter(|c| c.is_alphanumeric() || matches!(c, ' ' | '.' | '-' | '_' | '(' | ')'))
            .collect();
        if !safe_name.trim().is_empty() {
            let _ = Command::new("cmd")
                .args(["/C", "start", "", safe_name.trim()])
                .spawn();
        }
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
