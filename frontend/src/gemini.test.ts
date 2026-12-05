import { beforeEach, describe, expect, it, vi } from "vitest";
import { analyzeWithGemini, GEMINI_FALLBACK_MODELS } from "./gemini";
import type { EnqoraState } from "./types";

const sampleState: EnqoraState = {
  rush_pause_until: null,
  rush_pause_active: false,
  batches: [
    {
      id: "batch_1",
      activity: "16km River Rafting",
      slot_time: "11:00 AM",
      price: 1000,
      max_capacity: 10,
      booked_seats: 4,
      cutoff_minutes: 20,
      status: "OPEN",
    },
  ],
  bookings: [],
  escalations: [],
};

describe("analyzeWithGemini fallback models", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("retries 503, 429, and high demand errors across fallback models in exact order", async () => {
    const calledUrls: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      calledUrls.push(url);

      if (calledUrls.length === 1) {
        return new Response(
          JSON.stringify({ error: { message: "Service unavailable" } }),
          { status: 503 }
        );
      }
      if (calledUrls.length === 2) {
        return new Response(
          JSON.stringify({ error: { message: "Rate limit exceeded" } }),
          { status: 429 }
        );
      }
      if (calledUrls.length === 3) {
        return new Response(
          JSON.stringify({
            error: { message: "Model is experiencing high demand right now." },
          }),
          { status: 500 }
        );
      }
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      intent: "inquiry",
                      reply: "6 seats are open at 11 AM.",
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200 }
      );
    });

    vi.stubGlobal("fetch", fetchMock);

    const decision = await analyzeWithGemini({
      apiKey: "test-key",
      userText: "Any seats at 11 AM?",
      source: "WhatsApp Voice",
      liveState: sampleState,
    });

    expect(decision.intent).toBe("inquiry");
    expect(decision.reply).toBe("6 seats are open at 11 AM.");
    expect(calledUrls).toEqual(
      GEMINI_FALLBACK_MODELS.map(
        (m) =>
          `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=test-key`
      )
    );
  });

  it("does not retry non-retryable errors such as invalid API key", async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({ error: { message: "API key not valid." } }),
        { status: 400 }
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      analyzeWithGemini({
        apiKey: "bad-key",
        userText: "Book 1 seat",
        source: "Auto Call",
        liveState: sampleState,
      })
    ).rejects.toThrow("API key not valid.");

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
