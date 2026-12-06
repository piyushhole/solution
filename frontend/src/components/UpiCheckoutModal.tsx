import { useState } from "react";
import {
  CheckCircle2,
  Clock,
  Loader2,
  ShieldCheck,
  Smartphone,
  Ticket,
  X,
  XCircle,
} from "lucide-react";
import type { Booking } from "../types";

interface UpiCheckoutModalProps {
  booking: Booking | null;
  isBusy: boolean;
  onCompletePayment: (bookingId: string) => Promise<void>;
  onCancelBooking: (bookingId: string) => Promise<void>;
  onClose: () => void;
}

type UpiApp = "GPay" | "PhonePe" | "Paytm";

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

export function UpiCheckoutModal({
  booking,
  isBusy,
  onCompletePayment,
  onCancelBooking,
  onClose,
}: UpiCheckoutModalProps) {
  const [selectedApp, setSelectedApp] = useState<UpiApp>("GPay");

  if (!booking) return null;

  const bookingId = booking.bookingId || booking.id;
  const isConfirmed = booking.status === "CONFIRMED";
  const isCancelledOrExpired =
    booking.status === "CANCELLED" || booking.status === "EXPIRED";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="upi-checkout-title"
        className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Razorpay-style Merchant Header */}
        <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-900 px-5 py-4 text-white">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300 ring-1 ring-emerald-400/30">
                  OkGhumo Pay
                </span>
                <span className="font-mono text-xs text-slate-300">{bookingId}</span>
              </div>
              <h2 id="upi-checkout-title" className="mt-1.5 text-lg font-bold">
                {isConfirmed
                  ? "Confirmed E-Ticket"
                  : isCancelledOrExpired
                    ? "Booking Closed"
                    : "Complete UPI Payment"}
              </h2>
            </div>

            <button
              type="button"
              aria-label="Close checkout modal"
              onClick={onClose}
              className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-3 flex items-baseline justify-between rounded-xl bg-white/10 px-3.5 py-2.5">
            <div className="text-xs text-slate-200">
              <p className="font-semibold text-white">
                {booking.activity} • {booking.slot_time}
              </p>
              <p className="text-slate-300">
                {booking.people} {booking.people === 1 ? "seat" : "seats"} •{" "}
                {booking.customer_name}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] uppercase tracking-wider text-slate-300">
                Total
              </p>
              <p className="text-xl font-extrabold tabular-nums text-white">
                {formatInr(booking.amount)}
              </p>
            </div>
          </div>
        </div>

        {/* Body */}
        {isConfirmed ? (
          <div className="space-y-4 p-5">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-emerald-800">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  <span className="text-sm font-extrabold uppercase tracking-wide">
                    Confirmed E-Ticket
                  </span>
                </div>
                <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                  PAID (UPI)
                </span>
              </div>

              <dl className="mt-3.5 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="text-emerald-700/80">Booking ID</dt>
                  <dd className="mt-0.5 font-mono font-bold text-slate-900">
                    {bookingId}
                  </dd>
                </div>
                <div>
                  <dt className="text-emerald-700/80">UPI UTR</dt>
                  <dd className="mt-0.5 font-mono font-bold text-slate-900">
                    {booking.utr || "UTR-CONFIRMED"}
                  </dd>
                </div>
                <div>
                  <dt className="text-emerald-700/80">Activity</dt>
                  <dd className="mt-0.5 font-bold text-slate-900">
                    {booking.activity}
                  </dd>
                </div>
                <div>
                  <dt className="text-emerald-700/80">Slot &amp; Seats</dt>
                  <dd className="mt-0.5 font-bold text-slate-900">
                    {booking.slot_time} • {booking.people}{" "}
                    {booking.people === 1 ? "seat" : "seats"}
                  </dd>
                </div>
              </dl>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white transition hover:bg-slate-800 cursor-pointer"
            >
              <Ticket className="h-4 w-4" />
              <span>Done — Back to Concierge</span>
            </button>
          </div>
        ) : isCancelledOrExpired ? (
          <div className="space-y-4 p-5 text-center">
            <XCircle className="mx-auto h-10 w-10 text-slate-400" />
            <div>
              <p className="text-sm font-bold text-slate-900">
                Booking {bookingId} is {booking.status.toLowerCase()}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                No seats were deducted. You can start a fresh booking anytime in the
                concierge chat.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 cursor-pointer"
            >
              Close
            </button>
          </div>
        ) : (
          <div className="space-y-4 p-5">
            {/* UPI QR Visual */}
            <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="shrink-0 rounded-xl border border-slate-200 bg-white p-2 shadow-xs">
                <svg
                  width="88"
                  height="88"
                  viewBox="0 0 88 88"
                  aria-label="UPI QR Code"
                  className="text-slate-900"
                >
                  <rect width="88" height="88" fill="#ffffff" />
                  {/* Top-left finder */}
                  <rect x="6" y="6" width="24" height="24" fill="currentColor" />
                  <rect x="10" y="10" width="16" height="16" fill="#ffffff" />
                  <rect x="14" y="14" width="8" height="8" fill="currentColor" />
                  {/* Top-right finder */}
                  <rect x="58" y="6" width="24" height="24" fill="currentColor" />
                  <rect x="62" y="10" width="16" height="16" fill="#ffffff" />
                  <rect x="66" y="14" width="8" height="8" fill="currentColor" />
                  {/* Bottom-left finder */}
                  <rect x="6" y="58" width="24" height="24" fill="currentColor" />
                  <rect x="10" y="62" width="16" height="16" fill="#ffffff" />
                  <rect x="14" y="66" width="8" height="8" fill="currentColor" />
                  {/* Data modules */}
                  <rect x="36" y="8" width="6" height="6" fill="currentColor" />
                  <rect x="46" y="8" width="6" height="6" fill="currentColor" />
                  <rect x="36" y="18" width="10" height="6" fill="currentColor" />
                  <rect x="42" y="28" width="8" height="8" fill="currentColor" />
                  <rect x="8" y="38" width="8" height="6" fill="currentColor" />
                  <rect x="22" y="38" width="12" height="6" fill="currentColor" />
                  <rect x="38" y="42" width="10" height="10" fill="currentColor" />
                  <rect x="54" y="36" width="8" height="8" fill="currentColor" />
                  <rect x="68" y="38" width="12" height="6" fill="currentColor" />
                  <rect x="36" y="58" width="8" height="8" fill="currentColor" />
                  <rect x="50" y="56" width="12" height="6" fill="currentColor" />
                  <rect x="68" y="54" width="12" height="12" fill="currentColor" />
                  <rect x="40" y="70" width="14" height="8" fill="currentColor" />
                  <rect x="60" y="72" width="10" height="8" fill="currentColor" />
                  <rect x="74" y="72" width="8" height="8" fill="currentColor" />
                </svg>
              </div>
              <div className="space-y-1">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Scan &amp; Pay via any UPI App
                </p>
                <p className="font-mono text-xs font-semibold text-slate-800">
                  UPI ID: okghumo@upi
                </p>
                <p className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
                  <Clock className="h-3 w-3" />
                  Seats lock &amp; confirm after payment
                </p>
              </div>
            </div>

            {/* UPI App Buttons */}
            <div>
              <p className="mb-2 text-xs font-semibold text-slate-600">
                Or choose a UPI app
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(["GPay", "PhonePe", "Paytm"] as UpiApp[]).map((appName) => {
                  const active = selectedApp === appName;
                  return (
                    <button
                      key={appName}
                      type="button"
                      onClick={() => setSelectedApp(appName)}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition cursor-pointer ${
                        active
                          ? "border-emerald-500 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-500/20"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <Smartphone className="h-3.5 w-3.5" />
                      <span>{appName}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Actions */}
            <div className="space-y-2 pt-1">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void onCompletePayment(bookingId)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 cursor-pointer disabled:opacity-60"
              >
                {isBusy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Confirming Payment…</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    <span>Complete Payment (Demo) • {formatInr(booking.amount)}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => void onCancelBooking(bookingId)}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-600 transition hover:bg-slate-100 cursor-pointer disabled:opacity-60"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
