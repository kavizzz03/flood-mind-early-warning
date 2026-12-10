'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { Line } from 'react-chartjs-2';
import '@/lib/chart';
import { Link } from '@/i18n/navigation';
import { api } from '@/lib/api';
import heroRiverImg from '@/image/hero-river.jpg';
import WeatherAtmosphere from '@/components/WeatherAtmosphere';
import { KELANI_ZONES } from '@/lib/kelaniZones';
import type {
  AdminDirectoryUser,
  AdminProfile,
  AdminStats,
  MLSchedulerStatus,
  PredictionAccuracyReport,
  Profile,
  RiverInfo,
  StationInfo,
  WeatherProviderConfig,
  Zone,
} from '@/lib/types';
import ZoneSelects, { type ZoneSelection } from '@/components/ZoneSelects';
import TranslationFeedbackAdmin from '@/components/TranslationFeedbackAdmin';
import LandslideAdminPanel from '@/components/LandslideAdminPanel';
import DmcIngestionAdminPanel from '@/components/DmcIngestionAdminPanel';
import IoTConnectionPanel from '@/components/IoTConnectionPanel';
import GNZoneMap from '@/components/GNZoneMap';
import AdminHelpDesk, { PercyRobotIcon } from '@/components/AdminHelpDesk';
import MultiHazardOverviewMap, { type OverviewLandslideItem } from '@/components/MultiHazardOverviewMap';
import { FloodMindMark } from '@/components/FloodMindLogo';

type AdminTab = 'home' | 'overview' | 'ml' | 'dmc' | 'landslides' | 'iot' | 'rivers' | 'subscribers' | 'broadcast' | 'translations';
type Severity = 'normal' | 'warning' | 'critical';

const emptyZone: ZoneSelection = { district: '', local_authority: '', gn_zone: '' };

const SCHEDULER_OPTIONS = [
  { key: '1h', label: '1 Hour' },
  { key: '2h', label: '2 Hours' },
  { key: '4h', label: '4 Hours' },
  { key: '6h', label: '6 Hours' },
  { key: '1d', label: '1 Day' },
  { key: '2d', label: '2 Days' },
  { key: '1w', label: '1 Week' },
] as const;

const CORE_RIVERS: Array<{
  key: string;
  label: string;
  headerBg: string;
  iconBg: string;
  iconClass: string;
}> = [
  {
    key: 'kelani',
    label: 'Kelani River',
    headerBg: 'bg-sky-50/90 border-sky-200',
    iconBg: 'bg-blue-600 text-white',
    iconClass: 'fa-water',
  },
  {
    key: 'kalu',
    label: 'Kalu Ganga',
    headerBg: 'bg-emerald-50/90 border-emerald-200',
    iconBg: 'bg-emerald-600 text-white',
    iconClass: 'fa-water',
  },
  {
    key: 'nilwala',
    label: 'Nilwala Ganga',
    headerBg: 'bg-teal-50/90 border-teal-200',
    iconBg: 'bg-teal-600 text-white',
    iconClass: 'fa-water',
  },
  {
    key: 'mahaweli',
    label: 'Mahaweli River',
    headerBg: 'bg-indigo-50/80 border-indigo-200',
    iconBg: 'bg-indigo-600 text-white',
    iconClass: 'fa-water',
  },
  {
    key: 'gin',
    label: 'Gin Ganga',
    headerBg: 'bg-cyan-50/85 border-cyan-200',
    iconBg: 'bg-cyan-600 text-white',
    iconClass: 'fa-water',
  },
];

function getStationSeverity(station: StationInfo): Severity {
  const status = (station.alert_status || '').toUpperCase();
  if (status.includes('CRITICAL')) return 'critical';
  if (status.includes('MAJOR') || status.includes('MINOR') || status.includes('ALERT') || status.includes('WARN')) {
    return 'warning';
  }
  if (!status) {
    const level = parseFloat(station.current_water_level || '0');
    const crit = parseFloat(station.critical_flood_m || '999');
    const minor = parseFloat(station.minor_flood_m || '999');
    if (level >= crit) return 'critical';
    if (level >= minor) return 'warning';
  }
  return 'normal';
}

function MiniWaveSparkline({ severity }: { severity: Severity }) {
  const stroke =
    severity === 'critical' ? '#DC2626' : severity === 'warning' ? '#D97706' : '#0284C7';
  const fill =
    severity === 'critical'
      ? 'rgba(220, 38, 38, 0.12)'
      : severity === 'warning'
      ? 'rgba(217, 119, 6, 0.12)'
      : 'rgba(2, 132, 199, 0.12)';

  return (
    <svg viewBox="0 0 96 28" className="w-24 h-7 shrink-0" aria-hidden="true">
      <path
        d="M2 18 C 14 10, 24 22, 36 14 C 48 6, 58 20, 70 13 C 80 7, 88 15, 94 12 L 94 26 L 2 26 Z"
        fill={fill}
      />
      <path
        d="M2 18 C 14 10, 24 22, 36 14 C 48 6, 58 20, 70 13 C 80 7, 88 15, 94 12"
        fill="none"
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function PaginationBar({
  page,
  totalItems,
  pageSize,
  onPageChange,
}: {
  page: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (nextPage: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = Math.min(totalItems, safePage * pageSize);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 text-xs text-slate-600">
      <span>
        Showing <strong className="text-[#0F294A]">{start}–{end}</strong> of{' '}
        <strong className="text-[#0F294A]">{totalItems}</strong>
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition"
        >
          Previous
        </button>
        <span className="px-2.5 py-1 font-mono text-[11px] font-semibold text-[#0F294A]">
          Page {safePage} / {totalPages}
        </span>
        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition"
        >
          Next
        </button>
      </div>
    </div>
  );
}

type BootStepId = 'session' | 'firebase' | 'basins' | 'ml' | 'pipelines';
type BootStepStatus = 'pending' | 'active' | 'done' | 'error';

const ADMIN_BOOT_TASKS: Array<{
  id: BootStepId;
  title: string;
  detail: string;
  icon: string;
}> = [
  {
    id: 'session',
    title: 'Checking Administrator Session',
    detail: 'Verifying signed session cookie & 6-hour security policy',
    icon: 'fa-shield-halved',
  },
  {
    id: 'firebase',
    title: 'Connecting to Firebase Firestore',
    detail: 'Establishing live database link, subscriber & mailer status',
    icon: 'fa-database',
  },
  {
    id: 'basins',
    title: 'Syncing 4 River Basins & 21 Stations',
    detail: 'Loading Kelani, Kalu, Nilwala & Mahaweli telemetry feeds',
    icon: 'fa-water',
  },
  {
    id: 'ml',
    title: 'Loading Hydrological ML Engine',
    detail: 'Syncing 84 basin-routed XGBoost models & accuracy metrics',
    icon: 'fa-microchip',
  },
  {
    id: 'pipelines',
    title: 'Initializing DMC & NBRO Pipelines',
    detail: 'Connecting river PDF ingestion, landslide warnings & Percy AI',
    icon: 'fa-tower-broadcast',
  },
];

const INITIAL_BOOT_STEPS: Record<BootStepId, BootStepStatus> = {
  session: 'active',
  firebase: 'pending',
  basins: 'pending',
  ml: 'pending',
  pipelines: 'pending',
};

export default function AdminPortalPage() {
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [sessionExpiresAt, setSessionExpiresAt] = useState<number | null>(null);
  const [sessionRemaining, setSessionRemaining] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [bootSteps, setBootSteps] = useState<Record<BootStepId, BootStepStatus>>(INITIAL_BOOT_STEPS);
  const [refreshing, setRefreshing] = useState(false);
  const [authError, setAuthError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [tab, setTab] = useState<AdminTab>('home');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [rivers, setRivers] = useState<RiverInfo[]>([]);
  const [stations, setStations] = useState<StationInfo[]>([]);
  const [subscribers, setSubscribers] = useState<Profile[]>([]);
  const [directoryUsers, setDirectoryUsers] = useState<AdminDirectoryUser[]>([]);
  const [locations, setLocations] = useState<Zone[]>([]);
  const [scheduler, setScheduler] = useState<MLSchedulerStatus | null>(null);
  const [accuracyReport, setAccuracyReport] = useState<PredictionAccuracyReport | null>(null);
  const [slClock, setSlClock] = useState('');

  // Telemetry filters & view state
  const [riverFilter, setRiverFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [collapsedRivers, setCollapsedRivers] = useState<Record<string, boolean>>({});

  // ML Runner & Scheduler form state
  const [mlRunRiver, setMlRunRiver] = useState('all');
  const [mlRunLandslide, setMlRunLandslide] = useState(true);
  const [mlSendAlertEmails, setMlSendAlertEmails] = useState(false);
  const [mlAlertEmailScope, setMlAlertEmailScope] = useState<'all' | 'selected'>('all');
  const [mlAlertEmailRivers, setMlAlertEmailRivers] = useState<string[]>(['kelani', 'kalu', 'nilwala', 'mahaweli']);
  const [mlRunning, setMlRunning] = useState(false);
  const [schedEnabled, setSchedEnabled] = useState(false);
  const [schedInterval, setSchedInterval] = useState('6h');
  const [schedRiver, setSchedRiver] = useState('all');
  const [schedLandslide, setSchedLandslide] = useState(true);
  const [schedSendAlertEmails, setSchedSendAlertEmails] = useState(false);
  const [schedAlertEmailScope, setSchedAlertEmailScope] = useState<'all' | 'selected'>('all');
  const [schedAlertEmailRivers, setSchedAlertEmailRivers] = useState<string[]>(['kelani', 'kalu', 'nilwala', 'mahaweli']);
  const [schedSaving, setSchedSaving] = useState(false);
  const [accRiverFilter, setAccRiverFilter] = useState('all');
  const [chartRiverFilter, setChartRiverFilter] = useState('kelani');
  const [showAllAccuracyRows, setShowAllAccuracyRows] = useState(false);

  const [search, setSearch] = useState('');
  const [subSourceFilter, setSubSourceFilter] = useState<'all' | 'firestore_all' | 'both' | 'firestore' | 'firebase_auth'>('all');
  const [subRiverFilter, setSubRiverFilter] = useState<string>('all');
  const [subDistrictFilter, setSubDistrictFilter] = useState<string>('');
  const [subLangFilter, setSubLangFilter] = useState<'all' | 'en' | 'si' | 'ta'>('all');
  const [subStatusFilter, setSubStatusFilter] = useState<'all' | 'active' | 'disabled' | 'verified' | 'unverified'>('all');
  const [subPage, setSubPage] = useState(1);
  const [notice, setNotice] = useState<{ text: string; ok: boolean } | null>(null);

  // Add/Edit Unified Directory User (Firestore + Firebase Auth) state
  const [editingUser, setEditingUser] = useState<AdminDirectoryUser | null>(null);
  const [formTarget, setFormTarget] = useState<'both' | 'firestore' | 'firebase_auth'>('both');
  const [formPhone, setFormPhone] = useState('');
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formLanguage, setFormLanguage] = useState<'en' | 'si' | 'ta'>('en');
  const [formRiver, setFormRiver] = useState<string>('');
  const [formZone, setFormZone] = useState<ZoneSelection>(emptyZone);
  const [formDisabled, setFormDisabled] = useState(false);
  const [formEmailVerified, setFormEmailVerified] = useState(false);
  const [subSaving, setSubSaving] = useState(false);

  // Broadcast & Alert Mail state
  const [bcDistrict, setBcDistrict] = useState('');
  const [bcSubject, setBcSubject] = useState('Official FloodMind Automated Flood Early Warning Advisory');
  const [bcBody, setBcBody] = useState('');
  const [sending, setSending] = useState(false);
  const [testingMail, setTestingMail] = useState(false);
  const [dispatchingAlerts, setDispatchingAlerts] = useState(false);
  const [mailStatus, setMailStatus] = useState<{
    smtp_configured: boolean;
    mail_transport?: string;
    smtp_host: string;
    smtp_port: number;
    smtp_user_masked: string;
    smtp_from_email: string;
    admin_email: string;
    active_alert_stations: number;
    alert_station_names: string[];
    affected_subscribers: number;
  } | null>(null);
  const [mailRecipients, setMailRecipients] = useState<
    Array<{
      email: string;
      name: string;
      phone_number: string;
      river_key: string;
      district: string;
      local_authority: string;
      gn_zone: string;
      language: string;
      source: 'both' | 'firestore' | 'firebase_auth';
      uid: string;
      email_verified: boolean;
      disabled: boolean;
      providers: string[];
    }>
  >([]);
  const [mailSearch, setMailSearch] = useState('');
  const [weatherConfig, setWeatherConfig] = useState<WeatherProviderConfig | null>(null);
  const [weatherSaving, setWeatherSaving] = useState(false);
  const [landslideOverview, setLandslideOverview] = useState<{
    total: number;
    latestRed: number;
    latestAmber: number;
    latestYellow: number;
    items: OverviewLandslideItem[];
  }>({ total: 0, latestRed: 0, latestAmber: 0, latestYellow: 0, items: [] });
  const [dmcOverviewStatus, setDmcOverviewStatus] = useState<{
    status?: string;
    ingested_at?: string;
    total_ingested?: number;
    report_datetime?: string;
  } | null>(null);
  const [mailSourceFilter, setMailSourceFilter] = useState<'all' | 'firestore' | 'firebase_auth' | 'both'>('all');
  const [mailRiverFilter, setMailRiverFilter] = useState('');
  const [mailDistrictFilter, setMailDistrictFilter] = useState('');
  const [mailAuthorityFilter, setMailAuthorityFilter] = useState('');
  const [mailGnFilter, setMailGnFilter] = useState('');
  const [selectedMailEmails, setSelectedMailEmails] = useState<string[]>([]);
  const [extraEmailsInput, setExtraEmailsInput] = useState('');
  const [mailPopupOpen, setMailPopupOpen] = useState(false);
  const [authActionBusy, setAuthActionBusy] = useState<string | null>(null);

  // Rivers Management state
  const [riversSubTab, setRiversSubTab] = useState<'rivers' | 'stations' | 'zones' | 'districts'>('rivers');
  const [selectedRiverKey, setSelectedRiverKey] = useState('kelani');
  const [riverSearch, setRiverSearch] = useState('');
  const [stationSearch, setStationSearch] = useState('');
  const [riverFormMode, setRiverFormMode] = useState<'station' | 'river'>('station');
  const [newStationName, setNewStationName] = useState('');
  const [newStationCode, setNewStationCode] = useState('');
  const [newStationDistrict, setNewStationDistrict] = useState('');
  const [newStationZone, setNewStationZone] = useState('');
  const [stationsPage, setStationsPage] = useState(1);
  const [zonesPage, setZonesPage] = useState(1);
  const [stationsListSearch, setStationsListSearch] = useState('');
  const [zonesSearch, setZonesSearch] = useState('');
  const [zonesRiverFilter, setZonesRiverFilter] = useState('all');
  const [zonesDistrictFilter, setZonesDistrictFilter] = useState('');
  const [zonesAuthorityFilter, setZonesAuthorityFilter] = useState('');
  const [selectedGnZone, setSelectedGnZone] = useState<Zone | null>(null);

  // New River state
  const [rvKey, setRvKey] = useState('');
  const [rvName, setRvName] = useState('');
  const [rvNameSi, setRvNameSi] = useState('');
  const [rvNameTa, setRvNameTa] = useState('');
  const [rvLat, setRvLat] = useState('6.9481');
  const [rvLon, setRvLon] = useState('79.9600');

  const refreshAdminData = useCallback(
    async (onStepUpdate?: (step: BootStepId, status: BootStepStatus) => void) => {
      setRefreshing(true);
      try {
        onStepUpdate?.('firebase', 'active');
        onStepUpdate?.('basins', 'active');
        onStepUpdate?.('ml', 'active');
        onStepUpdate?.('pipelines', 'active');

        const firebaseGroup = Promise.all([
          api.adminStats(),
          api.adminSubscribers(),
          api.adminMailStatus().catch(() => null),
          api.adminMailRecipients().catch(() => []),
          api.adminUsersDirectory().catch(() => []),
        ]).then((res) => {
          onStepUpdate?.('firebase', 'done');
          return res;
        });

        const basinsGroup = Promise.all([
          api.rivers(),
          api.stations(),
          api.locations().catch(() => KELANI_ZONES),
        ]).then((res) => {
          onStepUpdate?.('basins', 'done');
          return res;
        });

        const mlGroup = Promise.all([
          api.adminGetScheduler(),
          api.predictionAccuracy('all'),
          api.adminGetWeatherProvider().catch(() => null),
        ]).then((res) => {
          onStepUpdate?.('ml', 'done');
          return res;
        });

        const pipelinesGroup = Promise.all([
          api.adminListLandslides({ page: 1, page_size: 25 }).catch(() => ({ total: 0, items: [] })),
          fetch('/api/admin/ingest-dmc/status', { cache: 'no-store', credentials: 'include' })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
        ]).then((res) => {
          onStepUpdate?.('pipelines', 'done');
          return res;
        });

        const [[st, subs, mStatus, mRecs, dirUsers], [rvs, sta, locs], [sched, acc, wCfg], [lsRes, dmcRes]] =
          await Promise.all([firebaseGroup, basinsGroup, mlGroup, pipelinesGroup]);
        setStats(st);
        setRivers(rvs);
        setStations(sta);
        setSubscribers(subs);
        if (Array.isArray(dirUsers) && dirUsers.length > 0) {
          setDirectoryUsers(dirUsers);
        } else {
          setDirectoryUsers(
            subs.map((s) => ({
              id: `fs:${s.phone_number}`,
              source: 'firestore' as const,
              uid: '',
              phone_number: s.phone_number,
              full_name: s.full_name,
              email: s.email,
              address: s.address,
              river_key: s.river_key || 'kelani',
              district: s.district,
              local_authority: s.local_authority,
              gn_zone: s.gn_zone,
              language: s.language || 'en',
              auth_provider: s.auth_provider || 'password',
              providers: [s.auth_provider || 'password'],
              email_verified: false,
              disabled: false,
              created_at: s.created_at || '',
              updated_at: s.updated_at || '',
              last_sign_in_at: '',
            })),
          );
        }
        setLocations(locs.length > 0 ? locs : KELANI_ZONES);
        setScheduler(sched);
        setSchedEnabled(sched.enabled);
        setSchedInterval(sched.interval_key);
        setSchedRiver(sched.river_key || 'all');
        setSchedLandslide(sched.include_landslide_sync ?? true);
        setSchedSendAlertEmails(Boolean(sched.auto_send_alert_emails));
        setSchedAlertEmailScope(sched.alert_email_scope === 'selected' ? 'selected' : 'all');
        if (Array.isArray(sched.alert_email_rivers) && sched.alert_email_rivers.length > 0) {
          setSchedAlertEmailRivers(sched.alert_email_rivers);
        }
        setAccuracyReport(acc);
        setMailStatus(mStatus);
        setMailRecipients(mRecs);
        setWeatherConfig(wCfg);
        const rawLsItems = Array.isArray(lsRes?.items) ? (lsRes.items as Array<Record<string, unknown>>) : [];
        const latestReport = rawLsItems[0] || null;
        const flattenedLandslides: OverviewLandslideItem[] = [];
        if (latestReport && typeof latestReport === 'object') {
          const abl = (latestReport.alerts_by_level || {}) as Record<string, Array<Record<string, unknown>>>;
          const pushEntries = (arr: Array<Record<string, unknown>> | undefined, lvl: 1 | 2 | 3, label: string) => {
            for (const entry of arr || []) {
              if (entry?.district) {
                flattenedLandslides.push({
                  district: String(entry.district),
                  ds_division: String(entry.dsd || ''),
                  level: lvl,
                  risk_label: label,
                  issued_at: String(latestReport.published_iso || ''),
                });
              }
            }
          };
          pushEntries(abl.level_3_red, 3, 'L3 – High Risk');
          pushEntries(abl.level_2_amber, 2, 'L2 – Moderate Risk');
          pushEntries(abl.level_1_yellow, 1, 'L1 – Watch');
        }
        const lsSummaryObj = (lsRes as { summary?: { latest_red?: number; latest_amber?: number; latest_yellow?: number } })?.summary;
        setLandslideOverview({
          total: Number(lsRes?.total || 0),
          latestRed: Number(lsSummaryObj?.latest_red || 0),
          latestAmber: Number(lsSummaryObj?.latest_amber || 0),
          latestYellow: Number(lsSummaryObj?.latest_yellow || 0),
          items: flattenedLandslides,
        });
        setDmcOverviewStatus(dmcRes);
      } finally {
        setRefreshing(false);
      }
    },
    [],
  );

  useEffect(() => {
    const tick = () => {
      setSlClock(
        new Date().toLocaleString('en-CA', {
          timeZone: 'Asia/Colombo',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        }),
      );
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const updateBootStep = (step: BootStepId, status: BootStepStatus) => {
      setBootSteps((prev) => ({ ...prev, [step]: status }));
    };

    setBootSteps(INITIAL_BOOT_STEPS);
    api
      .adminMe()
      .then(async (r) => {
        updateBootStep('session', 'done');
        setAdmin(r.admin);
        if (r.admin) {
          const expMs = r.session_expires_at
            ? r.session_expires_at * 1000
            : Date.now() + (r.session_max_age_seconds ?? 21600) * 1000;
          setSessionExpiresAt(expMs);
          await refreshAdminData(updateBootStep);
        } else {
          setSessionExpiresAt(null);
        }
      })
      .catch(() => {
        updateBootStep('session', 'error');
        setAuthError('Cannot reach the Python FastAPI backend on port 8000.');
      })
      .finally(() => setLoading(false));
  }, [refreshAdminData]);

  // Automatic 6-hour administrator session expiration & countdown
  useEffect(() => {
    if (!admin || !sessionExpiresAt) {
      setSessionRemaining('');
      return;
    }

    const expireSession = () => {
      api.adminLogout().catch(() => {});
      setAdmin(null);
      setSessionExpiresAt(null);
      setSessionRemaining('');
      setAuthError('Your administrator session automatically expired after 6 hours. Please sign in again.');
    };

    const checkExpiry = () => {
      const remMs = sessionExpiresAt - Date.now();
      if (remMs <= 0) {
        expireSession();
        return;
      }
      const totalMins = Math.ceil(remMs / 60000);
      const hrs = Math.floor(totalMins / 60);
      const mins = totalMins % 60;
      setSessionRemaining(hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`);
    };

    checkExpiry();
    const timer = setInterval(checkExpiry, 15000);
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        checkExpiry();
      }
    };
    document.addEventListener('visibilitychange', onFocusOrVisible);
    window.addEventListener('focus', checkExpiry);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      window.removeEventListener('focus', checkExpiry);
    };
  }, [admin, sessionExpiresAt]);

  // Group stations by river basin (Kelani, Kalu, Mahaweli, Gin Ganga + any extra rivers)
  const riverGroups = useMemo(() => {
    const coreMap = new Map(CORE_RIVERS.map((r) => [r.key, r]));
    const orderedKeys: string[] = CORE_RIVERS.map((r) => r.key);

    for (const r of rivers) {
      const k = r.key.toLowerCase();
      if (!orderedKeys.includes(k)) orderedKeys.push(k);
    }
    for (const s of stations) {
      const k = (s.river_key || 'kelani').toLowerCase();
      if (!orderedKeys.includes(k)) orderedKeys.push(k);
    }

    return orderedKeys.map((key) => {
      const meta = coreMap.get(key);
      const riverObj = rivers.find((r) => r.key.toLowerCase() === key);
      const label = meta?.label || riverObj?.name || key.charAt(0).toUpperCase() + key.slice(1);
      const groupStations = stations.filter((s) => (s.river_key || 'kelani').toLowerCase() === key);

      let normalCount = 0;
      let warningCount = 0;
      let criticalCount = 0;
      for (const st of groupStations) {
        const sev = getStationSeverity(st);
        if (sev === 'critical') criticalCount += 1;
        else if (sev === 'warning') warningCount += 1;
        else normalCount += 1;
      }

      return {
        key,
        label,
        headerBg: meta?.headerBg || 'bg-slate-50 border-slate-200',
        iconBg: meta?.iconBg || 'bg-blue-600 text-white',
        stations: groupStations,
        normalCount,
        warningCount,
        criticalCount,
      };
    });
  }, [rivers, stations]);

  const visibleRiverGroups = useMemo(() => {
    if (riverFilter === 'all') return riverGroups;
    return riverGroups.filter((g) => g.key === riverFilter);
  }, [riverGroups, riverFilter]);

  const isRiverCollapsed = (key: string, count: number) => {
    if (key in collapsedRivers) return collapsedRivers[key];
    return count === 0;
  };

  const toggleRiverCollapse = (key: string, count: number) => {
    setCollapsedRivers((prev) => ({
      ...prev,
      [key]: !(key in prev ? prev[key] : count === 0),
    }));
  };

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAuthError('');
    const fd = new FormData(e.currentTarget);
    const username = String(fd.get('username') || '');
    const password = String(fd.get('password') || '');
    try {
      const res = await api.adminLogin(username, password);
      if (res.success && res.admin) {
        setAdmin(res.admin);
        const expMs = res.session_expires_at
          ? res.session_expires_at * 1000
          : Date.now() + (res.session_max_age_seconds ?? 21600) * 1000;
        setSessionExpiresAt(expMs);
        setBootSteps({
          session: 'done',
          firebase: 'active',
          basins: 'pending',
          ml: 'pending',
          pipelines: 'pending',
        });
        setLoading(true);
        try {
          await refreshAdminData((step, status) => {
            setBootSteps((prev) => ({ ...prev, [step]: status }));
          });
        } finally {
          setLoading(false);
        }
      } else {
        setAuthError(res.message || 'Authentication failed.');
      }
    } catch {
      setAuthError('Python backend unreachable (port 8000).');
    }
  };

  const handleLogout = async () => {
    await api.adminLogout();
    setAdmin(null);
    setSessionExpiresAt(null);
    setSessionRemaining('');
  };

  const resetSubForm = () => {
    setEditingUser(null);
    setFormTarget('both');
    setFormPhone('');
    setFormName('');
    setFormEmail('');
    setFormAddress('');
    setFormPassword('');
    setFormLanguage('en');
    setFormRiver('');
    setFormZone(emptyZone);
    setFormDisabled(false);
    setFormEmailVerified(false);
  };

  const startEditDirectoryUser = (u: AdminDirectoryUser) => {
    setEditingUser(u);
    setFormTarget(u.source);
    setFormPhone(u.phone_number || '');
    setFormName(u.full_name || '');
    setFormEmail(u.email || '');
    setFormAddress(u.address || '');
    setFormPassword('');
    const lang = u.language === 'si' || u.language === 'ta' ? u.language : 'en';
    setFormLanguage(lang);
    setFormRiver(u.river_key || '');
    setFormZone({
      district: u.district || '',
      local_authority: u.local_authority || '',
      gn_zone: u.gn_zone || '',
    });
    setFormDisabled(Boolean(u.disabled));
    setFormEmailVerified(Boolean(u.email_verified));
    setTab('subscribers');
  };

  const saveDirectoryUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setSubSaving(true);
    try {
      const payload = {
        target: editingUser
          ? editingUser.source === 'firebase_auth' && formPhone.trim() && formZone.gn_zone
            ? ('both' as const)
            : formTarget
          : formTarget,
        uid: editingUser?.uid || '',
        phone_number: formPhone.trim(),
        original_phone_number: editingUser?.phone_number || '',
        full_name: formName.trim(),
        email: formEmail.trim(),
        address: formAddress.trim(),
        river_key: formRiver,
        district: formZone.district,
        local_authority: formZone.local_authority,
        gn_zone: formZone.gn_zone,
        language: formLanguage,
        password: formPassword,
        disabled: editingUser?.uid ? formDisabled : undefined,
        email_verified: editingUser?.uid || formTarget !== 'firestore' ? formEmailVerified : undefined,
      };
      const res = editingUser
        ? await api.adminUpdateDirectoryUser(payload)
        : await api.adminCreateDirectoryUser(payload);
      setNotice({ text: res.message, ok: res.success });
      if (res.success) {
        resetSubForm();
        await refreshAdminData();
      }
    } catch (err) {
      setNotice({
        text: err instanceof Error ? err.message : 'Unable to save user record.',
        ok: false,
      });
    } finally {
      setSubSaving(false);
    }
  };

  const toggleDirectoryUserDisabled = async (u: AdminDirectoryUser) => {
    if (!u.uid) return;
    setNotice(null);
    try {
      const res = await api.adminUpdateDirectoryUser({
        target: u.source,
        uid: u.uid,
        original_phone_number: u.phone_number,
        phone_number: u.phone_number,
        full_name: u.full_name,
        email: u.email,
        address: u.address,
        river_key: u.river_key,
        district: u.district,
        local_authority: u.local_authority,
        gn_zone: u.gn_zone,
        language: u.language || 'en',
        disabled: !u.disabled,
      });
      setNotice({ text: res.message, ok: res.success });
      await refreshAdminData();
    } catch (err) {
      setNotice({ text: err instanceof Error ? err.message : 'Status toggle failed.', ok: false });
    }
  };

  const removeDirectoryUser = async (u: AdminDirectoryUser) => {
    const scopeLabel =
      u.source === 'both'
        ? 'BOTH Firestore and Firebase Authentication'
        : u.source === 'firebase_auth'
          ? 'Firebase Authentication'
          : 'Firestore';
    if (!confirm(`Delete "${u.full_name || u.email || u.phone_number}" from ${scopeLabel}?`)) return;
    setNotice(null);
    try {
      const res = await api.adminDeleteDirectoryUser({
        phone_number: u.phone_number,
        uid: u.uid,
        scope: u.source,
      });
      setNotice({ text: res.message, ok: res.success });
      if (editingUser?.id === u.id) resetSubForm();
      await refreshAdminData();
    } catch (err) {
      setNotice({ text: err instanceof Error ? err.message : 'Delete failed.', ok: false });
    }
  };

  const filteredMailRecipients = useMemo(() => {
    const q = mailSearch.trim().toLowerCase();
    return mailRecipients.filter((r) => {
      if (mailSourceFilter !== 'all') {
        if (mailSourceFilter === 'firestore' && r.source === 'firebase_auth') return false;
        if (mailSourceFilter === 'firebase_auth' && r.source === 'firestore') return false;
        if (mailSourceFilter === 'both' && r.source !== 'both') return false;
      }
      if (mailRiverFilter && r.river_key !== mailRiverFilter) return false;
      if (mailDistrictFilter && r.district !== mailDistrictFilter) return false;
      if (mailAuthorityFilter && r.local_authority !== mailAuthorityFilter) return false;
      if (mailGnFilter && r.gn_zone !== mailGnFilter) return false;
      if (q) {
        const hay = `${r.name} ${r.email} ${r.phone_number} ${r.district} ${r.local_authority} ${r.gn_zone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [mailRecipients, mailSearch, mailSourceFilter, mailRiverFilter, mailDistrictFilter, mailAuthorityFilter, mailGnFilter]);

  const parsedExtraEmails = useMemo(
    () =>
      extraEmailsInput
        .split(/[\s,;]+/)
        .map((e) => e.trim())
        .filter((e) => e.includes('@')),
    [extraEmailsInput],
  );

  const toggleMailEmail = (email: string) => {
    setSelectedMailEmails((prev) =>
      prev.includes(email) ? prev.filter((x) => x !== email) : [...prev, email],
    );
  };

  const applyQuickTemplate = (kind: 'alert' | 'evac' | 'clear' | 'auth') => {
    if (kind === 'alert') {
      setBcSubject('Official FloodMind Early Warning: Rising River Level Advisory');
      setBcBody(
        'Dear Resident,\n\nWater levels in monitored river basins are rising. Please stay vigilant along low-lying roads, riverbanks, and culverts, and monitor official Disaster Management Centre updates.\n\nEmergency Hotline: 117',
      );
    } else if (kind === 'evac') {
      setBcSubject('Official FloodMind Urgent Evacuation & Safety Notice');
      setBcBody(
        'URGENT SAFETY NOTICE:\n\nDue to elevated flood risk in your area, please prepare to move family members, essential documents, and valuables to higher ground or designated safety centers immediately.\n\nEmergency Hotline: 117',
      );
    } else if (kind === 'clear') {
      setBcSubject('Official FloodMind All-Clear & Receding Water Update');
      setBcBody(
        'Dear Resident,\n\nRiver water levels in your monitored zone are receding toward normal thresholds. Continue to exercise caution around saturated embankments and damaged roads.\n\nEmergency Hotline: 117',
      );
    } else {
      setBcSubject('FloodMind Official Account & Early Warning Verification');
      setBcBody(
        'Dear User,\n\nYour FloodMind Early Warning account is active. Please ensure your district, local authority, and Grama Niladhari (GN) zone are up to date to receive accurate localized flood alerts.\n\nEmergency Hotline: 117',
      );
    }
  };

  const handleAuthMailAction = async (
    emailOrUid: string,
    action: 'send_verification' | 'send_password_reset' | 'enable_user' | 'disable_user',
  ) => {
    setAuthActionBusy(`${emailOrUid}:${action}`);
    try {
      const res = await api.adminAuthMailAction(emailOrUid, action);
      setNotice({
        text: res.message || res.last_error || `Action ${action} completed.`,
        ok: Boolean(res.success),
      });
      if (action === 'enable_user' || action === 'disable_user') {
        await refreshAdminData();
      }
    } catch (err) {
      setNotice({ text: err instanceof Error ? err.message : 'Auth mail action failed.', ok: false });
    } finally {
      setAuthActionBusy(null);
    }
  };

  const sendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    const byEmail = new Map<string, { email: string; name: string; language?: string }>();
    if (selectedMailEmails.length > 0 || parsedExtraEmails.length > 0) {
      for (const em of selectedMailEmails) {
        const rec = mailRecipients.find((r) => r.email.toLowerCase() === em.toLowerCase());
        byEmail.set(em.toLowerCase(), {
          email: em,
          name: rec?.name || 'Subscriber',
          language: rec?.language || 'en',
        });
      }
      for (const em of parsedExtraEmails) {
        if (!byEmail.has(em.toLowerCase())) {
          byEmail.set(em.toLowerCase(), { email: em, name: 'Recipient', language: 'en' });
        }
      }
    } else {
      for (const s of subscribers) {
        if (!bcDistrict || s.district === bcDistrict) {
          byEmail.set(s.email.toLowerCase(), {
            email: s.email,
            name: s.full_name,
            language: s.language || 'en',
          });
        }
      }
    }
    const targets = Array.from(byEmail.values());
    if (!targets.length) {
      setNotice({ text: 'Select at least one recipient or district filter.', ok: false });
      return;
    }
    setSending(true);
    try {
      const res = await api.adminBroadcast(targets, bcSubject, bcBody);
      if (res.success) {
        setNotice({ text: `Official email sent to ${res.sent} recipient(s).`, ok: true });
        setBcBody('');
        setMailPopupOpen(false);
      } else {
        setNotice({ text: res.message || res.last_error || 'Broadcast failed.', ok: false });
      }
    } catch (err) {
      setNotice({ text: err instanceof Error ? err.message : 'Broadcast request failed.', ok: false });
    } finally {
      setSending(false);
    }
  };

  const sendTestMail = async () => {
    setTestingMail(true);
    try {
      const res = await api.adminMailTest();
      setNotice({
        text: res.success
          ? `Test email delivered to ${mailStatus?.admin_email || 'admin email'}.`
          : res.message || res.last_error || 'Test email failed.',
        ok: Boolean(res.success),
      });
    } catch (err) {
      setNotice({ text: err instanceof Error ? err.message : 'Test email failed.', ok: false });
    } finally {
      setTestingMail(false);
    }
  };

  const dispatchActiveAlerts = async () => {
    setDispatchingAlerts(true);
    try {
      const res = await api.adminDispatchAlerts();
      setNotice({
        text: res.success
          ? res.message ||
            `Flood alerts dispatched to ${res.sent ?? 0} recipient(s) across ${res.alert_stations ?? 0} alerted station(s).`
          : res.message || res.last_error || 'Flood alert dispatch failed.',
        ok: Boolean(res.success),
      });
    } catch (err) {
      setNotice({ text: err instanceof Error ? err.message : 'Flood alert dispatch failed.', ok: false });
    } finally {
      setDispatchingAlerts(false);
    }
  };

  if (loading) {
    const completedCount = ADMIN_BOOT_TASKS.filter((t) => bootSteps[t.id] === 'done').length;
    const activeCount = ADMIN_BOOT_TASKS.filter((t) => bootSteps[t.id] === 'active').length;
    const progressPct = Math.min(
      100,
      Math.max(12, Math.round(((completedCount + activeCount * 0.35) / ADMIN_BOOT_TASKS.length) * 100)),
    );
    const currentActiveTask =
      ADMIN_BOOT_TASKS.find((t) => bootSteps[t.id] === 'active') ??
      ADMIN_BOOT_TASKS[Math.min(completedCount, ADMIN_BOOT_TASKS.length - 1)];

    return (
      <main className="relative min-h-dvh bg-[#06152B] text-white flex items-center justify-center p-4 sm:p-6 overflow-hidden">
        {/* Same Login Page River Hero Background & Atmospheric Overlay */}
        <Image
          src={heroRiverImg}
          alt="Sri Lanka River Basin"
          fill
          priority
          className="object-cover object-center opacity-35 scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#051226]/95 via-[#092140]/85 to-[#0D3559]/80" />
        <WeatherAtmosphere />
        <div className="pointer-events-none absolute -top-28 -left-24 w-96 h-96 rounded-full bg-cyan-500/20 blur-3xl animate-pulse" />
        <div className="pointer-events-none absolute -bottom-28 -right-24 w-96 h-96 rounded-full bg-blue-600/25 blur-3xl animate-pulse" />

        <div className="relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Hero Column — Identical Command Center Branding to Login Page */}
          <div className="lg:col-span-6 space-y-6 text-center lg:text-left">
            <div className="inline-flex items-center gap-3 px-4 py-2 rounded-full bg-white/10 border border-white/15 backdrop-blur-md">
              <FloodMindMark size={28} variant="dark" />
              <span className="text-xs font-semibold tracking-wider uppercase text-sky-200">
                FloodMind Sri Lanka &bull; Command Center
              </span>
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-[1.1] text-white">
                National River Basin{' '}
                <span className="bg-gradient-to-r from-sky-300 via-cyan-200 to-blue-300 bg-clip-text text-transparent">
                  Early Warning
                </span>{' '}
                Operations
              </h1>
              <p className="text-sm sm:text-base text-slate-200/85 max-w-xl mx-auto lg:mx-0 leading-relaxed">
                Initializing secure administrator session, Firebase Firestore telemetry sync, 4-day hydrological XGBoost
                models, and live DMC &amp; NBRO warning feeds.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-xl mx-auto lg:mx-0">
              {[
                { icon: 'fa-tower-broadcast', label: '21 Live Stations', sub: '4 Major Basins' },
                { icon: 'fa-robot', label: '84 ML Models', sub: '4-Day Forecast' },
                { icon: 'fa-envelope-circle-check', label: 'Official Mailer', sub: 'Auth & Alerts' },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-2xl bg-white/10 border border-white/15 backdrop-blur-md px-3.5 py-3 text-left"
                >
                  <i className={`fas ${item.icon} text-sky-300 text-sm mb-1.5 block`} />
                  <div className="text-xs font-bold text-white">{item.label}</div>
                  <div className="text-[11px] text-sky-200/75">{item.sub}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Frosted Initialization Card — Same Glass Surface as Login Card */}
          <div className="lg:col-span-6">
            <div className="w-full max-w-md mx-auto rounded-3xl bg-white/95 backdrop-blur-xl border border-white/40 p-6 sm:p-8 shadow-2xl text-[#0F294A] space-y-5">
              {/* Animated Telemetry Orb + Header */}
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
                    <span className="absolute inset-0 rounded-2xl bg-cyan-400/30 animate-ping" />
                    <span className="absolute -inset-1 rounded-[18px] border-2 border-blue-500/30 border-t-blue-600 animate-spin" />
                    <div className="relative w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-600 text-white flex items-center justify-center shadow-md shadow-blue-600/25">
                      <i className={`fas ${currentActiveTask.icon} text-base`} />
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-blue-600 font-bold">
                      <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 animate-pulse" />
                      <span>System Initialization</span>
                    </div>
                    <h2 className="text-lg font-black text-[#0F294A] leading-tight truncate">
                      {currentActiveTask.title}
                    </h2>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-xl bg-blue-50 border border-blue-100 text-xs font-mono font-extrabold text-blue-700 tabular-nums">
                    {progressPct}%
                  </span>
                </div>
              </div>

              {/* Animated Progress Bar */}
              <div className="space-y-1.5">
                <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-blue-600 via-cyan-500 to-emerald-500 transition-all duration-500 ease-out"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="truncate pr-2">{currentActiveTask.detail}</span>
                  <span className="font-mono shrink-0 tabular-nums">
                    {completedCount}/{ADMIN_BOOT_TASKS.length} tasks
                  </span>
                </div>
              </div>

              {/* Live Initialization Task Checklist */}
              <div className="space-y-2" role="status" aria-live="polite">
                {ADMIN_BOOT_TASKS.map((task) => {
                  const status = bootSteps[task.id];
                  const isDone = status === 'done';
                  const isActive = status === 'active';
                  const isError = status === 'error';

                  return (
                    <div
                      key={task.id}
                      className={`flex items-center gap-3 rounded-2xl border px-3.5 py-2.5 transition-all duration-300 ${
                        isDone
                          ? 'bg-emerald-50/75 border-emerald-200/80'
                          : isActive
                            ? 'bg-blue-50/85 border-blue-200 shadow-sm'
                            : isError
                              ? 'bg-red-50/80 border-red-200'
                              : 'bg-slate-50/70 border-slate-200/70 opacity-70'
                      }`}
                    >
                      <div
                        className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                          isDone
                            ? 'bg-emerald-500 text-white shadow-sm shadow-emerald-500/25'
                            : isActive
                              ? 'bg-white border border-blue-200 text-blue-600'
                              : isError
                                ? 'bg-red-500 text-white'
                                : 'bg-white border border-slate-200 text-slate-400'
                        }`}
                      >
                        {isDone ? (
                          <i className="fas fa-check text-[11px]" />
                        ) : isActive ? (
                          <span className="w-3.5 h-3.5 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
                        ) : isError ? (
                          <i className="fas fa-exclamation text-[11px]" />
                        ) : (
                          <i className={`fas ${task.icon} text-[11px]`} />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div
                          className={`text-xs font-bold leading-snug truncate ${
                            isDone
                              ? 'text-emerald-950'
                              : isActive
                                ? 'text-[#0F294A]'
                                : isError
                                  ? 'text-red-800'
                                  : 'text-slate-600'
                          }`}
                        >
                          {task.title}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{task.detail}</div>
                      </div>

                      <span
                        className={`shrink-0 text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                          isDone
                            ? 'bg-emerald-100 text-emerald-700'
                            : isActive
                              ? 'bg-blue-100 text-blue-700 animate-pulse'
                              : isError
                                ? 'bg-red-100 text-red-700'
                                : 'bg-slate-200/70 text-slate-500'
                        }`}
                      >
                        {isDone ? 'Ready' : isActive ? 'Syncing' : isError ? 'Error' : 'Queued'}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Connection Metadata Footer */}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Firebase Firestore &bull; FastAPI</span>
                </span>
                <span className="font-mono text-slate-400">Asia/Colombo</span>
              </div>
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (!admin) {
    return (
      <main className="relative min-h-dvh bg-[#06152B] text-white flex items-center justify-center p-4 sm:p-6 overflow-hidden">
        {/* User Home-style River Hero Background & Atmospheric Overlay */}
        <Image
          src={heroRiverImg}
          alt="Sri Lanka River Basin"
          fill
          priority
          className="object-cover object-center opacity-35 scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#051226]/95 via-[#092140]/85 to-[#0D3559]/80" />
        <WeatherAtmosphere />
        <div className="pointer-events-none absolute -top-28 -left-24 w-96 h-96 rounded-full bg-cyan-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-28 -right-24 w-96 h-96 rounded-full bg-blue-600/25 blur-3xl" />

        <div className="relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Hero Column (Home-inspired Branding) */}
          <div className="lg:col-span-6 space-y-6 text-center lg:text-left">
            <div className="inline-flex items-center gap-3 px-4 py-2 rounded-full bg-white/10 border border-white/15 backdrop-blur-md">
              <FloodMindMark size={28} variant="dark" />
              <span className="text-xs font-semibold tracking-wider uppercase text-sky-200">
                FloodMind Sri Lanka &bull; Command Center
              </span>
            </div>

            <div className="space-y-3">
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-[1.1] text-white">
                National River Basin{' '}
                <span className="bg-gradient-to-r from-sky-300 via-cyan-200 to-blue-300 bg-clip-text text-transparent">
                  Early Warning
                </span>{' '}
                Operations
              </h1>
              <p className="text-sm sm:text-base text-slate-200/85 max-w-xl mx-auto lg:mx-0 leading-relaxed">
                Manage real-time hydrological telemetry, 4-day XGBoost flood predictions, subscriber alert zones, and
                official emergency communications across Kelani, Kalu, Nilwala, and Mahaweli basins.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-xl mx-auto lg:mx-0">
              {[
                { icon: 'fa-tower-broadcast', label: '21 Live Stations', sub: '4 Major Basins' },
                { icon: 'fa-robot', label: '84 ML Models', sub: '4-Day Forecast' },
                { icon: 'fa-envelope-circle-check', label: 'Official Mailer', sub: 'Auth & Alerts' },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-2xl bg-white/10 border border-white/15 backdrop-blur-md px-3.5 py-3 text-left"
                >
                  <i className={`fas ${item.icon} text-sky-300 text-sm mb-1.5 block`} />
                  <div className="text-xs font-bold text-white">{item.label}</div>
                  <div className="text-[11px] text-sky-200/75">{item.sub}</div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-1">
              <Link
                href="/"
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white transition inline-flex items-center gap-2"
              >
                <i className="fas fa-house text-sky-300" />
                <span>Public Home</span>
              </Link>
              <Link
                href="/dashboard"
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white transition inline-flex items-center gap-2"
              >
                <i className="fas fa-chart-area text-cyan-300" />
                <span>Live Telemetry Dashboard</span>
              </Link>
            </div>
          </div>

          {/* Right Frosted Login Card */}
          <div className="lg:col-span-6">
            <div className="w-full max-w-md mx-auto rounded-3xl bg-white/95 backdrop-blur-xl border border-white/40 p-6 sm:p-8 shadow-2xl text-[#0F294A] space-y-5">
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-600 text-white flex items-center justify-center shadow-md shadow-blue-600/25">
                    <i className="fas fa-shield-halved text-lg" />
                  </div>
                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-widest text-blue-600 font-bold">
                      Authorized Access
                    </div>
                    <h2 className="text-xl font-black text-[#0F294A] leading-tight">Administrator Sign In</h2>
                  </div>
                </div>
              </div>

              {authError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                  <i className="fas fa-circle-exclamation shrink-0" />
                  <span>{authError}</span>
                </div>
              )}

              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs text-slate-700 mb-1.5 font-semibold">Administrator Username</label>
                  <div className="relative">
                    <i className="fas fa-user-shield absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs" />
                    <input
                      name="username"
                      defaultValue="admin"
                      required
                      className="w-full bg-slate-50/80 border border-slate-200 rounded-xl pl-9 pr-3.5 min-h-[46px] py-2.5 text-base sm:text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 transition"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-700 mb-1.5 font-semibold">Password</label>
                  <div className="relative">
                    <i className="fas fa-lock absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs" />
                    <input
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      placeholder="••••••••"
                      className="w-full bg-slate-50/80 border border-slate-200 rounded-xl pl-9 pr-10 min-h-[46px] py-2.5 text-base sm:text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((p) => !p)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 text-xs cursor-pointer p-1"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      <i className={`fas ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`} />
                    </button>
                  </div>
                </div>

                <button className="w-full min-h-[46px] py-3 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-700 hover:to-cyan-700 text-white text-xs font-bold uppercase tracking-wider cursor-pointer shadow-lg shadow-blue-600/25 transition flex items-center justify-center gap-2">
                  <span>Authenticate Command Session</span>
                  <i className="fas fa-arrow-right text-[11px]" />
                </button>
              </form>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  Asia/Colombo Operations
                </span>
                <span>Encrypted Session</span>
              </div>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const directoryStats = {
    total: directoryUsers.length,
    both: directoryUsers.filter((u) => u.source === 'both').length,
    firestoreOnly: directoryUsers.filter((u) => u.source === 'firestore').length,
    authOnly: directoryUsers.filter((u) => u.source === 'firebase_auth').length,
  };

  const filteredDirectoryUsers = directoryUsers.filter((u) => {
    if (subSourceFilter === 'firestore_all') {
      if (u.source === 'firebase_auth') return false;
    } else if (subSourceFilter !== 'all' && u.source !== subSourceFilter) {
      return false;
    }
    if (subRiverFilter !== 'all') {
      if (subRiverFilter === 'unassigned') {
        if (u.river_key) return false;
      } else if ((u.river_key || '').toLowerCase() !== subRiverFilter) {
        return false;
      }
    }
    if (subDistrictFilter && u.district !== subDistrictFilter) return false;
    if (subLangFilter !== 'all' && (u.language || 'en').toLowerCase() !== subLangFilter) return false;
    if (subStatusFilter === 'active' && u.disabled) return false;
    if (subStatusFilter === 'disabled' && !u.disabled) return false;
    if (subStatusFilter === 'verified' && !u.email_verified) return false;
    if (subStatusFilter === 'unverified' && u.email_verified) return false;

    const q = search.trim().toLowerCase();
    if (q) {
      const hay = `${u.full_name} ${u.phone_number} ${u.email} ${u.district} ${u.local_authority} ${u.gn_zone} ${u.river_key} ${u.uid}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const SUB_PAGE_SIZE = 12;
  const subTotalPages = Math.max(1, Math.ceil(filteredDirectoryUsers.length / SUB_PAGE_SIZE));
  const safeSubPage = Math.min(subPage, subTotalPages);
  const pagedDirectoryUsers = filteredDirectoryUsers.slice(
    (safeSubPage - 1) * SUB_PAGE_SIZE,
    safeSubPage * SUB_PAGE_SIZE,
  );
  const subFormLocations = formRiver
    ? locations.filter((l) => (l.river_key || 'kelani').toLowerCase() === formRiver)
    : locations;
  const directoryDistricts = Array.from(new Set(directoryUsers.map((u) => u.district).filter(Boolean))).sort();
  const hasActiveSubFilters =
    Boolean(search.trim()) ||
    subSourceFilter !== 'all' ||
    subRiverFilter !== 'all' ||
    Boolean(subDistrictFilter) ||
    subLangFilter !== 'all' ||
    subStatusFilter !== 'all';

  const districts = Array.from(new Set(locations.map((l) => l.district))).sort();
  const inputCls =
    'w-full bg-white border border-slate-300 rounded-xl px-3 min-h-[44px] py-2 text-base sm:text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100';

  const navGroups: Array<{
    group: string;
    items: Array<{ key: AdminTab; label: string; icon: string; badge?: number; tag?: string }>;
  }> = [
    {
      group: 'Command',
      items: [{ key: 'home', label: 'Overview (Home)', icon: 'fa-house' }],
    },
    {
      group: 'Operations',
      items: [
        { key: 'overview', label: 'Station Telemetry', icon: 'fa-tower-broadcast', badge: stats?.active_alerts },
        { key: 'ml', label: 'ML Forecast & Scheduler', icon: 'fa-robot' },
        { key: 'dmc', label: 'DMC Ingestion', icon: 'fa-file-pdf' },
        { key: 'landslides', label: 'Landslide Alerts', icon: 'fa-mountain' },
        { key: 'iot', label: 'IoT Sensor Hub', icon: 'fa-microchip', tag: 'DEV' },
      ],
    },
    {
      group: 'Basins & People',
      items: [
        { key: 'rivers', label: 'Rivers Management', icon: 'fa-water' },
        { key: 'subscribers', label: 'Subscriber Directory', icon: 'fa-users', badge: directoryUsers.length || stats?.total_subscribers },
      ],
    },
    {
      group: 'Communications',
      items: [
        {
          key: 'broadcast',
          label: 'Mail & Alert Center',
          icon: 'fa-envelope',
          badge: mailStatus?.active_alert_stations,
        },
      ],
    },
  ];
  const navItems = navGroups.flatMap((g) => g.items);
  const activeNavLabel = navItems.find((i) => i.key === tab)?.label || 'Command Center';

  return (
    <div className="min-h-dvh lg:h-dvh lg:overflow-hidden bg-[#F1F5F9] text-[#0F294A] flex overflow-x-hidden">
      {/* Modern Collapsible Desktop Sidebar (Fixed, No Scrollbar) */}
      <aside
        className={`hidden lg:flex shrink-0 flex-col bg-gradient-to-b from-[#061326] via-[#0A203E] to-[#0D2B52] text-white h-dvh overflow-hidden select-none border-r border-slate-800/60 shadow-2xl z-30 transition-all duration-200 ${
          sidebarCollapsed ? 'w-20' : 'w-68'
        }`}
      >
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
          <div className={`flex items-center gap-2.5 min-w-0 ${sidebarCollapsed ? 'justify-center w-full' : ''}`}>
            <div className="p-1.5 rounded-xl bg-white/10 border border-white/10 shrink-0">
              <FloodMindMark size={28} variant="dark" />
            </div>
            {!sidebarCollapsed && (
              <div className="leading-tight min-w-0">
                <div className="text-sm font-black tracking-tight text-white truncate">FloodMind</div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-cyan-300/85 truncate">
                  Command Portal
                </div>
              </div>
            )}
          </div>
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              title="Collapse sidebar"
              className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-sky-200 flex items-center justify-center cursor-pointer transition shrink-0"
              aria-label="Collapse sidebar"
            >
              <i className="fas fa-angles-left text-xs" />
            </button>
          )}
        </div>

        {sidebarCollapsed && (
          <div className="px-2 pt-2.5 flex justify-center shrink-0">
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              title="Expand sidebar"
              className="w-10 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-cyan-300 flex items-center justify-center cursor-pointer transition"
              aria-label="Expand sidebar"
            >
              <i className="fas fa-angles-right text-xs" />
            </button>
          </div>
        )}

        <nav className="flex-1 px-3 py-3 space-y-2.5 overflow-y-auto flex flex-col justify-start">
          {navGroups.map((grp) => (
            <div key={grp.group} className="space-y-1">
              {!sidebarCollapsed && (
                <div className="px-3 text-[10px] font-bold uppercase tracking-widest text-sky-200/50">
                  {grp.group}
                </div>
              )}
              {grp.items.map((item) => {
                const active = tab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    title={item.label}
                    onClick={() => setTab(item.key)}
                    className={`group w-full flex items-center ${
                      sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-3'
                    } gap-2 py-2 rounded-xl text-left text-[12.5px] font-semibold transition-all cursor-pointer relative ${
                      active
                        ? 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white shadow-lg shadow-blue-950/50'
                        : 'text-slate-200/85 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <i
                        className={`fas ${item.icon} w-4 text-center shrink-0 ${
                          active ? 'text-white' : 'text-sky-300/80 group-hover:text-cyan-300'
                        }`}
                      />
                      {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                    </span>
                    {!sidebarCollapsed && typeof item.badge === 'number' && item.badge > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          active ? 'bg-white/20 text-white' : 'bg-white/10 text-sky-200'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                    {!sidebarCollapsed && item.tag && (
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[9px] font-mono font-extrabold uppercase tracking-wider shrink-0 ${
                          active
                            ? 'bg-amber-300/25 text-amber-100 border border-amber-200/40'
                            : 'bg-amber-400/20 text-amber-300 border border-amber-400/30'
                        }`}
                      >
                        {item.tag}
                      </span>
                    )}
                    {sidebarCollapsed && ((typeof item.badge === 'number' && item.badge > 0) || item.tag) && (
                      <span className={`absolute top-1.5 right-2 w-2 h-2 rounded-full ${item.tag ? 'bg-amber-400' : 'bg-cyan-400'}`} />
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Bottom Status, Quick Mail & Development Team Attribution */}
        <div className="p-3 border-t border-white/10 bg-[#051022]/90 space-y-2 shrink-0">
          {!sidebarCollapsed ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setTab('broadcast');
                  setMailPopupOpen(true);
                }}
                className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-blue-600/25 to-cyan-600/25 hover:from-blue-600/40 hover:to-cyan-600/40 border border-cyan-400/25 text-xs font-semibold text-sky-100 flex items-center justify-center gap-2 cursor-pointer transition"
              >
                <i className="fas fa-paper-plane text-cyan-300" />
                <span>Quick Official Mail</span>
              </button>
              <div className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-[10.5px] text-sky-100/85 space-y-0.5">
                <div className="font-bold text-white flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <i className="fas fa-code text-cyan-300 text-[10px]" />
                    <span>Fable Four</span>
                  </span>
                  <span className="font-mono text-emerald-300">{stats?.total_stations ?? 21} Stn</span>
                </div>
                <div className="text-sky-200/65 text-[10px] truncate">
                  Fable Four &bull; Sri Lanka EWS
                </div>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                title="Quick Official Mail"
                onClick={() => {
                  setTab('broadcast');
                  setMailPopupOpen(true);
                }}
                className="w-10 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-cyan-300 flex items-center justify-center cursor-pointer transition"
              >
                <i className="fas fa-paper-plane text-xs" />
              </button>
              <div
                title="Developed by Fable Four • Sri Lanka EWS"
                className="w-10 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-sky-300 text-[10px]"
              >
                <i className="fas fa-code" />
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-gradient-to-b from-[#061326] to-[#0D2B52] text-white flex flex-col h-full shadow-2xl z-10">
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <FloodMindMark size={34} variant="dark" />
                <div>
                  <div className="text-sm font-black text-white">FloodMind</div>
                  <div className="text-[11px] text-cyan-300/85">Command Portal</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-2 text-slate-300 hover:text-white cursor-pointer"
                aria-label="Close navigation"
              >
                <i className="fas fa-times" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-4 overflow-y-auto">
              {navGroups.map((grp) => (
                <div key={grp.group} className="space-y-1">
                  <div className="px-3 text-[10px] font-bold uppercase tracking-widest text-sky-200/50">
                    {grp.group}
                  </div>
                  {grp.items.map((item) => {
                    const active = tab === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => {
                          setTab(item.key);
                          setMobileNavOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-left text-sm font-semibold transition cursor-pointer ${
                          active ? 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white' : 'text-slate-200 hover:bg-white/10'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <i className={`fas ${item.icon} w-4 text-center`} />
                          <span>{item.label}</span>
                        </span>
                        {typeof item.badge === 'number' && item.badge > 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/15">
                            {item.badge}
                          </span>
                        )}
                        {item.tag && (
                          <span className="px-1.5 py-0.5 rounded-md text-[9px] font-mono font-extrabold uppercase tracking-wider bg-amber-400/20 text-amber-300 border border-amber-400/30">
                            {item.tag}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Column (Scrolls Independently) */}
      <div className="flex-1 min-w-0 flex flex-col lg:h-dvh lg:overflow-y-auto">
        {/* Clean Executive Top Header Bar (Matched to Sidebar Deep Hydrological Navy) */}
        <header className="bg-gradient-to-r from-[#061326] via-[#0A1F3F] to-[#0D2B52] text-white border-b border-white/10 sticky top-0 z-20 pt-[env(safe-area-inset-top)] shadow-sm">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            {/* Left: Menu trigger & Clean Section Breadcrumb / Title */}
            <div className="flex items-center gap-3.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="lg:hidden w-9 h-9 rounded-lg border border-white/15 bg-white/10 text-white hover:bg-white/15 flex items-center justify-center cursor-pointer transition"
                aria-label="Open menu"
              >
                <i className="fas fa-bars text-sm" />
              </button>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-sky-200/60 leading-none">
                  <span>Command Center</span>
                  <span className="text-sky-200/35">/</span>
                  <span className="text-sky-200/90 truncate">{activeNavLabel}</span>
                </div>
                <h1 className="text-[15px] font-bold text-white tracking-tight truncate mt-1">
                  {activeNavLabel}
                </h1>
              </div>
            </div>

            {/* Right: Minimal Navigation Links, Percy Assistant Trigger, Refresh, Profile & Sign Out */}
            <div className="flex items-center gap-2 text-xs font-medium shrink-0">
              <nav className="hidden md:flex items-center gap-0.5 mr-1 text-sky-100/80" aria-label="Quick portal links">
                <Link
                  href="/"
                  className="px-2.5 py-1.5 rounded-lg hover:bg-white/10 hover:text-white transition"
                >
                  Home
                </Link>
                <Link
                  href="/predictions"
                  className="px-2.5 py-1.5 rounded-lg hover:bg-white/10 hover:text-white transition"
                >
                  Forecasts
                </Link>
                <Link
                  href="/dashboard"
                  className="px-2.5 py-1.5 rounded-lg hover:bg-white/10 hover:text-white transition"
                >
                  Public Portal
                </Link>
              </nav>

              <div className="hidden md:block h-5 w-px bg-white/15" />

              {/* Percy Operations Assistant Toggle (Collapsible, Non-Interrupting) */}
              <button
                type="button"
                onClick={() => setAssistantOpen((prev) => !prev)}
                aria-expanded={assistantOpen}
                title="Open Percy — AI Operations Assistant"
                className={`h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition ${
                  assistantOpen
                    ? 'bg-sky-500 text-white border-sky-400 shadow-xs'
                    : 'bg-white/10 hover:bg-white/15 text-white border-white/20'
                }`}
              >
                <PercyRobotIcon className="w-5 h-5 shrink-0" />
                <span>Percy</span>
              </button>

              <button
                type="button"
                onClick={() => void refreshAdminData()}
                disabled={refreshing}
                title="Refresh telemetry and admin data"
                className="w-9 h-9 rounded-lg border border-white/15 bg-white/5 hover:bg-white/15 text-sky-100 hover:text-white inline-flex items-center justify-center cursor-pointer transition disabled:opacity-50"
              >
                <i className={`fas fa-arrows-rotate text-xs ${refreshing ? 'animate-spin text-sky-300' : ''}`} />
              </button>

              <div className="hidden sm:flex items-center gap-2 pl-1.5 pr-2.5 h-9 rounded-lg border border-white/15 bg-white/5">
                <div className="w-6 h-6 rounded-md bg-sky-400/20 border border-sky-300/30 text-sky-100 flex items-center justify-center text-[10px] font-bold">
                  {admin.full_name?.charAt(0)?.toUpperCase() || 'A'}
                </div>
                <span className="text-xs font-semibold text-white max-w-[110px] truncate">{admin.full_name}</span>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                title="Sign out of administrator session"
                className="h-9 px-3 inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-red-500/90 hover:border-red-400/50 text-sky-100 hover:text-white font-semibold cursor-pointer transition"
              >
                <i className="fas fa-arrow-right-from-bracket text-xs" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          </div>
        </header>

        <main className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 pt-5 pb-20 space-y-5 flex-1">
          {/* KPI Summary Row */}
          {stats && tab !== 'ml' && tab !== 'rivers' && tab !== 'home' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3.5">
              {[
                {
                  label: 'Subscribers',
                  value: stats.total_subscribers,
                  icon: 'fa-users',
                  badgeBg: 'bg-blue-50 text-blue-600',
                  valColor: 'text-[#0F294A]',
                },
                {
                  label: 'Stations',
                  value: stats.total_stations,
                  icon: 'fa-tower-broadcast',
                  badgeBg: 'bg-emerald-50 text-emerald-600',
                  valColor: 'text-[#0F294A]',
                },
                {
                  label: 'Active Alerts',
                  value: stats.active_alerts,
                  icon: 'fa-bell',
                  badgeBg: 'bg-amber-50 text-amber-600',
                  valColor: 'text-amber-600',
                },
                {
                  label: 'Critical Alerts',
                  value: stats.critical_alerts,
                  icon: 'fa-triangle-exclamation',
                  badgeBg: 'bg-red-50 text-red-600',
                  valColor: 'text-red-600',
                },
                {
                  label: 'ML Accuracy',
                  value: accuracyReport ? `${accuracyReport.overall_live_accuracy_pct.toFixed(1)}%` : '--',
                  icon: 'fa-layer-group',
                  badgeBg: 'bg-indigo-50 text-indigo-600',
                  valColor: 'text-[#0F294A]',
                },
                {
                  label: 'Auto-Scheduler',
                  value: scheduler?.enabled ? `ON (${scheduler.interval_key})` : 'PAUSED',
                  icon: 'fa-calendar-check',
                  badgeBg: scheduler?.enabled ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-600',
                  valColor: scheduler?.enabled ? 'text-emerald-600' : 'text-[#0F294A]',
                },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="bg-white border border-slate-200 rounded-2xl px-4 py-3.5 shadow-xs flex items-center gap-3.5"
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${kpi.badgeBg}`}>
                    <i className={`fas ${kpi.icon} text-base`} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-slate-500 truncate">{kpi.label}</div>
                    <div className={`text-xl font-black tracking-tight truncate ${kpi.valColor}`}>{kpi.value}</div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {notice && (
            <div
              className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 ${
                notice.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              <span>{notice.text}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="text-xs opacity-70 hover:opacity-100 cursor-pointer"
              >
                <i className="fas fa-times" />
              </button>
            </div>
          )}

          {/* Module 0: Admin Overview Dashboard (Default Landing Page) */}
          {tab === 'home' && (() => {
            const floodAlertStations = stations.filter((s) => (s.alert_status || 'NORMAL').toUpperCase() !== 'NORMAL');
            const criticalCount = floodAlertStations.filter((s) => getStationSeverity(s) === 'critical').length;
            const majorCount = floodAlertStations.filter((s) =>
              (s.alert_status || '').toUpperCase().includes('MAJOR'),
            ).length;
            const minorCount = Math.max(0, floodAlertStations.length - criticalCount - majorCount);

            const l3Count = landslideOverview.latestRed;
            const l2Count = landslideOverview.latestAmber;
            const l1Count = landslideOverview.latestYellow;

            const activeWeatherLabel =
              weatherConfig?.provider === 'google' ? 'Google Weather API' : 'Open-Meteo API';
            const latestRun = scheduler?.history?.[0];

            const downloadSystemReport = () => {
              const report = {
                generated_at: slClock,
                timezone: 'Asia/Colombo',
                stations_total: stations.length,
                rivers_total: rivers.length,
                active_flood_alerts: floodAlertStations.length,
                flood_breakdown: { critical: criticalCount, major: majorCount, minor: minorCount },
                active_landslide_alerts: landslideOverview.total,
                landslide_breakdown: { l3_high: l3Count, l2_moderate: l2Count, l1_watch: l1Count },
                ml_live_accuracy_pct: accuracyReport?.overall_live_accuracy_pct ?? null,
                ml_scheduler: scheduler,
                weather_provider: weatherConfig,
                dmc_ingestion: dmcOverviewStatus,
              };
              const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `floodmind-system-summary-${new Date().toISOString().slice(0, 10)}.json`;
              a.click();
              URL.revokeObjectURL(url);
            };

            return (
              <div className="space-y-4">
                {/* Main Overview Workspace (Full Width — HydroOps Assistant opens from Top Header Bar) */}
                <div className="space-y-4 min-w-0">
                  {/* Page Heading + Operational Live Status & Session Info */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h1 className="text-xl sm:text-2xl font-black text-[#0F294A]">
                        Admin Overview Dashboard
                      </h1>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Unified view of river monitoring, flood forecasts, landslide alerts, weather and system health.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        Database Live
                      </span>
                      {slClock && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 font-mono text-[11.5px] font-medium">
                          <i className="far fa-clock text-slate-400" />
                          <span>{slClock} IST</span>
                        </span>
                      )}
                      {sessionRemaining && (
                        <span
                          title="Administrator session automatically expires 6 hours after login"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 font-mono text-[11.5px] font-semibold"
                        >
                          <i className="fas fa-hourglass-half text-amber-600 text-[10px]" />
                          <span>Session {sessionRemaining}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Top 6 Overview KPI Cards */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                          <i className="fas fa-tower-broadcast text-xs" />
                        </span>
                        <div className="text-xl font-black text-[#0F294A]">{stations.length}</div>
                      </div>
                      <div className="text-[11px] font-semibold text-slate-600 mt-2">Stations</div>
                      <div className="text-[10px] text-emerald-700 font-semibold">
                        Across {rivers.length || 4} Rivers
                      </div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-sky-50 text-blue-600 flex items-center justify-center shrink-0">
                          <i className="fas fa-water text-xs" />
                        </span>
                        <div className="text-xl font-black text-[#0F294A]">{floodAlertStations.length}</div>
                      </div>
                      <div className="text-[11px] font-semibold text-slate-600 mt-2">Active Flood Alerts</div>
                      <div className="text-[10px] text-red-600 font-semibold">
                        {criticalCount} Critical · {majorCount} Major
                      </div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                          <i className="fas fa-triangle-exclamation text-xs" />
                        </span>
                        <div className="text-xl font-black text-[#0F294A]">{landslideOverview.total}</div>
                      </div>
                      <div className="text-[11px] font-semibold text-slate-600 mt-2">Landslide Alerts</div>
                      <div className="text-[10px] text-red-600 font-semibold">
                        {l3Count} L3 High Risk
                      </div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                          <i className="fas fa-cloud-sun text-xs" />
                        </span>
                        <div className="text-sm font-black text-[#0F294A] truncate">
                          {weatherConfig?.provider === 'google' ? 'Google' : 'Open-Meteo'}
                        </div>
                      </div>
                      <div className="text-[11px] font-semibold text-slate-600 mt-2">Weather Source</div>
                      <div className="text-[10px] text-slate-500 truncate">{activeWeatherLabel}</div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                          <i className="fas fa-layer-group text-xs" />
                        </span>
                        <div className="text-xl font-black text-[#0F294A]">
                          {accuracyReport ? `${accuracyReport.overall_live_accuracy_pct.toFixed(1)}%` : '--'}
                        </div>
                      </div>
                      <div className="text-[11px] font-semibold text-slate-600 mt-2">ML Model Accuracy</div>
                      <div className="text-[10px] text-indigo-700 font-semibold">XGBoost (4-Day)</div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                          <i className="fas fa-heart-pulse text-xs" />
                        </span>
                        <div className="text-base font-black text-emerald-700">Healthy</div>
                      </div>
                      <div className="text-[11px] font-semibold text-slate-600 mt-2">System Health</div>
                      <div className="text-[10px] text-emerald-700 font-semibold">Firestore &amp; API Live</div>
                    </div>
                  </div>

                  {/* Row 1: Full-Width Multi-Hazard Situation Map */}
                  <MultiHazardOverviewMap
                    rivers={rivers}
                    stations={stations}
                    landslides={landslideOverview.items}
                    onViewStationDetails={() => setTab('overview')}
                  />

                  {/* Row 1b: Alerts Summary (Live) + Weather Summary Side-by-Side */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
                    {/* Alerts Summary (Live) */}
                    <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
                      <div className="flex items-center gap-2">
                        <span className="w-7 h-7 rounded-lg bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                          <i className="fas fa-bell text-xs" />
                        </span>
                        <div>
                          <h3 className="text-sm font-extrabold text-[#0F294A]">
                            Alerts Summary <span className="text-slate-400 font-normal">(Live)</span>
                          </h3>
                          <p className="text-[11px] text-slate-500">View and manage active multi-hazard alerts.</p>
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        <button
                          type="button"
                          onClick={() => setTab('overview')}
                          className="w-full rounded-xl bg-slate-50 hover:bg-blue-50/60 border border-slate-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 cursor-pointer transition text-left"
                        >
                          <div className="flex items-center gap-2.5">
                            <i className="fas fa-water text-blue-600 text-sm" />
                            <div>
                              <div className="text-[11px] text-slate-500 font-medium">Flood Alerts</div>
                              <div className="text-base font-black text-[#0F294A] leading-tight">
                                {floodAlertStations.length}
                              </div>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                            <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 whitespace-nowrap">
                              {criticalCount} Critical
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 whitespace-nowrap">
                              {majorCount} Major
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-yellow-100 text-yellow-800 whitespace-nowrap">
                              {minorCount} Minor
                            </span>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => setTab('landslides')}
                          className="w-full rounded-xl bg-slate-50 hover:bg-amber-50/60 border border-slate-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 cursor-pointer transition text-left"
                        >
                          <div className="flex items-center gap-2.5">
                            <i className="fas fa-mountain text-amber-600 text-sm" />
                            <div>
                              <div className="text-[11px] text-slate-500 font-medium">Landslide Alerts</div>
                              <div className="text-base font-black text-[#0F294A] leading-tight">
                                {landslideOverview.total}
                              </div>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                            <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 whitespace-nowrap">
                              {l3Count} L3 High
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 whitespace-nowrap">
                              {l2Count} L2 Mod
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-yellow-100 text-yellow-800 whitespace-nowrap">
                              {l1Count} L1 Watch
                            </span>
                          </div>
                        </button>
                      </div>
                    </div>

                    {/* Weather Summary */}
                    <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col justify-between space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                            <i className="fas fa-cloud-sun-rain text-xs" />
                          </span>
                          <div>
                            <h3 className="text-sm font-extrabold text-[#0F294A]">Weather Summary</h3>
                            <p className="text-[11px] text-slate-500">{activeWeatherLabel}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setTab('ml')}
                          className="text-xs font-bold text-blue-600 hover:underline cursor-pointer"
                        >
                          Switch API →
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-2.5 text-xs">
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                          <div className="text-[10px] text-slate-500">Provider</div>
                          <div className="font-bold text-[#0F294A] mt-0.5 truncate">
                            {weatherConfig?.provider === 'google' ? 'Google' : 'Open-Meteo'}
                          </div>
                        </div>
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                          <div className="text-[10px] text-slate-500">Auto-Fallback</div>
                          <div className="font-bold text-emerald-700 mt-0.5">
                            {weatherConfig?.auto_fallback !== false ? 'Enabled' : 'Off'}
                          </div>
                        </div>
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                          <div className="text-[10px] text-slate-500">Last Used</div>
                          <div className="font-bold text-blue-700 mt-0.5 truncate">
                            {weatherConfig?.last_used_provider || weatherConfig?.provider || 'open-meteo'}
                          </div>
                        </div>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Supplies 4-day rainfall, temperature &amp; humidity for all {stations.length} stations.
                      </div>
                    </div>
                  </div>

                  {/* Row 2: ML Forecast Status + System Health & Data Sources + Module Overview */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    {/* ML Forecast Status */}
                    <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col justify-between space-y-3">
                      <div className="space-y-3">
                        <div className="flex items-start gap-2.5">
                          <span className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                            <i className="fas fa-layer-group text-xs" />
                          </span>
                          <div>
                            <h3 className="text-sm font-extrabold text-[#0F294A]">ML Forecast Status</h3>
                            <p className="text-[11px] text-slate-500">4-day river water level forecast &amp; scheduler.</p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="bg-emerald-50/80 border border-emerald-200 rounded-xl p-3">
                            <div className="text-lg font-black text-emerald-700">
                              {accuracyReport ? `${accuracyReport.overall_live_accuracy_pct.toFixed(1)}%` : '--'}
                            </div>
                            <div className="text-[10px] text-emerald-800 font-semibold">Model Accuracy</div>
                          </div>
                          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                            <div className="text-xs font-black text-[#0F294A] truncate">
                              {scheduler?.enabled ? scheduler.next_run_at || 'Scheduled' : 'Paused'}
                            </div>
                            <div className="text-[10px] text-slate-500 mt-0.5">Next Auto-Run</div>
                          </div>
                        </div>

                        <div className="text-[11px] text-slate-600 flex items-center gap-1.5">
                          <i className="fas fa-circle-check text-emerald-600" />
                          <span>
                            Last Run: <strong>{latestRun?.executed_at || scheduler?.last_run_at || 'Not run yet'}</strong>
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setTab('ml')}
                        className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer transition"
                      >
                        Open ML Forecast &amp; Scheduler →
                      </button>
                    </div>

                    {/* System Health & Data Sources */}
                    <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
                      <div className="flex items-start gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                          <i className="fas fa-server text-xs" />
                        </span>
                        <div>
                          <h3 className="text-sm font-extrabold text-[#0F294A]">System Health &amp; Data Sources</h3>
                          <p className="text-[11px] text-slate-500">Live status of core services and integrations.</p>
                        </div>
                      </div>

                      <div className="divide-y divide-slate-100 text-xs">
                        {[
                          { label: 'Firebase (Database)', ok: true, status: 'Online' },
                          {
                            label: activeWeatherLabel,
                            ok: weatherConfig?.provider !== 'google' || Boolean(weatherConfig?.google_key_configured),
                            status:
                              weatherConfig?.provider === 'google' && !weatherConfig?.google_key_configured
                                ? 'Fallback'
                                : 'Online',
                          },
                          {
                            label: 'DMC / NBRO Sync',
                            ok: true,
                            status: dmcOverviewStatus?.ingested_at ? 'Synced' : 'Ready',
                          },
                          { label: 'ML Prediction Service', ok: true, status: 'Online' },
                          {
                            label: 'Auto-Scheduler',
                            ok: Boolean(scheduler?.enabled),
                            status: scheduler?.enabled ? `ON (${scheduler.interval_key})` : 'Paused',
                          },
                        ].map((svc) => (
                          <div key={svc.label} className="py-2 flex items-center justify-between gap-2">
                            <span className="font-medium text-slate-700 flex items-center gap-2">
                              <i
                                className={`fas ${
                                  svc.ok ? 'fa-circle-check text-emerald-500' : 'fa-circle-pause text-slate-400'
                                }`}
                              />
                              <span>{svc.label}</span>
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                svc.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {svc.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Module Overview */}
                    <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
                      <div className="flex items-start gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                          <i className="fas fa-grid-2 fas fa-th-large text-xs" />
                        </span>
                        <div>
                          <h3 className="text-sm font-extrabold text-[#0F294A]">Module Overview</h3>
                          <p className="text-[11px] text-slate-500">Quick access to key management areas.</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { key: 'overview' as AdminTab, label: 'Station Telemetry', icon: 'fa-tower-broadcast', color: 'text-blue-600' },
                          { key: 'rivers' as AdminTab, label: 'Rivers Management', icon: 'fa-water', color: 'text-sky-600' },
                          { key: 'ml' as AdminTab, label: 'ML Forecast', icon: 'fa-robot', color: 'text-indigo-600' },
                          { key: 'dmc' as AdminTab, label: 'DMC Ingestion', icon: 'fa-file-pdf', color: 'text-amber-600' },
                          { key: 'landslides' as AdminTab, label: 'Landslide Alerts', icon: 'fa-mountain', color: 'text-red-600' },
                          { key: 'subscribers' as AdminTab, label: 'Subscribers & Alerts', icon: 'fa-users', color: 'text-emerald-600' },
                        ].map((m) => (
                          <button
                            key={m.key}
                            type="button"
                            onClick={() => setTab(m.key)}
                            className="rounded-xl bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 p-2.5 flex flex-col items-center justify-center text-center gap-1.5 cursor-pointer transition"
                          >
                            <i className={`fas ${m.icon} ${m.color} text-sm`} />
                            <span className="text-[10px] font-bold text-[#0F294A] leading-tight">{m.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Row 3: Recent Activity + Quick Actions */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* Recent Activity */}
                    <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <i className="far fa-clock text-blue-600" />
                          <h3 className="text-sm font-extrabold text-[#0F294A]">Recent Activity</h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => setTab('dmc')}
                          className="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
                        >
                          View All Activity →
                        </button>
                      </div>

                      <div className="divide-y divide-slate-100 text-xs">
                        <div className="py-2 flex items-center justify-between gap-2">
                          <span className="text-slate-700 truncate">
                            <i className="fas fa-file-pdf text-amber-600 mr-2" />
                            DMC landslide sync: {dmcOverviewStatus?.status || 'ready'}
                            {typeof dmcOverviewStatus?.total_ingested === 'number'
                              ? ` (${dmcOverviewStatus.total_ingested} records)`
                              : ''}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400 shrink-0">
                            {dmcOverviewStatus?.ingested_at || '--'}
                          </span>
                        </div>
                        <div className="py-2 flex items-center justify-between gap-2">
                          <span className="text-slate-700 truncate">
                            <i className="fas fa-robot text-blue-600 mr-2" />
                            ML forecast:{' '}
                            {latestRun
                              ? `${latestRun.predictions_generated} predictions (${latestRun.river_key})`
                              : 'No recent run'}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400 shrink-0">
                            {latestRun?.executed_at || '--'}
                          </span>
                        </div>
                        <div className="py-2 flex items-center justify-between gap-2">
                          <span className="text-slate-700 truncate">
                            <i className="fas fa-cloud text-sky-600 mr-2" />
                            Weather source: {activeWeatherLabel}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400 shrink-0">
                            {weatherConfig?.updated_at || 'Active'}
                          </span>
                        </div>
                        <div className="py-2 flex items-center justify-between gap-2">
                          <span className="text-slate-700 truncate">
                            <i className="fas fa-bell text-red-500 mr-2" />
                            {floodAlertStations.length > 0
                              ? `Flood alert: ${floodAlertStations[0].name} (${floodAlertStations[0].alert_status})`
                              : 'All river stations currently Normal'}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400 shrink-0">
                            {floodAlertStations[0]?.recorded_at || slClock}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Quick Actions (Confirmation-gated for write operations) */}
                    <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
                      <div className="flex items-center gap-2">
                        <i className="fas fa-bolt text-amber-500" />
                        <div>
                          <h3 className="text-sm font-extrabold text-[#0F294A]">Quick Actions</h3>
                          <p className="text-[11px] text-slate-500">Common administrative tasks (with confirmation).</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs font-bold">
                        <button
                          type="button"
                          onClick={() => setTab('landslides')}
                          className="px-3 py-2.5 rounded-xl bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-[#0F294A] flex items-center gap-2 cursor-pointer transition"
                        >
                          <i className="fas fa-plus text-blue-600" />
                          <span className="truncate">Create Alert</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!confirm('Synchronise latest DMC / NBRO landslide reports into Firestore now?')) return;
                            try {
                              const res = await api.adminSyncLandslides(5, true);
                              setNotice({
                                text: `DMC sync complete: ${res.newly_saved} new saved, ${res.skipped_existing} skipped.`,
                                ok: true,
                              });
                              await refreshAdminData();
                            } catch {
                              setNotice({ text: 'Failed to sync DMC reports.', ok: false });
                            }
                          }}
                          className="px-3 py-2.5 rounded-xl bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-[#0F294A] flex items-center gap-2 cursor-pointer transition"
                        >
                          <i className="fas fa-rotate text-blue-600" />
                          <span className="truncate">Sync DMC Reports</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!confirm('Run 4-day XGBoost flood forecast across all rivers now?')) return;
                            try {
                              const res = await api.runPredictions('all');
                              setNotice({
                                text: `ML forecast complete: ${res.predictions_generated} predictions across ${res.stations_processed} stations.`,
                                ok: res.success,
                              });
                              await refreshAdminData();
                            } catch {
                              setNotice({ text: 'Failed to run ML forecast.', ok: false });
                            }
                          }}
                          className="px-3 py-2.5 rounded-xl bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-[#0F294A] flex items-center gap-2 cursor-pointer transition"
                        >
                          <i className="fas fa-play text-blue-600" />
                          <span className="truncate">Run ML Forecast</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setTab('broadcast')}
                          className="px-3 py-2.5 rounded-xl bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-[#0F294A] flex items-center gap-2 cursor-pointer transition"
                        >
                          <i className="fas fa-envelope text-blue-600" />
                          <span className="truncate">Send Alert Mail</span>
                        </button>
                        <button
                          type="button"
                          onClick={downloadSystemReport}
                          className="px-3 py-2.5 rounded-xl bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-[#0F294A] flex items-center gap-2 cursor-pointer transition"
                        >
                          <i className="fas fa-download text-blue-600" />
                          <span className="truncate">Generate Report</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setTab('ml')}
                          className="px-3 py-2.5 rounded-xl bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-[#0F294A] flex items-center gap-2 cursor-pointer transition"
                        >
                          <i className="fas fa-gear text-blue-600" />
                          <span className="truncate">System Settings</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Module 1: Station Telemetry (River-wise Categorisation) */}
          {tab === 'overview' && (
            <div className="space-y-4">
              {/* Telemetry Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl sm:text-2xl font-black text-[#0F294A] flex items-center gap-2.5">
                    <i className="fas fa-tower-broadcast text-blue-600 text-lg" />
                    <span>Station Telemetry</span>
                  </h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Real-time water levels from all monitoring stations, organized by river basin.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-600 font-mono flex items-center gap-1.5 shadow-xs">
                    <i className="far fa-clock text-slate-400" />
                    <span>Last updated: {slClock}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => refreshAdminData()}
                    disabled={refreshing}
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-60 transition"
                  >
                    <i className={`fas fa-rotate-right ${refreshing ? 'fa-spin' : ''}`} />
                    <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
                  </button>
                </div>
              </div>

              {/* River Filters + Grid/List Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRiverFilter('all')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition ${
                      riverFilter === 'all'
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <i className="fas fa-water text-[11px]" />
                    <span>All Rivers ({stations.length})</span>
                  </button>

                  {riverGroups.map((g) => {
                    const active = riverFilter === g.key;
                    return (
                      <button
                        key={g.key}
                        type="button"
                        onClick={() => setRiverFilter(g.key)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition ${
                          active
                            ? 'bg-blue-600 text-white shadow-sm'
                            : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <i className={`fas fa-water text-[11px] ${active ? 'text-white' : 'text-blue-600'}`} />
                        <span>
                          {g.label} ({g.stations.length})
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="inline-flex items-center bg-white border border-slate-200 rounded-xl p-1 shadow-xs">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    title="Grid view"
                    className={`px-2.5 py-1.5 rounded-lg text-xs cursor-pointer transition ${
                      viewMode === 'grid' ? 'bg-blue-600 text-white' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <i className="fas fa-th-large" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    title="List view"
                    className={`px-2.5 py-1.5 rounded-lg text-xs cursor-pointer transition ${
                      viewMode === 'list' ? 'bg-blue-600 text-white' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <i className="fas fa-list" />
                  </button>
                </div>
              </div>

              {/* Expandable River Sections */}
              <div className="space-y-4">
                {visibleRiverGroups.map((group) => {
                  const collapsed = isRiverCollapsed(group.key, group.stations.length);
                  return (
                    <section
                      key={group.key}
                      className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden"
                    >
                      {/* River Summary Header */}
                      <button
                        type="button"
                        onClick={() => toggleRiverCollapse(group.key, group.stations.length)}
                        className={`w-full px-4 sm:px-5 py-3.5 border-b ${
                          collapsed ? 'border-transparent' : 'border-slate-200'
                        } ${group.headerBg} flex flex-wrap items-center justify-between gap-3 text-left cursor-pointer transition`}
                      >
                        <div className="flex flex-wrap items-center gap-3">
                          <span
                            className={`w-8 h-8 rounded-full inline-flex items-center justify-center shrink-0 shadow-xs ${group.iconBg}`}
                          >
                            <i className="fas fa-water text-xs" />
                          </span>
                          <span className="text-base sm:text-lg font-extrabold text-[#0F294A]">
                            {group.label}
                          </span>
                          <span className="text-slate-300 font-light">|</span>
                          <span className="text-xs font-semibold text-slate-700">
                            {group.stations.length} {group.stations.length === 1 ? 'Station' : 'Stations'}
                          </span>
                          <span className="hidden sm:inline text-slate-300 font-light">|</span>

                          <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
                            <span className="inline-flex items-center gap-1.5 text-slate-700">
                              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                              Normal: {group.normalCount}
                            </span>
                            <span className="inline-flex items-center gap-1.5 text-slate-700">
                              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                              Warning: {group.warningCount}
                            </span>
                            <span className="inline-flex items-center gap-1.5 text-slate-700">
                              <span className="w-2.5 h-2.5 rounded-full bg-red-600" />
                              Critical: {group.criticalCount}
                            </span>
                          </div>
                        </div>

                        <span className="text-slate-600 text-sm px-2">
                          <i className={`fas ${collapsed ? 'fa-chevron-down' : 'fa-chevron-up'}`} />
                        </span>
                      </button>

                      {/* Station Cards */}
                      {!collapsed && (
                        <div className="p-4 sm:p-5 bg-white">
                          {group.stations.length === 0 ? (
                            <div className="py-6 text-center text-xs text-slate-500">
                              No monitoring stations currently linked to {group.label}.
                            </div>
                          ) : viewMode === 'grid' ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                              {group.stations.map((s) => {
                                const sev = getStationSeverity(s);
                                const badgeCls =
                                  sev === 'critical'
                                    ? 'bg-red-600 text-white'
                                    : sev === 'warning'
                                    ? 'bg-amber-500 text-white'
                                    : 'bg-emerald-600 text-white';
                                const levelCls =
                                  sev === 'critical'
                                    ? 'text-red-700'
                                    : sev === 'warning'
                                    ? 'text-amber-700'
                                    : 'text-[#0F294A]';

                                return (
                                  <div
                                    key={s.id}
                                    className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs hover:shadow-md hover:border-blue-200 transition space-y-3"
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <i className="fas fa-location-dot text-slate-400 text-xs shrink-0" />
                                        <h3 className="text-sm font-bold text-[#0F294A] truncate">{s.name}</h3>
                                        <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10px] font-mono font-bold text-slate-600 shrink-0">
                                          S{s.id}
                                        </span>
                                      </div>
                                      <span
                                        className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide shrink-0 ${badgeCls}`}
                                      >
                                        {s.alert_status || 'NORMAL'}
                                      </span>
                                    </div>

                                    <div className="flex items-center justify-between gap-3">
                                      <div className={`text-3xl font-black tracking-tight ${levelCls}`}>
                                        {parseFloat(s.current_water_level || '0').toFixed(2)} m
                                      </div>
                                      <MiniWaveSparkline severity={sev} />
                                    </div>

                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 pt-1 border-t border-slate-100">
                                      {s.alert_flood_m && (
                                        <span className="inline-flex items-center gap-1">
                                          <span className="w-2 h-2 rounded-full bg-sky-500" />
                                          Alert: <strong className="text-slate-800">{s.alert_flood_m} m</strong>
                                        </span>
                                      )}
                                      <span className="inline-flex items-center gap-1">
                                        <span className="w-2 h-2 rounded-full bg-blue-500" />
                                        Minor: <strong className="text-slate-800">{s.minor_flood_m} m</strong>
                                      </span>
                                      <span className="inline-flex items-center gap-1">
                                        <span className="w-2 h-2 rounded-full bg-amber-500" />
                                        Major: <strong className="text-slate-800">{s.major_flood_m} m</strong>
                                      </span>
                                      <span className="inline-flex items-center gap-1">
                                        <span className="w-2 h-2 rounded-full bg-red-600" />
                                        Critical: <strong className="text-slate-800">{s.critical_flood_m} m</strong>
                                      </span>
                                    </div>

                                    <div className="text-[11px] text-slate-500 font-mono flex items-center gap-1.5">
                                      <i className="far fa-clock text-slate-400" />
                                      <span>Last sync: {s.recorded_at || 'N/A'}</span>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="overflow-x-auto">
                              <table className="w-full text-left text-xs border-collapse min-w-[680px]">
                                <thead>
                                  <tr className="border-b border-slate-200 text-slate-500 text-[11px] uppercase">
                                    <th className="py-2.5 px-3">Station</th>
                                    <th className="py-2.5 px-3">Water Level</th>
                                    <th className="py-2.5 px-3">Status</th>
                                    <th className="py-2.5 px-3">Thresholds (Minor / Major / Critical)</th>
                                    <th className="py-2.5 px-3">Last Sync</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                  {group.stations.map((s) => {
                                    const sev = getStationSeverity(s);
                                    const badgeCls =
                                      sev === 'critical'
                                        ? 'bg-red-600 text-white'
                                        : sev === 'warning'
                                        ? 'bg-amber-500 text-white'
                                        : 'bg-emerald-600 text-white';
                                    return (
                                      <tr key={s.id} className="hover:bg-slate-50">
                                        <td className="py-2.5 px-3 font-bold text-[#0F294A]">
                                          {s.name}{' '}
                                          <span className="ml-1 px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-mono text-slate-600">
                                            S{s.id}
                                          </span>
                                        </td>
                                        <td className="py-2.5 px-3 font-black text-base text-[#0F294A]">
                                          {parseFloat(s.current_water_level || '0').toFixed(2)} m
                                        </td>
                                        <td className="py-2.5 px-3">
                                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${badgeCls}`}>
                                            {s.alert_status || 'NORMAL'}
                                          </span>
                                        </td>
                                        <td className="py-2.5 px-3 font-mono text-slate-600">
                                          {s.minor_flood_m}m / {s.major_flood_m}m / {s.critical_flood_m}m
                                        </td>
                                        <td className="py-2.5 px-3 font-mono text-slate-500">{s.recorded_at || 'N/A'}</td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            </div>
          )}

          {/* Module 2: ML Forecast Runner, Auto-Scheduler & Accuracy */}
          {tab === 'ml' && (() => {
            const latestRun = scheduler?.history?.[0];
            const allAccStations = accuracyReport?.stations || [];
            const chartStations = allAccStations.filter(
              (s) => chartRiverFilter === 'all' || s.river_key === chartRiverFilter,
            );
            const filteredAccStations = allAccStations.filter(
              (s) => accRiverFilter === 'all' || s.river_key === accRiverFilter,
            );
            const displayedAccStations = showAllAccuracyRows
              ? filteredAccStations
              : filteredAccStations.slice(0, 7);

            const avgMetrics = (rows: typeof allAccStations) => {
              if (!rows.length) return { mae: 0, rmse: 0 };
              const mae = rows.reduce((acc, r) => acc + r.mae_m, 0) / rows.length;
              const rmse = rows.reduce((acc, r) => acc + r.rmse_m, 0) / rows.length;
              return { mae, rmse };
            };
            const overallErr = avgMetrics(allAccStations);
            const kelaniErr = avgMetrics(allAccStations.filter((s) => s.river_key === 'kelani'));
            const kaluErr = avgMetrics(allAccStations.filter((s) => s.river_key === 'kalu'));
            const nilwalaErr = avgMetrics(allAccStations.filter((s) => s.river_key === 'nilwala'));
            const mahaweliErr = avgMetrics(allAccStations.filter((s) => s.river_key === 'mahaweli'));

            const exportForecastCsv = () => {
              const headers = [
                'Station',
                'River',
                'Actual (m)',
                'Predicted (m)',
                'Error |Delta| (m)',
                'Live Accuracy %',
                'Validation %',
                'Status',
              ];
              const rows = filteredAccStations.map((s) => [
                `"${s.station_name.replace(/"/g, '""')}"`,
                s.river_key,
                s.actual_level_m.toFixed(2),
                s.predicted_level_m.toFixed(2),
                s.abs_error_m.toFixed(2),
                s.live_accuracy_pct.toFixed(1),
                s.validation_accuracy_pct.toFixed(1),
                `"${s.status_match ? `MATCH (${s.actual_status})` : `${s.actual_status} vs ${s.predicted_status}`}"`,
              ]);
              const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
              const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `floodmind-forecast-accuracy-${accRiverFilter}.csv`;
              a.click();
              URL.revokeObjectURL(url);
            };

            const saveSchedulerState = async (enabledVal: boolean) => {
              if (schedSendAlertEmails && schedAlertEmailScope === 'selected' && schedAlertEmailRivers.length === 0) {
                setNotice({
                  text: 'Please select at least one river for scheduled Auto-Alert Emails, or switch to All Rivers.',
                  ok: false,
                });
                return;
              }
              setSchedSaving(true);
              setNotice(null);
              try {
                const updated = await api.adminUpdateScheduler({
                  enabled: enabledVal,
                  interval_key: schedInterval,
                  river_key: schedRiver,
                  include_landslide_sync: schedLandslide,
                  auto_send_alert_emails: schedSendAlertEmails,
                  alert_email_scope: schedAlertEmailScope,
                  alert_email_rivers: schedAlertEmailRivers,
                });
                setScheduler(updated);
                setSchedEnabled(updated.enabled);
                const mailBadge = updated.auto_send_alert_emails
                  ? updated.alert_email_scope === 'selected'
                    ? ` + Auto-Alert Mail (${(updated.alert_email_rivers || []).map((r) => r.toUpperCase()).join(', ')})`
                    : ' + Auto-Alert Mail (ALL RIVERS)'
                  : '';
                setNotice({
                  text: `Scheduler saved: ${updated.enabled ? 'ENABLED' : 'PAUSED'} (${updated.interval_label}, ${updated.river_key.toUpperCase()}${updated.include_landslide_sync ? ' + DMC Landslide Auto-Sync' : ''}${mailBadge}) in ${updated.timezone}.`,
                  ok: true,
                });
              } catch {
                setNotice({ text: 'Failed to update ML scheduler.', ok: false });
              } finally {
                setSchedSaving(false);
              }
            };

            const toggleRiverSelection = (
              riverKey: string,
              current: string[],
              setter: (next: string[]) => void,
            ) => {
              if (current.includes(riverKey)) {
                setter(current.filter((r) => r !== riverKey));
              } else {
                setter([...current, riverKey]);
              }
            };

            return (
              <div className="space-y-5">
                {/* ML Page Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                      <i className="fas fa-brain text-lg" />
                    </div>
                    <div>
                      <h1 className="text-xl sm:text-2xl font-black text-[#0F294A]">
                        ML Forecast &amp; Auto-Scheduler
                      </h1>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Run XGBoost flood forecasts, automate predictions, and monitor model performance.
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold self-start sm:self-auto">
                    <i className="fas fa-microchip text-[11px]" />
                    <span>XGBoost Model v1.0</span>
                  </span>
                </div>

                {/* Top 4 ML KPI Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                      <i className="fas fa-bullseye text-lg" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-2xl font-black text-[#0F294A]">
                        {accuracyReport ? `${accuracyReport.overall_live_accuracy_pct.toFixed(1)}%` : '--'}
                      </div>
                      <div className="text-xs font-medium text-slate-500">Live Prediction Accuracy</div>
                      <div className="text-[11px] font-semibold text-emerald-600 mt-0.5">
                        Evaluated across {accuracyReport?.stations_evaluated ?? stations.length} stations
                      </div>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                      <i className="fas fa-layer-group text-lg" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-2xl font-black text-[#0F294A]">
                        {accuracyReport ? `${accuracyReport.overall_validation_accuracy_pct.toFixed(1)}%` : '--'}
                      </div>
                      <div className="text-xs font-medium text-slate-500">Holdout Validation</div>
                      <div className="text-[11px] font-semibold text-blue-600 mt-0.5">
                        48 Station-Day Models
                      </div>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                      <i className="fas fa-water text-lg" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-2xl font-black text-[#0F294A]">{rivers.length || 2} Rivers</div>
                      <div className="text-xs font-medium text-slate-500">Kelani, Kalu Ganga</div>
                      <div className="text-[11px] font-medium text-slate-500 mt-0.5 flex items-center gap-1">
                        <i className="fas fa-location-dot text-slate-400 text-[10px]" />
                        <span>{stations.length} Stations</span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                      <i className="fas fa-calendar-days text-lg" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-2xl font-black text-[#0F294A]">4 Days</div>
                      <div className="text-xs font-medium text-slate-500">Forecast Horizon</div>
                      <div className="text-[11px] font-medium text-slate-500 mt-0.5 flex items-center gap-1">
                        <i className="far fa-clock text-slate-400 text-[10px]" />
                        <span>96-hour prediction</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Weather Data Source Selector (Open-Meteo vs Google Weather API) */}
                {(() => {
                  const activeWeatherCfg = weatherConfig ?? {
                    provider: 'open-meteo' as const,
                    auto_fallback: true,
                    google_key_configured: false,
                    updated_at: null,
                    last_used_provider: null,
                    last_fallback_reason: null,
                  };
                  return (
                  <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200 text-blue-600 flex items-center justify-center shrink-0">
                          <i className="fas fa-cloud-sun-rain" />
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-[#0F294A]">Weather Forecast Data Source</h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Choose which weather API supplies 4-day rainfall, temperature &amp; humidity for ML forecasts.
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                        <span
                          className={`px-2.5 py-1 rounded-full border ${
                            activeWeatherCfg.google_key_configured
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                              : 'bg-amber-50 border-amber-200 text-amber-800'
                          }`}
                        >
                          {activeWeatherCfg.google_key_configured
                            ? 'Google Weather Key Configured'
                            : 'Google Key Missing in backend/.env'}
                        </span>
                        {activeWeatherCfg.last_used_provider && (
                          <span className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-700">
                            Last used: {activeWeatherCfg.last_used_provider === 'google' ? 'Google Weather' : 'Open-Meteo'}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {[
                        {
                          key: 'open-meteo' as const,
                          title: 'Open-Meteo Weather Forecast API',
                          desc: 'Free & unlimited — no API key or billing required.',
                          icon: 'fa-wind',
                        },
                        {
                          key: 'google' as const,
                          title: 'Google Maps Platform Weather API',
                          desc: '10,000 free requests/month (requires GOOGLE_WEATHER_API_KEY in backend/.env).',
                          icon: 'fa-cloud',
                        },
                      ].map((opt) => {
                        const active = activeWeatherCfg.provider === opt.key;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            disabled={weatherSaving}
                            onClick={async () => {
                              setWeatherSaving(true);
                              setNotice(null);
                              try {
                                const updated = await api.adminUpdateWeatherProvider({
                                  provider: opt.key,
                                  auto_fallback: activeWeatherCfg.auto_fallback,
                                });
                                setWeatherConfig(updated);
                                setNotice({
                                  text: `Weather API switched to ${opt.title}.`,
                                  ok: true,
                                });
                              } catch {
                                setNotice({ text: 'Failed to update weather API provider.', ok: false });
                              } finally {
                                setWeatherSaving(false);
                              }
                            }}
                            className={`text-left rounded-xl p-3.5 border transition cursor-pointer disabled:opacity-60 flex items-start gap-3 ${
                              active
                                ? 'bg-blue-50/80 border-blue-500 shadow-xs'
                                : 'bg-white border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            <span
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                active ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              <i className={`fas ${opt.icon} text-xs`} />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-[#0F294A]">{opt.title}</span>
                                {active && (
                                  <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-bold">
                                    Active
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 mt-0.5">{opt.desc}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={activeWeatherCfg.auto_fallback}
                          disabled={weatherSaving}
                          onChange={async (e) => {
                            const nextFallback = e.target.checked;
                            setWeatherSaving(true);
                            try {
                              const updated = await api.adminUpdateWeatherProvider({
                                provider: activeWeatherCfg.provider,
                                auto_fallback: nextFallback,
                              });
                              setWeatherConfig(updated);
                            } finally {
                              setWeatherSaving(false);
                            }
                          }}
                          className="w-4 h-4 accent-blue-600 cursor-pointer"
                        />
                        <span>
                          Auto-fallback to <strong>Open-Meteo</strong> if Google Weather free quota ends or fails
                        </span>
                      </label>

                      {activeWeatherCfg.last_fallback_reason && (
                        <span className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
                          {activeWeatherCfg.last_fallback_reason}
                        </span>
                      )}
                    </div>
                  </div>
                  );
                })()}

                {/* Forecast Runner & Automated Scheduler Panels */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {/* Left: Manual River-Scoped ML Runner */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col justify-between space-y-4">
                    <div className="space-y-4">
                      <div className="flex items-start gap-3">
                        <div className="w-9 h-9 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                          <i className="fas fa-play text-xs ml-0.5" />
                        </div>
                        <div>
                          <h3 className="text-base font-bold text-[#0F294A]">
                            Run 4-Day XGBoost Flood Forecast
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Generate the latest water level predictions for selected rivers.
                          </p>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1.5">River Scope</label>
                        <select value={mlRunRiver} onChange={(e) => setMlRunRiver(e.target.value)} className={inputCls}>
                          <option value="all">All Rivers (Kelani, Kalu, Nilwala &amp; Mahaweli)</option>
                          <option value="all_with_landslide">All Rivers + DMC Landslide Auto-Sync</option>
                          <option value="kelani">Kelani River (7 Gauging Stations)</option>
                          <option value="kalu">Kalu Ganga (5 Gauging Stations)</option>
                          <option value="nilwala">Nilwala Ganga (4 Gauging Stations)</option>
                          <option value="mahaweli">Mahaweli Ganga (5 Gauging Stations)</option>
                          <option value="landslide_only">DMC Landslide Auto-Script Only</option>
                        </select>
                      </div>

                      {mlRunRiver !== 'landslide_only' && mlRunRiver !== 'all_with_landslide' && (
                        <label className="flex items-center gap-2.5 text-xs text-slate-700 bg-amber-50/70 border border-amber-200 rounded-xl px-3 py-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={mlRunLandslide}
                            onChange={(e) => setMlRunLandslide(e.target.checked)}
                            className="w-4 h-4 accent-amber-600 cursor-pointer"
                          />
                          <span>
                            Also run <strong>DMC Landslide Auto-Script</strong> (new reports only, auto-delete PDFs)
                          </span>
                        </label>
                      )}

                      {mlRunRiver !== 'landslide_only' && (
                        <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3 space-y-2.5">
                          <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={mlSendAlertEmails}
                              onChange={(e) => setMlSendAlertEmails(e.target.checked)}
                              className="w-4 h-4 mt-0.5 accent-rose-600 cursor-pointer shrink-0"
                            />
                            <span>
                              <strong>Auto-Send Flood Risk Alert Emails</strong> after storing predictions — automatically notifies registered users in station areas reaching{' '}
                              <span className="font-semibold text-rose-700">Alert, Minor, Major, or Critical</span> risk.
                            </span>
                          </label>

                          {mlSendAlertEmails && (
                            <div className="pl-6 space-y-2 pt-1 border-t border-rose-200/70">
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setMlAlertEmailScope('all')}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
                                    mlAlertEmailScope === 'all'
                                      ? 'bg-rose-600 border-rose-600 text-white'
                                      : 'bg-white border-rose-200 text-slate-700 hover:bg-rose-50'
                                  }`}
                                >
                                  All Rivers
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setMlAlertEmailScope('selected')}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
                                    mlAlertEmailScope === 'selected'
                                      ? 'bg-rose-600 border-rose-600 text-white'
                                      : 'bg-white border-rose-200 text-slate-700 hover:bg-rose-50'
                                  }`}
                                >
                                  Selected Rivers Only
                                </button>
                              </div>

                              {mlAlertEmailScope === 'selected' && (
                                <div className="flex flex-wrap gap-1.5">
                                  {CORE_RIVERS.map((rv) => {
                                    const active = mlAlertEmailRivers.includes(rv.key);
                                    return (
                                      <button
                                        key={rv.key}
                                        type="button"
                                        onClick={() =>
                                          toggleRiverSelection(rv.key, mlAlertEmailRivers, setMlAlertEmailRivers)
                                        }
                                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer inline-flex items-center gap-1.5 transition ${
                                          active
                                            ? 'bg-[#0F294A] border-[#0F294A] text-white'
                                            : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                                        }`}
                                      >
                                        <i className={`fas ${active ? 'fa-check' : 'fa-plus'} text-[9px]`} />
                                        <span>{rv.label}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={mlRunning}
                        onClick={async () => {
                          if (
                            mlRunRiver !== 'landslide_only' &&
                            mlSendAlertEmails &&
                            mlAlertEmailScope === 'selected' &&
                            mlAlertEmailRivers.length === 0
                          ) {
                            setNotice({
                              text: 'Please select at least one river for Auto-Alert Emails, or switch to All Rivers.',
                              ok: false,
                            });
                            return;
                          }
                          setMlRunning(true);
                          setNotice(null);
                          try {
                            const runLandslide =
                              mlRunRiver === 'landslide_only' ||
                              mlRunRiver === 'all_with_landslide' ||
                              mlRunLandslide;
                            const riverTarget =
                              mlRunRiver === 'all_with_landslide' ? 'all' : mlRunRiver;

                            let mlMsg = '';
                            let mailMsg = '';
                            let lsMsg = '';
                            let ok = true;

                            if (mlRunRiver !== 'landslide_only') {
                              const res = await api.runPredictions(riverTarget, {
                                send_alert_emails: mlSendAlertEmails,
                                alert_email_scope: mlAlertEmailScope,
                                alert_email_rivers: mlAlertEmailRivers,
                              });
                              if (res.success) {
                                mlMsg = `ML Forecast (${res.river_key.toUpperCase()}): ${res.predictions_generated} predictions (${res.stations_processed} stations)`;
                                if (res.alert_mail?.enabled) {
                                  mailMsg =
                                    res.alert_mail.risk_stations > 0
                                      ? `Auto-Alert Mail: ${res.alert_mail.sent} sent / ${res.alert_mail.failed} failed (${res.alert_mail.risk_stations} risk station${res.alert_mail.risk_stations === 1 ? '' : 's'})`
                                      : `Auto-Alert Mail: 0 risk stations detected`;
                                }
                              } else {
                                ok = false;
                                mlMsg = 'ML forecast failed';
                              }
                            }

                            if (runLandslide) {
                              const ls = await api.adminSyncLandslides(5, true);
                              lsMsg = `Landslide DMC Sync: ${ls.newly_saved} new saved, ${ls.skipped_existing} skipped, ${ls.deleted_pdfs} PDFs deleted`;
                              if (!ls.success && mlRunRiver === 'landslide_only') ok = false;
                            }

                            setNotice({
                              text: [mlMsg, mailMsg, lsMsg].filter(Boolean).join(' • '),
                              ok,
                            });
                            await refreshAdminData();
                          } catch {
                            setNotice({ text: 'Error triggering ML / Landslide pipeline on Python backend.', ok: false });
                          } finally {
                            setMlRunning(false);
                          }
                        }}
                        className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-bold tracking-wide text-white cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2 shadow-xs transition"
                      >
                        <i className={`fas ${mlRunning ? 'fa-spinner fa-spin' : 'fa-play'}`} />
                        <span>
                          {mlRunning
                            ? 'Running Pipeline...'
                            : mlRunRiver === 'landslide_only'
                              ? 'Run DMC Landslide Auto-Script Now'
                              : 'Run 4-Day Forecast Now'}
                        </span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100 text-xs">
                      <div className="flex items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5">
                        <i className="far fa-clock text-slate-400" />
                        <div className="min-w-0">
                          <div className="text-[10px] text-slate-500">Last run</div>
                          <div className="font-semibold text-[#0F294A] truncate font-mono text-[11px]">
                            {latestRun?.executed_at || scheduler?.last_run_at || 'Not run yet'}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5">
                        <i className="fas fa-layer-group text-slate-400" />
                        <div className="min-w-0">
                          <div className="text-[10px] text-slate-500">Predictions</div>
                          <div className="font-semibold text-[#0F294A] truncate text-[11px]">
                            {latestRun
                              ? `${latestRun.predictions_generated} (${stations.length} stations × 4d)`
                              : `${stations.length * 4} (${stations.length} × 4d)`}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5">
                        <i className="fas fa-circle-check text-emerald-600" />
                        <div className="min-w-0">
                          <div className="text-[10px] text-slate-500">Status</div>
                          <div className="font-semibold text-emerald-700 text-[11px]">
                            {mlRunning ? 'Running' : latestRun ? 'Completed' : 'Ready'}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right: Automated Scheduler */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-3">
                        <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200 text-blue-600 flex items-center justify-center shrink-0">
                          <i className="fas fa-calendar-check" />
                        </div>
                        <div>
                          <h3 className="text-base font-bold text-[#0F294A]">Automated ML Model Scheduler</h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Run predictions automatically at a fixed interval (Asia/Colombo).
                          </p>
                        </div>
                      </div>
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 shrink-0 border ${
                          schedEnabled
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : 'bg-red-50 border-red-200 text-red-700'
                        }`}
                      >
                        <i className={`fas ${schedEnabled ? 'fa-circle-check' : 'fa-pause-circle'}`} />
                        <span>{schedEnabled ? 'Enabled' : 'Paused'}</span>
                      </span>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1.5">Scheduled River Basin</label>
                      <select value={schedRiver} onChange={(e) => setSchedRiver(e.target.value)} className={inputCls}>
                        <option value="all">All Rivers (Kelani, Kalu, Nilwala &amp; Mahaweli)</option>
                        <option value="kelani">Kelani River Only</option>
                        <option value="kalu">Kalu Ganga Only</option>
                        <option value="nilwala">Nilwala Ganga Only</option>
                        <option value="mahaweli">Mahaweli Ganga Only</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1.5">Run Interval</label>
                      <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                        {SCHEDULER_OPTIONS.map((opt) => (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => setSchedInterval(opt.key)}
                            className={`py-2 px-2 rounded-xl text-[11px] font-bold border cursor-pointer transition ${
                              schedInterval === opt.key
                                ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="flex items-center gap-2.5 text-xs text-slate-700 bg-amber-50/70 border border-amber-200 rounded-xl px-3 py-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={schedLandslide}
                        onChange={(e) => setSchedLandslide(e.target.checked)}
                        className="w-4 h-4 accent-amber-600 cursor-pointer"
                      />
                      <span>
                        Also run <strong>DMC Landslide Auto-Script</strong> on every scheduled run (fetches new reports only, no duplicates, auto-deletes PDFs)
                      </span>
                    </label>

                    {/* Scheduled Auto-Alert Email Controls */}
                    <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3 space-y-2.5">
                      <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={schedSendAlertEmails}
                          onChange={(e) => setSchedSendAlertEmails(e.target.checked)}
                          className="w-4 h-4 mt-0.5 accent-rose-600 cursor-pointer shrink-0"
                        />
                        <span>
                          <strong>Auto-Send Flood Risk Alert Emails</strong> on every scheduled run (and DMC ingest) when stations reach{' '}
                          <span className="font-semibold text-rose-700">Alert, Minor, Major, or Critical</span> risk.
                        </span>
                      </label>

                      {schedSendAlertEmails && (
                        <div className="pl-6 space-y-2 pt-1 border-t border-rose-200/70">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setSchedAlertEmailScope('all')}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
                                schedAlertEmailScope === 'all'
                                  ? 'bg-rose-600 border-rose-600 text-white'
                                  : 'bg-white border-rose-200 text-slate-700 hover:bg-rose-50'
                              }`}
                            >
                              All Rivers
                            </button>
                            <button
                              type="button"
                              onClick={() => setSchedAlertEmailScope('selected')}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
                                schedAlertEmailScope === 'selected'
                                  ? 'bg-rose-600 border-rose-600 text-white'
                                  : 'bg-white border-rose-200 text-slate-700 hover:bg-rose-50'
                              }`}
                            >
                              Selected Rivers Only
                            </button>
                          </div>

                          {schedAlertEmailScope === 'selected' && (
                            <div className="flex flex-wrap gap-1.5">
                              {CORE_RIVERS.map((rv) => {
                                const active = schedAlertEmailRivers.includes(rv.key);
                                return (
                                  <button
                                    key={rv.key}
                                    type="button"
                                    onClick={() =>
                                      toggleRiverSelection(rv.key, schedAlertEmailRivers, setSchedAlertEmailRivers)
                                    }
                                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer inline-flex items-center gap-1.5 transition ${
                                      active
                                        ? 'bg-[#0F294A] border-[#0F294A] text-white'
                                        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                                    }`}
                                  >
                                    <i className={`fas ${active ? 'fa-check' : 'fa-plus'} text-[9px]`} />
                                    <span>{rv.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}

                      {scheduler?.last_alert_mail && (
                        <div className="text-[11px] text-slate-600 bg-white/80 border border-rose-200/70 rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2">
                          <span className="truncate">
                            <i className="fas fa-envelope-open-text text-rose-600 mr-1.5" />
                            Last Auto-Mail: <strong>{scheduler.last_alert_mail.sent} sent</strong> ({scheduler.last_alert_mail.risk_stations} risk station{scheduler.last_alert_mail.risk_stations === 1 ? '' : 's'})
                          </span>
                          <span className="font-mono text-[10px] uppercase text-slate-500 shrink-0">
                            {scheduler.last_alert_mail.scope}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 border border-slate-200 p-3 rounded-xl">
                      <div className="flex items-center gap-2.5">
                        <i className="far fa-clock text-slate-400" />
                        <div>
                          <div className="text-[10px] text-slate-500">Last Execution</div>
                          <div className="text-[#0F294A] font-semibold font-mono text-[11px] mt-0.5">
                            {scheduler?.last_run_at || 'Not run yet'}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <i className="far fa-calendar text-slate-400" />
                        <div>
                          <div className="text-[10px] text-slate-500">Next Execution</div>
                          <div className="text-blue-700 font-semibold font-mono text-[11px] mt-0.5">
                            {scheduler?.next_run_at || 'Not scheduled (paused)'}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={schedSaving}
                        onClick={() => saveSchedulerState(schedEnabled)}
                        className="flex-1 min-w-[180px] py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-bold text-white cursor-pointer disabled:opacity-60 shadow-xs inline-flex items-center justify-center gap-2 transition"
                      >
                        <i className="fas fa-floppy-disk" />
                        <span>{schedSaving ? 'Saving...' : 'Save Automated Schedule'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={schedSaving}
                        onClick={() => saveSchedulerState(!schedEnabled)}
                        className={`py-2.5 px-4 rounded-xl border text-xs font-bold cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-2 transition ${
                          schedEnabled
                            ? 'bg-red-50 border-red-200 text-red-700 hover:bg-red-100'
                            : 'bg-white border-slate-200 text-blue-700 hover:bg-blue-50'
                        }`}
                      >
                        <i className={`fas ${schedEnabled ? 'fa-pause' : 'fa-play'}`} />
                        <span>{schedEnabled ? 'Pause Scheduler' : 'Enable Scheduler'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Actual vs Predicted Chart + Separate Model Performance Metrics */}
                {accuracyReport && (
                  <div className="grid grid-cols-1 lg:grid-cols-[1.45fr_1fr] gap-5">
                    {/* Chart Card */}
                    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-start gap-2.5">
                          <i className="fas fa-chart-column text-blue-600 text-base mt-1" />
                          <div>
                            <h3 className="text-base font-bold text-[#0F294A]">
                              Prediction vs Actual Water Level
                            </h3>
                            <p className="text-xs text-slate-500">
                              Actual vs. ML predicted water levels (latest run)
                            </p>
                          </div>
                        </div>

                        <select
                          value={chartRiverFilter}
                          onChange={(e) => setChartRiverFilter(e.target.value)}
                          className="bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-semibold text-[#0F294A] focus:outline-none focus:border-blue-600"
                        >
                          <option value="kelani">Kelani River</option>
                          <option value="kalu">Kalu Ganga</option>
                          <option value="nilwala">Nilwala Ganga</option>
                          <option value="mahaweli">Mahaweli Ganga</option>
                          <option value="all">All Rivers</option>
                        </select>
                      </div>

                      <div className="h-64 w-full">
                        {chartStations.length > 0 ? (
                          <Line
                            data={{
                              labels: chartStations.map((s) =>
                                s.station_name.replace(/^Station \d+\s*-\s*/i, ''),
                              ),
                              datasets: [
                                {
                                  label: 'Actual Water Level',
                                  data: chartStations.map((s) => Number(s.actual_level_m.toFixed(2))),
                                  borderColor: '#2563EB',
                                  backgroundColor: 'rgba(37, 99, 235, 0.12)',
                                  fill: true,
                                  tension: 0.25,
                                  pointRadius: 4,
                                  pointBackgroundColor: '#2563EB',
                                  borderWidth: 2.5,
                                },
                                {
                                  label: 'ML Predicted Water Level',
                                  data: chartStations.map((s) => Number(s.predicted_level_m.toFixed(2))),
                                  borderColor: '#7C3AED',
                                  backgroundColor: '#FFFFFF',
                                  borderDash: [5, 4],
                                  fill: false,
                                  tension: 0.25,
                                  pointRadius: 4,
                                  pointBackgroundColor: '#FFFFFF',
                                  pointBorderColor: '#7C3AED',
                                  pointBorderWidth: 2,
                                  borderWidth: 2,
                                },
                              ],
                            }}
                            options={{
                              responsive: true,
                              maintainAspectRatio: false,
                              plugins: {
                                legend: {
                                  position: 'bottom',
                                  labels: {
                                    usePointStyle: true,
                                    boxWidth: 8,
                                    color: '#334155',
                                    font: { size: 11, weight: 'bold' },
                                  },
                                },
                              },
                              scales: {
                                y: {
                                  beginAtZero: true,
                                  title: {
                                    display: true,
                                    text: 'Water Level (m)',
                                    color: '#64748B',
                                    font: { size: 11 },
                                  },
                                  grid: { color: 'rgba(148, 163, 184, 0.2)' },
                                  ticks: { color: '#64748B', font: { size: 11 } },
                                },
                                x: {
                                  grid: { display: false },
                                  ticks: { color: '#475569', font: { size: 10 } },
                                },
                              },
                            }}
                          />
                        ) : (
                          <div className="h-full flex items-center justify-center text-xs text-slate-400">
                            No station comparison data available for this river.
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Separate Model Performance Metrics Card */}
                    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
                      <div className="flex items-start gap-2.5">
                        <i className="fas fa-award text-blue-600 text-base mt-1" />
                        <div>
                          <h3 className="text-base font-bold text-[#0F294A]">Model Performance</h3>
                          <p className="text-xs text-slate-500">Model accuracy and error metrics.</p>
                        </div>
                      </div>

                      <div className="space-y-3">
                        {[
                          {
                            name: 'Overall (All Rivers)',
                            pct: accuracyReport.overall_live_accuracy_pct,
                            mae: overallErr.mae,
                            rmse: overallErr.rmse,
                            pctColor: 'text-emerald-600',
                          },
                          {
                            name: 'Kelani River Basin',
                            pct: accuracyReport.kelani_accuracy_pct,
                            mae: kelaniErr.mae,
                            rmse: kelaniErr.rmse,
                            pctColor: 'text-blue-600',
                          },
                          {
                            name: 'Kalu Ganga Basin',
                            pct: accuracyReport.kalu_accuracy_pct,
                            mae: kaluErr.mae,
                            rmse: kaluErr.rmse,
                            pctColor: 'text-emerald-600',
                          },
                          {
                            name: 'Nilwala Ganga Basin',
                            pct: accuracyReport.nilwala_accuracy_pct ?? 0,
                            mae: nilwalaErr.mae,
                            rmse: nilwalaErr.rmse,
                            pctColor: 'text-teal-600',
                          },
                          {
                            name: 'Mahaweli Ganga Basin',
                            pct: accuracyReport.mahaweli_accuracy_pct ?? 0,
                            mae: mahaweliErr.mae,
                            rmse: mahaweliErr.rmse,
                            pctColor: 'text-indigo-600',
                          },
                        ].map((m) => (
                          <div
                            key={m.name}
                            className="bg-slate-50/80 border border-slate-200 rounded-xl px-4 py-3.5 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <i className="fas fa-water text-blue-600 text-sm shrink-0" />
                              <span className="text-sm font-bold text-[#0F294A] truncate">{m.name}</span>
                            </div>
                            <div className="flex items-center gap-4 shrink-0">
                              <span className={`text-xl font-black ${m.pctColor}`}>{m.pct.toFixed(1)}%</span>
                              <div className="text-[11px] font-mono text-slate-600 text-right leading-tight">
                                <div>
                                  MAE: <strong className="text-[#0F294A]">{m.mae.toFixed(2)} m</strong>
                                </div>
                                <div>
                                  RMSE: <strong className="text-[#0F294A]">{m.rmse.toFixed(2)} m</strong>
                                </div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Station-wise Forecast Results Table */}
                {accuracyReport && (
                  <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="flex items-start gap-2.5">
                        <i className="fas fa-table-list text-blue-600 text-base mt-1" />
                        <div>
                          <h3 className="text-base font-bold text-[#0F294A]">Station-wise Forecast Results</h3>
                          <p className="text-xs text-slate-500">
                            Current water level, predicted level, error, and accuracy for each station.
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                        {[
                          ['all', 'All Rivers'],
                          ['kelani', 'Kelani River'],
                          ['kalu', 'Kalu Ganga'],
                          ['nilwala', 'Nilwala Ganga'],
                          ['mahaweli', 'Mahaweli Ganga'],
                        ].map(([rk, lbl]) => (
                          <button
                            key={rk}
                            type="button"
                            onClick={() => {
                              setAccRiverFilter(rk);
                              setShowAllAccuracyRows(false);
                            }}
                            className={`px-3 py-1.5 rounded-xl border cursor-pointer transition ${
                              accRiverFilter === rk
                                ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={exportForecastCsv}
                          className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer transition"
                        >
                          <i className="fas fa-download text-slate-400" />
                          <span>Export</span>
                        </button>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse min-w-[820px]">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-500 text-[11px] font-semibold">
                            <th className="py-2.5 px-3 w-10">#</th>
                            <th className="py-2.5 px-3">Station</th>
                            <th className="py-2.5 px-3">River</th>
                            <th className="py-2.5 px-3">Actual</th>
                            <th className="py-2.5 px-3">Predicted (m)</th>
                            <th className="py-2.5 px-3">Error |Δ|</th>
                            <th className="py-2.5 px-3">Live Accuracy</th>
                            <th className="py-2.5 px-3">Validation</th>
                            <th className="py-2.5 px-3">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {displayedAccStations.map((s, idx) => {
                            const statusUpper = `${s.actual_status} ${s.predicted_status}`.toUpperCase();
                            const isCritical = statusUpper.includes('CRITICAL');
                            const isMatch = s.status_match && !isCritical;
                            const statusPillCls = isCritical
                              ? 'bg-red-50 border-red-200 text-red-700'
                              : isMatch
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                              : 'bg-amber-50 border-amber-200 text-amber-800';
                            const accColor =
                              s.live_accuracy_pct >= 85
                                ? 'text-emerald-700'
                                : s.live_accuracy_pct >= 70
                                ? 'text-blue-700'
                                : 'text-amber-700';
                            const barColor =
                              s.live_accuracy_pct >= 85
                                ? 'bg-emerald-500'
                                : s.live_accuracy_pct >= 70
                                ? 'bg-blue-500'
                                : 'bg-amber-500';

                            return (
                              <tr key={s.station_id} className="hover:bg-slate-50/80">
                                <td className="py-3 px-3 text-slate-400 font-mono">{idx + 1}</td>
                                <td className="py-3 px-3 font-bold text-[#0F294A]">
                                  <div>{s.station_name}</div>
                                  <div className="text-[10px] font-mono font-normal text-slate-400">
                                    Sync: {s.actual_recorded_at || 'N/A'}
                                  </div>
                                </td>
                                <td className="py-3 px-3">
                                  <span className="px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 font-semibold capitalize">
                                    {s.river_key}
                                  </span>
                                </td>
                                <td className="py-3 px-3 font-bold text-[#0F294A] font-mono">
                                  {s.actual_level_m.toFixed(2)} m
                                </td>
                                <td className="py-3 px-3 font-bold text-[#0F294A] font-mono">
                                  {s.predicted_level_m.toFixed(2)} m{' '}
                                  <span className="text-[10px] font-normal text-slate-400">
                                    (D+{s.prediction_day})
                                  </span>
                                </td>
                                <td className="py-3 px-3 font-mono text-slate-700">
                                  {s.abs_error_m.toFixed(2)} m
                                </td>
                                <td className="py-3 px-3">
                                  <div className="flex items-center gap-2">
                                    <div className="w-20 h-2 bg-slate-200 rounded-full overflow-hidden">
                                      <div
                                        className={`h-full rounded-full ${barColor}`}
                                        style={{ width: `${Math.min(100, s.live_accuracy_pct)}%` }}
                                      />
                                    </div>
                                    <span className={`font-bold font-mono ${accColor}`}>
                                      {s.live_accuracy_pct.toFixed(1)}%
                                    </span>
                                  </div>
                                </td>
                                <td className="py-3 px-3 font-mono font-semibold text-slate-700">
                                  {s.validation_accuracy_pct.toFixed(1)}%
                                </td>
                                <td className="py-3 px-3">
                                  <span
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] border font-semibold ${statusPillCls}`}
                                  >
                                    <i
                                      className={`fas ${
                                        isCritical
                                          ? 'fa-triangle-exclamation'
                                          : isMatch
                                          ? 'fa-check'
                                          : 'fa-triangle-exclamation'
                                      } text-[10px]`}
                                    />
                                    <span>
                                      {s.status_match
                                        ? `MATCH (${s.actual_status})`
                                        : `${s.actual_status} vs ${s.predicted_status}`}
                                    </span>
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-500">
                      <span>
                        Showing {displayedAccStations.length} of {filteredAccStations.length} stations
                      </span>
                      {filteredAccStations.length > 7 && (
                        <button
                          type="button"
                          onClick={() => setShowAllAccuracyRows((prev) => !prev)}
                          className="text-blue-600 hover:text-blue-700 font-bold cursor-pointer inline-flex items-center gap-1"
                        >
                          <span>
                            {showAllAccuracyRows
                              ? 'Show Fewer Stations'
                              : `View All ${filteredAccStations.length} Stations →`}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Module 3: Rivers Management */}
          {tab === 'rivers' && (() => {
            const activeRiver =
              rivers.find((r) => r.key.toLowerCase() === selectedRiverKey.toLowerCase()) ||
              rivers[0] || {
                id: 1,
                key: 'kelani',
                name: 'Kelani River',
                latitude: 6.9481,
                longitude: 79.96,
                is_active: true,
              };

            const filteredRivers = rivers.filter((r) => {
              const q = riverSearch.trim().toLowerCase();
              return !q || r.name.toLowerCase().includes(q) || r.key.toLowerCase().includes(q);
            });

            const riverStations = stations.filter(
              (s) => (s.river_key || 'kelani').toLowerCase() === activeRiver.key.toLowerCase(),
            );

            const filteredRiverStations = riverStations.filter((s) => {
              const q = stationSearch.trim().toLowerCase();
              if (!q) return true;
              const zone = locations.find((z) => z.station_id === s.id);
              return (
                s.name.toLowerCase().includes(q) ||
                `s${s.id}`.includes(q) ||
                (zone?.gn_zone || '').toLowerCase().includes(q) ||
                (zone?.district || '').toLowerCase().includes(q)
              );
            });

            const levels = riverStations.map((s) => parseFloat(s.current_water_level || '0')).filter(Number.isFinite);
            const minLevel = levels.length ? Math.min(...levels) : 0;
            const maxLevel = levels.length ? Math.max(...levels) : 0;
            const avgLevel = levels.length ? levels.reduce((a, b) => a + b, 0) / levels.length : 0;

            const hasCritical = riverStations.some((s) => getStationSeverity(s) === 'critical');
            const hasWarning = riverStations.some((s) => getStationSeverity(s) === 'warning');
            const overallStatus = hasCritical ? 'Critical' : hasWarning ? 'Warning' : 'Normal';
            const overallStatusColor = hasCritical
              ? 'text-red-600'
              : hasWarning
              ? 'text-amber-600'
              : 'text-emerald-600';

            const zonesForDistrict = Array.from(
              new Set(
                locations
                  .filter((l) => !newStationDistrict || l.district === newStationDistrict)
                  .map((l) => l.gn_zone),
              ),
            ).sort();

            return (
              <div className="space-y-5">
                {/* Header + Info Callout + 4 Summary KPIs */}
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-4">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                        <i className="fas fa-water text-lg" />
                      </div>
                      <div>
                        <h1 className="text-xl sm:text-2xl font-black text-[#0F294A]">Rivers Management</h1>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Manage rivers, their stations, GN zones, and districts. Water levels depend on Stations.
                        </p>
                      </div>
                    </div>

                    <div className="px-3.5 py-2 rounded-xl bg-blue-50/90 border border-blue-200 text-xs text-blue-900 flex items-center gap-2">
                      <i className="fas fa-circle-info text-blue-600 shrink-0" />
                      <span>
                        Water levels depend on the <strong>Station</strong> (not the River).
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0">
                    {[
                      { label: 'Rivers', value: rivers.length, icon: 'fa-water', badge: 'bg-blue-50 text-blue-600' },
                      { label: 'Stations', value: stations.length, icon: 'fa-location-dot', badge: 'bg-indigo-50 text-indigo-600' },
                      { label: 'GN Zones', value: locations.length, icon: 'fa-landmark', badge: 'bg-purple-50 text-purple-600' },
                      { label: 'Districts', value: districts.length, icon: 'fa-map', badge: 'bg-sky-50 text-sky-600' },
                    ].map((card) => (
                      <div
                        key={card.label}
                        className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 shadow-xs flex items-center gap-2.5"
                      >
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${card.badge}`}>
                          <i className={`fas ${card.icon} text-xs`} />
                        </div>
                        <div>
                          <div className="text-base font-black text-[#0F294A] leading-none">{card.value}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">{card.label}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Sub-navigation Pills */}
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { key: 'rivers', label: 'Rivers', icon: 'fa-water' },
                    { key: 'stations', label: 'Stations', icon: 'fa-location-dot' },
                    { key: 'zones', label: 'GN Zones', icon: 'fa-layer-group' },
                    { key: 'districts', label: 'Districts', icon: 'fa-building-columns' },
                  ].map((st) => {
                    const active = riversSubTab === st.key;
                    return (
                      <button
                        key={st.key}
                        type="button"
                        onClick={() => setRiversSubTab(st.key as typeof riversSubTab)}
                        className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition ${
                          active
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <i className={`fas ${st.icon} text-[11px] ${active ? 'text-white' : 'text-slate-500'}`} />
                        <span>{st.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Sub-tab 1: 3-Column Rivers + Stations + Contextual Form */}
                {riversSubTab === 'rivers' && (
                  <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] xl:grid-cols-[240px_1fr_290px] gap-4 items-start">
                    {/* Left Column: Rivers List */}
                    <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-extrabold text-[#0F294A]">Rivers ({rivers.length})</h3>
                        <button
                          type="button"
                          onClick={() => setRiverFormMode('river')}
                          className="text-[11px] font-bold text-blue-600 hover:text-blue-700 cursor-pointer"
                        >
                          + Add River
                        </button>
                      </div>

                      <div className="relative">
                        <i className="fas fa-search text-slate-400 text-xs absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          value={riverSearch}
                          onChange={(e) => setRiverSearch(e.target.value)}
                          placeholder="Search river by name or key..."
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-2 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500"
                        />
                      </div>

                      <div className="space-y-2">
                        {filteredRivers.map((r) => {
                          const isSelected = r.key.toLowerCase() === activeRiver.key.toLowerCase();
                          const linkedCount = stations.filter(
                            (s) => (s.river_key || 'kelani').toLowerCase() === r.key.toLowerCase(),
                          ).length;
                          return (
                            <button
                              key={r.key}
                              type="button"
                              onClick={() => setSelectedRiverKey(r.key)}
                              className={`w-full text-left rounded-xl p-3 border transition cursor-pointer flex items-center justify-between gap-2 ${
                                isSelected
                                  ? 'bg-blue-50/80 border-blue-400 shadow-xs'
                                  : 'bg-white border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                                    isSelected ? 'bg-blue-600 text-white' : 'bg-sky-50 text-blue-600'
                                  }`}
                                >
                                  <i className="fas fa-water text-xs" />
                                </span>
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-[#0F294A] truncate">{r.name}</div>
                                  <div className="text-[11px] font-mono text-slate-500 truncate">Key: {r.key}</div>
                                </div>
                              </div>
                              <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[10px] font-semibold text-slate-600 shrink-0">
                                {linkedCount} {linkedCount === 1 ? 'Station' : 'Stations'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Center Column: Selected River Details + Stations Table */}
                    <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                            <i className="fas fa-water text-xs" />
                          </span>
                          <h2 className="text-lg font-black text-[#0F294A]">{activeRiver.name}</h2>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setRiverFormMode('river');
                              setNotice({
                                text: `Editing "${activeRiver.name}" in Firestore requires a backend update endpoint; you can add new rivers on the right.`,
                                ok: true,
                              });
                            }}
                            className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <i className="fas fa-pen text-[11px] text-slate-500" />
                            <span>Edit River</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setNotice({
                                text: `Delete river is disabled in UI to protect linked stations & historical logs for "${activeRiver.name}".`,
                                ok: false,
                              })
                            }
                            className="px-3 py-1.5 rounded-xl bg-red-50 border border-red-200 hover:bg-red-100 text-xs font-semibold text-red-600 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <i className="fas fa-trash text-[11px]" />
                            <span>Delete River</span>
                          </button>
                        </div>
                      </div>

                      {/* 4 River Summary Boxes */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center gap-2.5">
                          <i className="fas fa-location-dot text-slate-500 text-sm" />
                          <div>
                            <div className="text-[11px] text-slate-500">Stations</div>
                            <div className="text-base font-black text-[#0F294A]">{riverStations.length}</div>
                          </div>
                        </div>
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center gap-2.5">
                          <i className="fas fa-water text-blue-600 text-sm" />
                          <div>
                            <div className="text-[11px] text-slate-500">Water Level (Live)</div>
                            <div className="text-sm font-black text-[#0F294A]">
                              {riverStations.length ? `${minLevel.toFixed(2)} – ${maxLevel.toFixed(2)} m` : '--'}
                            </div>
                          </div>
                        </div>
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center gap-2.5">
                          <i className="fas fa-chart-simple text-blue-600 text-sm" />
                          <div>
                            <div className="text-[11px] text-slate-500">Avg. Water Level</div>
                            <div className="text-base font-black text-[#0F294A]">
                              {riverStations.length ? `${avgLevel.toFixed(2)} m` : '--'}
                            </div>
                          </div>
                        </div>
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center gap-2.5">
                          <i className={`fas fa-shield-halved text-sm ${overallStatusColor}`} />
                          <div>
                            <div className="text-[11px] text-slate-500">Overall Status</div>
                            <div className={`text-sm font-black ${overallStatusColor}`}>{overallStatus}</div>
                          </div>
                        </div>
                      </div>

                      {/* Stations Table Toolbar */}
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <h3 className="text-sm font-extrabold text-[#0F294A]">
                          Stations in {activeRiver.name} ({riverStations.length})
                        </h3>
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="relative">
                            <i className="fas fa-search text-slate-400 text-xs absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              value={stationSearch}
                              onChange={(e) => setStationSearch(e.target.value)}
                              placeholder="Search station..."
                              className="bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => setRiverFormMode('station')}
                            className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                          >
                            <i className="fas fa-plus text-[10px]" />
                            <span>Add Station</span>
                          </button>
                        </div>
                      </div>

                      {/* Stations Table */}
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse min-w-[700px]">
                          <thead>
                            <tr className="border-b border-slate-200 text-slate-500 text-[11px] font-semibold">
                              <th className="py-2.5 px-2.5 w-8">#</th>
                              <th className="py-2.5 px-2.5">Station Name</th>
                              <th className="py-2.5 px-2.5">Code</th>
                              <th className="py-2.5 px-2.5">Zone</th>
                              <th className="py-2.5 px-2.5">District</th>
                              <th className="py-2.5 px-2.5">Current Water Level (m)</th>
                              <th className="py-2.5 px-2.5">Status</th>
                              <th className="py-2.5 px-2.5 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredRiverStations.length === 0 ? (
                              <tr>
                                <td colSpan={8} className="py-6 text-center text-xs text-slate-500">
                                  No stations found for {activeRiver.name}.
                                </td>
                              </tr>
                            ) : (
                              filteredRiverStations.map((s, idx) => {
                                const sev = getStationSeverity(s);
                                const linkedZone = locations.find((z) => z.station_id === s.id);
                                const badgeCls =
                                  sev === 'critical'
                                    ? 'bg-red-100 text-red-700'
                                    : sev === 'warning'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-emerald-100 text-emerald-700';
                                const statusLabel =
                                  sev === 'critical' ? 'Critical' : sev === 'warning' ? 'Warning' : 'Normal';

                                return (
                                  <tr key={s.id} className="hover:bg-slate-50/80">
                                    <td className="py-2.5 px-2.5 text-slate-400 font-mono">{idx + 1}</td>
                                    <td className="py-2.5 px-2.5 font-bold text-[#0F294A]">
                                      {s.name.replace(/^Station \d+\s*-\s*/i, '')}
                                    </td>
                                    <td className="py-2.5 px-2.5 font-mono text-slate-600">S{s.id}</td>
                                    <td className="py-2.5 px-2.5 text-slate-600">{linkedZone?.gn_zone || '--'}</td>
                                    <td className="py-2.5 px-2.5 text-slate-700 font-medium">
                                      {linkedZone?.district || '--'}
                                    </td>
                                    <td className="py-2.5 px-2.5">
                                      <div className="flex items-center gap-2">
                                        <span className="font-bold font-mono text-[#0F294A]">
                                          {parseFloat(s.current_water_level || '0').toFixed(2)} m
                                        </span>
                                        <MiniWaveSparkline severity={sev} />
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-2.5">
                                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${badgeCls}`}>
                                        {statusLabel}
                                      </span>
                                    </td>
                                    <td className="py-2.5 px-2.5 text-right space-x-2">
                                      <button
                                        type="button"
                                        title="Edit Station"
                                        onClick={() => {
                                          setRiverFormMode('station');
                                          setNewStationName(s.name);
                                          setNewStationCode(`S${s.id}`);
                                          setNewStationDistrict(linkedZone?.district || '');
                                          setNewStationZone(linkedZone?.gn_zone || '');
                                        }}
                                        className="text-blue-600 hover:text-blue-800 cursor-pointer"
                                      >
                                        <i className="fas fa-pen text-xs" />
                                      </button>
                                      <button
                                        type="button"
                                        title="Delete Station"
                                        onClick={() =>
                                          setNotice({
                                            text: `Station "${s.name}" cannot be deleted from UI while linked to historical telemetry.`,
                                            ok: false,
                                          })
                                        }
                                        className="text-red-500 hover:text-red-700 cursor-pointer"
                                      >
                                        <i className="fas fa-trash text-xs" />
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Right Column: Add New Station / Add New River Form */}
                    <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-extrabold text-[#0F294A] flex items-center gap-2">
                          <i
                            className={`fas ${
                              riverFormMode === 'station' ? 'fa-location-dot' : 'fa-water'
                            } text-blue-600`}
                          />
                          <span>{riverFormMode === 'station' ? 'Add New Station' : 'Add New River'}</span>
                        </h3>
                        <button
                          type="button"
                          onClick={() => setRiverFormMode((m) => (m === 'station' ? 'river' : 'station'))}
                          className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
                        >
                          {riverFormMode === 'station' ? 'Switch to River' : 'Switch to Station'}
                        </button>
                      </div>

                      {riverFormMode === 'station' ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            setNotice({
                              text: `Station form validated for "${newStationName}" (${newStationCode}) on ${activeRiver.name}. Add backend station-create endpoint to persist to Firestore.`,
                              ok: true,
                            });
                          }}
                          className="space-y-3"
                        >
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">River</label>
                            <select
                              value={activeRiver.key}
                              onChange={(e) => setSelectedRiverKey(e.target.value)}
                              className={inputCls}
                            >
                              {rivers.map((r) => (
                                <option key={r.key} value={r.key}>
                                  {r.name}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">Station Name</label>
                            <input
                              value={newStationName}
                              onChange={(e) => setNewStationName(e.target.value)}
                              placeholder="e.g., Hanwella"
                              required
                              className={inputCls}
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Station Code <span className="text-red-500">*</span>
                            </label>
                            <input
                              value={newStationCode}
                              onChange={(e) => setNewStationCode(e.target.value)}
                              placeholder="e.g., S8"
                              required
                              className={`${inputCls} font-mono`}
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              District <span className="text-red-500">*</span>
                            </label>
                            <select
                              value={newStationDistrict}
                              onChange={(e) => {
                                setNewStationDistrict(e.target.value);
                                setNewStationZone('');
                              }}
                              required
                              className={inputCls}
                            >
                              <option value="">Select District</option>
                              {districts.map((d) => (
                                <option key={d} value={d}>
                                  {d}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              GN Zone <span className="text-red-500">*</span>
                            </label>
                            <select
                              value={newStationZone}
                              onChange={(e) => setNewStationZone(e.target.value)}
                              required
                              className={inputCls}
                            >
                              <option value="">Select GN Zone</option>
                              {zonesForDistrict.map((z) => (
                                <option key={z} value={z}>
                                  {z}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="grid grid-cols-2 gap-2.5 pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                setNewStationName('');
                                setNewStationCode('');
                                setNewStationDistrict('');
                                setNewStationZone('');
                              }}
                              className="py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              className="py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-bold text-white cursor-pointer shadow-xs inline-flex items-center justify-center gap-1.5"
                            >
                              <i className="fas fa-plus text-[10px]" />
                              <span>Add Station</span>
                            </button>
                          </div>
                        </form>
                      ) : (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            setNotice(null);
                            try {
                              await api.adminCreateRiver({
                                key: rvKey,
                                name: rvName,
                                name_si: rvNameSi,
                                name_ta: rvNameTa,
                                latitude: parseFloat(rvLat) || 6.9481,
                                longitude: parseFloat(rvLon) || 79.96,
                              });
                              setNotice({ text: `River "${rvName}" added to Firestore rivers collection.`, ok: true });
                              setRvKey('');
                              setRvName('');
                              setRvNameSi('');
                              setRvNameTa('');
                              await refreshAdminData();
                              if (typeof window !== 'undefined') {
                                try {
                                  window.localStorage.setItem('floodmind_catalog_updated_at', String(Date.now()));
                                } catch {
                                  /* ignore */
                                }
                                if (typeof BroadcastChannel !== 'undefined') {
                                  try {
                                    const channel = new BroadcastChannel('floodmind_catalog_updates');
                                    channel.postMessage({ type: 'catalog-updated', at: Date.now() });
                                    channel.close();
                                  } catch {
                                    /* ignore */
                                  }
                                }
                              }
                            } catch {
                              setNotice({ text: 'Failed to create river.', ok: false });
                            }
                          }}
                          className="space-y-3"
                        >
                          <input
                            value={rvKey}
                            onChange={(e) => setRvKey(e.target.value)}
                            placeholder="River Key (e.g. mahaweli)"
                            required
                            className={`${inputCls} font-mono`}
                          />
                          <input
                            value={rvName}
                            onChange={(e) => setRvName(e.target.value)}
                            placeholder="English Name (e.g. Mahaweli River)"
                            required
                            className={inputCls}
                          />
                          <input
                            value={rvNameSi}
                            onChange={(e) => setRvNameSi(e.target.value)}
                            placeholder="Sinhala Name (optional)"
                            className={inputCls}
                          />
                          <input
                            value={rvNameTa}
                            onChange={(e) => setRvNameTa(e.target.value)}
                            placeholder="Tamil Name (optional)"
                            className={inputCls}
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              value={rvLat}
                              onChange={(e) => setRvLat(e.target.value)}
                              placeholder="Latitude"
                              required
                              className={`${inputCls} font-mono`}
                            />
                            <input
                              value={rvLon}
                              onChange={(e) => setRvLon(e.target.value)}
                              placeholder="Longitude"
                              required
                              className={`${inputCls} font-mono`}
                            />
                          </div>
                          <button className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold uppercase cursor-pointer shadow-xs transition">
                            Add River
                          </button>
                        </form>
                      )}
                    </div>
                  </div>
                )}

                {/* Sub-tab 2: All Stations View */}
                {riversSubTab === 'stations' && (() => {
                  const pageSize = 8;
                  const q = stationsListSearch.trim().toLowerCase();
                  const filteredAllStations = stations.filter((s) => {
                    if (!q) return true;
                    return (
                      s.name.toLowerCase().includes(q) ||
                      `s${s.id}`.includes(q) ||
                      (s.river_key || 'kelani').toLowerCase().includes(q)
                    );
                  });
                  const totalPages = Math.max(1, Math.ceil(filteredAllStations.length / pageSize));
                  const safePage = Math.min(stationsPage, totalPages);
                  const pagedStations = filteredAllStations.slice((safePage - 1) * pageSize, safePage * pageSize);

                  return (
                    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <h3 className="text-sm font-extrabold text-[#0F294A]">
                          All Stations ({filteredAllStations.length})
                        </h3>
                        <div className="relative w-full sm:w-64">
                          <i className="fas fa-search text-slate-400 text-xs absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            value={stationsListSearch}
                            onChange={(e) => {
                              setStationsListSearch(e.target.value);
                              setStationsPage(1);
                            }}
                            placeholder="Search station, code, or river..."
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500"
                          />
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse min-w-[740px]">
                          <thead>
                            <tr className="border-b border-slate-200 text-slate-500 text-[11px] font-semibold">
                              <th className="py-2.5 px-3">Code</th>
                              <th className="py-2.5 px-3">Station Name</th>
                              <th className="py-2.5 px-3">River</th>
                              <th className="py-2.5 px-3">Water Level</th>
                              <th className="py-2.5 px-3">Thresholds (Minor / Major / Critical)</th>
                              <th className="py-2.5 px-3">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {pagedStations.map((s) => {
                              const sev = getStationSeverity(s);
                              const badgeCls =
                                sev === 'critical'
                                  ? 'bg-red-100 text-red-700'
                                  : sev === 'warning'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-700';
                              return (
                                <tr key={s.id} className="hover:bg-slate-50">
                                  <td className="py-2.5 px-3 font-mono text-slate-600">S{s.id}</td>
                                  <td className="py-2.5 px-3 font-bold text-[#0F294A]">{s.name}</td>
                                  <td className="py-2.5 px-3 capitalize text-blue-700 font-semibold">
                                    {s.river_key || 'kelani'}
                                  </td>
                                  <td className="py-2.5 px-3 font-mono font-bold text-[#0F294A]">
                                    {parseFloat(s.current_water_level || '0').toFixed(2)} m
                                  </td>
                                  <td className="py-2.5 px-3 font-mono text-slate-600">
                                    {s.minor_flood_m}m / {s.major_flood_m}m / {s.critical_flood_m}m
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${badgeCls}`}>
                                      {s.alert_status || 'NORMAL'}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      <PaginationBar
                        page={safePage}
                        totalItems={filteredAllStations.length}
                        pageSize={pageSize}
                        onPageChange={setStationsPage}
                      />
                    </div>
                  );
                })()}

                {/* Sub-tab 3: GN Zones View (Table + Interactive Google Map) */}
                {riversSubTab === 'zones' && (() => {
                  const pageSize = 10;
                  const q = zonesSearch.trim().toLowerCase();
                  const localAuthorities = Array.from(
                    new Set(
                      locations
                        .filter(
                          (z) =>
                            (!zonesDistrictFilter || z.district === zonesDistrictFilter) &&
                            (zonesRiverFilter === 'all' ||
                              (z.river_key || 'kelani').toLowerCase() === zonesRiverFilter.toLowerCase()),
                        )
                        .map((z) => z.local_authority),
                    ),
                  ).sort();

                  const filteredZones = locations.filter((z) => {
                    const rk = (z.river_key || 'kelani').toLowerCase();
                    if (zonesRiverFilter !== 'all' && rk !== zonesRiverFilter.toLowerCase()) return false;
                    if (zonesDistrictFilter && z.district !== zonesDistrictFilter) return false;
                    if (zonesAuthorityFilter && z.local_authority !== zonesAuthorityFilter) return false;
                    if (!q) return true;
                    return (
                      z.gn_zone.toLowerCase().includes(q) ||
                      z.local_authority.toLowerCase().includes(q) ||
                      z.district.toLowerCase().includes(q) ||
                      rk.includes(q)
                    );
                  });

                  const totalPages = Math.max(1, Math.ceil(filteredZones.length / pageSize));
                  const safePage = Math.min(zonesPage, totalPages);
                  const pagedZones = filteredZones.slice((safePage - 1) * pageSize, safePage * pageSize);

                  const exportZonesCsv = () => {
                    const headers = ['GN Zone', 'Local Authority', 'District', 'Linked Station', 'River'];
                    const rows = filteredZones.map((z) => {
                      const st = stations.find((s) => s.id === z.station_id);
                      return [
                        `"${z.gn_zone.replace(/"/g, '""')}"`,
                        `"${z.local_authority.replace(/"/g, '""')}"`,
                        `"${z.district.replace(/"/g, '""')}"`,
                        `"${st ? st.name : z.station_id ? `S${z.station_id}` : ''}"`,
                        z.river_key || 'kelani',
                      ].join(',');
                    });
                    const csv = [headers.join(','), ...rows].join('\n');
                    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `floodmind-gn-zones.csv`;
                    a.click();
                    URL.revokeObjectURL(url);
                  };

                  return (
                    <div className="grid grid-cols-1 xl:grid-cols-[1.1fr_1fr] gap-4 items-start">
                      {/* Left Side: GN Zone Table */}
                      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3.5 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2.5">
                          <h3 className="text-base font-extrabold text-[#0F294A]">
                            GN Zones ({filteredZones.length})
                          </h3>
                          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                            <button
                              type="button"
                              onClick={() =>
                                setNotice({
                                  text: 'New GN Zone creation requires a backend GN Zone create endpoint in Firestore.',
                                  ok: true,
                                })
                              }
                              className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                            >
                              <i className="fas fa-plus text-[10px]" />
                              <span>Add GN Zone</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setNotice({
                                  text: 'Bulk GN Zone GeoJSON/CSV import can be wired to Firestore migration script.',
                                  ok: true,
                                })
                              }
                              className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <i className="fas fa-file-import text-slate-400" />
                              <span>Import</span>
                            </button>
                            <button
                              type="button"
                              onClick={exportZonesCsv}
                              className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <i className="fas fa-download text-slate-400" />
                              <span>Export</span>
                            </button>
                          </div>
                        </div>

                        {/* Search + District & Local Authority Filters */}
                        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_auto] gap-2">
                          <div className="relative">
                            <i className="fas fa-search text-slate-400 text-xs absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              value={zonesSearch}
                              onChange={(e) => {
                                setZonesSearch(e.target.value);
                                setZonesPage(1);
                              }}
                              placeholder="Search GN zone, authority, district..."
                              className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 py-2 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500"
                            />
                          </div>

                          <select
                            value={zonesDistrictFilter}
                            onChange={(e) => {
                              setZonesDistrictFilter(e.target.value);
                              setZonesAuthorityFilter('');
                              setZonesPage(1);
                              setSelectedGnZone(null);
                            }}
                            className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-[#0F294A] focus:outline-none focus:border-blue-500"
                          >
                            <option value="">All Districts</option>
                            {districts.map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                          </select>

                          <select
                            value={zonesAuthorityFilter}
                            onChange={(e) => {
                              setZonesAuthorityFilter(e.target.value);
                              setZonesPage(1);
                              setSelectedGnZone(null);
                            }}
                            className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-[#0F294A] focus:outline-none focus:border-blue-500 max-w-[180px]"
                          >
                            <option value="">All Authorities</option>
                            {localAuthorities.map((la) => (
                              <option key={la} value={la}>
                                {la}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs border-collapse min-w-[600px]">
                            <thead>
                              <tr className="border-b border-slate-200 text-slate-500 text-[11px] font-semibold">
                                <th className="py-2.5 px-2.5">GN Zone</th>
                                <th className="py-2.5 px-2.5">Local Authority</th>
                                <th className="py-2.5 px-2.5">District</th>
                                <th className="py-2.5 px-2.5">Linked Station</th>
                                <th className="py-2.5 px-2.5">River</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {pagedZones.length === 0 ? (
                                <tr>
                                  <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                                    No GN Zones match your filters.
                                  </td>
                                </tr>
                              ) : (
                                pagedZones.map((z, idx) => {
                                  const linkedStation = stations.find((s) => s.id === z.station_id);
                                  const isSelected =
                                    selectedGnZone?.gn_zone === z.gn_zone &&
                                    selectedGnZone?.district === z.district &&
                                    selectedGnZone?.local_authority === z.local_authority;
                                  return (
                                    <tr
                                      key={`${z.district}-${z.gn_zone}-${idx}`}
                                      onClick={() => setSelectedGnZone(z)}
                                      className={`cursor-pointer transition ${
                                        isSelected ? 'bg-blue-50/90' : 'hover:bg-slate-50'
                                      }`}
                                    >
                                      <td className="py-2.5 px-2.5 font-bold text-[#0F294A]">{z.gn_zone}</td>
                                      <td className="py-2.5 px-2.5 text-slate-600">{z.local_authority}</td>
                                      <td className="py-2.5 px-2.5 text-slate-700 font-medium">{z.district}</td>
                                      <td className="py-2.5 px-2.5 text-blue-600 font-semibold">
                                        {linkedStation ? linkedStation.name : z.station_id ? `S${z.station_id}` : '--'}
                                      </td>
                                      <td className="py-2.5 px-2.5 capitalize text-slate-700 font-medium">
                                        {z.river_key || 'kelani'}
                                      </td>
                                    </tr>
                                  );
                                })
                              )}
                            </tbody>
                          </table>
                        </div>

                        <PaginationBar
                          page={safePage}
                          totalItems={filteredZones.length}
                          pageSize={pageSize}
                          onPageChange={setZonesPage}
                        />
                      </div>

                      {/* Right Side: Interactive Google Map with GN Zone Boundaries */}
                      <GNZoneMap
                        rivers={rivers}
                        stations={stations}
                        zones={filteredZones}
                        selectedZone={selectedGnZone}
                        onSelectZone={(z) => setSelectedGnZone(z)}
                        riverFilter={zonesRiverFilter}
                        onRiverFilterChange={(rk) => {
                          setZonesRiverFilter(rk);
                          setZonesPage(1);
                          setSelectedGnZone(null);
                        }}
                        districtFilter={zonesDistrictFilter}
                        onDistrictFilterChange={(d) => {
                          setZonesDistrictFilter(d);
                          setZonesAuthorityFilter('');
                          setZonesPage(1);
                          setSelectedGnZone(null);
                        }}
                        districts={districts}
                      />
                    </div>
                  );
                })()}

                {/* Sub-tab 4: Districts Summary View */}
                {riversSubTab === 'districts' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {districts.map((d) => {
                      const dZones = locations.filter((l) => l.district === d);
                      const dStationIds = new Set(dZones.map((l) => l.station_id).filter(Boolean));
                      const dRivers = Array.from(new Set(dZones.map((l) => l.river_key || 'kelani')));
                      return (
                        <div key={d} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-2">
                          <div className="flex items-center justify-between">
                            <h4 className="text-sm font-black text-[#0F294A]">{d}</h4>
                            <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[11px] font-semibold">
                              {dZones.length} GN Zones
                            </span>
                          </div>
                          <div className="text-xs text-slate-600">
                            Linked Stations: <strong className="text-[#0F294A]">{dStationIds.size}</strong>
                          </div>
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {dRivers.map((rk) => (
                              <span
                                key={rk}
                                className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-semibold capitalize"
                              >
                                {rk}
                              </span>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Module 4: Unified Subscriber & Firebase Authentication Directory */}
          {tab === 'subscribers' && (
            <div className="space-y-5">
              {/* Summary Strip: Firestore + Firebase Auth Unified Counts (Clickable Quick Filters) */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setSubSourceFilter('all');
                    setSubPage(1);
                  }}
                  className={`text-left bg-white border rounded-2xl p-4 shadow-xs transition cursor-pointer ${
                    subSourceFilter === 'all' ? 'border-[#0F294A] ring-2 ring-[#0F294A]/10' : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Total Users
                  </div>
                  <div className="text-2xl font-extrabold text-[#0F294A] mt-1 tabular-nums">
                    {directoryStats.total}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Firestore + Firebase Auth</div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSubSourceFilter('both');
                    setSubPage(1);
                  }}
                  className={`text-left bg-white border rounded-2xl p-4 shadow-xs transition cursor-pointer ${
                    subSourceFilter === 'both' ? 'border-emerald-600 ring-2 ring-emerald-500/15' : 'border-emerald-200 hover:border-emerald-400'
                  }`}
                >
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                    Synced (Both)
                  </div>
                  <div className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">
                    {directoryStats.both}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Auth + Firestore Linked</div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSubSourceFilter('firestore');
                    setSubPage(1);
                  }}
                  className={`text-left bg-white border rounded-2xl p-4 shadow-xs transition cursor-pointer ${
                    subSourceFilter === 'firestore' ? 'border-blue-600 ring-2 ring-blue-500/15' : 'border-blue-200 hover:border-blue-400'
                  }`}
                >
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-blue-700">
                    Firestore Only
                  </div>
                  <div className="text-2xl font-extrabold text-blue-700 mt-1 tabular-nums">
                    {directoryStats.firestoreOnly}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Without Firebase Auth</div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSubSourceFilter('firebase_auth');
                    setSubPage(1);
                  }}
                  className={`text-left bg-white border rounded-2xl p-4 shadow-xs transition cursor-pointer ${
                    subSourceFilter === 'firebase_auth' ? 'border-amber-600 ring-2 ring-amber-500/15' : 'border-amber-200 hover:border-amber-400'
                  }`}
                >
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">
                    Firebase Auth Only
                  </div>
                  <div className="text-2xl font-extrabold text-amber-700 mt-1 tabular-nums">
                    {directoryStats.authOnly}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Pending Zone Link</div>
                </button>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-[360px_1fr] gap-6 items-start">
                {/* Unified Create / Update / Link CRUD Form */}
                <form
                  onSubmit={saveDirectoryUser}
                  className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-3"
                >
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[#0F294A]">
                        {editingUser
                          ? `Edit User (${editingUser.full_name || editingUser.email || editingUser.phone_number})`
                          : 'Add New User / Subscriber'}
                      </h3>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {editingUser
                          ? editingUser.source === 'firebase_auth'
                            ? 'Update Firebase Auth or add Phone + Zone below to link into Firestore.'
                            : `Editing ${editingUser.source === 'both' ? 'Synced (Auth + Firestore)' : 'Firestore Subscriber'} record.`
                          : 'Create in Firestore, Firebase Auth, or both simultaneously.'}
                      </p>
                    </div>
                    {editingUser && (
                      <button
                        type="button"
                        onClick={resetSubForm}
                        className="text-[11px] font-semibold text-slate-500 hover:text-slate-900 cursor-pointer shrink-0"
                      >
                        Cancel
                      </button>
                    )}
                  </div>

                  {!editingUser && (
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                        Save Target
                      </label>
                      <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
                        {(
                          [
                            { id: 'both', label: 'Both' },
                            { id: 'firestore', label: 'Firestore' },
                            { id: 'firebase_auth', label: 'Auth Only' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setFormTarget(opt.id)}
                            className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                              formTarget === opt.id
                                ? 'bg-[#0F294A] text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {(formTarget !== 'firebase_auth' || editingUser) && (
                    <input
                      value={formPhone}
                      onChange={(e) => setFormPhone(e.target.value)}
                      disabled={Boolean(editingUser && editingUser.source !== 'firebase_auth')}
                      placeholder={
                        editingUser?.source === 'firebase_auth'
                          ? 'Phone (optional — add 947XXXXXXXX to link to Firestore)'
                          : 'Phone (947XXXXXXXX or 07XXXXXXXX)'
                      }
                      required={formTarget !== 'firebase_auth' && (!editingUser || editingUser.source !== 'firebase_auth')}
                      className={`${inputCls} font-mono disabled:opacity-50`}
                    />
                  )}

                  <input
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Full Name"
                    required
                    className={inputCls}
                  />

                  <input
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    type="email"
                    placeholder="Email Address"
                    required
                    className={inputCls}
                  />

                  <select
                    value={formLanguage}
                    onChange={(e) => setFormLanguage(e.target.value as 'en' | 'si' | 'ta')}
                    className={inputCls}
                    aria-label="Alert Language"
                  >
                    <option value="en">Language: English (EN)</option>
                    <option value="si">Language: Sinhala (SI)</option>
                    <option value="ta">Language: Tamil (TA)</option>
                  </select>

                  {(formTarget !== 'firebase_auth' || editingUser) && (
                    <>
                      <input
                        value={formAddress}
                        onChange={(e) => setFormAddress(e.target.value)}
                        placeholder={
                          editingUser?.source === 'firebase_auth' ? 'Postal Address (optional)' : 'Postal Address'
                        }
                        required={formTarget !== 'firebase_auth' && (!editingUser || editingUser.source !== 'firebase_auth')}
                        className={inputCls}
                      />

                      <div className="space-y-2 pt-1 border-t border-slate-100">
                        <div className="text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                          River Basin &amp; Target Zone
                        </div>
                        <select
                          value={formRiver}
                          onChange={(e) => {
                            setFormRiver(e.target.value);
                            setFormZone(emptyZone);
                          }}
                          className={inputCls}
                          aria-label="Filter Zones by River Basin"
                        >
                          <option value="">All River Basins</option>
                          {rivers.map((r) => (
                            <option key={r.key} value={r.key}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                        <ZoneSelects
                          locations={subFormLocations}
                          value={formZone}
                          onChange={setFormZone}
                          selectClass={inputCls}
                          required={formTarget !== 'firebase_auth' && (!editingUser || editingUser.source !== 'firebase_auth')}
                        />
                      </div>
                    </>
                  )}

                  <input
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                    type="password"
                    placeholder={editingUser ? 'New Password (optional, min 6 chars)' : 'Password (min 6 chars)'}
                    required={!editingUser}
                    minLength={editingUser ? undefined : 6}
                    className={inputCls}
                  />

                  {(editingUser?.uid || formTarget !== 'firestore') && (
                    <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-700">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formEmailVerified}
                          onChange={(e) => setFormEmailVerified(e.target.checked)}
                          className="rounded border-slate-300"
                        />
                        <span>Email Verified</span>
                      </label>
                      {editingUser?.uid && (
                        <label className="inline-flex items-center gap-2 cursor-pointer text-red-700">
                          <input
                            type="checkbox"
                            checked={formDisabled}
                            onChange={(e) => setFormDisabled(e.target.checked)}
                            className="rounded border-slate-300"
                          />
                          <span>Account Disabled</span>
                        </label>
                      )}
                    </div>
                  )}

                  <button
                    disabled={subSaving}
                    className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold uppercase cursor-pointer shadow-xs transition"
                  >
                    {subSaving
                      ? 'Saving...'
                      : editingUser
                        ? editingUser.source === 'firebase_auth' && formPhone.trim() && formZone.gn_zone
                          ? 'Update Auth & Link to Firestore'
                          : 'Update User Record'
                        : formTarget === 'both'
                          ? 'Create in Firestore & Auth'
                          : formTarget === 'firebase_auth'
                            ? 'Create Firebase Auth User'
                            : 'Create Firestore Subscriber'}
                  </button>
                </form>

                {/* Unified Search, Multi-Facet Filter & Directory Table */}
                <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4 overflow-x-auto">
                  {/* Search & Filter Controls */}
                  <div className="space-y-3">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="relative flex-1">
                        <i className="fas fa-magnifying-glass text-slate-400 text-xs absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          value={search}
                          onChange={(e) => {
                            setSearch(e.target.value);
                            setSubPage(1);
                          }}
                          placeholder="Search by name, email, phone, district, GN zone, or UID..."
                          className={`${inputCls} pl-9`}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => void refreshAdminData()}
                        className="px-3.5 min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <i className={`fas fa-rotate ${refreshing ? 'fa-spin' : ''}`} />
                        <span>Refresh</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                      <select
                        value={subSourceFilter}
                        onChange={(e) => {
                          setSubSourceFilter(e.target.value as 'all' | 'firestore_all' | 'both' | 'firestore' | 'firebase_auth');
                          setSubPage(1);
                        }}
                        aria-label="Filter by Source"
                        className={inputCls}
                      >
                        <option value="all">Source: All ({directoryStats.total})</option>
                        <option value="firestore_all">All Firestore ({directoryStats.both + directoryStats.firestoreOnly})</option>
                        <option value="both">Synced Both ({directoryStats.both})</option>
                        <option value="firestore">Firestore Only ({directoryStats.firestoreOnly})</option>
                        <option value="firebase_auth">Firebase Auth Only ({directoryStats.authOnly})</option>
                      </select>

                      <select
                        value={subRiverFilter}
                        onChange={(e) => {
                          setSubRiverFilter(e.target.value);
                          setSubPage(1);
                        }}
                        aria-label="Filter by River Basin"
                        className={inputCls}
                      >
                        <option value="all">River: All Basins</option>
                        {rivers.map((r) => (
                          <option key={r.key} value={r.key}>
                            {r.name}
                          </option>
                        ))}
                        <option value="unassigned">Unassigned River</option>
                      </select>

                      <select
                        value={subDistrictFilter}
                        onChange={(e) => {
                          setSubDistrictFilter(e.target.value);
                          setSubPage(1);
                        }}
                        aria-label="Filter by District"
                        className={inputCls}
                      >
                        <option value="">District: All</option>
                        {directoryDistricts.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>

                      <select
                        value={subLangFilter}
                        onChange={(e) => {
                          setSubLangFilter(e.target.value as 'all' | 'en' | 'si' | 'ta');
                          setSubPage(1);
                        }}
                        aria-label="Filter by Language"
                        className={inputCls}
                      >
                        <option value="all">Language: All</option>
                        <option value="en">English (EN)</option>
                        <option value="si">Sinhala (SI)</option>
                        <option value="ta">Tamil (TA)</option>
                      </select>

                      <select
                        value={subStatusFilter}
                        onChange={(e) => {
                          setSubStatusFilter(e.target.value as 'all' | 'active' | 'disabled' | 'verified' | 'unverified');
                          setSubPage(1);
                        }}
                        aria-label="Filter by Account Status"
                        className={inputCls}
                      >
                        <option value="all">Status: All</option>
                        <option value="active">Active</option>
                        <option value="disabled">Disabled</option>
                        <option value="verified">Email Verified</option>
                        <option value="unverified">Unverified</option>
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <span>
                        Showing <strong className="text-[#0F294A]">{filteredDirectoryUsers.length}</strong> of{' '}
                        <strong className="text-[#0F294A]">{directoryUsers.length}</strong> unified users
                      </span>
                      {hasActiveSubFilters && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearch('');
                            setSubSourceFilter('all');
                            setSubRiverFilter('all');
                            setSubDistrictFilter('');
                            setSubLangFilter('all');
                            setSubStatusFilter('all');
                            setSubPage(1);
                          }}
                          className="text-blue-600 hover:underline font-semibold cursor-pointer"
                        >
                          Clear all filters
                        </button>
                      )}
                    </div>
                  </div>

                  {pagedDirectoryUsers.length === 0 ? (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-8 text-center text-xs text-slate-500">
                      No users match the current search and filter criteria.
                    </div>
                  ) : (
                    <>
                      {/* Mobile stacked user cards */}
                      <div className="md:hidden space-y-3">
                        {pagedDirectoryUsers.map((u) => (
                          <div key={u.id} className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2 text-xs">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-semibold text-[#0F294A] break-words flex items-center gap-1.5 flex-wrap">
                                  <span>{u.full_name || 'Unnamed User'}</span>
                                  <span
                                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${
                                      u.source === 'both'
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                        : u.source === 'firebase_auth'
                                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                                          : 'bg-blue-50 text-blue-700 border-blue-200'
                                    }`}
                                  >
                                    {u.source === 'both' ? 'Both' : u.source === 'firebase_auth' ? 'Auth' : 'Firestore'}
                                  </span>
                                  {u.disabled && (
                                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
                                      Disabled
                                    </span>
                                  )}
                                </div>
                                {u.phone_number && <div className="font-mono text-blue-700">+{u.phone_number}</div>}
                                <div className="text-slate-600 break-all">{u.email || 'No email'}</div>
                              </div>
                            </div>
                            <div className="text-slate-700 break-words">
                              {u.district ? `${u.district} • ${u.gn_zone}` : 'No Firestore alert zone assigned'}
                              {u.river_key ? ` (${u.river_key.toUpperCase()})` : ''}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              {u.email && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedMailEmails([u.email]);
                                    setMailPopupOpen(true);
                                  }}
                                  className="px-3 min-h-[36px] rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold cursor-pointer"
                                >
                                  Mail
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => startEditDirectoryUser(u)}
                                className="px-3 min-h-[36px] rounded-lg bg-white border border-slate-200 text-blue-600 font-semibold cursor-pointer"
                              >
                                Edit
                              </button>
                              {u.uid && (
                                <button
                                  type="button"
                                  onClick={() => void toggleDirectoryUserDisabled(u)}
                                  className="px-3 min-h-[36px] rounded-lg bg-amber-50 border border-amber-200 text-amber-800 font-semibold cursor-pointer"
                                >
                                  {u.disabled ? 'Enable' : 'Disable'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void removeDirectoryUser(u)}
                                className="px-3 min-h-[36px] rounded-lg bg-red-50 border border-red-200 text-red-600 font-semibold cursor-pointer"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Desktop unified user table */}
                      <table className="hidden md:table w-full text-left text-xs border-collapse min-w-[760px]">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-500 text-[10px] uppercase">
                            <th className="py-2.5 px-3">Source &amp; Status</th>
                            <th className="py-2.5 px-3">User &amp; Contact</th>
                            <th className="py-2.5 px-3">Target Basin &amp; Zone</th>
                            <th className="py-2.5 px-3 text-right">CRUD Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {pagedDirectoryUsers.map((u) => (
                            <tr
                              key={u.id}
                              className={`hover:bg-slate-50 ${editingUser?.id === u.id ? 'bg-blue-50/50' : ''}`}
                            >
                              <td className="py-2.5 px-3 align-top">
                                <div className="flex flex-wrap items-center gap-1">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                      u.source === 'both'
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                        : u.source === 'firebase_auth'
                                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                                          : 'bg-blue-50 text-blue-700 border-blue-200'
                                    }`}
                                  >
                                    {u.source === 'both'
                                      ? 'Auth + Firestore'
                                      : u.source === 'firebase_auth'
                                        ? 'Firebase Auth'
                                        : 'Firestore'}
                                  </span>
                                  {u.email_verified && (
                                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-teal-50 text-teal-700 border border-teal-200">
                                      Verified
                                    </span>
                                  )}
                                  {u.disabled && (
                                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
                                      Disabled
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] font-mono text-slate-400 mt-1">
                                  {u.providers.join(', ') || u.auth_provider || 'password'}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 align-top">
                                <div className="font-semibold text-[#0F294A]">{u.full_name || 'Unnamed User'}</div>
                                <div className="text-[11px] text-slate-600">{u.email || '—'}</div>
                                <div className="text-[11px] font-mono text-blue-700">
                                  {u.phone_number ? `+${u.phone_number}` : 'No phone'}
                                  {u.uid ? ` · UID: ${u.uid.slice(0, 8)}…` : ''}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 align-top text-[11px] text-slate-700">
                                {u.district ? (
                                  <>
                                    <div className="font-medium text-slate-800">
                                      {u.district} &bull; {u.gn_zone}
                                    </div>
                                    <div className="text-[10.5px] text-slate-500">
                                      {u.local_authority}
                                      {u.river_key ? ` · ${u.river_key.toUpperCase()}` : ''} ·{' '}
                                      {(u.language || 'en').toUpperCase()}
                                    </div>
                                  </>
                                ) : (
                                  <span className="text-amber-700 italic">Not linked to Firestore zone</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 align-top text-right whitespace-nowrap space-x-2.5">
                                {u.email && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedMailEmails([u.email]);
                                      setMailPopupOpen(true);
                                    }}
                                    className="text-emerald-600 font-semibold hover:underline cursor-pointer"
                                  >
                                    Mail
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => startEditDirectoryUser(u)}
                                  className="text-blue-600 font-semibold hover:underline cursor-pointer"
                                >
                                  Edit
                                </button>
                                {u.uid && (
                                  <button
                                    type="button"
                                    onClick={() => void toggleDirectoryUserDisabled(u)}
                                    className="text-amber-700 font-semibold hover:underline cursor-pointer"
                                  >
                                    {u.disabled ? 'Enable' : 'Disable'}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => void removeDirectoryUser(u)}
                                  className="text-red-600 font-semibold hover:underline cursor-pointer"
                                >
                                  Delete
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>

                      <PaginationBar
                        page={safeSubPage}
                        totalItems={filteredDirectoryUsers.length}
                        pageSize={SUB_PAGE_SIZE}
                        onPageChange={setSubPage}
                      />
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Module 5: Emergency Email Broadcast & Automated Alert Mail */}
          {tab === 'broadcast' && (
            <div className="space-y-6">
              {/* SMTP Status & Diagnostic Card */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                        mailStatus?.smtp_configured
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-amber-50 border-amber-200 text-amber-800'
                      }`}
                    >
                      <i className={`fas ${mailStatus?.smtp_configured ? 'fa-circle-check' : 'fa-triangle-exclamation'}`} />
                      {mailStatus?.smtp_configured ? 'Official SMTP Active (Anti-Spam Dual-MIME)' : 'SMTP Credentials Missing'}
                    </span>
                    {mailStatus && (
                      <span className="text-xs font-mono text-slate-500">
                        {mailStatus.smtp_host}:{mailStatus.smtp_port}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600">
                    {mailStatus?.smtp_configured
                      ? `Sender: ${mailStatus.smtp_from_email} (${mailStatus.smtp_user_masked})`
                      : 'Set SMTP_USER and SMTP_PASSWORD (Gmail App Password) in backend/.env to enable live email delivery.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setMailPopupOpen(true)}
                    className="px-4 min-h-[40px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer transition"
                  >
                    <i className="fas fa-paper-plane mr-1.5" />
                    Open Quick Mail Popup
                  </button>
                  <button
                    type="button"
                    onClick={sendTestMail}
                    disabled={testingMail}
                    className="px-4 min-h-[40px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60 transition"
                  >
                    {testingMail ? 'Sending Test...' : 'Send Test Admin Email'}
                  </button>
                </div>
              </div>

              {/* Automated Station Flood Alert Mail Dispatch */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-[#0F294A] flex items-center gap-2">
                    <i className="fas fa-bell text-amber-600" />
                    <span>Automated Flood Alert Mail System</span>
                  </h3>
                  <p className="text-xs text-slate-600">
                    Active alerted stations:{' '}
                    <strong className="text-[#0F294A]">{mailStatus?.active_alert_stations ?? 0}</strong>
                    {mailStatus?.alert_station_names?.length
                      ? ` (${mailStatus.alert_station_names.join(', ')})`
                      : ''}{' '}
                    &bull; Matched subscribers:{' '}
                    <strong className="text-[#0F294A]">{mailStatus?.affected_subscribers ?? 0}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={dispatchActiveAlerts}
                  disabled={dispatchingAlerts}
                  className="px-4 min-h-[40px] rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60 shrink-0 transition"
                >
                  {dispatchingAlerts ? 'Dispatching Alerts...' : 'Dispatch Active Flood Alerts'}
                </button>
              </div>

              {/* Unified Mail Directory: Firestore Subscribers + Firebase Authentication Users */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-[#0F294A] flex items-center gap-2">
                      <i className="fas fa-address-book text-blue-600" />
                      <span>All DB &amp; Authentication Mail Directory ({filteredMailRecipients.length})</span>
                    </h3>
                    <p className="text-xs text-slate-500">
                      Search, filter area-wise, multi-select Firestore &amp; Firebase Auth users, or control Auth verification/reset emails.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedMailEmails(
                          Array.from(new Set([...selectedMailEmails, ...filteredMailRecipients.map((r) => r.email)])),
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 text-xs font-semibold cursor-pointer hover:bg-blue-100"
                    >
                      Select All Filtered ({filteredMailRecipients.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedMailEmails([])}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold cursor-pointer hover:bg-slate-200"
                    >
                      Clear ({selectedMailEmails.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setMailPopupOpen(true)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer hover:bg-emerald-700"
                    >
                      Quick Mail Selected ({selectedMailEmails.length + parsedExtraEmails.length})
                    </button>
                  </div>
                </div>

                {/* Search + Area-wise Filters */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
                  <input
                    value={mailSearch}
                    onChange={(e) => setMailSearch(e.target.value)}
                    placeholder="Search name, email, GN zone..."
                    className={`${inputCls} lg:col-span-2`}
                  />
                  <select
                    value={mailSourceFilter}
                    onChange={(e) => setMailSourceFilter(e.target.value as 'all' | 'firestore' | 'firebase_auth' | 'both')}
                    className={inputCls}
                  >
                    <option value="all">All Sources (DB + Auth)</option>
                    <option value="firestore">Firestore Subscribers</option>
                    <option value="firebase_auth">Firebase Auth Users</option>
                    <option value="both">Synced (Auth + DB)</option>
                  </select>
                  <select
                    value={mailRiverFilter}
                    onChange={(e) => setMailRiverFilter(e.target.value)}
                    className={inputCls}
                  >
                    <option value="">All River Basins</option>
                    <option value="kelani">Kelani River</option>
                    <option value="kalu">Kalu Ganga</option>
                    <option value="nilwala">Nilwala Ganga</option>
                    <option value="mahaweli">Mahaweli Ganga</option>
                  </select>
                  <select
                    value={mailDistrictFilter}
                    onChange={(e) => {
                      setMailDistrictFilter(e.target.value);
                      setMailAuthorityFilter('');
                      setMailGnFilter('');
                    }}
                    className={inputCls}
                  >
                    <option value="">All Districts</option>
                    {Array.from(new Set(mailRecipients.map((r) => r.district).filter(Boolean)))
                      .sort()
                      .map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                  </select>
                  <select
                    value={mailAuthorityFilter}
                    onChange={(e) => {
                      setMailAuthorityFilter(e.target.value);
                      setMailGnFilter('');
                    }}
                    className={inputCls}
                  >
                    <option value="">All Local Authorities</option>
                    {Array.from(
                      new Set(
                        mailRecipients
                          .filter((r) => !mailDistrictFilter || r.district === mailDistrictFilter)
                          .map((r) => r.local_authority)
                          .filter(Boolean),
                      ),
                    )
                      .sort()
                      .map((la) => (
                        <option key={la} value={la}>
                          {la}
                        </option>
                      ))}
                  </select>
                </div>

                {/* GN Zone filter + Extra custom emails */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <select value={mailGnFilter} onChange={(e) => setMailGnFilter(e.target.value)} className={inputCls}>
                    <option value="">All GN Zones</option>
                    {Array.from(
                      new Set(
                        mailRecipients
                          .filter(
                            (r) =>
                              (!mailDistrictFilter || r.district === mailDistrictFilter) &&
                              (!mailAuthorityFilter || r.local_authority === mailAuthorityFilter),
                          )
                          .map((r) => r.gn_zone)
                          .filter(Boolean),
                      ),
                    )
                      .sort()
                      .map((gn) => (
                        <option key={gn} value={gn}>
                          {gn}
                        </option>
                      ))}
                  </select>
                  <input
                    value={extraEmailsInput}
                    onChange={(e) => setExtraEmailsInput(e.target.value)}
                    placeholder="Add extra emails (comma or space separated)..."
                    className={inputCls}
                  />
                </div>

                {/* Recipients Table with Multi-Select & Auth Controls */}
                <div className="overflow-x-auto border border-slate-200 rounded-xl max-h-80">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 font-semibold sticky top-0 border-b border-slate-200">
                      <tr>
                        <th className="p-2.5 w-8">Select</th>
                        <th className="p-2.5">User &amp; Email</th>
                        <th className="p-2.5">Source &amp; Auth Status</th>
                        <th className="p-2.5">Area (River / District / GN Zone)</th>
                        <th className="p-2.5 text-right">Quick &amp; Auth Mail Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredMailRecipients.map((r) => {
                        const checked = selectedMailEmails.includes(r.email);
                        const hasAuth = r.source === 'firebase_auth' || r.source === 'both';
                        return (
                          <tr key={r.email} className={checked ? 'bg-blue-50/50' : 'hover:bg-slate-50'}>
                            <td className="p-2.5">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleMailEmail(r.email)}
                                className="w-4 h-4 accent-blue-600 cursor-pointer"
                              />
                            </td>
                            <td className="p-2.5">
                              <div className="font-semibold text-[#0F294A]">{r.name}</div>
                              <div className="text-slate-500 font-mono text-[11px]">{r.email}</div>
                            </td>
                            <td className="p-2.5 space-y-1">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  r.source === 'both'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : r.source === 'firebase_auth'
                                      ? 'bg-purple-50 text-purple-700 border border-purple-200'
                                      : 'bg-blue-50 text-blue-700 border border-blue-200'
                                }`}
                              >
                                {r.source === 'both'
                                  ? 'Auth + Firestore'
                                  : r.source === 'firebase_auth'
                                    ? 'Firebase Auth'
                                    : 'Firestore DB'}
                              </span>
                              {hasAuth && (
                                <div className="text-[10px] text-slate-500">
                                  {r.email_verified ? 'Verified' : 'Unverified'} &bull;{' '}
                                  {r.disabled ? 'Disabled' : 'Active'}
                                </div>
                              )}
                            </td>
                            <td className="p-2.5 text-slate-600">
                              {r.district || r.gn_zone ? (
                                <>
                                  <div>
                                    {r.river_key ? `${r.river_key.toUpperCase()} • ` : ''}
                                    {r.district || '—'}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {r.local_authority} {r.gn_zone ? `• ${r.gn_zone}` : ''}
                                  </div>
                                </>
                              ) : (
                                <span className="text-slate-400 italic">Auth-only user (no zone set)</span>
                              )}
                            </td>
                            <td className="p-2.5 text-right whitespace-nowrap space-x-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedMailEmails([r.email]);
                                  setMailPopupOpen(true);
                                }}
                                className="text-blue-600 font-semibold hover:underline cursor-pointer"
                              >
                                Quick Mail
                              </button>
                              {hasAuth && (
                                <>
                                  <button
                                    type="button"
                                    disabled={authActionBusy === `${r.email}:send_verification`}
                                    onClick={() => handleAuthMailAction(r.email, 'send_verification')}
                                    className="text-emerald-700 font-semibold hover:underline cursor-pointer disabled:opacity-50"
                                  >
                                    Verify Mail
                                  </button>
                                  <button
                                    type="button"
                                    disabled={authActionBusy === `${r.email}:send_password_reset`}
                                    onClick={() => handleAuthMailAction(r.email, 'send_password_reset')}
                                    className="text-amber-700 font-semibold hover:underline cursor-pointer disabled:opacity-50"
                                  >
                                    Reset Mail
                                  </button>
                                  <button
                                    type="button"
                                    disabled={
                                      authActionBusy === `${r.email}:${r.disabled ? 'enable_user' : 'disable_user'}`
                                    }
                                    onClick={() =>
                                      handleAuthMailAction(r.email, r.disabled ? 'enable_user' : 'disable_user')
                                    }
                                    className="text-red-600 font-semibold hover:underline cursor-pointer disabled:opacity-50"
                                  >
                                    {r.disabled ? 'Enable' : 'Disable'}
                                  </button>
                                </>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      {filteredMailRecipients.length === 0 && (
                        <tr>
                          <td colSpan={5} className="p-6 text-center text-slate-400">
                            No matching DB or Authentication mail recipients found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Manual Admin Broadcast Form with Quick Send Presets */}
              <form
                onSubmit={sendBroadcast}
                className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-[#0F294A] flex items-center gap-2">
                    <i className="fas fa-envelope text-blue-600" />
                    <span>Dispatch Official Email Advisory</span>
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => applyQuickTemplate('alert')}
                      className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold cursor-pointer"
                    >
                      Quick: Flood Alert
                    </button>
                    <button
                      type="button"
                      onClick={() => applyQuickTemplate('evac')}
                      className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 border border-red-200 text-[11px] font-semibold cursor-pointer"
                    >
                      Quick: Evacuation
                    </button>
                    <button
                      type="button"
                      onClick={() => applyQuickTemplate('clear')}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold cursor-pointer"
                    >
                      Quick: All-Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => applyQuickTemplate('auth')}
                      className="px-2.5 py-1 rounded-lg bg-purple-50 text-purple-700 border border-purple-200 text-[11px] font-semibold cursor-pointer"
                    >
                      Quick: Auth Notice
                    </button>
                  </div>
                </div>

                {selectedMailEmails.length === 0 && parsedExtraEmails.length === 0 ? (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Fallback District Filter (or select specific users above)
                    </label>
                    <select value={bcDistrict} onChange={(e) => setBcDistrict(e.target.value)} className={inputCls}>
                      <option value="">All Registered Subscribers ({subscribers.length})</option>
                      {districts.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="text-xs bg-blue-50 border border-blue-200 text-blue-800 rounded-xl px-3.5 py-2.5">
                    Targeting <strong>{selectedMailEmails.length}</strong> selected user(s)
                    {parsedExtraEmails.length > 0 ? ` + ${parsedExtraEmails.length} extra email(s)` : ''}.
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Subject</label>
                  <input value={bcSubject} onChange={(e) => setBcSubject(e.target.value)} required className={inputCls} />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Advisory Message Body</label>
                  <textarea
                    value={bcBody}
                    onChange={(e) => setBcBody(e.target.value)}
                    rows={6}
                    required
                    placeholder="Enter official flood warning details and evacuation instructions..."
                    className={inputCls}
                  />
                </div>
                <button
                  disabled={sending}
                  className="w-full sm:w-auto px-6 min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold uppercase cursor-pointer disabled:opacity-60 shadow-xs transition"
                >
                  {sending ? 'Dispatching...' : 'Send Official Broadcast'}
                </button>
              </form>
            </div>
          )}

          {/* Quick Mail & Auth Control Popup Modal */}
          {mailPopupOpen && (
            <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-base font-bold text-[#0F294A] flex items-center gap-2">
                      <i className="fas fa-paper-plane text-blue-600" />
                      <span>Quick Official Mail &amp; Auth Composer</span>
                    </h3>
                    <p className="text-xs text-slate-500">
                      Recipients: {selectedMailEmails.length + parsedExtraEmails.length || subscribers.length} &bull;
                      Dual-MIME Anti-Spam Headers Active
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMailPopupOpen(false)}
                    className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
                  >
                    <i className="fas fa-times" />
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyQuickTemplate('alert')}
                    className="px-3 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold cursor-pointer"
                  >
                    Quick: Flood Alert
                  </button>
                  <button
                    type="button"
                    onClick={() => applyQuickTemplate('evac')}
                    className="px-3 py-1 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs font-semibold cursor-pointer"
                  >
                    Quick: Evacuation
                  </button>
                  <button
                    type="button"
                    onClick={() => applyQuickTemplate('clear')}
                    className="px-3 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold cursor-pointer"
                  >
                    Quick: All-Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => applyQuickTemplate('auth')}
                    className="px-3 py-1 rounded-lg bg-purple-50 text-purple-700 border border-purple-200 text-xs font-semibold cursor-pointer"
                  >
                    Quick: Auth Notice
                  </button>
                </div>

                <form onSubmit={sendBroadcast} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Additional Emails (comma/space separated)
                    </label>
                    <input
                      value={extraEmailsInput}
                      onChange={(e) => setExtraEmailsInput(e.target.value)}
                      placeholder="extra1@example.com, extra2@example.com"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Subject</label>
                    <input value={bcSubject} onChange={(e) => setBcSubject(e.target.value)} required className={inputCls} />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Message Body</label>
                    <textarea
                      value={bcBody}
                      onChange={(e) => setBcBody(e.target.value)}
                      rows={5}
                      required
                      placeholder="Write your official message..."
                      className={inputCls}
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setMailPopupOpen(false)}
                      className="px-4 min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      disabled={sending}
                      className="px-5 min-h-[40px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      {sending ? 'Sending...' : 'Send Official Mail'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Module 6: Landslide Early Warning Management */}
          {tab === 'dmc' && (
            <DmcIngestionAdminPanel
              onNotice={(text) => setNotice({ text, ok: !/fail|error/i.test(text) })}
            />
          )}
          {tab === 'landslides' && <LandslideAdminPanel onNotice={setNotice} />}

          {/* Module 6b: IoT Sensor Connection Hub (Beta / Under Development) */}
          {tab === 'iot' && (
            <IoTConnectionPanel
              stations={stations}
              rivers={rivers}
              onNotice={setNotice}
              onReadingSaved={refreshAdminData}
            />
          )}

          {/* Module 7: Translation Reports */}
          {tab === 'translations' && <TranslationFeedbackAdmin />}
        </main>
      </div>

      {/* Floating Bottom-Right Percy AI Robot Launcher (Hidden when Drawer is Open) */}
      {!assistantOpen && (
        <button
          type="button"
          onClick={() => setAssistantOpen(true)}
          title="Ask Percy — AI Operations Assistant"
          aria-label="Open Percy AI Operations Assistant"
          className="fixed bottom-5 right-5 z-40 group flex items-center gap-2.5 pl-2.5 pr-4 py-2 rounded-full bg-gradient-to-r from-[#061326] via-[#0A1F3F] to-[#0D2B52] hover:from-[#0B2242] hover:to-[#133A6E] text-white border border-sky-400/35 shadow-xl shadow-slate-950/30 hover:shadow-2xl hover:-translate-y-0.5 transition-all cursor-pointer"
        >
          <span className="relative flex items-center justify-center w-8 h-8 rounded-full bg-white/10 border border-sky-300/30">
            <PercyRobotIcon className="w-6 h-6" />
            <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#061326]" />
          </span>
          <span className="flex flex-col text-left leading-tight">
            <span className="text-xs font-bold tracking-tight text-white">Percy</span>
            <span className="text-[10px] text-sky-200/80 font-medium">AI Ops Assistant</span>
          </span>
        </button>
      )}

      {/* Collapsible Percy Slide-Over Drawer (Triggered from Top Header Bar or Bottom-Right AI Robot) */}
      <AdminHelpDesk
        adminName={admin.full_name || admin.username}
        activeSection={activeNavLabel}
        open={assistantOpen}
        onClose={() => setAssistantOpen(false)}
      />
    </div>
  );
}
