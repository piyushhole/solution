import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import type { Booking, EnqoraState } from "./types";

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

describe("ENQORA Customer Booking Concierge (Payment-First)", () => {
  let mockState: EnqoraState;

  beforeEach(() => {
    mockState = makeSeedState();
    Element.prototype.scrollIntoView = vi.fn();
    window.history.replaceState(null, "", "/");

    vi.restoreAllMocks();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method || "GET";
        const body = init?.body ? JSON.parse(String(init.body)) : null;

        if (url.endsWith("/api/health") && method === "GET") {
          return new Response(JSON.stringify({ ok: true, ai_ready: true }), {
            status: 200,
          });
        }

        if (url.endsWith("/api/state") && method === "GET") {
          return new Response(JSON.stringify(mockState), { status: 200 });
        }

        if (url.endsWith("/api/ai/process") && method === "POST") {
          const pending: Booking = {
            id: "ENQ-4821",
            bookingId: "ENQ-4821",
            customer_name: "Vikram",
            batch_id: "batch_2",
            activity: "16km River Rafting",
            slot_time: "02:00 PM",
            people: 2,
            price_per_seat: 1000,
            amount: 2000,
            status: "PENDING_PAYMENT",
            paymentStatus: "AWAITING_PAYMENT",
            payment_status: "AWAITING_PAYMENT",
            utr: null,
            source: body.source || "WhatsApp Voice",
            timestamp: new Date().toISOString(),
            expiresAt: new Date(Date.now() + 600_000).toISOString(),
          };
          mockState.bookings.push(pending);
          // Notice: booked_seats on batch_2 stays at 2 until /pay is called!
          return new Response(
            JSON.stringify({
              intent: "booking",
              reply: "Reserved 2 seats in 2 PM Rafting! Complete UPI payment to confirm.",
              pending_booking: pending,
            }),
            { status: 200 }
          );
        }

        const payMatch = url.match(/\/api\/bookings\/([^/]+)\/pay$/);
        if (payMatch && method === "POST") {
          const id = decodeURIComponent(payMatch[1]);
          const booking = mockState.bookings.find(
            (b) => b.bookingId === id || b.id === id
          )!;
          const batch = mockState.batches.find((b) => b.id === booking.batch_id)!;
          if (booking.status !== "CONFIRMED") {
            batch.booked_seats += booking.people;
            booking.status = "CONFIRMED";
            booking.paymentStatus = "PAID (UPI)";
            booking.payment_status = "PAID (UPI)";
            booking.utr = "UTR99887766";
          }
          return new Response(
            JSON.stringify({ booking, batch, already_confirmed: false }),
            { status: 200 }
          );
        }

        const cancelMatch = url.match(/\/api\/bookings\/([^/]+)\/cancel$/);
        if (cancelMatch && method === "POST") {
          const id = decodeURIComponent(cancelMatch[1]);
          const booking = mockState.bookings.find(
            (b) => b.bookingId === id || b.id === id
          )!;
          booking.status = "CANCELLED";
          booking.paymentStatus = "CANCELLED";
          booking.payment_status = "CANCELLED";
          return new Response(JSON.stringify({ booking }), { status: 200 });
        }

        const getBookingMatch = url.match(/\/api\/bookings\/([^/]+)$/);
        if (getBookingMatch && method === "GET") {
          const id = decodeURIComponent(getBookingMatch[1]);
          const booking = mockState.bookings.find(
            (b) => b.bookingId === id || b.id === id
          );
          if (!booking) {
            return new Response(JSON.stringify({ error: "Not found" }), { status: 404 });
          }
          return new Response(JSON.stringify(booking), { status: 200 });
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

  it("shows customer concierge UI without staff-only controls", async () => {
    render(<App />);
    expect(await screen.findByText("Synced with OkGhumo")).toBeInTheDocument();
    expect(screen.getByText("Live Rishikesh Adventure Slots")).toBeInTheDocument();
    expect(screen.getByText("My Confirmed Bookings")).toBeInTheDocument();

    expect(screen.queryByText(/Rush Pause/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Red Safety Escalation/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Close Slot/i)).not.toBeInTheDocument();
  });

  it("pre-fills chat when clicking Book Now on a slot card", async () => {
    render(<App />);
    await screen.findByText("Live Rishikesh Adventure Slots");

    const bookButtons = screen.getAllByRole("button", { name: /Book Now/i });
    fireEvent.click(bookButtons[0]);

    const input = screen.getByPlaceholderText(/Ask or book/i) as HTMLInputElement;
    expect(input.value).toBe("Book 2 seats for 11:00 AM 16km River Rafting");
  });

  it("does not deduct seats on PENDING_PAYMENT, confirms + deducts seats only after UPI payment", async () => {
    render(<App />);
    await screen.findByText("Live Rishikesh Adventure Slots");

    // batch_2 starts with 6 seats left (2/8 booked) and batch_1 has 6 seats left (4/10 booked)
    expect(screen.getByText("2/8 booked")).toBeInTheDocument();

    const input = screen.getByPlaceholderText(/Ask or book/i);
    fireEvent.change(input, {
      target: { value: "Book 2 seats for Vikram in 2 PM rafting" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Send message/i }));

    // Interactive Payment Card appears in chat
    expect(await screen.findByText("Awaiting Payment")).toBeInTheDocument();
    const payButtons = screen.getAllByRole("button", { name: /Pay ₹2,000 via UPI/i });
    expect(payButtons.length).toBeGreaterThan(0);

    // Seats MUST NOT be deducted before paying
    expect(screen.getByText("2/8 booked")).toBeInTheDocument();

    // Open Razorpay-style UPI Checkout Modal
    fireEvent.click(payButtons[0]);
    expect(await screen.findByText("Complete UPI Payment")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "GPay" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "PhonePe" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Paytm" })).toBeInTheDocument();

    // Complete payment
    fireEvent.click(screen.getByRole("button", { name: /Complete Payment \(Demo\)/i }));

    // Modal, chat card & dashboard reflect Confirmed E-Ticket + UTR + deducted seats (4/8 booked)
    const utrMatches = await screen.findAllByText("UTR99887766");
    expect(utrMatches.length).toBeGreaterThanOrEqual(3);
    await waitFor(() => {
      expect(screen.getByText("4/8 booked")).toBeInTheDocument();
    });
    expect(screen.getByText("1 Confirmed")).toBeInTheDocument();
  });

  it("opens UPI Checkout Modal directly on /pay/:bookingId route and supports Cancel without deducting seats", async () => {
    mockState.bookings.push({
      id: "ENQ-7777",
      bookingId: "ENQ-7777",
      customer_name: "Priya",
      batch_id: "batch_3",
      activity: "Bungee Jumping",
      slot_time: "04:00 PM",
      people: 1,
      price_per_seat: 3500,
      amount: 3500,
      status: "PENDING_PAYMENT",
      paymentStatus: "AWAITING_PAYMENT",
      payment_status: "AWAITING_PAYMENT",
      utr: null,
      source: "WhatsApp",
      timestamp: new Date().toISOString(),
    });
    window.history.replaceState(null, "", "/pay/ENQ-7777");

    render(<App />);

    expect(await screen.findByText("Complete UPI Payment")).toBeInTheDocument();
    expect(screen.getByText("1/5 booked")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Cancel$/i }));
    await waitFor(() => {
      expect(screen.queryByText("Complete UPI Payment")).not.toBeInTheDocument();
    });
    expect(screen.getByText("1/5 booked")).toBeInTheDocument();
  });
});
