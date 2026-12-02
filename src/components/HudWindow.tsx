import { useCallback, useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  CornerDownLeft,
  Link2,
  Mic,
  Plus,
  RotateCcw,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { api } from "../api";
import type { Snapshot, WindowContext } from "../types";

export function HudWindow() {
  const [note, setNote] = useState("");
  const [windows, setWindows] = useState<WindowContext[]>([]);
  const [latestUnrestored, setLatestUnrestored] = useState<Snapshot | null>(null);
  const [recording, setRecording] = useState(false);
  const [audioBase64, setAudioBase64] = useState<string | null>(null);
  const [audioMime, setAudioMime] = useState<string | null>(null);
  const [waveBars, setWaveBars] = useState<number[]>(Array(16).fill(12));
  const [saving, setSaving] = useState(false);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [customUrl, setCustomUrl] = useState("");

  const inputRef = useRef<HTMLTextAreaElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const animFrameRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const pressStartRef = useRef<number>(0);
  const startedOnPressRef = useRef<boolean>(false);
  const stopResolveRef = useRef<
    ((val: { base64: string | null; mime: string | null }) => void) | null
  >(null);

  const refreshContext = useCallback(async () => {
    try {
      const [wins, latest] = await Promise.all([
        api.getRecentWindows(),
        api.getLatestUnrestored(),
      ]);
      setWindows(wins);
      setLatestUnrestored(latest);
    } catch {
      // Ignore outside Tauri runtime
    }
  }, []);

  const stopRecording = useCallback((): Promise<{
    base64: string | null;
    mime: string | null;
  }> => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setRecording(false);
    setWaveBars(Array(16).fill(12));

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      return new Promise((resolve) => {
        stopResolveRef.current = resolve;
        mediaRecorderRef.current?.stop();
      });
    }
    return Promise.resolve({ base64: null, mime: null });
  }, []);

  const startRecording = async () => {
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "audio/mp4";
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];

      const audioCtx = new AudioContext();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      audioCtxRef.current = audioCtx;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const updateWave = () => {
        analyser.getByteFrequencyData(dataArray);
        const bars = Array.from({ length: 16 }, (_, i) => {
          const val = dataArray[i % dataArray.length] ?? 0;
          return Math.max(12, Math.min(100, Math.round((val / 255) * 100)));
        });
        setWaveBars(bars);
        animFrameRef.current = requestAnimationFrame(updateWave);
      };
      updateWave();

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      const activeStream = stream;
      recorder.onstop = async () => {
        activeStream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const reader = new FileReader();
        reader.onloadend = () => {
          const result = typeof reader.result === "string" ? reader.result : "";
          const base64 = result.split(",")[1] ?? null;
          setAudioBase64(base64);
          setAudioMime(mimeType);
          if (stopResolveRef.current) {
            stopResolveRef.current({ base64, mime: mimeType });
            stopResolveRef.current = null;
          }
        };
        reader.onerror = () => {
          if (stopResolveRef.current) {
            stopResolveRef.current({ base64: null, mime: null });
            stopResolveRef.current = null;
          }
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      setRecording(false);
    }
  };

  const handleSave = useCallback(async () => {
    if (saving) return;
    if (!note.trim() && !recording && !audioBase64 && windows.length === 0) {
      await api.hideHud();
      return;
    }
    setSaving(true);
    try {
      let finalBase64 = audioBase64;
      let finalMime = audioMime;
      if (recording) {
        const res = await stopRecording();
        finalBase64 = res.base64;
        finalMime = res.mime;
      }
      await api.saveSnapshot({
        raw_note: note,
        audio_base64: finalBase64,
        audio_mime: finalMime,
        windows,
      });
      setNote("");
      setAudioBase64(null);
      setAudioMime(null);
    } finally {
      setSaving(false);
    }
  }, [saving, note, recording, audioBase64, audioMime, windows, stopRecording]);

  useEffect(() => {
    refreshContext();
    inputRef.current?.focus();

    const unlistenOpened = listen("hud-opened", () => {
      stopRecording();
      setNote("");
      setAudioBase64(null);
      setAudioMime(null);
      setSaving(false);
      refreshContext();
      setTimeout(() => inputRef.current?.focus(), 30);
    });

    const unlistenUpdated = listen("snapshots-updated", () => {
      refreshContext();
    });

    return () => {
      unlistenOpened.then((fn) => fn());
      unlistenUpdated.then((fn) => fn());
    };
  }, [refreshContext, stopRecording]);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        stopRecording();
        api.hideHud();
      }
    };
    window.addEventListener("keydown", onGlobalKey);
    return () => window.removeEventListener("keydown", onGlobalKey);
  }, [stopRecording]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSave();
    }
  };

  const removeWindow = (idx: number) => {
    setWindows((prev) => prev.filter((_, i) => i !== idx));
  };

  const addCustomUrl = () => {
    const trimmed = customUrl.trim();
    if (!trimmed) return;
    const normalized =
      trimmed.startsWith("http://") || trimmed.startsWith("https://")
        ? trimmed
        : `https://${trimmed}`;
    let host = normalized;
    try {
      host = new URL(normalized).hostname.replace(/^www\./, "");
    } catch {
      // keep raw
    }
    setWindows((prev) => [
      ...prev,
      { app: "Link", title: host, url: normalized, process_path: null },
    ]);
    setCustomUrl("");
    setShowUrlInput(false);
  };

  return (
    <div className="h-full w-full p-2">
      <div className="flex h-full w-full flex-col justify-between rounded-2xl border border-zinc-800/90 bg-zinc-950/95 p-4 shadow-2xl backdrop-blur-xl">
        {/* Header & Input */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <div className="flex items-center gap-1.5 font-medium text-zinc-300">
              <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
              <span>Vespera — Срез контекста</span>
            </div>
            <button
              onClick={() => {
                stopRecording();
                api.hideHud();
              }}
              className="rounded-md px-1.5 py-0.5 text-[11px] text-zinc-500 hover:bg-zinc-800 hover:text-zinc-300"
            >
              ESC
            </button>
          </div>

          <div className="relative flex items-start gap-2 rounded-xl border border-zinc-800 bg-zinc-900/70 p-3 focus-within:border-emerald-500/60">
            <textarea
              ref={inputRef}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={2}
              placeholder="На чём остановился? Что сделать следующим шагом..."
              className="w-full resize-none bg-transparent text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none"
            />
            <button
              type="button"
              onPointerDown={() => {
                pressStartRef.current = Date.now();
                if (!recording) {
                  startedOnPressRef.current = true;
                  startRecording();
                } else {
                  startedOnPressRef.current = false;
                }
              }}
              onPointerUp={() => {
                const heldMs = Date.now() - pressStartRef.current;
                if (startedOnPressRef.current && heldMs > 350) {
                  startedOnPressRef.current = false;
                  stopRecording();
                }
              }}
              onClick={() => {
                if (startedOnPressRef.current) {
                  startedOnPressRef.current = false;
                  return;
                }
                if (recording) {
                  stopRecording();
                }
              }}
              title={
                recording
                  ? "Нажмите или отпустите для остановки записи"
                  : "Голосовая заметка (клик или удержание Push-to-Talk)"
              }
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition ${
                recording
                  ? "border-rose-500/60 bg-rose-500/20 text-rose-400 animate-pulse"
                  : audioBase64
                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-400"
                  : "border-zinc-700/80 bg-zinc-800/80 text-zinc-300 hover:bg-zinc-700"
              }`}
            >
              {recording ? (
                <Square className="h-4 w-4 fill-current" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </button>
          </div>

          {/* Live Audio Waveform */}
          {(recording || audioBase64) && (
            <div className="flex items-center justify-between rounded-lg bg-zinc-900/80 px-3 py-1.5">
              <div className="flex h-5 items-center gap-1">
                {waveBars.map((h, i) => (
                  <span
                    key={i}
                    style={{ height: `${recording ? h : 28}%` }}
                    className={`w-1 rounded-full transition-all duration-75 ${
                      recording ? "bg-rose-400" : "bg-emerald-400"
                    }`}
                  />
                ))}
              </div>
              <span className="text-[11px] text-zinc-400">
                {recording
                  ? "Идёт запись голоса..."
                  : "Аудио готово к транскрибации"}
              </span>
            </div>
          )}
        </div>

        {/* Auto-captured context chips */}
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {windows.length === 0 ? (
              <span className="text-xs text-zinc-500">
                Активные окна появятся здесь автоматически
              </span>
            ) : (
              windows.map((w, idx) => (
                <span
                  key={`${w.app}-${idx}`}
                  className="inline-flex max-w-[220px] items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-300"
                >
                  <span className="truncate">
                    <strong className="font-medium text-zinc-100">{w.app}</strong>
                    {w.title ? ` — ${w.title}` : ""}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeWindow(idx)}
                    className="text-zinc-500 hover:text-zinc-200"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))
            )}
            {showUrlInput ? (
              <div className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/50 bg-zinc-900 px-2 py-0.5">
                <Link2 className="h-3 w-3 text-emerald-400" />
                <input
                  type="text"
                  value={customUrl}
                  onChange={(e) => setCustomUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addCustomUrl();
                    } else if (e.key === "Escape") {
                      e.stopPropagation();
                      setShowUrlInput(false);
                    }
                  }}
                  placeholder="https://..."
                  autoFocus
                  className="w-36 bg-transparent text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addCustomUrl}
                  className="text-emerald-400 hover:text-emerald-300"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowUrlInput(true)}
                title="Прикрепить URL вручную"
                className="inline-flex items-center gap-1 rounded-lg border border-dashed border-zinc-700 px-2 py-1 text-[11px] text-zinc-400 transition hover:border-emerald-500/50 hover:text-emerald-300"
              >
                <Plus className="h-3 w-3" />
                <span>URL</span>
              </button>
            )}
          </div>

          {/* Footer: Latest unrestored + Save button */}
          <div className="flex items-center justify-between gap-2 border-t border-zinc-800/80 pt-2.5">
            {latestUnrestored ? (
              <button
                type="button"
                onClick={() => api.restoreSnapshot(latestUnrestored.id)}
                className="flex max-w-[330px] items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900/90 px-2.5 py-1.5 text-left text-xs text-zinc-300 transition hover:border-amber-500/50 hover:text-zinc-100"
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span className="truncate">
                  Восстановить: <strong>{latestUnrestored.ai_title}</strong>
                </span>
              </button>
            ) : (
              <span className="text-[11px] text-zinc-500">
                Сохранение и AI-компиляция в фоне
              </span>
            )}

            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              <span>Сохранить срез</span>
              <CornerDownLeft className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
