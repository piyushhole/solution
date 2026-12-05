import type { ChannelSource, EnqoraState, GeminiDecision } from "./types";

export const GEMINI_API_KEY_STORAGE_KEY = "enqora_gemini_api_key";

export const GEMINI_FALLBACK_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash",
  "gemini-3.1-flash-lite",
  "gemini-4-hydrogen",
] as const;

function buildGeminiEndpoint(model: string): string {
  return `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
}

function shouldRetryWithNextModel(status: number, errorMessage: string): boolean {
  return (
    status === 503 ||
    status === 429 ||
    errorMessage.toLowerCase().includes("high demand")
  );
}

const SYSTEM_PROMPT = `You are ENQORA, the friendly offline booking & safety assistant for OkGhumo adventure operators in Rishikesh (River Rafting & Bungee Jumping).

You MUST return ONLY a valid JSON object matching this exact schema:
{
  "intent": "booking" | "inquiry" | "escalation",
  "reply": "Short, natural, friendly response in simple English/Hinglish",
  "booking": {
    "customer_name": "string",
    "batch_id": "batch_1 | batch_2 | batch_3",
    "people": 2,
    "payment_status": "Cash Paid | Pay at Counter"
  },
  "escalation": {
    "customer_name": "string",
    "reason": "Short safety/medical/weather reason"
  }
}

STRICT AI RULES:
1. Safety First: If the user mentions heart condition, pregnancy, medical issues, age/weight limits, injury, or bad weather, ALWAYS set "intent": "escalation", do NOT book, and reply that the camp manager will call them directly.
2. Respect Live Guardrails: Never confirm a booking if "rush_pause_active" is true, if the requested batch is "CLOSED" or "FULL", or if "people" exceeds available seats (max_capacity - booked_seats). Instead, set "intent": "inquiry" and politely explain why and suggest another open batch with enough seats.
3. Match Batches Accurately: Map mentions like "11 AM rafting" / "morning rafting" -> "batch_1", "2 PM rafting" / "afternoon rafting" -> "batch_2", "4 PM bungee" / "bungee" -> "batch_3". Default "customer_name" to "Walk-in Guest" if not mentioned, "people" to 1 if unspecified, and "payment_status" to "Cash Paid" if cash/paid is mentioned else "Pay at Counter".
4. Keep "reply" concise (1-2 sentences) so it reads fast in WhatsApp and sounds natural when spoken aloud.`;

export function getStoredGeminiKey(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage?.getItem?.(GEMINI_API_KEY_STORAGE_KEY)?.trim() ?? "";
  } catch {
    return "";
  }
}

export function setStoredGeminiKey(key: string): void {
  if (typeof window === "undefined") return;
  try {
    const trimmed = key.trim();
    if (trimmed) {
      window.localStorage?.setItem?.(GEMINI_API_KEY_STORAGE_KEY, trimmed);
    } else {
      window.localStorage?.removeItem?.(GEMINI_API_KEY_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("```")) {
    return trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  }
  return trimmed;
}

export async function analyzeWithGemini(params: {
  apiKey: string;
  userText: string;
  source: ChannelSource;
  liveState: EnqoraState;
}): Promise<GeminiDecision> {
  const { apiKey, userText, source, liveState } = params;

  const inventorySummary = {
    rush_pause_active: liveState.rush_pause_active,
    rush_pause_until: liveState.rush_pause_until,
    batches: liveState.batches.map((b) => ({
      id: b.id,
      activity: b.activity,
      slot_time: b.slot_time,
      price: b.price,
      status: b.status,
      booked_seats: b.booked_seats,
      max_capacity: b.max_capacity,
      available_seats: Math.max(0, b.max_capacity - b.booked_seats),
      cutoff_minutes: b.cutoff_minutes,
    })),
  };

  const promptText = `Channel: ${source}
Live OkGhumo Inventory State:
${JSON.stringify(inventorySummary, null, 2)}

User Message:
"${userText}"`;

  const requestBody = JSON.stringify({
    systemInstruction: {
      parts: [{ text: SYSTEM_PROMPT }],
    },
    contents: [
      {
        role: "user",
        parts: [{ text: promptText }],
      },
    ],
    generationConfig: {
      responseMimeType: "application/json",
      temperature: 0.2,
    },
  });

  let payload: unknown = null;
  let lastError: Error | null = null;

  for (let i = 0; i < GEMINI_FALLBACK_MODELS.length; i += 1) {
    const model = GEMINI_FALLBACK_MODELS[i];
    const response = await fetch(
      `${buildGeminiEndpoint(model)}?key=${encodeURIComponent(apiKey.trim())}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: requestBody,
      }
    );

    payload = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }

    if (response.ok) {
      lastError = null;
      break;
    }

    const apiMessage =
      payload &&
      typeof payload === "object" &&
      "error" in payload &&
      payload.error &&
      typeof payload.error === "object" &&
      "message" in payload.error &&
      typeof payload.error.message === "string"
        ? payload.error.message
        : `Gemini API failed with status ${response.status}`;

    lastError = new Error(apiMessage);

    const hasNextModel = i < GEMINI_FALLBACK_MODELS.length - 1;
    if (hasNextModel && shouldRetryWithNextModel(response.status, apiMessage)) {
      continue;
    }

    throw lastError;
  }

  if (lastError) {
    throw lastError;
  }

  const candidateText = (
    payload as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    }
  )?.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!candidateText) {
    throw new Error("Gemini returned an empty response.");
  }

  let parsed: GeminiDecision;
  try {
    parsed = JSON.parse(stripJsonFences(candidateText)) as GeminiDecision;
  } catch {
    throw new Error("Gemini returned invalid JSON.");
  }

  if (
    !parsed ||
    !["booking", "inquiry", "escalation"].includes(parsed.intent) ||
    typeof parsed.reply !== "string"
  ) {
    throw new Error("Gemini response did not match the expected ENQORA format.");
  }

  return parsed;
}
