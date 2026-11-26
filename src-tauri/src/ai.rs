use crate::models::{AppSettings, LlmCardResponse, WindowContext};
use reqwest::multipart::{Form, Part};
use serde_json::{json, Value};

const SYSTEM_PROMPT: &str = r#"Ты — ИИ-компилятор рабочего контекста в утилите Vespera. Твоя задача — превратить сырую заметку пользователя (часто надиктованную голосом в спешке) и список его открытых окон в чёткую, структурированную карточку возврата к задаче.

Правила:
1. Пиши максимально конкретно, без воды и канцелярита.
2. Поле "next_step" должно начинаться с глагола действия (например: "Проверить токен в auth.ts", "Ответить дизайнеру по макету").
3. Отфильтруй фоновый шум (мессенджеры, музыка, системные окна), если они не относятся к сути заметки.
4. Верни ответ СТРОГО в формате валидного JSON без markdown-обёртки:
{
  "title": "Короткий заголовок задачи (до 6 слов)",
  "next_step": "Конкретное следующее действие (1 предложение)",
  "tags": ["тег1", "тег2"]
}"#;

pub async fn transcribe_audio(
    settings: &AppSettings,
    audio_bytes: Vec<u8>,
    mime_type: &str,
) -> Result<String, String> {
    if settings.api_key.trim().is_empty() {
        return Err("API-ключ не настроен. Укажите его в Настройках для транскрибации голоса.".to_string());
    }

    let ext = if mime_type.contains("mp4") || mime_type.contains("m4a") {
        "m4a"
    } else if mime_type.contains("ogg") {
        "ogg"
    } else if mime_type.contains("wav") {
        "wav"
    } else {
        "webm"
    };

    let base = settings.base_url.trim_end_matches('/');
    let url = format!("{base}/audio/transcriptions");

    let part = Part::bytes(audio_bytes)
        .file_name(format!("voice.{ext}"))
        .mime_str(mime_type)
        .map_err(|e| format!("Invalid mime type: {e}"))?;

    let form = Form::new()
        .part("file", part)
        .text("model", settings.whisper_model.clone());

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(60))
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))?;
    let resp = client
        .post(&url)
        .bearer_auth(settings.api_key.trim())
        .multipart(form)
        .send()
        .await
        .map_err(|e| format!("Whisper request failed: {e}"))?;

    if !resp.status().is_success() {
        let status = resp.status();
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("Whisper API error ({status}): {body}"));
    }

    let json: Value = resp
        .json()
        .await
        .map_err(|e| format!("Failed to parse Whisper response: {e}"))?;

    Ok(json
        .get("text")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim()
        .to_string())
}

pub async fn compile_snapshot(
    settings: &AppSettings,
    raw_note: &str,
    windows: &[WindowContext],
) -> Result<LlmCardResponse, String> {
    if settings.api_key.trim().is_empty() {
        return Ok(local_fallback_card(raw_note, windows));
    }

    let windows_desc = if windows.is_empty() {
        "Нет прикреплённых окон".to_string()
    } else {
        windows
            .iter()
            .map(|w| {
                if let Some(url) = &w.url {
                    format!("- {} — {} ({})", w.app, w.title, url)
                } else {
                    format!("- {} — {}", w.app, w.title)
                }
            })
            .collect::<Vec<_>>()
            .join("\n")
    };

    let user_content = format!(
        "Заметка пользователя:\n{}\n\nОткрытые окна:\n{}",
        if raw_note.trim().is_empty() {
            "(Заметка не введена, ориентируйся по активным окнам)"
        } else {
            raw_note.trim()
        },
        windows_desc
    );

    let base = settings.base_url.trim_end_matches('/');
    let url = format!("{base}/chat/completions");

    let body = json!({
        "model": settings.llm_model,
        "temperature": 0.2,
        "response_format": { "type": "json_object" },
        "messages": [
            { "role": "system", "content": SYSTEM_PROMPT },
            { "role": "user", "content": user_content }
        ]
    });

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(60))
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))?;
    let resp = client
        .post(&url)
        .bearer_auth(settings.api_key.trim())
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("LLM request failed: {e}"))?;

    if !resp.status().is_success() {
        let status = resp.status();
        let err_text = resp.text().await.unwrap_or_default();
        return Err(format!("LLM API error ({status}): {err_text}"));
    }

    let payload: Value = resp
        .json()
        .await
        .map_err(|e| format!("Failed to parse LLM response: {e}"))?;

    let content = payload["choices"][0]["message"]["content"]
        .as_str()
        .ok_or_else(|| "Missing message content in LLM response".to_string())?;

    let cleaned = extract_json_object(content);
    serde_json::from_str::<LlmCardResponse>(&cleaned)
        .map_err(|e| format!("Invalid JSON from LLM: {e}. Raw: {cleaned}"))
}

fn extract_json_object(input: &str) -> String {
    let trimmed = input.trim();
    let without_fences = if trimmed.starts_with("```") {
        let after_open = trimmed
            .find('\n')
            .map(|idx| &trimmed[idx + 1..])
            .unwrap_or(trimmed);
        after_open.trim_end_matches("```").trim()
    } else {
        trimmed
    };

    if let (Some(start), Some(end)) = (without_fences.find('{'), without_fences.rfind('}')) {
        if end >= start {
            return without_fences[start..=end].to_string();
        }
    }
    without_fences.to_string()
}

pub fn local_fallback_card(raw_note: &str, windows: &[WindowContext]) -> LlmCardResponse {
    let note = raw_note.trim();
    let title = if !note.is_empty() {
        note.split_whitespace().take(6).collect::<Vec<_>>().join(" ")
    } else if let Some(first) = windows.first() {
        format!("Работа в {}", first.app)
    } else {
        "Сохранённый рабочий контекст".to_string()
    };

    let next_step = if !note.is_empty() {
        format!("Продолжить задачу: {note}")
    } else if let Some(first) = windows.first() {
        format!("Открыть {} и продолжить с «{}»", first.app, first.title)
    } else {
        "Проверить открытые задачи и выбрать следующий шаг".to_string()
    };

    let mut tags: Vec<String> = windows
        .iter()
        .take(2)
        .map(|w| w.app.to_lowercase().replace(' ', "-"))
        .collect();
    if tags.is_empty() {
        tags.push("context".to_string());
    }

    LlmCardResponse {
        title,
        next_step,
        tags,
    }
}

pub async fn test_connection(settings: &AppSettings) -> Result<String, String> {
    if settings.api_key.trim().is_empty() {
        return Err("Введите API-ключ перед проверкой.".to_string());
    }

    let base = settings.base_url.trim_end_matches('/');
    let url = format!("{base}/models");

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))?;

    let resp = client
        .get(&url)
        .bearer_auth(settings.api_key.trim())
        .send()
        .await
        .map_err(|e| format!("Ошибка подключения: {e}"))?;

    if resp.status().is_success() {
        Ok(format!(
            "Подключение успешно ({}) — модель {} готова",
            settings.provider.to_uppercase(),
            settings.llm_model
        ))
    } else {
        let status = resp.status();
        let body = resp.text().await.unwrap_or_default();
        Err(format!("API вернул {status}: {body}"))
    }
}
