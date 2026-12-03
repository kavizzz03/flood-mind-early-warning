'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';

export interface RiverConfig {
  id: string;
  name: string;
  stationCount: number;
  latitude: number;
  longitude: number;
  isActive: boolean;
}

export const RIVERS: RiverConfig[] = [
  { id: 'mahaweli', name: 'Mahaweli River', stationCount: 0, latitude: 7.2906, longitude: 80.6337, isActive: true },
  { id: 'kelani', name: 'Kelani River', stationCount: 7, latitude: 6.9481, longitude: 79.96, isActive: true },
  { id: 'kalu', name: 'Kalu River', stationCount: 0, latitude: 6.6828, longitude: 80.3992, isActive: true },
  { id: 'nilwala', name: 'Nilwala River', stationCount: 0, latitude: 5.9549, longitude: 80.555, isActive: true },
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

  const rivers = apiRivers ?? RIVERS;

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
