export type BatchStatus = "OPEN" | "FULL" | "CLOSED";
export type ChannelSource = "WhatsApp Voice" | "Auto Call" | "WhatsApp";
export type EscalationStatus = "PENDING" | "RESOLVED";
export type BookingStatus = "PENDING_PAYMENT" | "CONFIRMED" | "CANCELLED" | "EXPIRED";

export interface Batch {
  id: string;
  activity: string;
  slot_time: string;
  price: number;
  max_capacity: number;
  booked_seats: number;
  cutoff_minutes: number;
  status: BatchStatus;
}

export interface Booking {
  id: string;
  bookingId: string;
  customer_name: string;
  batch_id: string;
  activity: string;
  slot_time: string;
  people: number;
  price_per_seat?: number;
  amount: number;
  status: BookingStatus;
  paymentStatus?: string;
  payment_status: string;
  utr: string | null;
  source: ChannelSource;
  timestamp: string;
  expiresAt?: string;
  paidAt?: string;
}

export interface Escalation {
  id: string;
  customer_name: string;
  message: string;
  reason: string;
  source: ChannelSource;
  status: EscalationStatus;
  timestamp: string;
}

export interface EnqoraState {
  batches: Batch[];
  bookings: Booking[];
  escalations: Escalation[];
  rush_pause_until: string | null;
  rush_pause_active: boolean;
}

export interface ChatMessage {
  id: string;
  sender: "staff" | "system";
  text: string;
  timestamp: string;
  variant?: "default" | "success" | "alert" | "error";
  bookingId?: string;
  pendingBooking?: Booking;
}

export interface CallTranscriptEntry {
  id: string;
  speaker: "caller" | "ai" | "system";
  text: string;
  timestamp: string;
  variant?: "default" | "error" | "alert" | "success";
  bookingId?: string;
  pendingBooking?: Booking;
}

export interface ToastNotice {
  id: string;
  type: "error" | "success" | "info";
  message: string;
}

export type GeminiIntent = "booking" | "inquiry" | "escalation";

export interface GeminiDecision {
  intent: GeminiIntent;
  reply: string;
  booking?: {
    customer_name?: string;
    batch_id?: string;
    people?: number;
    payment_status?: string;
  };
  pending_booking?: Booking | null;
  escalation?: {
    customer_name?: string;
    reason?: string;
  };
}
