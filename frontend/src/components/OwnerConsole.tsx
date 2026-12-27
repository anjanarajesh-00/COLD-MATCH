import React, { useState } from 'react';
import {
  Activity,
  Building2,
  CheckCircle2,
  Edit3,
  IndianRupee,
  Layers,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import type { Lang, OwnerInsightsResponse, User } from '../types';
import { formatINR, t } from '../i18n';

interface OwnerConsoleProps {
  lang: Lang;
  user: User | null;
  insights: OwnerInsightsResponse | null;
  loading: boolean;
  onRefresh: () => void;
  onBulkUpdate: (payload: {
    zone_id: number;
    start_date: string;
    end_date: string;
    available_tonnes: number;
    total_tonnes?: number;
  }) => Promise<void>;
  onOpenAuth: () => void;
  onJumpToBookings: () => void;
}

function idleCellClass(idlePct: number): string {
  if (idlePct >= 75) return 'bg-emerald-500 text-white';
  if (idlePct >= 50) return 'bg-teal-400 text-slate-900';
  if (idlePct >= 25) return 'bg-amber-300 text-slate-900';
  return 'bg-rose-500 text-white';
}

export const OwnerConsole: React.FC<OwnerConsoleProps> = ({
  lang,
  user,
  insights,
  loading,
  onRefresh,
  onBulkUpdate,
  onOpenAuth,
  onJumpToBookings,
}) => {
  const allZones = (insights?.facilities || []).flatMap((f) =>
    f.zones.map((z) => ({ ...z, facility_name: f.name })),
  );
  const [zoneId, setZoneId] = useState<number | ''>('');
  const [startDate, setStartDate] = useState(() => insights?.days?.[0] || new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => insights?.days?.[6] || new Date().toISOString().slice(0, 10));
  const [availableTonnes, setAvailableTonnes] = useState<number>(15);
  const [totalTonnes, setTotalTonnes] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  React.useEffect(() => {
    if (allZones.length > 0 && zoneId === '') {
      setZoneId(allZones[0].id);
      setAvailableTonnes(allZones[0].total_capacity_tonnes);
    }
    if (insights?.days?.length) {
      setStartDate((prev) => prev || insights.days[0]);
      setEndDate((prev) => prev || insights.days[Math.min(6, insights.days.length - 1)]);
    }
  }, [insights, allZones.length, zoneId]);

  if (!user || (user.role !== 'owner' && user.role !== 'dual')) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <div className="surface-card rounded-2xl p-8 text-center">
          <Building2 className="mx-auto h-10 w-10 text-teal-600" />
          <h2 className="mt-3 text-lg font-extrabold text-slate-900">Operator access required</h2>
          <p className="mt-1.5 text-sm text-slate-600">
            Sign in with <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">owner@coolmatch.in</code> or{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">dual@coolmatch.in</code> (password{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">demo</code>) to view the 14-day idle heatstrip
            and bulk capacity editor.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="mt-5 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
          >
            {t(lang, 'signIn')}
          </button>
        </div>
      </div>
    );
  }

  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (zoneId === '') return;
    setSaving(true);
    setMsg(null);
    try {
      await onBulkUpdate({
        zone_id: Number(zoneId),
        start_date: startDate,
        end_date: endDate,
        available_tonnes: Number(availableTonnes),
        total_tonnes: totalTonnes.trim() ? Number(totalTonnes) : undefined,
      });
      setMsg({ kind: 'ok', text: `Updated capacity from ${startDate} to ${endDate}. Heatstrip refreshed.` });
    } catch (err: any) {
      setMsg({ kind: 'err', text: err?.message || 'Failed to update capacity.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
            {t(lang, 'ownerTitle')}
          </h2>
          <p className="mt-1 text-xs text-slate-600 sm:text-sm">{t(lang, 'ownerDesc')}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onJumpToBookings}
            className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100"
          >
            Pending Requests ({insights?.kpis.pending_bookings ?? 0})
          </button>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-teal-300"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      {insights && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="surface-card rounded-2xl p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Facilities / Zones</span>
              <Layers className="h-4 w-4 text-teal-600" />
            </div>
            <div className="mt-2 font-mono-num text-2xl font-extrabold text-slate-900">
              {insights.kpis.facility_count}{' '}
              <span className="text-base font-semibold text-slate-400">/ {insights.kpis.zone_count}</span>
            </div>
          </div>

          <div className="surface-card rounded-2xl p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Avg Utilization (14d)</span>
              <Activity className="h-4 w-4 text-cyan-600" />
            </div>
            <div className="mt-2 font-mono-num text-2xl font-extrabold text-slate-900">
              {insights.kpis.avg_utilization_pct}%
            </div>
          </div>

          <div className="surface-card rounded-2xl p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Idle Capacity (14d t·d)</span>
              <Building2 className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="mt-2 font-mono-num text-2xl font-extrabold text-emerald-700">
              {insights.kpis.total_idle_tonnes_14d}t
            </div>
          </div>

          <div className="surface-card rounded-2xl p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Accepted Revenue</span>
              <IndianRupee className="h-4 w-4 text-amber-600" />
            </div>
            <div className="mt-2 font-mono-num text-2xl font-extrabold text-slate-900">
              {formatINR(insights.kpis.projected_revenue_inr)}
            </div>
          </div>
        </div>
      )}

      {/* Bulk Capacity Editor */}
      <form onSubmit={handleBulkSubmit} className="surface-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Edit3 className="h-4 w-4 text-teal-700" />
            <h3 className="text-sm font-bold text-slate-900">{t(lang, 'bulkEditor')}</h3>
          </div>
          <span className="text-[11px] text-slate-500">
            Update up to 30 rolling days atomically in SQLite WAL
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <label className="block lg:col-span-2">
            <span className="mb-1 block text-[11px] font-semibold text-slate-600">Facility & Zone</span>
            <select
              id="bulk-zone-select"
              value={zoneId}
              onChange={(e) => setZoneId(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-800 focus:border-teal-500 focus:bg-white focus:outline-none"
            >
              {allZones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.facility_name} — {z.name} ({z.min_temp_c}° to {z.max_temp_c}°C)
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold text-slate-600">From</span>
            <input
              id="bulk-start-date"
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="font-mono-num w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-semibold focus:border-teal-500 focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold text-slate-600">To</span>
            <input
              id="bulk-end-date"
              type="date"
              required
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="font-mono-num w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-semibold focus:border-teal-500 focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-[11px] font-semibold text-slate-600">Free Tonnes</span>
            <input
              id="bulk-available-input"
              type="number"
              step="0.5"
              min="0"
              max="500"
              required
              value={availableTonnes}
              onChange={(e) => setAvailableTonnes(Number(e.target.value))}
              className="font-mono-num w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-semibold focus:border-teal-500 focus:outline-none"
            />
          </label>

          <div className="flex items-end gap-2">
            <label className="block flex-1">
              <span className="mb-1 block text-[11px] font-semibold text-slate-600">Total (opt)</span>
              <input
                type="number"
                step="0.5"
                min="1"
                max="500"
                placeholder="Keep"
                value={totalTonnes}
                onChange={(e) => setTotalTonnes(e.target.value)}
                className="font-mono-num w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-semibold focus:border-teal-500 focus:outline-none"
              />
            </label>
            <button
              id="bulk-save-btn"
              type="submit"
              disabled={saving}
              className="h-[34px] rounded-lg bg-teal-700 px-3.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {saving ? '…' : 'Apply'}
            </button>
          </div>
        </div>

        {msg && (
          <div
            className={`mt-3 flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold ${
              msg.kind === 'ok'
                ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            {msg.kind === 'ok' ? <CheckCircle2 className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5" />}
            {msg.text}
          </div>
        )}
      </form>

      {/* 14-day Idle Capacity Heatstrip (uses Tailwind v4 sm:grid-cols-14!) */}
      <div className="surface-card rounded-2xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">{t(lang, 'heatstripTitle')}</h3>
          <div className="flex items-center gap-3 text-[10px] font-semibold text-slate-600">
            <span className="flex items-center gap-1">
              <span className="h-3 w-3 rounded bg-emerald-500" /> ≥75% idle
            </span>
            <span className="flex items-center gap-1">
              <span className="h-3 w-3 rounded bg-teal-400" /> 50–74%
            </span>
            <span className="flex items-center gap-1">
              <span className="h-3 w-3 rounded bg-amber-300" /> 25–49%
            </span>
            <span className="flex items-center gap-1">
              <span className="h-3 w-3 rounded bg-rose-500" /> &lt;25% idle
            </span>
          </div>
        </div>

        <div className="space-y-5">
          {insights?.facilities.map((fac) => (
            <div key={fac.id} className="space-y-3 border-t border-slate-100 pt-4 first:border-t-0 first:pt-0">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">{fac.name}</h4>
                  <p className="text-[11px] text-slate-500">
                    {fac.town}, {fac.district} · <span className="font-mono-num">{fac.code}</span>
                  </p>
                </div>
              </div>

              {fac.zones.map((z) => (
                <div key={z.id} className="rounded-xl bg-slate-50/80 p-3 border border-slate-200/60">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-800">
                      {z.name}{' '}
                      <span className="font-mono-num text-[11px] text-slate-500">
                        ({z.min_temp_c}° to {z.max_temp_c}°C · {z.total_capacity_tonnes}t cap)
                      </span>
                    </span>
                    <span className="font-mono-num text-[11px] font-semibold text-slate-600">
                      Avg used {z.avg_utilization_pct}% · Idle {z.idle_tonnes_14d}t·d
                    </span>
                  </div>

                  {/* Verified Tailwind v4 sm:grid-cols-14 layout */}
                  <div className="grid grid-cols-7 gap-1 sm:grid-cols-14">
                    {z.heatstrip.map((day) => (
                      <div
                        key={day.date}
                        className={`rounded-md p-1.5 text-center transition hover:scale-105 ${idleCellClass(
                          day.idle_pct,
                        )}`}
                        title={`${day.date}: ${day.available_tonnes}t free / ${day.total_tonnes}t (${day.utilization_pct}% used)`}
                      >
                        <div className="font-mono-num text-[9px] font-semibold opacity-80">
                          {day.label}
                        </div>
                        <div className="font-mono-num text-[11px] font-extrabold leading-tight">
                          {day.available_tonnes}t
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
