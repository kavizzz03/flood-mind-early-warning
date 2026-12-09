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
  fieldLabels?: [string, string, string];
  labelClass?: string;
  selectClass?: string;
  disabled?: boolean;
}

/** Cascading District -> Local Authority -> GN Zone selects, driven by the zone list. */
export default function ZoneSelects({
  locations, value, onChange, required, disabled,
  placeholders,
  fieldLabels,
  labelClass = 'block text-xs font-semibold text-[#374151] mb-1',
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

  const normalizedSelectClass = `${selectClass} min-w-0 max-w-full truncate`;

  const districtSelect = (
    <select className={normalizedSelectClass} required={required} disabled={disabled || !districts.length} value={value.district}
      aria-label={fieldLabels?.[0] ?? labels[0]}
      onChange={(e) => onChange({ district: e.target.value, local_authority: '', gn_zone: '' })}>
      <option value="">{labels[0]}</option>
      {districts.map((d) => <option key={d} value={d}>{getLocalizedDistrictName(d, locale)}</option>)}
    </select>
  );

  const authoritySelect = (
    <select className={normalizedSelectClass} required={required} disabled={disabled || !value.district} value={value.local_authority}
      aria-label={fieldLabels?.[1] ?? labels[1]}
      onChange={(e) => onChange({ ...value, local_authority: e.target.value, gn_zone: '' })}>
      <option value="">{labels[1]}</option>
      {authorities.map((a) => <option key={a} value={a}>{getLocalizedLocalAuthorityName(a, locale)}</option>)}
    </select>
  );

  const gnSelect = (
    <select className={normalizedSelectClass} required={required} disabled={disabled || !value.local_authority} value={value.gn_zone}
      aria-label={fieldLabels?.[2] ?? labels[2]}
      onChange={(e) => onChange({ ...value, gn_zone: e.target.value })}>
      <option value="">{labels[2]}</option>
      {gns.map((g) => <option key={g} value={g}>{getLocalizedGnZoneName(g, locale)}</option>)}
    </select>
  );

  if (fieldLabels) {
    return (
      <>
        <div className="min-w-0">
          <label className={labelClass}>{fieldLabels[0]}</label>
          {districtSelect}
        </div>
        <div className="min-w-0">
          <label className={labelClass}>{fieldLabels[1]}</label>
          {authoritySelect}
        </div>
        <div className="min-w-0">
          <label className={labelClass}>{fieldLabels[2]}</label>
          {gnSelect}
        </div>
      </>
    );
  }

  return (
    <>
      {districtSelect}
      {authoritySelect}
      {gnSelect}
    </>
  );
}
