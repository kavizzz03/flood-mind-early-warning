import type { FlowLang, StationStatusLevel } from './types';

export interface FlowCopy {
  subtitle: string;
  closeLabel: string;
  refreshChatLabel: string;
  languageMenuLabel: string;
  expandLabel: string;
  minimizeLabel: string;
  changeStation: string;
  selectStationTitle: string;
  welcomeGreeting: string;
  tryAskingHeading: string;
  inputPlaceholder: string;
  sendLabel: string;
  statusReady: string;
  statusThinking: string;
  statusOffline: string;
  dataUpdated: (time: string) => string;
  emergencyShort: string;
  viewOnMap: string;
  notifyMe: string;
  mockDataBadge: string;
  statusLabels: Record<StationStatusLevel, string>;
  gaugeLabels: [string, string, string, string];
  trendRising: (rate: string) => string;
  trendFalling: (rate: string) => string;
  trendSteady: string;
  copyLabel: string;
  copyMessageLabel: string;
  copiedLabel: string;
  editLabel: string;
  resendLabel: string;
  messageActionsLabel: string;
  editingBanner: string;
  cancelEditLabel: string;
  thumbsUpLabel: string;
  thumbsDownLabel: string;
  listenLabel: string;
  pauseLabel: string;
  playLabel: string;
  stopLabel: string;
  speedLabel: string;
  replyingIn: (langName: string) => string;
  switchTo: (langName: string) => string;
  contactCardTitle: string;
  contactBotReply: string;
  callHotline117: string;
  chatWhatsApp: string;
  emailUs: string;
  copyEmailLabel: string;
  emailCopiedToast: string;
  quickChips: Array<{ id: string; label: string; query: string }>;
  starters: Array<{ id: string; icon: string; label: string; query: string }>;
  offlineNotice: string;
}

export const LANG_DISPLAY_NAMES: Record<FlowLang, string> = {
  en: 'English',
  si: 'සිංහල',
  ta: 'தமிழ்',
};

export const FLOW_COPY: Record<FlowLang, FlowCopy> = {
  en: {
    subtitle: 'FloodMind Assistant',
    closeLabel: 'Close Flow assistant',
    refreshChatLabel: 'Start a new conversation',
    languageMenuLabel: 'Change language',
    expandLabel: 'Expand to full screen',
    minimizeLabel: 'Return to compact panel',
    changeStation: 'Change',
    selectStationTitle: 'Select monitoring station',
    welcomeGreeting:
      "Hi, I'm Flow. Here's the latest for your area. Ask me anything about river levels or warnings.",
    tryAskingHeading: 'Try asking',
    inputPlaceholder: 'Ask about river levels, forecasts, warnings…',
    sendLabel: 'Send message',
    statusReady: 'Assistant ready',
    statusThinking: 'Thinking…',
    statusOffline: 'Offline · last known data',
    dataUpdated: (time) => `Data updated ${time}`,
    emergencyShort: 'Emergency: 117',
    viewOnMap: 'View on map',
    notifyMe: 'Notify me',
    mockDataBadge: 'Sample data',
    statusLabels: {
      normal: 'NORMAL',
      alert: 'ALERT',
      minor: 'MINOR FLOOD',
      major: 'MAJOR',
    },
    gaugeLabels: ['Normal', 'Alert', 'Minor flood', 'Major'],
    trendRising: (rate) => `↑ Rising ${rate} m/hr`,
    trendFalling: (rate) => `↓ Falling ${rate} m/hr`,
    trendSteady: '→ Steady',
    copyLabel: 'Copy',
    copyMessageLabel: 'Copy',
    copiedLabel: 'Copied',
    editLabel: 'Edit',
    resendLabel: 'Resend',
    messageActionsLabel: 'Message actions',
    editingBanner: 'Editing message',
    cancelEditLabel: 'Cancel',
    thumbsUpLabel: 'Helpful reply',
    thumbsDownLabel: 'Not helpful',
    listenLabel: 'Listen',
    pauseLabel: 'Pause audio',
    playLabel: 'Resume audio',
    stopLabel: 'Stop audio',
    speedLabel: 'Playback speed',
    replyingIn: (langName) => `Replying in ${langName}`,
    switchTo: (langName) => `Switch to ${langName}`,
    contactCardTitle: 'Reach a real person',
    contactBotReply:
      'You can reach emergency services or the FloodMind support team directly using the options below.',
    callHotline117: 'Call hotline 117',
    chatWhatsApp: 'Chat on WhatsApp',
    emailUs: 'Email us',
    copyEmailLabel: 'Copy email address',
    emailCopiedToast: 'Copied',
    quickChips: [
      { id: 'level-now', label: 'River level now', query: 'What is the river level right now?' },
      { id: 'active-warnings', label: 'Active warnings', query: 'Are there any active flood or landslide warnings?' },
      { id: 'emergency-contacts', label: 'Emergency contacts', query: 'How can I contact the team or emergency services?' },
    ],
    starters: [
      { id: 'warnings', icon: 'fa-triangle-exclamation', label: 'Active warnings', query: 'Are there any active warnings right now?' },
      { id: 'forecast-6h', icon: 'fa-cloud-rain', label: '6-hour forecast', query: 'What is the 6-hour river level forecast?' },
      { id: 'nearby', icon: 'fa-location-dot', label: 'Nearby stations', query: 'Show nearby river gauging stations.' },
      { id: 'emergency', icon: 'fa-phone-volume', label: 'Emergency contacts', query: 'Show emergency contacts and how to reach the team.' },
    ],
    offlineNotice: 'Connection interrupted. Showing last known station data — for urgent help call 117.',
  },
  si: {
    subtitle: 'FloodMind සහායකයා',
    closeLabel: 'Flow සහායකයා වසන්න',
    refreshChatLabel: 'නව සංවාදයක් අරඹන්න',
    languageMenuLabel: 'භාෂාව වෙනස් කරන්න',
    expandLabel: 'පූර්ණ තිරයට විශාල කරන්න',
    minimizeLabel: 'කුඩා පැනලයට ආපසු යන්න',
    changeStation: 'වෙනස් කරන්න',
    selectStationTitle: 'නිරීක්ෂණ මධ්‍යස්ථානය තෝරන්න',
    welcomeGreeting:
      'ආයුබෝවන්, මම Flow. ඔබේ ප්‍රදේශයේ නවතම තත්ත්වය මෙන්න. ගංගා ජල මට්ටම් හෝ අනතුරු ඇඟවීම් ගැන ඕනෑම දෙයක් අසන්න.',
    tryAskingHeading: 'මෙසේ අසා බලන්න',
    inputPlaceholder: 'ජල මට්ටම් හෝ කාලගුණය ගැන අසන්න…',
    sendLabel: 'පණිවිඩය යවන්න',
    statusReady: 'සහායකයා සූදානම්',
    statusThinking: 'සිතමින්…',
    statusOffline: 'නොබැඳි · අවසන් දත්ත',
    dataUpdated: (time) => `දත්ත යාවත්කාලීනය ${time}`,
    emergencyShort: 'හදිසි: 117',
    viewOnMap: 'සිතියමේ බලන්න',
    notifyMe: 'මට දැනුම් දෙන්න',
    mockDataBadge: 'ආදර්ශ දත්ත',
    statusLabels: {
      normal: 'සාමාන්‍ය',
      alert: 'අවධානය',
      minor: 'සුළු ගංවතුර',
      major: 'මහා ගංවතුර',
    },
    gaugeLabels: ['සාමාන්‍ය', 'අවධානය', 'සුළු ගංවතුර', 'මහා ගංවතුර'],
    trendRising: (rate) => `↑ ඉහළ යමින් ${rate} m/hr`,
    trendFalling: (rate) => `↓ පහළ යමින් ${rate} m/hr`,
    trendSteady: '→ ස්ථාවරයි',
    copyLabel: 'පිටපත් කරන්න',
    copyMessageLabel: 'පිටපත් කරන්න',
    copiedLabel: 'පිටපත් කළා',
    editLabel: 'සංස්කරණය',
    resendLabel: 'නැවත යවන්න',
    messageActionsLabel: 'පණිවිඩ විකල්ප',
    editingBanner: 'පණිවිඩය සංස්කරණය කරමින්',
    cancelEditLabel: 'අවලංගු කරන්න',
    thumbsUpLabel: 'ප්‍රයෝජනවත්',
    thumbsDownLabel: 'ප්‍රයෝජනවත් නැත',
    listenLabel: 'සවන් දෙන්න',
    pauseLabel: 'විරාමය',
    playLabel: 'නැවත වාදනය',
    stopLabel: 'නවත්වන්න',
    speedLabel: 'වාදන වේගය',
    replyingIn: (langName) => `${langName} භාෂාවෙන් පිළිතුරු දෙමින්`,
    switchTo: (langName) => `${langName} වෙත මාරු වන්න`,
    contactCardTitle: 'සහාය කණ්ඩායම අමතන්න',
    contactBotReply:
      'හදිසි සේවා හෝ FloodMind සහාය කණ්ඩායම සෘජුව සම්බන්ධ කර ගැනීමට පහත විකල්ප භාවිතා කරන්න.',
    callHotline117: 'හදිසි අංකය 117 අමතන්න',
    chatWhatsApp: 'WhatsApp හරහා කතා කරන්න',
    emailUs: 'විද්‍යුත් තැපෑල යවන්න',
    copyEmailLabel: 'විද්‍යුත් තැපැල් ලිපිනය පිටපත් කරන්න',
    emailCopiedToast: 'පිටපත් කළා',
    quickChips: [
      { id: 'level-now', label: 'දැන් ජල මට්ටම', query: 'දැන් ගංගා ජල මට්ටම කීයද?' },
      { id: 'active-warnings', label: 'සක්‍රීය අනතුරු ඇඟවීම්', query: 'දැන් සක්‍රීය ගංවතුර හෝ නායයෑම් අනතුරු ඇඟවීම් තිබේද?' },
      { id: 'emergency-contacts', label: 'හදිසි දුරකථන', query: 'සහාය කණ්ඩායම හෝ හදිසි සේවා සම්බන්ධ කර ගන්නේ කෙසේද?' },
    ],
    starters: [
      { id: 'warnings', icon: 'fa-triangle-exclamation', label: 'සක්‍රීය අනතුරු ඇඟවීම්', query: 'දැන් සක්‍රීය අනතුරු ඇඟවීම් තිබේද?' },
      { id: 'forecast-6h', icon: 'fa-cloud-rain', label: 'පැය 6 පුරෝකථනය', query: 'ඉදිරි පැය 6 ජල මට්ටම් පුරෝකථනය කුමක්ද?' },
      { id: 'nearby', icon: 'fa-location-dot', label: 'ආසන්න මධ්‍යස්ථාන', query: 'ආසන්න ගංගා මධ්‍යස්ථාන පෙන්වන්න.' },
      { id: 'emergency', icon: 'fa-phone-volume', label: 'හදිසි දුරකථන', query: 'හදිසි දුරකථන අංක සහ සහාය කණ්ඩායම සම්බන්ධ කර ගැනීම පෙන්වන්න.' },
    ],
    offlineNotice: 'සම්බන්ධතාවය බිඳ වැටුණි. අවසන් දත්ත පෙන්වමින් — හදිසි උපකාර සඳහා 117 අමතන්න.',
  },
  ta: {
    subtitle: 'FloodMind உதவியாளர்',
    closeLabel: 'Flow உதவியாளரை மூடு',
    refreshChatLabel: 'புதிய உரையாடலைத் தொடங்கு',
    languageMenuLabel: 'மொழியை மாற்று',
    expandLabel: 'முழுத் திரைக்கு விரிவாக்கு',
    minimizeLabel: 'சிறிய பலகத்திற்குத் திரும்பு',
    changeStation: 'மாற்று',
    selectStationTitle: 'கண்காணிப்பு நிலையத்தைத் தேர்ந்தெடுக்கவும்',
    welcomeGreeting:
      'வணக்கம், நான் Flow. உங்கள் பகுதிக்கான சமீபத்திய விவரம் இதோ. ஆற்று நீர் மட்டம் அல்லது எச்சரிக்கைகள் குறித்து எதையும் கேளுங்கள்.',
    tryAskingHeading: 'இவற்றைக் கேட்டுப் பாருங்கள்',
    inputPlaceholder: 'நீர் மட்டம் அல்லது வானிலை கேளுங்கள்…',
    sendLabel: 'செய்தி அனுப்பு',
    statusReady: 'உதவியாளர் தயார்',
    statusThinking: 'சிந்திக்கிறது…',
    statusOffline: 'இணைப்பில்லை · கடைசி தரவு',
    dataUpdated: (time) => `தரவு புதுப்பிப்பு ${time}`,
    emergencyShort: 'அவசரம்: 117',
    viewOnMap: 'வரைபடத்தில் பார்',
    notifyMe: 'எனக்கு அறிவி',
    mockDataBadge: 'மாதிரித் தரவு',
    statusLabels: {
      normal: 'சாதாரணம்',
      alert: 'எச்சரிக்கை',
      minor: 'சிறு வெள்ளம்',
      major: 'பெரு வெள்ளம்',
    },
    gaugeLabels: ['சாதாரணம்', 'எச்சரிக்கை', 'சிறு வெள்ளம்', 'பெரு வெள்ளம்'],
    trendRising: (rate) => `↑ உயர்கிறது ${rate} m/hr`,
    trendFalling: (rate) => `↓ குறைகிறது ${rate} m/hr`,
    trendSteady: '→ நிலையானது',
    copyLabel: 'நகலெடு',
    copyMessageLabel: 'நகலெடு',
    copiedLabel: 'நகலெடுக்கப்பட்டது',
    editLabel: 'திருத்து',
    resendLabel: 'மீண்டும் அனுப்பு',
    messageActionsLabel: 'செய்தி செயல்கள்',
    editingBanner: 'செய்தியைத் திருத்துகிறது',
    cancelEditLabel: 'ரத்து செய்',
    thumbsUpLabel: 'பயனுள்ளது',
    thumbsDownLabel: 'பயனில்லை',
    listenLabel: 'கேளுங்கள்',
    pauseLabel: 'இடைநிறுத்து',
    playLabel: 'தொடர்',
    stopLabel: 'நிறுத்து',
    speedLabel: 'வேகம்',
    replyingIn: (langName) => `${langName} மொழியில் பதிலளிக்கிறது`,
    switchTo: (langName) => `${langName} மொழிக்கு மாறு`,
    contactCardTitle: 'நேரடி உதவிக்குத் தொடர்பு கொள்ளவும்',
    contactBotReply:
      'அவசர சேவைகள் அல்லது FloodMind உதவி குழுவை கீழே உள்ள வழிகளில் நேரடியாகத் தொடர்பு கொள்ளலாம்.',
    callHotline117: 'அவசர எண் 117 அழைக்கவும்',
    chatWhatsApp: 'WhatsApp இல் உரையாடுங்கள்',
    emailUs: 'மின்னஞ்சல் அனுப்பவும்',
    copyEmailLabel: 'மின்னஞ்சல் முகவரியை நகலெடு',
    emailCopiedToast: 'நகலெடுக்கப்பட்டது',
    quickChips: [
      { id: 'level-now', label: 'தற்போதைய நீர் மட்டம்', query: 'தற்போதைய ஆற்று நீர் மட்டம் என்ன?' },
      { id: 'active-warnings', label: 'செயலில் உள்ள எச்சரிக்கைகள்', query: 'தற்போது வெள்ளம் அல்லது நிலச்சரிவு எச்சரிக்கைகள் உள்ளதா?' },
      { id: 'emergency-contacts', label: 'அவசர தொடர்புகள்', query: 'குழுவை அல்லது அவசர சேவைகளை எவ்வாறு தொடர்பு கொள்வது?' },
    ],
    starters: [
      { id: 'warnings', icon: 'fa-triangle-exclamation', label: 'செயலில் உள்ள எச்சரிக்கைகள்', query: 'தற்போது செயலில் உள்ள எச்சரிக்கைகள் உள்ளதா?' },
      { id: 'forecast-6h', icon: 'fa-cloud-rain', label: '6 மணி நேர முன்னறிவிப்பு', query: 'அடுத்த 6 மணி நேர நீர் மட்ட முன்னறிவிப்பு என்ன?' },
      { id: 'nearby', icon: 'fa-location-dot', label: 'அருகிலுள்ள நிலையங்கள்', query: 'அருகிலுள்ள ஆற்று அளவீட்டு நிலையங்களைக் காட்டு.' },
      { id: 'emergency', icon: 'fa-phone-volume', label: 'அவசர தொடர்புகள்', query: 'அவசர தொடர்பு எண்கள் மற்றும் குழுவைத் தொடர்பு கொள்ளும் வழியைக் காட்டு.' },
    ],
    offlineNotice: 'இணைப்பு துண்டிக்கப்பட்டது. கடைசி தரவு காட்டப்படுகிறது — அவசர உதவிக்கு 117 அழைக்கவும்.',
  },
};

const SINHALA_UNICODE_RE = /[\u0D80-\u0DFF]/;
const TAMIL_UNICODE_RE = /[\u0B80-\u0BFF]/;

const SINGLISH_WORDS = new Set([
  'kohomada',
  'kohomda',
  'wathura',
  'vathura',
  'ganwathura',
  'ganvathura',
  'ganga',
  'mattama',
  'mattam',
  'anathuru',
  'wahinawa',
  'wassa',
  'kiyanna',
  'kiyanne',
  'mokakda',
  'mokada',
  'thiyenawada',
  'tiyenawada',
  'thiyenne',
  'koheda',
  'udaw',
  'udau',
  'samparka',
  'nayayam',
  'naayayaam',
  'ayubowan',
  'aayubowan',
  'stuti',
  'sthuthi',
  'dan',
  'ada',
  'heta',
  'pradesha',
  'apita',
  'mage',
  'oyage',
  'balanna',
  'puluwanda',
]);

const TANGLISH_WORDS = new Set([
  'eppadi',
  'epdi',
  'thanni',
  'tanni',
  'vellam',
  'velam',
  'aaru',
  'mattam',
  'echarikkai',
  'echcharikkai',
  'mazhai',
  'malai',
  'sollunga',
  'sollu',
  'udavi',
  'uthavi',
  'thodarbu',
  'enga',
  'irukku',
  'irukka',
  'vanakkam',
  'nandri',
  'ippo',
  'innaiku',
  'nalaiku',
  'enna',
  'evvalavu',
  'kaattu',
  'kattu',
  'paaru',
]);

/**
 * Auto-detect user message language, including Sinhala/Tamil scripts
 * and romanized Singlish / Tanglish.
 */
export function detectMessageLanguage(text: string, fallback: FlowLang): FlowLang {
  if (SINHALA_UNICODE_RE.test(text)) return 'si';
  if (TAMIL_UNICODE_RE.test(text)) return 'ta';

  const tokens = text
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  let siScore = 0;
  let taScore = 0;

  for (const tok of tokens) {
    if (SINGLISH_WORDS.has(tok)) siScore += 1;
    if (TANGLISH_WORDS.has(tok)) taScore += 1;
  }

  if (siScore > taScore && siScore >= 1) return 'si';
  if (taScore > siScore && taScore >= 1) return 'ta';

  // If user wrote pure ASCII English words while UI is SI/TA, reply in English
  if (tokens.length >= 2 && /^[a-z0-9\s.,?!'":;()-]+$/i.test(text.trim())) {
    return 'en';
  }

  return fallback;
}

const CONTACT_INTENT_RE =
  /\b(contact|reach|support|team|email|e-mail|mail|whatsapp|call|hotline|phone|human|real person|helpdesk|help desk|emergency contact|117)\b|සම්බන්ධ|අමතන්න|දුරකථන|විද්‍යුත් තැපෑල|සහාය|தொடர்பு|அழைக்க|மின்னஞ்சல்|உதவி/i;

export function isContactTeamIntent(text: string): boolean {
  return CONTACT_INTENT_RE.test(text);
}
