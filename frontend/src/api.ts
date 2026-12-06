import type {
  Batch,
  Booking,
  ChannelSource,
  EnqoraState,
  Escalation,
  GeminiDecision,
} from "./types";

const DEV_HOST =
  typeof window !== "undefined" ? window.location.hostname : "localhost";

export const API_BASE = import.meta.env.PROD ? "" : `http://${DEV_HOST}:5001`;

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      headers: {
        "Content-Type": "application/json",
        ...(options?.headers || {}),
      },
      ...options,
    });
  } catch {
    const target =
      API_BASE ||
      (typeof window !== "undefined" ? window.location.origin : "this origin");
    throw new ApiError(
      `Unable to reach backend at ${target}. Make sure the server is running.`,
      0
    );
  }

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const errorMessage =
      data && typeof data === "object" && "error" in data && typeof data.error === "string"
        ? data.error
        : `Request failed with status ${response.status}`;
    throw new ApiError(errorMessage, response.status);
  }

  return data as T;
}

export function fetchState(): Promise<EnqoraState> {
  return request<EnqoraState>("/api/state");
}

export function fetchHealth(): Promise<{ ok: boolean; ai_ready: boolean }> {
  return request<{ ok: boolean; ai_ready: boolean }>("/api/health");
}

export function processWithAi(payload: {
  text: string;
  source: ChannelSource;
}): Promise<GeminiDecision> {
  return request<GeminiDecision>("/api/ai/process", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function createBooking(payload: {
  customer_name: string;
  batch_id: string;
  people: number;
  payment_status: string;
  source: ChannelSource;
}): Promise<{ booking: Booking; batch: Batch }> {
  return request<{ booking: Booking; batch: Batch }>("/api/bookings", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function createEscalation(payload: {
  customer_name: string;
  message: string;
  reason: string;
  source: ChannelSource;
}): Promise<Escalation> {
  return request<Escalation>("/api/escalations", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function resolveEscalation(id: string): Promise<Escalation> {
  return request<Escalation>(`/api/escalations/${encodeURIComponent(id)}/resolve`, {
    method: "PATCH",
  });
}

export function updateBatch(
  id: string,
  payload: {
    max_capacity?: number;
    cutoff_minutes?: number;
    status?: "OPEN" | "CLOSED";
  }
): Promise<Batch> {
  return request<Batch>(`/api/batches/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function toggleRushPause(minutes: number): Promise<{
  rush_pause_until: string | null;
  rush_pause_active: boolean;
}> {
  return request<{ rush_pause_until: string | null; rush_pause_active: boolean }>(
    "/api/rush-pause",
    {
      method: "POST",
      body: JSON.stringify({ minutes }),
    }
  );
}

export function resetDemo(): Promise<EnqoraState & { message: string }> {
  return request<EnqoraState & { message: string }>("/api/reset", {
    method: "POST",
  });
}
