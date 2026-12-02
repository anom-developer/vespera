use crate::db::Database;
use crate::models::{FocusStatus, WindowContext};
use crate::tray::update_tray_icon;
use active_win_pos_rs::get_active_window;
use chrono::Utc;
use std::collections::VecDeque;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_notification::NotificationExt;

const POLL_INTERVAL_SECS: u64 = 5;
const WINDOW_BUFFER_LIMIT: usize = 12;
const SWITCH_WINDOW_SECS: i64 = 900; // 15 minutes
const PAUSE_RESET_SECS: i64 = 180; // 3 minutes
const NOTIFICATION_COOLDOWN_SECS: i64 = 2700; // 45 minutes

pub struct TrackerState {
    recent_windows: Mutex<VecDeque<WindowContext>>,
    switch_timestamps: Mutex<VecDeque<i64>>,
    focus_status: Mutex<FocusStatus>,
    last_notification_at: Mutex<Option<i64>>,
    paused_until: Mutex<Option<i64>>,
    reset_requested: AtomicBool,
}

impl TrackerState {
    pub fn new() -> Self {
        Self {
            recent_windows: Mutex::new(VecDeque::with_capacity(WINDOW_BUFFER_LIMIT)),
            switch_timestamps: Mutex::new(VecDeque::new()),
            focus_status: Mutex::new(FocusStatus {
                state: "calm".to_string(),
                switches_last_15m: 0,
                continuous_active_min: 0,
                threshold_switches: 35,
                threshold_minutes: 90,
                is_paused: false,
            }),
            last_notification_at: Mutex::new(None),
            paused_until: Mutex::new(None),
            reset_requested: AtomicBool::new(false),
        }
    }

    pub fn request_reset(&self) {
        if let Ok(mut switches) = self.switch_timestamps.lock() {
            switches.clear();
        }
        if let Ok(mut notif) = self.last_notification_at.lock() {
            *notif = None;
        }
        self.reset_requested.store(true, Ordering::Relaxed);
    }

    pub fn set_pause_minutes(&self, minutes: u64) {
        if let Ok(mut paused) = self.paused_until.lock() {
            if minutes == 0 {
                *paused = None;
            } else {
                *paused = Some(Utc::now().timestamp() + (minutes as i64) * 60);
            }
        }
    }

    pub fn is_paused_now(&self, now: i64) -> bool {
        if let Ok(mut paused) = self.paused_until.lock() {
            if let Some(until) = *paused {
                if now < until {
                    return true;
                }
                *paused = None;
            }
        }
        false
    }

    pub fn update_thresholds(&self, switch_threshold: usize, continuous_minutes_threshold: u64) {
        let mut status = self.focus_status.lock().unwrap_or_else(|e| e.into_inner());
        status.threshold_switches = switch_threshold;
        status.threshold_minutes = continuous_minutes_threshold;
    }

    pub fn get_recent_windows(&self, limit: usize) -> Vec<WindowContext> {
        let guard = self.recent_windows.lock().unwrap_or_else(|e| e.into_inner());
        guard.iter().take(limit).cloned().collect()
    }

    pub fn get_focus_status(&self) -> FocusStatus {
        self.focus_status.lock().unwrap_or_else(|e| e.into_inner()).clone()
    }

    fn push_window(&self, ctx: WindowContext) {
        let mut guard = self.recent_windows.lock().unwrap_or_else(|e| e.into_inner());
        // Skip Vespera's own windows and OS lock screens so the HUD never captures them
        let lower = ctx.app.to_lowercase();
        if lower.contains("vespera")
            || lower.contains("lockapp")
            || lower.contains("loginwindow")
            || lower.contains("screensaver")
        {
            return;
        }
        guard.retain(|w| !(w.app == ctx.app && w.title == ctx.title));
        guard.push_front(ctx);
        while guard.len() > WINDOW_BUFFER_LIMIT {
            guard.pop_back();
        }
    }
}

fn infer_url_from_title(app: &str, title: &str) -> Option<String> {
    let lower_app = app.to_lowercase();
    let is_browser = ["chrome", "edge", "firefox", "brave", "arc", "safari", "opera"]
        .iter()
        .any(|b| lower_app.contains(b));
    if !is_browser {
        return None;
    }

    // Look for explicit http(s)://, localhost:port, or domain-like token in the window title
    for token in title.split_whitespace() {
        let clean = token.trim_matches(|c: char| !c.is_alphanumeric() && c != '.' && c != ':' && c != '/' && c != '-' && c != '_');
        if clean.starts_with("http://") || clean.starts_with("https://") {
            return Some(clean.to_string());
        }
        if clean.starts_with("localhost:") || clean.starts_with("127.0.0.1:") {
            return Some(format!("http://{clean}"));
        }
        if clean.contains('.') && !clean.ends_with('.') && clean.len() > 4 {
            let host = clean.split('/').next().unwrap_or(clean);
            let tld_like = host.split('.').last().unwrap_or("");
            if ["com", "org", "io", "dev", "ai", "ru", "net", "app", "co", "me"].contains(&tld_like) {
                return Some(format!("https://{clean}"));
            }
        }
    }
    None
}

pub fn start_tracker(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let mut last_app = String::new();
        let mut last_title = String::new();
        let mut session_start_ts = Utc::now().timestamp();
        let mut last_activity_ts = session_start_ts;
        let mut last_loop_ts = session_start_ts;
        let mut pulse_tick = false;

        let mut interval = tokio::time::interval(Duration::from_secs(POLL_INTERVAL_SECS));
        loop {
            interval.tick().await;
            pulse_tick = !pulse_tick;

            let now = Utc::now().timestamp();
            let db = app.state::<Database>();
            let tracker = app.state::<TrackerState>();
            // Reset continuous session if user requested reset or system slept > 3 minutes
            if tracker.reset_requested.swap(false, Ordering::Relaxed) || now - last_loop_ts > PAUSE_RESET_SECS {
                session_start_ts = now;
            }
            last_loop_ts = now;
            let settings = db.get_settings().unwrap_or_default();

            if let Ok(active) = get_active_window() {
                let app_name = active.app_name.trim().to_string();
                let title = active.title.trim().to_string();
                let process_path = Some(active.process_path.to_string_lossy().to_string());
                let lower_app = app_name.to_lowercase();

                if !app_name.is_empty()
                    && !lower_app.contains("vespera")
                    && !lower_app.contains("lockapp")
                    && !lower_app.contains("loginwindow")
                    && !lower_app.contains("screensaver")
                {
                    let url = infer_url_from_title(&app_name, &title);
                    tracker.push_window(WindowContext {
                        app: app_name.clone(),
                        title: title.clone(),
                        url,
                        process_path,
                    });

                    // Log aggregated app duration (privacy: no title stored in DB)
                    let _ = db.log_activity(now, &app_name, POLL_INTERVAL_SECS as i64);

                    // Detect context switch
                    if !last_app.is_empty() && (app_name != last_app || title != last_title) {
                        let mut switches = tracker.switch_timestamps.lock().unwrap();
                        switches.push_back(now);
                    }

                    // Reset continuous session if there was a pause > 3 min
                    if now - last_activity_ts > PAUSE_RESET_SECS {
                        session_start_ts = now;
                    }
                    last_activity_ts = now;
                    last_app = app_name;
                    last_title = title;
                }
            }

            // Prune switches older than 15 minutes
            let switches_last_15m = {
                let mut switches = tracker.switch_timestamps.lock().unwrap();
                while let Some(&ts) = switches.front() {
                    if now - ts > SWITCH_WINDOW_SECS {
                        switches.pop_front();
                    } else {
                        break;
                    }
                }
                switches.len()
            };

            let is_paused = tracker.is_paused_now(now);
            let continuous_active_min = ((now - session_start_ts).max(0) as u64) / 60;
            let is_unfocused = !is_paused
                && (switches_last_15m > settings.switch_threshold
                    || continuous_active_min >= settings.continuous_minutes_threshold);

            let new_state = if is_paused {
                "paused"
            } else if is_unfocused {
                "unfocused"
            } else {
                "calm"
            };

            let status = FocusStatus {
                state: new_state.to_string(),
                switches_last_15m,
                continuous_active_min,
                threshold_switches: settings.switch_threshold,
                threshold_minutes: settings.continuous_minutes_threshold,
                is_paused,
            };

            {
                let mut guard = tracker.focus_status.lock().unwrap();
                *guard = status.clone();
            }

            let _ = app.emit("focus-status-changed", &status);
            update_tray_icon(&app, is_unfocused, pulse_tick);

            if is_unfocused {
                let mut last_notif = tracker.last_notification_at.lock().unwrap();
                let should_notify = match *last_notif {
                    Some(prev) => now - prev >= NOTIFICATION_COOLDOWN_SECS,
                    None => true,
                };
                if should_notify {
                    *last_notif = Some(now);
                    let _ = app
                        .notification()
                        .builder()
                        .title("Vespera — Замечен расфокус")
                        .body("Высокий темп переключений. Сделать срез контекста и 5-минутный перерыв?")
                        .show();
                }
            }
        }
    });
}
