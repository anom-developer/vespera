import { useCallback, useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  ArrowRight,
  Clock,
  ExternalLink,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { api } from "../api";
import type { Snapshot } from "../types";

export function SnapshotsTab() {
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);

  const loadSnapshots = useCallback(async (searchQuery: string) => {
    setLoading(true);
    try {
      const data = await api.listSnapshots(searchQuery);
      setSnapshots(data);
    } catch {
      setSnapshots([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSnapshots(query);
  }, [query, loadSnapshots]);

  useEffect(() => {
    const unlisten = listen("snapshots-updated", () => {
      loadSnapshots(query);
    });
    return () => {
      unlisten.then((fn) => fn());
    };
  }, [query, loadSnapshots]);

  const formatTime = (unix: number) =>
    new Date(unix * 1000).toLocaleString("ru-RU", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });

  return (
    <div className="flex h-full flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск по задачам, шагам и тегам..."
            className="w-full rounded-xl border border-zinc-800 bg-zinc-900/70 py-2 pl-9 pr-4 text-sm text-zinc-100 placeholder-zinc-500 focus:border-emerald-500/60 focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => api.openHud()}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>Новый срез</span>
        </button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto pr-1">
        {loading ? (
          <div className="py-12 text-center text-sm text-zinc-500">
            Загрузка срезов...
          </div>
        ) : snapshots.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-800 py-16 text-center">
            <Sparkles className="mb-2 h-6 w-6 text-zinc-600" />
            <p className="text-sm font-medium text-zinc-300">
              Срезов контекста пока нет
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Нажмите глобальный хоткей (Alt+Space) или кнопку «Новый срез»
            </p>
          </div>
        ) : (
          snapshots.map((snap) => (
            <div
              key={snap.id}
              className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-4 transition hover:border-zinc-700"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-zinc-100">
                      {snap.ai_title}
                    </h3>
                    {snap.is_restored && (
                      <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] text-zinc-400">
                        Восстановлено
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-emerald-400">
                    <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                    <span>{snap.ai_next_step}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => api.restoreSnapshot(snap.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-emerald-500/60 hover:bg-emerald-500/15 hover:text-emerald-300"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Восстановить</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => api.deleteSnapshot(snap.id)}
                    title="Удалить срез"
                    className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-800 hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {snap.raw_note && (
                <p className="mt-2.5 rounded-lg bg-zinc-950/60 px-3 py-2 text-xs text-zinc-400">
                  {snap.raw_note}
                </p>
              )}

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {snap.windows.map((w, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-[11px] text-zinc-400"
                    >
                      <span>{w.app}</span>
                      {w.url && <ExternalLink className="h-2.5 w-2.5 text-zinc-500" />}
                    </span>
                  ))}
                  {snap.ai_tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-md bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-400"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                  <Clock className="h-3 w-3" />
                  {formatTime(snap.created_at)}
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
