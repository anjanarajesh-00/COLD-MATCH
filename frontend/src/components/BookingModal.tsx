import React, { useState } from 'react';
import { Calendar, Lock, Package, ThermometerSnowflake, X } from 'lucide-react';
import type { Urgency } from '../types';
import { formatINR } from '../i18n';

export interface BookingDraft {
  facility_id: number;
  facility_name: string;
  zone_id: number;
  zone_name: string;
  district: string;
  min_temp_c: number;
  max_temp_c: number;
  rate_per_tonne_day_inr: number;
  available_tonnes: number;
  commodity: string;
  commodity_label: string;
  quantity_tonnes: number;
  start_date: string;
  duration_days: number;
  urgency: Urgency;
  match_score?: number;
}

interface BookingModalProps {
  draft: BookingDraft | null;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (payload: {
    quantity_tonnes: number;
    start_date: string;
    duration_days: number;
    notes: string;
  }) => void;
}

export const BookingModal: React.FC<BookingModalProps> = ({
  draft,
  busy,
  error,
  onClose,
  onSubmit,
}) => {
  const [qty, setQty] = useState(draft?.quantity_tonnes ?? 5);
  const [startDate, setStartDate] = useState(draft?.start_date ?? '');
  const [duration, setDuration] = useState(draft?.duration_days ?? 2);
  const [notes, setNotes] = useState('');

  React.useEffect(() => {
    if (draft) {
      setQty(draft.quantity_tonnes);
      setStartDate(draft.start_date);
      setDuration(draft.duration_days);
      setNotes('');
    }
  }, [draft]);

  if (!draft) return null;

  const estCost = qty * duration * draft.rate_per_tonne_day_inr;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-200">
        <div className="flex items-start justify-between border-b border-slate-100 bg-slate-50 px-5 py-4">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">Request Chamber Booking</h3>
            <p className="mt-0.5 text-xs text-slate-600">
              {draft.facility_name} · <span className="font-semibold text-teal-700">{draft.zone_name}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit({
              quantity_tonnes: qty,
              start_date: startDate,
              duration_days: duration,
              notes,
            });
          }}
          className="space-y-4 p-5"
        >
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-cyan-200/70 bg-cyan-50/50 px-3 py-2 text-xs text-slate-700">
            <span className="inline-flex items-center gap-1 font-semibold">
              <Package className="h-3.5 w-3.5 text-cyan-700" />
              {draft.commodity_label}
            </span>
            <span className="text-slate-300">|</span>
            <span className="inline-flex items-center gap-1 font-mono-num">
              <ThermometerSnowflake className="h-3.5 w-3.5 text-cyan-700" />
              {draft.min_temp_c}°C to {draft.max_temp_c}°C
            </span>
            <span className="text-slate-300">|</span>
            <span className="font-mono-num text-emerald-700 font-semibold">
              {draft.available_tonnes}t free
            </span>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold text-slate-600">Tonnes</span>
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="200"
                required
                value={qty}
                onChange={(e) => setQty(Math.max(0.5, Number(e.target.value) || 0.5))}
                className="font-mono-num w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-semibold focus:border-teal-500 focus:outline-none"
              />
            </label>
            <label className="block col-span-2">
              <span className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                <Calendar className="h-3 w-3" /> Start Date
              </span>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="font-mono-num w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-semibold focus:border-teal-500 focus:outline-none"
              />
            </label>
          </div>

          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold text-slate-600">Duration (days)</span>
            <input
              type="number"
              min="1"
              max="30"
              required
              value={duration}
              onChange={(e) => setDuration(Math.max(1, Math.min(30, Number(e.target.value) || 1)))}
              className="font-mono-num w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-semibold focus:border-teal-500 focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold text-slate-600">Dispatch Notes (optional)</span>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ice-box crates, arrival slot, dock preference…"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
            />
          </label>

          <div className="rounded-xl bg-slate-50 p-3 border border-slate-200/80">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Estimated Total ({qty}t × {duration}d × ₹{draft.rate_per_tonne_day_inr})</span>
              <span className="font-mono-num text-base font-extrabold text-slate-900">
                {formatINR(estCost)}
              </span>
            </div>
            <p className="mt-2 flex items-start gap-1.5 text-[11px] text-amber-800">
              <Lock className="mt-0.5 h-3 w-3 shrink-0" />
              <span>
                Pending requests <strong>do not lock capacity</strong>. Operator contact unlocks only after atomic acceptance.
              </span>
            </p>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              id="confirm-booking-btn"
              type="submit"
              disabled={busy}
              className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-teal-800 disabled:opacity-60"
            >
              {busy ? 'Submitting…' : 'Submit Pending Request'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
