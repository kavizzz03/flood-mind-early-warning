import type { FlowLang, TtsPlaybackHandle, TtsProvider, TtsSpeakOptions } from './types';

const DIGIT_WORDS: Record<FlowLang, string[]> = {
  en: ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'],
  si: ['බින්දුව', 'එක', 'දෙක', 'තුන', 'හතර', 'පහ', 'හය', 'හත', 'අට', 'නවය'],
  ta: ['பூஜ்ஜியம்', 'ஒன்று', 'இரண்டு', 'மூன்று', 'நான்கு', 'ஐந்து', 'ஆறு', 'ஏழு', 'எட்டு', 'ஒன்பது'],
};

const BCP47_LOCALE: Record<FlowLang, 'en-US' | 'si-LK' | 'ta-LK'> = {
  en: 'en-US',
  si: 'si-LK',
  ta: 'ta-LK',
};

/**
 * Formats text cleanly for speech synthesis:
 * - Strips markdown syntax and raw URLs
 * - Expands emergency/phone numbers digit-by-digit ("117" -> "one, one, seven")
 */
export function prepareTextForSpeech(rawText: string, lang: FlowLang): string {
  const words = DIGIT_WORDS[lang] ?? DIGIT_WORDS.en;
  const expandDigits = (numStr: string) =>
    numStr
      .replace(/\D/g, '')
      .split('')
      .map((d) => words[Number(d)] ?? d)
      .join(', ');

  let cleaned = rawText
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_`#>~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  cleaned = cleaned.replace(
    /(?:\+94[\s-]?\d[\d\s-]{7,10}|\b0\d{2}[\s-]?\d{7}\b|\b(?:117|119|110|1990)\b)/g,
    (match) => expandDigits(match)
  );

  return cleaned;
}

/**
 * Server-side Gemini TTS provider (/api/ask-flow/tts) with in-memory Blob URL caching,
 * request abortion, real HTMLAudioElement progress/speed control, and NO silent
 * English fallback when Sinhala or Tamil synthesis fails.
 */
export class GeminiTtsProvider implements TtsProvider {
  readonly id = 'gemini-tts';
  private endpoint: string;
  private cache = new Map<string, string>();
  private activeStopper: (() => void) | null = null;

  constructor(endpoint = '/api/ask-flow/tts') {
    this.endpoint = endpoint;
  }

  isSupported(): boolean {
    return typeof window !== 'undefined' && typeof Audio !== 'undefined';
  }

  stopAll(): void {
    if (this.activeStopper) {
      const stop = this.activeStopper;
      this.activeStopper = null;
      stop();
    }
  }

  clearCache(): void {
    for (const url of this.cache.values()) {
      URL.revokeObjectURL(url);
    }
    this.cache.clear();
  }

  speak(options: TtsSpeakOptions): TtsPlaybackHandle {
    this.stopAll();

    const speechLanguage = options.speechLanguage || BCP47_LOCALE[options.lang] || 'en-US';
    const spokenText = prepareTextForSpeech(options.text, options.lang);
    const cacheKey = `${speechLanguage}::${spokenText}`;

    let currentRate: 1 | 1.5 | 2 = options.rate;
    let stopped = false;
    let audio: HTMLAudioElement | null = null;
    const abortCtrl = new AbortController();

    const cleanupAudio = () => {
      if (audio) {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
        audio = null;
      }
    };

    const stop = () => {
      if (stopped) return;
      stopped = true;
      abortCtrl.abort();
      cleanupAudio();
      options.onLoadingChange?.(false);
      if (this.activeStopper === stop) {
        this.activeStopper = null;
      }
    };

    this.activeStopper = stop;

    const playBlobUrl = (blobUrl: string) => {
      if (stopped) return;
      const el = new Audio(blobUrl);
      el.playbackRate = currentRate;
      audio = el;

      el.addEventListener('loadedmetadata', () => {
        if (stopped) return;
        const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 5;
        options.onProgress?.(0, 0, dur);
      });

      el.addEventListener('timeupdate', () => {
        if (stopped) return;
        const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 5;
        const pct = Math.min(1, el.currentTime / dur);
        options.onProgress?.(pct, el.currentTime, dur);
      });

      el.addEventListener('ended', () => {
        if (stopped) return;
        const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 5;
        options.onProgress?.(1, dur, dur);
        cleanupAudio();
        if (this.activeStopper === stop) this.activeStopper = null;
        options.onEnd?.();
      });

      el.addEventListener('error', () => {
        if (stopped) return;
        cleanupAudio();
        if (this.activeStopper === stop) this.activeStopper = null;
        options.onError?.('Could not play generated voice audio.');
      });

      void el.play().catch(() => {
        if (stopped) return;
        cleanupAudio();
        if (this.activeStopper === stop) this.activeStopper = null;
        options.onError?.('Browser blocked audio playback. Tap Listen again.');
      });
    };

    const cachedUrl = this.cache.get(cacheKey);
    if (cachedUrl) {
      options.onLoadingChange?.(false);
      playBlobUrl(cachedUrl);
    } else {
      options.onLoadingChange?.(true);
      void fetch(this.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: abortCtrl.signal,
        body: JSON.stringify({
          text: spokenText,
          speechLanguage,
        }),
      })
        .then(async (res) => {
          if (stopped) return;
          if (!res.ok) {
            let msg = 'Voice playback is currently unavailable.';
            try {
              const errJson = (await res.json()) as { error?: string };
              if (errJson.error) msg = errJson.error;
            } catch {
              /* ignore */
            }
            options.onLoadingChange?.(false);
            if (this.activeStopper === stop) this.activeStopper = null;
            options.onError?.(msg);
            return;
          }

          const blob = await res.blob();
          if (stopped) return;
          const objectUrl = URL.createObjectURL(blob);
          this.cache.set(cacheKey, objectUrl);
          options.onLoadingChange?.(false);
          playBlobUrl(objectUrl);
        })
        .catch(() => {
          if (stopped) return;
          options.onLoadingChange?.(false);
          if (this.activeStopper === stop) this.activeStopper = null;
          options.onError?.('Voice playback is temporarily unavailable.');
        });
    }

    return {
      pause: () => {
        if (audio && !audio.paused) {
          audio.pause();
        }
      },
      resume: () => {
        if (audio && audio.paused) {
          void audio.play().catch(() => {});
        }
      },
      stop,
      setRate: (nextRate: 1 | 1.5 | 2) => {
        currentRate = nextRate;
        if (audio) {
          audio.playbackRate = nextRate;
        }
      },
    };
  }
}

export const defaultGeminiTts = new GeminiTtsProvider();
