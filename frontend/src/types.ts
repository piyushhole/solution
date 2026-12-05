export type BatchStatus = "OPEN" | "FULL" | "CLOSED";
export type ChannelSource = "WhatsApp Voice" | "Auto Call";
export type EscalationStatus = "PENDING" | "RESOLVED";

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
  customer_name: string;
  batch_id: string;
  activity: string;
  slot_time: string;
  people: number;
  payment_status: string;
  source: ChannelSource;
  timestamp: string;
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
}

export interface CallTranscriptEntry {
  id: string;
  speaker: "caller" | "ai" | "system";
  text: string;
  timestamp: string;
  variant?: "default" | "error" | "alert" | "success";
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
  escalation?: {
    customer_name?: string;
    reason?: string;
  };
}
