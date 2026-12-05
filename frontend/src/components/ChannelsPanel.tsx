import { useEffect, useRef, useState } from "react";
import {
  AlertOctagon,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Phone,
  PhoneCall,
  PhoneOff,
  Send,
  Volume2,
} from "lucide-react";
import type {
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
  onTestWalkInBooking: () => void;
  onTestSafetyAlert: () => void;
}

type ChannelTab = "whatsapp" | "autocall";
type CallPhase = "idle" | "listening" | "thinking" | "speaking";

export function ChannelsPanel({
  messages,
  transcript,
  isActionLoading,
  onProcessMessage,
  onAppendTranscript,
  onTestWalkInBooking,
  onTestSafetyAlert,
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
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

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
        "Voice recognition is unavailable in this browser. Use Google Chrome or type caller lines below."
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

  function handleStartAutoCall() {
    stopSpeaking();
    callListenerRef.current?.abort();

    const wasActive = isCallActiveRef.current;
    isCallActiveRef.current = true;
    setCallNotice(null);

    if (!wasActive) {
      onAppendTranscript(
        "ai",
        "Namaste! Welcome to OkGhumo Rishikesh. Which rafting or bungee slot are you looking for today?",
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
    onAppendTranscript("system", "Auto-Call ended by operator.", "default");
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
          <span>Staff WhatsApp Voice</span>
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
          <span>Customer Auto-Call</span>
        </button>
      </div>

      {activeTab === "whatsapp" ? (
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* WhatsApp Header */}
          <div className="flex items-center justify-between border-b border-emerald-100 bg-emerald-700 px-4 py-2.5 text-white">
            <div>
              <p className="text-sm font-semibold">Camp Staff Walkie-Talkie</p>
              <p className="text-xs text-emerald-100">
                Live voice + Gemini 2.5 Flash booking brain
              </p>
            </div>
            <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-50">
              en-IN Voice
            </span>
          </div>

          {/* WhatsApp-style Chat Feed */}
          <div className="min-h-[260px] flex-1 space-y-3 overflow-y-auto bg-[#efeae2] p-4">
            {messages.map((msg) => {
              const isStaff = msg.sender === "staff";
              const bubbleStyle = isStaff
                ? "ml-auto bg-[#d9fdd3] text-slate-900"
                : msg.variant === "error"
                  ? "mr-auto border border-red-200 bg-red-50 text-red-900"
                  : msg.variant === "alert"
                    ? "mr-auto border border-amber-200 bg-amber-50 text-amber-950"
                    : msg.variant === "success"
                      ? "mr-auto border border-emerald-200 bg-white text-slate-900"
                      : "mr-auto bg-white text-slate-800";

              return (
                <div
                  key={msg.id}
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm shadow-xs ${bubbleStyle}`}
                >
                  <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>
                  <p className="mt-1 text-right text-[10px] font-medium text-slate-500">
                    {msg.timestamp}
                  </p>
                </div>
              );
            })}
            <div ref={chatEndRef} />
          </div>

          {/* Controls Area */}
          <div className="space-y-3 border-t border-slate-200 bg-slate-50 p-3.5">
            {!speechSupported && (
              <div
                role="status"
                className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900"
              >
                Browser voice input works in Google Chrome; text input below works
                everywhere.
              </div>
            )}

            {/* Big Thumb-Friendly Mic Button */}
            <div className="space-y-1.5">
              <button
                type="button"
                disabled={isActionLoading}
                onClick={handleToggleWhatsAppMic}
                className={`flex w-full items-center justify-center gap-2.5 rounded-2xl px-4 py-3.5 text-base font-bold text-white shadow-sm transition active:scale-[0.99] cursor-pointer disabled:opacity-60 ${
                  isWhatsAppListening
                    ? "bg-red-600 ring-4 ring-red-200 animate-pulse hover:bg-red-700"
                    : "bg-emerald-600 hover:bg-emerald-700"
                }`}
              >
                {isWhatsAppListening ? (
                  <>
                    <MicOff className="h-5 w-5" />
                    <span>Listening... (Tap to send)</span>
                  </>
                ) : isActionLoading ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span>Thinking with Gemini...</span>
                  </>
                ) : (
                  <>
                    <Mic className="h-5 w-5" />
                    <span>Tap to Speak (WhatsApp Voice)</span>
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
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Type or speak walk-in request (e.g., 2 seats 2pm rafting)..."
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

            {/* Quick Test Fallback Buttons */}
            <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
              <button
                type="button"
                disabled={isActionLoading}
                onClick={onTestWalkInBooking}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Test Walk-In Booking</span>
              </button>

              <button
                type="button"
                disabled={isActionLoading}
                onClick={onTestSafetyAlert}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-bold text-red-800 transition hover:bg-red-100 cursor-pointer disabled:opacity-60"
              >
                <AlertOctagon className="h-4 w-4 shrink-0" />
                <span>Test Safety Alert</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Tab 2: Customer Auto-Call */
        <div className="flex flex-1 flex-col justify-between overflow-hidden bg-gradient-to-b from-slate-900 to-slate-950 p-5 text-white">
          <div className="flex flex-1 flex-col space-y-3 overflow-hidden">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-blue-300">
                  Inbound Phone Line
                </p>
                <h2 className="text-lg font-bold text-white">
                  Customer Auto-Call Assistant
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
                Web Speech API is not supported in this browser. Use Google Chrome for
                live mic + voice, or type a caller line below.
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
                <span className="text-[11px] text-slate-500">
                  Gemini 2.5 Flash • en-IN
                </span>
              </div>
              <div className="min-h-[190px] flex-1 space-y-2.5 overflow-y-auto pr-1 text-sm">
                {transcript.length === 0 ? (
                  <div className="flex h-full min-h-[180px] flex-col items-center justify-center text-center text-slate-400">
                    <PhoneCall className="mb-2 h-8 w-8 text-slate-600" />
                    <p className="text-sm font-medium text-slate-300">
                      No active phone call
                    </p>
                    <p className="mt-1 max-w-xs text-xs text-slate-500">
                      Tap Start Auto-Call below, speak into your mic, and ENQORA will
                      book seats or raise alerts and speak back.
                    </p>
                  </div>
                ) : (
                  transcript.map((entry) => (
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
                          ? "Caller: "
                          : entry.speaker === "ai"
                            ? "ENQORA AI: "
                            : ""}
                      </span>
                      <span>{entry.text}</span>
                    </div>
                  ))
                )}
                <div ref={transcriptEndRef} />
              </div>
            </div>

            {/* Optional text fallback for simulating caller lines */}
            <form onSubmit={handleCallTextSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={callDraft}
                onChange={(e) => setCallDraft(e.target.value)}
                placeholder="Or type caller speech (e.g., Book 2 seats for 4 PM bungee)..."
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
              onClick={handleStartAutoCall}
              className={`flex items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-sm font-bold text-white shadow-sm transition cursor-pointer disabled:opacity-60 ${
                callPhase === "listening"
                  ? "bg-red-600 ring-2 ring-red-300 animate-pulse hover:bg-red-700"
                  : "bg-blue-600 hover:bg-blue-500"
              }`}
            >
              <Mic className="h-5 w-5" />
              <span>
                {callPhase === "listening" ? "Listening..." : "Start Auto-Call"}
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
