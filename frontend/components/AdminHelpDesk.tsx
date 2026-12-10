'use client';

import { Fragment, useEffect, useRef, useState } from 'react';

const MAX_CHARS = 500;
const RATE_LIMIT_MAX = 20;

type AnswerMode = 'gemini' | 'live-engine' | 'guardrail' | 'error';

interface Message {
  role: 'user' | 'assistant';
  text: string;
  time: string;
  mode?: AnswerMode;
}

interface ContextSummary {
  stations_total: number;
  active_alerts: number;
  landslide_reports: number;
  mail_ready: boolean;
}

interface AdminHelpDeskProps {
  adminName: string;
  activeSection?: string;
  open: boolean;
  onClose: () => void;
}

export function PercyRobotIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path d="M16 4V8" stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="16" cy="3.5" r="2" fill="#38BDF8" />
      <rect x="2.5" y="13.5" width="3" height="7" rx="1.5" fill="#7DD3FC" />
      <rect x="26.5" y="13.5" width="3" height="7" rx="1.5" fill="#7DD3FC" />
      <rect x="6" y="8.5" width="20" height="17" rx="5.5" fill="#0F294A" stroke="#7DD3FC" strokeWidth="1.8" />
      <rect x="9" y="12.5" width="14" height="7.5" rx="3" fill="#061326" stroke="#38BDF8" strokeWidth="1.2" />
      <circle cx="13" cy="16.2" r="1.6" fill="#38BDF8" />
      <circle cx="19" cy="16.2" r="1.6" fill="#38BDF8" />
      <path d="M13 22.3H19" stroke="#7DD3FC" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

const QUICK_ACTIONS: Array<{ icon: string; title: string; subtitle: string; prompt: string }> = [
  {
    icon: 'fa-clipboard-list',
    title: "Today's Briefing",
    subtitle: 'All 4 basins, alerts & landslides',
    prompt: "Give me a simple daily briefing of today's water levels, active flood alerts, and landslide warnings.",
  },
  {
    icon: 'fa-arrow-trend-up',
    title: 'Alerts & Rising',
    subtitle: 'Stations near flood thresholds',
    prompt: 'Which stations currently have flood alerts or are approaching Alert/Minor flood levels?',
  },
  {
    icon: 'fa-chart-line',
    title: 'ML & Accuracy',
    subtitle: '4-day forecast & scheduler',
    prompt: 'Check the 4-day XGBoost ML scheduler status, auto-alert email setting, and river accuracy.',
  },
  {
    icon: 'fa-file-pdf',
    title: 'DMC & Landslides',
    subtitle: 'Latest PDF & NBRO bulletins',
    prompt: 'Summarise the latest DMC river PDF sync and active NBRO landslide districts.',
  },
  {
    icon: 'fa-envelope-circle-check',
    title: 'Mail & IoT Setup',
    subtitle: 'Email status & sensor hub',
    prompt: 'Is the admin email delivery system ready, and how do I configure an IoT river sensor?',
  },
  {
    icon: 'fa-bullhorn',
    title: 'Draft Advisory',
    subtitle: 'Official warning template',
    prompt: 'Draft a clear, short official flood and landslide warning email for currently affected areas.',
  },
];

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function renderInlineMarkdown(text: string) {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
      return (
        <strong key={i} className="font-semibold text-slate-900">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
      return (
        <code
          key={i}
          className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[11px] text-[#0B2340]"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    if (tok.startsWith('*') && tok.endsWith('*') && tok.length > 2) {
      return (
        <em key={i} className="italic text-slate-600">
          {tok.slice(1, -1)}
        </em>
      );
    }
    return <Fragment key={i}>{tok}</Fragment>;
  });
}

function FormattedAnswer({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  const blocks: Array<
    | { type: 'heading'; content: string }
    | { type: 'bullet'; content: string }
    | { type: 'numbered'; num: string; content: string }
    | { type: 'paragraph'; content: string }
    | { type: 'spacer' }
  > = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (blocks.length > 0 && blocks[blocks.length - 1].type !== 'spacer') {
        blocks.push({ type: 'spacer' });
      }
      continue;
    }
    if (line.startsWith('### ') || line.startsWith('## ')) {
      blocks.push({ type: 'heading', content: line.replace(/^#{2,3}\s+/, '') });
      continue;
    }
    if (/^[-•*]\s+/.test(line)) {
      blocks.push({ type: 'bullet', content: line.replace(/^[-•*]\s+/, '') });
      continue;
    }
    const numMatch = line.match(/^(\d+)\.\s+(.*)$/);
    if (numMatch) {
      blocks.push({ type: 'numbered', num: numMatch[1], content: numMatch[2] });
      continue;
    }
    blocks.push({ type: 'paragraph', content: line });
  }

  return (
    <div className="space-y-1.5 text-[12.5px] leading-[1.55] text-slate-700">
      {blocks.map((b, idx) => {
        if (b.type === 'spacer') return <div key={idx} className="h-1" />;
        if (b.type === 'heading') {
          return (
            <div key={idx} className="text-[12.5px] font-bold text-[#0B2340] tracking-tight pt-0.5">
              {renderInlineMarkdown(b.content)}
            </div>
          );
        }
        if (b.type === 'bullet') {
          return (
            <div key={idx} className="flex items-start gap-2 pl-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#087985] mt-[7px] shrink-0" />
              <span className="flex-1">{renderInlineMarkdown(b.content)}</span>
            </div>
          );
        }
        if (b.type === 'numbered') {
          return (
            <div key={idx} className="flex items-start gap-2 pl-0.5">
              <span className="w-4 h-4 rounded-full bg-[#E6F4F7] text-[#087985] text-[10px] font-bold flex items-center justify-center mt-[2px] shrink-0">
                {b.num}
              </span>
              <span className="flex-1">{renderInlineMarkdown(b.content)}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInlineMarkdown(b.content)}</p>;
      })}
    </div>
  );
}

export default function AdminHelpDesk({ adminName, activeSection, open, onClose }: AdminHelpDeskProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [showLimits, setShowLimits] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [remainingQuota, setRemainingQuota] = useState<number>(RATE_LIMIT_MAX);
  const [contextSummary, setContextSummary] = useState<ContextSummary | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const askQuestion = async (rawQuestion: string) => {
    const trimmed = rawQuestion.trim();
    if (!trimmed || loading) return;

    if (trimmed.length > MAX_CHARS) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: `### Input Length Limit\nPlease keep questions under **${MAX_CHARS} characters** (current length: ${trimmed.length}).`,
          time: nowTimeLabel(),
          mode: 'guardrail',
        },
      ]);
      return;
    }

    const nextHistory: Message[] = [...messages, { role: 'user', text: trimmed, time: nowTimeLabel() }];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/admin-helpdesk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          question: trimmed,
          history: messages.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = (await res.json()) as {
        answer?: string;
        error?: string;
        mode?: AnswerMode;
        rate_limit?: { remaining: number; limit: number; window_minutes: number };
        context_summary?: ContextSummary;
      };

      if (typeof data.rate_limit?.remaining === 'number') {
        setRemainingQuota(data.rate_limit.remaining);
      }
      if (data.context_summary) {
        setContextSummary(data.context_summary);
      }

      setMessages([
        ...nextHistory,
        {
          role: 'assistant',
          text: data.answer || data.error || 'Unable to generate a response right now. Please try again.',
          time: nowTimeLabel(),
          mode: data.mode || (res.ok ? 'live-engine' : 'error'),
        },
      ]);
    } catch {
      setMessages([
        ...nextHistory,
        {
          role: 'assistant',
          text: '### Connection Issue\nCould not reach `/api/admin-helpdesk`. Please check that both backend and frontend servers are running and try again.',
          time: nowTimeLabel(),
          mode: 'error',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const copyMessage = async (text: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx((prev) => (prev === idx ? null : prev)), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  if (!open) return null;

  const charsLeft = MAX_CHARS - input.length;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Percy Operations Assistant"
    >
      {/* Subtle Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/25 backdrop-blur-[1px] transition-opacity"
        onClick={onClose}
      />

      {/* Clean Modern Slide-Over Drawer */}
      <aside className="relative z-10 w-full max-w-[440px] h-full bg-white border-l border-slate-200/90 shadow-2xl flex flex-col">
        {/* Header — Matched to Admin Sidebar Navy */}
        <header className="px-5 py-3.5 bg-gradient-to-r from-[#061326] via-[#0A1F3F] to-[#0D2B52] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
              <PercyRobotIcon className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-white tracking-tight">Percy</h2>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-400/25">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  Live
                </span>
              </div>
              <p className="text-[11px] text-sky-200/75 truncate">
                Admin Assistant{activeSection ? ` · ${activeSection}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowLimits((v) => !v)}
              title="Capabilities & limitations"
              className={`px-2.5 h-8 rounded-lg text-[11px] font-semibold border inline-flex items-center gap-1.5 transition cursor-pointer ${
                showLimits
                  ? 'bg-white text-[#061326] border-white'
                  : 'bg-white/10 text-sky-100 border-white/15 hover:bg-white/20 hover:text-white'
              }`}
            >
              <i className="fas fa-shield-halved text-[10px]" />
              <span>Limits</span>
            </button>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setMessages([])}
                title="Start a new chat"
                className="w-8 h-8 rounded-lg text-sky-200/80 hover:text-white hover:bg-white/10 flex items-center justify-center transition cursor-pointer"
                aria-label="New conversation"
              >
                <i className="fas fa-rotate-left text-xs" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              title="Close Percy (Esc)"
              className="w-8 h-8 rounded-lg text-sky-200/80 hover:text-white hover:bg-white/10 flex items-center justify-center transition cursor-pointer"
              aria-label="Close Percy"
            >
              <i className="fas fa-xmark text-sm" />
            </button>
          </div>
        </header>

        {/* Subtle Status & Quota Strip */}
        <div className="px-5 py-2 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between gap-2 text-[11px] text-slate-500 shrink-0">
          <div className="flex items-center gap-2 min-w-0 truncate">
            <span className="inline-flex items-center gap-1 font-medium text-slate-600">
              <i className="fas fa-lock text-[9px] text-[#087985]" />
              Read-only
            </span>
            {contextSummary && (
              <>
                <span className="text-slate-300">•</span>
                <span className="truncate">
                  {contextSummary.stations_total} stations · {contextSummary.active_alerts} alerts
                </span>
              </>
            )}
          </div>
          <span
            className={`shrink-0 font-medium tabular-nums ${
              remainingQuota <= 4 ? 'text-amber-700' : 'text-slate-500'
            }`}
            title="Remaining questions in current 5-minute window"
          >
            {remainingQuota}/{RATE_LIMIT_MAX} left
          </span>
        </div>

        {/* Collapsible Capabilities & Limitations Panel */}
        {showLimits && (
          <div className="px-5 py-4 bg-white border-b border-slate-200 space-y-3 text-xs shrink-0">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-bold text-[#0B2340]">Scope &amp; Limitations</span>
              <button
                type="button"
                onClick={() => setShowLimits(false)}
                className="text-[11px] text-slate-500 hover:text-slate-800 font-medium cursor-pointer"
              >
                Hide
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 text-[11.5px]">
              <div className="rounded-xl bg-[#F0F9FA] border border-[#CBE3EA] p-3 space-y-1">
                <div className="font-semibold text-[#087985] flex items-center gap-1.5">
                  <i className="fas fa-circle-check text-[11px]" />
                  <span>What Percy Can Do</span>
                </div>
                <p className="text-slate-600 leading-relaxed">
                  Summarises live water levels, flood alerts, DMC PDF syncs, NBRO landslides, 4-day XGBoost accuracy,
                  mail readiness, IoT setup steps, and draft advisories.
                </p>
              </div>

              <div className="rounded-xl bg-amber-50/70 border border-amber-200/80 p-3 space-y-1.5">
                <div className="font-semibold text-amber-900 flex items-center gap-1.5">
                  <i className="fas fa-triangle-exclamation text-[11px]" />
                  <span>Operational Limitations</span>
                </div>
                <ul className="space-y-1 text-slate-700 leading-snug list-disc list-inside">
                  <li>
                    <strong>Read-only:</strong> Cannot edit DB records, delete items, run ML jobs, or send emails.
                  </li>
                  <li>
                    <strong>Advisory only:</strong> Verify critical warnings against official DMC &amp; NBRO bulletins.
                  </li>
                  <li>
                    <strong>Protected scope:</strong> Off-topic queries, secrets, `.env` keys, and subscriber PII are blocked.
                  </li>
                  <li>
                    <strong>Usage caps:</strong> Max {MAX_CHARS} chars/question · {RATE_LIMIT_MAX} queries / 5 min · 6-message memory.
                  </li>
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* Main Scrollable Chat Body */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 py-5 space-y-4 bg-[#F8FAFC]">
          {messages.length === 0 ? (
            <div className="space-y-5">
              {/* Calm Greeting */}
              <div className="space-y-1">
                <h3 className="text-[15px] font-bold text-[#0B2340] tracking-tight">
                  Hello, {adminName}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Ask a quick question in plain language or select a live check below. Answers are grounded directly in
                  your current FloodMind database.
                </p>
              </div>

              {/* Simple 2-Column Quick Actions */}
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Quick Checks
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {QUICK_ACTIONS.map((item) => (
                    <button
                      key={item.title}
                      type="button"
                      onClick={() => void askQuestion(item.prompt)}
                      className="text-left bg-white hover:bg-[#F0F9FA] border border-slate-200 hover:border-[#087985]/40 rounded-xl p-3 transition cursor-pointer group flex flex-col gap-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="w-6 h-6 rounded-lg bg-slate-100 group-hover:bg-[#E6F4F7] text-[#087985] flex items-center justify-center shrink-0 transition">
                          <i className={`fas ${item.icon} text-[11px]`} />
                        </span>
                        <i className="fas fa-arrow-right text-[9px] text-slate-300 group-hover:text-[#087985] transition" />
                      </div>
                      <span className="text-xs font-semibold text-[#0B2340] mt-0.5">{item.title}</span>
                      <span className="text-[11px] text-slate-500 leading-snug">{item.subtitle}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Quiet Transparency Card */}
              <div className="rounded-xl bg-white border border-slate-200/90 p-3.5 flex items-start gap-2.5 text-[11.5px] text-slate-600">
                <i className="fas fa-circle-info text-[#087985] mt-0.5 shrink-0" />
                <div className="space-y-1 leading-relaxed">
                  <p>
                    <strong className="text-slate-800">Read-only guidance:</strong> Percy inspects live telemetry and
                    explains steps clearly, while you stay in full control of broadcasts and database actions.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowLimits(true)}
                    className="text-[#087985] hover:underline font-semibold text-[11px] cursor-pointer"
                  >
                    View scope &amp; usage limits
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {messages.map((m, idx) => {
                const isUser = m.role === 'user';
                const isGuardrail = m.mode === 'guardrail';
                const modeLabel =
                  m.mode === 'gemini'
                    ? 'Live AI'
                    : m.mode === 'guardrail'
                      ? 'Limit Notice'
                      : m.mode === 'error'
                        ? 'Notice'
                        : 'Live Data';

                return (
                  <div key={idx} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                    <div
                      className={`max-w-[92%] rounded-2xl px-4 py-3 ${
                        isUser
                          ? 'bg-[#0B2340] text-white text-[12.5px] leading-relaxed rounded-br-sm'
                          : isGuardrail
                            ? 'bg-amber-50/80 border border-amber-200/90 border-l-[3px] border-l-amber-500 text-slate-800 rounded-bl-sm'
                            : 'bg-white border border-slate-200/90 text-slate-800 shadow-[0_1px_2px_rgba(11,35,64,0.04)] rounded-bl-sm'
                      }`}
                    >
                      {isUser ? (
                        <p className="whitespace-pre-wrap break-words">{m.text}</p>
                      ) : (
                        <FormattedAnswer text={m.text} />
                      )}
                    </div>

                    <div className="flex items-center gap-2 mt-1 px-1 text-[10.5px] text-slate-400">
                      <span>
                        {isUser ? 'You' : 'Percy'} · {m.time}
                      </span>
                      {!isUser && (
                        <>
                          <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-500 text-[9.5px] font-medium">
                            {modeLabel}
                          </span>
                          <button
                            type="button"
                            onClick={() => void copyMessage(m.text, idx)}
                            className="text-slate-400 hover:text-[#087985] font-medium cursor-pointer transition"
                          >
                            {copiedIdx === idx ? 'Copied' : 'Copy'}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}

              {loading && (
                <div className="inline-flex items-center gap-2.5 rounded-2xl rounded-bl-sm bg-white border border-slate-200 px-3.5 py-2.5 text-xs text-slate-600 shadow-2xs">
                  <span className="flex gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#087985] animate-bounce [animation-delay:-0.2s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#087985] animate-bounce [animation-delay:-0.1s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#087985] animate-bounce" />
                  </span>
                  <span>Checking live FloodMind data...</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Clean Composer Footer */}
        <footer className="px-4 py-3 border-t border-slate-200 bg-white space-y-2 shrink-0">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void askQuestion(input);
            }}
            className="rounded-xl border border-slate-200 bg-slate-50/70 focus-within:bg-white focus-within:border-[#087985] focus-within:ring-2 focus-within:ring-[#087985]/15 transition p-2 space-y-2"
          >
            <textarea
              ref={textareaRef}
              rows={2}
              maxLength={MAX_CHARS}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void askQuestion(input);
                }
              }}
              placeholder="Ask Percy about rivers, DMC sync, ML forecasts, landslides, mail..."
              disabled={loading}
              className="w-full resize-none bg-transparent px-1.5 py-0.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none leading-relaxed"
            />
            <div className="flex items-center justify-between gap-2 px-1">
              <span
                className={`text-[10.5px] tabular-nums ${
                  charsLeft <= 60 ? 'text-amber-600 font-semibold' : 'text-slate-400'
                }`}
              >
                {input.length}/{MAX_CHARS}
              </span>
              <button
                type="submit"
                disabled={loading || !input.trim() || remainingQuota <= 0}
                className="px-3.5 h-7 rounded-lg bg-[#0B2340] hover:bg-[#087985] disabled:opacity-40 text-white text-[11.5px] font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition"
                aria-label="Send message to Percy"
              >
                <span>Ask Percy</span>
                <i className="fas fa-arrow-up text-[10px]" />
              </button>
            </div>
          </form>

          <div className="flex items-center justify-between gap-2 text-[10.5px] text-slate-400 px-0.5">
            <span>Read-only · Verify alerts with official DMC/NBRO</span>
            <button
              type="button"
              onClick={() => setShowLimits((v) => !v)}
              className="text-slate-500 hover:text-[#087985] font-medium cursor-pointer shrink-0"
            >
              {showLimits ? 'Hide limits' : 'Limits'}
            </button>
          </div>
        </footer>
      </aside>
    </div>
  );
}
