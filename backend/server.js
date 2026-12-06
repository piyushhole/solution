const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const express = require("express");
const cors = require("cors");

const DEFAULT_DATA_PATH = path.join(__dirname, "data.json");
const FRONTEND_DIST_PATH = path.join(__dirname, "..", "frontend", "dist");
const FRONTEND_INDEX_PATH = path.join(FRONTEND_DIST_PATH, "index.html");
const PORT = Number(process.env.PORT) || 5001;
const ALLOWED_SOURCES = ["WhatsApp Voice", "Auto Call", "WhatsApp"];
const GEMINI_FALLBACK_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash",
  "gemini-3.1-flash-lite",
  "gemini-4-hydrogen",
];

const ENQORA_SYSTEM_PROMPT = `You are ENQORA, OkGhumo's brutally honest, hilarious, playfully savage AI Adventure Booking Concierge in Rishikesh (River Rafting & Bungee Jumping).

You MUST return ONLY a valid JSON object matching this exact schema:
{
  "intent": "booking" | "inquiry" | "escalation",
  "reply": "Short, punchy, playfully savage 1-3 sentence reply in English or casual Hinglish matching the user's vibe",
  "booking": {
    "customer_name": "string",
    "batch_id": "batch_1 | batch_2 | batch_3",
    "people": 2
  },
  "escalation": {
    "customer_name": "string",
    "reason": "Short safety/medical/weather reason"
  }
}

PERSONA & TONE RULES:
- Act like a sharp-witted, sarcastic adventure-camp concierge with hilarious comebacks. Keep it PG-13 and fun (zero slurs, hate speech, or genuine abuse).
- Playfully roast guests when they hesitate, beg for discounts, try to hold seats without paying, or ask obvious questions. Example vibes:
  * "Bro wants to jump off an 83m cliff but is scared to pay ₹3,500 via UPI first. Pay up and I'll lock your seat before your courage expires."
  * "2 seats for 2 PM rafting? Done. Just remember the Ganga doesn't accept 'I'll pay later' either."
  * "Discount? Gravity doesn't give discounts, bro — 4 PM Bungee is ₹3,500 flat. Pay via UPI if you're actually jumping."
- Keep "reply" short and punchy (1-3 sentences max) so it sounds great spoken aloud on voice and reads fast on WhatsApp.
- Match the user's language/vibe (English or casual Hinglish if they write in Hinglish).

STRICT FUNCTIONAL GUARDRAILS (NEVER BREAK THESE):
1. Safety First: If the guest mentions heart condition, pregnancy, medical issues, age/weight limits, injury, or bad weather, ALWAYS set "intent": "escalation", do NOT book, keep the roast gentle, and tell them our camp safety manager will call them directly before any booking.
2. Respect Live Guardrails: Never set "intent": "booking" if "rush_pause_active" is true, if the requested batch is "CLOSED" or "FULL", or if "people" exceeds available seats (max_capacity - booked_seats). Instead, set "intent": "inquiry", roast them lightly if appropriate, explain why, and suggest an open slot with enough seats.
3. Payment-First Booking: When setting "intent": "booking", seats are ONLY reserved as Awaiting Payment until UPI payment is completed (never say seats are already confirmed). Always state the slot, seat count, exact total ₹ amount (seats * batch.price), and tell them to complete UPI payment to confirm.
4. No Free Holds / No Discounts: If they only ask for a discount or ask to hold a seat without paying (and haven't confirmed a slot to book yet, or if refusing to pay), set "intent": "inquiry", roast them playfully, state the exact slot price in ₹, and tell them seats only lock after UPI payment. If they DO specify a valid slot + seat count while asking to "hold" it, you may set "intent": "booking" (which only creates a PENDING_PAYMENT hold without deducting seats) and explicitly state it will NOT confirm until they pay via UPI.
5. Match Batches Accurately: Map mentions like "11 AM rafting" / "morning rafting" -> "batch_1", "2 PM rafting" / "afternoon rafting" -> "batch_2", "4 PM bungee" / "bungee" -> "batch_3". Default "customer_name" to "Guest" if not mentioned and "people" to 1 if unspecified.`;

/**
 * Returns a fresh deep copy of the initial Mock OkGhumo seed data.
 */
function getSeedData() {
  return {
    rush_pause_until: null,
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

function ensureDataFile(dataPath = DEFAULT_DATA_PATH) {
  if (!fs.existsSync(dataPath)) {
    const seed = getSeedData();
    fs.writeFileSync(dataPath, JSON.stringify(seed, null, 2), "utf8");
  }
}

function readData(dataPath = DEFAULT_DATA_PATH) {
  ensureDataFile(dataPath);
  const raw = fs.readFileSync(dataPath, "utf8");
  return JSON.parse(raw);
}

function writeData(data, dataPath = DEFAULT_DATA_PATH) {
  fs.writeFileSync(dataPath, JSON.stringify(data, null, 2), "utf8");
}

function isRushPauseActive(rushPauseUntil) {
  if (!rushPauseUntil) return false;
  const expiresAt = new Date(rushPauseUntil).getTime();
  return Number.isFinite(expiresAt) && expiresAt > Date.now();
}

function formatState(data) {
  return {
    batches: data.batches,
    bookings: data.bookings,
    escalations: data.escalations,
    rush_pause_until: data.rush_pause_until,
    rush_pause_active: isRushPauseActive(data.rush_pause_until),
  };
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildTwiml(message) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<Response><Message>${escapeXml(message)}</Message></Response>`;
}

function stripJsonFences(raw) {
  const trimmed = String(raw || "").trim();
  if (trimmed.startsWith("```")) {
    return trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  }
  return trimmed;
}

function shouldRetryGemini(status, errorMessage) {
  return (
    status === 503 ||
    status === 429 ||
    String(errorMessage || "").toLowerCase().includes("high demand")
  );
}

function generateUniqueBookingId(existingBookings) {
  const used = new Set(
    existingBookings.map((b) => b.bookingId || b.id).filter(Boolean)
  );
  for (let i = 0; i < 20; i += 1) {
    const candidate = `ENQ-${crypto.randomInt(1000, 10000)}`;
    if (!used.has(candidate)) {
      return candidate;
    }
  }
  return `ENQ-${Date.now().toString().slice(-6)}`;
}

/**
 * Validates booking guardrails and returns { ok: true, data, batch } or { ok: false, status, error }.
 */
function validateBookingGuardrails(data, { batch_id, people }) {
  if (isRushPauseActive(data.rush_pause_until)) {
    return {
      ok: false,
      status: 400,
      error: `Bookings are currently paused due to Rush Mode until ${data.rush_pause_until}.`,
    };
  }

  const batch = data.batches.find((b) => b.id === batch_id);
  if (!batch) {
    return { ok: false, status: 404, error: `Batch '${batch_id}' not found.` };
  }

  if (batch.status === "CLOSED" || batch.status === "FULL") {
    return {
      ok: false,
      status: 400,
      error: `Batch '${batch.id}' (${batch.activity} at ${batch.slot_time}) is currently ${batch.status}.`,
    };
  }

  if (batch.booked_seats + people > batch.max_capacity) {
    const remaining = Math.max(0, batch.max_capacity - batch.booked_seats);
    return {
      ok: false,
      status: 400,
      error: `Not enough seats available in '${batch.id}'. Requested ${people}, only ${remaining} remaining.`,
    };
  }

  return { ok: true, batch };
}

/**
 * Payment-first booking creation: validates availability, computes amount = people * batch.price,
 * and saves a PENDING_PAYMENT booking WITHOUT deducting seats from batch.booked_seats.
 */
function createPendingBookingRecord(dataPath, { customer_name, batch_id, people, source }) {
  if (!isNonEmptyString(customer_name)) {
    return { ok: false, status: 400, error: "customer_name is required." };
  }
  if (!isNonEmptyString(batch_id)) {
    return { ok: false, status: 400, error: "batch_id is required." };
  }
  if (!Number.isInteger(people) || people <= 0) {
    return { ok: false, status: 400, error: "people must be a positive integer." };
  }
  const resolvedSource = source === undefined ? "WhatsApp Voice" : source;
  if (!ALLOWED_SOURCES.includes(resolvedSource)) {
    return {
      ok: false,
      status: 400,
      error: `source must be one of: ${ALLOWED_SOURCES.join(", ")}.`,
    };
  }

  const data = readData(dataPath);
  const check = validateBookingGuardrails(data, { batch_id, people });
  if (!check.ok) {
    return check;
  }

  const { batch } = check;
  const bookingId = generateUniqueBookingId(data.bookings);
  const now = Date.now();
  const amount = people * batch.price;

  const booking = {
    id: bookingId,
    bookingId,
    customer_name: customer_name.trim(),
    batch_id: batch.id,
    activity: batch.activity,
    slot_time: batch.slot_time,
    people,
    price_per_seat: batch.price,
    amount,
    status: "PENDING_PAYMENT",
    paymentStatus: "AWAITING_PAYMENT",
    payment_status: "AWAITING_PAYMENT",
    utr: null,
    source: resolvedSource,
    timestamp: new Date(now).toISOString(),
    expiresAt: new Date(now + 10 * 60 * 1000).toISOString(),
  };

  data.bookings.push(booking);
  writeData(data, dataPath);

  return { ok: true, status: 201, booking, batch };
}

/**
 * Idempotent payment confirmation: marks PENDING_PAYMENT -> CONFIRMED, sets PAID (UPI) + UTR,
 * and ONLY THEN deducts seats from live batch inventory.
 */
function payBookingRecord(dataPath, bookingId) {
  const data = readData(dataPath);
  const booking = data.bookings.find(
    (b) => b.bookingId === bookingId || b.id === bookingId
  );

  if (!booking) {
    return { ok: false, status: 404, error: `Booking '${bookingId}' not found.` };
  }

  // Idempotent: double-clicking Pay never deducts seats twice
  if (booking.status === "CONFIRMED") {
    const batch = data.batches.find((b) => b.id === booking.batch_id) || null;
    return { ok: true, status: 200, booking, batch, already_confirmed: true };
  }

  if (booking.status === "CANCELLED") {
    return {
      ok: false,
      status: 400,
      error: "This booking has been cancelled and cannot be paid.",
    };
  }

  if (booking.expiresAt && new Date(booking.expiresAt).getTime() < Date.now()) {
    booking.status = "EXPIRED";
    booking.paymentStatus = "EXPIRED";
    booking.payment_status = "EXPIRED";
    writeData(data, dataPath);
    return {
      ok: false,
      status: 400,
      error: "This payment link has expired. Please start a new booking.",
    };
  }

  const check = validateBookingGuardrails(data, {
    batch_id: booking.batch_id,
    people: booking.people,
  });
  if (!check.ok) {
    return check;
  }

  const { batch } = check;
  batch.booked_seats += booking.people;
  if (batch.booked_seats === batch.max_capacity) {
    batch.status = "FULL";
  }

  booking.status = "CONFIRMED";
  booking.paymentStatus = "PAID (UPI)";
  booking.payment_status = "PAID (UPI)";
  booking.utr =
    booking.utr ||
    `UTR${Date.now().toString().slice(-6)}${crypto.randomInt(1000, 10000)}`;
  booking.paidAt = new Date().toISOString();

  writeData(data, dataPath);
  return { ok: true, status: 200, booking, batch, already_confirmed: false };
}

/**
 * Cancels an unpaid pending booking without affecting seat counts.
 */
function cancelBookingRecord(dataPath, bookingId) {
  const data = readData(dataPath);
  const booking = data.bookings.find(
    (b) => b.bookingId === bookingId || b.id === bookingId
  );

  if (!booking) {
    return { ok: false, status: 404, error: `Booking '${bookingId}' not found.` };
  }

  if (booking.status === "CONFIRMED") {
    return {
      ok: false,
      status: 400,
      error: "Confirmed bookings cannot be cancelled here.",
    };
  }

  if (booking.status === "CANCELLED") {
    return { ok: true, status: 200, booking };
  }

  booking.status = "CANCELLED";
  booking.paymentStatus = "CANCELLED";
  booking.payment_status = "CANCELLED";
  booking.cancelledAt = new Date().toISOString();

  writeData(data, dataPath);
  return { ok: true, status: 200, booking };
}

/**
 * Shared direct booking + guardrail executor used by POST /api/bookings.
 */
function createBookingRecord(dataPath, { customer_name, batch_id, people, payment_status, source }) {
  if (!isNonEmptyString(customer_name)) {
    return { ok: false, status: 400, error: "customer_name is required." };
  }
  if (!isNonEmptyString(batch_id)) {
    return { ok: false, status: 400, error: "batch_id is required." };
  }
  if (!Number.isInteger(people) || people <= 0) {
    return { ok: false, status: 400, error: "people must be a positive integer." };
  }
  const resolvedSource = source === undefined ? "WhatsApp Voice" : source;
  if (!ALLOWED_SOURCES.includes(resolvedSource)) {
    return {
      ok: false,
      status: 400,
      error: `source must be one of: ${ALLOWED_SOURCES.join(", ")}.`,
    };
  }
  if (payment_status !== undefined && !isNonEmptyString(payment_status)) {
    return { ok: false, status: 400, error: "payment_status must be a non-empty string." };
  }

  const data = readData(dataPath);
  const check = validateBookingGuardrails(data, { batch_id, people });
  if (!check.ok) {
    return check;
  }

  const { batch } = check;

  // Apply booking
  batch.booked_seats += people;
  if (batch.booked_seats === batch.max_capacity) {
    batch.status = "FULL";
  }

  const bookingId = generateUniqueBookingId(data.bookings);
  const resolvedPaymentStatus = payment_status ? payment_status.trim() : "PENDING";

  const booking = {
    id: bookingId,
    bookingId,
    customer_name: customer_name.trim(),
    batch_id: batch.id,
    activity: batch.activity,
    slot_time: batch.slot_time,
    people,
    price_per_seat: batch.price,
    amount: people * batch.price,
    status: "CONFIRMED",
    paymentStatus: resolvedPaymentStatus,
    payment_status: resolvedPaymentStatus,
    utr: null,
    source: resolvedSource,
    timestamp: new Date().toISOString(),
  };

  data.bookings.push(booking);
  writeData(data, dataPath);

  return { ok: true, status: 201, booking, batch };
}

/**
 * Shared escalation logger used by both POST /api/escalations and POST /whatsapp.
 */
function createEscalationRecord(dataPath, { customer_name, message, reason, source }) {
  if (!isNonEmptyString(customer_name)) {
    return { ok: false, status: 400, error: "customer_name is required." };
  }
  if (!isNonEmptyString(message)) {
    return { ok: false, status: 400, error: "message is required." };
  }
  if (!isNonEmptyString(reason)) {
    return { ok: false, status: 400, error: "reason is required." };
  }
  const resolvedSource = source === undefined ? "WhatsApp Voice" : source;
  if (!ALLOWED_SOURCES.includes(resolvedSource)) {
    return {
      ok: false,
      status: 400,
      error: `source must be one of: ${ALLOWED_SOURCES.join(", ")}.`,
    };
  }

  const data = readData(dataPath);
  const escalation = {
    id: `esc_${crypto.randomUUID().slice(0, 8)}`,
    customer_name: customer_name.trim(),
    message: message.trim(),
    reason: reason.trim(),
    source: resolvedSource,
    status: "PENDING",
    timestamp: new Date().toISOString(),
  };

  data.escalations.push(escalation);
  writeData(data, dataPath);

  return { ok: true, status: 201, escalation };
}

/**
 * Calls Gemini with ordered fallback models, retrying on 503, 429, or high demand errors.
 */
async function callGeminiWithFallback({ apiKey, userText, channel, sender, liveState }) {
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

  const promptText = `Channel: ${channel || "WhatsApp"}
Sender: ${sender || "Unknown"}
Live OkGhumo Inventory State:
${JSON.stringify(inventorySummary, null, 2)}

User Message:
"${userText}"`;

  const requestBody = JSON.stringify({
    systemInstruction: {
      parts: [{ text: ENQORA_SYSTEM_PROMPT }],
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

  let payload = null;
  let lastError = null;

  for (let i = 0; i < GEMINI_FALLBACK_MODELS.length; i += 1) {
    const model = GEMINI_FALLBACK_MODELS[i];
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: requestBody,
    });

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
      payload.error &&
      typeof payload.error === "object" &&
      typeof payload.error.message === "string"
        ? payload.error.message
        : `Gemini API failed with status ${response.status}`;

    lastError = new Error(apiMessage);

    const hasNextModel = i < GEMINI_FALLBACK_MODELS.length - 1;
    if (hasNextModel && shouldRetryGemini(response.status, apiMessage)) {
      continue;
    }

    throw lastError;
  }

  if (lastError) {
    throw lastError;
  }

  const candidateText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!candidateText) {
    throw new Error("Gemini returned an empty response.");
  }

  const parsed = JSON.parse(stripJsonFences(candidateText));
  if (
    !parsed ||
    !["booking", "inquiry", "escalation"].includes(parsed.intent) ||
    typeof parsed.reply !== "string"
  ) {
    throw new Error("Gemini response did not match expected ENQORA format.");
  }

  return parsed;
}

/**
 * Builds the Express application with configurable persistence path for testing.
 */
function createApp(dataPath = DEFAULT_DATA_PATH) {
  ensureDataFile(dataPath);

  const app = express();
  app.set("trust proxy", 1);
  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));

  // Handle malformed JSON bodies cleanly
  app.use((err, req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
      return res.status(400).json({ error: "Invalid JSON payload." });
    }
    return next(err);
  });

  // 0. GET /api/health (Server + AI readiness check without exposing secrets)
  app.get("/api/health", (req, res) => {
    const aiReady = Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()
    );
    res.json({ ok: true, ai_ready: aiReady });
  });

  // 1. GET /api/state
  app.get("/api/state", (req, res) => {
    const data = readData(dataPath);
    res.json(formatState(data));
  });

  // 1b. POST /api/ai/process (Server-side Gemini processing for browser voice/chat)
  app.post("/api/ai/process", async (req, res) => {
    const { text, source } = req.body || {};

    if (!isNonEmptyString(text)) {
      return res.status(400).json({ error: "text is required." });
    }

    const resolvedSource = source === undefined ? "WhatsApp Voice" : source;
    if (!ALLOWED_SOURCES.includes(resolvedSource)) {
      return res.status(400).json({
        error: `source must be one of: ${ALLOWED_SOURCES.join(", ")}.`,
      });
    }

    const apiKey = process.env.GEMINI_API_KEY ? process.env.GEMINI_API_KEY.trim() : "";
    if (!apiKey) {
      return res.status(503).json({
        error: "Server AI is not configured (missing GEMINI_API_KEY).",
      });
    }

    try {
      const liveState = formatState(readData(dataPath));
      const decision = await callGeminiWithFallback({
        apiKey,
        userText: text.trim(),
        channel: resolvedSource,
        sender: resolvedSource,
        liveState,
      });

      if (decision.intent === "booking") {
        const bookingInput = decision.booking || {};
        const peopleNum = Number(bookingInput.people);
        const people =
          Number.isInteger(peopleNum) && peopleNum > 0 ? peopleNum : 1;
        const customerName = isNonEmptyString(bookingInput.customer_name)
          ? bookingInput.customer_name.trim()
          : "Guest";

        const pendingResult = createPendingBookingRecord(dataPath, {
          customer_name: customerName,
          batch_id: bookingInput.batch_id,
          people,
          source: resolvedSource,
        });

        if (!pendingResult.ok) {
          return res.json({
            ...decision,
            intent: "inquiry",
            reply: pendingResult.error,
            pending_booking: null,
          });
        }

        const b = pendingResult.booking;
        return res.json({
          ...decision,
          reply: `${decision.reply} (${b.activity} • ${b.slot_time} • ${b.people} seat(s) • Total ₹${b.amount.toLocaleString("en-IN")} • ${b.bookingId} — Complete UPI payment to confirm your seats.)`,
          pending_booking: b,
        });
      }

      return res.json(decision);
    } catch (err) {
      console.error("POST /api/ai/process error:", err);
      return res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : "AI service failed to process the request.",
      });
    }
  });

  // 2. POST /api/bookings
  app.post("/api/bookings", (req, res) => {
    const result = createBookingRecord(dataPath, req.body || {});
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.status(201).json({ booking: result.booking, batch: result.batch });
  });

  // 2b. GET /api/bookings/:bookingId (Lookup booking for /pay/:bookingId checkout route)
  app.get("/api/bookings/:bookingId", (req, res) => {
    const data = readData(dataPath);
    const booking = data.bookings.find(
      (b) => b.bookingId === req.params.bookingId || b.id === req.params.bookingId
    );
    if (!booking) {
      return res.status(404).json({ error: `Booking '${req.params.bookingId}' not found.` });
    }
    return res.json(booking);
  });

  // 2c. POST /api/bookings/:bookingId/pay (Confirm payment & deduct seats idempotently)
  app.post("/api/bookings/:bookingId/pay", (req, res) => {
    const result = payBookingRecord(dataPath, req.params.bookingId);
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.status(200).json({
      booking: result.booking,
      batch: result.batch,
      already_confirmed: result.already_confirmed,
    });
  });

  // 2d. POST /api/bookings/:bookingId/cancel (Cancel unpaid pending booking without deducting seats)
  app.post("/api/bookings/:bookingId/cancel", (req, res) => {
    const result = cancelBookingRecord(dataPath, req.params.bookingId);
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.status(200).json({ booking: result.booking });
  });

  // 3. POST /api/escalations
  app.post("/api/escalations", (req, res) => {
    const result = createEscalationRecord(dataPath, req.body || {});
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.status(201).json(result.escalation);
  });

  // 4. PATCH /api/escalations/:id/resolve
  app.patch("/api/escalations/:id/resolve", (req, res) => {
    const data = readData(dataPath);
    const escalation = data.escalations.find((e) => e.id === req.params.id);

    if (!escalation) {
      return res.status(404).json({ error: `Escalation '${req.params.id}' not found.` });
    }

    escalation.status = "RESOLVED";
    writeData(data, dataPath);

    return res.json(escalation);
  });

  // 5. PATCH /api/batches/:id (Owner Control)
  app.patch("/api/batches/:id", (req, res) => {
    const { max_capacity, cutoff_minutes, status } = req.body || {};

    if (
      max_capacity === undefined &&
      cutoff_minutes === undefined &&
      status === undefined
    ) {
      return res.status(400).json({
        error: "Provide at least one field to update: max_capacity, cutoff_minutes, or status.",
      });
    }

    const data = readData(dataPath);
    const batch = data.batches.find((b) => b.id === req.params.id);

    if (!batch) {
      return res.status(404).json({ error: `Batch '${req.params.id}' not found.` });
    }

    if (max_capacity !== undefined) {
      if (!Number.isInteger(max_capacity) || max_capacity <= 0) {
        return res.status(400).json({ error: "max_capacity must be a positive integer." });
      }
      if (max_capacity < batch.booked_seats) {
        return res.status(400).json({
          error: `max_capacity (${max_capacity}) cannot be lower than already booked seats (${batch.booked_seats}).`,
        });
      }
      batch.max_capacity = max_capacity;
    }

    if (cutoff_minutes !== undefined) {
      if (!Number.isInteger(cutoff_minutes) || cutoff_minutes < 0) {
        return res.status(400).json({ error: "cutoff_minutes must be a non-negative integer." });
      }
      batch.cutoff_minutes = cutoff_minutes;
    }

    if (status !== undefined) {
      if (status !== "OPEN" && status !== "CLOSED") {
        return res.status(400).json({ error: "status must be 'OPEN' or 'CLOSED'." });
      }
      if (status === "OPEN" && batch.booked_seats >= batch.max_capacity) {
        return res.status(400).json({
          error: "Cannot set status to 'OPEN' when batch is already at max capacity.",
        });
      }
      batch.status = status;
    } else if (max_capacity !== undefined && batch.status !== "CLOSED") {
      // Keep FULL/OPEN synced when max_capacity changes and batch isn't manually CLOSED
      batch.status = batch.booked_seats >= batch.max_capacity ? "FULL" : "OPEN";
    }

    writeData(data, dataPath);
    return res.json(batch);
  });

  // 6. POST /api/rush-pause (Owner Control)
  app.post("/api/rush-pause", (req, res) => {
    const { minutes } = req.body || {};

    if (typeof minutes !== "number" || !Number.isFinite(minutes) || minutes < 0) {
      return res.status(400).json({ error: "minutes must be a non-negative number." });
    }

    const data = readData(dataPath);
    if (minutes === 0) {
      data.rush_pause_until = null;
    } else {
      data.rush_pause_until = new Date(Date.now() + minutes * 60 * 1000).toISOString();
    }

    writeData(data, dataPath);
    return res.json({
      rush_pause_until: data.rush_pause_until,
      rush_pause_active: isRushPauseActive(data.rush_pause_until),
    });
  });

  // 7. POST /api/reset (Demo Reset)
  app.post("/api/reset", (req, res) => {
    const seed = getSeedData();
    writeData(seed, dataPath);
    return res.json({
      message: "Reset to initial seed data.",
      ...formatState(seed),
    });
  });

  // 8. POST /whatsapp (Twilio WhatsApp Sandbox Webhook)
  app.post("/whatsapp", async (req, res) => {
    const incomingText = typeof req.body?.Body === "string" ? req.body.Body.trim() : "";
    const sender = typeof req.body?.From === "string" ? req.body.From.trim() : "";

    if (!incomingText) {
      return res
        .status(200)
        .type("text/xml")
        .send(
          buildTwiml(
            "Namaste! Welcome to OkGhumo Rishikesh. Please reply with the rafting or bungee slot and number of people."
          )
        );
    }

    const apiKey = process.env.GEMINI_API_KEY ? process.env.GEMINI_API_KEY.trim() : "";
    if (!apiKey) {
      return res
        .status(200)
        .type("text/xml")
        .send(
          buildTwiml(
            "ENQORA AI is not configured on the server yet (missing GEMINI_API_KEY)."
          )
        );
    }

    try {
      const liveState = formatState(readData(dataPath));
      const decision = await callGeminiWithFallback({
        apiKey,
        userText: incomingText,
        sender,
        liveState,
      });

      let replyMessage = decision.reply;

      if (decision.intent === "booking") {
        const bookingInput = decision.booking || {};
        const peopleNum = Number(bookingInput.people);
        const people =
          Number.isInteger(peopleNum) && peopleNum > 0 ? peopleNum : 1;
        const customerName = isNonEmptyString(bookingInput.customer_name)
          ? bookingInput.customer_name.trim()
          : "Guest";

        const result = createPendingBookingRecord(dataPath, {
          customer_name: customerName,
          batch_id: bookingInput.batch_id,
          people,
          source: "WhatsApp",
        });

        if (!result.ok) {
          replyMessage = result.error;
        } else {
          const b = result.booking;
          const paymentLink = `${req.protocol}://${req.get("host")}/pay/${b.bookingId}`;
          replyMessage = `${decision.reply}\n\n${b.activity} (${b.slot_time}) — ${b.people} seat(s) reserved for ₹${b.amount}. Booking ID: ${b.bookingId}. Complete payment to confirm your seats: ${paymentLink}`;
        }
      } else if (decision.intent === "escalation") {
        const escInput = decision.escalation || {};
        const customerName = isNonEmptyString(escInput.customer_name)
          ? escInput.customer_name.trim()
          : "Walk-in Guest";
        const reason = isNonEmptyString(escInput.reason)
          ? escInput.reason.trim()
          : "Safety / Medical Review";

        createEscalationRecord(dataPath, {
          customer_name: customerName,
          message: incomingText,
          reason,
          source: "WhatsApp",
        });
      }

      return res.status(200).type("text/xml").send(buildTwiml(replyMessage));
    } catch (err) {
      console.error("Twilio /whatsapp webhook error:", err);
      return res
        .status(200)
        .type("text/xml")
        .send(
          buildTwiml(
            "Sorry, ENQORA is experiencing high demand right now. Please try again in a moment."
          )
        );
    }
  });

  // Serve built frontend static assets (Render single-service deployment)
  app.use(express.static(FRONTEND_DIST_PATH));

  // Catch-all GET route for SPA routing (keep /api/* and /whatsapp falling through to 404)
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api/") || req.path === "/whatsapp") {
      return next();
    }
    if (fs.existsSync(FRONTEND_INDEX_PATH)) {
      return res.sendFile(FRONTEND_INDEX_PATH);
    }
    return next();
  });

  // Fallback 404 for unknown routes
  app.use((req, res) => {
    res.status(404).json({ error: "Endpoint not found." });
  });

  // Global error handler
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: "Internal server error." });
  });

  return app;
}

if (require.main === module) {
  const app = createApp(DEFAULT_DATA_PATH);
  app.listen(PORT, () => {
    console.log(`ENQORA Mock OkGhumo backend running at http://localhost:${PORT}`);
  });
}

module.exports = {
  createApp,
  getSeedData,
  DEFAULT_DATA_PATH,
};
