export interface WindowContext {
  app: string;
  title: string;
  url?: string | null;
  process_path?: string | null;
}

export interface Snapshot {
  id: string;
  created_at: number;
  raw_note?: string | null;
  ai_title: string;
  ai_next_step: string;
  ai_tags: string[];
  windows: WindowContext[];
  is_restored: boolean;
}

export interface ActivityLogSummary {
  app_name: string;
  total_duration_sec: number;
  last_seen: number;
}

export interface HourlyActivity {
  hour: number;
  total_duration_sec: number;
}

export interface FocusStatus {
  state: "calm" | "unfocused" | "paused";
  switches_last_15m: number;
  continuous_active_min: number;
  threshold_switches: number;
  threshold_minutes: number;
  is_paused?: boolean;
}

export interface AppSettings {
  provider: "groq" | "openai" | "custom";
  api_key: string;
  base_url: string;
  llm_model: string;
  whisper_model: string;
  hotkey: string;
  switch_threshold: number;
  continuous_minutes_threshold: number;
  autostart: boolean;
}

export type MainTab = "feed" | "rhythm" | "settings";
