import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Eye,
  EyeOff,
  KeyRound,
  PauseCircle,
  PlayCircle,
  Radio,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";

interface TopNavProps {
  rushPauseActive: boolean;
  countdownText: string;
  isSyncError: boolean;
  isBusy: boolean;
  hasApiKey: boolean;
  storedApiKey: string;
  isKeyModalOpen: boolean;
  onOpenKeyModal: () => void;
  onCloseKeyModal: () => void;
  onSaveApiKey: (key: string) => void;
  onToggleRushPause: () => void;
  onResetDemo: () => void;
}

export function TopNav({
  rushPauseActive,
  countdownText,
  isSyncError,
  isBusy,
  hasApiKey,
  storedApiKey,
  isKeyModalOpen,
  onOpenKeyModal,
  onCloseKeyModal,
  onSaveApiKey,
  onToggleRushPause,
  onResetDemo,
}: TopNavProps) {
  const [keyDraft, setKeyDraft] = useState(storedApiKey);
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    if (isKeyModalOpen) {
      setKeyDraft(storedApiKey);
      setShowKey(false);
    }
  }, [isKeyModalOpen, storedApiKey]);

  function handleSaveSubmit(e: React.FormEvent) {
    e.preventDefault();
    onSaveApiKey(keyDraft);
    onCloseKeyModal();
  }

  return (
    <>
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
            {/* Gemini API Key Control */}
            <button
              type="button"
              onClick={onOpenKeyModal}
              className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold shadow-sm transition cursor-pointer ${
                hasApiKey
                  ? "border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                  : "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
              }`}
            >
              <KeyRound className="h-4 w-4 shrink-0" />
              <span>Gemini API Key</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  hasApiKey
                    ? "bg-emerald-600 text-white"
                    : "bg-amber-500 text-white"
                }`}
              >
                {hasApiKey ? "AI Ready" : "Add API Key"}
              </span>
            </button>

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

      {/* Gemini API Key Modal */}
      {isKeyModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={onCloseKeyModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="gemini-key-modal-title"
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <h2
                    id="gemini-key-modal-title"
                    className="text-base font-bold text-slate-900"
                  >
                    Gemini 2.5 Flash API Key
                  </h2>
                  <p className="text-xs text-slate-500">
                    Stored locally in your browser&apos;s localStorage only
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close API key modal"
                onClick={onCloseKeyModal}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSubmit} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="gemini-api-key-input"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Google AI Studio Key
                </label>
                <div className="relative">
                  <input
                    id="gemini-api-key-input"
                    type={showKey ? "text" : "password"}
                    value={keyDraft}
                    onChange={(e) => setKeyDraft(e.target.value)}
                    placeholder="AIza..."
                    autoFocus
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-10 pl-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                  <button
                    type="button"
                    aria-label={showKey ? "Hide API key" : "Show API key"}
                    onClick={() => setShowKey((v) => !v)}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showKey ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                {hasApiKey ? (
                  <button
                    type="button"
                    onClick={() => {
                      onSaveApiKey("");
                      onCloseKeyModal();
                    }}
                    className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-100 cursor-pointer"
                  >
                    Clear Key
                  </button>
                ) : (
                  <span className="text-xs text-slate-500">
                    Free tier works with gemini-2.5-flash
                  </span>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onCloseKeyModal}
                    className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 cursor-pointer"
                  >
                    Save Key
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
