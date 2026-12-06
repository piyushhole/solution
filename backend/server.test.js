const { describe, it, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { createApp } = require("./server");

describe("ENQORA Mock OkGhumo Backend", () => {
  let tmpDir;
  let dataPath;
  let server;
  let baseUrl;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "enqora-test-"));
    dataPath = path.join(tmpDir, "data.json");
    const app = createApp(dataPath);
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  afterEach(async () => {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("seeds data.json on startup and returns initial state via GET /api/state", async () => {
    assert.equal(fs.existsSync(dataPath), true);

    const res = await fetch(`${baseUrl}/api/state`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("access-control-allow-origin"), "*");

    const body = await res.json();
    assert.equal(body.rush_pause_until, null);
    assert.equal(body.rush_pause_active, false);
    assert.equal(body.batches.length, 3);
    assert.deepEqual(body.bookings, []);
    assert.deepEqual(body.escalations, []);
    assert.equal(body.batches[0].id, "batch_1");
    assert.equal(body.batches[0].booked_seats, 4);
  });

  it("creates a booking, updates booked_seats, auto-marks FULL, and persists to data.json", async () => {
    const res = await fetch(`${baseUrl}/api/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customer_name: "Aarav Sharma",
        batch_id: "batch_3",
        people: 4,
        payment_status: "PAID",
        source: "WhatsApp Voice",
      }),
    });

    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.booking.customer_name, "Aarav Sharma");
    assert.equal(body.booking.activity, "Bungee Jumping");
    assert.equal(body.booking.slot_time, "04:00 PM");
    assert.equal(body.booking.people, 4);
    assert.equal(body.booking.source, "WhatsApp Voice");
    assert.equal(body.batch.booked_seats, 5);
    assert.equal(body.batch.status, "FULL");

    const saved = JSON.parse(fs.readFileSync(dataPath, "utf8"));
    assert.equal(saved.bookings.length, 1);
    assert.equal(saved.batches[2].status, "FULL");
  });

  it("enforces Guardrail 3 (no overbooking) and Guardrail 2 (FULL/CLOSED rejection)", async () => {
    // batch_1 has max_capacity 10, booked_seats 4 -> 6 remaining
    const overbook = await fetch(`${baseUrl}/api/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customer_name: "Riya Verma",
        batch_id: "batch_1",
        people: 7,
        payment_status: "PENDING",
        source: "Auto Call",
      }),
    });
    assert.equal(overbook.status, 400);
    const overbookBody = await overbook.json();
    assert.match(overbookBody.error, /Not enough seats/i);

    // Close batch_2 and verify rejection
    const closeRes = await fetch(`${baseUrl}/api/batches/batch_2`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "CLOSED" }),
    });
    assert.equal(closeRes.status, 200);

    const closedBooking = await fetch(`${baseUrl}/api/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customer_name: "Riya Verma",
        batch_id: "batch_2",
        people: 1,
        payment_status: "PENDING",
        source: "Auto Call",
      }),
    });
    assert.equal(closedBooking.status, 400);
    const closedBody = await closedBooking.json();
    assert.match(closedBody.error, /CLOSED/i);
  });

  it("enforces Guardrail 1 (Rush Pause) and allows cancelling Rush Pause early", async () => {
    const pauseRes = await fetch(`${baseUrl}/api/rush-pause`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ minutes: 30 }),
    });
    assert.equal(pauseRes.status, 200);
    const pauseBody = await pauseRes.json();
    assert.equal(pauseBody.rush_pause_active, true);
    assert.ok(pauseBody.rush_pause_until);

    const blockedRes = await fetch(`${baseUrl}/api/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customer_name: "Kabir",
        batch_id: "batch_1",
        people: 2,
        payment_status: "PAID",
        source: "WhatsApp Voice",
      }),
    });
    assert.equal(blockedRes.status, 400);
    const blockedBody = await blockedRes.json();
    assert.match(blockedBody.error, /paused/i);

    // Cancel Rush Pause early
    const unpauseRes = await fetch(`${baseUrl}/api/rush-pause`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ minutes: 0 }),
    });
    assert.equal(unpauseRes.status, 200);
    const unpauseBody = await unpauseRes.json();
    assert.equal(unpauseBody.rush_pause_until, null);
    assert.equal(unpauseBody.rush_pause_active, false);

    // Booking now succeeds
    const okRes = await fetch(`${baseUrl}/api/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customer_name: "Kabir",
        batch_id: "batch_1",
        people: 2,
        payment_status: "PAID",
        source: "WhatsApp Voice",
      }),
    });
    assert.equal(okRes.status, 201);
  });

  it("creates and resolves safety escalations", async () => {
    const createRes = await fetch(`${baseUrl}/api/escalations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customer_name: "Meera",
        message: "Guest mentioned severe heart condition before bungee jump",
        reason: "Medical safety check required",
        source: "Auto Call",
      }),
    });
    assert.equal(createRes.status, 201);
    const esc = await createRes.json();
    assert.equal(esc.status, "PENDING");
    assert.ok(esc.id);

    const resolveRes = await fetch(`${baseUrl}/api/escalations/${esc.id}/resolve`, {
      method: "PATCH",
    });
    assert.equal(resolveRes.status, 200);
    const resolved = await resolveRes.json();
    assert.equal(resolved.status, "RESOLVED");
  });

  it("updates batch settings and resets state cleanly via POST /api/reset", async () => {
    const patchRes = await fetch(`${baseUrl}/api/batches/batch_1`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ max_capacity: 12, cutoff_minutes: 15 }),
    });
    assert.equal(patchRes.status, 200);
    const updatedBatch = await patchRes.json();
    assert.equal(updatedBatch.max_capacity, 12);
    assert.equal(updatedBatch.cutoff_minutes, 15);

    const resetRes = await fetch(`${baseUrl}/api/reset`, { method: "POST" });
    assert.equal(resetRes.status, 200);
    const resetBody = await resetRes.json();
    assert.equal(resetBody.batches[0].max_capacity, 10);
    assert.equal(resetBody.batches[0].cutoff_minutes, 20);
    assert.equal(resetBody.bookings.length, 0);
  });

  it("handles Twilio POST /whatsapp booking with Gemini fallback models and returns TwiML", async () => {
    const originalFetch = globalThis.fetch;
    const originalKey = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = "test-gemini-key";

    const geminiModelsTried = [];
    globalThis.fetch = async (url, options) => {
      const target = String(url);
      if (target.includes("generativelanguage.googleapis.com")) {
        geminiModelsTried.push(target);
        if (geminiModelsTried.length === 1) {
          return new Response(
            JSON.stringify({ error: { message: "Unavailable" } }),
            { status: 503 }
          );
        }
        if (geminiModelsTried.length === 2) {
          return new Response(
            JSON.stringify({ error: { message: "High demand" } }),
            { status: 429 }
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
                        intent: "booking",
                        reply: "Confirmed 2 seats for Aman in 2 PM Rafting & Snacks!",
                        booking: {
                          customer_name: "Aman",
                          batch_id: "batch_2",
                          people: 2,
                          payment_status: "Pay at Counter",
                        },
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 }
        );
      }
      return originalFetch(url, options);
    };

    try {
      const res = await originalFetch(`${baseUrl}/whatsapp`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          From: "whatsapp:+919999999999",
          Body: "Book 2 seats for Aman in 2pm rafting",
        }).toString(),
      });

      assert.equal(res.status, 200);
      assert.match(res.headers.get("content-type") || "", /text\/xml/i);
      const xml = await res.text();
      assert.match(xml, /16km River Rafting \(02:00 PM\) — 2 seat\(s\) reserved for ₹2000/);
      assert.match(xml, /Complete payment to confirm your seats: http:\/\/127\.0\.0\.1:\d+\/pay\/ENQ-\d{4}/);

      assert.equal(geminiModelsTried.length, 3);
      assert.match(geminiModelsTried[0], /gemini-3\.5-flash-lite/);
      assert.match(geminiModelsTried[1], /gemini-3\.8-flash/);
      assert.match(geminiModelsTried[2], /gemini-3\.1-flash-lite/);

      const saved = JSON.parse(fs.readFileSync(dataPath, "utf8"));
      assert.equal(saved.bookings.length, 1);
      assert.equal(saved.bookings[0].customer_name, "Aman");
      assert.equal(saved.bookings[0].source, "WhatsApp");
      assert.equal(saved.bookings[0].status, "PENDING_PAYMENT");
      assert.equal(saved.bookings[0].amount, 2000);
      assert.ok(saved.bookings[0].expiresAt);
      // Seats MUST NOT be deducted before payment completes
      assert.equal(saved.batches[1].booked_seats, 2);
    } finally {
      globalThis.fetch = originalFetch;
      if (originalKey === undefined) {
        delete process.env.GEMINI_API_KEY;
      } else {
        process.env.GEMINI_API_KEY = originalKey;
      }
    }
  });

  it("handles Twilio POST /whatsapp escalation and Rush Pause guardrail", async () => {
    const originalFetch = globalThis.fetch;
    const originalKey = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = "test-gemini-key";

    let nextIntent = "escalation";
    globalThis.fetch = async (url, options) => {
      const target = String(url);
      if (target.includes("generativelanguage.googleapis.com")) {
        const decision =
          nextIntent === "escalation"
            ? {
                intent: "escalation",
                reply: "Camp manager will call you directly about medical safety.",
                escalation: {
                  customer_name: "Sonia",
                  reason: "Heart condition check",
                },
              }
            : {
                intent: "booking",
                reply: "Booked!",
                booking: {
                  customer_name: "Sonia",
                  batch_id: "batch_1",
                  people: 2,
                  payment_status: "Pay at Counter",
                },
              };
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: JSON.stringify(decision) }] } }],
          }),
          { status: 200 }
        );
      }
      return originalFetch(url, options);
    };

    try {
      const escRes = await originalFetch(`${baseUrl}/whatsapp`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          From: "whatsapp:+918888888888",
          Body: "Can my dad with a heart condition do rafting?",
        }).toString(),
      });

      assert.equal(escRes.status, 200);
      const escXml = await escRes.text();
      assert.match(escXml, /Camp manager will call you directly/);

      let saved = JSON.parse(fs.readFileSync(dataPath, "utf8"));
      assert.equal(saved.escalations.length, 1);
      assert.equal(saved.escalations[0].status, "PENDING");
      assert.equal(saved.escalations[0].source, "WhatsApp");

      // Activate Rush Pause and ensure WhatsApp booking respects guardrail
      await originalFetch(`${baseUrl}/api/rush-pause`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ minutes: 30 }),
      });

      nextIntent = "booking";
      const pausedRes = await originalFetch(`${baseUrl}/whatsapp`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          From: "whatsapp:+918888888888",
          Body: "Book 2 seats 11 AM rafting",
        }).toString(),
      });

      assert.equal(pausedRes.status, 200);
      const pausedXml = await pausedRes.text();
      assert.match(pausedXml, /Bookings are currently paused due to Rush Mode/);

      saved = JSON.parse(fs.readFileSync(dataPath, "utf8"));
      assert.equal(saved.bookings.length, 0);
    } finally {
      globalThis.fetch = originalFetch;
      if (originalKey === undefined) {
        delete process.env.GEMINI_API_KEY;
      } else {
        process.env.GEMINI_API_KEY = originalKey;
      }
    }
  });

  it("serves built frontend index.html on GET / and returns 404 JSON for unknown /api/* routes", async () => {
    const distIndex = path.join(__dirname, "..", "frontend", "dist", "index.html");
    assert.equal(fs.existsSync(distIndex), true);

    const homeRes = await fetch(`${baseUrl}/`);
    assert.equal(homeRes.status, 200);
    assert.match(homeRes.headers.get("content-type") || "", /text\/html/i);
    const html = await homeRes.text();
    assert.match(html, /ENQORA/i);

    const payRouteRes = await fetch(`${baseUrl}/pay/ENQ-1234`);
    assert.equal(payRouteRes.status, 200);
    assert.match(payRouteRes.headers.get("content-type") || "", /text\/html/i);

    const apiMissingRes = await fetch(`${baseUrl}/api/does-not-exist`);
    assert.equal(apiMissingRes.status, 404);
    const body = await apiMissingRes.json();
    assert.equal(body.error, "Endpoint not found.");
  });

  it("exposes GET /api/health and POST /api/ai/process using server GEMINI_API_KEY and fallback models", async () => {
    const originalFetch = globalThis.fetch;
    const originalKey = process.env.GEMINI_API_KEY;

    try {
      delete process.env.GEMINI_API_KEY;
      const healthOff = await originalFetch(`${baseUrl}/api/health`);
      assert.equal(healthOff.status, 200);
      assert.deepEqual(await healthOff.json(), { ok: true, ai_ready: false });

      const unconfigured = await originalFetch(`${baseUrl}/api/ai/process`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: "Book 2 seats 2pm rafting",
          source: "WhatsApp Voice",
        }),
      });
      assert.equal(unconfigured.status, 503);

      process.env.GEMINI_API_KEY = "server-secret-key";
      const healthOn = await originalFetch(`${baseUrl}/api/health`);
      assert.equal(healthOn.status, 200);
      assert.deepEqual(await healthOn.json(), { ok: true, ai_ready: true });

      const triedModels = [];
      globalThis.fetch = async (url, options) => {
        const target = String(url);
        if (target.includes("generativelanguage.googleapis.com")) {
          triedModels.push(target);
          if (triedModels.length === 1) {
            return new Response(
              JSON.stringify({ error: { message: "Overloaded" } }),
              { status: 503 }
            );
          }
          if (triedModels.length === 2) {
            return new Response(
              JSON.stringify({ error: { message: "Rate limit" } }),
              { status: 429 }
            );
          }
          if (triedModels.length === 3) {
            return new Response(
              JSON.stringify({ error: { message: "High demand" } }),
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
                          intent: "booking",
                          reply: "Booked 2 seats for Neha in 2 PM Rafting!",
                          booking: {
                            customer_name: "Neha",
                            batch_id: "batch_2",
                            people: 2,
                            payment_status: "Cash Paid",
                          },
                        }),
                      },
                    ],
                  },
                },
              ],
            }),
            { status: 200 }
          );
        }
        return originalFetch(url, options);
      };

      const aiRes = await originalFetch(`${baseUrl}/api/ai/process`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: "Book 2 seats for Neha 2 PM rafting cash paid",
          source: "WhatsApp Voice",
        }),
      });
      assert.equal(aiRes.status, 200);
      const decision = await aiRes.json();
      assert.equal(decision.intent, "booking");
      assert.equal(decision.booking.customer_name, "Neha");
      assert.ok(decision.pending_booking);
      assert.equal(decision.pending_booking.status, "PENDING_PAYMENT");
      assert.equal(decision.pending_booking.amount, 2000);
      assert.match(decision.pending_booking.bookingId, /^ENQ-\d{4}$/);
      assert.equal(triedModels.length, 4);
      assert.match(triedModels[0], /gemini-3\.5-flash-lite/);
      assert.match(triedModels[1], /gemini-3\.8-flash/);
      assert.match(triedModels[2], /gemini-3\.1-flash-lite/);
      assert.match(triedModels[3], /gemini-4-hydrogen/);

      // Unpaid booking MUST NOT reduce available seats
      let saved = JSON.parse(fs.readFileSync(dataPath, "utf8"));
      assert.equal(saved.batches[1].booked_seats, 2);

      // Pay booking -> confirms, records UTR + PAID (UPI), and deducts seats
      const bookingId = decision.pending_booking.bookingId;
      const payRes = await originalFetch(`${baseUrl}/api/bookings/${bookingId}/pay`, {
        method: "POST",
      });
      assert.equal(payRes.status, 200);
      const payBody = await payRes.json();
      assert.equal(payBody.booking.status, "CONFIRMED");
      assert.equal(payBody.booking.paymentStatus, "PAID (UPI)");
      assert.match(payBody.booking.utr, /^UTR\d+/);
      assert.equal(payBody.batch.booked_seats, 4);
      assert.equal(payBody.already_confirmed, false);

      // Idempotent double-pay MUST NOT deduct seats twice
      const doublePayRes = await originalFetch(`${baseUrl}/api/bookings/${bookingId}/pay`, {
        method: "POST",
      });
      assert.equal(doublePayRes.status, 200);
      const doublePayBody = await doublePayRes.json();
      assert.equal(doublePayBody.already_confirmed, true);
      assert.equal(doublePayBody.batch.booked_seats, 4);

      // Create another pending booking and cancel it without affecting seat counts
      const aiRes2 = await originalFetch(`${baseUrl}/api/ai/process`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: "Book 1 seat for Neha 2 PM rafting",
          source: "WhatsApp Voice",
        }),
      });
      const decision2 = await aiRes2.json();
      const cancelRes = await originalFetch(
        `${baseUrl}/api/bookings/${decision2.pending_booking.bookingId}/cancel`,
        { method: "POST" }
      );
      assert.equal(cancelRes.status, 200);
      const cancelBody = await cancelRes.json();
      assert.equal(cancelBody.booking.status, "CANCELLED");

      saved = JSON.parse(fs.readFileSync(dataPath, "utf8"));
      assert.equal(saved.batches[1].booked_seats, 4);
    } finally {
      globalThis.fetch = originalFetch;
      if (originalKey === undefined) {
        delete process.env.GEMINI_API_KEY;
      } else {
        process.env.GEMINI_API_KEY = originalKey;
      }
    }
  });

  it("handles normal booking, discount roast, and hold-without-paying inputs with valid JSON and zero unpaid seat deduction", async () => {
    const originalFetch = globalThis.fetch;
    const originalKey = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = "test-gemini-key";

    let capturedSystemPrompt = "";
    globalThis.fetch = async (url, options) => {
      const target = String(url);
      if (target.includes("generativelanguage.googleapis.com")) {
        const reqBody = JSON.parse(String(options.body));
        capturedSystemPrompt = reqBody.systemInstruction.parts[0].text;
        const userMsg = reqBody.contents[0].parts[0].text;

        let decision;
        if (userMsg.includes("discount")) {
          decision = {
            intent: "inquiry",
            reply:
              "Gravity doesn't give discounts, bro — 4 PM Bungee is ₹3,500 flat. Pay via UPI if you're actually jumping.",
          };
        } else if (userMsg.includes("without paying")) {
          decision = {
            intent: "inquiry",
            reply:
              "The Ganga doesn't accept 'I'll pay later', chief. 11 AM Rafting is ₹1,000/seat — pay via UPI and your seats lock immediately.",
          };
        } else {
          decision = {
            intent: "booking",
            reply:
              "2 seats for 2 PM rafting? Done. Just remember the river doesn't accept 'I'll pay later' either.",
            booking: {
              customer_name: "Rohan",
              batch_id: "batch_2",
              people: 2,
            },
          };
        }

        return new Response(
          JSON.stringify({
            candidates: [
              { content: { parts: [{ text: JSON.stringify(decision) }] } },
            ],
          }),
          { status: 200 }
        );
      }
      return originalFetch(url, options);
    };

    try {
      // 1. Normal booking
      const bookRes = await originalFetch(`${baseUrl}/api/ai/process`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: "Book 2 seats for 2 PM rafting for Rohan",
          source: "WhatsApp Voice",
        }),
      });
      assert.equal(bookRes.status, 200);
      const bookBody = await bookRes.json();
      assert.equal(bookBody.intent, "booking");
      assert.match(bookBody.reply, /16km River Rafting/);
      assert.match(bookBody.reply, /02:00 PM/);
      assert.match(bookBody.reply, /₹2,000/);
      assert.equal(bookBody.pending_booking.status, "PENDING_PAYMENT");
      assert.match(capturedSystemPrompt, /playfully savage/i);

      // 2. Discount request
      const discountRes = await originalFetch(`${baseUrl}/api/ai/process`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: "Bhai 4 PM bungee pe discount milega kya?",
          source: "WhatsApp Voice",
        }),
      });
      assert.equal(discountRes.status, 200);
      const discountBody = await discountRes.json();
      assert.equal(discountBody.intent, "inquiry");
      assert.match(discountBody.reply, /₹3,500/);

      // 3. Hold without paying
      const holdRes = await originalFetch(`${baseUrl}/api/ai/process`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: "Hold 2 seats for 11 AM rafting without paying",
          source: "Auto Call",
        }),
      });
      assert.equal(holdRes.status, 200);
      const holdBody = await holdRes.json();
      assert.equal(holdBody.intent, "inquiry");
      assert.match(holdBody.reply, /UPI/);

      // Confirm zero unpaid seats were deducted across all 3 requests
      const saved = JSON.parse(fs.readFileSync(dataPath, "utf8"));
      assert.equal(saved.batches[0].booked_seats, 4);
      assert.equal(saved.batches[1].booked_seats, 2);
      assert.equal(saved.batches[2].booked_seats, 1);
    } finally {
      globalThis.fetch = originalFetch;
      if (originalKey === undefined) {
        delete process.env.GEMINI_API_KEY;
      } else {
        process.env.GEMINI_API_KEY = originalKey;
      }
    }
  });
});
