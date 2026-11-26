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
  updateSnapshot: (payload: {
    id: string;
    ai_title: string;
    ai_next_step: string;
    ai_tags: string[];
    windows: WindowContext[];
  }) =>
    invoke<void>("update_snapshot", {
      id: payload.id,
      aiTitle: payload.ai_title,
      aiNextStep: payload.ai_next_step,
      aiTags: payload.ai_tags,
      windows: payload.windows,
    }),
  toggleSnapshotRestored: (id: string, isRestored: boolean) =>
    invoke<void>("toggle_snapshot_restored", { id, isRestored }),
  restoreSnapshot: (id: string) => invoke<void>("restore_snapshot", { id }),
  testAiConnection: (settings: AppSettings) =>
    invoke<string>("test_ai_connection", { settings }),
  resetFocusSession: () => invoke<void>("reset_focus_session"),
  setFocusPause: (minutes: number) =>
    invoke<void>("set_focus_pause", { minutes }),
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
