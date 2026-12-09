'use client';

import { useState } from 'react';
import { OFFICIAL_CONTACT_EMAIL, buildSupportMailto } from '@/lib/contact';
import type { FlowCopy } from './language';
import type { FlowLang } from './types';

interface FlowContactCardProps {
  lang: FlowLang;
  copy: FlowCopy;
  whatsappUrl?: string;
}

const DEFAULT_WHATSAPP_URL =
  process.env.NEXT_PUBLIC_WHATSAPP_URL?.trim() ||
  'https://wa.me/94112136136?text=Hello%20FloodMind%20Support';

export default function FlowContactCard({
  lang,
  copy,
  whatsappUrl = DEFAULT_WHATSAPP_URL,
}: FlowContactCardProps) {
  const [copiedToast, setCopiedToast] = useState(false);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(OFFICIAL_CONTACT_EMAIL);
      setCopiedToast(true);
      window.setTimeout(() => setCopiedToast(false), 2000);
    } catch {
      // Fallback copy for restricted clipboard contexts
      try {
        const ta = document.createElement('textarea');
        ta.value = OFFICIAL_CONTACT_EMAIL;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        setCopiedToast(true);
        window.setTimeout(() => setCopiedToast(false), 2000);
      } catch {
        /* ignore */
      }
    }
  };

  return (
    <div className="relative bg-white border border-[#D5E2EA] rounded-xl p-3 space-y-2 min-w-0">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h4 className="text-xs font-bold text-[#0F2A4A] leading-snug break-words">
          {copy.contactCardTitle}
        </h4>
        {copiedToast && (
          <span
            role="status"
            aria-live="polite"
            className="px-2 py-0.5 rounded-full bg-[#0F2A4A] text-white text-[11px] font-bold"
          >
            {copy.emailCopiedToast}
          </span>
        )}
      </div>

      {/* 1. Red Emergency Hotline 117 Button */}
      <a
        href="tel:117"
        className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#B42318] hover:bg-[#911B12] text-white text-xs font-semibold flex items-center justify-center gap-2 text-center leading-snug transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B42318] focus-visible:ring-offset-1"
      >
        <i className="fas fa-phone-volume text-xs shrink-0" aria-hidden="true" />
        <span className="break-words">{copy.callHotline117}</span>
      </a>

      {/* 2. Chat on WhatsApp Button */}
      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#D5E2EA] bg-[#F4F8FA] hover:bg-[#E8F1F5] text-[#0F2A4A] text-xs font-semibold flex items-center justify-center gap-2 text-center leading-snug transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A87]"
      >
        <i className="fab fa-whatsapp text-[#16653E] text-sm shrink-0" aria-hidden="true" />
        <span className="break-words">{copy.chatWhatsApp}</span>
      </a>

      {/* 3. Email Us Button + Separate Copy Icon Button */}
      <div className="flex items-stretch gap-2">
        <a
          href={buildSupportMailto(lang)}
          className="flex-1 min-w-0 min-h-[40px] px-3 py-2 rounded-lg border border-[#D5E2EA] bg-white hover:bg-[#F4F8FA] text-[#0F2A4A] text-xs font-semibold flex items-center justify-center gap-2 text-center leading-snug transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A87]"
        >
          <i className="fas fa-envelope text-[#0B7A87] text-xs shrink-0" aria-hidden="true" />
          <span className="break-words">{copy.emailUs}</span>
        </a>

        <button
          type="button"
          onClick={() => void handleCopyEmail()}
          aria-label={copy.copyEmailLabel}
          title={copy.copyEmailLabel}
          className="min-w-[40px] min-h-[40px] rounded-lg border border-[#D5E2EA] bg-white hover:bg-[#F4F8FA] text-[#0F2A4A] flex items-center justify-center transition cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B7A87]"
        >
          <i
            className={`fas ${copiedToast ? 'fa-check text-[#16653E]' : 'fa-copy text-[#506070]'} text-sm`}
            aria-hidden="true"
          />
        </button>
      </div>
    </div>
  );
}
