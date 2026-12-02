import { useCallback, useEffect, useMemo, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Pencil,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { api } from "../api";
import type { Snapshot } from "../types";

type StatusFilter = "all" | "active" | "restored";

export function SnapshotsTab() {
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editNextStep, setEditNextStep] = useState("");
  const [editTags, setEditTags] = useState("");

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

  const filteredSnapshots = useMemo(() => {
    return snapshots.filter((snap) => {
      if (statusFilter === "active" && snap.is_restored) return false;
      if (statusFilter === "restored" && !snap.is_restored) return false;
      if (activeTag && !snap.ai_tags.includes(activeTag)) return false;
      return true;
    });
  }, [snapshots, statusFilter, activeTag]);

  const formatTime = (unix: number) =>
    new Date(unix * 1000).toLocaleString("ru-RU", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });

  const handleCopyNextStep = async (snap: Snapshot) => {
    const text = `${snap.ai_title}\n→ ${snap.ai_next_step}`;
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopiedId(snap.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const startEdit = (snap: Snapshot) => {
    setEditingId(snap.id);
    setEditTitle(snap.ai_title);
    setEditNextStep(snap.ai_next_step);
    setEditTags(snap.ai_tags.join(", "));
  };

  const saveEdit = async (snap: Snapshot) => {
    const tags = editTags
      .split(",")
      .map((t) => t.trim().replace(/^#/, ""))
      .filter(Boolean);
    await api.updateSnapshot({
      id: snap.id,
      ai_title: editTitle || snap.ai_title,
      ai_next_step: editNextStep || snap.ai_next_step,
      ai_tags: tags,
      windows: snap.windows,
    });
    setEditingId(null);
  };

  const exportMarkdown = () => {
    const lines = [
      "# Vespera — Экспорт срезов контекста",
      "",
      ...filteredSnapshots.map((s) => {
        const dt = formatTime(s.created_at);
        const tags = s.ai_tags.map((t) => `#${t}`).join(" ");
        const wins = s.windows
          .map((w) => `- ${w.app}${w.title ? ` — ${w.title}` : ""}${w.url ? ` (${w.url})` : ""}`)
          .join("\n");
        return `## ${s.ai_title}\n- **Дата:** ${dt}\n- **Следующий шаг:** ${s.ai_next_step}\n- **Статус:** ${s.is_restored ? "Восстановлено" : "Активно"}\n${tags ? `- **Теги:** ${tags}\n` : ""}${s.raw_note ? `- **Заметка:** ${s.raw_note}\n` : ""}${wins ? `\n**Окна:**\n${wins}\n` : ""}\n---`;
      }),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vespera-snapshots-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportJson = () => {
    const payload = JSON.stringify(filteredSnapshots, null, 2);
    const blob = new Blob([payload], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vespera-snapshots-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex items-center justify-between gap-2.5">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск по задачам, шагам, заметкам и тегам..."
            className="w-full rounded-xl border border-zinc-800 bg-zinc-900/70 py-2 pl-9 pr-4 text-sm text-zinc-100 placeholder-zinc-500 focus:border-emerald-500/60 focus:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={exportMarkdown}
          disabled={filteredSnapshots.length === 0}
          title="Экспорт в Markdown"
          className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100 disabled:opacity-40"
        >
          <Download className="h-3.5 w-3.5" />
          <span>MD</span>
        </button>

        <button
          type="button"
          onClick={exportJson}
          disabled={filteredSnapshots.length === 0}
          title="Экспорт в JSON"
          className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100 disabled:opacity-40"
        >
          <Download className="h-3.5 w-3.5" />
          <span>JSON</span>
        </button>

        <button
          type="button"
          onClick={() => api.openHud()}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>Новый срез</span>
        </button>
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900/60 p-0.5 text-xs">
          {(
            [
              { id: "all", label: "Все" },
              { id: "active", label: "Активные" },
              { id: "restored", label: "Восстановленные" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`rounded-md px-2.5 py-1 transition ${
                statusFilter === f.id
                  ? "bg-zinc-800 font-medium text-zinc-100"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {activeTag && (
          <button
            type="button"
            onClick={() => setActiveTag(null)}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-xs text-emerald-300 hover:bg-emerald-500/25"
          >
            <span>#{activeTag}</span>
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto pr-1">
        {loading ? (
          <div className="py-12 text-center text-sm text-zinc-500">
            Загрузка срезов...
          </div>
        ) : filteredSnapshots.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-800 py-16 text-center">
            <Sparkles className="mb-2 h-6 w-6 text-zinc-600" />
            <p className="text-sm font-medium text-zinc-300">
              {snapshots.length === 0
                ? "Срезов контекста пока нет"
                : "Нет срезов по выбранному фильтру"}
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Нажмите глобальный хоткей (Alt+Space) или кнопку «Новый срез»
            </p>
          </div>
        ) : (
          filteredSnapshots.map((snap) => {
            const isEditing = editingId === snap.id;
            return (
              <div
                key={snap.id}
                className="rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-4 transition hover:border-zinc-700"
              >
                {isEditing ? (
                  <div className="space-y-2.5">
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      placeholder="Заголовок задачи"
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm font-semibold text-zinc-100 focus:border-emerald-500/60 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={editNextStep}
                      onChange={(e) => setEditNextStep(e.target.value)}
                      placeholder="Следующий шаг"
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-emerald-300 focus:border-emerald-500/60 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={editTags}
                      onChange={(e) => setEditTags(e.target.value)}
                      placeholder="Теги через запятую (dev, auth)"
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs text-zinc-300 focus:border-emerald-500/60 focus:outline-none"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded-lg border border-zinc-700 px-3 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
                      >
                        Отмена
                      </button>
                      <button
                        type="button"
                        onClick={() => saveEdit(snap)}
                        className="rounded-lg bg-emerald-500 px-3 py-1 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
                      >
                        Сохранить
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2">
                          <h3 className="truncate text-sm font-semibold text-zinc-100">
                            {snap.ai_title}
                          </h3>
                          {snap.is_restored && (
                            <span className="shrink-0 rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] text-zinc-400">
                              Восстановлено
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-emerald-400">
                          <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                          <span>{snap.ai_next_step}</span>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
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
                          onClick={() =>
                            api.toggleSnapshotRestored(snap.id, !snap.is_restored)
                          }
                          title={
                            snap.is_restored
                              ? "Вернуть в активные"
                              : "Отметить восстановленным"
                          }
                          className={`rounded-lg p-1.5 transition hover:bg-zinc-800 ${
                            snap.is_restored
                              ? "text-emerald-400"
                              : "text-zinc-500 hover:text-emerald-300"
                          }`}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyNextStep(snap)}
                          title="Скопировать задачу и шаг"
                          className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-200"
                        >
                          {copiedId === snap.id ? (
                            <Check className="h-4 w-4 text-emerald-400" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(snap)}
                          title="Редактировать карточку"
                          className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-200"
                        >
                          <Pencil className="h-4 w-4" />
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
                            title={w.url || w.title}
                            className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-[11px] text-zinc-400"
                          >
                            <span>{w.app}</span>
                            {w.url && (
                              <ExternalLink className="h-2.5 w-2.5 text-zinc-500" />
                            )}
                          </span>
                        ))}
                        {snap.ai_tags.map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() =>
                              setActiveTag((prev) => (prev === tag ? null : tag))
                            }
                            className={`rounded-md px-2 py-0.5 text-[11px] transition ${
                              activeTag === tag
                                ? "bg-emerald-500/30 text-emerald-200"
                                : "bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20"
                            }`}
                          >
                            #{tag}
                          </button>
                        ))}
                      </div>
                      <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                        <Clock className="h-3 w-3" />
                        {formatTime(snap.created_at)}
                      </span>
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
