'use client';

import { useEffect, useRef, useState } from 'react';

interface Message {
  role: 'user' | 'assistant';
  text: string;
  time: string;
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
      {/* Sleek Antenna */}
      <path d="M16 4V8" stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="16" cy="3.5" r="2" fill="#38BDF8" />
      {/* Side Ear Nodes */}
      <rect x="2.5" y="13.5" width="3" height="7" rx="1.5" fill="#7DD3FC" />
      <rect x="26.5" y="13.5" width="3" height="7" rx="1.5" fill="#7DD3FC" />
      {/* Head Chassis */}
      <rect x="6" y="8.5" width="20" height="17" rx="5.5" fill="#0F294A" stroke="#7DD3FC" strokeWidth="1.8" />
      {/* Visor Screen */}
      <rect x="9" y="12.5" width="14" height="7.5" rx="3" fill="#061326" stroke="#38BDF8" strokeWidth="1.2" />
      {/* Glowing AI Eyes */}
      <circle cx="13" cy="16.2" r="1.6" fill="#38BDF8" />
      <circle cx="19" cy="16.2" r="1.6" fill="#38BDF8" />
      {/* Subtle Smile / Voice Bar */}
      <path d="M13 22.3H19" stroke="#7DD3FC" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

type TaskCategory = 'all' | 'telemetry' | 'dmc_ml' | 'landslides' | 'comms';

const TASK_PROMPTS: Array<{ category: Exclude<TaskCategory, 'all'>; label: string; prompt: string }> = [
  {
    category: 'telemetry',
    label: 'Daily Situation Brief',
    prompt: "Summarise today's flood water levels, active alerts, and landslide warnings across all 4 river basins.",
  },
  {
    category: 'telemetry',
    label: 'Rising Stations Check',
    prompt: 'Which gauging stations currently have rising water levels or are approaching Alert/Minor Flood thresholds?',
  },
  {
    category: 'dmc_ml',
    label: 'DMC PDF & DB Sync Status',
    prompt: 'When was the latest DMC hydrological PDF synchronised and how many stations are updated in the database?',
  },
  {
    category: 'dmc_ml',
    label: 'ML Scheduler & Forecast Health',
    prompt: 'Is the automated 4-day XGBoost ML forecast scheduler running, and what is the current prediction accuracy?',
  },
  {
    category: 'landslides',
    label: 'Active Landslide Bulletins',
    prompt: 'List the latest active DMC/NBRO landslide warnings (Red, Amber, Yellow) and affected districts.',
  },
  {
    category: 'comms',
    label: 'Draft Alert Advisory',
    prompt: 'Draft a concise, official flood/landslide early warning email advisory for currently affected districts.',
  },
  {
    category: 'comms',
    label: 'System Health Audit',
    prompt: 'Generate a concise operational health checklist covering Firestore telemetry, ML models, landslides, and mail status.',
  },
];

const CATEGORY_TABS: Array<{ id: TaskCategory; label: string }> = [
  { id: 'all', label: 'All Tasks' },
  { id: 'telemetry', label: 'Rivers' },
  { id: 'dmc_ml', label: 'DMC & ML' },
  { id: 'landslides', label: 'Landslides' },
  { id: 'comms', label: 'Mail & Ops' },
];

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function AdminHelpDesk({ adminName, activeSection, open, onClose }: AdminHelpDeskProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [category, setCategory] = useState<TaskCategory>('all');
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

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

  const askQuestion = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || loading) return;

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
          history: messages.map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = (await res.json()) as { answer?: string; error?: string };
      setMessages([
        ...nextHistory,
        {
          role: 'assistant',
          text: data.answer || data.error || 'Could not retrieve a response from Percy.',
          time: nowTimeLabel(),
        },
      ]);
    } catch {
      setMessages([
        ...nextHistory,
        {
          role: 'assistant',
          text: 'Unable to reach /api/admin-helpdesk. Please verify the server connection and try again.',
          time: nowTimeLabel(),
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

  const visiblePrompts =
    category === 'all' ? TASK_PROMPTS : TASK_PROMPTS.filter((p) => p.category === category);

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Percy Operations Assistant">
      {/* Subtle non-jarring backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/30 backdrop-blur-[1px] transition-opacity"
        onClick={onClose}
      />

      {/* Collapsible Slide-Over Operations Drawer */}
      <aside className="relative z-10 w-full max-w-[430px] h-full bg-white border-l border-slate-200 shadow-2xl flex flex-col">
        {/* Sidebar-Matched Hydrological Navy Header */}
        <div className="px-5 py-4 border-b border-white/10 bg-gradient-to-r from-[#061326] via-[#0A1F3F] to-[#0D2B52] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
              <PercyRobotIcon className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-white tracking-tight truncate">Percy</h2>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-400/25">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  Ready
                </span>
              </div>
              <p className="text-[11px] text-sky-200/75 truncate">
                Operations Assistant{activeSection ? ` · ${activeSection}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              title="How Percy works"
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                showGuide
                  ? 'bg-white text-[#061326] border-white'
                  : 'bg-white/10 text-sky-100 border-white/15 hover:bg-white/20 hover:text-white'
              }`}
            >
              <i className="far fa-circle-question mr-1" />
              Guide
            </button>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setMessages([])}
                title="Clear conversation"
                className="w-8 h-8 rounded-lg text-sky-200/80 hover:text-white hover:bg-white/10 flex items-center justify-center transition cursor-pointer"
              >
                <i className="fas fa-rotate-left text-xs" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              title="Collapse Percy (Esc)"
              className="w-8 h-8 rounded-lg text-sky-200/80 hover:text-white hover:bg-white/10 flex items-center justify-center transition cursor-pointer"
              aria-label="Collapse Percy"
            >
              <i className="fas fa-xmark text-sm" />
            </button>
          </div>
        </div>

        {/* Collapsible "How It Works" Instructions Panel */}
        {showGuide && (
          <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 space-y-2.5 text-xs text-slate-700 shrink-0">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-900 text-[12px]">How Percy Works</span>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="text-[11px] text-slate-500 hover:text-slate-800 font-medium cursor-pointer"
              >
                Hide
              </button>
            </div>
            <ol className="space-y-1.5 text-[11.5px] text-slate-600 leading-relaxed list-decimal list-inside">
              <li>
                <strong className="text-slate-800">Live Context:</strong> Reads real-time river station depths, 4-day XGBoost forecasts, DMC PDF sync logs, and NBRO landslide bulletins.
              </li>
              <li>
                <strong className="text-slate-800">Every Admin Task:</strong> Use the task filters below or type any question to review alerts, verify scheduler health, or draft official advisories.
              </li>
              <li>
                <strong className="text-slate-800">Safe Read-Only Mode:</strong> Never modifies records or dispatches emails automatically — you review and execute every critical action.
              </li>
            </ol>
          </div>
        )}

        {/* Main Scrollable Body */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 py-4 space-y-4 bg-slate-50/60">
          {messages.length === 0 ? (
            <div className="space-y-4">
              {/* Calm Welcome Card */}
              <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-1.5 shadow-2xs">
                <div className="text-xs font-bold text-slate-900">Good to see you, {adminName}</div>
                <p className="text-[12px] text-slate-600 leading-relaxed">
                  Ask for a live basin briefing, check DMC PDF or ML scheduler status, review active landslide districts,
                  or draft an official citizen advisory. Collapse this panel anytime with <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-slate-100 border border-slate-200 rounded">Esc</kbd>.
                </p>
              </div>

              {/* Category Filter Tabs */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Supported Admin Tasks
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORY_TABS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setCategory(t.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                        category === t.id
                          ? 'bg-[#0F294A] text-white border-[#0F294A]'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {/* Task Prompt Cards */}
                <div className="space-y-1.5 pt-0.5">
                  {visiblePrompts.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => askQuestion(item.prompt)}
                      className="w-full text-left bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-xl px-3.5 py-2.5 transition cursor-pointer group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900">{item.label}</span>
                        <i className="fas fa-arrow-right text-[10px] text-slate-400 group-hover:text-slate-700 transition" />
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{item.prompt}</p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {messages.map((m, idx) => (
                <div key={idx} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`max-w-[92%] rounded-xl px-3.5 py-2.5 text-[12.5px] leading-relaxed whitespace-pre-wrap ${
                      m.role === 'user'
                        ? 'bg-[#0F294A] text-white'
                        : 'bg-white border border-slate-200 text-slate-800 shadow-2xs'
                    }`}
                  >
                    {m.text}
                  </div>
                  <div className="flex items-center gap-2 mt-1 px-1 text-[10px] text-slate-400">
                    <span>{m.role === 'user' ? 'You' : 'Percy'} · {m.time}</span>
                    {m.role === 'assistant' && (
                      <button
                        type="button"
                        onClick={() => void copyMessage(m.text, idx)}
                        className="text-slate-400 hover:text-slate-700 cursor-pointer transition"
                      >
                        {copiedIdx === idx ? 'Copied' : 'Copy'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {loading && (
                <div className="inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200 px-3.5 py-2.5 text-xs text-slate-600 shadow-2xs">
                  <i className="fas fa-circle-notch fa-spin text-slate-500" />
                  <span>Reviewing live telemetry &amp; operations data...</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Clean Composer Footer */}
        <div className="px-4 py-3.5 border-t border-slate-200 bg-white space-y-2 shrink-0">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void askQuestion(input);
            }}
            className="flex items-center gap-2"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about stations, DMC sync, ML, landslides, mail..."
              disabled={loading}
              className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-[#0F294A] transition"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="px-3.5 h-8 rounded-lg bg-[#0F294A] hover:bg-[#163864] disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition"
              aria-label="Send message"
            >
              <span>Ask</span>
              <i className="fas fa-paper-plane text-[10px]" />
            </button>
          </form>
          <p className="text-[10.5px] text-slate-400 leading-snug">
            Read-only operational guidance using live FloodMind data. All broadcasts and DB actions remain admin-controlled.
          </p>
        </div>
      </aside>
    </div>
  );
}
