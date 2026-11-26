# Участие в разработке Vespera (Contributing)

Спасибо за интерес к **Vespera**! Мы рады баг-репортам, идеям по UX и Pull Request'ам.

## Быстрый старт для разработчиков

1. Сделайте форк репозитория и клонируйте его локально:
   ```bash
   git clone https://github.com/anom-developer/vespera.git
   cd vespera
   ```
2. Установите зависимости фронтенда:
   ```bash
   npm install
   ```
3. Запустите приложение в режиме разработки (потребуются Rust и системные инструменты для Tauri):
   ```bash
   npm run tauri dev
   ```

## Структура проекта

- `src/` — React 19 + TypeScript + Tailwind CSS v4 фронтенд (`HudWindow`, `MainWindow`, `SnapshotsTab`, `RhythmTab`, `SettingsTab`, `ToastWindow`).
- `src-tauri/src/` — Rust бэкенд на Tauri v2:
  - `db.rs` — локальная БД SQLite (`snapshots`, `activity_logs`, `settings`).
  - `tracker.rs` — фоновый трекер активных окон и детектор расфокуса.
  - `tray.rs` — системный трей и переключение иконок.
  - `ai.rs` — транскрибация (Whisper) и компиляция карточек (OpenAI-compatible API + локальный fallback).
  - `restore.rs` — восстановление URL/приложений и плавающий toast.
  - `commands.rs` — Tauri IPC-команды.

## Правила для Pull Request

1. Создавайте отдельную ветку от `main` (например, `feat/browser-extension` или `fix/tray-tooltip`).
2. Перед отправкой PR убедитесь, что проходят проверки:
   ```bash
   npm run build
   cd src-tauri && cargo check
   ```
3. Соблюдайте принцип приватности проекта: **никаких скриншотов и записи заголовков окон на диск** — в `activity_logs` сохраняются только агрегаты по имени приложения.
4. Опишите в PR, что именно изменилось и как это проверить.
