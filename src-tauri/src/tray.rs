use std::sync::atomic::{AtomicU8, Ordering};
use tauri::{
    image::Image,
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager,
};

const TRAY_ID: &str = "vespera-tray";
// 0 = calm, 1 = unfocused dim, 2 = unfocused bright
static LAST_TRAY_VISUAL: AtomicU8 = AtomicU8::new(0);

/// Generates a crisp 32x32 RGBA tray icon with a colored status ring & core.
fn build_status_icon(r: u8, g: u8, b: u8) -> Image<'static> {
    let size = 32usize;
    let mut rgba = vec![0u8; size * size * 4];
    let center = (size as f32 - 1.0) / 2.0;

    for y in 0..size {
        for x in 0..size {
            let dx = x as f32 - center;
            let dy = y as f32 - center;
            let dist = (dx * dx + dy * dy).sqrt();
            let idx = (y * size + x) * 4;

            if dist <= 13.5 && dist >= 10.5 {
                // Outer ring
                rgba[idx] = r;
                rgba[idx + 1] = g;
                rgba[idx + 2] = b;
                rgba[idx + 3] = 220;
            } else if dist < 10.5 && dist >= 7.0 {
                // Dark background ring
                rgba[idx] = 18;
                rgba[idx + 1] = 18;
                rgba[idx + 2] = 22;
                rgba[idx + 3] = 245;
            } else if dist < 7.0 {
                // Center status dot
                rgba[idx] = r;
                rgba[idx + 1] = g;
                rgba[idx + 2] = b;
                rgba[idx + 3] = 255;
            }
        }
    }

    Image::new_owned(rgba, size as u32, size as u32)
}

pub fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let quick_item = MenuItem::with_id(app, "quick_snapshot", "Быстрый срез", true, None::<&str>)?;
    let history_item = MenuItem::with_id(app, "open_history", "История и ритм", true, None::<&str>)?;
    let reset_item = MenuItem::with_id(app, "reset_session", "Сбросить таймер сессии", true, None::<&str>)?;
    let settings_item = MenuItem::with_id(app, "open_settings", "Настройки", true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "quit", "Выход", true, None::<&str>)?;

    let menu = Menu::with_items(app, &[&quick_item, &history_item, &reset_item, &settings_item, &sep, &quit_item])?;

    let calm_icon = build_status_icon(16, 185, 129); // Emerald #10B981

    TrayIconBuilder::with_id(TRAY_ID)
        .icon(calm_icon)
        .tooltip("Vespera — Фокус в норме")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "quick_snapshot" => {
                show_hud_window(app);
            }
            "open_history" => {
                show_main_window(app, "feed");
            }
            "reset_session" => {
                let tracker = app.state::<crate::tracker::TrackerState>();
                tracker.request_reset();
                update_tray_icon(app, false, false);
            }
            "open_settings" => {
                show_main_window(app, "settings");
            }
            "quit" => {
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle(), "feed");
            }
        })
        .build(app)?;

    Ok(())
}

pub fn update_tray_icon(app: &AppHandle, is_unfocused: bool, pulse_bright: bool) {
    let next_visual = if is_unfocused {
        if pulse_bright { 2 } else { 1 }
    } else {
        0
    };
    let prev = LAST_TRAY_VISUAL.swap(next_visual, Ordering::Relaxed);
    if prev == next_visual {
        return;
    }

    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        let (icon, tooltip) = if is_unfocused {
            let icon = if pulse_bright {
                build_status_icon(245, 158, 11) // Bright Amber #F59E0B
            } else {
                build_status_icon(180, 83, 9) // Dim Amber #B45309
            };
            (icon, "Vespera — Зафиксирован расфокус")
        } else {
            (build_status_icon(16, 185, 129), "Vespera — Фокус в норме")
        };
        let _ = tray.set_icon(Some(icon));
        let _ = tray.set_tooltip(Some(tooltip));
    }
}

pub fn show_hud_window(app: &AppHandle) {
    if let Some(hud) = app.get_webview_window("hud") {
        let _ = hud.center();
        let _ = hud.show();
        let _ = hud.set_focus();
        let _ = app.emit("hud-opened", ());
    }
}

pub fn show_main_window(app: &AppHandle, tab: &str) {
    if let Some(main_win) = app.get_webview_window("main") {
        let _ = main_win.show();
        let _ = main_win.unminimize();
        let _ = main_win.set_focus();
        let _ = app.emit("navigate-tab", tab);
    }
}
