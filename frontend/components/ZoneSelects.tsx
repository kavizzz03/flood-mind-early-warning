'use client';

import { useLocale, useTranslations } from 'next-intl';
import {
  getLocalizedDistrictName,
  getLocalizedGnZoneName,
  getLocalizedLocalAuthorityName,
} from '@/i18n/zones';
import type { Zone } from '@/lib/types';

export interface ZoneSelection { district: string; local_authority: string; gn_zone: string }

const uniq = (arr: string[]) => [...new Set(arr.filter(Boolean))];

interface Props {
  locations: Zone[];
  value: ZoneSelection;
  onChange: (v: ZoneSelection) => void;
  required?: boolean;
  placeholders?: [string, string, string];
  selectClass?: string;
  disabled?: boolean;
}

/** Cascading District -> Local Authority -> GN Zone selects, driven by the zone list. */
export default function ZoneSelects({
  locations, value, onChange, required, disabled,
  placeholders,
  selectClass = 'w-full bg-slate-900 border border-slate-800 rounded-lg px-3 min-h-[48px] py-2 text-base sm:text-xs text-slate-300 focus:outline-none',
}: Props) {
  const locale = useLocale();
  const t = useTranslations('stationTargeting');
  const labels: [string, string, string] = placeholders ?? [
    t('selectDistrict'),
    t('selectLocalAuthority'),
    t('selectGnZone'),
  ];

  const districts = uniq(locations.map((l) => l.district));
  const authorities = uniq(locations.filter((l) => l.district === value.district).map((l) => l.local_authority));
  const gns = uniq(locations.filter((l) => l.district === value.district && l.local_authority === value.local_authority).map((l) => l.gn_zone));

  return (
    <>
      <select className={selectClass} required={required} disabled={disabled || !districts.length} value={value.district}
        onChange={(e) => onChange({ district: e.target.value, local_authority: '', gn_zone: '' })}>
        <option value="">{labels[0]}</option>
        {districts.map((d) => <option key={d} value={d}>{getLocalizedDistrictName(d, locale)}</option>)}
      </select>
      <select className={selectClass} required={required} disabled={disabled || !value.district} value={value.local_authority}
        onChange={(e) => onChange({ ...value, local_authority: e.target.value, gn_zone: '' })}>
        <option value="">{labels[1]}</option>
        {authorities.map((a) => <option key={a} value={a}>{getLocalizedLocalAuthorityName(a, locale)}</option>)}
      </select>
      <select className={selectClass} required={required} disabled={disabled || !value.local_authority} value={value.gn_zone}
        onChange={(e) => onChange({ ...value, gn_zone: e.target.value })}>
        <option value="">{labels[2]}</option>
        {gns.map((g) => <option key={g} value={g}>{getLocalizedGnZoneName(g, locale)}</option>)}
      </select>
    </>
  );
}
