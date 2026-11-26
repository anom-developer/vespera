import { useEffect, useState } from "react";
import { Check, Eye, EyeOff, Loader2, PlugZap, Save } from "lucide-react";
import { api } from "../api";
import type { AppSettings } from "../types";

const PRESETS = {
  groq: {
    base_url: "https://api.groq.com/openai/v1",
    llm_model: "llama-3.3-70b-versatile",
    whisper_model: "whisper-large-v3-turbo",
  },
  openai: {
    base_url: "https://api.openai.com/v1",
    llm_model: "gpt-4o-mini",
    whisper_model: "whisper-1",
  },
};

export function SettingsTab() {
  const [settings, setSettings] = useState<AppSettings>({
    provider: "groq",
    api_key: "",
    base_url: PRESETS.groq.base_url,
    llm_model: PRESETS.groq.llm_model,
    whisper_model: PRESETS.groq.whisper_model,
    hotkey: "Alt+Space",
    switch_threshold: 35,
    continuous_minutes_threshold: 90,
    autostart: false,
  });
  const [showKey, setShowKey] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => {
    api
      .getSettings()
      .then(setSettings)
      .catch(() => {});
  }, []);

  const handleProviderChange = (provider: "groq" | "openai" | "custom") => {
    if (provider === "groq" || provider === "openai") {
      setSettings((prev) => ({
        ...prev,
        provider,
        ...PRESETS[provider],
      }));
    } else {
      setSettings((prev) => ({ ...prev, provider }));
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const msg = await api.testAiConnection(settings);
      setTestResult({ ok: true, msg });
    } catch (err) {
      setTestResult({ ok: false, msg: String(err) });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.saveSettings(settings);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (err) {
      setError(String(err));
    }
  };

  return (
    <form onSubmit={handleSave} className="flex h-full flex-col gap-4 overflow-y-auto pr-1">
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-zinc-400">Провайдер ИИ</label>
          <select
            value={settings.provider}
            onChange={(e) =>
              handleProviderChange(e.target.value as AppSettings["provider"])
            }
            className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
          >
            <option value="groq">Groq (быстрый, Whisper + Llama 3.3)</option>
            <option value="openai">OpenAI (Whisper-1 + GPT-4o-mini)</option>
            <option value="custom">Custom OpenAI-compatible</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-zinc-400">API-ключ</label>
          <div className="relative">
            <input
              type={showKey ? "text" : "password"}
              value={settings.api_key}
              onChange={(e) =>
                setSettings((prev) => ({ ...prev, api_key: e.target.value }))
              }
              placeholder="gsk_... или sk-..."
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2 pl-3 pr-9 text-sm text-zinc-100 placeholder-zinc-500 focus:border-emerald-500/60 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowKey(!showKey)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
            >
              {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-zinc-400">Base URL</label>
          <input
            type="text"
            value={settings.base_url}
            onChange={(e) =>
              setSettings((prev) => ({ ...prev, base_url: e.target.value }))
            }
            className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-zinc-400">
            Глобальный хоткей
          </label>
          <input
            type="text"
            value={settings.hotkey}
            onChange={(e) =>
              setSettings((prev) => ({ ...prev, hotkey: e.target.value }))
            }
            placeholder="Alt+Space (Option+Space на macOS)"
            className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-zinc-400">Модель LLM</label>
          <input
            type="text"
            value={settings.llm_model}
            onChange={(e) =>
              setSettings((prev) => ({ ...prev, llm_model: e.target.value }))
            }
            className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-zinc-400">
            Модель транскрибации (Whisper)
          </label>
          <input
            type="text"
            value={settings.whisper_model}
            onChange={(e) =>
              setSettings((prev) => ({ ...prev, whisper_model: e.target.value }))
            }
            className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-zinc-400">
            Порог расфокуса (переключений за 15 мин)
          </label>
          <input
            type="number"
            min={5}
            max={200}
            value={settings.switch_threshold}
            onChange={(e) =>
              setSettings((prev) => ({
                ...prev,
                switch_threshold: Number(e.target.value) || 35,
              }))
            }
            className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-zinc-400">
            Непрерывная работа до паузы (мин)
          </label>
          <input
            type="number"
            min={15}
            max={240}
            value={settings.continuous_minutes_threshold}
            onChange={(e) =>
              setSettings((prev) => ({
                ...prev,
                continuous_minutes_threshold: Number(e.target.value) || 90,
              }))
            }
            className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
          />
        </div>
      </div>

      <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-zinc-800 bg-zinc-900/60 px-3.5 py-2.5 text-sm text-zinc-200">
        <input
          type="checkbox"
          checked={settings.autostart}
          onChange={(e) =>
            setSettings((prev) => ({ ...prev, autostart: e.target.checked }))
          }
          className="h-4 w-4 rounded border-zinc-700 accent-emerald-500"
        />
        <span>Запускать Vespera автоматически при входе в систему</span>
      </label>

      {testResult && (
        <div
          className={`rounded-xl border px-3 py-2 text-xs ${
            testResult.ok
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
              : "border-rose-500/40 bg-rose-500/10 text-rose-300"
          }`}
        >
          {testResult.msg}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
          {error}
        </div>
      )}

      <div className="flex items-center justify-end gap-3 pt-2">
        <button
          type="button"
          onClick={handleTestConnection}
          disabled={testing}
          className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:border-zinc-600 hover:bg-zinc-800 disabled:opacity-50"
        >
          {testing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <PlugZap className="h-4 w-4 text-emerald-400" />
          )}
          <span>Проверить API</span>
        </button>

        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400"
        >
          {saved ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
          <span>{saved ? "Сохранено" : "Сохранить настройки"}</span>
        </button>
      </div>
    </form>
  );
}
