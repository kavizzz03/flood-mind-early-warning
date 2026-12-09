import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';

export const dynamic = 'force-dynamic';

interface TtsRequestBody {
  text?: string;
  speechLanguage?: string;
  voice?: string;
}

const DIGIT_WORDS: Record<'en' | 'si' | 'ta', string[]> = {
  en: ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'],
  si: ['බින්දුව', 'එක', 'දෙක', 'තුන', 'හතර', 'පහ', 'හය', 'හත', 'අට', 'නවය'],
  ta: ['பூஜ்ஜியம்', 'ஒன்று', 'இரண்டு', 'மூன்று', 'நான்கு', 'ஐந்து', 'ஆறு', 'ஏழு', 'எட்டு', 'ஒன்பது'],
};

function normalizeSpeechLanguage(raw?: string): 'en-US' | 'si-LK' | 'ta-LK' {
  const low = (raw || '').trim().toLowerCase();
  if (low.startsWith('si')) return 'si-LK';
  if (low.startsWith('ta')) return 'ta-LK';
  return 'en-US';
}

function formatSpokenTranscript(rawText: string, lang: 'en-US' | 'si-LK' | 'ta-LK'): string {
  const key = lang === 'si-LK' ? 'si' : lang === 'ta-LK' ? 'ta' : 'en';
  const words = DIGIT_WORDS[key];
  const expandDigits = (numStr: string) =>
    numStr
      .replace(/\D/g, '')
      .split('')
      .map((d) => words[Number(d)] ?? d)
      .join(', ');

  return rawText
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_`#>~]/g, ' ')
    .replace(
      /(?:\+94[\s-]?\d[\d\s-]{7,10}|\b0\d{2}[\s-]?\d{7}\b|\b(?:117|119|110|1990)\b)/g,
      (match) => expandDigits(match)
    )
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 3000);
}

interface ExtractedAudio {
  base64: string;
  mimeType: string;
}

function extractAudioFromInteraction(interaction: unknown): ExtractedAudio | null {
  if (!interaction || typeof interaction !== 'object') return null;
  const obj = interaction as {
    output_audio?: { data?: string; mime_type?: string } | null;
    steps?: Array<{
      type?: string;
      content?: Array<{ type?: string; data?: string; mime_type?: string }>;
    }>;
  };

  if (obj.output_audio?.data) {
    return {
      base64: obj.output_audio.data,
      mimeType: obj.output_audio.mime_type || 'audio/mpeg',
    };
  }

  if (Array.isArray(obj.steps)) {
    for (let i = obj.steps.length - 1; i >= 0; i--) {
      const step = obj.steps[i];
      if (step?.type !== 'model_output' || !Array.isArray(step.content)) continue;
      for (let j = step.content.length - 1; j >= 0; j--) {
        const block = step.content[j];
        if (block?.type === 'audio' && block.data) {
          return {
            base64: block.data,
            mimeType: block.mime_type || 'audio/mpeg',
          };
        }
      }
    }
  }

  return null;
}

export async function POST(req: NextRequest) {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: 'Voice playback is not configured on the server.', code: 'missing_api_key' },
      { status: 503 }
    );
  }

  let body: TtsRequestBody;
  try {
    body = (await req.json()) as TtsRequestBody;
  } catch {
    return NextResponse.json({ error: 'Invalid request body', code: 'bad_request' }, { status: 400 });
  }

  const speechLanguage = normalizeSpeechLanguage(body.speechLanguage);
  const spokenText = formatSpokenTranscript(body.text || '', speechLanguage);
  if (!spokenText) {
    return NextResponse.json({ error: 'Text is required for speech synthesis', code: 'empty_text' }, { status: 400 });
  }

  const preferredModel = process.env.GEMINI_TTS_MODEL?.trim() || 'gemini-3.8-flash-lite-tts';
  const fallbackModel =
    preferredModel === 'gemini-3.8-flash-tts'
      ? 'gemini-3.8-flash-lite-tts'
      : 'gemini-3.8-flash-tts';
  const modelsToTry = [preferredModel, fallbackModel];
  // Always use a single constant female voice across all replies & languages
  const constantFemaleVoice = process.env.GEMINI_TTS_VOICE?.trim() || 'Kore';

  const client = new GoogleGenAI({
    apiKey,
    httpOptions: {
      apiVersion: 'v1beta',
      timeout: 25_000,
    },
  });

  let lastError = 'TTS synthesis failed';

  for (const ttsModel of modelsToTry) {
    try {
      const interaction = await client.interactions.create({
        model: ttsModel,
        input: [
          {
            type: 'user_input',
            content: [
              {
                type: 'text',
                text: spokenText,
                annotations: [
                  {
                    type: 'speech_metadata',
                    style: 'consistent, clear, warm female voice; read the exact text verbatim',
                  },
                ],
              },
            ],
          },
        ],
        response_format: {
          type: 'audio',
          mime_type: 'audio/mp3',
        },
        generation_config: {
          speech_config: [
            {
              voice: constantFemaleVoice,
              language: speechLanguage,
            },
          ],
        },
      });

      const extracted = extractAudioFromInteraction(interaction);
      if (extracted?.base64) {
        const audioBuffer = Buffer.from(extracted.base64, 'base64');
        const rawMime = extracted.mimeType.toLowerCase();
        const contentType = rawMime.startsWith('audio/mp3')
          ? 'audio/mpeg'
          : rawMime.split(';')[0].trim() || 'audio/mpeg';

        return new Response(audioBuffer, {
          status: 200,
          headers: {
            'Content-Type': contentType,
            'Content-Length': String(audioBuffer.byteLength),
            'Cache-Control': 'private, max-age=3600',
            'X-Flow-TTS-Model': ttsModel,
            'X-Flow-TTS-Lang': speechLanguage,
          },
        });
      }
      lastError = 'No audio returned by Gemini TTS';
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      console.error(`[ask-flow/tts] Model ${ttsModel} failed:`, lastError);
    }
  }

  return NextResponse.json(
    {
      error: 'Voice playback is temporarily unavailable for this language.',
      code: 'tts_unavailable',
      detail: lastError,
    },
    { status: 502 }
  );
}
