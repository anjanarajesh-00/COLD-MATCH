import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Lock,
  MapPin,
  ShieldCheck,
  ThermometerSnowflake,
  Zap,
} from 'lucide-react';
import type { Lang, MatchResponse, MatchResult, RescueLeg } from '../types';
import { formatINR, t } from '../i18n';
import { RescueMatchCard } from './RescueMatchCard';

interface ResultsPanelProps {
  lang: Lang;
  matchData: MatchResponse | null;
  loading: boolean;
  selectedFacilityId: number | null;
  onSelectFacility: (facilityId: number) => void;
  onBookMatch: (item: MatchResult) => void;
  onBookRescueLeg: (leg: RescueLeg) => void;
  onBookAllRescue: () => void;
  bookingBusy: boolean;
}

function scoreColor(score: number): string {
  if (score >= 85) return 'bg-emerald-50 text-emerald-800 border-emerald-200';
  if (score >= 70) return 'bg-teal-50 text-teal-800 border-teal-200';
  return 'bg-amber-50 text-amber-800 border-amber-200';
}

export const ResultsPanel: React.FC<ResultsPanelProps> = ({
  lang,
  matchData,
  loading,
  selectedFacilityId,
  onSelectFacility,
  onBookMatch,
  onBookRescueLeg,
  onBookAllRescue,
  bookingBusy,
}) => {
  const [expandedId, setExpandedId] = useState<number | null>(null);

  if (loading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3].map((n) => (
          <div key={n} className="surface-card h-36 animate-pulse rounded-2xl bg-white/80 p-4" />
        ))}
      </div>
    );
  }

  if (!matchData) {
    return (
      <div className="surface-card rounded-2xl p-8 text-center">
        <ThermometerSnowflake className="mx-auto h-8 w-8 text-teal-500" />
        <h3 className="mt-3 text-sm font-bold text-slate-900">Ready to match cold storage</h3>
        <p className="mt-1 text-xs text-slate-500">
          Enter a query above in English, Malayalam, or Manglish to see ranked chambers.
        </p>
      </div>
    );
  }

  const { query, matches, rescue_match } = matchData;
  const prof = query.commodity_profile;

  return (
    <div className="space-y-4">
      {/* Compact query summary strip */}
      <div className="surface-card flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold text-slate-900">
            {query.quantity_tonnes}t {lang === 'ml' ? prof.name_ml : prof.name}
          </span>
          <span className="rounded bg-cyan-50 border border-cyan-200/70 px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-cyan-800">
            {prof.min_temp_c}°C to {prof.max_temp_c}°C
          </span>
          <span className="text-slate-500">
            near <strong className="text-slate-700">{query.origin.name}</strong> · {query.duration_days}d
          </span>
        </div>
        <div className="flex items-center gap-2 font-mono-num text-[11px] font-semibold text-slate-600">
          <span>
            {rescue_match
              ? `Rescue split (${rescue_match.facility_count} hubs)`
              : `${matches.length} single-chamber match${matches.length === 1 ? '' : 'es'}`}
          </span>
        </div>
      </div>

      {/* Rescue Match card when triggered */}
      {rescue_match && (
        <RescueMatchCard
          lang={lang}
          rescue={rescue_match}
          onBookLeg={onBookRescueLeg}
          onBookAll={onBookAllRescue}
          onFocusLeg={onSelectFacility}
          bookingBusy={bookingBusy}
        />
      )}

      {/* Standard single-chamber matches */}
      {matches.map((m, idx) => {
        const isExpanded = expandedId === m.zone_id || (idx === 0 && expandedId === null && !rescue_match);
        const isSelected = selectedFacilityId === m.facility_id;
        const bd = m.breakdown;

        return (
          <article
            key={m.zone_id}
            id={`match-card-${m.facility_code}`}
            onClick={() => onSelectFacility(m.facility_id)}
            className={`surface-card cursor-pointer overflow-hidden rounded-2xl transition ${
              isSelected ? 'ring-2 ring-teal-500 border-teal-300' : 'hover:border-teal-200'
            }`}
          >
            <div className="p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-white">
                      #{idx + 1}
                    </span>
                    <h3 className="text-sm font-bold text-slate-900 sm:text-base">
                      {m.facility_name}
                    </h3>
                    {m.same_day_ready && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                        <Zap className="h-2.5 w-2.5" />
                        Same-day
                      </span>
                    )}
                    {bd.same_day_bonus_applied && (
                      <span className="rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 font-mono-num text-[10px] font-bold text-rose-700">
                        0.9× bonus
                      </span>
                    )}
                  </div>

                  <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                    <span className="font-semibold text-teal-800">{m.zone_name}</span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3 text-slate-400" />
                      {m.town}, {m.district} · <strong className="font-mono-num">{m.distance_km} km</strong>
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono-num">
                      <ThermometerSnowflake className="h-3 w-3 text-cyan-600" />
                      {m.min_temp_c}°C to {m.max_temp_c}°C
                    </span>
                  </p>

                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {m.certifications.slice(0, 4).map((cert) => (
                      <span
                        key={cert}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600"
                      >
                        <ShieldCheck className="h-2.5 w-2.5 text-teal-600" />
                        {cert}
                      </span>
                    ))}
                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-200/80 bg-amber-50/70 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                      <Lock className="h-2.5 w-2.5" />
                      {m.operator_name} · {m.operator_phone}
                    </span>
                  </div>
                </div>

                {/* Score badge */}
                <div
                  className={`shrink-0 rounded-xl border px-3 py-1.5 text-center ${scoreColor(m.score)}`}
                >
                  <div className="font-mono-num text-xl font-extrabold leading-none">
                    {m.score.toFixed(1)}
                  </div>
                  <div className="mt-0.5 text-[9px] font-bold uppercase tracking-wider opacity-80">
                    / 100
                  </div>
                </div>
              </div>

              {/* Capacity + price + CTA row */}
              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      Available
                    </div>
                    <div className="font-mono-num font-bold text-emerald-700">
                      {m.available_tonnes}t{' '}
                      <span className="font-normal text-slate-400">/ {m.total_capacity_tonnes}t</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      Rate
                    </div>
                    <div className="font-mono-num font-bold text-slate-800">
                      ₹{Math.round(m.rate_per_tonne_day_inr)}/t/d
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      Est. Total
                    </div>
                    <div className="font-mono-num font-bold text-slate-900">
                      {formatINR(m.estimated_cost_inr)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setExpandedId(isExpanded ? -1 : m.zone_id);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-teal-300 hover:text-teal-800"
                  >
                    {isExpanded ? (
                      <>
                        {t(lang, 'hideBreakdown')}
                        <ChevronUp className="h-3.5 w-3.5" />
                      </>
                    ) : (
                      <>
                        {t(lang, 'scoreBreakdown')}
                        <ChevronDown className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                  <button
                    id={`book-btn-${m.facility_code}`}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onBookMatch(m);
                    }}
                    className="rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-teal-800"
                  >
                    {t(lang, 'requestBooking')}
                  </button>
                </div>
              </div>
            </div>

            {/* Expandable ScoreBreakdown */}
            {isExpanded && (
              <div className="border-t border-slate-200/80 bg-slate-50/90 px-4 py-3.5">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    {
                      label: t(lang, 'tempFit'),
                      val: bd.temp_score,
                      weight: Math.round(bd.weights.temp_fit * 100),
                      contrib: bd.weighted_contributions.temp_fit,
                      bar: 'bg-cyan-600',
                    },
                    {
                      label: t(lang, 'distance'),
                      val: bd.distance_score,
                      weight: Math.round(bd.weights.distance * 100),
                      contrib: bd.weighted_contributions.distance,
                      bar: 'bg-teal-500',
                    },
                    {
                      label: t(lang, 'price'),
                      val: bd.price_score,
                      weight: Math.round(bd.weights.price * 100),
                      contrib: bd.weighted_contributions.price,
                      bar: 'bg-amber-400',
                    },
                    {
                      label: t(lang, 'reliability'),
                      val: bd.reliability_score,
                      weight: Math.round(bd.weights.reliability * 100),
                      contrib: bd.weighted_contributions.reliability,
                      bar: 'bg-slate-600',
                    },
                  ].map((f) => (
                    <div key={f.label} className="rounded-lg bg-white p-2.5 border border-slate-200/70">
                      <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500">
                        <span>{f.label}</span>
                        <span className="font-mono-num">{f.weight}% wt</span>
                      </div>
                      <div className="mt-1 flex items-baseline justify-between font-mono-num">
                        <span className="text-sm font-bold text-slate-900">{f.val}</span>
                        <span className="text-[10px] text-teal-700">+{f.contrib} pts</span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div className={`h-full ${f.bar}`} style={{ width: `${f.val}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
                <ul className="mt-3 space-y-1 text-[11px] text-slate-600">
                  {(lang === 'ml' ? bd.reasons_ml : bd.reasons_en).map((r, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-500" />
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 flex items-center gap-1 text-[10px] font-medium text-slate-500">
                  <Lock className="h-2.5 w-2.5" />
                  {t(lang, 'contactMasked')} · {m.operator_email}
                </p>
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
};
