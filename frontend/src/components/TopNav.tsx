import {
  AlertTriangle,
  PauseCircle,
  PlayCircle,
  Radio,
  RotateCcw,
  Sparkles,
} from "lucide-react";

interface TopNavProps {
  rushPauseActive: boolean;
  countdownText: string;
  isSyncError: boolean;
  isBusy: boolean;
  aiReady: boolean;
  onToggleRushPause: () => void;
  onResetDemo: () => void;
}

export function TopNav({
  rushPauseActive,
  countdownText,
  isSyncError,
  isBusy,
  aiReady,
  onToggleRushPause,
  onResetDemo,
}: TopNavProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2.5">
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
                Walkie-Talkie + Live Counter for Rishikesh Adventure Camps
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Server AI Status Pill (Zero user key prompt) */}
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
            onClick={onToggleRushPause}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold shadow-sm transition cursor-pointer disabled:opacity-60 ${
              rushPauseActive
                ? "bg-gradient-to-r from-orange-600 to-red-600 text-white hover:from-orange-700 hover:to-red-700"
                : "border border-orange-300 bg-orange-50 text-orange-800 hover:bg-orange-100"
            }`}
          >
            {rushPauseActive ? (
              <>
                <PlayCircle className="h-4 w-4" />
                <span>Resume Bookings</span>
                <span className="rounded-md bg-black/20 px-1.5 py-0.5 font-mono text-xs tabular-nums">
                  {countdownText}
                </span>
              </>
            ) : (
              <>
                <PauseCircle className="h-4 w-4" />
                <span>Rush Pause (30m)</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={onResetDemo}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-100 cursor-pointer disabled:opacity-60"
          >
            <RotateCcw className="h-4 w-4 text-slate-500" />
            <span>Reset Demo</span>
          </button>
        </div>
      </div>

      {rushPauseActive && (
        <div
          role="status"
          className="border-t border-red-200 bg-gradient-to-r from-orange-500 to-red-600 px-4 py-2 text-white"
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 text-sm font-medium">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Rush Pause Active — Auto-bookings paused</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="rounded-md bg-white/20 px-2 py-0.5 font-mono text-xs font-bold tabular-nums">
                Expires in {countdownText}
              </span>
              <button
                type="button"
                disabled={isBusy}
                onClick={onToggleRushPause}
                className="rounded-md bg-white px-2.5 py-0.5 text-xs font-bold text-red-700 transition hover:bg-red-50 cursor-pointer"
              >
                Cancel Early
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
