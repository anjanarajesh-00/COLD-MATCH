import React, { useState } from 'react';
import {
  AlertOctagon,
  ArrowRight,
  Building2,
  Fish,
  Lock,
  MapPin,
  Mic,
  Route,
  ShieldCheck,
  Sprout,
  ThermometerSnowflake,
  Zap,
} from 'lucide-react';
import type { Lang, Urgency } from '../types';
import { URGENCY_WEIGHTS } from '../i18n';

interface HomePageProps {
  lang: Lang;
  onOpenSearch: (presetQuery?: string) => void;
  onOpenOwner: () => void;
  onOpenRanking: () => void;
}

const COMMODITY_SHORTCUTS = [
  { label: 'Fresh Fish', ml: 'പച്ച മീൻ', temp: '-1° to 2°C', query: '5t fish Alappuzha', icon: Fish },
  { label: 'Prawns & Shrimp', ml: 'ചെമ്മീൻ', temp: '-2° to 1°C', query: '10t chemmeen kochi adyantharam 2 divasam', icon: Fish },
  { label: 'Nendran Banana', ml: 'നേന്ത്രപ്പഴം', temp: '12° to 15°C', query: '6t nendran banana Kottayam 4 days', icon: Sprout },
  { label: 'Fresh Vegetables', ml: 'പച്ചക്കറികൾ', temp: '2° to 6°C', query: '4t vegetables Palakkad 3 days', icon: Sprout },
];

export const HomePage: React.FC<HomePageProps> = ({
  lang,
  onOpenSearch,
  onOpenOwner,
  onOpenRanking,
}) => {
  const [previewUrgency, setPreviewUrgency] = useState<Urgency>('normal');
  const weights = URGENCY_WEIGHTS[previewUrgency];

  return (
    <div className="bg-[#f4f8fa]">
      {/* Hero section */}
      <section className="hero-frost border-b border-slate-200/80">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-12 lg:py-20">
          <div className="lg:col-span-6">
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl lg:text-[44px] lg:leading-[1.12]">
              {lang === 'ml'
                ? 'കേരളത്തിലെ തണുത്ത സംഭരണ ശൃംഖലയിലേക്ക് വിശ്വസനീയമായ വഴി'
                : 'Keep Kerala’s catch and harvest fresh from harbour to market.'}
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base">
              {lang === 'ml'
                ? 'ഇംഗ്ലീഷ്, മലയാളം, മംഗ്ലീഷ് എന്നിവയിൽ കോൾഡ് സ്റ്റോറേജ് കണ്ടെത്തുക. വ്യക്തമായ 0–100 സ്കോറുകളും റെസ്ക്യൂ മാച്ച് വിഭജനവും സ്വകാര്യതാ സുരക്ഷയോടെ ലഭ്യമാണ്.'
                : 'CoolMatch Kerala pairs fisheries cooperatives, farmers, and exporters with verified cold-storage chambers across all 14 districts — with transparent 0–100 scoring, instant multi-facility Rescue Match splits, and operator privacy until acceptance.'}
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                id="home-cta-search"
                type="button"
                onClick={() => onOpenSearch('5t fish Alappuzha')}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white shadow-sm shadow-teal-900/15 transition hover:bg-teal-800"
              >
                {lang === 'ml' ? 'സംഭരണം കണ്ടെത്തുക' : 'Find Cold Storage'}
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                id="home-cta-rescue"
                type="button"
                onClick={() => onOpenSearch('50t fish Alappuzha urgent')}
                className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-white px-5 py-3 text-sm font-semibold text-rose-700 shadow-xs transition hover:border-rose-300 hover:bg-rose-50"
              >
                <AlertOctagon className="h-4 w-4" />
                {lang === 'ml' ? 'റെസ്ക്യൂ മാച്ച് (50 ടൺ)' : 'Try Rescue Match (50t)'}
              </button>
            </div>

            {/* Clean stats strip */}
            <dl className="mt-9 grid max-w-lg grid-cols-3 gap-4 border-t border-slate-200/80 pt-6">
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {lang === 'ml' ? 'കേന്ദ്രങ്ങൾ' : 'Verified Hubs'}
                </dt>
                <dd className="mt-1 font-mono-num text-2xl font-extrabold text-slate-900">20</dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {lang === 'ml' ? 'ചേമ്പറുകൾ' : 'Cold Chambers'}
                </dt>
                <dd className="mt-1 font-mono-num text-2xl font-extrabold text-slate-900">34</dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {lang === 'ml' ? 'ജില്ലകൾ' : 'Districts'}
                </dt>
                <dd className="mt-1 font-mono-num text-2xl font-extrabold text-teal-700">14</dd>
              </div>
            </dl>
          </div>

          <div className="lg:col-span-6">
            <div className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-2 shadow-xl shadow-slate-900/8">
              <img
                src="/images/hero-kerala.jpg"
                alt="Modern coastal Kerala cold-storage facility at morning light"
                className="aspect-[16/10] w-full rounded-2xl object-cover"
              />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                  <MapPin className="h-3.5 w-3.5 text-teal-700" />
                  {lang === 'ml' ? 'ആലപ്പുഴ മുതൽ കാസർഗോഡ് വരെ 22 പട്ടണങ്ങൾ' : '22 towns covered from Vizhinjam to Kasaragod'}
                </span>
                <span className="inline-flex items-center gap-1 font-mono-num text-[11px] font-semibold text-emerald-700">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  -25°C to +16°C
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How it works — 3 steps */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            {lang === 'ml' ? 'എങ്ങനെ പ്രവർത്തിക്കുന്നു' : 'From harvest alert to reserved chamber in three steps'}
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            {lang === 'ml'
              ? 'ലളിതവും സുതാര്യവുമായ ബുക്കിംഗ് പ്രക്രിയ.'
              : 'Every ranking decision and reservation rule stays visible to both shippers and facility operators.'}
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
          {[
            {
              step: '01',
              icon: Mic,
              title: lang === 'ml' ? 'എൻ / മലയാളം / മംഗ്ലീഷ് തിരയൽ' : 'Search naturally in EN, ML, or Manglish',
              desc:
                lang === 'ml'
                  ? 'ടൈപ്പ് ചെയ്തോ ശബ്ദത്തിലൂടെയോ നിങ്ങളുടെ ഉൽപ്പന്നം, അളവ്, സ്ഥലം, അടിയന്തിരത എന്നിവ നൽകുക.'
                  : 'Type or speak queries like "5t fish Alappuzha" or "ആലപ്പുഴയിൽ 5 ടൺ മീൻ നാളെ" — CoolMatch extracts produce, temperature band, load, and urgency.',
            },
            {
              step: '02',
              icon: ThermometerSnowflake,
              title: lang === 'ml' ? 'വ്യക്തമായ 0–100 സ്കോർ' : 'Inspect explainable 0–100 rankings',
              desc:
                lang === 'ml'
                  ? 'താപനില, ദൂരം, വില, വിശ്വാസ്യത എന്നിവയുടെ കൃത്യമായ കണക്കുകൾ കാണാം.'
                  : 'Review exact weighted points for thermal fit, distance, price, and uptime reliability. When no single chamber fits, Rescue Match automatically splits your load across nearby hubs.',
            },
            {
              step: '03',
              icon: Lock,
              title: lang === 'ml' ? 'സുരക്ഷിത ബുക്കിംഗ്' : 'Reserve safely with masked contacts',
              desc:
                lang === 'ml'
                  ? 'അംഗീകരിച്ചാൽ മാത്രമേ ശേഷി ലോക്ക് ചെയ്യുകയും ഓപ്പറേറ്റർ നമ്പർ തുറക്കുകയും ചെയ്യൂ.'
                  : 'Pending requests never lock space. Acceptance reserves daily tonnage atomically and unlocks direct operator phone, email, and gate address.',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.step} className="surface-card rounded-2xl p-6">
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700 border border-teal-200/70">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="font-mono-num text-xs font-bold text-slate-400">{item.step}</span>
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Supply chain showcase */}
      <section className="border-y border-slate-200/80 bg-white">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 py-14 sm:px-6 sm:py-16 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <div className="overflow-hidden rounded-3xl border border-slate-200/80 shadow-lg shadow-slate-900/6">
              <img
                src="/images/produce-bay.jpg"
                alt="Chilled Kerala produce crates with Nendran bananas, fresh vegetables, and seafood on ice"
                className="aspect-[4/3] w-full object-cover"
              />
            </div>
          </div>

          <div className="lg:col-span-7">
            <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              {lang === 'ml'
                ? 'മത്സ്യമേഖലയ്ക്കും കാർഷികോൽപ്പന്നങ്ങൾക്കും അനുയോജ്യമായ 14 പ്രൊഫൈലുകൾ'
                : '14 Kerala produce profiles with tailored temperature bands'}
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600 sm:text-base">
              {lang === 'ml'
                ? 'പച്ച മീൻ, ചെമ്മീൻ, നേന്ത്രപ്പഴം, മാമ്പഴം, കൈതച്ചക്ക, സുഗന്ധവ്യഞ്ജനങ്ങൾ, പാൽ എന്നിവയ്ക്ക് കൃത്യമായ താപനിലയും ആർദ്രതയും നിർണ്ണയിക്കുന്നു.'
                : 'From deep-frozen export tuna (-22°C) and iced harbour catch (0°C) to Nendran banana ripening vaults (12–15°C) and low-humidity cardamom rooms, jump directly into a pre-filled search below.'}
            </p>

            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {COMMODITY_SHORTCUTS.map((sc) => {
                const Icon = sc.icon;
                return (
                  <button
                    key={sc.query}
                    type="button"
                    onClick={() => onOpenSearch(sc.query)}
                    className="group flex items-center justify-between rounded-2xl border border-slate-200 bg-[#f8fbfc] p-4 text-left transition hover:border-teal-400 hover:bg-teal-50/40"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-teal-700 border border-slate-200 group-hover:border-teal-300">
                        <Icon className="h-4.5 w-4.5" />
                      </span>
                      <div>
                        <div className="text-sm font-bold text-slate-900">
                          {lang === 'ml' ? sc.ml : sc.label}
                        </div>
                        <div className="font-mono-num text-[11px] font-medium text-slate-500">
                          {sc.temp}
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-teal-700" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Interactive urgency weighting + Rescue Match / Privacy highlights */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Interactive weight explorer */}
          <div className="surface-card rounded-3xl p-6 sm:p-7 lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-extrabold text-slate-900">
                {lang === 'ml' ? 'അനുയോജ്യമായ സ്കോറിംഗ് ഭാരം' : 'Adaptive urgency scoring'}
              </h2>
              <button
                type="button"
                onClick={onOpenRanking}
                className="text-xs font-semibold text-teal-700 hover:underline"
              >
                {lang === 'ml' ? 'വിശദമായി കാണുക' : 'Full formula →'}
              </button>
            </div>
            <p className="mt-1.5 text-sm text-slate-600">
              Switch urgency modes to preview how CoolMatch re-weights every chamber in real time.
            </p>

            <div className="mt-5 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
              {(['normal', 'high', 'emergency'] as Urgency[]).map((mode) => {
                const active = previewUrgency === mode;
                const cls =
                  mode === 'emergency'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : mode === 'high'
                    ? 'bg-amber-500 text-white shadow-xs'
                    : 'bg-teal-700 text-white shadow-xs';
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setPreviewUrgency(mode)}
                    className={`rounded-lg py-2 text-xs font-bold capitalize transition ${
                      active ? cls : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {mode}
                  </button>
                );
              })}
            </div>

            <div className="mt-5 space-y-3">
              <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div className="bg-cyan-600 transition-all duration-300" style={{ width: `${weights.temp_fit}%` }} />
                <div className="bg-teal-500 transition-all duration-300" style={{ width: `${weights.distance}%` }} />
                <div className="bg-amber-400 transition-all duration-300" style={{ width: `${weights.price}%` }} />
                <div className="bg-slate-600 transition-all duration-300" style={{ width: `${weights.reliability}%` }} />
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 font-mono-num text-xs">
                <div className="rounded-xl bg-cyan-50/70 border border-cyan-100 px-3 py-2">
                  <div className="text-[10px] font-sans font-semibold text-cyan-800">Thermal Fit</div>
                  <div className="text-base font-extrabold text-slate-900">{weights.temp_fit}%</div>
                </div>
                <div className="rounded-xl bg-teal-50/70 border border-teal-100 px-3 py-2">
                  <div className="text-[10px] font-sans font-semibold text-teal-800">Distance</div>
                  <div className="text-base font-extrabold text-slate-900">{weights.distance}%</div>
                </div>
                <div className="rounded-xl bg-amber-50/70 border border-amber-100 px-3 py-2">
                  <div className="text-[10px] font-sans font-semibold text-amber-800">Price</div>
                  <div className="text-base font-extrabold text-slate-900">{weights.price}%</div>
                </div>
                <div className="rounded-xl bg-slate-100 border border-slate-200 px-3 py-2">
                  <div className="text-[10px] font-sans font-semibold text-slate-700">Reliability</div>
                  <div className="text-base font-extrabold text-slate-900">{weights.reliability}%</div>
                </div>
              </div>

              {weights.bonus && (
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700">
                  <Zap className="h-3.5 w-3.5" />
                  Emergency 0.9× penalty bonus boosts same-day-ready chambers
                </div>
              )}
            </div>
          </div>

          {/* Rescue Match + Operator Console cards */}
          <div className="grid grid-cols-1 gap-5 lg:col-span-6">
            <div className="surface-card flex flex-col justify-between rounded-3xl p-6">
              <div>
                <div className="flex items-center gap-2.5 text-rose-700">
                  <Route className="h-5 w-5" />
                  <h3 className="text-lg font-extrabold text-slate-900">Rescue Match multi-facility splits</h3>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  When a 50-tonne harbour landing exceeds every single chamber, Rescue Match automatically splits the tonnage across compatible Kerala hubs and plots every leg on the live map.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenSearch('50t fish Alappuzha urgent')}
                className="mt-4 inline-flex w-fit items-center gap-1.5 text-sm font-bold text-rose-700 hover:underline"
              >
                Launch 50t Rescue demo
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="surface-card flex flex-col justify-between rounded-3xl p-6">
              <div>
                <div className="flex items-center gap-2.5 text-teal-700">
                  <Building2 className="h-5 w-5" />
                  <h3 className="text-lg font-extrabold text-slate-900">Operator 14-day idle heatstrip</h3>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Facility operators spot idle cold-room days at a glance, bulk-update rolling capacity ranges, and review pending requests with one-click atomic approval.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenOwner}
                className="mt-4 inline-flex w-fit items-center gap-1.5 text-sm font-bold text-teal-700 hover:underline"
              >
                Open Operator Console
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Closing CTA */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
        <div className="overflow-hidden rounded-3xl bg-gradient-to-r from-teal-800 via-teal-700 to-cyan-700 px-6 py-10 text-white shadow-lg sm:flex sm:items-center sm:justify-between sm:px-10">
          <div className="max-w-xl">
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              {lang === 'ml' ? 'ഇന്നുതന്നെ സംഭരണം കണ്ടെത്തൂ' : 'Ready to match your next cold-chain load?'}
            </h2>
            <p className="mt-2 text-sm text-teal-100">
              Explore live availability across 20 hubs and 14 districts — no login needed to browse or inspect scores.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenSearch('5t fish Alappuzha')}
            className="mt-5 inline-flex shrink-0 items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-teal-800 shadow-sm transition hover:bg-teal-50 sm:mt-0"
          >
            Open Live Matcher
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>
    </div>
  );
};
