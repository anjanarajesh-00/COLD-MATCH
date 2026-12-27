import React from 'react';
import {
  AlertOctagon,
  Lock,
  MapPin,
  Route,
  ThermometerSnowflake,
  Truck,
} from 'lucide-react';
import type { Lang, RescueLeg, RescueMatch } from '../types';
import { formatINR, t } from '../i18n';

interface RescueMatchCardProps {
  lang: Lang;
  rescue: RescueMatch;
  onBookLeg: (leg: RescueLeg) => void;
  onBookAll: () => void;
  onFocusLeg: (facilityId: number) => void;
  bookingBusy: boolean;
}

const LEG_COLORS = [
  'bg-rose-600',
  'bg-amber-500',
  'bg-cyan-600',
  'bg-teal-600',
  'bg-slate-600',
];

export const RescueMatchCard: React.FC<RescueMatchCardProps> = ({
  lang,
  rescue,
  onBookLeg,
  onBookAll,
  onFocusLeg,
  bookingBusy,
}) => {
  return (
    <div
      id="rescue-match-card"
      className="overflow-hidden rounded-2xl border border-rose-200 bg-white shadow-sm"
    >
      {/* Header banner */}
      <div className="bg-gradient-to-r from-rose-700 via-rose-600 to-amber-600 px-4 py-3.5 text-white">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15">
              <AlertOctagon className="h-4.5 w-4.5" />
            </span>
            <div>
              <h3 className="text-sm font-bold tracking-tight sm:text-base">
                {t(lang, 'rescueTitle')}
              </h3>
              <p className="text-[11px] text-rose-100">{rescue.reason}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-white/15 px-2.5 py-1 text-right font-mono-num">
              <div className="text-[10px] uppercase text-rose-100">Coverage</div>
              <div className="text-sm font-bold">{rescue.coverage_pct}%</div>
            </div>
            <button
              id="rescue-book-all-btn"
              type="button"
              onClick={onBookAll}
              disabled={bookingBusy}
              className="rounded-lg bg-white px-3 py-2 text-xs font-bold text-rose-700 shadow-xs transition hover:bg-rose-50 disabled:opacity-60"
            >
              {t(lang, 'bookAllLegs')}
            </button>
          </div>
        </div>
      </div>

      {/* Allocation summary bar */}
      <div className="border-b border-slate-100 bg-rose-50/40 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
          <span className="font-semibold">
            {rescue.allocated_tonnes}t / {rescue.requested_tonnes}t allocated across{' '}
            <strong className="text-slate-900">{rescue.facility_count} facilities</strong>
          </span>
          <span className="font-mono-num font-bold text-slate-900">
            Total Est. {formatINR(rescue.total_estimated_cost_inr)}
          </span>
        </div>
        <div className="mt-2 flex h-3 w-full overflow-hidden rounded-full bg-slate-200/80">
          {rescue.legs.map((leg, idx) => {
            const pct = (leg.allocated_tonnes / Math.max(0.1, rescue.requested_tonnes)) * 100;
            return (
              <div
                key={leg.zone_id}
                className={`${LEG_COLORS[idx % LEG_COLORS.length]} transition-all`}
                style={{ width: `${pct}%` }}
                title={`Leg ${leg.leg_number}: ${leg.facility_name} — ${leg.allocated_tonnes}t`}
              />
            );
          })}
        </div>
        {rescue.shortfall_tonnes > 0 && (
          <p className="mt-1.5 text-[11px] font-semibold text-rose-700">
            Remaining shortfall: {rescue.shortfall_tonnes}t (expand search window or split across dates).
          </p>
        )}
      </div>

      {/* Leg cards */}
      <div className="divide-y divide-slate-100">
        {rescue.legs.map((leg, idx) => (
          <div
            key={leg.zone_id}
            onClick={() => onFocusLeg(leg.facility_id)}
            className="flex cursor-pointer flex-col gap-3 px-4 py-3.5 transition hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-3">
              <span
                className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono-num text-xs font-bold text-white ${
                  LEG_COLORS[idx % LEG_COLORS.length]
                }`}
              >
                {leg.leg_number}
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <h4 className="text-sm font-bold text-slate-900">{leg.facility_name}</h4>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-slate-600">
                    {leg.zone_name}
                  </span>
                  <span className="rounded-full bg-teal-50 px-2 py-0.5 font-mono-num text-[10px] font-bold text-teal-800">
                    Score {leg.score}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3 text-slate-400" />
                    {leg.town}, {leg.district} ({leg.distance_km} km)
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono-num">
                    <ThermometerSnowflake className="h-3 w-3 text-cyan-600" />
                    {leg.min_temp_c}°C to {leg.max_temp_c}°C
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono-num text-slate-500">
                    <Route className="h-3 w-3" />
                    {leg.lat.toFixed(3)}, {leg.lng.toFixed(3)}
                  </span>
                </div>
                <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-slate-500">
                  <Lock className="h-2.5 w-2.5" />
                  {leg.operator_name} · {leg.operator_phone}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
              <div className="text-left sm:text-right">
                <div className="inline-flex items-center gap-1 font-mono-num text-sm font-bold text-slate-900">
                  <Truck className="h-3.5 w-3.5 text-rose-600" />
                  {leg.allocated_tonnes}t
                </div>
                <div className="font-mono-num text-[11px] text-slate-500">
                  Est. {formatINR(leg.estimated_cost_inr)}
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onBookLeg(leg);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition hover:border-teal-500 hover:bg-teal-50 hover:text-teal-800"
              >
                {t(lang, 'bookLeg')} {leg.leg_number}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
