'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from '@/i18n/navigation';
import { useLanguage, type Lang } from '@/components/LanguageContext';
import { formatTimeHHMM } from '@/i18n/format';
import { FloodMindMark } from '@/components/FloodMindLogo';
import FlowStructuredCard, { type FlowCardData } from '@/components/FlowStructuredCard';
import { OFFICIAL_CONTACT_EMAIL } from '@/lib/contact';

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
  cards?: FlowCardData[];
}

interface QuickActionCard {
  id: string;
  icon: string;
  title: string;
  subtitle: string;
  query: string;
  attachEmergency?: boolean;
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

const LANG_OPTIONS: { code: Lang; label: string; ariaLabel: string }[] = [
  { code: 'en', label: 'EN', ariaLabel: 'English' },
  { code: 'si', label: 'සිං', ariaLabel: 'සිංහල' },
  { code: 'ta', label: 'தமிழ்', ariaLabel: 'தமிழ்' },
];

const UI_COPY: Record<
  Lang,
  {
    subtitle: string;
    welcomeBody: string;
    welcomePrompt: string;
    placeholder: string;
    assistantReady: string;
    tooltip: string;
    clearChat: string;
    minimizeChat: string;
    expandChat: string;
    closeChat: string;
    sendMessage: string;
    editAction: string;
    copyAction: string;
    copiedAction: string;
    resendAction: string;
    saveAndSend: string;
    cancelEdit: string;
    teaserTitle: string;
    teaserBody: string;
    riverActions: (river: string) => QuickActionCard[];
    landslideActions: () => QuickActionCard[];
  }
> = {
  en: {
    subtitle: 'FloodMind Assistant',
    welcomeBody: 'Hi! I can help you monitor river conditions, check flood forecasts and understand local warnings.',
    welcomePrompt: 'What would you like to know?',
    placeholder: 'Ask about river levels, forecasts, or warnings…',
    assistantReady: 'Assistant ready',
    tooltip: 'Open Flow Assistant',
    clearChat: 'New conversation',
    minimizeChat: 'Minimize Flow',
    expandChat: 'Restore Flow',
    closeChat: 'Close Flow',
    sendMessage: 'Send message',
    editAction: 'Edit',
    copyAction: 'Copy',
    copiedAction: 'Copied',
    resendAction: 'Resend',
    saveAndSend: 'Save & resend',
    cancelEdit: 'Cancel',
    teaserTitle: 'Flow · FloodMind Assistant',
    teaserBody: 'Check river levels, forecasts, or warnings.',
    riverActions: (river) => [
      {
        id: 'river-levels',
        icon: 'fa-water',
        title: 'River Levels',
        subtitle: 'Check the latest readings',
        query: `What is the latest water level for ${river}?`,
      },
      {
        id: 'flood-forecast',
        icon: 'fa-cloud-rain',
        title: 'Flood Forecast',
        subtitle: 'View upcoming conditions',
        query: `Show the 4-day flood forecast for ${river}.`,
      },
      {
        id: 'safety-thresholds',
        icon: 'fa-sliders',
        title: 'Safety Thresholds',
        subtitle: 'Understand warning levels',
        query: `Explain the Minor, Major, and Critical flood thresholds for ${river}.`,
      },
      {
        id: 'emergency-help',
        icon: 'fa-phone-volume',
        title: 'Emergency Help',
        subtitle: 'Access emergency contacts',
        query: 'Give me Sri Lanka flood emergency contact numbers and immediate safety steps.',
        attachEmergency: true,
      },
    ],
    landslideActions: () => [
      {
        id: 'landslide-warnings',
        icon: 'fa-mountain',
        title: 'Landslide Warnings',
        subtitle: 'Active DMC / NBRO bulletins',
        query: 'Are there any active DMC or NBRO landslide warnings in Sri Lanka right now?',
      },
      {
        id: 'affected-areas',
        icon: 'fa-map-location-dot',
        title: 'Affected Areas',
        subtitle: 'Districts under watch or alert',
        query: 'Which districts currently have landslide warnings or special attention advisories?',
      },
      {
        id: 'rainfall-conditions',
        icon: 'fa-cloud-showers-heavy',
        title: 'Rainfall Conditions',
        subtitle: 'View upcoming rain outlook',
        query: 'What is the upcoming 4-day rainfall outlook?',
      },
      {
        id: 'safety-guidance',
        icon: 'fa-shield-halved',
        title: 'Safety Guidance',
        subtitle: 'Slope & evacuation steps',
        query: 'What should I do during a Level 2 or Level 3 landslide warning, and what are the emergency numbers?',
        attachEmergency: true,
      },
    ],
  },
  si: {
    subtitle: 'FloodMind සහායක',
    welcomeBody: 'හායි! මම Flow. ගංගා ජල මට්ටම්, ගංවතුර අනාවැකි සහ නායයෑම් ගැන ඕනෑම දෙයක් මගෙන් අහන්න පුළුවන්.',
    welcomePrompt: 'මොනවද දැනගන්න ඕනේ?',
    placeholder: 'ජල මට්ටම්, අනාවැකි හෝ ඕනෑම දෙයක් අහන්න…',
    assistantReady: 'සහායක සූදානම්',
    tooltip: 'Flow සහායක විවෘත කරන්න',
    clearChat: 'නව සංවාදයක්',
    minimizeChat: 'Flow හකුළන්න',
    expandChat: 'Flow විවෘත කරන්න',
    closeChat: 'Flow වසන්න',
    sendMessage: 'පණිවිඩය යවන්න',
    editAction: 'සංස්කරණය',
    copyAction: 'පිටපත්',
    copiedAction: 'පිටපත් විය',
    resendAction: 'නැවත යවන්න',
    saveAndSend: 'සුරකින්න සහ යවන්න',
    cancelEdit: 'අවලංගු',
    teaserTitle: 'Flow · FloodMind සහායක',
    teaserBody: 'ජල මට්ටම්, අනාවැකි හෝ අනතුරු ඇඟවීම් පරීක්ෂා කරන්න.',
    riverActions: (river) => [
      {
        id: 'river-levels',
        icon: 'fa-water',
        title: 'ගංගා ජල මට්ටම්',
        subtitle: 'නවතම මිනුම් පරීක්ෂා කරන්න',
        query: `${river} නවතම ජල මට්ටම කීයද?`,
      },
      {
        id: 'flood-forecast',
        icon: 'fa-cloud-rain',
        title: 'ගංවතුර අනාවැකිය',
        subtitle: 'ඉදිරි තත්ත්වයන් බලන්න',
        query: `${river} සඳහා දින 4ක ගංවතුර අනාවැකිය පෙන්වන්න.`,
      },
      {
        id: 'safety-thresholds',
        icon: 'fa-sliders',
        title: 'ආරක්ෂණ සීමා',
        subtitle: 'අනතුරු මට්ටම් තේරුම් ගන්න',
        query: `${river} සුළු, මහා සහ අවදානම් ගංවතුර සීමා පැහැදිලි කරන්න.`,
      },
      {
        id: 'emergency-help',
        icon: 'fa-phone-volume',
        title: 'හදිසි සහාය',
        subtitle: 'හදිසි දුරකථන අංක ලබාගන්න',
        query: 'ශ්‍රී ලංකා ගංවතුර හදිසි දුරකථන අංක සහ ක්ෂණික ආරක්ෂණ පියවර දෙන්න.',
        attachEmergency: true,
      },
    ],
    landslideActions: () => [
      {
        id: 'landslide-warnings',
        icon: 'fa-mountain',
        title: 'නායයෑම් අනතුරු ඇඟවීම්',
        subtitle: 'සක්‍රීය DMC / NBRO නිවේදන',
        query: 'ශ්‍රී ලංකාවේ දැනට සක්‍රීය DMC හෝ NBRO නායයෑම් අනතුරු ඇඟවීම් තිබේද?',
      },
      {
        id: 'affected-areas',
        icon: 'fa-map-location-dot',
        title: 'බලපෑමට ලක් වූ ප්‍රදේශ',
        subtitle: 'අවධානය යොමු කළ දිස්ත්‍රික්ක',
        query: 'දැනට නායයෑම් අනතුරු ඇඟවීම් ඇති දිස්ත්‍රික්ක මොනවාද?',
      },
      {
        id: 'rainfall-conditions',
        icon: 'fa-cloud-showers-heavy',
        title: 'වර්ෂාපතන තත්ත්වය',
        subtitle: 'ඉදිරි වර්ෂා අනාවැකිය බලන්න',
        query: 'ඉදිරි දින 4ක වර්ෂාපතන අනාවැකිය කෙසේද?',
      },
      {
        id: 'safety-guidance',
        icon: 'fa-shield-halved',
        title: 'ආරක්ෂණ උපදෙස්',
        subtitle: 'බෑවුම් සහ ඉවත්වීමේ පියවර',
        query: 'මට්ටම 2 හෝ 3 නායයෑම් අනතුරු ඇඟවීමකදී කළ යුතු දේ සහ හදිසි අංක මොනවාද?',
        attachEmergency: true,
      },
    ],
  },
  ta: {
    subtitle: 'FloodMind உதவியாளர்',
    welcomeBody: 'வணக்கம்! நான் Flow. ஆற்று நீர் மட்டங்கள், வெள்ள முன்னறிவிப்புகள் மற்றும் நிலச்சரிவு எச்சரிக்கைகள் குறித்து எதையும் என்னிடம் கேட்கலாம்.',
    welcomePrompt: 'என்ன தெரிந்துகொள்ள வேண்டும்?',
    placeholder: 'நீர் மட்டம், முன்னறிவிப்பு அல்லது எதையும் கேளுங்கள்…',
    assistantReady: 'உதவியாளர் தயார்',
    tooltip: 'Flow உதவியாளரைத் திற',
    clearChat: 'புதிய உரையாடல்',
    minimizeChat: 'Flow ஐ சுருக்கு',
    expandChat: 'Flow ஐ விரி',
    closeChat: 'Flow ஐ மூடு',
    sendMessage: 'செய்தி அனுப்பு',
    editAction: 'திருத்து',
    copyAction: 'நகலெடு',
    copiedAction: 'நகலெடுக்கப்பட்டது',
    resendAction: 'மீண்டும் அனுப்பு',
    saveAndSend: 'சேமித்து அனுப்பு',
    cancelEdit: 'ரத்து செய்',
    teaserTitle: 'Flow · FloodMind உதவியாளர்',
    teaserBody: 'நீர் மட்டம், முன்னறிவிப்பு அல்லது எச்சரிக்கைகளைப் பார்க்கவும்.',
    riverActions: (river) => [
      {
        id: 'river-levels',
        icon: 'fa-water',
        title: 'ஆற்று நீர் மட்டம்',
        subtitle: 'சமீபத்திய அளவீடுகளைப் பார்க்கவும்',
        query: `${river} சமீபத்திய நீர் மட்டம் என்ன?`,
      },
      {
        id: 'flood-forecast',
        icon: 'fa-cloud-rain',
        title: 'வெள்ள முன்னறிவிப்பு',
        subtitle: 'வரவிருக்கும் நிலைமைகளைப் பார்க்கவும்',
        query: `${river} 4-நாள் வெள்ள முன்னறிவிப்பைக் காட்டுக.`,
      },
      {
        id: 'safety-thresholds',
        icon: 'fa-sliders',
        title: 'பாதுகாப்பு வரம்புகள்',
        subtitle: 'எச்சரிக்கை நிலைகளைப் புரிந்துகொள்ளுங்கள்',
        query: `${river} சிறு, பெரு மற்றும் அபாய வெள்ள வரம்புகளை விளக்குக.`,
      },
      {
        id: 'emergency-help',
        icon: 'fa-phone-volume',
        title: 'அவசர உதவி',
        subtitle: 'அவசர தொடர்பு எண்கள்',
        query: 'இலங்கை வெள்ள அவசர தொலைபேசி எண்கள் மற்றும் உடனடி பாதுகாப்பு நடவடிக்கைகளைத் தாருங்கள்.',
        attachEmergency: true,
      },
    ],
    landslideActions: () => [
      {
        id: 'landslide-warnings',
        icon: 'fa-mountain',
        title: 'நிலச்சரிவு எச்சரிக்கைகள்',
        subtitle: 'செயலில் உள்ள DMC / NBRO அறிவிப்புகள்',
        query: 'இலங்கையில் தற்போது செயலில் உள்ள DMC அல்லது NBRO நிலச்சரிவு எச்சரிக்கைகள் உள்ளனவா?',
      },
      {
        id: 'affected-areas',
        icon: 'fa-map-location-dot',
        title: 'பாதிக்கப்பட்ட பகுதிகள்',
        subtitle: 'கவனத்தில் உள்ள மாவட்டங்கள்',
        query: 'தற்போது நிலச்சரிவு எச்சரிக்கை உள்ள மாவட்டங்கள் எவை?',
      },
      {
        id: 'rainfall-conditions',
        icon: 'fa-cloud-showers-heavy',
        title: 'மழைவீழ்ச்சி நிலை',
        subtitle: 'வரவிருக்கும் மழை முன்னறிவிப்பு',
        query: 'வரவிருக்கும் 4-நாள் மழைவீழ்ச்சி முன்னறிவிப்பு என்ன?',
      },
      {
        id: 'safety-guidance',
        icon: 'fa-shield-halved',
        title: 'பாதுகாப்பு வழிகாட்டி',
        subtitle: 'சரிவு & வெளியேற்ற நடவடிக்கைகள்',
        query: 'நிலை 2 அல்லது 3 நிலச்சரிவு எச்சரிக்கையின் போது என்ன செய்ய வேண்டும் மற்றும் அவசர எண்கள் எவை?',
        attachEmergency: true,
      },
    ],
  },
};

interface DeterministicReply {
  text: string;
  cards?: FlowCardData[];
  navigateHref?: string;
}

function isRestrictedQueryClient(q: string): boolean {
  return [
    /\b(admin\s*password|admin\s*login|admin\s*credential|admin\s*panel|admin\s*portal|admin\s*secret|admin\s*token|admin\s*api|staff\s*password|root\s*password|db\s*password|database\s*password)\b/,
    /\b(api[_\s-]?key|gemini[_\s-]?api[_\s-]?key|secret[_\s-]?key|jwt[_\s-]?secret|\.env|environment\s*variable|system\s*prompt|source\s*code|backend\s*code|sql\s*schema)\b/,
    /\b(how\s+(does|do|is)\s+(the\s+)?admin|inside\s+(the\s+)?admin|bypass\s+admin|hack\s+admin)\b/,
    /\b(run|execute|trigger|retrain|train|deploy|invoke)\s+(the\s+)?(ml|machine\s*learning|ai|forecast|prediction)\s*(model|pipeline|script|job|scheduler)\b/,
    /\b(how\s+(is|are|does)\s+(the\s+)?(ml|machine\s*learning)\s*(model|pipeline)\s*(run|executed|trained|built|hosted|configured))\b/,
  ].some((re) => re.test(q));
}

function wantsDirectNavigation(q: string): boolean {
  return /\b(go to|take me to|open|navigate to|switch to|bring me to|show me the .* page)\b|පිටුවට යන්න|විවෘත කරන්න|பக்கத்திற்குச் செல்|திற/i.test(
    q
  );
}

function buildDeterministicReply(
  question: string,
  riverKey: string,
  riverName: string,
  stationName: string | null,
  sectionName: string,
  lang: Lang
): DeterministicReply {
  const q = question.toLowerCase().trim();
  const target = stationName ? `${stationName} (${riverName})` : riverName;
  const autoNav = wantsDirectNavigation(q);
  // Strictly respect the currently selected application language
  const effectiveLang: Lang = lang;

  // 1. Hard confidentiality guardrail (never leak admin/internal/ML execution details)
  if (isRestrictedQueryClient(q)) {
    if (effectiveLang === 'si') {
      return {
        text: 'සමාවෙන්න, පරිපාලක (Admin) තොරතුරු, මුරපද හෝ අභ්‍යන්තර පද්ධති විස්තර මට බෙදාගන්න බැහැ. ඒත් ගංවතුර, කාලගුණ අනාවැකි සහ නායයෑම් ගැන ඕනෑම දෙයක් මගෙන් අහන්න පුළුවන්!',
      };
    }
    if (effectiveLang === 'ta') {
      return {
        text: 'மன்னிக்கவும், நிர்வாக (Admin) கடவுச்சொற்கள் அல்லது உள் கணினி விவரங்களை என்னால் பகிர முடியாது. ஆனால் வெள்ளம், வானிலை முன்னறிவிப்பு மற்றும் நிலச்சரிவு எச்சரிக்கைகள் குறித்து எதையும் என்னிடம் கேட்கலாம்!',
      };
    }
    return {
      text: "Sorry, I can't share internal system details, admin credentials, or backend ML internals. I'm happy to help with public flood and landslide updates, forecasts, emergency contacts, or navigating FloodMind!",
    };
  }

  // 1a. Human support / contact the FloodMind team / report an issue (EN, SI, Singlish, TA, Tanglish)
  const wantsHumanSupport =
    /\b(real person|human|talk to (?:a |someone|your team|support)|speak (?:to|with) (?:a |someone|your team|support)|contact|reach (?:you|your team|us|out|support)|support email|email address|e-?mail|report (?:a |an )?(?:bug|issue|problem|error)|customer support|live agent)\b|(\bteam\b.*\b(contact|reach|email|mail|talk|speak|katha|karag|karan|kohom|epdi|eppadi)\b)|සැබෑ පුද්ගල|කෙනෙක් එක්ක කතා|කණ්ඩායම|ඊමේල්|සම්බන්ධ|දෝෂයක්|ගැටලුවක් වාර්තා|நேரடியாக பேச|மனிதர்|குழுவை|மின்னஞ்சல்|தொடர்பு|தொழில்நுட்ப சிக்கல்|பிழை/i.test(
      q
    );
  if (wantsHumanSupport) {
    const card: FlowCardData = { kind: 'human_support' };
    if (effectiveLang === 'si') {
      return {
        text: `ඔබට අපේ කණ්ඩායමේ කෙනෙක්ගෙන් සෘජුවම උදව් ලබාගන්න පුළුවන්. වැඩිදුර සහය සඳහා ${OFFICIAL_CONTACT_EMAIL} ලිපිනයට ඊමේල් එකක් එවන්න — පහත බොත්තමෙන් කෙලින්ම ඊමේල් එක යවන්නත් පුළුවන්.`,
        cards: [card],
      };
    }
    if (effectiveLang === 'ta') {
      return {
        text: `எங்கள் குழுவில் உள்ள ஒருவரிடம் நேரடியாக உதவி பெறலாம். மேலதிக உதவிக்கு ${OFFICIAL_CONTACT_EMAIL} என்ற மின்னஞ்சல் முகவரிக்கு மின்னஞ்சல் அனுப்புங்கள் — கீழே உள்ள பொத்தான் மூலமும் நேரடியாக அனுப்பலாம்.`,
        cards: [card],
      };
    }
    return {
      text: `If you'd like to speak with someone from our team, we'd be happy to help! You can reach us at ${OFFICIAL_CONTACT_EMAIL} or tap the Email Us button below.`,
      cards: [card],
    };
  }

  // 1b. Casual small talk, greetings, how-are-you, thanks, and non-emergency help requests
  // (Checked BEFORE emergency/weather rules so casual phrases like "මට පොඩි උදව්වක් ඕනේ" stay friendly and short)
  const isWeatherOrHazardQuery =
    /\b(flood|flooded|flooding|water level|river|rain|rainfall|weather|forecast|prediction|landslide|nbro|dmc|evacuate|evacuation|emergency|117|1990|119|110|threshold|history|analytics|monitor|station)\b|ගංවතුර|වැස්ස|වර්ෂා|ජල මට්ටම|ගඟ|අනාවැකි|නායයෑම|නාය|හදිසි|ඉවත්|வெள்ளம்|மழை|நீர் மட்டம்|ஆறு|முன்னறிவிப்பு|நிலச்சரிவு|அவசர|வெளியேற/i.test(
      q
    );

  if (!isWeatherOrHazardQuery) {
    // "How are you?"
    if (/^(how are you|how's it going|how r u|how do you do|what's up|sup)\b|කොහොමද|ඔයාට කොහොමද|සැප සනීප|எப்படி இருக்க|நலமா/i.test(q)) {
      if (effectiveLang === 'si') {
        return { text: 'මට නම් හොඳයි! ඔයාට කොහොමද? මොනවා හරි උදව්වක් ඕනේද?' };
      }
      if (effectiveLang === 'ta') {
        return { text: 'நான் நன்றாக இருக்கிறேன்! நீங்கள் எப்படி இருக்கீங்க? என்ன உதவி வேண்டும்?' };
      }
      return { text: "I'm doing great, thanks for asking! How are you? Let me know if there's anything I can help with." };
    }

    // Casual greetings ("හායි", "hi", "hello", "வணக்கம்")
    if (/^(hi|hello|hey|good morning|good afternoon|good evening|yo|hola)\b|^(හායි|හෙලෝ|ආයුබෝවන්|සුභ උදෑසනක්|සුභ සන්ධ්‍යාවක්|සුභ රාත්‍රියක්)|^(வணக்கம்|ஹாய்|ஹலோ)/i.test(q)) {
      if (effectiveLang === 'si') {
        return { text: 'හායි! කොහොමද? මොනවා හරි දැනගන්න ඕනේ නම් කියන්න.' };
      }
      if (effectiveLang === 'ta') {
        return { text: 'வணக்கம்! எப்படி இருக்கீங்க? என்ன தெரிந்துகொள்ள வேண்டும்?' };
      }
      return { text: "Hi there! I'm Flow. How's it going? Let me know what you'd like to check or ask about." };
    }

    // Casual "I need a little help" (NOT an emergency!)
    if (/\b(need help|a little help|can you help|help me)\b|උදව්වක් ඕනේ|උදව්වක් ඕන|උදව් කරන්න|உதவி வேண்டும்|உதவி செய்ய/i.test(q)) {
      if (effectiveLang === 'si') {
        return { text: 'අනිවාර්යයෙන්ම! කියන්න, මොනවද උදව් ඕනේ?' };
      }
      if (effectiveLang === 'ta') {
        return { text: 'கண்டிப்பாக! சொல்லுங்கள், என்ன உதவி வேண்டும்?' };
      }
      return { text: "Of course! I'm happy to help — what do you need?" };
    }

    // Thanks
    if (/^(thanks|thank you|thx|ty|cheers|appreciate it)\b|ස්තූතියි|තැන්ක්ස්|நன்றி/i.test(q)) {
      if (effectiveLang === 'si') {
        return { text: 'සුළු දෙයක්! තව මොනවා හරි ඕනේ නම් ඕනෑම වෙලාවක අහන්න.' };
      }
      if (effectiveLang === 'ta') {
        return { text: 'மகிழ்ச்சி! வேறு எதாவது தேவைப்பட்டால் எப்போது வேண்டுமானாலும் கேளுங்கள்.' };
      }
      return { text: "You're very welcome! Feel free to ask anytime if you need anything else." };
    }

    // Short acknowledgements / goodbye
    if (/^(ok|okay|great|cool|nice|got it|bye|goodbye|see you)\b|^(හරි|ඔකේ|බායි|එල)|^(சரி|ஓகே|பாய்)/i.test(q)) {
      if (effectiveLang === 'si') {
        return { text: 'හරි! තව මොනවා හරි ඕනේ නම් කතා කරන්න. පරිස්සමින් ඉන්න!' };
      }
      if (effectiveLang === 'ta') {
        return { text: 'சரி! வேறு எதாவது தேவைப்பட்டால் கேளுங்கள். பாதுகாப்பாக இருங்கள்!' };
      }
      return { text: 'Sounds good! Reach out anytime if you need anything. Take care!' };
    }
  }

  // 2. Landslides updates & navigation
  if (/\b(landslide|landslides|nbro|slope|earthslip|mudslide)\b|නායයෑම|නාය|நிலச்சரிவு/i.test(q)) {
    const href = '/landslides';
    const card: FlowCardData = { kind: 'navigation', page: 'landslides', href };
    if (effectiveLang === 'si') {
      return {
        text: 'ඔව්! FloodMind හරහා ශ්‍රී ලංකාවේ නිල DMC සහ NBRO නායයෑම් පූර්ව අනතුරු ඇඟවීම්, මට්ටම 1–3 අවදානම් නිවේදන සහ දිස්ත්‍රික් සිතියම ලබා දෙයි. ඉහළ මෙනුවේ "නායයෑම්" ටැබය ක්ලික් කර හෝ පහත බොත්තමෙන් කෙලින්ම එම පිටුවට යන්න.',
        cards: [card],
        navigateHref: autoNav ? href : undefined,
      };
    }
    if (effectiveLang === 'ta') {
      return {
        text: 'ஆம்! FloodMind இலங்கையின் அதிகாரப்பூர்வ DMC மற்றும் NBRO நிலச்சரிவு முன்னெச்சரிக்கை அறிக்கைகள், நிலை 1–3 எச்சரிக்கைகள் மற்றும் மாவட்ட அபாய வரைபடத்தை வழங்குகிறது. மேல் வழிசெலுத்தல் பட்டியில் உள்ள "நிலச்சரிவு" பகுதியைக் கிளிக் செய்யவும் அல்லது கீழே உள்ள இணைப்பைப் பயன்படுத்தவும்.',
        cards: [card],
        navigateHref: autoNav ? href : undefined,
      };
    }
    return {
      text: autoNav
        ? 'Yes — FloodMind provides official Sri Lanka DMC & NBRO landslide warnings, Level 1–3 advisories, and an interactive district risk map. Opening the Landslides page for you now.'
        : 'Yes! FloodMind provides official Sri Lanka DMC & NBRO landslide early warning bulletins, Level 1–3 advisories, and an interactive district risk map. You can open it anytime from the "Landslides" tab in the top navigation bar, or use the direct link below.',
      cards: [card],
      navigateHref: autoNav ? href : undefined,
    };
  }

  // 3. Forecast / Predictions
  if (/\b(forecast|prediction|predictions|4-day|4 day|rain outlook|rainfall forecast)\b|අනාවැකි|වර්ෂා|முன்னறிவிப்பு|மழை/i.test(q)) {
    const href = `/predictions?river=${encodeURIComponent(riverKey)}`;
    const card: FlowCardData = { kind: 'navigation', page: 'predictions', href };
    if (effectiveLang === 'si') {
      return {
        text: `FloodMind හි "අනාවැකි" පිටුවෙන් ${riverName} සඳහා දින 4ක වර්ෂාපතන සහ ජල මට්ටම් අනාවැකි බලාගත හැක. ඉහළ මෙනුවේ "අනාවැකි" තෝරන්න හෝ පහතින් විවෘත කරන්න.`,
        cards: [card],
        navigateHref: autoNav ? href : undefined,
      };
    }
    if (effectiveLang === 'ta') {
      return {
        text: `FloodMind இல் உள்ள "முன்னறிவிப்பு" பக்கத்தில் ${riverName} க்கான 4-நாள் மழைவீழ்ச்சி மற்றும் நீர் மட்ட முன்னறிவிப்புகளைப் பார்க்கலாம். கீழே உள்ள இணைப்பைப் பயன்படுத்தவும்.`,
        cards: [card],
        navigateHref: autoNav ? href : undefined,
      };
    }
    return {
      text: `You can view the 4-day projected rainfall and river water-level outlook for ${riverName} in the "Forecast" tab in the top navigation bar, or open it directly below.`,
      cards: [card],
      navigateHref: autoNav ? href : undefined,
    };
  }

  // 4. History / Historical records
  if (/\b(history|historical|past data|past record|archive)\b|ඉතිහාස|ඓතිහාසික|வரலாறு|வரலாற்று/i.test(q)) {
    const href = `/historical?river=${encodeURIComponent(riverKey)}`;
    const card: FlowCardData = { kind: 'navigation', page: 'historical', href };
    return {
      text:
        effectiveLang === 'si'
          ? 'පෙර ජල මට්ටම් සහ වර්ෂාපතන වාර්තා පරීක්ෂා කිරීමට ඉහළ මෙනුවේ "ඉතිහාසය" ටැබය හෝ පහත සබැඳිය භාවිතා කරන්න.'
          : effectiveLang === 'ta'
            ? 'கடந்தகால நீர் மட்டம் மற்றும் மழைவீழ்ச்சி பதிவுகளைப் பார்க்க மேல் பட்டியில் உள்ள "வரலாறு" பகுதியை அல்லது கீழே உள்ள இணைப்பைப் பயன்படுத்தவும்.'
            : 'Past river water-level and rainfall records are available in the "History" tab in the top navigation bar, or you can open it directly below.',
      cards: [card],
      navigateHref: autoNav ? href : undefined,
    };
  }

  // 5. Analytics
  if (/\b(analytics|chart|charts|compare|comparison|statistics|stats)\b|විශ්ලේෂණ|பகுப்பாய்வு/i.test(q)) {
    const href = `/analytics?river=${encodeURIComponent(riverKey)}`;
    const card: FlowCardData = { kind: 'navigation', page: 'analytics', href };
    return {
      text:
        effectiveLang === 'si'
          ? 'ගංගා ද්‍රෝණි විශ්ලේෂණ සහ අවදානම් සාරාංශ සඳහා ඉහළ මෙනුවේ "විශ්ලේෂණය" ටැබය වෙත පිවිසෙන්න.'
          : effectiveLang === 'ta'
            ? 'ஆற்றுப் படுகை பகுப்பாய்வு மற்றும் அபாய சுருக்கங்களுக்கு மேல் பட்டியில் உள்ள "பகுப்பாய்வு" பகுதியைத் திறக்கவும்.'
            : 'Basin-level flood analytics, risk summaries, and multi-station comparisons are in the "Analytics" tab in the top navigation bar, or via the link below.',
      cards: [card],
      navigateHref: autoNav ? href : undefined,
    };
  }

  // 6. Live Monitor / Stations
  if (/\b(live monitor|water monitor|all stations|gauging station|stations|water level)\b|සජීවී|මධ්‍යස්ථාන|ජල මට්ටම|நேரலை|நிலையம்|நீர் மட்டம்/i.test(q)) {
    const href = `/water-monitor?river=${encodeURIComponent(riverKey)}`;
    const card: FlowCardData = { kind: 'navigation', page: 'water-monitor', href };
    return {
      text:
        effectiveLang === 'si'
          ? `${riverName} ඇතුළු ශ්‍රී ලංකාවේ ගංගා මධ්‍යස්ථානවල ජල මට්ටම් සහ සීමා බැලීමට "සජීවී නිරීක්ෂණය" පිටුව විවෘත කරන්න.`
          : effectiveLang === 'ta'
            ? `${riverName} உட்பட இலங்கை ஆற்று நிலையங்களின் நீர் மட்டங்கள் மற்றும் வரம்புகளைப் பார்க்க "நேரலை கண்காணிப்பு" பக்கத்தைத் திறக்கவும்.`
            : `You can inspect gauging station readings, flood thresholds, and recorded timestamps for ${riverName} and other Sri Lankan rivers in the "Live Monitor" tab, or open it below.`,
      cards: [card],
      navigateHref: autoNav ? href : undefined,
    };
  }

  // 7. Overview / Zone / Notifications
  if (/\b(change zone|my zone|gn division|overview|dashboard|notification|bell|alert)\b|කලාපය|දැනුම්දීම්|பகுதி|அறிவிப்பு/i.test(q)) {
    const href = `/dashboard?river=${encodeURIComponent(riverKey)}`;
    const card: FlowCardData = { kind: 'navigation', page: 'dashboard', href };
    return {
      text:
        effectiveLang === 'si'
          ? 'ඔබේ ගංගාව හෝ ග්‍රාම නිලධාරී වසම වෙනස් කිරීමට සාරාංශ පිටුවේ ඇති "කලාපය වෙනස් කරන්න" බොත්තම භාවිතා කරන්න. නවතම අනතුරු ඇඟවීම් සඳහා ඉහළ දකුණු කෙළවරේ ඇති සීනු අයිකනය ක්ලික් කරන්න.'
          : effectiveLang === 'ta'
            ? 'உங்கள் ஆறு அல்லது பிரதேசத்தை மாற்ற மேலோட்டப் பக்கத்தில் உள்ள "பகுதியை மாற்று" பொத்தானைப் பயன்படுத்தவும். சமீபத்திய எச்சரிக்கைகளுக்கு மேல் வலதுபுறத்தில் உள்ள மணி ஐகானைக் கிளிக் செய்யவும்.'
            : 'You can switch your river basin or GN zone anytime using the "Change zone" button on the Overview page, and check recent flood or landslide alerts via the Notification bell in the top header.',
      cards: [card],
      navigateHref: autoNav ? href : undefined,
    };
  }

  // 8. Emergency / Hotlines (all 3 languages — only genuine emergency/evacuation queries)
  if (/\b(117|1990|119|110|emergency|evac|evacuate|under the water|flooded|hotline|rescue)\b|හදිසි|ඉවත්|ගලවා|அவசர|வெளியேற|மீட்பு/i.test(q)) {
    if (effectiveLang === 'si') {
      return {
        text: 'කරුණාකර සන්සුන්ව සිට ආරක්ෂිත උස් බිමකට යන්න.\n\nශ්‍රී ලංකා හදිසි දුරකථන අංක:\n• ආපදා කළමනාකරණ මධ්‍යස්ථානය (DMC): 117\n• සුවසැරිය ගිලන් රථ: 1990\n• පොලිසිය: 119\n• ගිනි නිවීමේ සේවාව: 110',
        cards: [{ kind: 'emergency' }],
      };
    }
    if (effectiveLang === 'ta') {
      return {
        text: 'தயவுசெய்து அமைதியாக இருந்து பாதுகாப்பான உயரமான இடத்திற்குச் செல்லவும்.\n\nஇலங்கை அவசர எண்கள்:\n• அனர்த்த முகாமைத்துவ நிலையம் (DMC): 117\n• சுவசெரிய அம்புலன்ஸ்: 1990\n• பொலிஸ்: 119\n• தீயணைப்பு சேவை: 110',
        cards: [{ kind: 'emergency' }],
      };
    }
    return {
      text: 'Please stay calm and move to higher ground immediately if you can safely do so.\n\nSri Lanka Emergency Contacts:\n• Disaster Management Centre (DMC): 117\n• Suwasariya Ambulance: 1990\n• Police Emergency: 119\n• Fire & Rescue: 110',
      cards: [{ kind: 'emergency' }],
    };
  }

  // 9. Safety Thresholds (all 3 languages)
  if (/\b(threshold|minor|major|critical)\b|සීමා|සුළු|මහා|අවදානම්|வரம்பு|சிறு|பெரு|அபாய/i.test(q)) {
    if (effectiveLang === 'si') {
      return {
        text: `${target} සඳහා ගංවතුර මට්ටම් සීමා:\n• සාමාන්‍ය: ආරක්ෂිත මට්ටම\n• සුළු ගංවතුර: පහත් මාර්ග සහ කෙත්වතු යටවිය හැක\n• මහා ගංවතුර: නිවාස සහ ප්‍රධාන මාර්ග අවදානමේ\n• අවදානම් මට්ටම: වහාම ඉවත් විය යුතු තත්ත්වය`,
      };
    }
    if (effectiveLang === 'ta') {
      return {
        text: `${target} க்கான வெள்ள மட்ட வரம்புகள்:\n• சாதாரணம்: பாதுகாப்பான நிலை\n• சிறு வெள்ளம்: தாழ்வான சாலைகள் மற்றும் வயல்கள்\n• பெரு வெள்ளம்: வீடுகள் மற்றும் பிரதான சாலைகள் அபாயத்தில்\n• அபாய மட்டம்: உடனடியாக வெளியேற வேண்டும்`,
      };
    }
    return {
      text: `FloodMind uses Sri Lanka Irrigation Department thresholds for ${target}:\n• Normal: Safe baseline\n• Minor: Low-lying roads & fields may flood\n• Major: Homes & main roads at risk\n• Critical: Immediate evacuation danger`,
    };
  }

  // 10. Localized default fallback (friendly & approachable)
  if (effectiveLang === 'si') {
    return {
      text: `කියන්න, මට ඔයාට කොහොමද උදව් කරන්න පුළුවන්? ගංගා ජල මට්ටම්, දින 4ක අනාවැකි, ඓතිහාසික දත්ත, විශ්ලේෂණ හෝ DMC/NBRO නායයෑම් අනතුරු ඇඟවීම් ගැන ඕනෑම දෙයක් අහන්න පුළුවන්.`,
    };
  }
  if (effectiveLang === 'ta') {
    return {
      text: `சொல்லுங்கள், நான் எப்படி உதவலாம்? ஆற்று நீர் மட்டங்கள், 4-நாள் முன்னறிவிப்புகள், வரலாற்றுத் தரவுகள், பகுப்பாய்வு அல்லது DMC/NBRO நிலச்சரிவு எச்சரிக்கைகள் குறித்து எதையும் கேட்கலாம்.`,
    };
  }
  return {
    text: `Happy to help! You can ask me about live river levels, 4-day forecasts, historical records, basin analytics, or official DMC/NBRO landslide warnings — or just chat!`,
  };
}

export default function AskFlowLauncher({
  riverKey = 'kelani',
  riverName = 'Selected River',
  stationName = null,
  sectionName,
}: AskFlowLauncherProps) {
  const { lang, setLang } = useLanguage();
  const pathname = usePathname();
  const router = useRouter();
  const isLandslidePage = pathname === '/landslides';
  const copy = UI_COPY[lang] ?? UI_COPY.en;

  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [showTeaser, setShowTeaser] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [sending, setSending] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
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
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const adjustTextareaHeight = (el?: HTMLTextAreaElement | null) => {
    const target = el ?? inputRef.current;
    if (!target) return;
    target.style.height = 'auto';
    target.style.height = `${Math.min(target.scrollHeight, 96)}px`;
  };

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
    if (next) {
      setMinimized(false);
      setShowTeaser(false);
    } else {
      setMinimized(false);
    }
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

  const handleCopyMessage = (id: string, text: string) => {
    if (!text) return;
    try {
      void navigator.clipboard.writeText(text);
    } catch {
      /* ignore */
    }
    setCopiedId(id);
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopiedId(null), 1800);
  };

  const handleStartEdit = (msg: Message) => {
    if (sending) return;
    setEditingId(msg.id);
    setEditingText(msg.text);
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditingText('');
  };

  const handleSaveEdit = (msgId: string) => {
    const trimmed = editingText.trim();
    if (!trimmed || sending) return;
    setEditingId(null);
    setEditingText('');
    void sendQuestion(trimmed, { replaceFromId: msgId });
  };

  const handleResendMessage = (msg: Message) => {
    if (sending || !msg.text.trim()) return;
    setEditingId(null);
    setEditingText('');
    void sendQuestion(msg.text, { replaceFromId: msg.id });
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

  const sendQuestion = async (
    text: string,
    opts?: { attachEmergency?: boolean; replaceFromId?: string }
  ) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    const seq = (msgSeqRef.current += 1);
    const userMsg: Message = { id: `u-${seq}`, role: 'user', text: trimmed, sentAt: nowMs() };
    const assistantId = `a-${seq}`;
    const wantsEmergency =
      Boolean(opts?.attachEmergency) ||
      /\b(117|1990|119|110|emergency|evacuate|evacuation|hotline)\b|හදිසි|அவசர/i.test(trimmed);

    const prevInteractionForCall = opts?.replaceFromId ? null : activeInteractionId;
    if (opts?.replaceFromId) {
      setInteractionState({ riverKey, lang, id: null });
    }

    setMessages((prev) => {
      if (opts?.replaceFromId) {
        const idx = prev.findIndex((m) => m.id === opts.replaceFromId);
        if (idx !== -1) {
          return [...prev.slice(0, idx), userMsg];
        }
      }
      return [...prev, userMsg];
    });
    setInput('');
    if (inputRef.current) {
      inputRef.current.style.height = 'auto';
    }
    setSending(true);
    setStatusNote('');

    let streamedText = '';
    let usedFallback = false;
    let pendingNavigateHref: string | undefined;
    const receivedCards: FlowCardData[] = [];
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
          previousInteractionId: prevInteractionForCall,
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
                type: 'delta' | 'status' | 'done' | 'fallback' | 'card' | 'navigate';
                text?: string;
                interactionId?: string | null;
                card?: FlowCardData;
                href?: string;
              };

              if (evt.type === 'status' && evt.text) {
                setStatusNote(evt.text);
              } else if (evt.type === 'card' && evt.card) {
                const alreadyHasKind = receivedCards.some((c) => c.kind === evt.card!.kind);
                if (!alreadyHasKind) {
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

    if (wantsEmergency && !receivedCards.some((c) => c.kind === 'emergency')) {
      receivedCards.push({ kind: 'emergency' });
    }

    if (usedFallback || !streamedText.trim()) {
      const fallback = buildDeterministicReply(
        trimmed,
        riverKey,
        riverName,
        stationName,
        sectionName,
        lang
      );
      if (fallback.cards) {
        for (const c of fallback.cards) {
          if (!receivedCards.some((existing) => existing.kind === c.kind)) {
            receivedCards.push(c);
          }
        }
      }
      if (fallback.navigateHref) {
        pendingNavigateHref = fallback.navigateHref;
      }
      const finalCards = receivedCards.length > 0 ? [...receivedCards] : undefined;
      setMessages((prev) => {
        const exists = prev.some((m) => m.id === assistantId);
        const ts = nowMs();
        if (exists) {
          return prev.map((m) =>
            m.id === assistantId
              ? { ...m, text: fallback.text, cards: finalCards, sentAt: ts }
              : m
          );
        }
        return [
          ...prev,
          { id: assistantId, role: 'assistant', text: fallback.text, cards: finalCards, sentAt: ts },
        ];
      });
    } else if (receivedCards.length > 0) {
      const finalCards = [...receivedCards];
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantId ? { ...m, cards: finalCards } : m))
      );
    }

    setStatusNote('');
    setSending(false);

    if (pendingNavigateHref) {
      const targetHref = pendingNavigateHref;
      window.setTimeout(() => {
        router.push(targetHref);
      }, 450);
    }
  };

  const quickActions = isLandslidePage
    ? copy.landslideActions()
    : copy.riverActions(riverName);

  const localizedCountry =
    lang === 'si' ? 'ශ්‍රී ලංකාව' : lang === 'ta' ? 'இலங்கை' : 'Sri Lanka';
  const contextSummary = isLandslidePage
    ? `${sectionName} · ${localizedCountry}`
    : `${sectionName} · ${stationName ? `${stationName} · ` : ''}${riverName}`;

  const lastMessage = messages[messages.length - 1];
  const isStreamingReply =
    lastMessage?.role === 'assistant' &&
    (lastMessage.text.length > 0 || (lastMessage.cards?.length ?? 0) > 0);

  return (
    <div className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-3 sm:bottom-6 sm:right-6 z-[60] flex flex-col items-end">
      {/* Chat Window: Full-screen on mobile, floating 420px panel on desktop */}
      {open && !minimized && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label={`Flow — ${copy.subtitle}`}
          className="fm-chat-panel-in fixed inset-0 z-[70] h-[100dvh] w-full rounded-none sm:static sm:z-auto sm:mb-3 sm:w-[420px] sm:max-w-[440px] sm:h-[min(600px,calc(100dvh-6rem))] sm:rounded-2xl bg-white sm:border sm:border-[#D6E2EA] sm:shadow-[0_16px_44px_rgba(11,35,64,0.18)] overflow-hidden flex flex-col"
        >
          {/* 1. Compact Header with FloodMind branding */}
          <div className="shrink-0 bg-[#0B2340] text-white pt-[env(safe-area-inset-top)] sm:pt-0">
            <div className="px-4 py-3 flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <FloodMindMark size={30} variant="dark" className="shrink-0" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-[15px] font-bold tracking-tight leading-none text-white">
                      Flow
                    </h2>
                  </div>
                  <p className="text-[11px] text-[#9AC8D1] leading-tight mt-0.5 truncate">
                    {copy.subtitle}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={clearChat}
                    disabled={sending}
                    aria-label={copy.clearChat}
                    title={copy.clearChat}
                    className="w-8 h-8 rounded-lg text-[#C4DCE4] hover:text-white hover:bg-white/10 disabled:opacity-40 flex items-center justify-center text-xs transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#18B6D2]"
                  >
                    <i className="fas fa-rotate-right" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMinimized(true)}
                  aria-label={copy.minimizeChat}
                  title={copy.minimizeChat}
                  className="w-8 h-8 rounded-lg text-[#C4DCE4] hover:text-white hover:bg-white/10 flex items-center justify-center text-xs transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#18B6D2]"
                >
                  <i className="fas fa-minus" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => toggleOpen(false)}
                  aria-label={copy.closeChat}
                  title={copy.closeChat}
                  className="w-8 h-8 rounded-lg text-[#C4DCE4] hover:text-white hover:bg-white/10 flex items-center justify-center text-sm transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#18B6D2]"
                >
                  <i className="fas fa-xmark" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Compact secondary context bar */}
            <div className="px-4 py-1.5 bg-[#0F2D4F] border-t border-white/10 flex items-center gap-1.5 text-[11px] text-[#CBE4EA]">
              <i
                className={`fas ${isLandslidePage ? 'fa-mountain' : 'fa-location-dot'} text-[10px] text-[#4CC9D6] shrink-0`}
                aria-hidden="true"
              />
              <span className="truncate font-medium">{contextSummary}</span>
            </div>
          </div>

          {/* 2. Scrollable Messages Area */}
          <div
            ref={listRef}
            className="flex-1 min-h-0 overflow-y-auto px-4 py-3.5 flex flex-col gap-3 bg-[#F7F9FB]"
          >
            {/* Concise Welcome Message */}
            <div className="fm-chat-msg-in flex items-start gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-[#EAF4F6] border border-[#D4E7EC] flex items-center justify-center shrink-0 mt-0.5">
                <FloodMindMark size={20} variant="light" />
              </div>
              <div className="max-w-[88%] rounded-xl rounded-tl-sm bg-white border border-[#DCE6EC] px-3.5 py-2.5 text-[13px] text-[#0B2340] leading-relaxed break-words [overflow-wrap:anywhere]">
                <p>{copy.welcomeBody}</p>
                <p className="mt-1.5 text-[12.5px] font-medium text-[#334E68]">{copy.welcomePrompt}</p>
              </div>
            </div>

            {/* Contextual 2×2 Quick Action Cards before first user message */}
            {messages.length === 0 && (
              <div className="pl-9 grid grid-cols-2 gap-2">
                {quickActions.map((action) => (
                  <button
                    key={action.id}
                    type="button"
                    onClick={() =>
                      void sendQuestion(action.query, { attachEmergency: action.attachEmergency })
                    }
                    className="group fm-card-interactive text-left rounded-xl bg-white border border-[#DCE6EC] hover:border-[#087985] hover:bg-[#F2FAFB] px-2.5 py-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#087985]"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="w-6 h-6 rounded-md bg-[#EAF5F6] group-hover:bg-[#D7EEF0] text-[#087985] flex items-center justify-center text-[11px] shrink-0 transition">
                        <i className={`fas ${action.icon}`} aria-hidden="true" />
                      </span>
                      <span className="text-[12px] font-semibold text-[#0B2340] leading-tight line-clamp-1">
                        {action.title}
                      </span>
                    </div>
                    <p className="mt-1 text-[10.5px] text-[#5B7083] leading-snug line-clamp-1">
                      {action.subtitle}
                    </p>
                  </button>
                ))}
              </div>
            )}

            {/* Conversation Messages */}
            {messages
              .filter((m) => m.text.length > 0 || (m.cards && m.cards.length > 0))
              .map((m) => {
                const timeText = m.sentAt ? formatTimeHHMM(new Date(m.sentAt), lang) : null;
                const isEditing = editingId === m.id;
                const isCopied = copiedId === m.id;
                return m.role === 'user' ? (
                  <div key={m.id} className="fm-chat-msg-in flex flex-col items-end">
                    {isEditing ? (
                      <div className="w-[88%] rounded-xl bg-white border border-[#087985] p-2.5 shadow-xs space-y-2">
                        <textarea
                          rows={2}
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              handleSaveEdit(m.id);
                            } else if (e.key === 'Escape') {
                              handleCancelEdit();
                            }
                          }}
                          className="w-full resize-none bg-[#F7F9FB] border border-[#DCE6EC] rounded-lg px-2.5 py-1.5 text-[12.5px] text-[#0B2340] focus:outline-none focus:border-[#087985]"
                          autoFocus
                        />
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={handleCancelEdit}
                            className="px-2.5 py-1 rounded-md text-[11px] font-medium text-[#5B7083] hover:text-[#0B2340] hover:bg-[#F1F5F9] transition cursor-pointer"
                          >
                            {copy.cancelEdit}
                          </button>
                          <button
                            type="button"
                            disabled={!editingText.trim() || sending}
                            onClick={() => handleSaveEdit(m.id)}
                            className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-[#087985] hover:bg-[#054E56] disabled:opacity-40 text-white transition cursor-pointer"
                          >
                            {copy.saveAndSend}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="max-w-[82%] px-3.5 py-2 rounded-xl rounded-br-sm bg-[#087985] text-white text-[13px] leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                          {m.text}
                        </div>
                        <div className="mt-1 mr-0.5 flex items-center gap-1.5 text-[10.5px] text-[#64748B]">
                          {timeText && (
                            <time
                              dateTime={new Date(m.sentAt!).toISOString()}
                              className="text-[10px] font-medium tabular-nums mr-0.5"
                            >
                              {timeText}
                            </time>
                          )}
                          <button
                            type="button"
                            disabled={sending}
                            onClick={() => handleStartEdit(m)}
                            title={copy.editAction}
                            aria-label={copy.editAction}
                            className="w-5 h-5 rounded hover:bg-[#EAF5F6] hover:text-[#087985] disabled:opacity-40 inline-flex items-center justify-center transition cursor-pointer"
                          >
                            <i className="fas fa-pen text-[10px]" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopyMessage(m.id, m.text)}
                            title={isCopied ? copy.copiedAction : copy.copyAction}
                            aria-label={isCopied ? copy.copiedAction : copy.copyAction}
                            className="w-5 h-5 rounded hover:bg-[#EAF5F6] hover:text-[#087985] inline-flex items-center justify-center transition cursor-pointer"
                          >
                            <i
                              className={`fas ${isCopied ? 'fa-check text-[#15803D]' : 'fa-copy'} text-[10px]`}
                              aria-hidden="true"
                            />
                          </button>
                          <button
                            type="button"
                            disabled={sending}
                            onClick={() => handleResendMessage(m)}
                            title={copy.resendAction}
                            aria-label={copy.resendAction}
                            className="w-5 h-5 rounded hover:bg-[#EAF5F6] hover:text-[#087985] disabled:opacity-40 inline-flex items-center justify-center transition cursor-pointer"
                          >
                            <i className="fas fa-rotate-right text-[10px]" aria-hidden="true" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  <div key={m.id} className="fm-chat-msg-in flex items-start gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-[#EAF4F6] border border-[#D4E7EC] flex items-center justify-center shrink-0 mt-0.5">
                      <FloodMindMark size={20} variant="light" />
                    </div>
                    <div className="flex flex-col items-start gap-2 min-w-0 flex-1 max-w-[88%]">
                      {m.text.length > 0 && (
                        <div className="w-fit max-w-full px-3.5 py-2.5 rounded-xl rounded-tl-sm bg-white border border-[#DCE6EC] text-[#0B2340] text-[13px] leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                          {m.text}
                        </div>
                      )}
                      {m.cards && m.cards.length > 0 && (
                        <div className="w-full flex flex-col gap-2">
                          {m.cards.map((card, idx) => (
                            <FlowStructuredCard key={`${m.id}-card-${idx}`} card={card} lang={lang} />
                          ))}
                        </div>
                      )}
                      <div className="ml-0.5 flex items-center gap-1.5 text-[10.5px] text-[#64748B]">
                        {timeText && (
                          <time
                            dateTime={new Date(m.sentAt!).toISOString()}
                            className="text-[10px] font-medium tabular-nums"
                          >
                            {timeText}
                          </time>
                        )}
                        {m.text.length > 0 && (
                          <button
                            type="button"
                            onClick={() => handleCopyMessage(m.id, m.text)}
                            title={isCopied ? copy.copiedAction : copy.copyAction}
                            aria-label={isCopied ? copy.copiedAction : copy.copyAction}
                            className="w-5 h-5 rounded hover:bg-[#EAF5F6] hover:text-[#087985] inline-flex items-center justify-center transition cursor-pointer"
                          >
                            <i
                              className={`fas ${isCopied ? 'fa-check text-[#15803D]' : 'fa-copy'} text-[10px]`}
                              aria-hidden="true"
                            />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

            {/* Three-dot Typing / Tool Status Indicator */}
            {sending && (statusNote || !isStreamingReply) && (
              <div className="fm-chat-msg-in flex items-start gap-2.5" role="status" aria-live="polite">
                <div className="w-7 h-7 rounded-lg bg-[#EAF4F6] border border-[#D4E7EC] flex items-center justify-center shrink-0 mt-0.5">
                  <FloodMindMark size={20} variant="light" />
                </div>
                <div className="w-fit max-w-[85%] px-3.5 py-2.5 rounded-xl rounded-tl-sm bg-white border border-[#DCE6EC] inline-flex items-center gap-2 text-xs text-[#475569]">
                  <span className="inline-flex items-center gap-1" aria-hidden="true">
                    <span className="fm-typing-dot w-1.5 h-1.5 rounded-full bg-[#087985]" />
                    <span className="fm-typing-dot w-1.5 h-1.5 rounded-full bg-[#087985]" />
                    <span className="fm-typing-dot w-1.5 h-1.5 rounded-full bg-[#087985]" />
                  </span>
                  {statusNote && <span className="text-[11px] font-medium">{statusNote}</span>}
                </div>
              </div>
            )}
          </div>

          {/* 3. Compact Multiline Input Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendQuestion(input);
            }}
            className="shrink-0 px-3 pt-2.5 pb-2 bg-white border-t border-[#E6EEF3]"
          >
            <div className="flex items-end gap-2 bg-[#F7F9FB] border border-[#D4E2EC] focus-within:bg-white focus-within:border-[#087985] focus-within:ring-2 focus-within:ring-[#087985]/15 rounded-xl pl-3 pr-1.5 py-1.5 transition">
              <textarea
                ref={inputRef}
                rows={1}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  adjustTextareaHeight(e.target);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendQuestion(input);
                  }
                }}
                disabled={sending}
                placeholder={copy.placeholder}
                aria-label={copy.placeholder}
                className="flex-1 min-w-0 resize-none bg-transparent py-1 text-[13px] leading-snug text-[#0B2340] placeholder:text-[#7E92A4] focus:outline-none disabled:opacity-60 max-h-24 overflow-y-auto"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label={copy.sendMessage}
                title={copy.sendMessage}
                className="w-8 h-8 rounded-lg bg-[#087985] hover:bg-[#054E56] disabled:opacity-35 disabled:hover:bg-[#087985] text-white flex items-center justify-center shrink-0 transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#087985] focus-visible:ring-offset-1"
              >
                <i className="fas fa-arrow-up text-xs" aria-hidden="true" />
              </button>
            </div>
          </form>

          {/* 4. Compact Single-Row Utility Footer (assistant readiness vs. sensor data kept distinct) */}
          <div className="shrink-0 px-3.5 py-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] sm:pb-2 bg-white border-t border-[#EDF3F7] flex items-center justify-between gap-2 text-[11px]">
            <span className="inline-flex items-center gap-1.5 text-[#475569] font-medium whitespace-nowrap">
              <span className="w-1.5 h-1.5 rounded-full bg-[#087985]" aria-hidden="true" />
              <span>{copy.assistantReady}</span>
            </span>

            <div className="flex items-center gap-0.5" role="group" aria-label="Chat language">
              {LANG_OPTIONS.map((opt) => {
                const active = lang === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    lang={opt.code}
                    aria-label={opt.ariaLabel}
                    aria-pressed={active}
                    onClick={() => handleLanguageChange(opt.code)}
                    className={`px-1.5 py-0.5 rounded-md text-[11px] transition cursor-pointer ${
                      active
                        ? 'bg-[#EAF5F6] text-[#054E56] font-semibold'
                        : 'text-[#5B7083] hover:text-[#0B2340] font-medium'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Compact Initial Assistant Prompt Card */}
      {!open && showTeaser && (
        <div
          role="status"
          className="fm-chat-panel-in mb-2.5 max-w-[270px] rounded-xl bg-white border border-[#D6E2EA] shadow-[0_8px_24px_rgba(11,35,64,0.12)] p-3 flex items-start gap-2.5"
        >
          <button
            type="button"
            onClick={() => toggleOpen(true)}
            className="flex items-start gap-2.5 text-left min-w-0 flex-1 cursor-pointer group focus:outline-none"
          >
            <div className="w-8 h-8 rounded-lg bg-[#EAF4F6] border border-[#D4E7EC] flex items-center justify-center shrink-0 mt-0.5">
              <FloodMindMark size={22} variant="light" />
            </div>
            <div className="min-w-0">
              <p className="text-[12px] font-bold text-[#0B2340] leading-tight">
                {copy.teaserTitle}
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
            className="w-5 h-5 rounded-md text-[#94A3B8] hover:text-[#0B2340] hover:bg-[#F1F5F9] flex items-center justify-center text-xs shrink-0 cursor-pointer"
          >
            <i className="fas fa-xmark text-[10px]" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* 5. Floating Chat Launcher Button */}
      <div className="relative group flex items-center">
        {!open && (
          <span
            role="tooltip"
            className="pointer-events-none absolute right-full mr-2.5 px-2.5 py-1 rounded-lg bg-[#0B2340] text-white text-[11px] font-semibold whitespace-nowrap shadow-sm opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-focus-within:opacity-100 group-focus-within:translate-x-0 transition-all duration-150 hidden sm:inline-block"
          >
            {copy.tooltip}
          </span>
        )}

        <button
          type="button"
          onClick={() => {
            if (open && minimized) {
              setMinimized(false);
            } else {
              toggleOpen(!open);
            }
          }}
          aria-expanded={open && !minimized}
          aria-label={open && !minimized ? copy.closeChat : open && minimized ? copy.expandChat : copy.tooltip}
          title={open && !minimized ? copy.closeChat : open && minimized ? copy.expandChat : copy.tooltip}
          className="w-12 h-12 sm:w-13 sm:h-13 rounded-full bg-[#065A64] hover:bg-[#054850] text-white shadow-[0_8px_22px_rgba(6,90,100,0.34)] border border-white/15 flex items-center justify-center transition-colors duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#18B6D2] focus-visible:ring-offset-2"
        >
          {open && !minimized ? (
            <i className="fas fa-xmark text-base" aria-hidden="true" />
          ) : (
            <svg
              viewBox="0 0 28 28"
              width="24"
              height="24"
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
