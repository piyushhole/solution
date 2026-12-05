import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Minus,
  Plus,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { Batch, Booking, Escalation } from "../types";

interface OkGhumoDashboardProps {
  batches: Batch[];
  bookings: Booking[];
  escalations: Escalation[];
  isBusy: boolean;
  onAdjustCapacity: (batch: Batch, delta: number) => void;
  onToggleBatchStatus: (batch: Batch) => void;
  onResolveEscalation: (id: string) => void;
}

function formatPrice(price: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(price);
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function OkGhumoDashboard({
  batches,
  bookings,
  escalations,
  isBusy,
  onAdjustCapacity,
  onToggleBatchStatus,
  onResolveEscalation,
}: OkGhumoDashboardProps) {
  const pendingEscalations = escalations.filter((e) => e.status === "PENDING");
  const sortedBookings = [...bookings].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  return (
    <div className="space-y-5">
      {/* Section 1: Live Batch Cards (Owner Controls) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Live Batch Inventory (OkGhumo)
            </h2>
            <p className="text-xs text-slate-500">
              Adjust seat limits or close slots instantly to prevent overbooking
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
            {batches.length} Batches
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
          {batches.map((batch) => {
            const fillPercent = Math.min(
              100,
              Math.round((batch.booked_seats / Math.max(1, batch.max_capacity)) * 100)
            );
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

            const canDecrement = batch.max_capacity > Math.max(1, batch.booked_seats);

            return (
              <div
                key={batch.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 transition hover:border-slate-300"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold leading-snug text-slate-900">
                        {batch.activity}
                      </h3>
                      <p className="mt-0.5 text-xs font-semibold text-slate-600">
                        {batch.slot_time} • {formatPrice(batch.price)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${statusClasses}`}
                    >
                      {batch.status}
                    </span>
                  </div>

                  {/* Seat Progress Bar */}
                  <div className="mt-3">
                    <div className="mb-1 flex items-center justify-between text-xs font-semibold">
                      <span className="inline-flex items-center gap-1 text-slate-700 tabular-nums">
                        <Users className="h-3.5 w-3.5 text-slate-400" />
                        {batch.booked_seats} / {batch.max_capacity} seats
                      </span>
                      <span className="text-slate-500 tabular-nums">{fillPercent}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                        style={{ width: `${fillPercent}%` }}
                      />
                    </div>
                  </div>

                  {/* Cutoff Badge */}
                  <div className="mt-2.5">
                    <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200">
                      <Clock className="h-3 w-3 text-slate-400" />
                      Closes {batch.cutoff_minutes}m before
                    </span>
                  </div>
                </div>

                {/* Inline Owner Controls */}
                <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-slate-200 pt-3">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Decrease capacity for ${batch.activity} ${batch.slot_time}`}
                      disabled={isBusy || !canDecrement}
                      onClick={() => onAdjustCapacity(batch, -1)}
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 transition hover:bg-slate-100 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="px-1.5 text-xs font-bold text-slate-700 tabular-nums">
                      Cap {batch.max_capacity}
                    </span>
                    <button
                      type="button"
                      aria-label={`Increase capacity for ${batch.activity} ${batch.slot_time}`}
                      disabled={isBusy}
                      onClick={() => onAdjustCapacity(batch, 1)}
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 transition hover:bg-slate-100 cursor-pointer disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={isBusy || batch.status === "FULL"}
                    onClick={() => onToggleBatchStatus(batch)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
                      batch.status === "CLOSED"
                        ? "bg-emerald-600 text-white hover:bg-emerald-700"
                        : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {batch.status === "CLOSED" ? "Open Slot" : "Close Slot"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 2: Red Safety Escalation Alerts */}
      <section
        className={`rounded-2xl border p-4 shadow-sm sm:p-5 ${
          pendingEscalations.length > 0
            ? "border-red-300 bg-red-50/70"
            : "border-emerald-200 bg-emerald-50/50"
        }`}
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {pendingEscalations.length > 0 ? (
              <AlertTriangle className="h-5 w-5 text-red-600" />
            ) : (
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
            )}
            <h2
              className={`text-base font-bold ${
                pendingEscalations.length > 0 ? "text-red-900" : "text-emerald-900"
              }`}
            >
              Red Safety Escalation Alerts
            </h2>
          </div>

          {pendingEscalations.length > 0 && (
            <span className="rounded-full bg-red-600 px-2.5 py-0.5 text-xs font-bold text-white tabular-nums">
              {pendingEscalations.length} Pending
            </span>
          )}
        </div>

        {pendingEscalations.length === 0 ? (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span>No safety escalations pending</span>
          </div>
        ) : (
          <div className="space-y-2.5">
            {pendingEscalations.map((esc) => (
              <div
                key={esc.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-red-200 bg-white p-3.5 shadow-xs sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">
                      {esc.customer_name}
                    </span>
                    <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-800">
                      {esc.reason}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        esc.source === "Auto Call"
                          ? "bg-blue-100 text-blue-800"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {esc.source}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700">&ldquo;{esc.message}&rdquo;</p>
                  <p className="text-[11px] text-slate-400">
                    Logged at {formatTime(esc.timestamp)}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onResolveEscalation(esc.id)}
                  className="shrink-0 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-red-700 cursor-pointer disabled:opacity-60"
                >
                  Mark Resolved
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Section 3: Auto-Logged Offline Bookings Table */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Auto-Logged Offline Bookings
            </h2>
            <p className="text-xs text-slate-500">
              Walk-in & phone bookings synced straight into OkGhumo (newest first)
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 tabular-nums">
            {sortedBookings.length} Total
          </span>
        </div>

        {sortedBookings.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
            No offline bookings logged yet. Click{" "}
            <span className="font-semibold text-slate-700">Test Walk-In Booking</span>{" "}
            on the left to simulate one.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-3">Customer Name</th>
                  <th className="py-2.5 pr-3">Activity &amp; Slot</th>
                  <th className="py-2.5 pr-3">People</th>
                  <th className="py-2.5 pr-3">Payment Status</th>
                  <th className="py-2.5">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedBookings.map((booking) => (
                  <tr key={booking.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">
                      {booking.customer_name}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-700">
                      <span>{booking.activity}</span>
                      <span className="ml-1.5 text-xs font-medium text-slate-500">
                        ({booking.slot_time})
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-semibold text-slate-800 tabular-nums">
                      {booking.people}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-700">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                        {booking.payment_status}
                      </span>
                    </td>
                    <td className="py-2.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          booking.source === "Auto Call"
                            ? "bg-blue-100 text-blue-800"
                            : "bg-emerald-100 text-emerald-800"
                        }`}
                      >
                        {booking.source}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
