import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { CheckCircle2 } from "lucide-react";

interface ToastPayload {
  title: string;
  next_step: string;
}

export function ToastWindow() {
  const [payload, setPayload] = useState<ToastPayload>({
    title: "Контекст восстановлен",
    next_step: "",
  });

  useEffect(() => {
    const unlisten = listen<ToastPayload>("show-toast", (event) => {
      setPayload(event.payload);
    });
    return () => {
      unlisten.then((fn) => fn());
    };
  }, []);

  return (
    <div className="flex h-full w-full items-center justify-center p-2">
      <div className="flex w-full items-center gap-3 rounded-xl border border-emerald-500/40 bg-zinc-950/95 px-4 py-3 shadow-2xl backdrop-blur-xl">
        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold text-emerald-400">
            Контекст восстановлен
          </div>
          <div className="truncate text-sm text-zinc-100">
            Следующий шаг: {payload.next_step || payload.title}
          </div>
        </div>
      </div>
    </div>
  );
}
