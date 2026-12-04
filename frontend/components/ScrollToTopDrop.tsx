'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

export default function ScrollToTopDrop() {
  const t = useTranslations('common');
  const [visible, setVisible] = useState(false);
  const btnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const onScroll = () => {
      const nextVisible = window.scrollY > 220;
      setVisible(nextVisible);
      if (!nextVisible && btnRef.current && document.activeElement === btnRef.current) {
        btnRef.current.blur();
      }
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const scrollToTop = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  };

  return (
    <button
      ref={btnRef}
      type="button"
      onClick={scrollToTop}
      aria-label={t('backToTop')}
      title={t('backToTop')}
      tabIndex={visible ? 0 : -1}
      className={`fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-4 sm:bottom-6 sm:right-6 z-40 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#0B2340]/90 hover:bg-[#087985] text-[#F7F8F5] border border-[#18B6D2]/45 shadow-[0_8px_22px_rgba(11,35,64,0.28)] backdrop-blur-md flex items-center justify-center cursor-pointer transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#18B6D2] focus-visible:ring-offset-2 active:scale-95 ${
        visible
          ? 'visible opacity-100 translate-y-0 pointer-events-auto'
          : 'invisible opacity-0 translate-y-2 pointer-events-none'
      }`}
    >
      <svg
        viewBox="0 0 24 24"
        width="20"
        height="20"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Minimal FloodMind raindrop outline */}
        <path
          d="M12 3.2C12 3.2 6.2 9.7 6.2 14.1C6.2 17.5 8.8 20.2 12 20.2C15.2 20.2 17.8 17.5 17.8 14.1C17.8 9.7 12 3.2 12 3.2Z"
          fill="#18B6D2"
          fillOpacity="0.22"
          stroke="#18B6D2"
          strokeWidth="1.65"
          strokeLinejoin="round"
        />
        {/* Upward arrow chevron inside the raindrop */}
        <path
          d="M9.4 14.5L12 11.9L14.6 14.5"
          stroke="#F7F8F5"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
