<div align="center">

![Vespera Cover](assets/cover.png)

# ⚡ Vespera

**«Кнопка Save / Load для мозга»** — лёгкая кроссплатформенная утилита в системном трее для сохранения и мгновенного восстановления рабочего контекста.

[![Build Tauri App](https://img.shields.io/github/actions/workflow/status/anom-developer/vespera/build.yml?branch=main&style=for-the-badge&logo=githubactions&logoColor=white&label=CI%20Build)](https://github.com/anom-developer/vespera/actions)
[![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20macOS-10B981?style=for-the-badge&logo=tauri&logoColor=white)](#-установка-и-сборка)
[![Stack](https://img.shields.io/badge/Tauri%20v2-React%20%2B%20Rust-09090B?style=for-the-badge&logo=rust&logoColor=F59E0B)](#-технологический-стек)
[![Privacy](https://img.shields.io/badge/Privacy-100%25%20Local%20SQLite-10B981?style=for-the-badge&logo=sqlite&logoColor=white)](#-приватность)

</div>

---

## 🎬 Как это работает

<div align="center">

![Vespera Demo](assets/demo.gif)

</div>

1. **Поймали расфокус или нужно переключиться?** Жмите `Alt + Space` (`Option + Space` на macOS) — за `<100 мс` поверх всех окон открывается Spotlight HUD.
2. **Зафиксируйте мысль за 3 секунды:** введите короткую заметку или надиктуйте голосом (Push-to-Talk). Активные окна и ссылки подтянутся автоматически (лишние можно убрать в 1 клик или добавить свой `+ URL`).
3. **Нажмите `Enter`:** окно мгновенно скроется, а в фоне Whisper + LLM скомпилируют структурированную карточку (**Заголовок**, **Конкретный следующий шаг**, **#теги**) и сохранят её в локальный SQLite.
4. **Возвращайтесь в поток в 1 клик:** кнопка **«Восстановить»** откроет нужные вкладки, сфокусирует приложения и выведет плавающий тост со следующим шагом.

---

## ✨ Ключевые возможности

| Модуль | Описание |
| :--- | :--- |
| 🟢 **Умный трей-индикатор** | Живёт в фоне (`< 50 МБ` RAM). Зелёная иконка при спокойном ритме; янтарная пульсирующая + мягкое уведомление при высоком темпе переключений (`> 35` за 15 мин) или работе дольше 90 минут без паузы. |
| ⚡ **Spotlight HUD (`Alt+Space`)** | Полупрозрачное окно без рамок поверх полноэкранных приложений. Поддержка текста, голоса (визуализация волны) и ручного прикрепления `+ URL`. |
| 🧠 **AI-компиляция + Fallback** | Интеграция с **Groq** (`whisper-large-v3-turbo` + `llama-3.3-70b-versatile`), **OpenAI** (`whisper-1` + `gpt-4o-mini`) или любым **OpenAI-compatible API**. Без ключа работает локальный fallback. |
| 🔄 **Восстановление в 1 клик** | Открывает сохранённые URL в браузере, активирует/запускает приложения и показывает floating toast: *«Контекст восстановлен. Следующий шаг: ...»*. |
| 🗂️ **Лента срезов с фильтрами** | Поиск по тексту, фильтрация по статусу (*Все / Активные / Восстановленные*) и кликабельным `#тегам`, инлайн-редактирование карточек, копирование и экспорт в **Markdown (`.md`)**. |
| 🧘 **Ритм, Focus Shield и паузы** | График активности по часам, топ приложений за день, кнопка **«Пауза 30м»** (Focus Shield), сброс таймера **«Я отдохнул»** и 3 встроенных 5-минутных сценария отдыха с таймером. |
| 🔌 **Проверка API в Настройках** | Кнопка **«Проверить API»** для мгновенной валидации ключа и модели, настройка глобального хоткея, порогов расфокуса и автозапуска. |

---

## 🔒 Приватность

* **Никаких скриншотов и кейлоггеров.**
* В таблицу `activity_logs` локальной БД SQLite записываются **только агрегаты** (`app_name` и длительность в секундах).
* Заголовки окон хранятся исключительно в оперативной памяти (RAM) для быстрого прикрепления к срезу, когда вы сами нажимаете хоткей.
* Все срезы и настройки хранятся локально на вашем устройстве.

---

## 🛠 Технологический стек

* **Desktop Core:** [Tauri v2](https://v2.tauri.app/) (Rust backend + `TrayIcon`, `global-shortcut`, `shell`, `notification`, `autostart`)
* **Frontend:** React 19 + TypeScript + Tailwind CSS v4 + Lucide Icons
* **Database:** Локальный SQLite (`rusqlite` with `bundled` feature)
* **Window Tracking:** `active-win-pos-rs`
* **AI & Voice:** Web Audio `MediaRecorder` + OpenAI-compatible Whisper & Chat Completions API (`reqwest`)

---

## 📦 Установка и сборка

### Готовые установщики
Автоматическая сборка `.exe` (Windows) и `.dmg` (macOS) выполняется в [GitHub Actions](https://github.com/anom-developer/vespera/actions) при каждом пуше в `main`.

### Локальная разработка

#### Требования
- **Node.js** 20+
- **Rust** (`rustup` / `cargo`)
- **Windows:** Microsoft C++ Build Tools (MSVC) и WebView2
- **macOS:** Xcode Command Line Tools (`xcode-select --install`)

#### Команды
```bash
# Клонировать репозиторий
git clone https://github.com/anom-developer/vespera.git
cd vespera

# Установить зависимости
npm install

# Проверить TypeScript и собрать фронтенд
npm run build

# Запустить приложение в режиме разработки
npm run tauri dev

# Собрать релизный установщик (.exe / .msi / .dmg)
npm run tauri build
```

---

<div align="center">
  <sub>Сделано для глубокого фокуса без потери контекста • <a href="LICENSE">MIT License</a> • <a href="CONTRIBUTING.md">Contributing</a></sub>
</div>
