import React, { useEffect, useRef, useState } from 'react';
import { Lock, MessageSquare, Send, Sparkles, X } from 'lucide-react';
import type { Lang } from '../types';
import { api } from '../api';
import { t } from '../i18n';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  suggestions?: string[];
}

interface ChatAssistantProps {
  lang: Lang;
  onApplyParsedQuery?: (query: string) => void;
}

const DEFAULT_SUGGESTIONS = [
  '5t fish Alappuzha',
  '50t fish Alappuzha urgent',
  'Explain ColdMatch Score',
  'Show my bookings',
  'ചെമ്മീൻ എത്ര ഡിഗ്രിയിൽ സൂക്ഷിക്കണം?',
];

export const ChatAssistant: React.FC<ChatAssistantProps> = ({ lang, onApplyParsedQuery }) => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: 'Hi! Ask me in English, മലയാളം, or Manglish about Kerala cold storage, Rescue Match splits, ideal temperatures, score weights, or your bookings. Operator contacts remain masked in chat.',
      suggestions: DEFAULT_SUGGESTIONS,
    },
  ]);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  const sendMessage = async (textOverride?: string) => {
    const content = (textOverride ?? input).trim();
    if (!content || busy) return;
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', text: content }]);
    setBusy(true);
    try {
      const resp = await api.chat(content);
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: resp.reply, suggestions: resp.suggestions },
      ]);
      if (resp.parsed && onApplyParsedQuery && (resp.intent === 'search_match' || resp.intent === 'search_rescue')) {
        onApplyParsedQuery(content);
      }
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: `Error: ${err?.message || 'Unable to reach assistant.'}` },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {/* Floating launcher */}
      {!open && (
        <button
          id="chat-drawer-toggle"
          type="button"
          onClick={() => setOpen(true)}
          className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-teal-700 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-teal-900/25 transition hover:scale-105 hover:bg-teal-800"
        >
          <MessageSquare className="h-4.5 w-4.5" />
          <span className="hidden sm:inline">{t(lang, 'assistantTitle')}</span>
        </button>
      )}

      {/* Slide-over drawer */}
      {open && (
        <div
          id="chat-assistant-drawer"
          className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-slate-200 bg-gradient-to-r from-teal-800 to-cyan-700 px-4 py-3.5 text-white">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15">
                <Sparkles className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-bold">{t(lang, 'assistantTitle')}</h3>
                <p className="text-[11px] text-teal-100">{t(lang, 'assistantSub')}</p>
              </div>
            </div>
            <button
              id="chat-drawer-close"
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg p-1.5 text-teal-100 hover:bg-white/15 hover:text-white"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 border-b border-amber-200/60 bg-amber-50/80 px-4 py-1.5 text-[11px] font-medium text-amber-900">
            <Lock className="h-3 w-3 shrink-0" />
            Privacy-safe: operator phones & emails are never disclosed in chat.
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/60 p-4">
            {messages.map((m, idx) => (
              <div key={idx} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[88%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-xs sm:text-[13px] ${
                    m.role === 'user'
                      ? 'bg-teal-700 text-white rounded-br-md'
                      : 'bg-white text-slate-800 border border-slate-200/80 rounded-bl-md'
                  }`}
                >
                  {m.text.replace(/\*\*/g, '')}
                </div>
                {m.suggestions && m.suggestions.length > 0 && idx === messages.length - 1 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {m.suggestions.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => sendMessage(s)}
                        className="rounded-full border border-teal-200 bg-white px-2.5 py-1 text-[11px] font-medium text-teal-800 hover:bg-teal-50"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {busy && (
              <div className="inline-block rounded-2xl bg-white border border-slate-200 px-3.5 py-2 text-xs text-slate-500">
                Thinking…
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="flex items-center gap-2 border-t border-slate-200 bg-white p-3"
          >
            <input
              id="chat-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask in EN, മലയാളം, or Manglish…"
              className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs focus:border-teal-500 focus:bg-white focus:outline-none sm:text-sm"
            />
            <button
              id="chat-send-btn"
              type="submit"
              disabled={busy || !input.trim()}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
};
