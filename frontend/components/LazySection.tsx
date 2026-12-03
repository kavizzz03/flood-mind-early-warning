'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

interface Props {
  minHeight: number;
  className?: string;
  children: ReactNode;
}

export function LazyCardSkeleton({ minHeight, className = '' }: { minHeight: number; className?: string }) {
  return (
    <div
      className={`rounded-2xl bg-white border border-[#E6E1D6] p-5 flex flex-col justify-between animate-pulse ${className}`}
      style={{ minHeight }}
      aria-hidden="true"
    >
      <div className="space-y-3">
        <div className="h-4 w-52 rounded bg-[#E9E4D8]" />
        <div className="h-3 w-72 max-w-full rounded bg-[#F1EDE4]" />
      </div>
      <div className="mt-4 flex-1 rounded-xl bg-[#FAF8F4] border border-[#EFECE4]" />
    </div>
  );
}

export default function LazySection({ minHeight, className = '', children }: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(() => typeof window !== 'undefined' && typeof IntersectionObserver === 'undefined');

  useEffect(() => {
    if (visible) return;
    const el = hostRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [visible]);

  return (
    <div ref={hostRef} className={className} style={{ minHeight }}>
      {visible ? <div className="lazy-fade-in h-full">{children}</div> : <LazyCardSkeleton minHeight={minHeight} />}
    </div>
  );
}
