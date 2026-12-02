<div align="center">

![Vespera Cover](assets/cover.png)

<br />

[![Build Tauri App](https://img.shields.io/github/actions/workflow/status/anom-developer/vespera/build.yml?branch=main&style=for-the-badge&logo=githubactions&logoColor=white&label=CI%20Build)](https://github.com/anom-developer/vespera/actions)
[![Download Release](https://img.shields.io/github/v/release/anom-developer/vespera?style=for-the-badge&logo=github&logoColor=white&color=10B981&label=Download)](https://github.com/anom-developer/vespera/releases/latest)
[![Platform](https://img.shields.io/badge/Windows%20%7C%20macOS-Tauri%20v2-10B981?style=for-the-badge&logo=tauri&logoColor=white)](#-установка-и-сборка)
[![Privacy](https://img.shields.io/badge/Storage-Local--First%20SQLite-18181B?style=for-the-badge&logo=sqlite&logoColor=10B981)](#-приватность-и-архитектура)
[![License: MIT](https://img.shields.io/badge/License-MIT-18181B?style=for-the-badge)](LICENSE)

<p>
  <a href="#-как-это-работает">Демо</a> •
  <a href="#-возможности">Возможности</a> •
  <a href="#-интерфейс">Интерфейс</a> •
  <a href="#-приватность-и-архитектура">Приватность</a> •
  <a href="#-установка-и-сборка">Установка</a> •
  <a href="CONTRIBUTORS.md">Участники</a>
</p>

</div>

---

## 🎬 Как это работает

<div align="center">

![Vespera Demo](assets/demo.gif)

</div>

1. **Заметили расфокус или пора переключаться?** Нажмите `Alt + Space` (`Option + Space` на macOS) — за `< 100 мс` поверх всех окон появится компактный Spotlight HUD.
2. **Сохраните мысль за 3 секунды:** введите короткую заметку текстом или надиктуйте голосом. Последние активные окна и ссылки подтянутся автоматически (лишние можно убрать кликом, а нужную ссылку добавить через `+ URL`).
3. **Нажмите `Enter`:** окно мгновенно скроется, а в фоне Whisper + LLM соберут структурированную карточку (**Заголовок**, **Следующий шаг**, **#теги**) в локальный SQLite.
4. **Вернитесь в задачу в 1 клик:** кнопка **«Восстановить»** откроет сохранённые вкладки и приложения и покажет плавающий тост со следующим шагом.

---

## ✨ Возможности

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🟢 Фоновый трекер и трей</h3>
      <p>Работает в системном трее (<code>&lt; 50 МБ</code> RAM). Иконка меняет цвет с зелёного на пульсирующий янтарный при частых переключениях (<code>&gt; 35</code> за 15 мин) или работе дольше 90 минут без перерыва.</p>
    </td>
    <td width="50%" valign="top">
      <h3>⚡ Spotlight HUD (<code>Alt+Space</code>)</h3>
      <p>Прозрачное окно поверх полноэкранных приложений: автофокус поля ввода, запись голоса с волной (Push-to-Talk), чипсы активных окон и ручное добавление <code>+ URL</code>.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🧠 AI-компиляция + Fallback</h3>
      <p>Поддержка <b>Groq</b> (<code>whisper-large-v3-turbo</code> + <code>llama-3.3-70b-versatile</code>), <b>OpenAI</b> (<code>whisper-1</code> + <code>gpt-4o-mini</code>) и любых <b>OpenAI-compatible API</b>. Без ключа работает локальный fallback.</p>
    </td>
    <td width="50%" valign="top">
      <h3>🗂️ Лента срезов и экспорт</h3>
      <p>Полнотекстовый поиск, фильтры по статусу (<i>Все / Активные / Восстановленные</i>) и кликабельным <code>#тегам</code>, инлайн-редактирование карточек, копирование и экспорт в <b>Markdown</b> и <b>JSON</b>.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🧘 Ритм и Focus Shield</h3>
      <p>График активности по часам, топ приложений за день, кнопка <b>«Пауза 30м»</b> (Focus Shield), сброс таймера <b>«Я отдохнул»</b> и 3 встроенных 5-минутных сценария микро-отдыха.</p>
    </td>
    <td width="50%" valign="top">
      <h3>🔌 Гибкие настройки</h3>
      <p>Встроенная кнопка <b>«Проверить API»</b> для быстрой валидации ключа, настройка глобального хоткея, порогов расфокуса и автозапуска при старте системы.</p>
    </td>
  </tr>
</table>

---

## 🖥 Интерфейс

<div align="center">

![Vespera UI Showcase](assets/ui-showcase.png)

</div>

---

## 🔒 Приватность и архитектура

- **Никаких скриншотов и записи нажатий клавиш.**
- В таблицу `activity_logs` локальной базы SQLite записываются **только агрегаты** (`app_name` и длительность в секундах).
- Заголовки окон хранятся исключительно в оперативной памяти (RAM) для прикрепления к срезу при нажатии хоткея.
- **Стек:** Tauri v2 (Rust) + React 19 + TypeScript + Tailwind CSS v4 + SQLite (`rusqlite`) + `active-win-pos-rs`.

---

## 📦 Установка и сборка

### Готовые сборки
Скачайте готовый установщик для **Windows (`.exe` / `.msi`)** или **macOS (`.dmg`)** со страницы [GitHub Releases](https://github.com/anom-developer/vespera/releases/latest).
Сборка обновляется автоматически в [GitHub Actions](https://github.com/anom-developer/vespera/actions).

### Локальная разработка

```bash
# 1. Клонировать репозиторий
git clone https://github.com/anom-developer/vespera.git
cd vespera

# 2. Установить зависимости
npm install

# 3. Проверить TypeScript и собрать фронтенд
npm run build

# 4. Запустить в режиме разработки (нужен Rust + MSVC/Xcode CLI)
npm run tauri dev

# 5. Собрать релизный установщик (.exe / .dmg)
npm run tauri build
```

---

<div align="center">
  <sub>Сделано для глубокого фокуса без потери контекста • <a href="CONTRIBUTING.md">Contributing</a> • <a href="CONTRIBUTORS.md">Contributors</a> • <a href="LICENSE">MIT License</a></sub>
</div>
