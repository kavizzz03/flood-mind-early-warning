'use client';

import { useEffect, useRef, useState } from 'react';
import { useLanguage, type Lang } from '@/components/LanguageContext';
import { formatTimeHHMM } from '@/i18n/format';

interface AskFlowLauncherProps {
  riverKey?: string;
  riverName?: string;
  stationName?: string | null;
  sectionName: string;
}

interface Message {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  sentAt?: number;
}

function nowMs(): number {
  return Date.now();
}

const CHAT_OPEN_KEY = 'floodmind_flow_chat_open';
const CHAT_MESSAGES_KEY = 'floodmind_flow_chat_messages';
const CHAT_GREETED_KEY = 'floodmind_flow_greeted';

/** Gentle 2-tone water-droplet chime synthesized with Web Audio API (no external audio assets). */
function playFlowPopChime(): boolean {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.close();
      return false;
    }
    const now = ctx.currentTime;
    const notes = [
      { freq: 587.33, start: 0, dur: 0.12 }, // D5
      { freq: 880.0, start: 0.09, dur: 0.18 }, // A5
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.start);
      gain.gain.setValueAtTime(0.001, now + n.start);
      gain.gain.exponentialRampToValueAtTime(0.08, now + n.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.02);
    }
    window.setTimeout(() => void ctx.close(), 500);
    return true;
  } catch {
    return false;
  }
}

const LANG_OPTIONS: { code: Lang; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'si', label: 'සිංහල' },
  { code: 'ta', label: 'தமிழ்' },
];

const UI_COPY: Record<
  Lang,
  {
    subtitle: string;
    welcomeLine1: string;
    welcomeLine2: string;
    welcomeLine3: string;
    placeholder: string;
    online: string;
    staySafe: string;
    poweredBy: string;
    tooltip: string;
    clearChat: string;
    teaserTitle: string;
    teaserBody: string;
    quickPrompts: (river: string) => string[];
  }
> = {
  en: {
    subtitle: 'Your Flood Monitoring Assistant',
    welcomeLine1: 'Hello! 👋',
    welcomeLine2: 'Welcome to FloodMind Sri Lanka.',
    welcomeLine3: "I'm here to help you with flood monitoring. How can I assist you today?",
    placeholder: 'Type your message...',
    online: 'Online',
    staySafe: 'Stay Safe. Sri Lanka.',
    poweredBy: 'Powered by FloodMind',
    tooltip: 'Chat with Flow',
    clearChat: 'New chat',
    teaserTitle: "Hi! I'm Flow",
    teaserBody: 'Ask me about live river levels or flood alerts.',
    quickPrompts: (river) => [
      `Current ${river} water level?`,
      '4-day flood forecast',
      'Explain flood thresholds',
      'Emergency contacts (117)',
    ],
  },
  si: {
    subtitle: 'ඔබේ ගංවතුර නිරීක්ෂණ සහායක',
    welcomeLine1: 'ආයුබෝවන්! 👋',
    welcomeLine2: 'FloodMind ශ්‍රී ලංකා වෙත සාදරයෙන් පිළිගනිමු.',
    welcomeLine3: 'ගංවතුර නිරීක්ෂණ තොරතුරු සඳහා මම ඔබට උදව් කිරීමට සූදානම්. අද මට ඔබට කෙසේ උදව් කළ හැකිද?',
    placeholder: 'ඔබේ පණිවිඩය ලියන්න...',
    online: 'සජීවී',
    staySafe: 'පරිස්සමින් ඉන්න. ශ්‍රී ලංකා.',
    poweredBy: 'Powered by FloodMind',
    tooltip: 'Flow සමඟ කතා කරන්න',
    clearChat: 'නව සංවාදයක්',
    teaserTitle: 'ආයුබෝවන්! මම Flow',
    teaserBody: 'සජීවී ජල මට්ටම් සහ අනාවැකි ගැන මගෙන් අහන්න.',
    quickPrompts: (river) => [
      `${river} දැනට ජල මට්ටම කීයද?`,
      'දින 4ක ගංවතුර අනාවැකිය',
      'ගංවතුර සීමා පැහැදිලි කරන්න',
      'හදිසි දුරකථන (117)',
    ],
  },
  ta: {
    subtitle: 'உங்கள் வெள்ள கண்காணிப்பு உதவியாளர்',
    welcomeLine1: 'வணக்கம்! 👋',
    welcomeLine2: 'FloodMind இலங்கைக்கு வரவேற்கிறோம்.',
    welcomeLine3: 'வெள்ள கண்காணிப்பு தகவல்களுக்கு நான் உங்களுக்கு உதவ தயாராக உள்ளேன். இன்று நான் உங்களுக்கு எவ்வாறு உதவலாம்?',
    placeholder: 'உங்கள் செய்தியை எழுதுங்கள்...',
    online: 'இணைப்பில்',
    staySafe: 'பாதுகாப்பாக இருங்கள். இலங்கை.',
    poweredBy: 'Powered by FloodMind',
    tooltip: 'Flow உடன் உரையாடுங்கள்',
    clearChat: 'புதிய உரையாடல்',
    teaserTitle: 'வணக்கம்! நான் Flow',
    teaserBody: 'நேரலை நீர் மட்டம் மற்றும் எச்சரிக்கைகளைக் கேளுங்கள்.',
    quickPrompts: (river) => [
      `${river} தற்போதைய நீர் மட்டம் என்ன?`,
      '4 நாள் வெள்ள முன்னறிவிப்பு',
      'வெள்ள வரம்புகளை விளக்குக',
      'அவசர எண்கள் (117)',
    ],
  },
};

function WaterDropletMascot({
  size = 34,
  withCircle = true,
  className = '',
}: {
  size?: number;
  withCircle?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <radialGradient id="fmDropGrad" cx="38%" cy="32%" r="68%">
          <stop offset="0%" stopColor="#9AF1FF" />
          <stop offset="55%" stopColor="#35C6DF" />
          <stop offset="100%" stopColor="#07879A" />
        </radialGradient>
      </defs>

      {withCircle && (
        <circle cx="24" cy="24" r="22.5" fill="#EAF5F8" stroke="#D5EBF0" strokeWidth="1.2" />
      )}

      <path
        d="M24 8.5C24 8.5 13 20.4 13 28.1C13 34.4 17.9 39.2 24 39.2C30.1 39.2 35 34.4 35 28.1C35 20.4 24 8.5 24 8.5Z"
        fill="url(#fmDropGrad)"
      />

      <path
        d="M17.5 23.4C18.5 19.3 21.1 15.1 23 12.6C21.4 16.5 20.5 20.2 20.2 23.6C19.3 24.1 18.2 24 17.5 23.4Z"
        fill="#FFFFFF"
        fillOpacity="0.65"
      />

      <ellipse cx="17.2" cy="30.6" rx="1.8" ry="1.1" fill="#7DE6F5" fillOpacity="0.65" />
      <ellipse cx="30.8" cy="30.6" rx="1.8" ry="1.1" fill="#7DE6F5" fillOpacity="0.65" />

      <circle cx="19.8" cy="28" r="1.9" fill="#0B2340" />
      <circle cx="28.2" cy="28" r="1.9" fill="#0B2340" />
      <circle cx="20.4" cy="27.3" r="0.6" fill="#FFFFFF" />
      <circle cx="28.8" cy="27.3" r="0.6" fill="#FFFFFF" />

      <path
        d="M21.4 31.6C22.2 33 23.1 33.6 24 33.6C24.9 33.6 25.8 33 26.6 31.6"
        stroke="#0B2340"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ShieldCheckIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      width="14"
      height="14"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path
        d="M10 2L3.5 4.8V9.6C3.5 13.7 6.3 17.4 10 18.4C13.7 17.4 16.5 13.7 16.5 9.6V4.8L10 2Z"
        fill="#008090"
      />
      <path
        d="M7.2 10.1L9.1 12L13 8.1"
        stroke="#FFFFFF"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function buildDeterministicReply(
  question: string,
  riverName: string,
  stationName: string | null,
  sectionName: string,
  lang: Lang
): string {
  const q = question.toLowerCase().trim();
  const target = stationName ? `${stationName} (${riverName})` : riverName;

  if (lang === 'si') {
    if (q.includes('117') || q.includes('1990') || q.includes('හදිසි') || q.includes('වතුර')) {
      return 'කරුණාකර සන්සුන්ව සිට ආරක්ෂිත උස් බිමකට යන්න.\n\nශ්‍රී ලංකා හදිසි දුරකථන අංක:\n• ආපදා කළමනාකරණ මධ්‍යස්ථානය (DMC): 117\n• සුවසැරිය ගිලන් රථ: 1990\n• පොලිසිය: 119\n• ගිනි නිවීමේ සේවාව: 110';
    }
    if (q.includes('සීමා') || q.includes('සුළු') || q.includes('මහා') || q.includes('අවදානම්')) {
      return `${target} සඳහා ගංවතුර මට්ටම් සීමා:\n• සාමාන්‍ය: ආරක්ෂිත මට්ටම\n• සුළු ගංවතුර: පහත් මාර්ග සහ කෙත්වතු යටවිය හැක\n• මහා ගංවතුර: නිවාස සහ ප්‍රධාන මාර්ග අවදානමේ\n• අවදානම් මට්ටම: වහාම ඉවත් විය යුතු තත්ත්වය`;
    }
    return `ආයුබෝවන්! මම Flow. ඔබ දැනට ${target} නිරීක්ෂණය කරමින් සිටී. ජල මට්ටම්, දින 4ක අනාවැකි, ගංවතුර සීමා හෝ හදිසි දුරකථන (117 / 1990) පිළිබඳව මගෙන් විමසන්න.`;
  }

  if (lang === 'ta') {
    if (q.includes('117') || q.includes('1990') || q.includes('அவசர') || q.includes('வெள்ளம்')) {
      return 'தயவுசெய்து அமைதியாக இருந்து பாதுகாப்பான உயரமான இடத்திற்குச் செல்லவும்.\n\nஇலங்கை அவசர எண்கள்:\n• அனர்த்த முகாமைத்துவ நிலையம் (DMC): 117\n• சுவசரிய அம்புலன்ஸ்: 1990\n• பொலிஸ்: 119\n• தீயணைப்பு சேவை: 110';
    }
    if (q.includes('வரம்பு') || q.includes('சிறு') || q.includes('பெரு') || q.includes('அபாய')) {
      return `${target} க்கான வெள்ள மட்ட வரம்புகள்:\n• சாதாரணம்: பாதுகாப்பான நிலை\n• சிறு வெள்ளம்: தாழ்வான சாலைகள் மற்றும் வயல்கள்\n• பெரு வெள்ளம்: வீடுகள் மற்றும் பிரதான சாலைகள் அபாயத்தில்\n• அபாய மட்டம்: உடனடியாக வெளியேற வேண்டும்`;
    }
    return `வணக்கம்! நான் Flow. நீங்கள் தற்போது ${target} ஐ கண்காணித்து வருகிறீர்கள். நீர் மட்டங்கள், 4 நாள் முன்னறிவிப்புகள், வெள்ள வரம்புகள் அல்லது அவசர எண்கள் (117 / 1990) பற்றி என்னிடம் கேட்கலாம்.`;
  }

  // Detect Singlish / Tanglish when English locale is active
  if (/\b(kohomada|ayubowan|wathura|ganga|ganwathura|kiyada)\b/.test(q)) {
    return `Ayubowan! Mama Flow, oyage FloodMind sahayaka. Danata oya ${target} balanawa. Wathura mattama, dina 4 anawakiyak, ho hadisi durakathana (117 / 1990) gana ahanna!`;
  }
  if (/\b(vanakkam|epdi|eppadi|tanni|thanni|vellam|enna)\b/.test(q)) {
    return `Vanakkam! Naan Flow, ungal FloodMind uthaviyalar. Ippo neenga ${target} paakureenga. Thanni level, 4 naal forecast, allathu avasara number (117 / 1990) pathi kelunga!`;
  }

  if (/^(hi|hello|hey|good morning|good afternoon|good evening|yo|hola)\b/.test(q)) {
    return `Hello! I'm Flow, your FloodMind assistant. You're currently viewing ${sectionName} for ${target}. Ask me about live water levels, 4-day forecasts, flood thresholds, or Sri Lanka emergency contacts (117 / 1990).`;
  }

  if (/^(thanks|thank you|thx|cheers|ok|okay|great|cool)\b/.test(q)) {
    return `You're welcome! Stay safe and let me know anytime you want to check ${riverName} conditions or flood safety guidance.`;
  }

  if (q.includes('117') || q.includes('1990') || q.includes('emergency') || q.includes('help') || q.includes('evac') || q.includes('under the water') || q.includes('flooded')) {
    return 'Please stay calm and move to higher ground immediately if you can safely do so.\n\nSri Lanka Emergency Contacts:\n• Disaster Management Centre (DMC): 117\n• Suwasariya Ambulance: 1990\n• Police Emergency: 119\n• Fire & Rescue: 110';
  }

  if (q.includes('threshold') || q.includes('minor') || q.includes('major') || q.includes('critical')) {
    return `FloodMind uses Sri Lanka Irrigation Department thresholds for ${target}:\n• Normal: Safe baseline\n• Minor: Low-lying roads & fields may flood\n• Major: Homes & main roads at risk\n• Critical: Immediate evacuation danger`;
  }

  return `You are viewing ${sectionName} for ${target}. You can ask me about live water levels, 4-day forecasts, flood thresholds (Minor, Major, Critical), or Sri Lanka emergency hotlines (117 / 1990).`;
}

export default function AskFlowLauncher({
  riverKey = 'kelani',
  riverName = 'Selected River',
  stationName = null,
  sectionName,
}: AskFlowLauncherProps) {
  const { lang, setLang } = useLanguage();
  const copy = UI_COPY[lang] ?? UI_COPY.en;

  const [open, setOpen] = useState(false);
  const [showTeaser, setShowTeaser] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [sending, setSending] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [interactionState, setInteractionState] = useState<{
    riverKey: string;
    lang: Lang;
    id: string | null;
  }>({
    riverKey,
    lang,
    id: null,
  });
  const msgSeqRef = useRef(0);
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Restore open state and messages across locale switches so the chatbot never disappears
  useEffect(() => {
    try {
      const wasOpen = window.sessionStorage.getItem(CHAT_OPEN_KEY) === '1';
      const savedRaw = window.sessionStorage.getItem(CHAT_MESSAGES_KEY);
      const savedMsgs = savedRaw ? (JSON.parse(savedRaw) as Message[]) : null;
      if (wasOpen || (Array.isArray(savedMsgs) && savedMsgs.length > 0)) {
        const timer = window.setTimeout(() => {
          if (wasOpen) setOpen(true);
          if (Array.isArray(savedMsgs) && savedMsgs.length > 0) {
            setMessages(savedMsgs);
            msgSeqRef.current = savedMsgs.length;
          }
        }, 0);
        return () => window.clearTimeout(timer);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const toggleOpen = (next: boolean) => {
    setOpen(next);
    if (next) setShowTeaser(false);
    try {
      if (next) {
        window.sessionStorage.setItem(CHAT_OPEN_KEY, '1');
        window.sessionStorage.setItem(CHAT_GREETED_KEY, '1');
      } else {
        window.sessionStorage.removeItem(CHAT_OPEN_KEY);
      }
    } catch {
      /* ignore */
    }
  };

  // On initial dashboard load, pop up Flow's waving greeting card with a gentle chime once per session
  useEffect(() => {
    try {
      if (
        window.sessionStorage.getItem(CHAT_OPEN_KEY) === '1' ||
        window.sessionStorage.getItem(CHAT_GREETED_KEY) === '1'
      ) {
        return;
      }
    } catch {
      return;
    }

    let pendingSoundCleanup: (() => void) | null = null;
    const popTimer = window.setTimeout(() => {
      setShowTeaser(true);
      try {
        window.sessionStorage.setItem(CHAT_GREETED_KEY, '1');
      } catch {
        /* ignore */
      }
      const played = playFlowPopChime();
      if (!played) {
        // If browser autoplay policy blocked sound before interaction, play gently on first user interaction
        const onFirstGesture = () => {
          playFlowPopChime();
          window.removeEventListener('pointerdown', onFirstGesture);
          window.removeEventListener('keydown', onFirstGesture);
        };
        window.addEventListener('pointerdown', onFirstGesture, { once: true });
        window.addEventListener('keydown', onFirstGesture, { once: true });
        pendingSoundCleanup = () => {
          window.removeEventListener('pointerdown', onFirstGesture);
          window.removeEventListener('keydown', onFirstGesture);
        };
      }
    }, 900);

    return () => {
      window.clearTimeout(popTimer);
      pendingSoundCleanup?.();
    };
  }, []);

  useEffect(() => {
    try {
      if (messages.length > 0) {
        window.sessionStorage.setItem(CHAT_MESSAGES_KEY, JSON.stringify(messages.slice(-20)));
      }
    } catch {
      /* ignore */
    }
  }, [messages]);

  // Reset server-side interaction thread whenever river OR language changes so replies stay strictly in the selected language
  const activeInteractionId =
    interactionState.riverKey === riverKey && interactionState.lang === lang
      ? interactionState.id
      : null;

  useEffect(() => {
    if (!open) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') toggleOpen(false);
    };
    document.addEventListener('keydown', onEsc);
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 120);
    return () => {
      document.removeEventListener('keydown', onEsc);
      window.clearTimeout(focusTimer);
    };
  }, [open]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, sending, statusNote, open]);

  const clearChat = () => {
    setMessages([]);
    setStatusNote('');
    setInteractionState({ riverKey, lang, id: null });
    msgSeqRef.current = 0;
    try {
      window.sessionStorage.removeItem(CHAT_MESSAGES_KEY);
    } catch {
      /* ignore */
    }
    inputRef.current?.focus();
  };

  const handleLanguageChange = (nextLang: Lang) => {
    if (nextLang === lang) return;
    try {
      window.sessionStorage.setItem(CHAT_OPEN_KEY, '1');
      if (messages.length > 0) {
        window.sessionStorage.setItem(CHAT_MESSAGES_KEY, JSON.stringify(messages.slice(-20)));
      }
    } catch {
      /* ignore */
    }
    setInteractionState({ riverKey, lang: nextLang, id: null });
    setLang(nextLang);
  };

  const sendQuestion = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    const seq = (msgSeqRef.current += 1);
    const userMsg: Message = { id: `u-${seq}`, role: 'user', text: trimmed, sentAt: nowMs() };
    const assistantId = `a-${seq}`;

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);
    setStatusNote('');

    let streamedText = '';
    let usedFallback = false;
    const abortCtrl = new AbortController();
    const timeoutId = window.setTimeout(() => abortCtrl.abort(), 18_000);

    try {
      const res = await fetch('/api/ask-flow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: abortCtrl.signal,
        body: JSON.stringify({
          question: trimmed,
          riverKey,
          riverName,
          stationName,
          sectionName,
          locale: lang,
          previousInteractionId: activeInteractionId,
        }),
      });

      const contentType = res.headers.get('content-type') || '';

      if (res.ok && contentType.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        setMessages((prev) => [
          ...prev,
          { id: assistantId, role: 'assistant', text: '', sentAt: nowMs() },
        ]);

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split('\n\n');
          buffer = lines.pop() ?? '';

          for (const block of lines) {
            const dataLine = block
              .split('\n')
              .find((l) => l.startsWith('data: '));
            if (!dataLine) continue;

            try {
              const evt = JSON.parse(dataLine.slice(6)) as {
                type: 'delta' | 'status' | 'done' | 'fallback';
                text?: string;
                interactionId?: string | null;
              };

              if (evt.type === 'status' && evt.text) {
                setStatusNote(evt.text);
              } else if (evt.type === 'delta' && evt.text) {
                setStatusNote('');
                streamedText += evt.text;
                const currentText = streamedText;
                setMessages((prev) =>
                  prev.map((m) => (m.id === assistantId ? { ...m, text: currentText } : m))
                );
              } else if (evt.type === 'done' && evt.interactionId) {
                setInteractionState({ riverKey, lang, id: evt.interactionId });
              } else if (evt.type === 'fallback') {
                usedFallback = true;
              }
            } catch {
              // Ignore malformed SSE chunk
            }
          }
        }
      } else {
        usedFallback = true;
      }
    } catch {
      usedFallback = true;
    } finally {
      window.clearTimeout(timeoutId);
    }

    if (usedFallback || !streamedText.trim()) {
      const fallbackReply = buildDeterministicReply(trimmed, riverName, stationName, sectionName, lang);
      setMessages((prev) => {
        const exists = prev.some((m) => m.id === assistantId);
        const ts = nowMs();
        if (exists) {
          return prev.map((m) =>
            m.id === assistantId ? { ...m, text: fallbackReply, sentAt: ts } : m
          );
        }
        return [...prev, { id: assistantId, role: 'assistant', text: fallbackReply, sentAt: ts }];
      });
    }

    setStatusNote('');
    setSending(false);
  };

  const quickPrompts = copy.quickPrompts(riverName);

  const isStreamingReply =
    messages[messages.length - 1]?.role === 'assistant' &&
    messages[messages.length - 1]?.text.length > 0;

  return (
    <div className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-3 sm:bottom-6 sm:right-6 z-[60] flex flex-col items-end">
      {/* Chat Window */}
      {open && (
        <div
          role="dialog"
          aria-label="Flow — Flood Monitoring Assistant"
          className="fm-chat-panel-in mb-3 w-[calc(100vw-1.5rem)] sm:w-[400px] max-w-[420px] h-[min(590px,calc(100dvh-6.5rem))] rounded-[26px] bg-white border border-[#DCE8F0] shadow-[0_20px_56px_rgba(11,35,64,0.2)] overflow-hidden flex flex-col"
        >
          {/* 1. Header */}
          <div className="relative shrink-0 px-4 pt-3.5 pb-4 bg-gradient-to-r from-[#0B2340] via-[#0A3A4E] to-[#087985] text-white">
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-3 min-w-0">
                <WaterDropletMascot size={38} className="drop-shadow-xs" />
                <div className="min-w-0">
                  <h2 className="text-[15px] font-extrabold tracking-tight leading-tight text-white">
                    Flow
                  </h2>
                  <p className="text-[11px] text-[#C8EEF3] leading-snug truncate">
                    {copy.subtitle}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={clearChat}
                    disabled={sending}
                    aria-label={copy.clearChat}
                    title={copy.clearChat}
                    className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40 text-white flex items-center justify-center text-xs transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#18B6D2]"
                  >
                    <i className="fas fa-rotate-right" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => toggleOpen(false)}
                  aria-label="Close chat"
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center text-base transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#18B6D2]"
                >
                  ×
                </button>
              </div>
            </div>

            <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/10 text-[10px] font-medium text-[#E0F5F8] max-w-full">
              <i className="fas fa-location-dot text-[9px] text-[#7DE2F2] shrink-0" aria-hidden="true" />
              <span className="truncate">
                {sectionName} · {stationName ? `${stationName} · ` : ''}{riverName}
              </span>
            </div>

            <svg
              viewBox="0 0 400 14"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="absolute bottom-0 left-0 right-0 w-full h-2.5 pointer-events-none"
            >
              <path
                d="M0 10 Q100 0 200 8 T400 6 L400 14 L0 14 Z"
                fill="#FFFFFF"
              />
            </svg>
          </div>

          {/* 2. Scrollable Messages Area */}
          <div
            ref={listRef}
            className="flex-1 min-h-0 overflow-y-auto px-4 py-4 flex flex-col gap-3.5 bg-white"
          >
            {/* Welcoming Assistant Bubble */}
            <div className="fm-chat-msg-in flex items-start gap-2.5">
              <WaterDropletMascot size={34} className="mt-0.5" />
              <div className="w-fit max-w-[84%] rounded-[20px] rounded-tl-[6px] bg-[#F5F9FC] border border-[#E4EEF5] shadow-[0_2px_8px_rgba(11,35,64,0.04)] px-4 py-3 text-[13px] text-[#0B2340] leading-relaxed break-words [overflow-wrap:anywhere]">
                <p className="font-bold text-[#0B2340]">{copy.welcomeLine1}</p>
                <p className="font-bold text-[#0B2340] mt-1">{copy.welcomeLine2}</p>
                <p className="text-[#334E68] mt-1">{copy.welcomeLine3}</p>
              </div>
            </div>

            {/* Quick-start suggestions before first user message */}
            {messages.length === 0 && (
              <div className="pl-11 flex flex-wrap gap-1.5">
                {quickPrompts.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void sendQuestion(q)}
                    className="px-3 py-1.5 rounded-full bg-[#F5F9FC] border border-[#D4E6EE] hover:border-[#008090] hover:bg-[#EAF6F8] text-[11px] font-semibold text-[#0B2340] transition cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {/* Conversation Messages */}
            {messages
              .filter((m) => m.text.length > 0)
              .map((m) => {
                const timeText = m.sentAt ? formatTimeHHMM(new Date(m.sentAt), lang) : null;
                return m.role === 'user' ? (
                  <div key={m.id} className="fm-chat-msg-in flex items-end justify-end gap-2">
                    <div className="flex flex-col items-end max-w-[78%]">
                      <div className="w-fit px-4 py-2.5 rounded-[20px] rounded-br-[6px] bg-[#008090] text-white text-[13px] leading-relaxed shadow-[0_2px_8px_rgba(0,128,144,0.2)] whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                        {m.text}
                      </div>
                      {timeText && (
                        <time
                          dateTime={new Date(m.sentAt!).toISOString()}
                          className="mt-1 mr-1 text-[10px] font-medium text-[#64748B] tabular-nums"
                        >
                          {timeText}
                        </time>
                      )}
                    </div>
                    <span
                      aria-hidden="true"
                      className="w-8 h-8 mb-4 rounded-full bg-[#E5EEF5] text-[#4E6E8E] flex items-center justify-center shrink-0"
                    >
                      <i className="fas fa-user text-xs" />
                    </span>
                  </div>
                ) : (
                  <div key={m.id} className="fm-chat-msg-in flex items-start gap-2.5">
                    <WaterDropletMascot size={34} className="mt-0.5" />
                    <div className="flex flex-col items-start max-w-[84%]">
                      <div className="w-fit self-start px-4 py-3 rounded-[20px] rounded-tl-[6px] bg-[#F5F9FC] border border-[#E4EEF5] text-[#0B2340] text-[13px] leading-relaxed shadow-[0_2px_8px_rgba(11,35,64,0.04)] whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                        {m.text}
                      </div>
                      {timeText && (
                        <time
                          dateTime={new Date(m.sentAt!).toISOString()}
                          className="mt-1 ml-1 text-[10px] font-medium text-[#64748B] tabular-nums"
                        >
                          {timeText}
                        </time>
                      )}
                    </div>
                  </div>
                );
              })}

            {/* Three-dot Typing / Tool Status Indicator */}
            {sending && (statusNote || !isStreamingReply) && (
              <div className="fm-chat-msg-in flex items-start gap-2.5" role="status" aria-live="polite">
                <WaterDropletMascot size={34} className="mt-0.5" />
                <div className="w-fit max-w-[84%] px-4 py-3 rounded-[20px] rounded-tl-[6px] bg-[#F5F9FC] border border-[#E4EEF5] shadow-[0_2px_8px_rgba(11,35,64,0.04)] inline-flex items-center gap-2 text-xs text-[#475569]">
                  <span className="inline-flex items-center gap-1" aria-hidden="true">
                    <span className="fm-typing-dot w-1.5 h-1.5 rounded-full bg-[#008090]" />
                    <span className="fm-typing-dot w-1.5 h-1.5 rounded-full bg-[#008090]" />
                    <span className="fm-typing-dot w-1.5 h-1.5 rounded-full bg-[#008090]" />
                  </span>
                  {statusNote && <span className="text-[11px] font-medium">{statusNote}</span>}
                </div>
              </div>
            )}
          </div>

          {/* 3. Default "Stay Safe. Sri Lanka." Divider */}
          <div className="shrink-0 px-5 pt-1 pb-2 bg-white flex items-center gap-3">
            <span className="flex-1 h-px bg-[#E5EEF5]" aria-hidden="true" />
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#5A6B7C] whitespace-nowrap">
              <span>{copy.staySafe}</span>
              <i className="fas fa-heart text-[#008090] text-[11px]" aria-hidden="true" />
            </span>
            <span className="flex-1 h-px bg-[#E5EEF5]" aria-hidden="true" />
          </div>

          {/* 4. Fixed Chat Input Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendQuestion(input);
            }}
            className="shrink-0 px-4 pb-2.5 bg-white"
          >
            <div className="flex items-center gap-2 bg-white border border-[#D4E2EC] focus-within:border-[#008090] focus-within:ring-2 focus-within:ring-[#008090]/15 rounded-full pl-4 pr-1.5 py-1.5 shadow-[0_2px_10px_rgba(11,35,64,0.04)] transition">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={sending}
                placeholder={copy.placeholder}
                className="flex-1 min-w-0 bg-transparent py-1 text-[13px] text-[#0B2340] placeholder:text-[#8A9BB0] focus:outline-none disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label="Send message"
                className="w-9 h-9 rounded-full bg-gradient-to-br from-[#0EA5B7] to-[#007D8C] hover:brightness-105 disabled:opacity-40 text-white flex items-center justify-center shrink-0 shadow-xs transition active:scale-95 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#18B6D2]"
              >
                <i className="fas fa-paper-plane text-xs" aria-hidden="true" />
              </button>
            </div>
          </form>

          {/* 5. Single-Row Minimal Footer */}
          <div className="shrink-0 px-3.5 py-2.5 bg-[#FAFCFE] border-t border-[#EDF3F8] flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 text-[10.5px]">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#16A34A] whitespace-nowrap">
                <span className="w-2 h-2 rounded-full bg-[#22C55E]" aria-hidden="true" />
                <span>{copy.online}</span>
              </span>

              <span className="h-3 w-px bg-[#D8E3EC]" aria-hidden="true" />

              <div className="flex items-center gap-1" role="group" aria-label="Chat language">
                <i className="fas fa-globe text-[#4E6E8E] text-[11px] mr-0.5" aria-hidden="true" />
                {LANG_OPTIONS.map((opt) => {
                  const active = lang === opt.code;
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      lang={opt.code}
                      aria-pressed={active}
                      onClick={() => handleLanguageChange(opt.code)}
                      className={`px-1 py-0.5 rounded transition cursor-pointer ${
                        active
                          ? 'text-[#008090] font-bold'
                          : 'text-[#4E6E8E] hover:text-[#0B2340] font-medium'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <span className="inline-flex items-center gap-1 font-semibold text-[#334E68] whitespace-nowrap">
              <ShieldCheckIcon />
              <span>{copy.poweredBy}</span>
            </span>
          </div>
        </div>
      )}

      {/* Waving Flow Greeting Popup on Dashboard Load */}
      {!open && showTeaser && (
        <div
          role="status"
          className="fm-chat-panel-in mb-2.5 max-w-[260px] rounded-2xl rounded-br-[6px] bg-white border border-[#CBE4E8] shadow-[0_12px_32px_rgba(11,35,64,0.16)] p-3 flex items-start gap-2.5"
        >
          <button
            type="button"
            onClick={() => toggleOpen(true)}
            className="flex items-start gap-2.5 text-left min-w-0 flex-1 cursor-pointer group focus:outline-none"
          >
            <WaterDropletMascot size={36} className="mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-[#0B2340] flex items-center gap-1">
                <span>{copy.teaserTitle}</span>
                <span className="fm-wave-hand text-sm" aria-hidden="true">👋</span>
              </p>
              <p className="text-[11px] text-[#475569] leading-snug mt-0.5 group-hover:text-[#087985] transition">
                {copy.teaserBody}
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setShowTeaser(false)}
            aria-label="Dismiss greeting"
            className="w-5 h-5 rounded-full text-[#94A3B8] hover:text-[#0B2340] hover:bg-[#F1F5F9] flex items-center justify-center text-xs shrink-0 cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

      {/* 6. Circular Floating Chat Launcher */}
      <div className="relative group flex items-center">
        {!open && (
          <span
            role="tooltip"
            className="pointer-events-none absolute right-full mr-3 px-3 py-1.5 rounded-full bg-[#0B2340] text-white text-xs font-semibold whitespace-nowrap shadow-md opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-focus-within:opacity-100 group-focus-within:translate-x-0 transition-all duration-150 hidden sm:inline-block"
          >
            {copy.tooltip}
          </span>
        )}

        <button
          type="button"
          onClick={() => toggleOpen(!open)}
          aria-expanded={open}
          aria-label={copy.tooltip}
          title={copy.tooltip}
          className={`${!open ? 'fm-chat-launcher-jump' : ''} w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-[#065A64] hover:bg-[#054850] text-white shadow-[0_10px_28px_rgba(6,90,100,0.42)] border border-white/20 flex items-center justify-center transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#18B6D2] focus-visible:ring-offset-2`}
        >
          {open ? (
            <i className="fas fa-xmark text-lg" aria-hidden="true" />
          ) : (
            <svg
              viewBox="0 0 28 28"
              width="26"
              height="26"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <path
                d="M14 4C8.48 4 4 8.03 4 13C4 15.63 5.26 17.99 7.26 19.63L6.2 23.8L10.63 21.74C11.7 21.91 12.83 22 14 22C19.52 22 24 17.97 24 13C24 8.03 19.52 4 14 4Z"
                fill="currentColor"
                fillOpacity="0.18"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinejoin="round"
              />
              <path
                d="M14 8.3C14 8.3 10.6 12.1 10.6 14.5C10.6 16.4 12.12 17.9 14 17.9C15.88 17.9 17.4 16.4 17.4 14.5C17.4 12.1 14 8.3 14 8.3Z"
                fill="currentColor"
              />
            </svg>
          )}
        </button>
      </div>
    </div>
  );
}
