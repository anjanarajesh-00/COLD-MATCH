import React from 'react';
import { Lock, Route, SlidersHorizontal, X, Zap } from 'lucide-react';

interface RankingModalProps {
  open: boolean;
  onClose: () => void;
}

export const RankingModal: React.FC<RankingModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-200">
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-5 py-4">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4.5 w-4.5 text-teal-700" />
            <h3 className="text-base font-extrabold text-slate-900">ColdMatch Score (0–100) Model</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs leading-relaxed text-slate-700 sm:text-sm">
          <p>
            Every chamber is scored deterministically from <strong>0 to 100</strong> using four transparent signals.
            Weights adapt automatically based on the selected urgency mode:
          </p>

          <div className="overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2">Urgency Mode</th>
                  <th className="px-3 py-2 font-mono-num">Thermal Fit</th>
                  <th className="px-3 py-2 font-mono-num">Distance</th>
                  <th className="px-3 py-2 font-mono-num">Price</th>
                  <th className="px-3 py-2 font-mono-num">Reliability</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono-num">
                <tr>
                  <td className="px-3 py-2 font-sans font-semibold text-teal-800">Normal</td>
                  <td className="px-3 py-2">40%</td>
                  <td className="px-3 py-2">30%</td>
                  <td className="px-3 py-2">20%</td>
                  <td className="px-3 py-2">10%</td>
                </tr>
                <tr>
                  <td className="px-3 py-2 font-sans font-semibold text-amber-700">High</td>
                  <td className="px-3 py-2">50%</td>
                  <td className="px-3 py-2">25%</td>
                  <td className="px-3 py-2">15%</td>
                  <td className="px-3 py-2">10%</td>
                </tr>
                <tr className="bg-rose-50/40">
                  <td className="px-3 py-2 font-sans font-bold text-rose-700">Emergency</td>
                  <td className="px-3 py-2 font-bold">60%</td>
                  <td className="px-3 py-2 font-bold">20%</td>
                  <td className="px-3 py-2 font-bold">10%</td>
                  <td className="px-3 py-2 font-bold">10%</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="space-y-2.5 rounded-xl bg-slate-50 p-3.5 border border-slate-200/80 text-xs">
            <div className="flex items-start gap-2">
              <Zap className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <p>
                <strong>Emergency 0.9× bonus:</strong> For chambers marked same-day ready, Emergency mode multiplies
                the penalty gap (100 − base score) by 0.9, prioritizing immediate thermal intake.
              </p>
            </div>
            <div className="flex items-start gap-2">
              <Route className="mt-0.5 h-4 w-4 shrink-0 text-cyan-600" />
              <p>
                <strong>Multi-facility Rescue Match:</strong> Triggered automatically when no single compatible
                chamber fits the requested load, splitting tonnage across top chambers with dashed map polylines.
              </p>
            </div>
            <div className="flex items-start gap-2">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <p>
                <strong>Privacy & atomic bookings:</strong> Operator name, phone, and email are masked across search,
                map, and assistant until a booking is atomically accepted via SQLite <code>BEGIN IMMEDIATE</code>.
              </p>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Got it
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
