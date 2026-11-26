import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type {
  ActivityLogSummary,
  AppSettings,
  FocusStatus,
  HourlyActivity,
  MainTab,
  Snapshot,
  WindowContext,
} from "./types";

export function getWindowLabel(): string {
  try {
    return getCurrentWindow().label;
  } catch {
    return "main";
  }
}

export const api = {
  getRecentWindows: () => invoke<WindowContext[]>("get_recent_windows"),
  getFocusStatus: () => invoke<FocusStatus>("get_focus_status"),
  listSnapshots: (query?: string) =>
    invoke<Snapshot[]>("list_snapshots", { query: query || null }),
  getLatestUnrestored: () => invoke<Snapshot | null>("get_latest_unrestored"),
  deleteSnapshot: (id: string) => invoke<void>("delete_snapshot", { id }),
  restoreSnapshot: (id: string) => invoke<void>("restore_snapshot", { id }),
  saveSnapshot: (payload: {
    raw_note: string;
    audio_base64: string | null;
    audio_mime: string | null;
    windows: WindowContext[];
  }) =>
    invoke<void>("save_snapshot", {
      rawNote: payload.raw_note,
      audioBase64: payload.audio_base64,
      audioMime: payload.audio_mime,
      windows: payload.windows,
    }),
  getTodayActivity: () => invoke<ActivityLogSummary[]>("get_today_activity"),
  getTodayHourlyActivity: () =>
    invoke<HourlyActivity[]>("get_today_hourly_activity"),
  getSettings: () => invoke<AppSettings>("get_settings"),
  saveSettings: (settings: AppSettings) =>
    invoke<void>("save_settings", { settings }),
  hideHud: () => invoke<void>("hide_hud"),
  openHud: () => invoke<void>("open_hud"),
  openMain: (tab: MainTab) => invoke<void>("open_main", { tab }),
};
