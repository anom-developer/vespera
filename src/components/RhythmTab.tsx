import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  Activity,
  Coffee,
  Eye,
  PauseCircle,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Wind,
} from "lucide-react";
import { api } from "../api";
import type { ActivityLogSummary, FocusStatus, HourlyActivity } from "../types";

interface BreakScenario {
  id: string;
  title: string;
  description: string;
  durationSec: number;
  icon: typeof Eye;
}

const BREAK_SCENARIOS: BreakScenario[] = [
  {
    id: "eyes",
    title: "Отдых для глаз",
    description:
      "Отведите взгляд от экрана вдаль (6+ метров), сделайте 10 мягких морганий и закройте глаза ладонями на 30 секунд.",
    durationSec: 300,
    icon: Eye,
  },
  {
    id: "spine",
    title: "Разминка спины",
    description:
      "Встаньте, потянитесь руками вверх, сведите лопатки на 15 секунд и сделайте плавные наклоны головы.",
    durationSec: 300,
    icon: Wind,
  },
  {
    id: "dump",
    title: "Выгрузка мыслей",
    description:
      "Сделайте 5 глубоких вдохов (4 сек вдох, 6 сек выдох) и выпишите в заметку всё, что отвлекает.",
    durationSec: 300,
    icon: Sparkles,
  },
];

export function RhythmTab() {
  const [focus, setFocus] = useState<FocusStatus>({
    state: "calm",
    switches_last_15m: 0,
    continuous_active_min: 0,
    threshold_switches: 35,
    threshold_minutes: 90,
  });
  const [apps, setApps] = useState<ActivityLogSummary[]>([]);
  const [hourly, setHourly] = useState<HourlyActivity[]>([]);
  const [activeBreak, setActiveBreak] = useState<BreakScenario | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    const fetchAll = () => {
      Promise.all([
        api.getFocusStatus(),
        api.getTodayActivity(),
        api.getTodayHourlyActivity(),
      ])
        .then(([f, a, h]) => {
          setFocus(f);
          setApps(a);
          setHourly(h);
        })
        .catch(() => {});
    };

    fetchAll();
    const poll = setInterval(fetchAll, 30000);
    const unlisten = listen<FocusStatus>("focus-status-changed", (e) => {
      setFocus(e.payload);
    });
    return () => {
      clearInterval(poll);
      unlisten.then((fn) => fn());
    };
  }, []);

  useEffect(() => {
    if (!activeBreak) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setActiveBreak(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [activeBreak]);

  const startBreak = (scenario: BreakScenario) => {
    setActiveBreak(scenario);
    setSecondsLeft(scenario.durationSec);
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const maxHourly = Math.max(1, ...hourly.map((h) => h.total_duration_sec));
  const isUnfocused = focus.state === "unfocused";
  const isPaused = focus.state === "paused" || focus.is_paused;

  return (
    <div className="flex h-full flex-col gap-5 overflow-y-auto pr-1">
      {/* Focus Status Banner */}
      <div
        className={`flex items-center justify-between gap-3 rounded-2xl border p-4 ${
          isPaused
            ? "border-sky-500/40 bg-sky-500/10"
            : isUnfocused
            ? "border-amber-500/40 bg-amber-500/10"
            : "border-emerald-500/30 bg-emerald-500/10"
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`h-3 w-3 rounded-full ${
              isPaused
                ? "bg-sky-400"
                : isUnfocused
                ? "bg-amber-400 animate-pulse"
                : "bg-emerald-400"
            }`}
          />
          <div>
            <div className="text-sm font-semibold text-zinc-100">
              {isPaused
                ? "Focus Shield — уведомления на паузе"
                : isUnfocused
                ? "Зафиксирован расфокус"
                : "Нормальный ритм работы"}
            </div>
            <div className="text-xs text-zinc-400">
              Переключений за 15 мин: <strong>{focus.switches_last_15m}</strong> /{" "}
              {focus.threshold_switches} · Непрерывно:{" "}
              <strong>{focus.continuous_active_min} мин</strong> /{" "}
              {focus.threshold_minutes} мин
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => api.setFocusPause(isPaused ? 0 : 30)}
            title={isPaused ? "Возобновить уведомления" : "Пауза уведомлений на 30 минут"}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700/80 bg-zinc-900/80 px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-600 hover:bg-zinc-800"
          >
            <PauseCircle className="h-3.5 w-3.5 text-sky-400" />
            <span>{isPaused ? "Возобновить" : "Пауза 30м"}</span>
          </button>
          <button
            type="button"
            onClick={() => api.resetFocusSession()}
            title="Сбросить таймер непрерывной работы после отдыха"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700/80 bg-zinc-900/80 px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-emerald-500/50 hover:text-emerald-300"
          >
            <RefreshCw className="h-3.5 w-3.5 text-emerald-400" />
            <span>Я отдохнул</span>
          </button>
          <Activity
            className={`ml-1 h-5 w-5 ${
              isPaused
                ? "text-sky-400"
                : isUnfocused
                ? "text-amber-400"
                : "text-emerald-400"
            }`}
          />
        </div>
      </div>

      {/* Micro-break scenarios */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
            <Coffee className="h-3.5 w-3.5" />
            <span>Микро-отдых (5 минут)</span>
          </h3>
          {activeBreak && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
              <span>{activeBreak.title}:</span>
              <span className="font-mono text-sm">{formatTimer(secondsLeft)}</span>
              <button
                type="button"
                onClick={() => {
                  setActiveBreak(null);
                  setSecondsLeft(0);
                }}
                className="ml-1 text-zinc-400 hover:text-zinc-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 gap-3">
          {BREAK_SCENARIOS.map((sc) => {
            const Icon = sc.icon;
            const isRunning = activeBreak?.id === sc.id;
            return (
              <div
                key={sc.id}
                className={`flex flex-col justify-between rounded-2xl border p-3.5 transition ${
                  isRunning
                    ? "border-emerald-500/60 bg-emerald-500/10"
                    : "border-zinc-800 bg-zinc-900/60 hover:border-zinc-700"
                }`}
              >
                <div>
                  <div className="mb-2 flex items-center gap-2 text-sm font-medium text-zinc-100">
                    <Icon className="h-4 w-4 text-emerald-400" />
                    <span>{sc.title}</span>
                  </div>
                  <p className="text-xs leading-relaxed text-zinc-400">
                    {sc.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => startBreak(sc)}
                  className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 py-1.5 text-xs font-medium text-zinc-200 hover:border-emerald-500/50 hover:text-emerald-300"
                >
                  <Play className="h-3 w-3" />
                  <span>{isRunning ? "Перезапустить" : "Запустить 5:00"}</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Hourly Activity & App Breakdown */}
      <div className="grid grid-cols-2 gap-4">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
          <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Активность по часам сегодня
          </h4>
          {hourly.length === 0 ? (
            <p className="py-8 text-center text-xs text-zinc-500">
              Данные появятся через несколько минут работы
            </p>
          ) : (
            <div className="flex h-28 items-end gap-1.5">
              {hourly.map((h) => {
                const pct = Math.max(8, Math.round((h.total_duration_sec / maxHourly) * 100));
                return (
                  <div key={h.hour} className="flex flex-1 flex-col items-center gap-1">
                    <div
                      style={{ height: `${pct}%` }}
                      title={`${h.hour}:00 — ${Math.round(h.total_duration_sec / 60)} мин`}
                      className="w-full rounded-t-md bg-emerald-500/70 transition-all hover:bg-emerald-400"
                    />
                    <span className="text-[10px] text-zinc-500">{h.hour}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
          <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Приложения сегодня (без заголовков)
          </h4>
          {apps.length === 0 ? (
            <p className="py-8 text-center text-xs text-zinc-500">
              Лог приложений пока пуст
            </p>
          ) : (
            <div className="space-y-2">
              {apps.slice(0, 5).map((a) => (
                <div key={a.app_name} className="flex items-center justify-between text-xs">
                  <span className="truncate text-zinc-200">{a.app_name}</span>
                  <span className="font-mono text-zinc-400">
                    {Math.max(1, Math.round(a.total_duration_sec / 60))} мин
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
