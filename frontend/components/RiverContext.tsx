'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import { useLocale } from 'next-intl';
import { usePathname, useRouter } from '@/i18n/navigation';
import { api } from '@/lib/api';
import { getLocalizedRiverName } from '@/i18n/format';

export interface RiverConfig {
  id: string;
  name: string;
  nameEn: string;
  nameSi?: string | null;
  nameTa?: string | null;
  stationCount: number;
  latitude: number;
  longitude: number;
  isActive: boolean;
}

export const RIVERS: RiverConfig[] = [
  { id: 'mahaweli', name: 'Mahaweli River', nameEn: 'Mahaweli River', nameSi: 'මහවැලි ගඟ', nameTa: 'மகாவலி கங்கை', stationCount: 0, latitude: 7.2906, longitude: 80.6337, isActive: true },
  { id: 'kelani', name: 'Kelani River', nameEn: 'Kelani River', nameSi: 'කැලණි ගඟ', nameTa: 'களனி கங்கை', stationCount: 7, latitude: 6.9481, longitude: 79.96, isActive: true },
  { id: 'kalu', name: 'Kalu River', nameEn: 'Kalu River', nameSi: 'කළු ගඟ', nameTa: 'களு கங்கை', stationCount: 0, latitude: 6.6828, longitude: 80.3992, isActive: true },
  { id: 'nilwala', name: 'Nilwala River', nameEn: 'Nilwala River', nameSi: 'නිල්වලා ගඟ', nameTa: 'நில்வளா கங்கை', stationCount: 0, latitude: 5.9549, longitude: 80.555, isActive: true },
];

const STORAGE_KEY = 'floodmind_selected_river';

interface RiverContextValue {
  rivers: RiverConfig[];
  selectedRiverId: string;
  activeRiver: RiverConfig;
  setSelectedRiverId: (id: string) => void;
}

const RiverContext = createContext<RiverContextValue | null>(null);

export function RiverProvider({
  onRiverChange,
  children,
}: {
  onRiverChange?: (nextId: string) => void;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const locale = useLocale();
  const urlRiver = (searchParams.get('river') || '').toLowerCase();

  const [apiRivers, setApiRivers] = useState<RiverConfig[] | null>(null);

  useEffect(() => {
    let active = true;
    api
      .rivers()
      .then((rows) => {
        if (!active || rows.length === 0) return;
        const merged = [...RIVERS];
        for (const r of rows) {
          const id = r.key.toLowerCase();
          const idx = merged.findIndex((item) => item.id === id);
          const entry: RiverConfig = {
            id,
            name: r.name,
            nameEn: r.name,
            nameSi: r.name_si || (idx >= 0 ? merged[idx].nameSi : null),
            nameTa: r.name_ta || (idx >= 0 ? merged[idx].nameTa : null),
            stationCount: idx >= 0 ? merged[idx].stationCount : 0,
            latitude: r.latitude,
            longitude: r.longitude,
            isActive: r.is_active,
          };
          if (idx >= 0) merged[idx] = entry;
          else merged.push(entry);
        }
        setApiRivers(merged);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const rivers = useMemo(() => {
    const base = apiRivers ?? RIVERS;
    return base.map((r) => ({
      ...r,
      name: getLocalizedRiverName(r.id, locale, r.nameEn, r.nameSi, r.nameTa),
    }));
  }, [apiRivers, locale]);

  const [storedRiverId, setStoredRiverId] = useState<string>(() => {
    if (urlRiver && RIVERS.some((r) => r.id === urlRiver)) return urlRiver;
    if (typeof window !== 'undefined') {
      const saved = (window.localStorage.getItem(STORAGE_KEY) || '').toLowerCase();
      if (saved && RIVERS.some((r) => r.id === saved)) return saved;
    }
    return 'kelani';
  });

  const selectedRiverId = useMemo(() => {
    if (urlRiver && rivers.some((r) => r.id === urlRiver)) return urlRiver;
    return storedRiverId;
  }, [rivers, storedRiverId, urlRiver]);

  useEffect(() => {
    if (typeof window !== 'undefined' && selectedRiverId) {
      window.localStorage.setItem(STORAGE_KEY, selectedRiverId);
    }
  }, [selectedRiverId]);

  const setSelectedRiverId = useCallback(
    (rawId: string) => {
      const nextId = rawId.toLowerCase();
      if (!nextId || nextId === selectedRiverId) return;
      setStoredRiverId(nextId);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(STORAGE_KEY, nextId);
      }
      onRiverChange?.(nextId);

      const params = new URLSearchParams(searchParams.toString());
      params.set('river', nextId);
      params.delete('station_id');
      const targetPath = pathname || '/dashboard';
      router.replace(`${targetPath}?${params.toString()}`, { scroll: false });
    },
    [onRiverChange, pathname, router, searchParams, selectedRiverId]
  );

  const activeRiver = useMemo(
    () => rivers.find((r) => r.id === selectedRiverId) ?? rivers[0],
    [rivers, selectedRiverId]
  );

  const value = useMemo(
    () => ({ rivers, selectedRiverId, activeRiver, setSelectedRiverId }),
    [rivers, selectedRiverId, activeRiver, setSelectedRiverId]
  );

  return <RiverContext.Provider value={value}>{children}</RiverContext.Provider>;
}

export function useRiver(): RiverContextValue {
  const ctx = useContext(RiverContext);
  if (!ctx) throw new Error('useRiver must be used inside RiverProvider');
  return ctx;
}
