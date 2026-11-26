use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WindowContext {
    pub app: String,
    pub title: String,
    #[serde(default)]
    pub url: Option<String>,
    #[serde(default)]
    pub process_path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Snapshot {
    pub id: String,
    pub created_at: i64,
    pub raw_note: Option<String>,
    pub ai_title: String,
    pub ai_next_step: String,
    pub ai_tags: Vec<String>,
    pub windows: Vec<WindowContext>,
    pub is_restored: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActivityLogSummary {
    pub app_name: String,
    pub total_duration_sec: i64,
    pub last_seen: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HourlyActivity {
    pub hour: u32,
    pub total_duration_sec: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FocusStatus {
    pub state: String, // "calm" | "unfocused"
    pub switches_last_15m: usize,
    pub continuous_active_min: u64,
    pub threshold_switches: usize,
    pub threshold_minutes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppSettings {
    pub provider: String, // "openai" | "groq" | "custom"
    pub api_key: String,
    pub base_url: String,
    pub llm_model: String,
    pub whisper_model: String,
    pub hotkey: String,
    pub switch_threshold: usize,
    pub continuous_minutes_threshold: u64,
    pub autostart: bool,
}

impl Default for AppSettings {
    fn default() -> Self {
        #[cfg(target_os = "macos")]
        let default_hotkey = "Option+Space".to_string();
        #[cfg(not(target_os = "macos"))]
        let default_hotkey = "Alt+Space".to_string();

        Self {
            provider: "groq".to_string(),
            api_key: String::new(),
            base_url: "https://api.groq.com/openai/v1".to_string(),
            llm_model: "llama-3.3-70b-versatile".to_string(),
            whisper_model: "whisper-large-v3-turbo".to_string(),
            hotkey: default_hotkey,
            switch_threshold: 35,
            continuous_minutes_threshold: 90,
            autostart: false,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LlmCardResponse {
    pub title: String,
    pub next_step: String,
    #[serde(default)]
    pub tags: Vec<String>,
}
