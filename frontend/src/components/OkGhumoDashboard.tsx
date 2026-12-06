import {
  CheckCircle2,
  Clock,
  CreditCard,
  Sparkles,
  Ticket,
  Users,
} from "lucide-react";
import type { Batch, Booking } from "../types";

interface OkGhumoDashboardProps {
  batches: Batch[];
  bookings: Booking[];
  onBookNow: (batch: Batch) => void;
  onOpenCheckout: (bookingId: string) => void;
}

function formatPrice(price: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(price);
}

export function OkGhumoDashboard({
  batches,
  bookings,
  onBookNow,
  onOpenCheckout,
}: OkGhumoDashboardProps) {
  const confirmedBookings = [...bookings]
    .filter((b) => b.status === "CONFIRMED")
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  const pendingPayments = [...bookings]
    .filter((b) => b.status === "PENDING_PAYMENT")
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  return (
    <div className="space-y-5">
      {/* Section 1: Live Rishikesh Adventure Slots */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Live Rishikesh Adventure Slots
            </h2>
            <p className="text-xs text-slate-500">
              Real-time availability from OkGhumo — seats lock only after UPI payment
            </p>
          </div>
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
            {batches.length} Today
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
          {batches.map((batch) => {
            const seatsRemaining = Math.max(0, batch.max_capacity - batch.booked_seats);
            const fillPercent = Math.min(
              100,
              Math.round((batch.booked_seats / Math.max(1, batch.max_capacity)) * 100)
            );
            const isUnavailable =
              batch.status === "CLOSED" ||
              batch.status === "FULL" ||
              seatsRemaining === 0;

            const statusClasses =
              batch.status === "OPEN"
                ? "bg-emerald-100 text-emerald-800"
                : batch.status === "FULL"
                  ? "bg-amber-100 text-amber-800"
                  : "bg-slate-200 text-slate-700";

            const barColor =
              batch.status === "CLOSED"
                ? "bg-slate-400"
                : batch.status === "FULL" || fillPercent >= 90
                  ? "bg-amber-500"
                  : "bg-emerald-500";

            return (
              <div
                key={batch.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 transition hover:border-emerald-300"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold leading-snug text-slate-900">
                        {batch.activity}
                      </h3>
                      <p className="mt-0.5 text-xs font-semibold text-slate-600">
                        {batch.slot_time}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${statusClasses}`}
                    >
                      {batch.status}
                    </span>
                  </div>

                  <p className="mt-2.5 text-lg font-extrabold text-slate-900 tabular-nums">
                    {formatPrice(batch.price)}
                    <span className="ml-1 text-xs font-medium text-slate-500">
                      / person
                    </span>
                  </p>

                  {/* Live Seats Remaining Bar */}
                  <div className="mt-2.5">
                    <div className="mb-1 flex items-center justify-between text-xs font-semibold">
                      <span className="inline-flex items-center gap-1 text-slate-700 tabular-nums">
                        <Users className="h-3.5 w-3.5 text-emerald-600" />
                        {seatsRemaining} {seatsRemaining === 1 ? "seat" : "seats"} left
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {batch.booked_seats}/{batch.max_capacity} booked
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                        style={{ width: `${fillPercent}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-2.5">
                    <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200">
                      <Clock className="h-3 w-3 text-slate-400" />
                      Reporting {batch.cutoff_minutes}m before slot
                    </span>
                  </div>
                </div>

                {/* Book Now CTA */}
                <button
                  type="button"
                  disabled={isUnavailable}
                  onClick={() => onBookNow(batch)}
                  className="mt-3.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-700 cursor-pointer disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{isUnavailable ? "Slot Unavailable" : "Book Now"}</span>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Pending Payment Reminder (if any unpaid reservation exists) */}
      {pendingPayments.length > 0 && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 shadow-xs">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-sm font-bold text-amber-950">
              Awaiting UPI Payment ({pendingPayments.length})
            </h2>
            <span className="text-xs font-medium text-amber-800">
              Seats are not deducted until paid
            </span>
          </div>
          <div className="space-y-2">
            {pendingPayments.map((pending) => {
              const id = pending.bookingId || pending.id;
              return (
                <div
                  key={id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-white px-3.5 py-2.5"
                >
                  <div className="text-xs">
                    <span className="font-mono font-bold text-slate-900">{id}</span>
                    <span className="mx-1.5 text-slate-400">•</span>
                    <span className="font-semibold text-slate-800">
                      {pending.activity} ({pending.slot_time})
                    </span>
                    <span className="mx-1.5 text-slate-400">•</span>
                    <span className="text-slate-600">
                      {pending.people} {pending.people === 1 ? "seat" : "seats"}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenCheckout(id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    <CreditCard className="h-3.5 w-3.5" />
                    <span>Pay {formatPrice(pending.amount)} via UPI</span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Section 2: My Confirmed Bookings */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              My Confirmed Bookings
            </h2>
            <p className="text-xs text-slate-500">
              Verified E-Tickets with UPI UTR — ready to show at the Rishikesh camp
            </p>
          </div>
          <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800 tabular-nums">
            {confirmedBookings.length} Confirmed
          </span>
        </div>

        {confirmedBookings.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
            No confirmed E-Tickets yet. Ask the{" "}
            <span className="font-semibold text-slate-700">AI Concierge</span> on the
            left or click <span className="font-semibold text-slate-700">Book Now</span>{" "}
            above, then complete UPI payment.
          </div>
        ) : (
          <div className="space-y-2.5">
            {confirmedBookings.map((booking) => {
              const id = booking.bookingId || booking.id;
              return (
                <div
                  key={id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                        <CheckCircle2 className="h-3 w-3" />
                        CONFIRMED
                      </span>
                      <span className="font-mono text-xs font-bold text-slate-900">
                        {id}
                      </span>
                      {booking.utr && (
                        <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] text-slate-600 ring-1 ring-emerald-200">
                          {booking.utr}
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-bold text-slate-900">
                      {booking.activity} ({booking.slot_time}) • {booking.people}{" "}
                      {booking.people === 1 ? "seat" : "seats"}
                    </p>
                    <p className="text-xs text-slate-600">
                      Guest: <span className="font-semibold">{booking.customer_name}</span>{" "}
                      • {formatPrice(booking.amount)} ({booking.paymentStatus || booking.payment_status})
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenCheckout(id)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-xs font-bold text-emerald-800 shadow-xs transition hover:bg-emerald-100 cursor-pointer"
                  >
                    <Ticket className="h-3.5 w-3.5" />
                    <span>View E-Ticket</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
