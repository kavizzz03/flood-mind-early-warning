'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useRouter } from '@/i18n/navigation';
import { formatTimeHHMM } from '@/i18n/format';
import { FloodMindMark } from '@/components/FloodMindLogo';
import FlowStructuredCard, { type FlowCardData } from '@/components/FlowStructuredCard';
import FlowStatusCard from './FlowStatusCard';
import FlowContactCard from './FlowContactCard';
import FlowVoicePlayer from './FlowVoicePlayer';
import {
  FLOW_COPY,
  detectMessageLanguage,
  isContactTeamIntent,
} from './language';
import { defaultGeminiTts } from './tts';
import {
  MOCK_STATIONS,
  type AssistantConnectionStatus,
  type FlowChatProps,
  type FlowLang,
  type FlowMessage,
  type StationStatusData,
  type TtsPlaybackHandle,
} from './types';

const LANG_OPTIONS: Array<{
  code: FlowLang;
  label: string;
  shortLabel: string;
  ariaLabel: string;
}> = [
  { code: 'en', label: 'English', shortLabel: 'EN', ariaLabel: 'English' },
  { code: 'si', label: 'සිංහල', shortLabel: 'සිං', ariaLabel: 'Sinhala' },
  { code: 'ta', label: 'தமிழ்', shortLabel: 'தமிழ்', ariaLabel: 'Tamil' },
];

const SPEEDS: Array<1 | 1.5 | 2> = [1, 1.5, 2];

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall back to execCommand below */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

function getFontFamilyForLang(lang: FlowLang): string {
  if (lang === 'si') {
    return "var(--font-sinhala), 'Noto Sans Sinhala', var(--font-inter), 'Inter', sans-serif";
  }
  if (lang === 'ta') {
    return "var(--font-tamil), 'Noto Sans Tamil', var(--font-inter), 'Inter', sans-serif";
  }
  return "var(--font-inter), 'Inter', var(--font-sinhala), 'Noto Sans Sinhala', var(--font-tamil), 'Noto Sans Tamil', sans-serif";
}

function getBubbleLineHeight(msgLang: FlowLang): string {
  return msgLang === 'si' || msgLang === 'ta' ? 'leading-[1.68]' : 'leading-relaxed';
}

export default function FlowChat({
  open,
  onClose,
  sectionName = 'Overview',
  riverKey = 'kelani',
  riverName = 'Kelani River',
  stations,
  initialStationName = null,
  defaultLang = 'en',
  onLangChange,
  onViewMap,
  onNotifyMe,
  ttsProvider = defaultGeminiTts,
  apiEndpoint = '/api/ask-flow',
  whatsappUrl,
}: FlowChatProps) {
  const router = useRouter();
  const inputId = useId();
  const titleId = useId();

  const [langOverride, setLangOverride] = useState<FlowLang | null>(null);
  const lang: FlowLang = onLangChange ? defaultLang : (langOverride ?? defaultLang);
  const [messages, setMessages] = useState<FlowMessage[]>([]);
  const [input, setInput] = useState('');
  const [connectionStatus, setConnectionStatus] = useState<AssistantConnectionStatus>('ready');
  const [statusNote, setStatusNote] = useState('');
  const [stationPickerOpen, setStationPickerOpen] = useState(false);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [vvMetrics, setVvMetrics] = useState<{
    height: number;
    keyboardInset: number;
  } | null>(null);
  const [selectedStationId, setSelectedStationId] = useState<string | number | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [interactionId, setInteractionId] = useState<string | null>(null);

  // User message interaction state (Edit + mobile three-dot menu)
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [mobileMenuMsgId, setMobileMenuMsgId] = useState<string | null>(null);

  // Voice playback state (single active message at a time)
  const [activeAudioId, setActiveAudioId] = useState<string | null>(null);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioPaused, setAudioPaused] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const [audioElapsed, setAudioElapsed] = useState(0);
  const [audioDuration, setAudioDuration] = useState(5);
  const [audioRate, setAudioRate] = useState<1 | 1.5 | 2>(1);
  const [audioError, setAudioError] = useState<{ messageId: string; text: string } | null>(null);

  const audioHandleRef = useRef<TtsPlaybackHandle | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const langMenuRef = useRef<HTMLDivElement | null>(null);
  const stationPickerRef = useRef<HTMLDivElement | null>(null);
  const msgSeqRef = useRef(0);
  const messagesRef = useRef<FlowMessage[]>(messages);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const effectiveStations = useMemo<StationStatusData[]>(
    () => (stations && stations.length > 0 ? stations : MOCK_STATIONS),
    [stations]
  );

  const activeStation = useMemo<StationStatusData>(() => {
    if (selectedStationId != null) {
      const byId = effectiveStations.find((s) => String(s.id) === String(selectedStationId));
      if (byId) return byId;
    }
    if (initialStationName) {
      const target = initialStationName.trim().toLowerCase();
      const byName = effectiveStations.find((s) => s.name.trim().toLowerCase() === target);
      if (byName) return byName;
    }
    return effectiveStations[0] ?? MOCK_STATIONS[0];
  }, [effectiveStations, initialStationName, selectedStationId]);

  const copy = FLOW_COPY[lang] ?? FLOW_COPY.en;
  const activeLangOption = LANG_OPTIONS.find((o) => o.code === lang) ?? LANG_OPTIONS[0];
  const ttsSupported = useMemo(() => ttsProvider.isSupported(), [ttsProvider]);

  const resizeTextarea = useCallback((el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(112, el.scrollHeight)}px`;
  }, []);

  const stopVoicePlayback = useCallback(() => {
    audioHandleRef.current?.stop();
    audioHandleRef.current = null;
    ttsProvider.stopAll();
    setActiveAudioId(null);
    setAudioLoading(false);
    setAudioPaused(false);
    setAudioProgress(0);
    setAudioElapsed(0);
  }, [ttsProvider]);

  const handleResetChat = useCallback(() => {
    stopVoicePlayback();
    setMessages([]);
    setInteractionId(null);
    setInput('');
    setEditingMessageId(null);
    setStatusNote('');
    setAudioError(null);
    setStationPickerOpen(false);
    setLangMenuOpen(false);
    setConnectionStatus(
      typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'ready'
    );
    if (inputRef.current) {
      inputRef.current.style.height = 'auto';
    }
  }, [stopVoicePlayback]);

  const handleClose = useCallback(() => {
    stopVoicePlayback();
    setStationPickerOpen(false);
    setLangMenuOpen(false);
    setMobileMenuMsgId(null);
    setEditingMessageId(null);
    onClose();
  }, [onClose, stopVoicePlayback]);

  // Keep bottom-right mobile panel positioned cleanly above the virtual keyboard
  useEffect(() => {
    if (!open || typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;

    const syncViewport = () => {
      if (window.innerWidth >= 640) {
        setVvMetrics(null);
        return;
      }
      const keyboardInset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      if (keyboardInset > 60) {
        setVvMetrics({
          height: vv.height,
          keyboardInset,
        });
      } else {
        setVvMetrics(null);
      }
    };

    vv.addEventListener('resize', syncViewport);
    vv.addEventListener('scroll', syncViewport);
    return () => {
      vv.removeEventListener('resize', syncViewport);
      vv.removeEventListener('scroll', syncViewport);
      setVvMetrics(null);
    };
  }, [open]);

  // Stop external TTS playback whenever panel closes or unmounts
  useEffect(() => {
    if (!open) {
      audioHandleRef.current?.stop();
      audioHandleRef.current = null;
      ttsProvider.stopAll();
    }
  }, [open, ttsProvider]);

  useEffect(() => {
    return () => {
      audioHandleRef.current?.stop();
      audioHandleRef.current = null;
      ttsProvider.stopAll();
    };
  }, [ttsProvider]);

  // Track browser online/offline status
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOffline = () => setConnectionStatus('offline');
    const onOnline = () =>
      setConnectionStatus((prev) => (prev === 'offline' ? 'ready' : prev));
    if (!navigator.onLine) onOffline();
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  // Auto-scroll to newest message and whenever mobile keyboard resizes viewport
  useEffect(() => {
    if (!open || !listRef.current) return;
    listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages, open, statusNote, connectionStatus, vvMetrics]);

  // Close dropdowns / mobile action menu on outside pointerdown
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (langMenuOpen && langMenuRef.current && !langMenuRef.current.contains(target)) {
        setLangMenuOpen(false);
      }
      if (
        stationPickerOpen &&
        stationPickerRef.current &&
        !stationPickerRef.current.contains(target)
      ) {
        setStationPickerOpen(false);
      }
      if (mobileMenuMsgId) {
        const el = e.target as HTMLElement | null;
        if (!el?.closest('[data-user-msg-actions]')) {
          setMobileMenuMsgId(null);
        }
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open, langMenuOpen, stationPickerOpen, mobileMenuMsgId]);

  // Keyboard Escape hierarchy: menus -> editing -> close chat
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (langMenuOpen) {
        setLangMenuOpen(false);
      } else if (stationPickerOpen) {
        setStationPickerOpen(false);
      } else if (mobileMenuMsgId) {
        setMobileMenuMsgId(null);
      } else if (editingMessageId) {
        setEditingMessageId(null);
        setInput('');
        if (inputRef.current) inputRef.current.style.height = 'auto';
      } else {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, handleClose, langMenuOpen, stationPickerOpen, mobileMenuMsgId, editingMessageId]);

  const handleSelectLang = (nextLang: FlowLang) => {
    setLangOverride(nextLang);
    onLangChange?.(nextLang);
    setLangMenuOpen(false);
  };

  const handleStartVoice = useCallback(
    (messageId: string) => {
      const targetMsg = messagesRef.current.find((m) => m.id === messageId);
      const textToSpeak = (targetMsg?.speechText || targetMsg?.text || '').trim();
      if (!targetMsg || !textToSpeak) return;

      stopVoicePlayback();
      setAudioError(null);
      setActiveAudioId(messageId);
      setAudioPaused(false);
      setAudioProgress(0);
      setAudioElapsed(0);

      const handle = ttsProvider.speak({
        text: textToSpeak,
        lang: targetMsg.lang,
        speechLanguage: targetMsg.speechLanguage,
        rate: audioRate,
        onLoadingChange: (isLoading) => {
          setAudioLoading(isLoading);
        },
        onProgress: (progress, elapsed, duration) => {
          setAudioProgress(progress);
          setAudioElapsed(elapsed);
          setAudioDuration(duration);
        },
        onEnd: () => {
          audioHandleRef.current = null;
          setActiveAudioId(null);
          setAudioLoading(false);
          setAudioPaused(false);
          setAudioProgress(0);
          setAudioElapsed(0);
        },
        onError: (errMsg) => {
          audioHandleRef.current = null;
          setActiveAudioId(null);
          setAudioLoading(false);
          setAudioPaused(false);
          setAudioError({
            messageId,
            text: errMsg || 'Voice playback is temporarily unavailable for this message.',
          });
        },
      });

      audioHandleRef.current = handle;
    },
    [audioRate, stopVoicePlayback, ttsProvider]
  );

  const handleTogglePauseVoice = useCallback(() => {
    if (!audioHandleRef.current) return;
    if (audioPaused) {
      audioHandleRef.current.resume();
      setAudioPaused(false);
    } else {
      audioHandleRef.current.pause();
      setAudioPaused(true);
    }
  }, [audioPaused]);

  const handleCycleVoiceSpeed = useCallback(() => {
    const nextRate = SPEEDS[(SPEEDS.indexOf(audioRate) + 1) % SPEEDS.length];
    setAudioRate(nextRate);
    audioHandleRef.current?.setRate(nextRate);
  }, [audioRate]);

  const handleCopyMessage = useCallback(async (msg: FlowMessage) => {
    const ok = await copyTextToClipboard(msg.text);
    if (ok) {
      setCopiedMsgId(msg.id);
      window.setTimeout(() => {
        setCopiedMsgId((prev) => (prev === msg.id ? null : prev));
      }, 1800);
    }
    setMobileMenuMsgId(null);
  }, []);

  const handleStartEdit = useCallback(
    (msg: FlowMessage) => {
      if (connectionStatus === 'thinking') return;
      setEditingMessageId(msg.id);
      setInput(msg.text);
      setMobileMenuMsgId(null);
      window.requestAnimationFrame(() => {
        if (inputRef.current) {
          inputRef.current.focus();
          const len = msg.text.length;
          inputRef.current.setSelectionRange(len, len);
          resizeTextarea(inputRef.current);
        }
      });
    },
    [connectionStatus, resizeTextarea]
  );

  const handleCancelEdit = useCallback(() => {
    setEditingMessageId(null);
    setInput('');
    if (inputRef.current) {
      inputRef.current.style.height = 'auto';
    }
  }, []);

  const sendMessage = useCallback(
    async (rawText: string, options?: { editMessageId?: string | null }) => {
      const trimmed = rawText.trim();
      if (!trimmed || connectionStatus === 'thinking') return;

      const replyLang = detectMessageLanguage(trimmed, lang);
      const replyCopy = FLOW_COPY[replyLang] ?? FLOW_COPY.en;

      const seq = ++msgSeqRef.current;
      const userMsg: FlowMessage = {
        id: `u-${seq}`,
        role: 'user',
        text: trimmed,
        sentAt: Date.now(),
        lang: replyLang,
      };
      const assistantId = `a-${seq}`;

      // Determine conversation history branch when editing an existing user message
      let effectivePreviousInteractionId: string | null = interactionId;
      const editId = options?.editMessageId ?? null;
      if (editId) {
        const currentMsgs = messagesRef.current;
        const editIdx = currentMsgs.findIndex((m) => m.id === editId);
        if (editIdx >= 0) {
          stopVoicePlayback();
          const priorMessages = currentMsgs.slice(0, editIdx);
          const lastPriorWithId = [...priorMessages]
            .reverse()
            .find((m) => m.role === 'assistant' && m.interactionId);
          effectivePreviousInteractionId = lastPriorWithId?.interactionId ?? null;
          setInteractionId(effectivePreviousInteractionId);
          setMessages([...priorMessages, userMsg]);
        } else {
          setMessages((prev) => [...prev, userMsg]);
        }
        setEditingMessageId(null);
      } else {
        setMessages((prev) => [...prev, userMsg]);
      }

      setMobileMenuMsgId(null);
      setInput('');
      if (inputRef.current) {
        inputRef.current.style.height = 'auto';
      }

      // Direct Contact Card intent
      if (isContactTeamIntent(trimmed)) {
        const contactReply: FlowMessage = {
          id: assistantId,
          role: 'assistant',
          text: replyCopy.contactBotReply,
          sentAt: Date.now(),
          lang: replyLang,
          speechText: replyCopy.contactBotReply,
          speechLanguage: replyLang === 'si' ? 'si-LK' : replyLang === 'ta' ? 'ta-LK' : 'en-US',
          showContactCard: true,
          interactionId: effectivePreviousInteractionId,
        };
        setMessages((prev) => [...prev, contactReply]);
        return;
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setConnectionStatus('offline');
        setMessages((prev) => [
          ...prev,
          {
            id: assistantId,
            role: 'assistant',
            text: replyCopy.offlineNotice,
            sentAt: Date.now(),
            lang: replyLang,
            speechText: replyCopy.offlineNotice,
            speechLanguage: replyLang === 'si' ? 'si-LK' : replyLang === 'ta' ? 'ta-LK' : 'en-US',
            interactionId: effectivePreviousInteractionId,
          },
        ]);
        return;
      }

      setConnectionStatus('thinking');
      setStatusNote('');

      let streamedText = '';
      let usedFallback = false;
      let pendingNavigateHref: string | undefined;
      const receivedCards: FlowCardData[] = [];
      const abortCtrl = new AbortController();
      const timeoutId = window.setTimeout(() => abortCtrl.abort(), 35_000);

      try {
        const res = await fetch(apiEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: abortCtrl.signal,
          body: JSON.stringify({
            question: trimmed,
            riverKey: activeStation.riverKey || riverKey,
            riverName: activeStation.riverName || riverName,
            stationName: activeStation.name,
            sectionName,
            locale: lang,
            previousInteractionId: effectivePreviousInteractionId,
          }),
        });

        const contentType = res.headers.get('content-type') || '';

        if (res.ok && contentType.includes('text/event-stream') && res.body) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';

          setMessages((prev) => [
            ...prev,
            {
              id: assistantId,
              role: 'assistant',
              text: '',
              sentAt: Date.now(),
              lang: replyLang,
            },
          ]);

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const blocks = buffer.split('\n\n');
            buffer = blocks.pop() ?? '';

            for (const block of blocks) {
              const dataLine = block.split('\n').find((l) => l.startsWith('data: '));
              if (!dataLine) continue;
              try {
                const evt = JSON.parse(dataLine.slice(6)) as {
                  type: 'delta' | 'status' | 'done' | 'fallback' | 'card' | 'navigate' | 'meta';
                  text?: string;
                  interactionId?: string | null;
                  card?: FlowCardData;
                  href?: string;
                  detectedLanguage?: FlowLang;
                  replyStyle?: string;
                  speechText?: string;
                  speechLanguage?: 'en-US' | 'si-LK' | 'ta-LK';
                };

                if (evt.type === 'status' && evt.text) {
                  setStatusNote(evt.text);
                } else if (evt.type === 'card' && evt.card) {
                  if (!receivedCards.some((c) => c.kind === evt.card!.kind)) {
                    receivedCards.push(evt.card);
                    const nextCards = [...receivedCards];
                    setMessages((prev) =>
                      prev.map((m) => (m.id === assistantId ? { ...m, cards: nextCards } : m))
                    );
                  }
                } else if (evt.type === 'navigate' && evt.href) {
                  pendingNavigateHref = evt.href;
                } else if (evt.type === 'delta' && evt.text) {
                  setStatusNote('');
                  streamedText += evt.text;
                  const current = streamedText;
                  setMessages((prev) =>
                    prev.map((m) => (m.id === assistantId ? { ...m, text: current } : m))
                  );
                } else if (evt.type === 'meta') {
                  setMessages((prev) =>
                    prev.map((m) =>
                      m.id === assistantId
                        ? {
                            ...m,
                            lang: evt.detectedLanguage || m.lang,
                            replyStyle: evt.replyStyle,
                            speechText: evt.speechText || m.text,
                            speechLanguage: evt.speechLanguage || m.speechLanguage,
                          }
                        : m
                    )
                  );
                } else if (evt.type === 'done' && evt.interactionId) {
                  const doneId = evt.interactionId;
                  setInteractionId(doneId);
                  setMessages((prev) =>
                    prev.map((m) => (m.id === assistantId ? { ...m, interactionId: doneId } : m))
                  );
                } else if (evt.type === 'fallback') {
                  usedFallback = true;
                }
              } catch {
                /* ignore malformed SSE event */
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
        const fallbackSummary =
          replyLang === 'si'
            ? `${activeStation.name} (${activeStation.riverName}) දැනට ජල මට්ටම ${activeStation.waterLevelM.toFixed(2)} m (${replyCopy.statusLabels[activeStation.status]}). හදිසි උපකාර සඳහා 117 අමතන්න.`
            : replyLang === 'ta'
              ? `${activeStation.name} (${activeStation.riverName}) தற்போதைய நீர் மட்டம் ${activeStation.waterLevelM.toFixed(2)} m (${replyCopy.statusLabels[activeStation.status]}). அவசர உதவிக்கு 117 அழைக்கவும்.`
              : `${activeStation.name} (${activeStation.riverName}) is currently at ${activeStation.waterLevelM.toFixed(2)} m (${replyCopy.statusLabels[activeStation.status]}). For immediate emergency help, call 117.`;

        const fallbackSpeechLang: 'en-US' | 'si-LK' | 'ta-LK' =
          replyLang === 'si' ? 'si-LK' : replyLang === 'ta' ? 'ta-LK' : 'en-US';

        setMessages((prev) => {
          const exists = prev.some((m) => m.id === assistantId);
          if (exists) {
            return prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    text: fallbackSummary,
                    speechText: fallbackSummary,
                    speechLanguage: fallbackSpeechLang,
                    sentAt: Date.now(),
                    interactionId: effectivePreviousInteractionId,
                  }
                : m
            );
          }
          return [
            ...prev,
            {
              id: assistantId,
              role: 'assistant',
              text: fallbackSummary,
              speechText: fallbackSummary,
              speechLanguage: fallbackSpeechLang,
              sentAt: Date.now(),
              lang: replyLang,
              interactionId: effectivePreviousInteractionId,
            },
          ];
        });
      }

      setStatusNote('');
      setConnectionStatus(
        typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'ready'
      );

      if (pendingNavigateHref) {
        const href = pendingNavigateHref;
        window.setTimeout(() => router.push(href), 450);
      }
    },
    [
      activeStation,
      apiEndpoint,
      connectionStatus,
      interactionId,
      lang,
      riverKey,
      riverName,
      router,
      sectionName,
      stopVoicePlayback,
    ]
  );

  const handleResendMessage = useCallback(
    (msg: FlowMessage) => {
      if (connectionStatus === 'thinking') return;
      setMobileMenuMsgId(null);
      setEditingMessageId(null);
      void sendMessage(msg.text);
    },
    [connectionStatus, sendMessage]
  );

  if (!open) return null;

  const lastMessage = messages[messages.length - 1];
  const isStreamingReply =
    lastMessage?.role === 'assistant' &&
    (lastMessage.text.length > 0 || (lastMessage.cards?.length ?? 0) > 0);

  const canSend = input.trim().length > 0 && connectionStatus !== 'thinking';
  const uiLineHeight = getBubbleLineHeight(lang);

  // Mobile virtual-keyboard-safe sizing for bottom-right docked panel
  const mobileKeyboardStyle: React.CSSProperties | undefined = vvMetrics
    ? {
        bottom: `${vvMetrics.keyboardInset + 8}px`,
        maxHeight: `${Math.max(240, vvMetrics.height - 16)}px`,
      }
    : undefined;

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      lang={lang}
      style={{
        fontFamily: getFontFamilyForLang(lang),
        ...mobileKeyboardStyle,
      }}
      className="fixed z-[70] right-[calc(12px+env(safe-area-inset-right))] bottom-[calc(12px+env(safe-area-inset-bottom))] w-[min(350px,calc(100vw-24px))] h-[min(560px,76dvh)] max-sm:landscape:h-[min(520px,86dvh)] rounded-[22px] bg-[#F6F9FB] border border-[#DCE6EE] shadow-[0_20px_50px_-12px_rgba(11,35,64,0.24),0_4px_14px_rgba(11,35,64,0.07)] overflow-hidden flex flex-col sm:bottom-6 sm:right-6 sm:w-[420px] sm:h-[min(680px,calc(100dvh-5rem))]"
    >
      {/* 1. Compact Header (#0B2340 -> #103254) */}
      <header className="shrink-0 bg-gradient-to-r from-[#0B2340] to-[#103254] text-white">
        <div className="px-4 py-2.5 flex items-center justify-between gap-2 min-w-0">
          {/* Branding: Logo + Flow title + compact subtitle */}
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-8 h-8 rounded-xl bg-white/10 ring-1 ring-white/15 flex items-center justify-center shrink-0">
              <FloodMindMark size={19} variant="dark" />
            </div>
            <div className="min-w-0 flex-1">
              <h2
                id={titleId}
                className="text-[15px] font-bold leading-tight tracking-tight text-white truncate"
              >
                Flow
              </h2>
              <p className="text-[11px] text-[#B8D0E4] leading-snug truncate">
                {copy.subtitle}
              </p>
            </div>
          </div>

          {/* Right controls: Refresh Chat + Compact Language Menu + Close */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleResetChat}
              disabled={connectionStatus === 'thinking' || (messages.length === 0 && !input.trim())}
              aria-label={copy.refreshChatLabel}
              title={copy.refreshChatLabel}
              className="min-w-[38px] min-h-[38px] sm:min-w-[34px] sm:min-h-[34px] rounded-full text-white/85 hover:text-white hover:bg-white/15 disabled:opacity-35 disabled:hover:bg-transparent disabled:cursor-not-allowed flex items-center justify-center transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <i className="fas fa-rotate-right text-xs" aria-hidden="true" />
            </button>

            <div ref={langMenuRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setLangMenuOpen((v) => !v);
                  setStationPickerOpen(false);
                }}
                aria-label={copy.languageMenuLabel}
                aria-haspopup="menu"
                aria-expanded={langMenuOpen}
                title={copy.languageMenuLabel}
                className="min-w-[38px] min-h-[38px] sm:min-h-[34px] px-2.5 rounded-full bg-white/8 hover:bg-white/15 ring-1 ring-white/12 text-white/95 inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <i className="fas fa-globe text-xs shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline leading-none">{activeLangOption.shortLabel}</span>
                <i
                  className="hidden sm:inline fas fa-chevron-down text-[9px] opacity-75 shrink-0"
                  aria-hidden="true"
                />
              </button>

              {langMenuOpen && (
                <div
                  role="menu"
                  aria-label={copy.languageMenuLabel}
                  className="absolute right-0 top-full mt-1.5 z-40 min-w-[136px] rounded-xl bg-white border border-[#D5E2EA] shadow-lg py-1 text-[#0F2A4A]"
                >
                  {LANG_OPTIONS.map((opt) => {
                    const active = lang === opt.code;
                    return (
                      <button
                        key={opt.code}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        lang={opt.code}
                        onClick={() => handleSelectLang(opt.code)}
                        className={`w-full min-h-[38px] px-3 py-1.5 flex items-center justify-between gap-3 text-left text-xs transition cursor-pointer focus:outline-none focus-visible:bg-[#E6F4F7] ${
                          active
                            ? 'bg-[#E6F4F7] text-[#0F2A4A] font-semibold'
                            : 'text-[#0F2A4A] hover:bg-[#F4F8FA] font-medium'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {active && (
                          <i className="fas fa-check text-[10px] text-[#0B7A87] shrink-0" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleClose}
              aria-label={copy.closeLabel}
              title={copy.closeLabel}
              className="min-w-[38px] min-h-[38px] sm:min-w-[34px] sm:min-h-[34px] -mr-1 rounded-full text-white/85 hover:text-white hover:bg-white/15 flex items-center justify-center transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <i className="fas fa-xmark text-base" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* 2. Compact Secondary Location Row (#13365A) */}
        <div
          ref={stationPickerRef}
          className="relative bg-[#13365A]/90 border-t border-white/10 px-4 py-1.5 flex items-center justify-between gap-2 min-w-0"
        >
          <div className="flex items-center gap-1.5 min-w-0 flex-1 text-xs text-[#DCEBF7]">
            <i
              className="fas fa-location-dot text-[#5ED4E0] text-[11px] shrink-0"
              aria-hidden="true"
            />
            <span className="min-w-0 break-words leading-snug line-clamp-2 sm:truncate font-medium">
              {activeStation.name} · {activeStation.riverName}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              setStationPickerOpen((v) => !v);
              setLangMenuOpen(false);
            }}
            aria-expanded={stationPickerOpen}
            className="min-h-[30px] px-2.5 py-1 -mr-1 text-[11px] font-semibold text-[#8AE8F2] bg-white/8 hover:text-white hover:bg-white/16 transition cursor-pointer shrink-0 rounded-full whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            {copy.changeStation}
          </button>

          {/* Inline Station Picker Dropdown */}
          {stationPickerOpen && (
            <div
              role="listbox"
              aria-label={copy.selectStationTitle}
              className="absolute left-3 right-3 top-full mt-1.5 z-30 rounded-xl bg-white border border-[#D5E2EA] shadow-lg p-1.5 max-h-60 overflow-y-auto text-[#0F2A4A]"
            >
              <div className="px-2.5 py-1.5 text-[11px] font-semibold text-[#506070] leading-snug break-words">
                {copy.selectStationTitle}
              </div>
              <div className="space-y-0.5">
                {effectiveStations.map((st) => {
                  const selected = String(st.id) === String(activeStation.id);
                  return (
                    <button
                      key={String(st.id)}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        setSelectedStationId(st.id);
                        setStationPickerOpen(false);
                      }}
                      className={`w-full min-h-[40px] px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-left text-xs transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A87] ${
                        selected
                          ? 'bg-[#E6F4F7] text-[#0F2A4A] font-semibold'
                          : 'hover:bg-[#F4F8FA] text-[#0F2A4A] font-medium'
                      }`}
                    >
                      <span className="min-w-0 flex-1 break-words leading-snug">
                        {st.name}{' '}
                        <span className="text-[#506070] font-normal">· {st.riverName}</span>
                      </span>
                      <span className="tabular-nums font-semibold text-[#0B7A87] shrink-0 whitespace-nowrap">
                        {st.waterLevelM.toFixed(2)} m
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </header>

      {/* 3. Scrollable Conversation Area */}
      <div
        ref={listRef}
        aria-live="polite"
        aria-relevant="additions text"
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3.5 py-3.5 space-y-3 bg-[#F4F8FA]"
      >
        {messages.length === 0 ? (
          /* Welcome State */
          <div className="space-y-3 min-w-0">
            <div className="flex items-start gap-2 min-w-0">
              <div
                aria-hidden="true"
                className="w-7 h-7 rounded-full bg-[#0F2A4A] text-white flex items-center justify-center shrink-0 mt-0.5"
              >
                <FloodMindMark size={15} variant="dark" />
              </div>
              <div
                className={`min-w-0 flex-1 bg-white border border-[#D5E2EA] rounded-2xl rounded-tl-sm px-3 py-2.5 text-[13.5px] ${uiLineHeight} text-[#0F2A4A] break-words`}
              >
                {copy.welcomeGreeting}
              </div>
            </div>

            <FlowStatusCard
              station={activeStation}
              copy={copy}
              onViewMap={(st) => {
                if (onViewMap) {
                  onViewMap(st);
                } else {
                  handleClose();
                  router.push(`/water-monitor?river=${encodeURIComponent(st.riverKey)}`);
                }
              }}
              onNotifyMe={(st) => {
                if (onNotifyMe) {
                  onNotifyMe(st);
                } else {
                  void sendMessage(`Notify me about flood warnings for ${st.name}`);
                }
              }}
            />

            {/* Suggested starter prompts — content-driven wrapping, never overflows */}
            <div className="space-y-1.5 pt-0.5 min-w-0">
              <h3 className="text-[11px] font-semibold text-[#506070] px-0.5 leading-snug">
                {copy.tryAskingHeading}
              </h3>
              <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-1.5">
                {copy.starters.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => void sendMessage(s.query)}
                    className="min-w-0 min-h-[40px] px-3 py-2 rounded-xl bg-white hover:bg-[#EAF4F6] border border-[#D5E2EA] text-left text-xs font-medium text-[#0F2A4A] leading-snug break-words transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A87]"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          /* Conversation Messages */
          <div className="space-y-3.5 min-w-0">
            {messages
              .filter(
                (m) =>
                  m.role === 'user' ||
                  m.text.length > 0 ||
                  m.showContactCard ||
                  (m.cards?.length ?? 0) > 0
              )
              .map((m, idx) => {
                const timeText = formatTimeHHMM(new Date(m.sentAt), lang);
                const bubbleLineHeight = getBubbleLineHeight(m.lang);

                if (m.role === 'user') {
                  const isEditing = editingMessageId === m.id;
                  const isMobileMenuOpen = mobileMenuMsgId === m.id;
                  const isCopied = copiedMsgId === m.id;

                  return (
                    <div
                      key={m.id}
                      data-user-msg-actions
                      className="group flex flex-col items-end min-w-0"
                    >
                      <div className="relative flex items-end justify-end gap-1.5 max-w-[88%] min-w-0">
                        {/* Mobile compact three-dot trigger (shown when user taps message, or on keyboard focus) */}
                        <button
                          type="button"
                          onClick={() =>
                            setMobileMenuMsgId((prev) => (prev === m.id ? null : m.id))
                          }
                          aria-label={copy.messageActionsLabel}
                          aria-haspopup="menu"
                          aria-expanded={isMobileMenuOpen}
                          className={`sm:hidden w-7 h-7 rounded-full bg-white border border-[#D5E2EA] text-[#506070] flex items-center justify-center shrink-0 self-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A87] ${
                            isMobileMenuOpen ? '' : 'sr-only focus:not-sr-only'
                          }`}
                        >
                          <i className="fas fa-ellipsis-vertical text-xs" aria-hidden="true" />
                        </button>

                        <div
                          onClick={() => {
                            if (typeof window !== 'undefined' && window.innerWidth < 640) {
                              setMobileMenuMsgId((prev) => (prev === m.id ? null : m.id));
                            }
                          }}
                          lang={m.lang}
                          className={`min-w-0 rounded-2xl rounded-br-sm bg-[#0B7A87] text-white px-3 py-2 text-[13.5px] ${bubbleLineHeight} whitespace-pre-wrap break-words ${
                            isEditing ? 'ring-2 ring-[#0F2A4A] ring-offset-1' : ''
                          }`}
                        >
                          {m.text}
                        </div>

                        {/* Mobile Popover Menu (Copy, Edit, Resend) */}
                        {isMobileMenuOpen && (
                          <div
                            role="menu"
                            aria-label={copy.messageActionsLabel}
                            className={`sm:hidden absolute right-0 z-30 min-w-[144px] rounded-xl bg-white border border-[#D5E2EA] shadow-lg py-1 text-[#0F2A4A] ${
                              idx === 0 ? 'top-full mt-1.5' : 'bottom-full mb-1.5'
                            }`}
                          >
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => void handleCopyMessage(m)}
                              className="w-full min-h-[38px] px-3 py-1.5 flex items-center gap-2.5 text-left text-xs font-medium text-[#0F2A4A] hover:bg-[#F4F8FA] cursor-pointer focus:outline-none focus-visible:bg-[#E6F4F7]"
                            >
                              <i
                                className={`fas ${isCopied ? 'fa-check text-[#16653E]' : 'fa-copy text-[#506070]'} text-[11px] w-3.5 text-center shrink-0`}
                                aria-hidden="true"
                              />
                              <span>{isCopied ? copy.copiedLabel : copy.copyMessageLabel}</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              disabled={connectionStatus === 'thinking'}
                              onClick={() => handleStartEdit(m)}
                              className="w-full min-h-[38px] px-3 py-1.5 flex items-center gap-2.5 text-left text-xs font-medium text-[#0F2A4A] hover:bg-[#F4F8FA] disabled:opacity-50 cursor-pointer focus:outline-none focus-visible:bg-[#E6F4F7]"
                            >
                              <i
                                className="fas fa-pen text-[#506070] text-[11px] w-3.5 text-center shrink-0"
                                aria-hidden="true"
                              />
                              <span>{copy.editLabel}</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              disabled={connectionStatus === 'thinking'}
                              onClick={() => handleResendMessage(m)}
                              className="w-full min-h-[38px] px-3 py-1.5 flex items-center gap-2.5 text-left text-xs font-medium text-[#0F2A4A] hover:bg-[#F4F8FA] disabled:opacity-50 cursor-pointer focus:outline-none focus-visible:bg-[#E6F4F7]"
                            >
                              <i
                                className="fas fa-rotate-right text-[#506070] text-[11px] w-3.5 text-center shrink-0"
                                aria-hidden="true"
                              />
                              <span>{copy.resendLabel}</span>
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Subtle timestamp + Desktop hover/focus actions */}
                      <div className="mt-1 mr-0.5 flex items-center justify-end gap-1.5 min-h-[22px]">
                        {/* Desktop hover/focus actions (hidden on mobile) */}
                        <div className="hidden sm:inline-flex items-center gap-0.5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-within:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => void handleCopyMessage(m)}
                            aria-label={isCopied ? copy.copiedLabel : copy.copyMessageLabel}
                            title={isCopied ? copy.copiedLabel : copy.copyMessageLabel}
                            className="px-1.5 py-0.5 rounded-md text-[11px] text-[#5B7083] hover:text-[#0F2A4A] hover:bg-[#E8F1F5] inline-flex items-center gap-1 transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A87]"
                          >
                            <i
                              className={`fas ${isCopied ? 'fa-check text-[#16653E]' : 'fa-copy'} text-[10px]`}
                              aria-hidden="true"
                            />
                            <span className="sr-only">
                              {isCopied ? copy.copiedLabel : copy.copyMessageLabel}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={connectionStatus === 'thinking'}
                            onClick={() => handleStartEdit(m)}
                            aria-label={copy.editLabel}
                            title={copy.editLabel}
                            className="px-1.5 py-0.5 rounded-md text-[11px] text-[#5B7083] hover:text-[#0F2A4A] hover:bg-[#E8F1F5] disabled:opacity-40 inline-flex items-center gap-1 transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A87]"
                          >
                            <i className="fas fa-pen text-[10px]" aria-hidden="true" />
                            <span className="sr-only">{copy.editLabel}</span>
                          </button>

                          <button
                            type="button"
                            disabled={connectionStatus === 'thinking'}
                            onClick={() => handleResendMessage(m)}
                            aria-label={copy.resendLabel}
                            title={copy.resendLabel}
                            className="px-1.5 py-0.5 rounded-md text-[11px] text-[#5B7083] hover:text-[#0F2A4A] hover:bg-[#E8F1F5] disabled:opacity-40 inline-flex items-center gap-1 transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A87]"
                          >
                            <i className="fas fa-rotate-right text-[10px]" aria-hidden="true" />
                            <span className="sr-only">{copy.resendLabel}</span>
                          </button>
                        </div>

                        <time
                          dateTime={new Date(m.sentAt).toISOString()}
                          className="text-[11px] font-normal text-[#64748B] tabular-nums"
                        >
                          {timeText}
                        </time>
                      </div>
                    </div>
                  );
                }

                // Assistant message
                return (
                  <div key={m.id} className="flex items-start gap-2 min-w-0">
                    <div
                      aria-hidden="true"
                      className="w-7 h-7 rounded-full bg-[#0F2A4A] text-white flex items-center justify-center shrink-0 mt-0.5"
                    >
                      <FloodMindMark size={15} variant="dark" />
                    </div>

                    <div className="min-w-0 flex-1 max-w-[88%] space-y-1.5">
                      {m.text && (
                        <div
                          lang={m.lang}
                          className={`bg-white border border-[#D5E2EA] rounded-2xl rounded-tl-sm px-3 py-2 text-[13.5px] ${bubbleLineHeight} text-[#0F2A4A] whitespace-pre-wrap break-words`}
                        >
                          {m.text}
                        </div>
                      )}

                      {m.showContactCard && (
                        <FlowContactCard lang={m.lang} copy={copy} whatsappUrl={whatsappUrl} />
                      )}

                      {m.cards && m.cards.length > 0 && (
                        <div className="space-y-1.5 min-w-0">
                          {m.cards.map((card, idx) => (
                            <FlowStructuredCard
                              key={`${m.id}-card-${card.kind}-${idx}`}
                              card={card}
                              lang={m.lang}
                              onNavigate={handleClose}
                            />
                          ))}
                        </div>
                      )}

                      {/* Subtle assistant actions: Timestamp, Listen, Copy (no thumbs up/down) */}
                      <div className="flex flex-wrap items-center gap-1 pt-0.5 min-w-0">
                        <time
                          dateTime={new Date(m.sentAt).toISOString()}
                          className="text-[11px] font-normal text-[#64748B] tabular-nums mr-1"
                        >
                          {timeText}
                        </time>

                        {m.text && (
                          <FlowVoicePlayer
                            messageId={m.id}
                            isActive={activeAudioId === m.id}
                            isLoading={activeAudioId === m.id && audioLoading}
                            isPaused={audioPaused}
                            progress={audioProgress}
                            elapsedSec={audioElapsed}
                            durationSec={audioDuration}
                            rate={audioRate}
                            supported={ttsSupported}
                            copy={copy}
                            onStart={handleStartVoice}
                            onTogglePause={handleTogglePauseVoice}
                            onStop={stopVoicePlayback}
                            onCycleSpeed={handleCycleVoiceSpeed}
                          />
                        )}

                        {m.text && (
                          <button
                            type="button"
                            onClick={() => void handleCopyMessage(m)}
                            aria-label={copiedMsgId === m.id ? copy.copiedLabel : copy.copyLabel}
                            title={copiedMsgId === m.id ? copy.copiedLabel : copy.copyLabel}
                            className="min-h-[32px] px-2 py-1 rounded-md inline-flex items-center gap-1 text-[11px] font-medium text-[#5B7083] hover:text-[#0F2A4A] hover:bg-[#E8F1F5] transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A87]"
                          >
                            <i
                              className={`fas ${copiedMsgId === m.id ? 'fa-check text-[#16653E]' : 'fa-copy'} text-[11px]`}
                              aria-hidden="true"
                            />
                            <span>{copiedMsgId === m.id ? copy.copiedLabel : copy.copyLabel}</span>
                          </button>
                        )}
                      </div>

                      {audioError?.messageId === m.id && (
                        <p
                          role="status"
                          className="text-[11px] font-medium text-[#B42318] bg-[#FDECE5] border border-[#F5C2B4] rounded-lg px-2.5 py-1.5 break-words"
                        >
                          {audioError.text}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}

            {/* Subtle typing / loading indicator */}
            {connectionStatus === 'thinking' && (statusNote || !isStreamingReply) && (
              <div className="flex items-start gap-2 min-w-0">
                <div
                  aria-hidden="true"
                  className="w-7 h-7 rounded-full bg-[#0F2A4A] text-white flex items-center justify-center shrink-0"
                >
                  <FloodMindMark size={15} variant="dark" />
                </div>
                <div className="bg-white border border-[#D5E2EA] rounded-2xl rounded-tl-sm px-3 py-2 inline-flex items-center gap-2 text-xs text-[#506070] min-w-0">
                  <span className="inline-flex items-center gap-1 shrink-0" aria-hidden="true">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#0B7A87] fm-typing-dot" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#0B7A87] fm-typing-dot" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#0B7A87] fm-typing-dot" />
                  </span>
                  <span className="break-words">{statusNote || copy.statusThinking}</span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 4. Modern Floating-Pill Bottom Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage(input, { editMessageId: editingMessageId });
        }}
        className="shrink-0 bg-[#F6F9FB] px-3 pt-2 pb-3"
      >
        {editingMessageId && (
          <div className="mb-2 px-3 py-1.5 rounded-xl bg-[#EAF4F6] border border-[#CBE3EA] flex items-center justify-between gap-2 text-xs text-[#0F2A4A]">
            <span className="inline-flex items-center gap-1.5 font-medium min-w-0 truncate">
              <i className="fas fa-pen text-[10px] text-[#0B7A87] shrink-0" aria-hidden="true" />
              <span className="truncate">{copy.editingBanner}</span>
            </span>
            <button
              type="button"
              onClick={handleCancelEdit}
              className="text-xs font-semibold text-[#506070] hover:text-[#0F2A4A] px-2 py-0.5 rounded-full hover:bg-white/70 cursor-pointer shrink-0 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A87]"
            >
              {copy.cancelEditLabel}
            </button>
          </div>
        )}

        <label htmlFor={inputId} className="sr-only">
          {copy.inputPlaceholder}
        </label>
        <div className="min-h-[48px] rounded-[24px] bg-white border border-[#D4E2EA] shadow-[0_2px_10px_rgba(11,35,64,0.06)] focus-within:border-[#0B7A87] focus-within:shadow-[0_0_0_3px_rgba(11,122,135,0.12),0_4px_14px_rgba(11,35,64,0.08)] pl-4 pr-1.5 py-1.5 flex items-end gap-2 transition-all duration-150">
          <textarea
            ref={inputRef}
            id={inputId}
            rows={1}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              resizeTextarea(e.target);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                if (canSend) void sendMessage(input, { editMessageId: editingMessageId });
              }
            }}
            placeholder={copy.inputPlaceholder}
            disabled={connectionStatus === 'thinking'}
            className={`flex-1 min-w-0 max-h-28 resize-none bg-transparent py-1.5 text-[13.5px] ${uiLineHeight} text-[#0F2A4A] placeholder-[#7B8FA1] focus:outline-none disabled:opacity-60`}
          />
          <button
            type="submit"
            disabled={!canSend}
            aria-label={copy.sendLabel}
            title={copy.sendLabel}
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-all duration-150 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A87] focus-visible:ring-offset-1 ${
              canSend
                ? 'bg-[#0B7A87] hover:bg-[#096570] active:scale-95 text-white shadow-[0_4px_12px_rgba(11,122,135,0.28)] cursor-pointer'
                : 'bg-[#E8F0F5] text-[#8DA0B2] cursor-not-allowed'
            }`}
          >
            <i
              className={`fas ${
                connectionStatus === 'thinking'
                  ? 'fa-circle-notch fa-spin motion-reduce:animate-none'
                  : 'fa-arrow-up'
              } text-xs`}
              aria-hidden="true"
            />
          </button>
        </div>
      </form>
    </div>
  );
}
