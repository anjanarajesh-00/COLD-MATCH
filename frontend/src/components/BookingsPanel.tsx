import React, { useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Lock,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  ShieldAlert,
  Unlock,
  XCircle,
} from 'lucide-react';
import type { Booking, Lang, User } from '../types';
import { formatINR, t } from '../i18n';

interface BookingsPanelProps {
  lang: Lang;
  user: User | null;
  bookings: Booking[];
  loading: boolean;
  actionError: string | null;
  actionSuccess: string | null;
  onRefresh: () => void;
  onAccept: (id: number) => void;
  onReject: (id: number) => void;
  onCancel: (id: number) => void;
  onOpenAuth: () => void;
}

const STATUS_BADGE: Record<Booking['status'], string> = {
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  accepted: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  rejected: 'bg-slate-100 text-slate-600 border-slate-200',
  cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
};

export const BookingsPanel: React.FC<BookingsPanelProps> = ({
  lang,
  user,
  bookings,
  loading,
  actionError,
  actionSuccess,
  onRefresh,
  onAccept,
  onReject,
  onCancel,
  onOpenAuth,
}) => {
  const [filter, setFilter] = useState<'all' | Booking['status']>('all');

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <div className="surface-card rounded-2xl p-8 text-center">
          <ClipboardList className="mx-auto h-10 w-10 text-teal-600" />
          <h2 className="mt-3 text-lg font-extrabold text-slate-900">Sign in to manage bookings</h2>
          <p className="mt-1.5 text-sm text-slate-600">
            Use demo accounts <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">farmer@coolmatch.in</code>,{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">owner@coolmatch.in</code>, or{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">dual@coolmatch.in</code> (password{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">demo</code>).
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

  const filtered = filter === 'all' ? bookings : bookings.filter((b) => b.status === filter);

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
            {t(lang, 'bookingsTitle')}
          </h2>
          <p className="mt-1 text-xs text-slate-600 sm:text-sm">{t(lang, 'bookingsDesc')}</p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-teal-300 hover:text-teal-800"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Feedback banners */}
      {actionError && (
        <div
          id="booking-action-error"
          className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}
      {actionSuccess && (
        <div
          id="booking-action-success"
          className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* Status filter pills */}
      <div className="mt-5 flex flex-wrap gap-2">
        {(['all', 'pending', 'accepted', 'cancelled', 'rejected'] as const).map((st) => {
          const count = st === 'all' ? bookings.length : bookings.filter((b) => b.status === st).length;
          return (
            <button
              key={st}
              type="button"
              onClick={() => setFilter(st)}
              className={`rounded-full border px-3 py-1 text-xs font-semibold capitalize transition ${
                filter === st
                  ? 'border-teal-700 bg-teal-700 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-teal-300'
              }`}
            >
              {st} <span className="font-mono-num opacity-80">({count})</span>
            </button>
          );
        })}
      </div>

      {/* Bookings list */}
      <div className="mt-4 space-y-3">
        {filtered.length === 0 ? (
          <div className="surface-card rounded-2xl p-8 text-center text-sm text-slate-500">
            No {filter === 'all' ? '' : filter} bookings found.
          </div>
        ) : (
          filtered.map((b) => (
            <article
              key={b.id}
              id={`booking-card-${b.booking_ref}`}
              className="surface-card overflow-hidden rounded-2xl"
            >
              <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-num text-xs font-bold text-slate-500">
                      {b.booking_ref}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${STATUS_BADGE[b.status]}`}
                    >
                      {b.status}
                    </span>
                    {b.rescue_group_id && (
                      <span className="rounded bg-rose-50 border border-rose-200 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-rose-700">
                        Rescue {b.rescue_group_id}
                      </span>
                    )}
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                      {b.urgency}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900">
                    {b.facility_name}{' '}
                    <span className="text-sm font-medium text-teal-700">· {b.zone_name}</span>
                  </h3>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                    <span className="font-semibold text-slate-800">
                      {b.quantity_tonnes}t {b.commodity_label}
                    </span>
                    <span className="font-mono-num">
                      {b.start_date} · {b.duration_days} day(s)
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3 text-slate-400" />
                      {b.address}
                    </span>
                    <span className="font-mono-num font-bold text-slate-900">
                      {formatINR(b.estimated_cost_inr)}
                    </span>
                  </div>

                  {b.is_owner_view && (
                    <div className="text-xs text-slate-500">
                      Shipper: <strong className="text-slate-700">{b.farmer_name}</strong> ({b.farmer_email})
                    </div>
                  )}

                  {b.notes && <p className="text-xs italic text-slate-500">“{b.notes}”</p>}
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {b.is_owner_view && b.status === 'pending' && (
                    <>
                      <button
                        id={`accept-booking-${b.id}`}
                        type="button"
                        onClick={() => onAccept(b.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Accept (Atomic)
                      </button>
                      <button
                        id={`reject-booking-${b.id}`}
                        type="button"
                        onClick={() => onReject(b.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Reject
                      </button>
                    </>
                  )}
                  {(b.status === 'pending' || b.status === 'accepted') && (
                    <button
                      id={`cancel-booking-${b.id}`}
                      type="button"
                      onClick={() => onCancel(b.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      {b.status === 'accepted' ? 'Cancel & Restore' : 'Cancel'}
                    </button>
                  )}
                </div>
              </div>

              {/* Operator contact unlock strip */}
              <div
                className={`flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5 text-xs ${
                  b.contact_unlocked
                    ? 'border-emerald-200/80 bg-emerald-50/60 text-emerald-900'
                    : 'border-slate-100 bg-slate-50 text-slate-500'
                }`}
              >
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    {b.contact_unlocked ? (
                      <Unlock className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Lock className="h-3.5 w-3.5 text-amber-600" />
                    )}
                    {b.operator_name}
                  </span>
                  {b.contact_unlocked ? (
                    <>
                      <a
                        href={`tel:${b.operator_phone}`}
                        className="inline-flex items-center gap-1 font-mono-num font-semibold text-emerald-800 hover:underline"
                      >
                        <Phone className="h-3 w-3" />
                        {b.operator_phone}
                      </a>
                      <a
                        href={`mailto:${b.operator_email}`}
                        className="inline-flex items-center gap-1 font-medium text-emerald-800 hover:underline"
                      >
                        <Mail className="h-3 w-3" />
                        {b.operator_email}
                      </a>
                    </>
                  ) : (
                    <span className="font-mono-num">
                      {b.operator_phone} · {b.operator_email}
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-medium opacity-80">{b.privacy_note}</span>
              </div>
            </article>
          ))
        )}
      </div>
    </div>
  );
};
