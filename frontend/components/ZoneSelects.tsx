'use client';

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
  placeholders = ['Select District', 'Select Local Authority', 'Select GN Zone'],
  selectClass = 'w-full bg-slate-900 border border-slate-800 rounded-lg px-3 min-h-[48px] h-12 text-base sm:text-xs text-slate-300 focus:outline-none',
}: Props) {
  const districts = uniq(locations.map((l) => l.district));
  const authorities = uniq(locations.filter((l) => l.district === value.district).map((l) => l.local_authority));
  const gns = uniq(locations.filter((l) => l.district === value.district && l.local_authority === value.local_authority).map((l) => l.gn_zone));

  return (
    <>
      <select className={selectClass} required={required} disabled={disabled || !districts.length} value={value.district}
        onChange={(e) => onChange({ district: e.target.value, local_authority: '', gn_zone: '' })}>
        <option value="">{placeholders[0]}</option>
        {districts.map((d) => <option key={d} value={d}>{d}</option>)}
      </select>
      <select className={selectClass} required={required} disabled={disabled || !value.district} value={value.local_authority}
        onChange={(e) => onChange({ ...value, local_authority: e.target.value, gn_zone: '' })}>
        <option value="">{placeholders[1]}</option>
        {authorities.map((a) => <option key={a} value={a}>{a}</option>)}
      </select>
      <select className={selectClass} required={required} disabled={disabled || !value.local_authority} value={value.gn_zone}
        onChange={(e) => onChange({ ...value, gn_zone: e.target.value })}>
        <option value="">{placeholders[2]}</option>
        {gns.map((g) => <option key={g} value={g}>{g}</option>)}
      </select>
    </>
  );
}
