import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, X } from "lucide-react";
import {
  API_BASE,
  ApiError,
  createBooking,
  createEscalation,
  fetchState,
  resetDemo,
  resolveEscalation,
  toggleRushPause,
  updateBatch,
} from "./api";
import { ChannelsPanel } from "./components/ChannelsPanel";
import { OkGhumoDashboard } from "./components/OkGhumoDashboard";
import { TopNav } from "./components/TopNav";
import {
  analyzeWithGemini,
  getStoredGeminiKey,
  setStoredGeminiKey,
} from "./gemini";
import type {
  Batch,
  CallTranscriptEntry,
  ChannelSource,
  ChatMessage,
  EnqoraState,
  ToastNotice,
} from "./types";

function nowLabel(): string {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function getInitialMessages(): ChatMessage[] {
  return [
    {
      id: "welcome-1",
      sender: "system",
      text: "ENQORA Walkie-Talkie ready. Tap the mic or type a booking/safety query — Gemini 2.5 Flash will check live OkGhumo seats automatically.",
      timestamp: nowLabel(),
      variant: "default",
    },
  ];
}

function formatCountdown(rushPauseUntil: string | null, nowMs: number): string {
  if (!rushPauseUntil) return "00:00";
  const diffMs = Math.max(0, new Date(rushPauseUntil).getTime() - nowMs);
  const totalSeconds = Math.ceil(diffMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function App() {
  const [state, setState] = useState<EnqoraState | null>(null);
  const [isSyncError, setIsSyncError] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [messages, setMessages] = useState<ChatMessage[]>(getInitialMessages);
  const [transcript, setTranscript] = useState<CallTranscriptEntry[]>([]);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const [geminiKey, setGeminiKey] = useState<string>(() => getStoredGeminiKey());
  const [isKeyModalOpen, setIsKeyModalOpen] = useState(false);

  const pushToast = useCallback((type: ToastNotice["type"], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  const appendMessage = useCallback(
    (
      sender: ChatMessage["sender"],
      text: string,
      variant: ChatMessage["variant"] = "default"
    ) => {
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sender,
          text,
          timestamp: nowLabel(),
          variant,
        },
      ]);
    },
    []
  );

  const appendTranscript = useCallback(
    (
      speaker: CallTranscriptEntry["speaker"],
      text: string,
      variant: CallTranscriptEntry["variant"] = "default"
    ) => {
      setTranscript((prev) => [
        ...prev,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          speaker,
          text,
          timestamp: nowLabel(),
          variant,
        },
      ]);
    },
    []
  );

  const loadState = useCallback(async (): Promise<EnqoraState | null> => {
    try {
      const next = await fetchState();
      setState(next);
      setIsSyncError(false);
      return next;
    } catch {
      setIsSyncError(true);
      return null;
    }
  }, []);

  useEffect(() => {
    void loadState();
    const pollId = window.setInterval(() => {
      void loadState();
    }, 3000);
    return () => window.clearInterval(pollId);
  }, [loadState]);

  const rushPauseActive = Boolean(
    state?.rush_pause_active &&
      state?.rush_pause_until &&
      new Date(state.rush_pause_until).getTime() > nowMs
  );

  useEffect(() => {
    if (!state?.rush_pause_until) return;
    setNowMs(Date.now());
    const tickId = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (
        state.rush_pause_until &&
        new Date(state.rush_pause_until).getTime() <= current
      ) {
        void loadState();
      }
    }, 1000);
    return () => window.clearInterval(tickId);
  }, [state?.rush_pause_until, loadState]);

  const handleApiError = useCallback(
    (err: unknown, alsoLogChat = false): string => {
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Something went wrong.";
      pushToast("error", message);
      if (alsoLogChat) {
        appendMessage("system", `Blocked: ${message}`, "error");
      }
      return message;
    },
    [appendMessage, pushToast]
  );

  function handleSaveApiKey(nextKey: string) {
    const trimmed = nextKey.trim();
    setStoredGeminiKey(trimmed);
    setGeminiKey(trimmed);
    pushToast(
      trimmed ? "success" : "info",
      trimmed ? "Gemini API Key saved locally." : "Gemini API Key cleared."
    );
  }

  async function handleToggleRushPause() {
    setIsBusy(true);
    try {
      const nextMinutes = rushPauseActive ? 0 : 30;
      const result = await toggleRushPause(nextMinutes);
      await loadState();
      pushToast(
        "info",
        result.rush_pause_active
          ? "Rush Pause activated for 30 minutes. Auto-bookings paused."
          : "Rush Pause cancelled. Auto-bookings resumed."
      );
    } catch (err) {
      handleApiError(err);
    } finally {
      setIsBusy(false);
    }
  }

  async function handleResetDemo() {
    setIsBusy(true);
    try {
      const fresh = await resetDemo();
      setState({
        batches: fresh.batches,
        bookings: fresh.bookings,
        escalations: fresh.escalations,
        rush_pause_until: fresh.rush_pause_until,
        rush_pause_active: fresh.rush_pause_active,
      });
      setMessages(getInitialMessages());
      setTranscript([]);
      setIsSyncError(false);
      pushToast("success", "Demo reset to initial OkGhumo inventory.");
    } catch (err) {
      handleApiError(err);
    } finally {
      setIsBusy(false);
    }
  }

  async function handleProcessMessage(
    userText: string,
    source: ChannelSource
  ): Promise<{ reply: string; variant: "default" | "success" | "alert" | "error" }> {
    const logIncoming = () => {
      if (source === "WhatsApp Voice") {
        appendMessage("staff", userText);
      } else {
        appendTranscript("caller", userText);
      }
    };

    const logReply = (
      replyText: string,
      variant: "default" | "success" | "alert" | "error"
    ) => {
      if (source === "WhatsApp Voice") {
        appendMessage("system", replyText, variant);
      } else {
        appendTranscript("ai", replyText, variant);
      }
    };

    logIncoming();

    const activeKey = geminiKey.trim();
    if (!activeKey) {
      const msg = "Please add your Gemini API Key in the top bar first.";
      pushToast("error", msg);
      logReply(msg, "error");
      setIsKeyModalOpen(true);
      return { reply: msg, variant: "error" };
    }

    setIsBusy(true);
    try {
      const latestState = (await loadState()) ?? state;
      if (!latestState) {
        throw new Error("Backend state is unavailable.");
      }

      const decision = await analyzeWithGemini({
        apiKey: activeKey,
        userText,
        source,
        liveState: latestState,
      });

      if (decision.intent === "booking") {
        const bookingInput = decision.booking || {};
        const batchId = bookingInput.batch_id || "";
        const customerName =
          bookingInput.customer_name && bookingInput.customer_name.trim()
            ? bookingInput.customer_name.trim()
            : "Walk-in Guest";
        const people =
          typeof bookingInput.people === "number" &&
          Number.isInteger(bookingInput.people) &&
          bookingInput.people > 0
            ? bookingInput.people
            : 1;
        const paymentStatus =
          bookingInput.payment_status && bookingInput.payment_status.trim()
            ? bookingInput.payment_status.trim()
            : "Pay at Counter";

        try {
          await createBooking({
            customer_name: customerName,
            batch_id: batchId,
            people,
            payment_status: paymentStatus,
            source,
          });
          await loadState();
          logReply(decision.reply, "success");
          pushToast("success", `Booking confirmed for ${customerName}.`);
          return { reply: decision.reply, variant: "success" };
        } catch (err) {
          const backendErr =
            err instanceof ApiError
              ? err.message
              : err instanceof Error
                ? err.message
                : "Booking rejected by OkGhumo guardrails.";
          pushToast("error", backendErr);
          logReply(backendErr, "error");
          return { reply: backendErr, variant: "error" };
        }
      }

      if (decision.intent === "escalation") {
        const escInput = decision.escalation || {};
        const customerName =
          escInput.customer_name && escInput.customer_name.trim()
            ? escInput.customer_name.trim()
            : "Walk-in Guest";
        const reason =
          escInput.reason && escInput.reason.trim()
            ? escInput.reason.trim()
            : "Safety / Medical Review";

        await createEscalation({
          customer_name: customerName,
          message: userText,
          reason,
          source,
        });
        await loadState();
        logReply(decision.reply, "alert");
        pushToast("info", `Red Safety Alert raised for ${customerName}.`);
        return { reply: decision.reply, variant: "alert" };
      }

      // intent === "inquiry"
      logReply(decision.reply, "default");
      return { reply: decision.reply, variant: "default" };
    } catch (err) {
      const errMsg = handleApiError(err, false);
      logReply(errMsg, "error");
      return { reply: errMsg, variant: "error" };
    } finally {
      setIsBusy(false);
    }
  }

  async function handleTestWalkInBooking() {
    appendMessage(
      "staff",
      "Walk-in: Rahul, 2 seats for 02:00 PM River Rafting (Cash Paid)."
    );
    setIsBusy(true);
    try {
      const result = await createBooking({
        customer_name: "Rahul",
        batch_id: "batch_2",
        people: 2,
        payment_status: "Cash Paid",
        source: "WhatsApp Voice",
      });
      await loadState();
      appendMessage(
        "system",
        `Booked! ${result.booking.customer_name} (${result.booking.people} seats) confirmed in ${result.batch.activity} at ${result.batch.slot_time}. Seats: ${result.batch.booked_seats}/${result.batch.max_capacity}.`,
        "success"
      );
      pushToast("success", "Walk-in booking logged to OkGhumo.");
    } catch (err) {
      handleApiError(err, true);
    } finally {
      setIsBusy(false);
    }
  }

  async function handleTestSafetyAlert() {
    appendMessage(
      "staff",
      'Priya asks: "Can my 65yo dad with a heart condition do rafting?"'
    );
    setIsBusy(true);
    try {
      const escalation = await createEscalation({
        customer_name: "Priya",
        message: "Can my 65yo dad with a heart condition do rafting?",
        reason: "Medical / Safety Eligibility",
        source: "WhatsApp Voice",
      });
      await loadState();
      appendMessage(
        "system",
        `Red Safety Alert raised for ${escalation.customer_name} (${escalation.reason}). Owner review required.`,
        "alert"
      );
      pushToast("info", "Safety escalation sent to owner dashboard.");
    } catch (err) {
      handleApiError(err, true);
    } finally {
      setIsBusy(false);
    }
  }

  async function handleAdjustCapacity(batch: Batch, delta: number) {
    setIsBusy(true);
    try {
      await updateBatch(batch.id, { max_capacity: batch.max_capacity + delta });
      await loadState();
      pushToast(
        "success",
        `Updated ${batch.activity} (${batch.slot_time}) capacity to ${batch.max_capacity + delta}.`
      );
    } catch (err) {
      handleApiError(err);
    } finally {
      setIsBusy(false);
    }
  }

  async function handleToggleBatchStatus(batch: Batch) {
    const nextStatus = batch.status === "CLOSED" ? "OPEN" : "CLOSED";
    setIsBusy(true);
    try {
      await updateBatch(batch.id, { status: nextStatus });
      await loadState();
      pushToast(
        "success",
        `${batch.activity} (${batch.slot_time}) marked ${nextStatus}.`
      );
    } catch (err) {
      handleApiError(err);
    } finally {
      setIsBusy(false);
    }
  }

  async function handleResolveEscalation(id: string) {
    setIsBusy(true);
    try {
      await resolveEscalation(id);
      await loadState();
      pushToast("success", "Safety escalation marked resolved.");
    } catch (err) {
      handleApiError(err);
    } finally {
      setIsBusy(false);
    }
  }

  const countdownText = formatCountdown(state?.rush_pause_until ?? null, nowMs);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <TopNav
        rushPauseActive={rushPauseActive}
        countdownText={countdownText}
        isSyncError={isSyncError}
        isBusy={isBusy}
        hasApiKey={Boolean(geminiKey.trim())}
        storedApiKey={geminiKey}
        isKeyModalOpen={isKeyModalOpen}
        onOpenKeyModal={() => setIsKeyModalOpen(true)}
        onCloseKeyModal={() => setIsKeyModalOpen(false)}
        onSaveApiKey={handleSaveApiKey}
        onToggleRushPause={handleToggleRushPause}
        onResetDemo={handleResetDemo}
      />

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div className="fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              role={toast.type === "error" ? "alert" : "status"}
              className={`flex items-start justify-between gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg ${
                toast.type === "error"
                  ? "border-red-300 bg-red-50 text-red-900"
                  : toast.type === "success"
                    ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                    : "border-orange-300 bg-orange-50 text-orange-900"
              }`}
            >
              <div className="flex items-start gap-2">
                {toast.type === "error" ? (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                ) : (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                )}
                <span>{toast.message}</span>
              </div>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() =>
                  setToasts((prev) => prev.filter((item) => item.id !== toast.id))
                }
                className="rounded p-0.5 text-slate-500 hover:bg-black/5 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
        {!state ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
            {isSyncError ? (
              <div className="space-y-2">
                <p className="text-base font-bold text-red-700">
                  Cannot connect to OkGhumo backend at{" "}
                  {API_BASE || "current server origin"}
                </p>
                <p className="text-sm text-slate-600">
                  Start the backend with{" "}
                  <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">
                    cd backend && PORT=5001 npm start
                  </code>
                  . Retrying automatically…
                </p>
              </div>
            ) : (
              <p className="text-sm font-semibold text-slate-500">
                Loading live OkGhumo inventory…
              </p>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
            {/* Left Panel: 40% (2/5) */}
            <div className="lg:col-span-2">
              <ChannelsPanel
                messages={messages}
                transcript={transcript}
                isActionLoading={isBusy}
                onProcessMessage={handleProcessMessage}
                onAppendTranscript={appendTranscript}
                onTestWalkInBooking={handleTestWalkInBooking}
                onTestSafetyAlert={handleTestSafetyAlert}
              />
            </div>

            {/* Right Panel: 60% (3/5) */}
            <div className="lg:col-span-3">
              <OkGhumoDashboard
                batches={state.batches}
                bookings={state.bookings}
                escalations={state.escalations}
                isBusy={isBusy}
                onAdjustCapacity={handleAdjustCapacity}
                onToggleBatchStatus={handleToggleBatchStatus}
                onResolveEscalation={handleResolveEscalation}
              />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
