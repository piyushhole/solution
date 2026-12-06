import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  CreditCard,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Phone,
  PhoneCall,
  PhoneOff,
  Send,
  Ticket,
  Volume2,
} from "lucide-react";
import type {
  Booking,
  CallTranscriptEntry,
  ChannelSource,
  ChatMessage,
} from "../types";
import {
  isSpeechRecognitionSupported,
  speakText,
  startListening,
  stopSpeaking,
  type ListeningHandle,
} from "../voice";

interface ChannelsPanelProps {
  messages: ChatMessage[];
  transcript: CallTranscriptEntry[];
  bookingsById: Record<string, Booking>;
  prefillText: string | null;
  onClearPrefill: () => void;
  isActionLoading: boolean;
  onProcessMessage: (
    text: string,
    source: ChannelSource
  ) => Promise<{ reply: string; variant: "default" | "success" | "alert" | "error" }>;
  onAppendTranscript: (
    speaker: CallTranscriptEntry["speaker"],
    text: string,
    variant?: CallTranscriptEntry["variant"]
  ) => void;
  onOpenCheckout: (bookingId: string) => void;
}

type ChannelTab = "whatsapp" | "autocall";
type CallPhase = "idle" | "listening" | "thinking" | "speaking";

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

function BookingStatusCard({
  booking,
  onOpenCheckout,
  dark = false,
}: {
  booking: Booking;
  onOpenCheckout: (bookingId: string) => void;
  dark?: boolean;
}) {
  const bookingId = booking.bookingId || booking.id;

  if (booking.status === "CONFIRMED") {
    return (
      <div
        className={`mt-2.5 rounded-xl border p-3 text-xs shadow-xs ${
          dark
            ? "border-emerald-500/40 bg-emerald-950/60 text-emerald-50"
            : "border-emerald-200 bg-emerald-50 text-slate-900"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 font-extrabold text-emerald-600">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Confirmed E-Ticket
          </span>
          <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
            PAID (UPI)
          </span>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px]">
          <div>
            <span className={dark ? "text-emerald-200/70" : "text-slate-500"}>
              Booking ID:{" "}
            </span>
            <span className="font-mono font-bold">{bookingId}</span>
          </div>
          <div>
            <span className={dark ? "text-emerald-200/70" : "text-slate-500"}>
              UTR:{" "}
            </span>
            <span className="font-mono font-bold">{booking.utr || "—"}</span>
          </div>
          <div>
            <span className={dark ? "text-emerald-200/70" : "text-slate-500"}>
              Activity:{" "}
            </span>
            <span className="font-semibold">{booking.activity}</span>
          </div>
          <div>
            <span className={dark ? "text-emerald-200/70" : "text-slate-500"}>
              Time &amp; Seats:{" "}
            </span>
            <span className="font-semibold">
              {booking.slot_time} • {booking.people}{" "}
              {booking.people === 1 ? "seat" : "seats"}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onOpenCheckout(bookingId)}
          className="mt-2.5 inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
        >
          <Ticket className="h-3 w-3" />
          <span>View E-Ticket</span>
        </button>
      </div>
    );
  }

  if (booking.status === "CANCELLED" || booking.status === "EXPIRED") {
    return (
      <div
        className={`mt-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
          dark
            ? "border-slate-700 bg-slate-800 text-slate-300"
            : "border-slate-200 bg-slate-100 text-slate-600"
        }`}
      >
        Booking {bookingId} {booking.status.toLowerCase()} (no seats deducted)
      </div>
    );
  }

  // PENDING_PAYMENT
  return (
    <div
      className={`mt-2.5 rounded-xl border p-3 text-xs shadow-xs ${
        dark
          ? "border-amber-500/40 bg-slate-950/80 text-slate-100"
          : "border-amber-200 bg-amber-50/70 text-slate-900"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] font-bold">{bookingId}</span>
        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
          Awaiting Payment
        </span>
      </div>

      <div className="mt-2 space-y-0.5 text-[12px]">
        <p className="font-bold">{booking.activity}</p>
        <p className={dark ? "text-slate-300" : "text-slate-600"}>
          {booking.slot_time} • {booking.people}{" "}
          {booking.people === 1 ? "seat" : "seats"} • Total{" "}
          <span className="font-extrabold">{formatInr(booking.amount)}</span>
        </p>
      </div>

      <button
        type="button"
        onClick={() => onOpenCheckout(bookingId)}
        className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 cursor-pointer"
      >
        <CreditCard className="h-3.5 w-3.5" />
        <span>Pay {formatInr(booking.amount)} via UPI</span>
      </button>
    </div>
  );
}

export function ChannelsPanel({
  messages,
  transcript,
  bookingsById,
  prefillText,
  onClearPrefill,
  isActionLoading,
  onProcessMessage,
  onAppendTranscript,
  onOpenCheckout,
}: ChannelsPanelProps) {
  const [activeTab, setActiveTab] = useState<ChannelTab>("whatsapp");
  const [draft, setDraft] = useState("");
  const [callDraft, setCallDraft] = useState("");
  const [isWhatsAppListening, setIsWhatsAppListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [callPhase, setCallPhase] = useState<CallPhase>("idle");
  const [callNotice, setCallNotice] = useState<string | null>(null);

  const speechSupported = isSpeechRecognitionSupported();
  const whatsappListenerRef = useRef<ListeningHandle | null>(null);
  const callListenerRef = useRef<ListeningHandle | null>(null);
  const isCallActiveRef = useRef(false);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (prefillText) {
      setActiveTab("whatsapp");
      setDraft(prefillText);
      onClearPrefill();
      window.setTimeout(() => {
        chatInputRef.current?.focus();
      }, 0);
    }
  }, [prefillText, onClearPrefill]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [transcript]);

  useEffect(() => {
    return () => {
      isCallActiveRef.current = false;
      whatsappListenerRef.current?.abort();
      callListenerRef.current?.abort();
      stopSpeaking();
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || isActionLoading) return;
    setDraft("");
    setVoiceNotice(null);
    await onProcessMessage(trimmed, "WhatsApp Voice");
  }

  function handleToggleWhatsAppMic() {
    if (isWhatsAppListening) {
      whatsappListenerRef.current?.stop();
      setIsWhatsAppListening(false);
      return;
    }

    if (!speechSupported) {
      setVoiceNotice(
        "Voice recognition is unavailable in this browser. Use Google Chrome or type below."
      );
      return;
    }

    setVoiceNotice(null);
    setIsWhatsAppListening(true);

    const handle = startListening({
      lang: "en-IN",
      onInterim: (text) => {
        setDraft(text);
      },
      onFinal: async (transcriptText) => {
        setDraft("");
        setIsWhatsAppListening(false);
        await onProcessMessage(transcriptText, "WhatsApp Voice");
      },
      onError: (errMsg) => {
        setIsWhatsAppListening(false);
        setVoiceNotice(errMsg);
      },
      onEnd: () => {
        setIsWhatsAppListening(false);
        whatsappListenerRef.current = null;
      },
    });

    if (!handle) {
      setIsWhatsAppListening(false);
    } else {
      whatsappListenerRef.current = handle;
    }
  }

  function beginCallListeningTurn() {
    if (!isCallActiveRef.current) return;

    if (!speechSupported) {
      setCallPhase("idle");
      setCallNotice(
        "Voice recognition is unavailable in this browser. Use Google Chrome or type below."
      );
      return;
    }

    setCallPhase("listening");
    const handle = startListening({
      lang: "en-IN",
      onInterim: (text) => {
        setCallDraft(text);
      },
      onFinal: async (spokenText) => {
        setCallDraft("");
        if (!isCallActiveRef.current) return;
        await processCallerTurn(spokenText);
      },
      onError: (errMsg) => {
        setCallNotice(errMsg);
        if (isCallActiveRef.current) {
          setCallPhase("idle");
        }
      },
      onEnd: () => {
        callListenerRef.current = null;
        if (isCallActiveRef.current) {
          setCallPhase((prev) => (prev === "listening" ? "idle" : prev));
        }
      },
    });

    if (!handle) {
      setCallPhase("idle");
    } else {
      callListenerRef.current = handle;
    }
  }

  async function processCallerTurn(callerText: string) {
    setCallPhase("thinking");
    const outcome = await onProcessMessage(callerText, "Auto Call");
    if (!isCallActiveRef.current) return;

    setCallPhase("speaking");
    speakText(outcome.reply, {
      lang: "en-IN",
      onEnd: () => {
        if (!isCallActiveRef.current) {
          setCallPhase("idle");
          return;
        }
        if (speechSupported) {
          beginCallListeningTurn();
        } else {
          setCallPhase("idle");
        }
      },
    });
  }

  function handleStartVoiceCall() {
    stopSpeaking();
    callListenerRef.current?.abort();

    const wasActive = isCallActiveRef.current;
    isCallActiveRef.current = true;
    setCallNotice(null);

    if (!wasActive) {
      onAppendTranscript(
        "ai",
        "Namaste! Welcome to ENQORA, your OkGhumo Rishikesh Adventure Concierge. Which rafting or bungee slot can I reserve for you today?",
        "default"
      );
    }

    beginCallListeningTurn();
  }

  function handleEndCall() {
    isCallActiveRef.current = false;
    callListenerRef.current?.abort();
    callListenerRef.current = null;
    stopSpeaking();
    setCallPhase("idle");
    setCallDraft("");
    setCallNotice("Call ended.");
    onAppendTranscript("system", "Voice call ended.", "default");
  }

  async function handleCallTextSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = callDraft.trim();
    if (!trimmed || isActionLoading) return;
    setCallDraft("");
    isCallActiveRef.current = true;
    await processCallerTurn(trimmed);
  }

  const isCallActive = callPhase !== "idle" || isCallActiveRef.current;

  return (
    <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:h-[calc(100vh-8.5rem)]">
      {/* Channel Tabs */}
      <div className="grid grid-cols-2 gap-1.5 border-b border-slate-200 bg-slate-50 p-1.5">
        <button
          type="button"
          onClick={() => setActiveTab("whatsapp")}
          className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition cursor-pointer ${
            activeTab === "whatsapp"
              ? "bg-white text-emerald-700 shadow-sm ring-1 ring-emerald-200"
              : "text-slate-600 hover:bg-white/60 hover:text-slate-900"
          }`}
        >
          <MessageSquare className="h-4 w-4" />
          <span>AI Concierge Chat</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("autocall")}
          className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition cursor-pointer ${
            activeTab === "autocall"
              ? "bg-white text-blue-700 shadow-sm ring-1 ring-blue-200"
              : "text-slate-600 hover:bg-white/60 hover:text-slate-900"
          }`}
        >
          <Phone className="h-4 w-4" />
          <span>Voice Call Concierge</span>
        </button>
      </div>

      {activeTab === "whatsapp" ? (
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* Concierge Header */}
          <div className="flex items-center justify-between border-b border-emerald-100 bg-emerald-700 px-4 py-2.5 text-white">
            <div>
              <p className="text-sm font-semibold">
                ENQORA — AI Adventure Booking Concierge
              </p>
              <p className="text-xs text-emerald-100">
                Check live Rishikesh slots &amp; confirm instantly via UPI
              </p>
            </div>
            <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-50">
              Instant UPI
            </span>
          </div>

          {/* Chat Feed */}
          <div className="min-h-[260px] flex-1 space-y-3 overflow-y-auto bg-[#efeae2] p-4">
            {messages.map((msg) => {
              const isCustomer = msg.sender === "staff";
              const linkedBooking = msg.bookingId
                ? bookingsById[msg.bookingId] ?? msg.pendingBooking
                : msg.pendingBooking;

              const bubbleStyle = isCustomer
                ? "ml-auto bg-[#d9fdd3] text-slate-900"
                : msg.variant === "error"
                  ? "mr-auto border border-red-200 bg-red-50 text-red-900"
                  : msg.variant === "alert"
                    ? "mr-auto border border-amber-200 bg-amber-50 text-amber-950"
                    : "mr-auto bg-white text-slate-800";

              return (
                <div
                  key={msg.id}
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-sm shadow-xs ${bubbleStyle}`}
                >
                  <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>

                  {linkedBooking && (
                    <BookingStatusCard
                      booking={linkedBooking}
                      onOpenCheckout={onOpenCheckout}
                    />
                  )}

                  <p className="mt-1 text-right text-[10px] font-medium text-slate-500">
                    {msg.timestamp}
                  </p>
                </div>
              );
            })}
            <div ref={chatEndRef} />
          </div>

          {/* Controls Area */}
          <div className="space-y-2.5 border-t border-slate-200 bg-slate-50 p-3.5">
            {!speechSupported && (
              <div
                role="status"
                className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900"
              >
                Voice input works best in Google Chrome; typing below works everywhere.
              </div>
            )}

            {/* Big Thumb-Friendly Mic Button */}
            <div className="space-y-1.5">
              <button
                type="button"
                disabled={isActionLoading}
                onClick={handleToggleWhatsAppMic}
                className={`flex w-full items-center justify-center gap-2.5 rounded-2xl px-4 py-3 text-sm font-bold text-white shadow-sm transition active:scale-[0.99] cursor-pointer disabled:opacity-60 ${
                  isWhatsAppListening
                    ? "bg-red-600 ring-4 ring-red-200 animate-pulse hover:bg-red-700"
                    : "bg-emerald-600 hover:bg-emerald-700"
                }`}
              >
                {isWhatsAppListening ? (
                  <>
                    <MicOff className="h-4 w-4" />
                    <span>Listening... (Tap to send)</span>
                  </>
                ) : isActionLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Checking live slots...</span>
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4" />
                    <span>Tap to Speak Your Booking Request</span>
                  </>
                )}
              </button>

              {voiceNotice && (
                <div
                  role="status"
                  className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-center text-xs font-semibold text-amber-900"
                >
                  {voiceNotice}
                </div>
              )}
            </div>

            {/* Text Input + Send */}
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <input
                ref={chatInputRef}
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Ask or book (e.g., Book 2 seats for 2 PM rafting)..."
                className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
              <button
                type="submit"
                disabled={isActionLoading}
                aria-label="Send message"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 cursor-pointer disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                <span>Send</span>
              </button>
            </form>

            {/* Quick Customer Prompts */}
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              <button
                type="button"
                disabled={isActionLoading}
                onClick={() =>
                  void onProcessMessage(
                    "Book 2 seats for Rahul in 2 PM River Rafting",
                    "WhatsApp Voice"
                  )
                }
                className="rounded-full border border-emerald-200 bg-white px-3 py-1 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-50 cursor-pointer disabled:opacity-60"
              >
                Book 2 seats (2 PM Rafting)
              </button>
              <button
                type="button"
                disabled={isActionLoading}
                onClick={() =>
                  void onProcessMessage(
                    "Book 1 seat for 4 PM Bungee Jumping",
                    "WhatsApp Voice"
                  )
                }
                className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 cursor-pointer disabled:opacity-60"
              >
                Book 4 PM Bungee
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Tab 2: Voice Call Concierge */
        <div className="flex flex-1 flex-col justify-between overflow-hidden bg-gradient-to-b from-slate-900 to-slate-950 p-5 text-white">
          <div className="flex flex-1 flex-col space-y-3 overflow-hidden">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-blue-300">
                  Voice Booking Assistant
                </p>
                <h2 className="text-lg font-bold text-white">
                  ENQORA — AI Adventure Booking Concierge
                </h2>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                  callPhase === "listening"
                    ? "bg-red-500/20 text-red-200 ring-1 ring-red-400/50"
                    : callPhase === "thinking"
                      ? "bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/50"
                      : callPhase === "speaking"
                        ? "bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/50"
                        : isCallActive
                          ? "bg-blue-500/20 text-blue-200 ring-1 ring-blue-400/40"
                          : "bg-slate-800 text-slate-300"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    callPhase === "listening"
                      ? "bg-red-400 animate-ping"
                      : callPhase === "speaking"
                        ? "bg-emerald-400 animate-pulse"
                        : callPhase === "thinking"
                          ? "bg-amber-400 animate-pulse"
                          : "bg-slate-500"
                  }`}
                />
                {callPhase === "listening"
                  ? "Listening..."
                  : callPhase === "thinking"
                    ? "Thinking..."
                    : callPhase === "speaking"
                      ? "Speaking Reply..."
                      : isCallActive
                        ? "Call Ready"
                        : "Standby"}
              </span>
            </div>

            {!speechSupported && (
              <div
                role="status"
                className="rounded-xl border border-amber-400/30 bg-amber-500/15 px-3.5 py-2 text-xs font-medium text-amber-100"
              >
                Web Speech API is unavailable in this browser. Use Google Chrome for
                live mic + voice, or type below.
              </div>
            )}

            {callNotice && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-blue-400/30 bg-blue-500/15 px-3.5 py-2 text-xs font-medium text-blue-100"
              >
                <Volume2 className="h-4 w-4 shrink-0 text-blue-300" />
                <span>{callNotice}</span>
              </div>
            )}

            {/* Live Call Transcript Box */}
            <div className="flex flex-1 flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Live Call Transcript
                </span>
                <span className="text-[11px] text-slate-500">en-IN Voice</span>
              </div>
              <div className="min-h-[190px] flex-1 space-y-2.5 overflow-y-auto pr-1 text-sm">
                {transcript.length === 0 ? (
                  <div className="flex h-full min-h-[180px] flex-col items-center justify-center text-center text-slate-400">
                    <PhoneCall className="mb-2 h-8 w-8 text-slate-600" />
                    <p className="text-sm font-medium text-slate-300">
                      Start a live voice booking call
                    </p>
                    <p className="mt-1 max-w-xs text-xs text-slate-500">
                      Tap Start Voice Call below, ask for a rafting or bungee slot,
                      and pay via UPI to confirm your seats.
                    </p>
                  </div>
                ) : (
                  transcript.map((entry) => {
                    const linkedBooking = entry.bookingId
                      ? bookingsById[entry.bookingId] ?? entry.pendingBooking
                      : entry.pendingBooking;
                    return (
                      <div
                        key={entry.id}
                        className={`rounded-xl p-3 text-sm ${
                          entry.speaker === "caller"
                            ? "bg-blue-950/70 text-blue-100 ring-1 ring-blue-800/60"
                            : entry.variant === "error"
                              ? "bg-red-950/70 text-red-200 ring-1 ring-red-800/60"
                              : entry.variant === "alert"
                                ? "bg-amber-950/70 text-amber-100 ring-1 ring-amber-800/60"
                                : entry.speaker === "system"
                                  ? "bg-slate-800/50 text-xs text-slate-400"
                                  : "bg-slate-800/90 text-slate-100"
                        }`}
                      >
                        <span
                          className={`font-semibold ${
                            entry.speaker === "caller"
                              ? "text-blue-300"
                              : entry.speaker === "ai"
                                ? "text-emerald-300"
                                : "text-slate-400"
                          }`}
                        >
                          {entry.speaker === "caller"
                            ? "You: "
                            : entry.speaker === "ai"
                              ? "ENQORA AI: "
                              : ""}
                        </span>
                        <span>{entry.text}</span>

                        {linkedBooking && (
                          <BookingStatusCard
                            booking={linkedBooking}
                            onOpenCheckout={onOpenCheckout}
                            dark
                          />
                        )}
                      </div>
                    );
                  })
                )}
                <div ref={transcriptEndRef} />
              </div>
            </div>

            <form onSubmit={handleCallTextSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={callDraft}
                onChange={(e) => setCallDraft(e.target.value)}
                placeholder="Or type your request (e.g., Book 2 seats for 4 PM bungee)..."
                className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={isActionLoading}
                className="rounded-xl bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer disabled:opacity-50"
              >
                Send
              </button>
            </form>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              disabled={isActionLoading}
              onClick={handleStartVoiceCall}
              className={`flex items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-sm font-bold text-white shadow-sm transition cursor-pointer disabled:opacity-60 ${
                callPhase === "listening"
                  ? "bg-red-600 ring-2 ring-red-300 animate-pulse hover:bg-red-700"
                  : "bg-blue-600 hover:bg-blue-500"
              }`}
            >
              <Mic className="h-5 w-5" />
              <span>
                {callPhase === "listening" ? "Listening..." : "Start Voice Call"}
              </span>
            </button>

            <button
              type="button"
              onClick={handleEndCall}
              className="flex items-center justify-center gap-2 rounded-2xl border border-red-500/40 bg-red-500/15 px-4 py-3.5 text-sm font-bold text-red-200 transition hover:bg-red-500/25 cursor-pointer"
            >
              <PhoneOff className="h-5 w-5" />
              <span>End Call</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
