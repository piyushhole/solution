interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export interface ListenOptions {
  lang?: string;
  onInterim?: (text: string) => void;
  onFinal: (transcript: string) => void;
  onError?: (errorMessage: string) => void;
  onEnd?: () => void;
}

export interface ListeningHandle {
  stop: () => void;
  abort: () => void;
}

export function startListening(options: ListenOptions): ListeningHandle | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    options.onError?.(
      "Voice recognition is not supported in this browser. Please use Google Chrome or type your message."
    );
    return null;
  }

  const recognition = new Ctor();
  recognition.lang = options.lang ?? "en-IN";
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.maxAlternatives = 1;

  let finalTranscript = "";
  let settled = false;

  recognition.onresult = (event: SpeechRecognitionEventLike) => {
    let interim = "";
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const result = event.results[i];
      const text = result[0]?.transcript ?? "";
      if (result.isFinal) {
        finalTranscript += (finalTranscript ? " " : "") + text.trim();
      } else {
        interim += text;
      }
    }
    const combined = [finalTranscript, interim.trim()].filter(Boolean).join(" ").trim();
    if (combined) {
      options.onInterim?.(combined);
    }
  };

  recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
    if (event.error === "aborted") return;
    settled = true;
    const readable =
      event.error === "not-allowed"
        ? "Microphone permission denied. Allow mic access in Chrome and try again."
        : event.error === "no-speech"
          ? "No speech detected. Try speaking closer to the mic."
          : `Voice recognition error: ${event.error}`;
    options.onError?.(readable);
  };

  recognition.onend = () => {
    if (!settled && finalTranscript.trim()) {
      settled = true;
      options.onFinal(finalTranscript.trim());
    }
    options.onEnd?.();
  };

  try {
    recognition.start();
  } catch {
    options.onError?.("Could not start microphone listener.");
    return null;
  }

  return {
    stop: () => {
      try {
        recognition.stop();
      } catch {
        // Ignore if already stopped
      }
    },
    abort: () => {
      settled = true;
      try {
        recognition.abort();
      } catch {
        // Ignore if already stopped
      }
    },
  };
}

export function speakText(
  text: string,
  options?: { lang?: string; onEnd?: () => void }
): void {
  if (!isSpeechSynthesisSupported()) {
    options?.onEnd?.();
    return;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = options?.lang ?? "en-IN";
    utterance.rate = 1.02;
    utterance.onend = () => options?.onEnd?.();
    utterance.onerror = () => options?.onEnd?.();
    window.speechSynthesis.speak(utterance);
  } catch {
    options?.onEnd?.();
  }
}

export function stopSpeaking(): void {
  if (!isSpeechSynthesisSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore synthesis cancel errors
  }
}
