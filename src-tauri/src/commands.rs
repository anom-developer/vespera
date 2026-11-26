use crate::ai::{compile_snapshot, local_fallback_card, transcribe_audio};
use crate::db::Database;
use crate::models::{
    ActivityLogSummary, AppSettings, FocusStatus, HourlyActivity, Snapshot, WindowContext,
};
use crate::restore::restore_snapshot_context;
use crate::tracker::TrackerState;
use crate::tray::{show_hud_window, show_main_window};
use base64::Engine;
use chrono::Utc;
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use uuid::Uuid;

#[tauri::command]
pub fn get_recent_windows(tracker: State<'_, TrackerState>) -> Vec<WindowContext> {
    tracker.get_recent_windows(5)
}

#[tauri::command]
pub fn get_focus_status(tracker: State<'_, TrackerState>) -> FocusStatus {
    tracker.get_focus_status()
}

#[tauri::command]
pub fn list_snapshots(db: State<'_, Database>, query: Option<String>) -> Result<Vec<Snapshot>, String> {
    db.list_snapshots(query.as_deref())
}

#[tauri::command]
pub fn get_latest_unrestored(db: State<'_, Database>) -> Result<Option<Snapshot>, String> {
    db.get_latest_unrestored()
}

#[tauri::command]
pub fn delete_snapshot(app: AppHandle, db: State<'_, Database>, id: String) -> Result<(), String> {
    db.delete_snapshot(&id)?;
    let _ = app.emit("snapshots-updated", ());
    Ok(())
}

#[tauri::command]
pub async fn restore_snapshot(app: AppHandle, db: State<'_, Database>, id: String) -> Result<(), String> {
    let snapshot = db
        .get_snapshot_by_id(&id)?
        .ok_or_else(|| "Snapshot not found".to_string())?;

    if let Some(hud) = app.get_webview_window("hud") {
        let _ = hud.hide();
    }

    restore_snapshot_context(&app, &snapshot).await?;
    db.mark_restored(&id)?;
    let _ = app.emit("snapshots-updated", ());
    Ok(())
}

#[tauri::command]
pub async fn save_snapshot(
    app: AppHandle,
    raw_note: String,
    audio_base64: Option<String>,
    audio_mime: Option<String>,
    windows: Vec<WindowContext>,
) -> Result<(), String> {
    // Instantly hide HUD for <100ms perceived latency
    if let Some(hud) = app.get_webview_window("hud") {
        let _ = hud.hide();
    }

    tauri::async_runtime::spawn(async move {
        let db = app.state::<Database>();
        let settings = db.get_settings().unwrap_or_default();

        let mut note_text = raw_note.trim().to_string();

        if let Some(b64) = audio_base64.filter(|s| !s.is_empty()) {
            if let Ok(bytes) = base64::engine::general_purpose::STANDARD.decode(b64) {
                let mime = audio_mime.unwrap_or_else(|| "audio/webm".to_string());
                match transcribe_audio(&settings, bytes, &mime).await {
                    Ok(transcript) if !transcript.is_empty() => {
                        if note_text.is_empty() {
                            note_text = transcript;
                        } else {
                            note_text = format!("{note_text}\n{transcript}");
                        }
                    }
                    Err(err) => {
                        let _ = app.emit("snapshot-error", err);
                    }
                    _ => {}
                }
            }
        }

        let card = match compile_snapshot(&settings, &note_text, &windows).await {
            Ok(c) => c,
            Err(err) => {
                let _ = app.emit("snapshot-error", err);
                local_fallback_card(&note_text, &windows)
            }
        };

        let snapshot = Snapshot {
            id: Uuid::new_v4().to_string(),
            created_at: Utc::now().timestamp(),
            raw_note: if note_text.is_empty() {
                None
            } else {
                Some(note_text)
            },
            ai_title: card.title,
            ai_next_step: card.next_step,
            ai_tags: card.tags,
            windows,
            is_restored: false,
        };

        if let Err(err) = db.insert_snapshot(&snapshot) {
            let _ = app.emit("snapshot-error", err);
        } else {
            let _ = app.emit("snapshots-updated", &snapshot);
        }
    });

    Ok(())
}

#[tauri::command]
pub fn get_today_activity(db: State<'_, Database>) -> Result<Vec<ActivityLogSummary>, String> {
    db.get_today_activity()
}

#[tauri::command]
pub fn get_today_hourly_activity(db: State<'_, Database>) -> Result<Vec<HourlyActivity>, String> {
    db.get_today_hourly_activity()
}

#[tauri::command]
pub fn get_settings(db: State<'_, Database>) -> Result<AppSettings, String> {
    db.get_settings()
}

#[tauri::command]
pub fn save_settings(
    app: AppHandle,
    db: State<'_, Database>,
    settings: AppSettings,
) -> Result<(), String> {
    db.save_settings(&settings)?;
    register_global_hotkey(&app, &settings.hotkey)?;

    let autostart = app.autolaunch();
    if settings.autostart {
        let _ = autostart.enable();
    } else {
        let _ = autostart.disable();
    }
    Ok(())
}

#[tauri::command]
pub fn hide_hud(app: AppHandle) {
    if let Some(hud) = app.get_webview_window("hud") {
        let _ = hud.hide();
    }
}

#[tauri::command]
pub fn open_hud(app: AppHandle) {
    show_hud_window(&app);
}

#[tauri::command]
pub fn open_main(app: AppHandle, tab: String) {
    show_main_window(&app, &tab);
}

pub fn register_global_hotkey(app: &AppHandle, hotkey: &str) -> Result<(), String> {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();

    // Normalize user-friendly macOS modifier names to global-hotkey syntax
    let normalized = hotkey
        .trim()
        .replace("Option+", "Alt+")
        .replace("option+", "Alt+")
        .replace("Cmd+", "Super+")
        .replace("Command+", "Super+");

    let app_handle = app.clone();
    gs.on_shortcut(normalized.as_str(), move |_app, _shortcut, event| {
        if event.state() == ShortcutState::Pressed {
            if let Some(hud) = app_handle.get_webview_window("hud") {
                if hud.is_visible().unwrap_or(false) {
                    let _ = hud.hide();
                } else {
                    show_hud_window(&app_handle);
                }
            }
        }
    })
    .map_err(|e| format!("Failed to register hotkey '{hotkey}': {e}"))?;

    Ok(())
}
