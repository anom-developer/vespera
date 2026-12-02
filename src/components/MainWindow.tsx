import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { Activity, AlertTriangle, KeyRound, Layers, Settings, Sparkles, X } from "lucide-react";
import { api } from "../api";
import type { AppSettings, MainTab } from "../types";
import { SnapshotsTab } from "./SnapshotsTab";
import { RhythmTab } from "./RhythmTab";
import { SettingsTab } from "./SettingsTab";

export function MainWindow() {
  const [tab, setTab] = useState<MainTab>("feed");
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [missingApiKey, setMissingApiKey] = useState(false);

  useEffect(() => {
    api
      .getSettings()
      .then((s) => setMissingApiKey(!s.api_key.trim()))
      .catch(() => {});

    const unlistenTab = listen<MainTab>("navigate-tab", (e) => {
      if (e.payload) setTab(e.payload);
    });
    const unlistenErr = listen<string>("snapshot-error", (e) => {
      if (e.payload) setErrorBanner(e.payload);
    });
    const unlistenSettings = listen<AppSettings>("settings-updated", (e) => {
      if (e.payload) setMissingApiKey(!e.payload.api_key.trim());
    });
    return () => {
      unlistenTab.then((fn) => fn());
      unlistenErr.then((fn) => fn());
      unlistenSettings.then((fn) => fn());
    };
  }, []);

  const tabs: { id: MainTab; label: string; icon: typeof Layers }[] = [
    { id: "feed", label: "Лента срезов", icon: Layers },
    { id: "rhythm", label: "Ритм и паузы", icon: Activity },
    { id: "settings", label: "Настройки", icon: Settings },
  ];

  return (
    <div className="flex h-full w-full flex-col bg-zinc-950 text-zinc-100">
      {/* Top Navigation */}
      <header className="flex items-center justify-between border-b border-zinc-800/80 px-5 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
            <Sparkles className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold tracking-tight">Vespera</span>
        </div>

        <nav className="flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900/70 p-1">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? "bg-zinc-800 text-zinc-100 shadow-sm"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* Onboarding API Key Hint */}
      {missingApiKey && tab !== "settings" && (
        <div className="mx-5 mt-3 flex items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-200">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>
              Сейчас работает локальный режим без ИИ. Добавьте бесплатный Groq или OpenAI ключ для AI-карточек и голосовой транскрибации.
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTab("settings")}
              className="rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-emerald-400"
            >
              Настроить
            </button>
            <button
              type="button"
              onClick={() => setMissingApiKey(false)}
              className="rounded p-0.5 text-emerald-400 hover:bg-emerald-500/20"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Error Banner */}
      {errorBanner && (
        <div className="mx-5 mt-3 flex items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
            <span>{errorBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="rounded p-0.5 text-amber-400 hover:bg-amber-500/20"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Active Tab Content */}
      <main className="min-h-0 flex-1 p-5">
        {tab === "feed" && <SnapshotsTab />}
        {tab === "rhythm" && <RhythmTab />}
        {tab === "settings" && <SettingsTab />}
      </main>
    </div>
  );
}
