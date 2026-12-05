import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { GEMINI_API_KEY_STORAGE_KEY } from "./gemini";
import type { EnqoraState } from "./types";

function makeSeedState(): EnqoraState {
  return {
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
      {
        id: "batch_2",
        activity: "16km River Rafting",
        slot_time: "02:00 PM",
        price: 1000,
        max_capacity: 8,
        booked_seats: 2,
        cutoff_minutes: 20,
        status: "OPEN",
      },
      {
        id: "batch_3",
        activity: "Bungee Jumping",
        slot_time: "04:00 PM",
        price: 3500,
        max_capacity: 5,
        booked_seats: 1,
        cutoff_minutes: 30,
        status: "OPEN",
      },
    ],
    bookings: [],
    escalations: [],
  };
}

describe("ENQORA Frontend UI (Step 3 Voice + Gemini)", () => {
  let mockState: EnqoraState;
  let geminiReplyPayload: Record<string, unknown>;

  beforeEach(() => {
    mockState = makeSeedState();
    window.localStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();

    geminiReplyPayload = {
      intent: "booking",
      reply: "Booked 2 seats for Vikram on the 2 PM rafting batch!",
      booking: {
        customer_name: "Vikram",
        batch_id: "batch_2",
        people: 2,
        payment_status: "Cash Paid",
      },
    };

    vi.restoreAllMocks();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method || "GET";
        const body = init?.body ? JSON.parse(String(init.body)) : null;

        if (url.includes("generativelanguage.googleapis.com")) {
          return new Response(
            JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [{ text: JSON.stringify(geminiReplyPayload) }],
                  },
                },
              ],
            }),
            { status: 200 }
          );
        }

        if (url.endsWith("/api/state") && method === "GET") {
          return new Response(JSON.stringify(mockState), { status: 200 });
        }

        if (url.endsWith("/api/bookings") && method === "POST") {
          if (mockState.rush_pause_active) {
            return new Response(
              JSON.stringify({ error: "Cannot book: Rush Pause is active." }),
              { status: 400 }
            );
          }
          const batch = mockState.batches.find((b) => b.id === body.batch_id)!;
          batch.booked_seats += body.people;
          const booking = {
            id: `bkg_${mockState.bookings.length + 1}`,
            customer_name: body.customer_name,
            batch_id: batch.id,
            activity: batch.activity,
            slot_time: batch.slot_time,
            people: body.people,
            payment_status: body.payment_status,
            source: body.source,
            timestamp: new Date().toISOString(),
          };
          mockState.bookings.push(booking);
          return new Response(JSON.stringify({ booking, batch }), { status: 201 });
        }

        if (url.endsWith("/api/escalations") && method === "POST") {
          const esc = {
            id: `esc_${mockState.escalations.length + 1}`,
            customer_name: body.customer_name,
            message: body.message,
            reason: body.reason,
            source: body.source,
            status: "PENDING" as const,
            timestamp: new Date().toISOString(),
          };
          mockState.escalations.push(esc);
          return new Response(JSON.stringify(esc), { status: 201 });
        }

        if (url.includes("/api/escalations/") && url.endsWith("/resolve")) {
          const esc = mockState.escalations[0];
          esc.status = "RESOLVED";
          return new Response(JSON.stringify(esc), { status: 200 });
        }

        if (url.includes("/api/batches/") && method === "PATCH") {
          const batch = mockState.batches[0];
          if (body.max_capacity !== undefined) batch.max_capacity = body.max_capacity;
          if (body.status !== undefined) batch.status = body.status;
          return new Response(JSON.stringify(batch), { status: 200 });
        }

        if (url.endsWith("/api/rush-pause") && method === "POST") {
          const active = body.minutes > 0;
          mockState.rush_pause_active = active;
          mockState.rush_pause_until = active
            ? new Date(Date.now() + body.minutes * 60_000).toISOString()
            : null;
          return new Response(
            JSON.stringify({
              rush_pause_until: mockState.rush_pause_until,
              rush_pause_active: mockState.rush_pause_active,
            }),
            { status: 200 }
          );
        }

        if (url.endsWith("/api/reset") && method === "POST") {
          mockState = makeSeedState();
          return new Response(JSON.stringify({ message: "Reset", ...mockState }), {
            status: 200,
          });
        }

        return new Response(JSON.stringify({ error: "Not found" }), { status: 404 });
      })
    );
  });

  it("manages Gemini API Key in localStorage and shows AI Ready badge", async () => {
    render(<App />);
    await screen.findByText("Synced with OkGhumo");

    expect(screen.getByText("Add API Key")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Gemini API Key/i }));
    const input = await screen.findByLabelText(/Google AI Studio Key/i);
    fireEvent.change(input, { target: { value: "AIza-test-demo-key" } });
    fireEvent.click(screen.getByRole("button", { name: /Save Key/i }));

    expect(await screen.findByText("AI Ready")).toBeInTheDocument();
    expect(window.localStorage.getItem(GEMINI_API_KEY_STORAGE_KEY)).toBe(
      "AIza-test-demo-key"
    );
  });

  it("processes WhatsApp text with Gemini 2.5 Flash to auto-log booking", async () => {
    window.localStorage.setItem(GEMINI_API_KEY_STORAGE_KEY, "AIza-test-demo-key");
    render(<App />);
    await screen.findByText("Synced with OkGhumo");

    const input = screen.getByPlaceholderText(/Type or speak walk-in request/i);
    fireEvent.change(input, {
      target: { value: "Book 2 seats for Vikram 2 PM rafting cash paid" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Send message/i }));

    const table = await screen.findByRole("table");
    expect(within(table).getByText("Vikram")).toBeInTheDocument();
    expect(
      screen.getByText("Booked 2 seats for Vikram on the 2 PM rafting batch!")
    ).toBeInTheDocument();
  });

  it("raises Red Safety Escalation when Gemini returns escalation intent", async () => {
    window.localStorage.setItem(GEMINI_API_KEY_STORAGE_KEY, "AIza-test-demo-key");
    geminiReplyPayload = {
      intent: "escalation",
      reply: "Our camp manager will call you directly to check medical safety.",
      escalation: {
        customer_name: "Ananya",
        reason: "Heart condition safety check",
      },
    };

    render(<App />);
    await screen.findByText("Synced with OkGhumo");

    const input = screen.getByPlaceholderText(/Type or speak walk-in request/i);
    fireEvent.change(input, {
      target: { value: "Can Ananya with a heart condition do rafting?" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Send message/i }));

    expect(await screen.findByText("Ananya")).toBeInTheDocument();
    expect(screen.getByText("Heart condition safety check")).toBeInTheDocument();
  });

  it("keeps quick test buttons and Rush Pause 400 guardrail handling working", async () => {
    render(<App />);
    await screen.findByText("Synced with OkGhumo");

    fireEvent.click(screen.getByRole("button", { name: /Rush Pause \(30m\)/i }));
    expect(
      await screen.findByText("Rush Pause Active — Auto-bookings paused")
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Test Walk-In Booking/i }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Cannot book: Rush Pause is active."
      );
    });
  });

  it("handles Auto-Call transcript + Gemini reply and End Call", async () => {
    window.localStorage.setItem(GEMINI_API_KEY_STORAGE_KEY, "AIza-test-demo-key");
    geminiReplyPayload = {
      intent: "inquiry",
      reply: "Yes! 11 AM rafting has 6 seats left at ₹1,000 per person.",
    };

    render(<App />);
    await screen.findByText("Synced with OkGhumo");

    fireEvent.click(screen.getByRole("button", { name: /Customer Auto-Call/i }));
    const callerInput = screen.getByPlaceholderText(/Or type caller speech/i);
    fireEvent.change(callerInput, {
      target: { value: "Are seats available for 11 AM rafting?" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Send$/i }));

    expect(
      await screen.findByText("Yes! 11 AM rafting has 6 seats left at ₹1,000 per person.")
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /End Call/i }));
    expect(await screen.findByText("Auto-Call ended by operator.")).toBeInTheDocument();
  });
});
