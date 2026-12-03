'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { api } from '@/lib/api';
import { useLanguage } from '@/components/LanguageContext';
import type { RiverInfo } from '@/lib/types';
import homeBg from '@/image/home_bg.webp';
import floodMindLogo from '@/image/FloodMind  logo.png';
import sriLankaMap from '@/image/Sri Lanka Map.png';

type Lang = 'en' | 'si' | 'ta';

const COPY: Record<Lang, {
  subtitle: string;
  taglinePill: string;
  placeholder: string;
  viewBtn: string;
  selectError: string;
}> = {
  en: {
    subtitle: 'Multi-River Flood Monitoring & Early Warning Platform',
    taglinePill: 'Let’s prepare before danger',
    placeholder: 'Select a River',
    viewBtn: 'View',
    selectError: 'Please select a river to continue.',
  },
  si: {
    subtitle: 'බහු-ගංගා ගංවතුර නිරීක්ෂණ සහ පූර්ව අනතුරු ඇඟවීමේ වේදිකාව',
    taglinePill: 'අවදානමට පෙර සූදානම් වෙමු',
    placeholder: 'ගංගාවක් තෝරන්න',
    viewBtn: 'බලන්න',
    selectError: 'කරුණාකර ඉදිරියට යාමට ගංගාවක් තෝරන්න.',
  },
  ta: {
    subtitle: 'பல-நதி வெள்ள கண்காணிப்பு மற்றும் முன்னெச்சரிக்கை தளம்',
    taglinePill: 'ஆபத்துக்கு முன் தயாராகுவோம்',
    placeholder: 'ஒரு நதியைத் தேர்ந்தெடுக்கவும்',
    viewBtn: 'பார்க்க',
    selectError: 'தொடர ஒரு நதியைத் தேர்ந்தெடுக்கவும்.',
  },
};

export default function HomePage() {
  const router = useRouter();
  const { lang, setLang } = useLanguage();
  const [rivers, setRivers] = useState<RiverInfo[]>([]);
  const [river, setRiver] = useState('');
  const [showError, setShowError] = useState(false);

  useEffect(() => {
    api
      .rivers()
      .then((rows) => {
        setRivers(rows);
        if (rows.length === 1) setRiver(rows[0].key);
      })
      .catch(() => {
        const fallback: RiverInfo = {
          id: 1,
          key: 'kelani',
          name: 'Kelani River',
          name_si: 'කැලණි ගඟ (Kelani River)',
          name_ta: 'களனி நதி (Kelani River)',
          latitude: 6.9481,
          longitude: 79.96,
          is_active: true,
        };
        setRivers([fallback]);
        setRiver('kelani');
      });
  }, []);

  const t = COPY[lang];
  const riverLabel = (r: RiverInfo) =>
    lang === 'si' ? r.name_si || r.name : lang === 'ta' ? r.name_ta || r.name : r.name;

  const handleView = () => {
    if (!river) {
      setShowError(true);
      return;
    }
    router.push(`/splash?river=${encodeURIComponent(river)}`);
  };

  return (
    <main className="relative min-h-dvh w-full overflow-hidden flex items-center justify-center px-4 py-10">
      {/* Full-screen river background */}
      <Image
        src={homeBg}
        alt="Sri Lanka River Basin"
        fill
        priority
        sizes="100vw"
        className="object-cover object-center -z-20"
      />
      {/* Subtle bright-sky top wash so dark navy typography remains crisp */}
      <div
        className="absolute inset-0 -z-10 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 68% 58% at 50% 34%, rgba(255,255,255,0.52) 0%, rgba(255,255,255,0.18) 55%, rgba(15,23,42,0.15) 100%)',
        }}
      />

      {/* Right-side floating Sri Lanka river map */}
      <div className="hidden lg:block absolute right-[6%] xl:right-[9%] top-[6%] w-[210px] xl:w-[250px] pointer-events-none select-none drop-shadow-[0_12px_28px_rgba(2,132,199,0.45)]">
        <Image
          src={sriLankaMap}
          alt="Sri Lanka River Map"
          priority
          sizes="(max-width: 1280px) 210px, 250px"
          className="w-full h-auto object-contain"
        />
      </div>

      {/* Main Centered Hero Stack */}
      <div className="relative z-10 w-full max-w-2xl flex flex-col items-center text-center">
        {/* Brand Logo */}
        <div className="flex items-center justify-center w-full">
          <Image
            src={floodMindLogo}
            alt="FloodMind"
            priority
            sizes="(max-width: 640px) 260px, 390px"
            className="w-[260px] sm:w-[390px] max-w-full h-auto object-contain drop-shadow-[0_6px_18px_rgba(12,35,77,0.22)]"
          />
        </div>

        {/* Subtitle Pill */}
        <div className="mt-3 px-4 sm:px-6 py-2 rounded-2xl sm:rounded-full bg-white/88 backdrop-blur-md shadow-[0_6px_24px_rgba(15,23,42,0.12)] border border-white/80 max-w-full">
          <p className="text-sm sm:text-base font-bold text-[#0c234d] tracking-tight break-words">
            {t.subtitle}
          </p>
        </div>

        {/* Trilingual Tagline */}
        <div className="mt-5 space-y-1.5 w-full">
          <p className="text-xl sm:text-3xl font-extrabold text-[#0c234d] drop-shadow-[0_2px_12px_rgba(255,255,255,0.95)] leading-snug break-words">
            අවදානමට පෙර සූදානම් වෙමු
          </p>
          <p className="text-lg sm:text-2xl font-extrabold text-[#0c234d] drop-shadow-[0_2px_12px_rgba(255,255,255,0.95)] leading-snug break-words">
            ஆபத்துக்கு முன் தயாராகுவோம்
          </p>
          <div className="pt-1 flex justify-center">
            <span className="inline-block px-5 sm:px-6 py-1.5 rounded-2xl sm:rounded-full bg-white/88 backdrop-blur-md text-base sm:text-xl font-extrabold text-[#0c234d] shadow-sm border border-white/80 break-words max-w-full">
              {t.taglinePill}
            </span>
          </div>
        </div>

        {/* Language Selector Pills */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => setLang('en')}
            className={`px-4 sm:px-5 min-h-[44px] rounded-full text-sm font-bold transition-all cursor-pointer flex items-center gap-2 shadow-md ${
              lang === 'en'
                ? 'bg-[#0b76ef] text-white border border-[#0b76ef] shadow-blue-500/30'
                : 'bg-white/95 text-[#0c234d] border border-sky-400/70 hover:bg-sky-50'
            }`}
          >
            <i className="fas fa-globe" />
            <span>English</span>
          </button>
          <button
            type="button"
            onClick={() => setLang('si')}
            className={`px-5 sm:px-6 min-h-[44px] rounded-full text-sm font-bold transition-all cursor-pointer shadow-md ${
              lang === 'si'
                ? 'bg-[#0b76ef] text-white border border-[#0b76ef] shadow-blue-500/30'
                : 'bg-white/95 text-[#0c234d] border border-sky-400/70 hover:bg-sky-50'
            }`}
          >
            සිංහල
          </button>
          <button
            type="button"
            onClick={() => setLang('ta')}
            className={`px-5 sm:px-6 min-h-[44px] rounded-full text-sm font-bold transition-all cursor-pointer shadow-md ${
              lang === 'ta'
                ? 'bg-[#0b76ef] text-white border border-[#0b76ef] shadow-blue-500/30'
                : 'bg-white/95 text-[#0c234d] border border-sky-400/70 hover:bg-sky-50'
            }`}
          >
            தமிழ்
          </button>
        </div>

        {/* River Filter Dropdown */}
        <div className="mt-5 w-full max-w-md">
          <div
            className={`relative flex items-center bg-white/96 backdrop-blur-md rounded-2xl border-2 shadow-[0_10px_30px_rgba(15,23,42,0.18)] transition-all ${
              showError
                ? 'border-rose-500 ring-2 ring-rose-400/40'
                : 'border-sky-300/90 focus-within:border-[#0b76ef] focus-within:ring-2 focus-within:ring-sky-400/40'
            }`}
          >
            {/* Blue wave icon */}
            <span className="pl-4 pr-2 text-[#0b84f3] pointer-events-none flex items-center">
              <svg viewBox="0 0 28 24" className="w-7 h-6" fill="none">
                <path d="M2 7c2.5-2.5 5.5-2.5 8 0s5.5 2.5 8 0 5.5-2.5 8 0" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
                <path d="M2 13c2.5-2.5 5.5-2.5 8 0s5.5 2.5 8 0 5.5-2.5 8 0" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
                <path d="M2 19c2.5-2.5 5.5-2.5 8 0s5.5 2.5 8 0 5.5-2.5 8 0" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
              </svg>
            </span>

            <select
              aria-label="Select a River"
              value={river}
              onChange={(e) => {
                setRiver(e.target.value);
                setShowError(false);
              }}
              className={`w-full appearance-none bg-transparent py-3.5 pr-11 pl-1 text-base font-semibold focus:outline-none cursor-pointer ${
                river ? 'text-[#0c234d]' : 'text-slate-500'
              }`}
            >
              <option value="">{t.placeholder}</option>
              {rivers.map((r) => (
                <option key={r.key} value={r.key} className="text-[#0c234d] bg-white">
                  {riverLabel(r)}
                </option>
              ))}
            </select>

            {/* Chevron icon */}
            <span className="pointer-events-none absolute right-4 text-[#0c234d]">
              <i className="fas fa-chevron-down text-sm" />
            </span>
          </div>

          {showError && (
            <p className="mt-2 text-xs font-bold text-rose-700 bg-white/90 px-3 py-1 rounded-full inline-block shadow">
              {t.selectError}
            </p>
          )}
        </div>

        {/* View Button */}
        <button
          type="button"
          onClick={handleView}
          className="mt-4 w-full max-w-[260px] min-h-[48px] py-3 px-8 rounded-full bg-gradient-to-r from-[#0b76ef] to-[#0a66d4] hover:from-[#0965cf] hover:to-[#0854b3] active:scale-[0.98] text-white font-bold text-base shadow-[0_10px_25px_rgba(11,118,239,0.45)] transition-all cursor-pointer flex items-center justify-center gap-2.5"
        >
          <span>{t.viewBtn}</span>
          <i className="fas fa-arrow-right text-sm" />
        </button>
      </div>
    </main>
  );
}
