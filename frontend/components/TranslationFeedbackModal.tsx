'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { api } from '@/lib/api';

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function TranslationFeedbackModal({ open, onClose }: Props) {
  const locale = useLocale() as 'en' | 'si' | 'ta';
  const t = useTranslations('footer');
  const tSub = useTranslations('subscriber');
  const tAuth = useTranslations('auth');

  const [pageUrl, setPageUrl] = useState('');
  const [language, setLanguage] = useState<'en' | 'si' | 'ta'>(locale);
  const [originalText, setOriginalText] = useState('');
  const [suggestedText, setSuggestedText] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [bannerFading, setBannerFading] = useState(false);

  useEffect(() => {
    if (!open) return;
    // Reset form state each time the modal opens.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLanguage(locale);
    setStatus('idle');
    setBannerFading(false);
    if (typeof window !== 'undefined') {
      setPageUrl(window.location.href);
    }
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onEsc);
    return () => document.removeEventListener('keydown', onEsc);
  }, [open, locale, onClose]);

  // Automatically fade out and dismiss the feedback banner after success or error
  useEffect(() => {
    if (status === 'idle') return;
    // Restart the fade timers whenever a new status banner appears.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setBannerFading(false);
    const fadeTimer = window.setTimeout(() => {
      setBannerFading(true);
    }, 3200);
    const clearTimer = window.setTimeout(() => {
      setStatus('idle');
      setBannerFading(false);
    }, 3900);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(clearTimer);
    };
  }, [status]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setStatus('idle');
    try {
      await api.submitTranslationFeedback({
        page_url: pageUrl.trim() || window.location.href,
        language,
        original_text: originalText.trim(),
        suggested_text: suggestedText.trim(),
      });
      setStatus('success');
      setOriginalText('');
      setSuggestedText('');
    } catch {
      setStatus('error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4 bg-slate-900/45 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="translation-feedback-title"
        className="w-full max-w-md max-h-[88dvh] flex flex-col overflow-hidden rounded-2xl bg-white border border-[#E6E1D6] shadow-2xl text-[#111827]"
      >
        <div className="shrink-0 flex items-start justify-between gap-3 border-b border-[#EFECE4] px-5 py-4">
          <div>
            <h2 id="translation-feedback-title" className="text-base font-extrabold text-[#111827]">
              {t('feedbackTitle')}
            </h2>
            <p className="text-xs text-[#6B7280] mt-0.5">{t('feedbackSubtitle')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tAuth('closeModalAria')}
            className="w-9 h-9 rounded-full border border-[#DDD7C9] bg-[#FAF8F4] text-[#6B7280] hover:text-[#111827] flex items-center justify-center cursor-pointer shrink-0 text-lg"
          >
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-3.5 text-xs">
          {status === 'success' && (
            <div
              role="status"
              className={`p-3 rounded-xl bg-[#F0F7F4] border border-[#B7DEC9] text-[#14532D] font-medium transition-opacity duration-700 ease-out ${
                bannerFading ? 'opacity-0' : 'opacity-100'
              }`}
            >
              <i className="fas fa-check-circle mr-1.5" /> {t('feedbackSuccess')}
            </div>
          )}
          {status === 'error' && (
            <div
              role="alert"
              className={`p-3 rounded-xl bg-[#FDF2F2] border border-[#E5989B] text-[#7F1D1D] font-medium transition-opacity duration-700 ease-out ${
                bannerFading ? 'opacity-0' : 'opacity-100'
              }`}
            >
              <i className="fas fa-exclamation-circle mr-1.5" /> {t('feedbackError')}
            </div>
          )}

          <div>
            <label className="block font-semibold text-[#374151] mb-1">{t('feedbackPageUrl')}</label>
            <input
              type="text"
              value={pageUrl}
              onChange={(e) => setPageUrl(e.target.value)}
              maxLength={500}
              required
              className="w-full bg-[#FAF8F4] border border-[#D8D1C2] rounded-xl px-3 min-h-[42px] py-2 text-xs text-[#111827] focus:outline-none focus:border-[#0E5A64]"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#374151] mb-1">{t('feedbackLanguage')}</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as 'en' | 'si' | 'ta')}
              className="w-full bg-white border border-[#D8D1C2] rounded-xl px-3 min-h-[42px] py-2 text-xs text-[#111827] focus:outline-none focus:border-[#0E5A64]"
            >
              <option value="si">{tSub('langSi')}</option>
              <option value="ta">{tSub('langTa')}</option>
              <option value="en">{tSub('langEn')}</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-[#374151] mb-1">{t('feedbackOriginalText')}</label>
            <textarea
              rows={2}
              value={originalText}
              onChange={(e) => setOriginalText(e.target.value)}
              placeholder={t('feedbackOriginalPlaceholder')}
              maxLength={500}
              required
              className="w-full bg-white border border-[#D8D1C2] rounded-xl px-3 py-2 text-xs text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:border-[#0E5A64]"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#374151] mb-1">{t('feedbackSuggestedText')}</label>
            <textarea
              rows={2}
              value={suggestedText}
              onChange={(e) => setSuggestedText(e.target.value)}
              placeholder={t('feedbackSuggestedPlaceholder')}
              maxLength={500}
              required
              className="w-full bg-white border border-[#D8D1C2] rounded-xl px-3 py-2 text-xs text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:border-[#0E5A64]"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[44px] bg-[#0E5A64] hover:bg-[#0B4A53] disabled:opacity-60 text-white font-bold rounded-xl py-2.5 px-4 transition cursor-pointer"
          >
            {busy ? t('feedbackSubmitting') : t('feedbackSubmit')}
          </button>
        </form>
      </div>
    </div>
  );
}
