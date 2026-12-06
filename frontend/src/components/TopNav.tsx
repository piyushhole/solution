import { Radio, RotateCcw, Sparkles } from "lucide-react";

interface TopNavProps {
  isSyncError: boolean;
  isBusy: boolean;
  aiReady: boolean;
  onResetDemo: () => void;
}

export function TopNav({
  isSyncError,
  isBusy,
  aiReady,
  onResetDemo,
}: TopNavProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
            <Radio className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-lg font-extrabold tracking-tight text-slate-900">
                ENQORA
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  isSyncError
                    ? "bg-amber-100 text-amber-800"
                    : "bg-emerald-100 text-emerald-800"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    isSyncError ? "bg-amber-500" : "bg-emerald-500 animate-pulse"
                  }`}
                />
                {isSyncError ? "Reconnecting to OkGhumo…" : "Synced with OkGhumo"}
              </span>
            </div>
            <p className="hidden text-xs text-slate-500 sm:block">
              ENQORA — AI Adventure Booking Concierge
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold shadow-xs ${
              aiReady
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-slate-200 bg-slate-100 text-slate-600"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span>{aiReady ? "AI Ready" : "AI Offline"}</span>
          </span>

          <button
            type="button"
            disabled={isBusy}
            onClick={onResetDemo}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-500 shadow-xs transition hover:bg-slate-100 hover:text-slate-700 cursor-pointer disabled:opacity-60"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Demo</span>
          </button>
        </div>
      </div>
    </header>
  );
}
