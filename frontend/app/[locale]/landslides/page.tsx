'use client';

import { Suspense } from 'react';
import { RiverProvider } from '@/components/RiverContext';
import { PageShellSkeleton } from '@/components/LazySection';
import LandslidesPageView from '@/components/LandslidesPageView';

export default function LandslidesPage() {
  return (
    <Suspense fallback={<PageShellSkeleton />}>
      <RiverProvider>
        <LandslidesPageView />
      </RiverProvider>
    </Suspense>
  );
}
