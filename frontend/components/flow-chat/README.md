# FloodMind `<FlowChat />` Widget

Reusable, WCAG AA accessible, trilingual (EN / සිංහල / தமிழ்) floating chat assistant for the FloodMind river monitoring & early-warning dashboard.

## Files

- `FlowChat.tsx` — Main reusable floating chat panel (`420px × 740px` desktop; docked-right `min(340px, 88vw) × min(640px, 80dvh)` on mobile `< 640px`, `90dvh` on landscape phones, with 20% non-dismissing dim overlay, `window.visualViewport` keyboard resizing, background scroll lock, and an optional Expand/Minimize full-screen toggle).
- `FlowStatusCard.tsx` — Live station card with status badge (`Normal #2E9E6B`, `Alert #E0A100`, `Minor flood #D9531E`, `Major #7A1410`), large water level readout, trend arrow, 4-segment threshold gauge, and **View on map** / **Notify me** actions.
- `FlowContactCard.tsx` — `"Reach a real person"` card with red `tel:117` hotline button, WhatsApp link, `mailto:` support link, and clipboard copy icon with `"Copied"` toast.
- `FlowVoicePlayer.tsx` — Opt-in `"Listen"` pill player with play/pause circle, progress waveform, timer (`0:02 / 0:05`), and `1× / 1.5× / 2×` speed toggle.
- `tts.ts` — Pluggable `TtsProvider` interface + default `BrowserSpeechTtsProvider` with digit-by-digit phone number speech formatting (`117` → `"one, one, seven"`).
- `language.ts` — Trilingual UI copy (`EN`, `සිංහල`, `தமிழ்`), auto-detection including romanized Singlish & Tanglish, and contact intent detection.
- `types.ts` — TypeScript interfaces and clearly marked `MOCK_STATIONS` placeholder fallback.

## 1. Connecting the Real River-Data API

Pass live stations mapped from `api.stations()` into the `stations` prop (already wired in `AskFlowLauncher.tsx`). If `stations` is omitted or empty, `<FlowChat />` falls back to `MOCK_STATIONS` and displays a `"Sample data"` badge on the status card.

```tsx
import FlowChat from '@/components/flow-chat/FlowChat';
import type { StationStatusData } from '@/components/flow-chat/types';

<FlowChat
  open={open}
  onClose={() => setOpen(false)}
  sectionName="Overview"
  riverKey="kelani"
  riverName="Kelani River"
  stations={liveStations} // StationStatusData[]
  initialStationName="Nagalagam Street"
/>
```

## 2. Connecting the Feedback Endpoint

By default, clicking thumbs up / thumbs down sends a `POST` request to `feedbackEndpoint` (default `/api/ask-flow/feedback`) with a `FlowFeedbackPayload` JSON body:

```json
{
  "messageId": "a-1",
  "rating": "up",
  "text": "...",
  "lang": "en",
  "riverKey": "kelani",
  "stationName": "Nagalagam Street",
  "timestamp": 1733735000000
}
```

Or handle feedback directly via the `onFeedback` prop:

```tsx
<FlowChat
  open={open}
  onClose={handleClose}
  onFeedback={async (payload) => {
    await fetch('/api/your-feedback-route', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  }}
/>
```

## 3. Swapping in a Cloud TTS Provider (Sinhala & Tamil Voices)

Implement `TtsProvider` from `./types.ts` and pass it via `ttsProvider`:

```ts
import type { TtsProvider, TtsSpeakOptions, TtsPlaybackHandle } from './types';
import { prepareTextForSpeech } from './tts';

export const cloudTtsProvider: TtsProvider = {
  id: 'google-cloud-tts',
  isSupported: () => typeof window !== 'undefined',
  stopAll: () => { /* stop active HTMLAudioElement */ },
  speak(options: TtsSpeakOptions): TtsPlaybackHandle {
    const spokenText = prepareTextForSpeech(options.text, options.lang);
    // POST { text: spokenText, lang: options.lang, rate: options.rate } to /api/tts
    // Play returned audio buffer via HTMLAudioElement and report progress via options.onProgress
    return { pause() {}, resume() {}, stop() {}, setRate() {} };
  },
};
```

## 4. Configuring Support Email & WhatsApp

- **Email:** Uses `OFFICIAL_CONTACT_EMAIL` from `frontend/lib/contact.ts` (`NEXT_PUBLIC_CONTACT_EMAIL`, defaulting to `hello.floodmindsrilanka@gmail.com`).
- **WhatsApp:** Set `NEXT_PUBLIC_WHATSAPP_URL` in `frontend/.env.local` or pass `whatsappUrl` directly to `<FlowChat />`.
