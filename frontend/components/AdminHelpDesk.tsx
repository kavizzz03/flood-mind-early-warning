'use client';

import { useState } from 'react';

interface Message {
  role: 'user' | 'assistant';
  text: string;
}

const SUGGESTED_QUESTIONS = [
  "Summarise today's flood and landslide alerts.",
  'Which stations have rising water levels?',
  'Is the ML scheduler running?',
  'When was the latest DMC report synchronised?',
  'Generate a summary of system health.',
];

export default function AdminHelpDesk({ adminName }: { adminName: string }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [minimized, setMinimized] = useState(false);

  const askQuestion = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || loading) return;

    const nextHistory: Message[] = [...messages, { role: 'user', text: trimmed }];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/admin-helpdesk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ question: trimmed, history: messages }),
      });
      const data = (await res.json()) as { answer?: string; error?: string };
      setMessages([
        ...nextHistory,
        {
          role: 'assistant',
          text: data.answer || data.error || 'Could not retrieve a response from the Admin Help Desk.',
        },
      ]);
    } catch {
      setMessages([
        ...nextHistory,
        { role: 'assistant', text: 'Network error reaching /api/admin-helpdesk.' },
      ]);
    } finally {
      setLoading(false);
    }
  };

  if (minimized) {
    return (
      <button
        type="button"
        onClick={() => setMinimized(false)}
        className="w-full rounded-2xl bg-gradient-to-r from-[#0F294A] to-[#0E5A64] text-white px-4 py-3 shadow-md flex items-center justify-between cursor-pointer"
      >
        <span className="flex items-center gap-2 text-xs font-bold">
          <i className="fas fa-robot" />
          <span>Admin Help Desk (Gemini)</span>
        </span>
        <i className="fas fa-chevron-up text-xs" />
      </button>
    );
  }

  return (
    <aside className="bg-white border border-slate-200 rounded-2xl shadow-sm flex flex-col overflow-hidden h-full min-h-[560px]">
      {/* Dark Teal/Navy Header */}
      <div className="bg-gradient-to-r from-[#0B2847] via-[#0E4A5C] to-[#0E6470] text-white px-4 py-3.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
            <i className="fas fa-robot text-sm text-cyan-200" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-extrabold flex items-center gap-1.5">
              <span>Admin Help Desk</span>
              <i className="fas fa-sparkles text-amber-300 text-xs" />
            </div>
            <div className="text-[11px] text-cyan-100/85 truncate">Powered by Google Gemini (Read-Only)</div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              title="Reset conversation"
              className="p-1.5 rounded-lg hover:bg-white/15 text-xs text-cyan-100 cursor-pointer"
            >
              <i className="fas fa-rotate-left" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setMinimized(true)}
            title="Minimize"
            className="p-1.5 rounded-lg hover:bg-white/15 text-xs text-cyan-100 cursor-pointer"
          >
            <i className="fas fa-minus" />
          </button>
        </div>
      </div>

      {/* Chat Body */}
      <div className="flex-1 p-3.5 space-y-3 overflow-y-auto bg-[#F8FAFC] max-h-[520px]">
        {/* Welcome Banner */}
        <div className="rounded-xl bg-sky-50 border border-sky-200/80 p-3.5 space-y-1.5">
          <div className="text-xs font-extrabold text-[#0F294A]">Hello, {adminName}!</div>
          <p className="text-[11px] text-slate-600 leading-relaxed">
            I&apos;m the FloodMind Admin Help Desk connected to your live Firestore &amp; backend data (read-only). I
            can summarise alerts, forecasts, DMC syncs, and system health.
          </p>
        </div>

        {messages.length === 0 ? (
          <div className="space-y-2">
            <div className="text-[11px] font-bold text-slate-500 px-0.5">You can ask me:</div>
            <div className="space-y-1.5">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => askQuestion(q)}
                  className="w-full text-left bg-white hover:bg-blue-50/70 border border-slate-200 hover:border-blue-300 rounded-xl px-3 py-2.5 text-xs font-medium text-[#0F294A] flex items-center justify-between gap-2 transition cursor-pointer shadow-2xs"
                >
                  <span className="truncate">{q}</span>
                  <i className="fas fa-chevron-right text-[10px] text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-blue-600 text-white ml-6 shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-800 mr-2 shadow-2xs'
                }`}
              >
                {m.text}
              </div>
            ))}
            {loading && (
              <div className="rounded-xl bg-white border border-slate-200 px-3.5 py-2.5 text-xs text-slate-500 mr-4 flex items-center gap-2">
                <i className="fas fa-spinner fa-spin text-blue-600" />
                <span>Checking live FloodMind data...</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Input Bar & Read-only Disclaimer */}
      <div className="p-3 border-t border-slate-200 bg-white space-y-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            askQuestion(input);
          }}
          className="flex items-center gap-2"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Type your question..."
            disabled={loading}
            className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="w-9 h-9 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white flex items-center justify-center shrink-0 cursor-pointer transition"
            aria-label="Send question"
          >
            <i className="fas fa-paper-plane text-xs" />
          </button>
        </form>
        <p className="text-[10px] text-slate-400 leading-snug flex items-start gap-1.5">
          <i className="fas fa-circle-info text-slate-400 mt-0.5 shrink-0" />
          <span>
            Read-only AI responses based on live FloodMind data. Critical actions require admin confirmation.
          </span>
        </p>
      </div>
    </aside>
  );
}
