import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, X } from "lucide-react";
import {
  API_BASE,
  ApiError,
  cancelBooking,
  createEscalation,
  fetchBooking,
  fetchHealth,
  fetchState,
  payBooking,
  processWithAi,
  resetDemo,
} from "./api";
import { ChannelsPanel } from "./components/ChannelsPanel";
import { OkGhumoDashboard } from "./components/OkGhumoDashboard";
import { TopNav } from "./components/TopNav";
import { UpiCheckoutModal } from "./components/UpiCheckoutModal";
import type {
  Batch,
  Booking,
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
      text: "Namaste! I'm ENQORA, your AI Adventure Booking Concierge for OkGhumo Rishikesh. Ask me about live seats or say what you'd like to book!",
      timestamp: nowLabel(),
      variant: "default",
    },
  ];
}

function getBookingIdFromPath(): string | null {
  if (typeof window === "undefined") return null;
  const match = window.location.pathname.match(/^\/pay\/([^/]+)\/?$/);
  return match ? decodeURIComponent(match[1]) : null;
}

export function App() {
  const [state, setState] = useState<EnqoraState | null>(null);
  const [isSyncError, setIsSyncError] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(getInitialMessages);
  const [transcript, setTranscript] = useState<CallTranscriptEntry[]>([]);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const [aiReady, setAiReady] = useState(false);
  const [prefillText, setPrefillText] = useState<string | null>(null);
  const [activeCheckoutId, setActiveCheckoutId] = useState<string | null>(() =>
    getBookingIdFromPath()
  );
  const [directCheckoutBooking, setDirectCheckoutBooking] = useState<Booking | null>(
    null
  );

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
      variant: ChatMessage["variant"] = "default",
      pendingBooking?: Booking
    ) => {
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sender,
          text,
          timestamp: nowLabel(),
          variant,
          bookingId: pendingBooking ? pendingBooking.bookingId || pendingBooking.id : undefined,
          pendingBooking,
        },
      ]);
    },
    []
  );

  const appendTranscript = useCallback(
    (
      speaker: CallTranscriptEntry["speaker"],
      text: string,
      variant: CallTranscriptEntry["variant"] = "default",
      pendingBooking?: Booking
    ) => {
      setTranscript((prev) => [
        ...prev,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          speaker,
          text,
          timestamp: nowLabel(),
          variant,
          bookingId: pendingBooking ? pendingBooking.bookingId || pendingBooking.id : undefined,
          pendingBooking,
        },
      ]);
    },
    []
  );

  const loadState = useCallback(async (): Promise<EnqoraState | null> => {
    try {
      const [next, health] = await Promise.all([
        fetchState(),
        fetchHealth().catch(() => ({ ok: false, ai_ready: false })),
      ]);
      setState(next);
      setAiReady(Boolean(health.ai_ready));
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

  // If opened directly via /pay/:bookingId (e.g. from WhatsApp link), fetch booking details
  useEffect(() => {
    const routeBookingId = getBookingIdFromPath();
    if (!routeBookingId) return;
    setActiveCheckoutId(routeBookingId);
    void fetchBooking(routeBookingId)
      .then((booking) => {
        setDirectCheckoutBooking(booking);
      })
      .catch((err) => {
        const msg =
          err instanceof ApiError ? err.message : "Could not find this booking.";
        pushToast("error", msg);
      });
  }, [pushToast]);

  const bookingsById = useMemo(() => {
    const map: Record<string, Booking> = {};
    if (directCheckoutBooking) {
      map[directCheckoutBooking.bookingId || directCheckoutBooking.id] =
        directCheckoutBooking;
    }
    for (const b of state?.bookings ?? []) {
      map[b.bookingId || b.id] = b;
    }
    return map;
  }, [state?.bookings, directCheckoutBooking]);

  const handleApiError = useCallback(
    (err: unknown): string => {
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Something went wrong.";
      pushToast("error", message);
      return message;
    },
    [pushToast]
  );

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
      setActiveCheckoutId(null);
      setDirectCheckoutBooking(null);
      setIsSyncError(false);
      if (window.location.pathname.startsWith("/pay/")) {
        window.history.replaceState(null, "", "/");
      }
      pushToast("success", "Demo reset to initial OkGhumo slots.");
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
      variant: "default" | "success" | "alert" | "error",
      pendingBooking?: Booking
    ) => {
      if (source === "WhatsApp Voice") {
        appendMessage("system", replyText, variant, pendingBooking);
      } else {
        appendTranscript("ai", replyText, variant, pendingBooking);
      }
    };

    logIncoming();
    setIsBusy(true);

    try {
      const decision = await processWithAi({
        text: userText,
        source,
      });

      if (decision.pending_booking) {
        const pending = decision.pending_booking;
        setDirectCheckoutBooking(pending);
        await loadState();
        logReply(decision.reply, "default", pending);
        return { reply: decision.reply, variant: "default" };
      }

      if (decision.intent === "escalation") {
        const escInput = decision.escalation || {};
        const customerName =
          escInput.customer_name && escInput.customer_name.trim()
            ? escInput.customer_name.trim()
            : "Guest";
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
        logReply(decision.reply, "alert");
        return { reply: decision.reply, variant: "alert" };
      }

      logReply(decision.reply, "default");
      return { reply: decision.reply, variant: "default" };
    } catch (err) {
      const errMsg = handleApiError(err);
      logReply(errMsg, "error");
      return { reply: errMsg, variant: "error" };
    } finally {
      setIsBusy(false);
    }
  }

  function handleBookNow(batch: Batch) {
    setPrefillText(`Book 2 seats for ${batch.slot_time} ${batch.activity}`);
  }

  function handleOpenCheckout(bookingId: string) {
    setActiveCheckoutId(bookingId);
    if (!bookingsById[bookingId]) {
      void fetchBooking(bookingId)
        .then((b) => setDirectCheckoutBooking(b))
        .catch(() => {});
    }
  }

  function handleCloseCheckout() {
    setActiveCheckoutId(null);
    if (window.location.pathname.startsWith("/pay/")) {
      window.history.replaceState(null, "", "/");
    }
  }

  async function handleCompletePayment(bookingId: string) {
    setIsBusy(true);
    try {
      const result = await payBooking(bookingId);
      setDirectCheckoutBooking(result.booking);
      await loadState();
      pushToast(
        "success",
        `Payment confirmed! E-Ticket ${result.booking.bookingId} issued.`
      );
    } catch (err) {
      handleApiError(err);
    } finally {
      setIsBusy(false);
    }
  }

  async function handleCancelBooking(bookingId: string) {
    setIsBusy(true);
    try {
      const result = await cancelBooking(bookingId);
      setDirectCheckoutBooking(result.booking);
      await loadState();
      handleCloseCheckout();
      pushToast("info", "Booking cancelled. No seats were deducted.");
    } catch (err) {
      handleApiError(err);
    } finally {
      setIsBusy(false);
    }
  }

  const checkoutBooking = activeCheckoutId
    ? bookingsById[activeCheckoutId] ?? null
    : null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <TopNav
        isSyncError={isSyncError}
        isBusy={isBusy}
        aiReady={aiReady}
        onResetDemo={handleResetDemo}
      />

      {/* Razorpay-style UPI Checkout Modal */}
      <UpiCheckoutModal
        booking={checkoutBooking}
        isBusy={isBusy}
        onCompletePayment={handleCompletePayment}
        onCancelBooking={handleCancelBooking}
        onClose={handleCloseCheckout}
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
                    : "border-amber-300 bg-amber-50 text-amber-900"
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
                Loading live Rishikesh adventure slots…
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
                bookingsById={bookingsById}
                prefillText={prefillText}
                onClearPrefill={() => setPrefillText(null)}
                isActionLoading={isBusy}
                onProcessMessage={handleProcessMessage}
                onAppendTranscript={appendTranscript}
                onOpenCheckout={handleOpenCheckout}
              />
            </div>

            {/* Right Panel: 60% (3/5) */}
            <div className="lg:col-span-3">
              <OkGhumoDashboard
                batches={state.batches}
                bookings={state.bookings}
                onBookNow={handleBookNow}
                onOpenCheckout={handleOpenCheckout}
              />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
