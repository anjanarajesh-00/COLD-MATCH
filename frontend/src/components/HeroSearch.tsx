import React, { useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  MapPin,
  Mic,
  MicOff,
  Scale,
  Search,
  Sparkles,
  ThermometerSnowflake,
  Zap,
} from 'lucide-react';
import type { CommodityProfile, Lang, ParseResponse, Town, Urgency } from '../types';
import { URGENCY_WEIGHTS, t } from '../i18n';

interface HeroSearchProps {
  lang: Lang;
  commodities: CommodityProfile[];
  towns: Town[];
  smartQuery: string;
  onSmartQueryChange: (val: string) => void;
  commodity: string;
  onCommodityChange: (val: string) => void;
  quantity: number;
  onQuantityChange: (val: number) => void;
  location: string;
  onLocationChange: (val: string) => void;
  startDate: string;
  onStartDateChange: (val: string) => void;
  duration: number;
  onDurationChange: (val: number) => void;
  urgency: Urgency;
  onUrgencyChange: (val: Urgency) => void;
  parsedInfo: ParseResponse | null;
  loading: boolean;
  onRunSmartSearch: (queryText?: string) => void;
  onRunStructuredSearch: () => void;
}

const EXAMPLE_QUERIES = [
  { label: '5t fish · Alappuzha', query: '5t fish Alappuzha' },
  { label: '50t fish · Urgent (Rescue)', query: '50t fish Alappuzha urgent' },
  { label: 'മലയാളം: 5 ടൺ മീൻ', query: 'ആലപ്പുഴയിൽ 5 ടൺ മീൻ നാളെ' },
  { label: 'Manglish: 10t chemmeen', query: '10t chemmeen kochi adyantharam 2 divasam' },
  { label: '6t banana · Kottayam', query: '6t nendran banana Kottayam 4 days' },
];

export const HeroSearch: React.FC<HeroSearchProps> = ({
  lang,
  commodities,
  towns,
  smartQuery,
  onSmartQueryChange,
  commodity,
  onCommodityChange,
  quantity,
  onQuantityChange,
  location,
  onLocationChange,
  startDate,
  onStartDateChange,
  duration,
  onDurationChange,
  urgency,
  onUrgencyChange,
  parsedInfo,
  loading,
  onRunSmartSearch,
  onRunStructuredSearch,
}) => {
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const weights = URGENCY_WEIGHTS[urgency];

  const handleVoice = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => any;
      webkitSpeechRecognition?: new () => any;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      setVoiceNote(
        lang === 'ml'
          ? 'ഈ ബ്രൗസറിൽ വോയ്‌സ് ഇൻപുട്ട് ലഭ്യമല്ല.'
          : 'Voice input requires Chrome/Edge Web Speech API.',
      );
      setTimeout(() => setVoiceNote(null), 3500);
      return;
    }

    if (listening) {
      setListening(false);
      return;
    }

    try {
      const recognition = new SR();
      recognition.lang = lang === 'ml' ? 'ml-IN' : 'en-IN';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      setListening(true);
      setVoiceNote(lang === 'ml' ? 'കേൾക്കുന്നു… സംസാരിക്കൂ' : 'Listening… speak your load query');
      recognition.onresult = (event: any) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          onSmartQueryChange(transcript);
          onRunSmartSearch(transcript);
        }
        setListening(false);
        setVoiceNote(null);
      };
      recognition.onerror = () => {
        setListening(false);
        setVoiceNote('Could not capture voice input.');
        setTimeout(() => setVoiceNote(null), 2500);
      };
      recognition.onend = () => setListening(false);
      recognition.start();
    } catch {
      setListening(false);
      setVoiceNote('Voice recognition could not start.');
      setTimeout(() => setVoiceNote(null), 2500);
    }
  };

  return (
    <section className="hero-frost border-b border-slate-200/80">
      <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6 sm:py-9">
        <div className="max-w-3xl">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl lg:text-4xl lg:leading-[1.15]">
            {t(lang, 'heroTitle')}
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-600 sm:text-base">
            {t(lang, 'heroDesc')}
          </p>
        </div>

        {/* Smart EN/ML/Manglish bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onRunSmartSearch();
          }}
          className="mt-5"
        >
          <div className="flex flex-col gap-2 rounded-2xl border border-slate-300/80 bg-white p-2 shadow-sm transition focus-within:border-teal-500 focus-within:ring-4 focus-within:ring-teal-500/10 sm:flex-row sm:items-center">
            <div className="flex flex-1 items-center gap-2.5 px-2">
              <Sparkles className="h-4.5 w-4.5 shrink-0 text-teal-600" />
              <input
                id="smart-search-input"
                type="text"
                value={smartQuery}
                onChange={(e) => onSmartQueryChange(e.target.value)}
                placeholder={t(lang, 'smartPlaceholder')}
                className="w-full bg-transparent py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none sm:text-[15px]"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                id="voice-input-btn"
                type="button"
                onClick={handleVoice}
                title={t(lang, 'voiceTip')}
                className={`flex h-10 w-10 items-center justify-center rounded-xl border transition ${
                  listening
                    ? 'border-rose-300 bg-rose-50 text-rose-600 animate-pulse'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-teal-300 hover:text-teal-700'
                }`}
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
              <button
                id="smart-search-submit"
                type="submit"
                disabled={loading}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-800 disabled:opacity-60 sm:flex-none"
              >
                <Search className="h-4 w-4" />
                <span>{loading ? t(lang, 'matching') : t(lang, 'searchBtn')}</span>
              </button>
            </div>
          </div>
        </form>

        {/* Example chips & voice status */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Quick try:
          </span>
          {EXAMPLE_QUERIES.map((ex) => (
            <button
              key={ex.query}
              type="button"
              onClick={() => {
                onSmartQueryChange(ex.query);
                onRunSmartSearch(ex.query);
              }}
              className="rounded-full border border-slate-200 bg-white/90 px-3 py-1 text-xs font-medium text-slate-700 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800"
            >
              {ex.label}
            </button>
          ))}
          {voiceNote && (
            <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-1 text-xs font-medium text-amber-800">
              {voiceNote}
            </span>
          )}
        </div>

        {/* Parsed NL chips */}
        {parsedInfo && (
          <div
            id="parsed-chips-bar"
            className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-teal-200/70 bg-teal-50/60 px-3 py-2 text-xs text-teal-900"
          >
            <span className="rounded bg-teal-700 px-1.5 py-0.5 font-mono-num text-[10px] font-bold uppercase text-white">
              {parsedInfo.detected_language}
            </span>
            <span className="font-medium">{parsedInfo.summary}</span>
          </div>
        )}

        {/* Structured controls + Live Urgency Weight Preview */}
        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="surface-card grid grid-cols-2 items-end gap-3 rounded-2xl p-4 sm:grid-cols-12 lg:col-span-8">
            <label className="block col-span-2 sm:col-span-3">
              <span className="mb-1 flex items-center gap-1 whitespace-nowrap text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <ThermometerSnowflake className="h-3 w-3 shrink-0 text-teal-600" />
                {t(lang, 'commodity')}
              </span>
              <select
                id="ctrl-commodity"
                value={commodity}
                onChange={(e) => onCommodityChange(e.target.value)}
                className="h-[38px] w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 focus:border-teal-500 focus:bg-white focus:outline-none sm:text-[13px]"
              >
                {commodities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {lang === 'ml' ? c.name_ml : c.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block sm:col-span-2">
              <span className="mb-1 flex items-center gap-1 whitespace-nowrap text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <Scale className="h-3 w-3 shrink-0 text-teal-600" />
                {lang === 'ml' ? 'ടൺ' : 'Tonnes'}
              </span>
              <input
                id="ctrl-quantity"
                type="number"
                min={0.5}
                max={200}
                step={0.5}
                value={quantity}
                onChange={(e) => onQuantityChange(Math.max(0.5, Number(e.target.value) || 0.5))}
                className="font-mono-num h-[38px] w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 focus:border-teal-500 focus:bg-white focus:outline-none sm:text-[13px]"
              />
            </label>

            <label className="block col-span-2 sm:col-span-3">
              <span className="mb-1 flex items-center gap-1 whitespace-nowrap text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <MapPin className="h-3 w-3 shrink-0 text-teal-600" />
                {t(lang, 'location')}
              </span>
              <select
                id="ctrl-location"
                value={location}
                onChange={(e) => onLocationChange(e.target.value)}
                className="h-[38px] w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 focus:border-teal-500 focus:bg-white focus:outline-none sm:text-[13px]"
              >
                {towns.map((tw) => (
                  <option key={tw.id} value={tw.id}>
                    {lang === 'ml' ? tw.name_ml : tw.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block sm:col-span-2">
              <span className="mb-1 flex items-center gap-1 whitespace-nowrap text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <Calendar className="h-3 w-3 shrink-0 text-teal-600" />
                {lang === 'ml' ? 'തീയതി' : 'Start'}
              </span>
              <input
                id="ctrl-start-date"
                type="date"
                value={startDate}
                onChange={(e) => onStartDateChange(e.target.value)}
                className="font-mono-num h-[38px] w-full rounded-lg border border-slate-200 bg-slate-50 px-1.5 text-xs font-semibold text-slate-800 focus:border-teal-500 focus:bg-white focus:outline-none"
              />
            </label>

            <div className="col-span-2 flex items-end gap-1.5 sm:col-span-2">
              <label className="block min-w-0 flex-1">
                <span className="mb-1 block whitespace-nowrap text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {lang === 'ml' ? 'ദിവസം' : 'Days'}
                </span>
                <input
                  id="ctrl-duration"
                  type="number"
                  min={1}
                  max={30}
                  value={duration}
                  onChange={(e) => onDurationChange(Math.max(1, Math.min(30, Number(e.target.value) || 1)))}
                  className="font-mono-num h-[38px] w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-800 focus:border-teal-500 focus:bg-white focus:outline-none sm:text-[13px]"
                />
              </label>
              <button
                id="ctrl-apply-btn"
                type="button"
                onClick={onRunStructuredSearch}
                disabled={loading}
                className="h-[38px] shrink-0 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                Go
              </button>
            </div>
          </div>

          {/* Urgency Selector + Live Adaptive Weight Preview */}
          <div className="surface-card flex flex-col justify-between rounded-2xl p-4 lg:col-span-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {t(lang, 'urgency')}
              </span>
              {weights.bonus && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                  <Zap className="h-2.5 w-2.5" />
                  0.9× same-day
                </span>
              )}
            </div>

            <div className="mt-2 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
              {(['normal', 'high', 'emergency'] as Urgency[]).map((mode) => {
                const active = urgency === mode;
                const activeStyle =
                  mode === 'emergency'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : mode === 'high'
                    ? 'bg-amber-500 text-white shadow-xs'
                    : 'bg-teal-700 text-white shadow-xs';
                return (
                  <button
                    key={mode}
                    id={`urgency-${mode}`}
                    type="button"
                    onClick={() => onUrgencyChange(mode)}
                    className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-semibold transition ${
                      active ? activeStyle : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {mode === 'emergency' && <AlertTriangle className="h-3 w-3" />}
                    {t(lang, mode)}
                  </button>
                );
              })}
            </div>

            {/* Live weight preview bar */}
            <div className="mt-3">
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="bg-cyan-600 transition-all duration-300"
                  style={{ width: `${weights.temp_fit}%` }}
                  title={`Thermal Fit ${weights.temp_fit}%`}
                />
                <div
                  className="bg-teal-500 transition-all duration-300"
                  style={{ width: `${weights.distance}%` }}
                  title={`Distance ${weights.distance}%`}
                />
                <div
                  className="bg-amber-400 transition-all duration-300"
                  style={{ width: `${weights.price}%` }}
                  title={`Price ${weights.price}%`}
                />
                <div
                  className="bg-slate-600 transition-all duration-300"
                  style={{ width: `${weights.reliability}%` }}
                  title={`Reliability ${weights.reliability}%`}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between font-mono-num text-[10px] font-medium text-slate-600">
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-cyan-600" />
                  Temp {weights.temp_fit}%
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-teal-500" />
                  Dist {weights.distance}%
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-amber-400" />
                  Price {weights.price}%
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-slate-600" />
                  Rel {weights.reliability}%
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
