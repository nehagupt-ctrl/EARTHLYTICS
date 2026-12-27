import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  SEED_ANOMALIES,
  SEED_BUILDINGS,
  SEED_DEPARTMENTS,
  SEED_EWASTE_MANIFESTS,
  SEED_GUIDES,
  SEED_HISTORY,
  SEED_INTERVENTIONS,
  SEED_NOTIFICATIONS,
  SEED_OCCUPANCY_PERIODS,
  SEED_SCOPE3_MOBILITY,
  SEED_SETTINGS,
  SEED_TASKS,
  generateSeedAuditLogs,
} from '../data/seedData';
import { auth, db, googleProvider, handleFirestoreError, OperationType, testConnection } from '../lib/firebase';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useTheme, type ThemeMode } from '../hooks/useTheme';
import {
  dataUrlToBlob,
  uploadEvidenceToStorage,
} from '../lib/evidenceStorage';
import {
  enqueueOfflineSubmission,
  loadOfflineQueue,
  markOfflineSubmissionFailed,
  removeOfflineSubmission,
  type OfflineFieldSubmission,
} from '../lib/offlineQueue';
import {
  loadEcoProgress,
  saveEcoProgress,
  type EcoPledgeEntry,
  type LocalEcoProgress,
} from '../lib/ecoState';
import {
  DEFAULT_AUDIT_ASSUMPTIONS,
  DEMO_CHANGE_RECORDS,
} from '../lib/auditWorkflow';
import {
  detectMonthlySpikes,
  spikeToAnomalyAlert,
} from '../lib/campusUpgrades';
import { verifyCampusGeofence } from '../lib/campusGeo';
import {
  buildSpotIssueRecord,
  getSpotIssueMeta,
} from '../lib/campusExperience';
import {
  DEFAULT_LANG,
  translate,
  type AppLang,
  type TranslationKey,
} from '../lib/i18n';
import i18n, { setAppLanguage } from '../i18n';
import { ALL_PLATFORM_MODULES } from '../lib/rolePermissions';
import type {
  AlertChannelConfig,
  AlertDispatchRecord,
  AnomalyAlert,
  AppPage,
  AuditAssumptions,
  AuditLog,
  AvatarConfig,
  BeforeAfterChangeRecord,
  CampusBuilding,
  CampusNotification,
  CampusSettings,
  ConservationTask,
  DepartmentCode,
  DepartmentRecord,
  EcoCheckinActivity,
  EcoCheckinRecord,
  EwasteManifest,
  FieldMeterReading,
  GeoTag,
  GuideNPC,
  HistoryEntry,
  Intervention,
  OccupancyPeriod,
  PlatformModule,
  ResourceType,
  RoleMode,
  Scope3MobilityLog,
  SpotIssue,
  SpotIssueType,
  TelemetryDeviceRecord,
  TelemetryIngestRecord,
  UserRole,
} from '../types/earthlytics';

export interface UserRecordSummary {
  uid: string;
  displayName: string;
  email?: string;
  role: UserRole;
  departmentCode: DepartmentCode;
  status: string;
}

export interface AdminAllowlistEntry {
  uid: string;
  email?: string;
  displayName?: string;
  grantedBy?: string;
  note?: string;
}

export interface SubmitFieldReadingInput {
  buildingId: string;
  buildingCode: string;
  resource: ResourceType;
  month: string;
  value: number;
  unit: 'kWh' | 'kL' | 'kg';
  notes: string;
  hasPhotoProof: boolean;
  photoFileName?: string;
  photoMimeType?: string;
  geoTag?: GeoTag;
  capturedAt?: string;
  source: 'qr_scan' | 'bill_scan' | 'manual';
  evidenceBlob?: Blob;
  evidenceDataUrl?: string;
}

const BOOTSTRAP_ADMIN_EMAILS = new Set([
  'nehashellygupta790@gmail.com',
  'abhinavnair.sv1@gmail.com',
]);

interface EarthlyticsContextValue {
  // Navigation
  activePage: AppPage;
  setActivePage: (page: AppPage) => void;
  activeModule: PlatformModule;
  setActiveModule: (mod: PlatformModule) => void;
  navigateToModule: (mod: PlatformModule) => void;
  themeMode: ThemeMode;
  toggleTheme: () => void;

  // Auth & RBAC
  authReady: boolean;
  user: User | null;
  userRole: UserRole;
  isAdminVerified: boolean;
  roleMode: RoleMode;
  setRoleMode: (mode: RoleMode) => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  authError: string | null;
  clearAuthError: () => void;

  // Data collections
  buildings: CampusBuilding[];
  guides: GuideNPC[];
  logs: AuditLog[];
  tasks: ConservationTask[];
  interventions: Intervention[];
  departments: DepartmentRecord[];
  occupancyPeriods: OccupancyPeriod[];
  anomalies: AnomalyAlert[];
  history: HistoryEntry[];
  notifications: CampusNotification[];
  settings: CampusSettings;
  directoryUsers: UserRecordSummary[];
  adminAllowlist: AdminAllowlistEntry[];
  auditAssumptions: AuditAssumptions;
  changeRecords: BeforeAfterChangeRecord[];
  fieldReadings: FieldMeterReading[];
  scope3Mobility: Scope3MobilityLog[];
  ewasteManifests: EwasteManifest[];
  telemetryDevices: TelemetryDeviceRecord[];
  ecoCheckins: EcoCheckinRecord[];
  departmentLeaderboard: Array<DepartmentRecord & { checkinCount: number; livePoints: number }>;
  cloudSyncStatus: 'local' | 'syncing' | 'synced';
  isOnline: boolean;
  offlineQueue: OfflineFieldSubmission[];
  syncingOfflineQueue: boolean;
  syncOfflineQueueNow: () => Promise<number>;
  spikeThresholdPct: number;
  alertEmail: string;
  alertChannelConfig: AlertChannelConfig;
  alertDispatchHistory: AlertDispatchRecord[];
  lastSpikeScanAt: string | null;
  qrPresetBuildingCode: string | null;
  qrPresetResource: ResourceType | null;

  // Toast feedback
  toast: { id: number; message: string } | null;
  showToast: (message: string) => void;

  // Mutations (syncs to Firestore when admin verified, always updates live UI state)
  updateBuilding: (id: string, patch: Partial<CampusBuilding>) => Promise<void>;
  addOrUpdateAuditLog: (log: Omit<AuditLog, 'id' | 'updatedAt' | 'updatedBy'>) => Promise<void>;
  bulkImportLogs: (rows: Array<{ buildingCode: string; month: string; resource: ResourceType; value: number; notes?: string }>) => Promise<number>;
  addTask: (task: Omit<ConservationTask, 'id'>) => Promise<void>;
  updateTaskStatus: (id: string, status: ConservationTask['status']) => Promise<void>;
  addIntervention: (item: Omit<Intervention, 'id'>) => Promise<void>;
  updateAnomalyStatus: (id: string, status: AnomalyAlert['status']) => Promise<void>;
  addDepartmentPoints: (code: DepartmentCode, delta: number) => void;
  submitEcoCheckin: (input: {
    departmentCode: DepartmentCode;
    activityType: EcoCheckinActivity;
    note?: string;
  }) => Promise<EcoCheckinRecord | null>;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  updateSettings: (patch: Partial<CampusSettings>) => void;
  updateAuditAssumptions: (patch: Partial<AuditAssumptions>) => void;
  addChangeRecord: (record: Omit<BeforeAfterChangeRecord, 'id' | 'updatedAt'>) => void;
  updateChangeRecordStatus: (id: string, status: BeforeAfterChangeRecord['status']) => void;
  reviewChangeRecord: (id: string, decision: 'approved' | 'rejected', note?: string) => Promise<void>;
  deleteChangeRecord: (id: string) => void;
  submitFieldReading: (reading: SubmitFieldReadingInput) => Promise<FieldMeterReading>;
  reviewFieldReading: (id: string, decision: 'approved' | 'rejected', note?: string) => Promise<void>;
  runSpikeScan: (customThresholdPct?: number) => number;
  setSpikeThresholdPct: (pct: number) => void;
  setAlertEmail: (email: string) => void;
  setAlertChannelConfig: (patch: Partial<AlertChannelConfig>) => void;
  dispatchWebhookAlert: () => Promise<{ ok: boolean; error?: string }>;
  dispatchEmailAlert: (params?: {
    to?: string;
    reportType?: 'spike_alert' | 'faculty_digest';
  }) => Promise<{ ok: boolean; provider?: string; error?: string }>;
  addMobilityLog: (entry: Omit<Scope3MobilityLog, 'id' | 'submittedByUid' | 'submittedByName' | 'updatedAt'>) => void;
  addEwasteManifest: (entry: Omit<EwasteManifest, 'id' | 'submittedByUid' | 'updatedAt'>) => void;
  updateEwasteStatus: (id: string, form6Status: EwasteManifest['form6Status']) => void;
  syncTelemetryReadings: (records: TelemetryIngestRecord[]) => Promise<number>;
  registerTelemetryDevice: (device: TelemetryDeviceRecord) => Promise<void>;
  revokeTelemetryDevice: (deviceId: string) => Promise<void>;
  addOccupancyPeriod: (period: Omit<OccupancyPeriod, 'id'>) => void;
  updateDirectoryUserRole: (uid: string, role: UserRole) => Promise<void>;
  grantUserAccess: (entry: {
    uid: string;
    displayName: string;
    email?: string;
    departmentCode: DepartmentCode;
    role: UserRole;
  }) => Promise<void>;

  // Eco Hub / local progress
  ecoProgress: LocalEcoProgress;
  collectOrb: (orbId: string) => void;
  markBuildingVisited: (buildingId: string) => void;
  completeDailyMission: () => void;
  recordQuizScore: (score: number) => void;
  updateAvatar: (avatar: AvatarConfig) => void;
  addPledge: (name: string, department: string, pledge: string) => void;
  resetDemoState: () => void;

  // Global modals
  ecoHubOpen: boolean;
  ecoHubInitialTab: string;
  openEcoHub: (tab?: string) => void;
  closeEcoHub: () => void;
  accessModalOpen: boolean;
  setAccessModalOpen: (open: boolean) => void;
  selectedBuildingId: string | null;
  setSelectedBuildingId: (id: string | null) => void;
  buildingTerminalTab: 'overview' | 'rooms' | 'simulator' | 'edit';
  setBuildingTerminalTab: (tab: 'overview' | 'rooms' | 'simulator' | 'edit') => void;
  aiFocusBuildingCode: string | undefined;
  setAiFocusBuildingCode: (code: string | undefined) => void;

  // Language switcher & Quick-Spot Issue Spotter
  lang: AppLang;
  setLang: (lang: AppLang) => void;
  t: (key: TranslationKey) => string;
  spotIssues: SpotIssue[];
  spotModalOpen: boolean;
  setSpotModalOpen: (open: boolean) => void;
  spotPresetBuildingId: string | null;
  setSpotPresetBuildingId: (id: string | null) => void;
  openSpotModal: (buildingId?: string) => void;
  reportSpotIssue: (input: {
    buildingId: string;
    issueType: SpotIssueType;
    locationHint?: string;
    photoDataUrl?: string;
  }) => Promise<SpotIssue | null>;
  resolveSpotIssue: (spotId: string) => Promise<void>;
}

const EarthlyticsContext = createContext<EarthlyticsContextValue | null>(null);

const INITIAL_DIRECTORY: UserRecordSummary[] = [
  { uid: 'demo-fac-1', displayName: 'Dr. Kavitha Nair', role: 'viewer', departmentCode: 'ENV', status: 'Active' },
  { uid: 'demo-fac-2', displayName: 'Prof. Arvind Rao', role: 'viewer', departmentCode: 'CSE', status: 'Active' },
  { uid: 'demo-stu-1', displayName: 'Ananya Reddy', role: 'student', departmentCode: 'ENV', status: 'Active' },
  { uid: 'demo-stu-2', displayName: 'Karthik Menon', role: 'student', departmentCode: 'CSE', status: 'Active' },
  { uid: 'demo-ops-1', displayName: 'Mr. Suresh Gowda', role: 'viewer', departmentCode: 'MEC', status: 'Active' },
];

const STORAGE_KEY_LOGS = 'earthlytics_audit_logs_v1';
const STORAGE_KEY_TASKS = 'earthlytics_tasks_v1';
const STORAGE_KEY_INTERVENTIONS = 'earthlytics_interventions_v1';
const STORAGE_KEY_ANOMALIES = 'earthlytics_anomalies_v1';
const STORAGE_KEY_DEPARTMENTS = 'earthlytics_departments_v1';
const STORAGE_KEY_SETTINGS = 'earthlytics_settings_v1';
const STORAGE_KEY_CHANGES = 'earthlytics_change_records_v1';
const STORAGE_KEY_ASSUMPTIONS = 'earthlytics_audit_assumptions_v1';
const STORAGE_KEY_FIELD_READINGS = 'earthlytics_field_readings_v1';
const STORAGE_KEY_SPIKE_THRESHOLD = 'earthlytics_spike_threshold_v1';
const STORAGE_KEY_ALERT_EMAIL = 'earthlytics_alert_email_v1';
const STORAGE_KEY_MOBILITY = 'earthlytics_scope3_mobility_v1';
const STORAGE_KEY_EWASTE = 'earthlytics_ewaste_manifests_v1';
const STORAGE_KEY_ALERT_CHANNEL = 'earthlytics_alert_channel_v1';
const STORAGE_KEY_ALERT_DISPATCHES = 'earthlytics_alert_dispatches_v1';
const STORAGE_KEY_TELEMETRY_DEVICES = 'earthlytics_telemetry_devices_v1';
const STORAGE_KEY_ECO_CHECKINS = 'earthlytics_eco_checkins_v1';
const STORAGE_KEY_SPOT_ISSUES = 'earthlytics_spot_issues_v1';
const STORAGE_KEY_LANG = 'earthlytics_lang_v1';

const SEED_SPOT_ISSUES: SpotIssue[] = [
  {
    id: 'spot-seed-1',
    buildingId: 'cpl',
    buildingCode: 'CPL',
    issueType: 'ac_left_on',
    locationHint: '2nd Floor Cloud Lab #4 — AC running with empty benches',
    status: 'open',
    reportedByUid: 'demo-stu-2',
    reportedByName: 'Karthik Menon',
    createdAt: '2026-12-26T17:20:00Z',
  },
  {
    id: 'spot-seed-2',
    buildingId: 'hst',
    buildingCode: 'HST',
    issueType: 'water_leak',
    locationHint: 'Ground floor drinking water fountain tap dripping',
    status: 'open',
    reportedByUid: 'demo-stu-1',
    reportedByName: 'Ananya Reddy',
    createdAt: '2026-12-26T14:10:00Z',
  },
];

const ECO_CHECKIN_POINTS: Record<EcoCheckinActivity, number> = {
  bicycle_commute: 25,
  ev_commute: 20,
  ewaste_drop: 35,
  qr_audit_walk: 30,
  lights_off_pledge: 15,
};

const DEFAULT_ALERT_CHANNEL: AlertChannelConfig = {
  channelType: 'slack',
  webhookUrl: '',
  channelLabel: 'ABBS Estate Operations',
  autoDispatchOnScan: false,
};

const VALID_MODULES = new Set<PlatformModule>(ALL_PLATFORM_MODULES);

function readStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function getInitialRoute(): {
  page: AppPage;
  module: PlatformModule;
  qrBuildingCode: string | null;
  qrResource: ResourceType | null;
  openSpotOnLoad: boolean;
  openAuditOnLoad: boolean;
} {
  try {
    const params = new URLSearchParams(window.location.search);
    const modParam = params.get('module') as PlatformModule | null;
    const rawBuilding = params.get('building');
    const qrBuildingCode = rawBuilding ? rawBuilding.replace(/[^a-zA-Z0-9_-]/g, '').toUpperCase().slice(0, 10) : null;
    const rawRes = params.get('resource');
    const qrResource: ResourceType | null =
      rawRes === 'electricity' || rawRes === 'water' || rawRes === 'waste' ? rawRes : null;
    const openSpotOnLoad = params.get('spot') === '1';
    const openAuditOnLoad = params.get('tab') === 'audit' || params.get('audit') === '1';
    if (params.get('kiosk') === '1') {
      return { page: 'kiosk', module: 'overview', qrBuildingCode, qrResource, openSpotOnLoad: false, openAuditOnLoad: false };
    }
    if (params.get('scorecard') === '1' || params.get('public') === '1') {
      return { page: 'platform', module: 'public_scorecard', qrBuildingCode, qrResource, openSpotOnLoad: false, openAuditOnLoad: false };
    }
    if (modParam && VALID_MODULES.has(modParam)) {
      return { page: 'platform', module: modParam, qrBuildingCode, qrResource, openSpotOnLoad, openAuditOnLoad };
    }
    if (params.get('autostart') === '1') {
      return { page: 'platform', module: 'audit_workflow', qrBuildingCode, qrResource, openSpotOnLoad, openAuditOnLoad };
    }
    return { page: 'home', module: 'overview', qrBuildingCode, qrResource, openSpotOnLoad, openAuditOnLoad };
  } catch {
    // Ignore URL parsing errors
  }
  return {
    page: 'home',
    module: 'overview',
    qrBuildingCode: null,
    qrResource: null,
    openSpotOnLoad: false,
    openAuditOnLoad: false,
  };
}

export function EarthlyticsProvider({ children }: { children: React.ReactNode }) {
  const initialRoute = useMemo(() => getInitialRoute(), []);
  const [activePage, setActivePage] = useState<AppPage>(initialRoute.page);
  const [activeModule, setActiveModule] = useState<PlatformModule>(initialRoute.module);
  const { theme: themeMode, toggleTheme } = useTheme();

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdminVerified, setIsAdminVerified] = useState(false);
  const [userRole, setUserRole] = useState<UserRole>('guest');
  const [roleMode, setRoleModeState] = useState<RoleMode>('explore');
  const [authError, setAuthError] = useState<string | null>(null);

  const [buildings, setBuildings] = useState<CampusBuilding[]>(SEED_BUILDINGS);
  const [logs, setLogs] = useState<AuditLog[]>(() => readStoredJson(STORAGE_KEY_LOGS, generateSeedAuditLogs()));
  const [tasks, setTasks] = useState<ConservationTask[]>(() => readStoredJson(STORAGE_KEY_TASKS, SEED_TASKS));
  const [interventions, setInterventions] = useState<Intervention[]>(() =>
    readStoredJson(STORAGE_KEY_INTERVENTIONS, SEED_INTERVENTIONS)
  );
  const [departments, setDepartments] = useState<DepartmentRecord[]>(() =>
    readStoredJson(STORAGE_KEY_DEPARTMENTS, SEED_DEPARTMENTS)
  );
  const [occupancyPeriods, setOccupancyPeriods] = useState<OccupancyPeriod[]>(SEED_OCCUPANCY_PERIODS);
  const [anomalies, setAnomalies] = useState<AnomalyAlert[]>(() =>
    readStoredJson(STORAGE_KEY_ANOMALIES, SEED_ANOMALIES)
  );
  const [history, setHistory] = useState<HistoryEntry[]>(SEED_HISTORY);
  const [notifications, setNotifications] = useState<CampusNotification[]>(SEED_NOTIFICATIONS);
  const [settings, setSettings] = useState<CampusSettings>(() =>
    readStoredJson(STORAGE_KEY_SETTINGS, SEED_SETTINGS)
  );
  const [directoryUsers, setDirectoryUsers] = useState<UserRecordSummary[]>(INITIAL_DIRECTORY);
  const [adminAllowlist, setAdminAllowlist] = useState<AdminAllowlistEntry[]>([]);
  const [auditAssumptions, setAuditAssumptions] = useState<AuditAssumptions>(() =>
    readStoredJson(STORAGE_KEY_ASSUMPTIONS, DEFAULT_AUDIT_ASSUMPTIONS)
  );
  const [changeRecords, setChangeRecords] = useState<BeforeAfterChangeRecord[]>(() =>
    readStoredJson<BeforeAfterChangeRecord[]>(STORAGE_KEY_CHANGES, DEMO_CHANGE_RECORDS).map((r) => ({
      ...r,
      approvalStatus: r.approvalStatus ?? 'approved',
    }))
  );
  const [fieldReadings, setFieldReadings] = useState<FieldMeterReading[]>(() =>
    readStoredJson<FieldMeterReading[]>(STORAGE_KEY_FIELD_READINGS, [])
  );
  const [scope3Mobility, setScope3Mobility] = useState<Scope3MobilityLog[]>(() =>
    readStoredJson<Scope3MobilityLog[]>(STORAGE_KEY_MOBILITY, SEED_SCOPE3_MOBILITY)
  );
  const [ewasteManifests, setEwasteManifests] = useState<EwasteManifest[]>(() =>
    readStoredJson<EwasteManifest[]>(STORAGE_KEY_EWASTE, SEED_EWASTE_MANIFESTS)
  );
  const [telemetryDevices, setTelemetryDevices] = useState<TelemetryDeviceRecord[]>(() =>
    readStoredJson<TelemetryDeviceRecord[]>(STORAGE_KEY_TELEMETRY_DEVICES, [])
  );
  const [ecoCheckins, setEcoCheckins] = useState<EcoCheckinRecord[]>(() =>
    readStoredJson<EcoCheckinRecord[]>(STORAGE_KEY_ECO_CHECKINS, [
      {
        id: 'chk-seed-1',
        departmentCode: 'ENV',
        activityType: 'qr_audit_walk',
        points: 30,
        note: 'Completed evening meter audit along ARY & LIB corridor.',
        submittedByUid: 'demo-stu-1',
        submittedByName: 'Ananya Reddy',
        createdAt: '2026-12-25T16:40:00Z',
      },
      {
        id: 'chk-seed-2',
        departmentCode: 'CSE',
        activityType: 'bicycle_commute',
        points: 25,
        note: 'Cycled 6 km from Magadi Road cluster to campus.',
        submittedByUid: 'demo-stu-2',
        submittedByName: 'Karthik Menon',
        createdAt: '2026-12-26T08:45:00Z',
      },
    ])
  );
  const [spotIssues, setSpotIssues] = useState<SpotIssue[]>(() =>
    readStoredJson<SpotIssue[]>(STORAGE_KEY_SPOT_ISSUES, SEED_SPOT_ISSUES)
  );
  const [lang, setLangState] = useState<AppLang>(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY_LANG);
      return stored === 'kn' || stored === 'hi' || stored === 'en' ? stored : DEFAULT_LANG;
    } catch {
      return DEFAULT_LANG;
    }
  });
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'local' | 'syncing' | 'synced'>('local');
  const isOnline = useOnlineStatus();
  const [offlineQueue, setOfflineQueue] = useState<OfflineFieldSubmission[]>(() => loadOfflineQueue());
  const [syncingOfflineQueue, setSyncingOfflineQueue] = useState(false);
  const offlineSyncInFlightRef = useRef(false);
  const [spikeThresholdPct, setSpikeThresholdPctState] = useState<number>(() =>
    readStoredJson<number>(STORAGE_KEY_SPIKE_THRESHOLD, 15)
  );
  const [alertEmail, setAlertEmailState] = useState<string>(() =>
    readStoredJson<string>(STORAGE_KEY_ALERT_EMAIL, 'estate@abbs.edu.in')
  );
  const [alertChannelConfig, setAlertChannelConfigState] = useState<AlertChannelConfig>(() =>
    readStoredJson<AlertChannelConfig>(STORAGE_KEY_ALERT_CHANNEL, DEFAULT_ALERT_CHANNEL)
  );
  const [alertDispatchHistory, setAlertDispatchHistory] = useState<AlertDispatchRecord[]>(() =>
    readStoredJson<AlertDispatchRecord[]>(STORAGE_KEY_ALERT_DISPATCHES, [])
  );
  const [lastSpikeScanAt, setLastSpikeScanAt] = useState<string | null>(null);

  const [ecoProgress, setEcoProgress] = useState<LocalEcoProgress>(() => loadEcoProgress());
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);

  // Persist user workflow records locally so guest/demo audits survive reloads
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_LOGS, JSON.stringify(logs));
    } catch {
      // Ignore storage quota errors
    }
  }, [logs]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_TASKS, JSON.stringify(tasks));
    } catch {
      // Ignore storage quota errors
    }
  }, [tasks]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_INTERVENTIONS, JSON.stringify(interventions));
    } catch {
      // Ignore storage quota errors
    }
  }, [interventions]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_ANOMALIES, JSON.stringify(anomalies));
    } catch {
      // Ignore storage quota errors
    }
  }, [anomalies]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_DEPARTMENTS, JSON.stringify(departments));
    } catch {
      // Ignore storage quota errors
    }
  }, [departments]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_CHANGES, JSON.stringify(changeRecords));
    } catch {
      // Ignore storage quota errors
    }
  }, [changeRecords]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_ASSUMPTIONS, JSON.stringify(auditAssumptions));
    } catch {
      // Ignore storage quota errors
    }
  }, [auditAssumptions]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_FIELD_READINGS, JSON.stringify(fieldReadings));
    } catch {
      // Ignore storage quota errors
    }
  }, [fieldReadings]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_SPIKE_THRESHOLD, JSON.stringify(spikeThresholdPct));
    } catch {
      // Ignore storage quota errors
    }
  }, [spikeThresholdPct]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_ALERT_EMAIL, JSON.stringify(alertEmail));
    } catch {
      // Ignore storage quota errors
    }
  }, [alertEmail]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_MOBILITY, JSON.stringify(scope3Mobility));
    } catch {
      // Ignore storage quota errors
    }
  }, [scope3Mobility]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_EWASTE, JSON.stringify(ewasteManifests));
    } catch {
      // Ignore storage quota errors
    }
  }, [ewasteManifests]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_ALERT_CHANNEL, JSON.stringify(alertChannelConfig));
    } catch {
      // Ignore storage quota errors
    }
  }, [alertChannelConfig]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_ALERT_DISPATCHES, JSON.stringify(alertDispatchHistory));
    } catch {
      // Ignore storage quota errors
    }
  }, [alertDispatchHistory]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_TELEMETRY_DEVICES, JSON.stringify(telemetryDevices));
    } catch {
      // Ignore storage quota errors
    }
  }, [telemetryDevices]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_ECO_CHECKINS, JSON.stringify(ecoCheckins));
    } catch {
      // Ignore storage quota errors
    }
  }, [ecoCheckins]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_SPOT_ISSUES, JSON.stringify(spotIssues));
    } catch {
      // Ignore storage quota errors
    }
  }, [spotIssues]);

  const setLang = useCallback((nextLang: AppLang) => {
    setLangState(nextLang);
    setAppLanguage(nextLang);
  }, []);

  useEffect(() => {
    const syncFromI18n = (lng: string) => {
      const normalized: AppLang = lng === 'kn' || lng === 'hi' ? lng : 'en';
      setLangState((prev) => (prev === normalized ? prev : normalized));
    };
    syncFromI18n(i18n.language);
    i18n.on('languageChanged', syncFromI18n);
    return () => {
      i18n.off('languageChanged', syncFromI18n);
    };
  }, []);

  const t = useCallback((key: TranslationKey) => translate(lang, key), [lang]);

  const [ecoHubOpen, setEcoHubOpen] = useState(false);
  const [ecoHubInitialTab, setEcoHubInitialTab] = useState('daily');
  const [accessModalOpen, setAccessModalOpen] = useState(false);
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(() => {
    if (!initialRoute.openAuditOnLoad || !initialRoute.qrBuildingCode) return null;
    const matched = SEED_BUILDINGS.find((b) => b.code.toUpperCase() === initialRoute.qrBuildingCode);
    return matched?.id ?? SEED_BUILDINGS[0]?.id ?? null;
  });
  const [buildingTerminalTab, setBuildingTerminalTab] = useState<
    'overview' | 'rooms' | 'simulator' | 'edit'
  >(() => (initialRoute.openAuditOnLoad ? 'rooms' : 'overview'));
  const [aiFocusBuildingCode, setAiFocusBuildingCode] = useState<string | undefined>(undefined);
  const [spotModalOpen, setSpotModalOpen] = useState(initialRoute.openSpotOnLoad);
  const [spotPresetBuildingId, setSpotPresetBuildingId] = useState<string | null>(() => {
    if (!initialRoute.qrBuildingCode) return null;
    const matched = SEED_BUILDINGS.find((b) => b.code.toUpperCase() === initialRoute.qrBuildingCode);
    return matched?.id ?? null;
  });

  const showToast = useCallback((message: string) => {
    const id = Date.now();
    setToast({ id, message });
    window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 3400);
  }, []);

  // Test Firestore connectivity once on boot
  useEffect(() => {
    void testConnection();
  }, []);

  // Auth listener + trusted admin doc lookup
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      if (!fbUser) {
        setIsAdminVerified(false);
        setUserRole('guest');
        setRoleModeState('explore');
        setAuthReady(true);
        return;
      }

      try {
        const emailLower = (fbUser.email || '').toLowerCase();
        let verifiedAdmin =
          Boolean(fbUser.emailVerified) && BOOTSTRAP_ADMIN_EMAILS.has(emailLower);
        if (!verifiedAdmin) {
          try {
            const adminSnap = await getDoc(doc(db, 'admins', fbUser.uid));
            verifiedAdmin = Boolean(fbUser.emailVerified) && adminSnap.exists();
          } catch {
            verifiedAdmin = false;
          }
        }
        setIsAdminVerified(verifiedAdmin);

        const profileRef = doc(db, 'users', fbUser.uid);
        let assignedRole: UserRole = verifiedAdmin ? 'admin' : 'student';
        try {
          const profileSnap = await getDoc(profileRef);
          if (profileSnap.exists()) {
            const data = profileSnap.data() as { role?: UserRole };
            if (verifiedAdmin) assignedRole = 'admin';
            else if (data.role === 'viewer' || data.role === 'student') assignedRole = data.role;
          } else {
            await setDoc(profileRef, {
              uid: fbUser.uid,
              displayName: fbUser.displayName || 'ABBS Campus Member',
              email: fbUser.email || '',
              role: verifiedAdmin ? 'admin' : 'student',
              departmentCode: 'ENV',
              xp: ecoProgress.xp,
              updatedAt: serverTimestamp(),
            });
          }
        } catch {
          // Non-fatal if rules deny profile creation before email verification
        }

        if (verifiedAdmin && BOOTSTRAP_ADMIN_EMAILS.has(emailLower)) {
          try {
            const ownerAdminSnap = await getDoc(doc(db, 'admins', fbUser.uid));
            if (!ownerAdminSnap.exists()) {
              await setDoc(doc(db, 'admins', fbUser.uid), {
                uid: fbUser.uid,
                email: fbUser.email || emailLower,
                displayName: (fbUser.displayName || 'Campus Administrator').slice(0, 120),
                grantedBy: 'bootstrap',
                grantedAt: serverTimestamp(),
                note: 'Primary campus administrator',
              });
            }
          } catch {
            // Non-fatal if offline
          }
        }

        setUserRole(assignedRole);
        if (assignedRole === 'admin') setRoleModeState('manage');
        else if (assignedRole === 'viewer') setRoleModeState('monitor');
        else setRoleModeState('explore');
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, [ecoProgress.xp]);

  // Bounded cloud sync when signed in (syncs all shared operational collections)
  useEffect(() => {
    if (!authReady || !user) {
      setCloudSyncStatus('local');
      return;
    }
    let cancelled = false;
    async function syncFromCloud() {
      setCloudSyncStatus('syncing');
      try {
        // Shared assumptions
        const assumpSnap = await getDoc(doc(db, 'auditAssumptions', 'default'));
        if (!cancelled && assumpSnap.exists()) {
          const data = assumpSnap.data() as Partial<AuditAssumptions>;
          setAuditAssumptions((prev) => ({
            ...prev,
            electricityTariffInr: data.electricityTariffInr ?? prev.electricityTariffInr,
            waterTariffInr: data.waterTariffInr ?? prev.waterTariffInr,
            gridEmissionFactorKgPerKwh: data.gridEmissionFactorKgPerKwh ?? prev.gridEmissionFactorKgPerKwh,
            compostDiversionTargetPct: data.compostDiversionTargetPct ?? prev.compostDiversionTargetPct,
            wetWasteSharePct: data.wetWasteSharePct ?? prev.wetWasteSharePct,
            biogasSharePct: data.biogasSharePct ?? prev.biogasSharePct,
            weatherNote: data.weatherNote ?? prev.weatherNote,
            occupancyBasisNote: data.occupancyBasisNote ?? prev.occupancyBasisNote,
          }));
        }

        // Settings
        try {
          const settingsSnap = await getDoc(doc(db, 'settings', 'default'));
          if (!cancelled && settingsSnap.exists()) {
            const s = settingsSnap.data() as Partial<CampusSettings>;
            setSettings((prev) => ({
              campusName: s.campusName ?? prev.campusName,
              location: s.location ?? prev.location,
              academicYear: s.academicYear ?? prev.academicYear,
              electricityTariffInr: s.electricityTariffInr ?? prev.electricityTariffInr,
              waterTariffInr: s.waterTariffInr ?? prev.waterTariffInr,
              gridEmissionFactorKgPerKwh: s.gridEmissionFactorKgPerKwh ?? prev.gridEmissionFactorKgPerKwh,
              wasteRecyclingTargetPct: s.wasteRecyclingTargetPct ?? prev.wasteRecyclingTargetPct,
            }));
          }
        } catch {
          // Optional settings doc
        }

        // Remaining operational collections synced cleanly with bounded queries
        const [
          tasksSnap,
          interventionsSnap,
          anomaliesSnap,
          departmentsSnap,
          changesSnap,
          readingsSnap,
          mobilitySnap,
          ewasteSnap,
          ecoCheckinsSnap,
          campusSpotsSnap,
        ] = await Promise.all([
          getDocs(query(collection(db, 'tasks'), limit(50))).catch(() => null),
          getDocs(query(collection(db, 'interventions'), limit(50))).catch(() => null),
          getDocs(query(collection(db, 'anomalies'), limit(50))).catch(() => null),
          getDocs(query(collection(db, 'departments'), limit(20))).catch(() => null),
          getDocs(
            isAdminVerified
              ? query(collection(db, 'changeRecords'), limit(50))
              : query(collection(db, 'changeRecords'), where('approvalStatus', '==', 'approved'), limit(50))
          ).catch(() => null),
          getDocs(
            isAdminVerified
              ? query(collection(db, 'fieldReadings'), limit(50))
              : query(collection(db, 'fieldReadings'), where('submittedByUid', '==', user!.uid), limit(50))
          ).catch(() => null),
          getDocs(query(collection(db, 'scope3Mobility'), limit(60))).catch(() => null),
          getDocs(query(collection(db, 'ewasteManifests'), limit(60))).catch(() => null),
          getDocs(query(collection(db, 'ecoCheckins'), limit(80))).catch(() => null),
          getDocs(query(collection(db, 'campusSpots'), limit(60))).catch(() => null),
        ]);

        if (!cancelled && campusSpotsSnap && !campusSpotsSnap.empty) {
          const remoteSpots = campusSpotsSnap.docs.map((d) => {
            const raw = d.data() as SpotIssue & { createdAt?: unknown; fixedAt?: unknown };
            return {
              ...raw,
              createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
              fixedAt: typeof raw.fixedAt === 'string' ? raw.fixedAt : undefined,
            } satisfies SpotIssue;
          });
          setSpotIssues((prev) => {
            const byId = new Map(prev.map((s) => [s.id, s]));
            remoteSpots.forEach((s) => {
              const localPrev = byId.get(s.id);
              byId.set(s.id, { ...s, photoDataUrl: localPrev?.photoDataUrl });
            });
            return [...byId.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 80);
          });
        }

        if (!cancelled && ecoCheckinsSnap && !ecoCheckinsSnap.empty) {
          const remoteCheckins = ecoCheckinsSnap.docs.map((d) => {
            const raw = d.data() as EcoCheckinRecord & { createdAt?: unknown };
            return {
              ...raw,
              createdAt:
                typeof raw.createdAt === 'string'
                  ? raw.createdAt
                  : new Date().toISOString(),
            } satisfies EcoCheckinRecord;
          });
          setEcoCheckins((prev) => {
            const byId = new Map(prev.map((c) => [c.id, c]));
            remoteCheckins.forEach((c) => byId.set(c.id, c));
            return [...byId.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 100);
          });
        }

        if (!cancelled && tasksSnap && !tasksSnap.empty) {
          const remote = tasksSnap.docs.map((d) => d.data() as ConservationTask);
          setTasks((prev) => {
            const byId = new Map(prev.map((t) => [t.id, t]));
            remote.forEach((r) => byId.set(r.id, r));
            return [...byId.values()];
          });
        }

        if (!cancelled && interventionsSnap && !interventionsSnap.empty) {
          const remote = interventionsSnap.docs.map((d) => d.data() as Intervention);
          setInterventions((prev) => {
            const byId = new Map(prev.map((i) => [i.id, i]));
            remote.forEach((r) => byId.set(r.id, r));
            return [...byId.values()];
          });
        }

        if (!cancelled && anomaliesSnap && !anomaliesSnap.empty) {
          const remote = anomaliesSnap.docs.map((d) => d.data() as AnomalyAlert);
          setAnomalies((prev) => {
            const byId = new Map(prev.map((a) => [a.id, a]));
            remote.forEach((r) => byId.set(r.id, r));
            return [...byId.values()];
          });
        }

        if (!cancelled && departmentsSnap && !departmentsSnap.empty) {
          const remote = departmentsSnap.docs.map((d) => d.data() as DepartmentRecord);
          setDepartments((prev) => {
            const byCode = new Map(prev.map((dept) => [dept.code, dept]));
            remote.forEach((r) => {
              const existing = byCode.get(r.code);
              byCode.set(r.code, { ...existing, ...r });
            });
            return [...byCode.values()];
          });
        }

        if (!cancelled && changesSnap && !changesSnap.empty) {
          const remote = changesSnap.docs.map((d) => d.data() as BeforeAfterChangeRecord);
          setChangeRecords((prev) => {
            const byId = new Map(prev.map((r) => [r.id, r]));
            remote.forEach((r) => byId.set(r.id, { ...r, updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : new Date().toISOString() }));
            return [...byId.values()];
          });
        }

        if (!cancelled && readingsSnap && !readingsSnap.empty) {
          const remoteReadings = readingsSnap.docs.map((d) => d.data() as FieldMeterReading);
          setFieldReadings((prev) => {
            const byId = new Map(prev.map((r) => [r.id, r]));
            remoteReadings.forEach((r) => byId.set(r.id, { ...r, createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString() }));
            return [...byId.values()];
          });
        }

        if (!cancelled && mobilitySnap && !mobilitySnap.empty) {
          const remoteMobility = mobilitySnap.docs.map((d) => d.data() as Scope3MobilityLog);
          setScope3Mobility((prev) => {
            const byId = new Map(prev.map((m) => [m.id, m]));
            remoteMobility.forEach((m) =>
              byId.set(m.id, {
                ...m,
                updatedAt: typeof m.updatedAt === 'string' ? m.updatedAt : new Date().toISOString(),
              })
            );
            return [...byId.values()];
          });
        }

        if (!cancelled && ewasteSnap && !ewasteSnap.empty) {
          const remoteEwaste = ewasteSnap.docs.map((d) => d.data() as EwasteManifest);
          setEwasteManifests((prev) => {
            const byId = new Map(prev.map((e) => [e.id, e]));
            remoteEwaste.forEach((e) =>
              byId.set(e.id, {
                ...e,
                updatedAt: typeof e.updatedAt === 'string' ? e.updatedAt : new Date().toISOString(),
              })
            );
            return [...byId.values()];
          });
        }

        // Load user directory, admin allowlist, and revocable BMS devices for verified admins
        if (!cancelled && isAdminVerified) {
          const [usersSnap, adminsSnap, devicesSnap] = await Promise.all([
            getDocs(query(collection(db, 'users'), limit(50))).catch(() => null),
            getDocs(query(collection(db, 'admins'), limit(50))).catch(() => null),
            getDocs(query(collection(db, 'telemetryDevices'), limit(80))).catch(() => null),
          ]);
          if (!cancelled && devicesSnap && !devicesSnap.empty) {
            const remoteDevices = devicesSnap.docs.map((d) => d.data() as TelemetryDeviceRecord);
            setTelemetryDevices((prev) => {
              const byId = new Map(prev.map((dev) => [dev.deviceId, dev]));
              remoteDevices.forEach((dev) => byId.set(dev.deviceId, dev));
              return [...byId.values()];
            });
            try {
              const idToken = await user!.getIdToken();
              void fetch('/api/telemetry/devices/sync', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${idToken}`,
                },
                body: JSON.stringify({ devices: remoteDevices.slice(0, 80) }),
              }).catch(() => undefined);
            } catch {
              // Ignore sync error if token unavailable
            }
          }
          if (!cancelled && usersSnap && !usersSnap.empty) {
            const remoteUsers = usersSnap.docs.map((d) => {
              const raw = d.data() as Partial<UserRecordSummary> & { uid?: string; email?: string };
              return {
                uid: raw.uid || d.id,
                displayName: raw.displayName || raw.email || 'Campus User',
                email: raw.email,
                role: raw.role || 'student',
                departmentCode: raw.departmentCode || 'ENV',
                status: 'Cloud Verified',
              } satisfies UserRecordSummary;
            });
            setDirectoryUsers((prev) => {
              const byUid = new Map(prev.map((u) => [u.uid, u]));
              remoteUsers.forEach((u) => byUid.set(u.uid, u));
              return [...byUid.values()];
            });
          }
          if (!cancelled && adminsSnap && !adminsSnap.empty) {
            setAdminAllowlist(
              adminsSnap.docs.map((d) => {
                const raw = d.data() as AdminAllowlistEntry;
                return {
                  uid: raw.uid || d.id,
                  email: raw.email,
                  displayName: raw.displayName,
                  grantedBy: raw.grantedBy,
                  note: raw.note,
                };
              })
            );
          }
        }

        if (!cancelled) setCloudSyncStatus('synced');
      } catch {
        // Stay gracefully on local cache if rules not deployed yet or offline
        if (!cancelled) setCloudSyncStatus('local');
      }
    }
    void syncFromCloud();
    return () => {
      cancelled = true;
    };
  }, [authReady, isAdminVerified, user]);

  const setRoleMode = useCallback(
    (mode: RoleMode) => {
      if (mode === 'manage' && !isAdminVerified) {
        showToast('Admin Manage Mode is restricted to the authorized campus administrator account.');
        return;
      }
      setRoleModeState(mode);
      const label =
        mode === 'manage'
          ? 'Manage Mode (Verified Admin)'
          : mode === 'monitor'
            ? 'Monitor Mode (Read-Only)'
            : 'Explore Mode';
      showToast(`Switched view to ${label}`);
    },
    [isAdminVerified, showToast]
  );

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      setAccessModalOpen(false);
      showToast('Signed in with Google');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in was cancelled.';
      setAuthError(msg.includes('popup-closed') ? 'Sign-in popup was closed before completing.' : msg);
    }
  }, [showToast]);

  const signOutUser = useCallback(async () => {
    try {
      await signOut(auth);
      showToast('Signed out');
    } catch {
      showToast('Could not sign out right now');
    }
  }, [showToast]);

  const pushHistory = useCallback(
    (action: string, entity: string, summary: string) => {
      const entry: HistoryEntry = {
        id: `hist-${Date.now()}`,
        actorUid: user?.uid || 'session-user',
        actorName: user?.displayName || 'Workspace Session',
        action,
        entity,
        summary,
        timestamp: new Date().toISOString(),
      };
      setHistory((prev) => [entry, ...prev].slice(0, 80));
    },
    [user]
  );

  const updateBuilding = useCallback(
    async (id: string, patch: Partial<CampusBuilding>) => {
      setBuildings((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
      const target = buildings.find((b) => b.id === id);
      pushHistory('Update Building', target?.code || id.toUpperCase(), `Updated profile details for ${target?.name || id}.`);
      if (isAdminVerified && user) {
        try {
          await setDoc(
            doc(db, 'buildings', id),
            {
              id,
              code: patch.code ?? target?.code ?? id.toUpperCase(),
              name: patch.name ?? target?.name ?? id,
              category: patch.category ?? target?.category ?? 'academic',
              floorAreaSqm: patch.floorAreaSqm ?? target?.floorAreaSqm ?? 100,
              occupancy: patch.occupancy ?? target?.occupancy ?? 10,
              floors: patch.floors ?? target?.floors ?? 1,
              description: patch.description ?? target?.description ?? '',
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `buildings/${id}`);
        }
      }
      showToast(`Saved ${target?.code || id.toUpperCase()} building record`);
    },
    [buildings, isAdminVerified, pushHistory, showToast, user]
  );

  const addOrUpdateAuditLog = useCallback(
    async (input: Omit<AuditLog, 'id' | 'updatedAt' | 'updatedBy'>) => {
      const id = `${input.buildingId}-${input.month}-${input.resource[0]}`;
      const record: AuditLog = {
        ...input,
        id,
        updatedBy: user?.displayName || 'Admin Session',
        updatedAt: new Date().toISOString(),
      };
      setLogs((prev) => {
        const exists = prev.some((l) => l.buildingId === input.buildingId && l.month === input.month && l.resource === input.resource);
        if (exists) {
          return prev.map((l) =>
            l.buildingId === input.buildingId && l.month === input.month && l.resource === input.resource ? record : l
          );
        }
        return [...prev, record];
      });
      pushHistory('Log Audit Reading', `${input.buildingId.toUpperCase()} / ${input.resource}`, `Saved ${input.value} ${input.unit} for ${input.month}.`);
      if (isAdminVerified && user) {
        try {
          await setDoc(doc(db, 'auditLogs', id), {
            ...record,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `auditLogs/${id}`);
        }
      }
      showToast(`Logged ${input.value} ${input.unit} for ${input.month}`);
    },
    [isAdminVerified, pushHistory, showToast, user]
  );

  const bulkImportLogs = useCallback(
    async (rows: Array<{ buildingCode: string; month: string; resource: ResourceType; value: number; notes?: string }>) => {
      const codeMap = new Map(buildings.map((b) => [b.code.toUpperCase(), b]));
      let imported = 0;
      const updates: AuditLog[] = [];
      for (const r of rows) {
        const b = codeMap.get(r.buildingCode.toUpperCase());
        if (!b) continue;
        const unit: AuditLog['unit'] = r.resource === 'electricity' ? 'kWh' : r.resource === 'water' ? 'kL' : 'kg';
        updates.push({
          id: `${b.id}-${r.month}-${r.resource[0]}`,
          buildingId: b.id,
          month: r.month,
          resource: r.resource,
          value: r.value,
          unit,
          notes: r.notes || 'Imported from CSV/Excel',
          verified: !b.isConcept,
          updatedBy: user?.displayName || 'Bulk Import',
          updatedAt: new Date().toISOString(),
        });
        imported += 1;
      }
      if (updates.length > 0) {
        setLogs((prev) => {
          const map = new Map(prev.map((l) => [`${l.buildingId}-${l.month}-${l.resource}`, l]));
          updates.forEach((u) => map.set(`${u.buildingId}-${u.month}-${u.resource}`, u));
          return [...map.values()];
        });
        pushHistory('Bulk Data Import', 'AuditLogs', `Imported ${imported} validated resource rows via CSV/Excel.`);
        showToast(`Imported ${imported} audit rows`);
      }
      return imported;
    },
    [buildings, pushHistory, showToast, user]
  );

  const addTask = useCallback(
    async (input: Omit<ConservationTask, 'id'>) => {
      const id = `task-${Date.now()}`;
      const record: ConservationTask = { ...input, id };
      setTasks((prev) => [record, ...prev]);
      pushHistory('Create Task', input.departmentCode, `Created task: ${input.title}`);
      if (isAdminVerified && user) {
        try {
          await setDoc(doc(db, 'tasks', id), {
            id,
            title: input.title.slice(0, 160),
            buildingId: input.buildingId.slice(0, 32),
            departmentCode: input.departmentCode,
            priority: input.priority,
            status: input.status,
            ownerName: (input.ownerName || '').slice(0, 100),
            estimatedSavings: (input.estimatedSavings || '').slice(0, 120),
            dueDate: (input.dueDate || '').slice(0, 20),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `tasks/${id}`);
        }
      }
      showToast(isAdminVerified ? 'Conservation task synced to cloud' : 'Conservation task added');
    },
    [isAdminVerified, pushHistory, showToast, user]
  );

  const updateTaskStatus = useCallback(
    async (id: string, status: ConservationTask['status']) => {
      const target = tasks.find((t) => t.id === id);
      setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)));
      pushHistory('Update Task Status', id, `Changed task status to ${status.replace('_', ' ')}.`);
      if (isAdminVerified && user && target) {
        try {
          await setDoc(
            doc(db, 'tasks', id),
            {
              id: target.id,
              title: target.title.slice(0, 160),
              buildingId: target.buildingId.slice(0, 32),
              departmentCode: target.departmentCode,
              priority: target.priority,
              status,
              ownerName: (target.ownerName || '').slice(0, 100),
              estimatedSavings: (target.estimatedSavings || '').slice(0, 120),
              dueDate: (target.dueDate || '').slice(0, 20),
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `tasks/${id}`);
        }
      }
      showToast(`Task marked ${status.replace('_', ' ')}`);
    },
    [isAdminVerified, pushHistory, showToast, tasks, user]
  );

  const addIntervention = useCallback(
    async (input: Omit<Intervention, 'id'>) => {
      const id = `int-${Date.now()}`;
      const record: Intervention = { ...input, id };
      setInterventions((prev) => [record, ...prev]);
      pushHistory('Add Intervention', input.buildingId.toUpperCase(), `Logged intervention: ${input.title}`);
      if (isAdminVerified && user) {
        try {
          await setDoc(doc(db, 'interventions', id), {
            id,
            title: input.title.slice(0, 160),
            buildingId: input.buildingId.slice(0, 32),
            category: input.category,
            status: input.status,
            beforeMetric: (input.beforeMetric || '').slice(0, 100),
            afterMetric: (input.afterMetric || '').slice(0, 100),
            annualSavingInr: Math.max(0, Number(input.annualSavingInr) || 0),
            co2SavedKg: Math.max(0, Number(input.co2SavedKg) || 0),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `interventions/${id}`);
        }
      }
      showToast(isAdminVerified ? 'Intervention synced to cloud' : 'Intervention added to Impact Tracker');
    },
    [isAdminVerified, pushHistory, showToast, user]
  );

  const updateAnomalyStatus = useCallback(
    async (id: string, status: AnomalyAlert['status']) => {
      const target = anomalies.find((a) => a.id === id);
      setAnomalies((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));
      pushHistory('Update Anomaly', id, `Marked anomaly alert as ${status}.`);
      if (isAdminVerified && user && target) {
        try {
          await setDoc(
            doc(db, 'anomalies', id),
            {
              id: target.id,
              buildingId: target.buildingId.slice(0, 32),
              resource: target.resource,
              severity: target.severity,
              summary: target.summary.slice(0, 300),
              deviationPct: target.deviationPct,
              status,
              detectedAt: (target.detectedAt || '').slice(0, 30),
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `anomalies/${id}`);
        }
      }
      showToast(`Anomaly marked ${status}`);
    },
    [anomalies, isAdminVerified, pushHistory, showToast, user]
  );

  const addDepartmentPoints = useCallback(
    (code: DepartmentCode, delta: number) => {
      setDepartments((prev) =>
        prev.map((d) => {
          if (d.code !== code) return d;
          const next = { ...d, points: Math.max(0, d.points + delta) };
          if (isAdminVerified && user) {
            void setDoc(
              doc(db, 'departments', code),
              {
                code: next.code,
                name: next.name.slice(0, 120),
                head: (next.head || '').slice(0, 120),
                membersCount: next.membersCount,
                points: next.points,
                focusArea: (next.focusArea || '').slice(0, 240),
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            ).catch((err) => {
              handleFirestoreError(err, OperationType.WRITE, `departments/${code}`);
            });
          }
          return next;
        })
      );
    },
    [isAdminVerified, user]
  );

  const markNotificationRead = useCallback((id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    showToast('All notifications marked read');
  }, [showToast]);

  const updateSettings = useCallback(
    (patch: Partial<CampusSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        if (isAdminVerified && user) {
          void setDoc(
            doc(db, 'settings', 'default'),
            {
              campusName: next.campusName.slice(0, 160),
              location: next.location.slice(0, 160),
              academicYear: next.academicYear.slice(0, 30),
              electricityTariffInr: next.electricityTariffInr,
              waterTariffInr: next.waterTariffInr,
              gridEmissionFactorKgPerKwh: next.gridEmissionFactorKgPerKwh,
              wasteRecyclingTargetPct: next.wasteRecyclingTargetPct,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          ).catch((err) => {
            handleFirestoreError(err, OperationType.WRITE, 'settings/default');
          });
        }
        return next;
      });
      pushHistory('Update Settings', 'Tariffs & Factors', 'Updated campus utility tariff or emission factors.');
      showToast(isAdminVerified ? 'Campus settings synced to cloud' : 'Campus settings saved');
    },
    [isAdminVerified, pushHistory, showToast, user]
  );

  const updateAuditAssumptions = useCallback(
    (patch: Partial<AuditAssumptions>) => {
      setAuditAssumptions((prev) => {
        const next = { ...prev, ...patch };
        if (isAdminVerified && user) {
          void setDoc(
            doc(db, 'auditAssumptions', 'default'),
            {
              electricityTariffInr: next.electricityTariffInr,
              waterTariffInr: next.waterTariffInr,
              gridEmissionFactorKgPerKwh: next.gridEmissionFactorKgPerKwh,
              tariffCategory: next.tariffCategory ?? 'ht2b_institutional',
              contractDemandKva: next.contractDemandKva ?? 420,
              powerFactor: next.powerFactor ?? 0.96,
              peakSharePct: next.peakSharePct ?? 24,
              offPeakSharePct: next.offPeakSharePct ?? 16,
              ceaPresetId: next.ceaPresetId ?? 'cea_v21_national',
              compostDiversionTargetPct: next.compostDiversionTargetPct,
              wetWasteSharePct: next.wetWasteSharePct,
              landfillHaulEnergyKwhPerKg: next.landfillHaulEnergyKwhPerKg,
              fertilizerEnergySavedKwhPerKg: next.fertilizerEnergySavedKwhPerKg,
              irrigationPumpEnergyKwhPerKg: next.irrigationPumpEnergyKwhPerKg,
              biogasSharePct: next.biogasSharePct,
              biogasKwhPerKg: next.biogasKwhPerKg,
              weatherNote: next.weatherNote.slice(0, 400),
              occupancyBasisNote: next.occupancyBasisNote.slice(0, 400),
              updatedBy: user.uid,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          ).catch((err) => {
            handleFirestoreError(err, OperationType.WRITE, 'auditAssumptions/default');
          });
        }
        return next;
      });
      pushHistory('Update Audit Assumptions', 'Workflow', 'Updated normalization or compost energy assumptions.');
      showToast(isAdminVerified && user ? 'Assumptions saved & synced to cloud' : 'Audit assumptions saved locally');
    },
    [isAdminVerified, pushHistory, showToast, user]
  );

  const addChangeRecord = useCallback(
    (record: Omit<BeforeAfterChangeRecord, 'id' | 'updatedAt'>) => {
      const approvalStatus: BeforeAfterChangeRecord['approvalStatus'] =
        isAdminVerified ? 'approved' : 'pending';
      const next: BeforeAfterChangeRecord = {
        ...record,
        id: `chg-${Date.now()}`,
        approvalStatus,
        submittedByUid: user?.uid || 'local-session',
        submittedByName: user?.displayName || record.ownerName || 'Campus Contributor',
        updatedAt: new Date().toISOString(),
      };
      setChangeRecords((prev) => [next, ...prev]);
      if (user?.emailVerified && authReady) {
        void setDoc(doc(db, 'changeRecords', next.id), {
          id: next.id,
          title: next.title.slice(0, 160),
          buildingId: next.buildingId,
          resource: next.resource,
          baselinePeriod: next.baselinePeriod.slice(0, 60),
          afterPeriod: next.afterPeriod.slice(0, 60),
          beforeValue: next.beforeValue,
          afterValue: next.afterValue,
          unit: next.unit,
          occupancyAtBaseline: next.occupancyAtBaseline,
          occupancyAtAfter: next.occupancyAtAfter,
          floorAreaSqm: next.floorAreaSqm,
          actionSummary: next.actionSummary.slice(0, 500),
          ownerName: next.ownerName.slice(0, 100),
          departmentCode: next.departmentCode,
          status: next.status,
          assumptionsNote: next.assumptionsNote.slice(0, 500),
          approvalStatus: isAdminVerified ? 'approved' : 'pending',
          submittedByUid: user.uid,
          submittedByName: (user.displayName || 'ABBS Member').slice(0, 120),
          updatedAt: serverTimestamp(),
        }).catch((err) => {
          handleFirestoreError(err, OperationType.CREATE, `changeRecords/${next.id}`);
        });
      }
      pushHistory('Add Before/After Change', record.buildingId.toUpperCase(), `Added change report: ${record.title} (${approvalStatus})`);
      showToast(
        approvalStatus === 'pending'
          ? 'Change submitted for faculty approval'
          : 'Before-and-after change saved'
      );
    },
    [authReady, isAdminVerified, pushHistory, roleMode, showToast, user]
  );

  const updateChangeRecordStatus = useCallback(
    (id: string, status: BeforeAfterChangeRecord['status']) => {
      setChangeRecords((prev) =>
        prev.map((r) => (r.id === id ? { ...r, status, updatedAt: new Date().toISOString() } : r))
      );
      pushHistory('Update Change Status', id, `Marked change record as ${status.replace('_', ' ')}.`);
      showToast(`Change marked ${status.replace('_', ' ')}`);
    },
    [pushHistory, showToast]
  );

  const reviewChangeRecord = useCallback(
    async (id: string, decision: 'approved' | 'rejected', note = '') => {
      const reviewer = user?.displayName || 'Faculty Admin';
      setChangeRecords((prev) =>
        prev.map((r) =>
          r.id === id
            ? {
                ...r,
                approvalStatus: decision,
                status: decision === 'approved' ? 'verified' : r.status,
                reviewedBy: reviewer,
                reviewedNote: note.slice(0, 300),
                updatedAt: new Date().toISOString(),
              }
            : r
        )
      );
      if (isAdminVerified && user) {
        try {
          await updateDoc(doc(db, 'changeRecords', id), {
            approvalStatus: decision,
            status: decision === 'approved' ? 'verified' : 'planned',
            reviewedBy: reviewer.slice(0, 120),
            reviewedNote: note.slice(0, 300),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `changeRecords/${id}`);
        }
      }
      pushHistory(`Change ${decision}`, id, `${reviewer} ${decision} change record.${note ? ` Note: ${note}` : ''}`);
      showToast(`Change record ${decision}`);
    },
    [isAdminVerified, pushHistory, showToast, user]
  );

  const deleteChangeRecord = useCallback(
    (id: string) => {
      setChangeRecords((prev) => prev.filter((r) => r.id !== id));
      showToast('Change record removed');
    },
    [showToast]
  );

  const runSpikeScan = useCallback(
    (customThresholdPct?: number) => {
      const pct = customThresholdPct ?? spikeThresholdPct;
      const spikes = detectMonthlySpikes(buildings, logs, pct);
      setLastSpikeScanAt(new Date().toISOString());
      if (spikes.length === 0) {
        showToast(`Spike check clear — no block exceeded +${pct}% vs baseline`);
        return 0;
      }
      setAnomalies((prev) => {
        const existingIds = new Set(prev.map((a) => a.id));
        const fresh = spikes.filter((s) => !existingIds.has(s.id)).map(spikeToAnomalyAlert);
        if (fresh.length === 0) return prev;
        return [...fresh, ...prev];
      });
      setNotifications((prev) => {
        const existingIds = new Set(prev.map((n) => n.id));
        const freshNotifs: CampusNotification[] = spikes
          .filter((s) => !existingIds.has(`notif-${s.id}`))
          .slice(0, 5)
          .map((s) => ({
            id: `notif-${s.id}`,
            title: `${s.severity === 'high' ? 'High' : 'Medium'} spike on ${s.buildingCode} (${s.resource})`,
            body: s.summary,
            severity: 'warning',
            read: false,
            createdAt: new Date().toISOString().slice(0, 10),
          }));
        return [...freshNotifs, ...prev].slice(0, 30);
      });
      pushHistory('Run Spike Scan', 'Anomalies', `Detected ${spikes.length} spike(s) at ≥ +${pct}% threshold.`);
      showToast(`Spike scan found ${spikes.length} alert(s) ≥ +${pct}%`);
      return spikes.length;
    },
    [buildings, logs, pushHistory, showToast, spikeThresholdPct]
  );

  const persistFieldReading = useCallback(
    async (
      reading: SubmitFieldReadingInput,
      options?: { skipOfflineQueue?: boolean; replaceOfflineId?: string }
    ): Promise<FieldMeterReading> => {
      const autoApprove = isAdminVerified;
      const id = `fld-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const capturedAt = reading.capturedAt || new Date().toISOString();

      const geofence = verifyCampusGeofence(reading.buildingId, reading.geoTag);

      // Offline-first fallback: queue QR/field submission locally if browser has lost connectivity
      if (!options?.skipOfflineQueue && typeof navigator !== 'undefined' && !navigator.onLine) {
        const { items, added } = enqueueOfflineSubmission(offlineQueue, {
          buildingId: reading.buildingId,
          buildingCode: reading.buildingCode,
          resource: reading.resource,
          month: reading.month,
          value: reading.value,
          unit: reading.unit,
          notes: reading.notes.slice(0, 400),
          source: reading.source,
          photoFileName: reading.photoFileName,
          photoMimeType: reading.photoMimeType,
          photoDataUrl: reading.evidenceDataUrl,
          geoTag: reading.geoTag,
          capturedAt,
        });
        setOfflineQueue(items);

        const localEntry: FieldMeterReading = {
          id: added.queueId,
          buildingId: reading.buildingId,
          buildingCode: reading.buildingCode,
          resource: reading.resource,
          month: reading.month,
          value: reading.value,
          unit: reading.unit,
          notes: `${reading.notes}${reading.notes ? ' · ' : ''}[Queued offline for sync]`.trim(),
          hasPhotoProof: reading.hasPhotoProof,
          photoFileName: reading.photoFileName,
          photoMimeType: reading.photoMimeType,
          photoUrl: reading.evidenceDataUrl,
          geoTag: reading.geoTag,
          geofenceDistanceMeters: geofence.distanceMeters,
          geofenceStatus: geofence.status,
          capturedAt,
          source: reading.source,
          approvalStatus: 'pending',
          submittedByUid: user?.uid || 'offline-device',
          submittedByName: user?.displayName || 'Offline Volunteer',
          createdAt: capturedAt,
        };
        setFieldReadings((prev) => [localEntry, ...prev.filter((r) => r.id !== added.queueId)].slice(0, 80));
        pushHistory('Queue Offline Reading', reading.buildingCode, `Queued ${reading.value} ${reading.unit} offline for auto-sync.`);
        showToast(`${reading.buildingCode} saved offline — will auto-sync when connected`);
        return localEntry;
      }

      // Upload attached photo or utility bill PDF to Firebase Storage when verified & online
      let photoUrl: string | undefined;
      let storagePath: string | undefined;
      if (reading.evidenceBlob && user?.emailVerified) {
        const uploaded = await uploadEvidenceToStorage({
          uid: user.uid,
          source: reading.source,
          blob: reading.evidenceBlob,
          fileName: reading.photoFileName || 'evidence.jpg',
          mimeType: reading.photoMimeType || reading.evidenceBlob.type || 'image/jpeg',
          docId: id,
        });
        if (uploaded.uploadStatus === 'uploaded') {
          photoUrl = uploaded.photoUrl;
          storagePath = uploaded.storagePath;
        }
      }

      const entry: FieldMeterReading = {
        id,
        buildingId: reading.buildingId,
        buildingCode: reading.buildingCode,
        resource: reading.resource,
        month: reading.month,
        value: reading.value,
        unit: reading.unit,
        notes: reading.notes,
        hasPhotoProof: reading.hasPhotoProof,
        photoFileName: reading.photoFileName,
        photoMimeType: reading.photoMimeType,
        photoUrl: photoUrl || reading.evidenceDataUrl,
        storagePath,
        geoTag: reading.geoTag,
        geofenceDistanceMeters: geofence.distanceMeters,
        geofenceStatus: geofence.status,
        capturedAt,
        source: reading.source,
        approvalStatus: autoApprove ? 'approved' : 'pending',
        submittedByUid: user?.uid || 'field-guest',
        submittedByName: user?.displayName || 'Campus Volunteer',
        createdAt: new Date().toISOString(),
      };
      setFieldReadings((prev) =>
        [entry, ...prev.filter((r) => !options?.replaceOfflineId || r.id !== options.replaceOfflineId)].slice(0, 80)
      );

      if (user?.emailVerified && authReady) {
        try {
          const payload: Record<string, unknown> = {
            id: entry.id,
            buildingId: entry.buildingId,
            buildingCode: entry.buildingCode,
            resource: entry.resource,
            month: entry.month,
            value: entry.value,
            unit: entry.unit,
            notes: entry.notes.slice(0, 400),
            hasPhotoProof: entry.hasPhotoProof,
            photoFileName: (entry.photoFileName || '').slice(0, 120),
            geofenceStatus: geofence.status,
            capturedAt,
            source: entry.source,
            approvalStatus: isAdminVerified ? 'approved' : 'pending',
            submittedByUid: user.uid,
            submittedByName: (user.displayName || 'ABBS Volunteer').slice(0, 120),
            createdAt: serverTimestamp(),
          };
          if (entry.photoMimeType) payload.photoMimeType = entry.photoMimeType.slice(0, 80);
          if (photoUrl) payload.photoUrl = photoUrl.slice(0, 1000);
          if (storagePath) payload.storagePath = storagePath.slice(0, 300);
          if (entry.geoTag) payload.geoTag = entry.geoTag;
          if (typeof geofence.distanceMeters === 'number') {
            payload.geofenceDistanceMeters = geofence.distanceMeters;
          }
          await setDoc(doc(db, 'fieldReadings', entry.id), payload);
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `fieldReadings/${entry.id}`);
        }
      }

      if (autoApprove) {
        await addOrUpdateAuditLog({
          buildingId: entry.buildingId,
          month: entry.month,
          resource: entry.resource,
          value: entry.value,
          unit: entry.unit,
          notes: `${entry.source === 'bill_scan' ? 'Bill Scan' : entry.source === 'qr_scan' ? 'QR Field Log' : 'Manual'}: ${entry.notes}`.trim(),
          verified: true,
        });
      } else {
        pushHistory('Submit Field Reading', entry.buildingCode, `${entry.value} ${entry.unit} submitted via ${entry.source} (pending review).`);
        showToast(`${entry.buildingCode} reading sent to Faculty Review Inbox`);
      }
      return entry;
    },
    [addOrUpdateAuditLog, authReady, isAdminVerified, offlineQueue, pushHistory, roleMode, showToast, user]
  );

  const submitFieldReading = useCallback(
    async (reading: SubmitFieldReadingInput): Promise<FieldMeterReading> => {
      return persistFieldReading(reading);
    },
    [persistFieldReading]
  );

  const syncOfflineQueueNow = useCallback(async (): Promise<number> => {
    if (!isOnline || offlineSyncInFlightRef.current || offlineQueue.length === 0) return 0;
    offlineSyncInFlightRef.current = true;
    setSyncingOfflineQueue(true);
    let syncedCount = 0;
    let workingQueue = [...offlineQueue];

    try {
      for (const item of [...offlineQueue]) {
        try {
          const evidenceBlob = item.photoDataUrl ? dataUrlToBlob(item.photoDataUrl) : undefined;
          await persistFieldReading(
            {
              buildingId: item.buildingId,
              buildingCode: item.buildingCode,
              resource: item.resource,
              month: item.month,
              value: item.value,
              unit: item.unit,
              notes: item.notes,
              hasPhotoProof: Boolean(item.photoFileName || item.photoDataUrl),
              photoFileName: item.photoFileName,
              photoMimeType: item.photoMimeType,
              geoTag: item.geoTag,
              capturedAt: item.capturedAt,
              source: item.source,
              evidenceBlob,
              evidenceDataUrl: item.photoDataUrl,
            },
            { skipOfflineQueue: true, replaceOfflineId: item.queueId }
          );
          workingQueue = removeOfflineSubmission(workingQueue, item.queueId);
          setOfflineQueue(workingQueue);
          syncedCount += 1;
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Sync retry needed';
          workingQueue = markOfflineSubmissionFailed(workingQueue, item.queueId, msg);
          setOfflineQueue(workingQueue);
        }
      }
      if (syncedCount > 0) {
        showToast(`Synced ${syncedCount} offline meter reading(s)`);
      }
      return syncedCount;
    } finally {
      offlineSyncInFlightRef.current = false;
      setSyncingOfflineQueue(false);
    }
  }, [isOnline, offlineQueue, persistFieldReading, showToast]);

  // Automatically flush queued offline QR meter readings once connectivity returns
  useEffect(() => {
    if (isOnline && authReady && offlineQueue.length > 0 && !syncingOfflineQueue) {
      void syncOfflineQueueNow();
    }
  }, [authReady, isOnline, offlineQueue.length, syncOfflineQueueNow, syncingOfflineQueue]);

  const reviewFieldReading = useCallback(
    async (id: string, decision: 'approved' | 'rejected', note = '') => {
      const target = fieldReadings.find((r) => r.id === id);
      const reviewer = user?.displayName || 'Faculty Admin';
      const trimmedNote = note.trim().slice(0, 300);
      setFieldReadings((prev) =>
        prev.map((r) =>
          r.id === id
            ? {
                ...r,
                approvalStatus: decision,
                reviewedBy: reviewer,
                reviewedNote: trimmedNote || r.reviewedNote,
              }
            : r
        )
      );
      if (isAdminVerified && user) {
        try {
          await updateDoc(doc(db, 'fieldReadings', id), {
            approvalStatus: decision,
            reviewedBy: reviewer.slice(0, 120),
            reviewedNote: trimmedNote,
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `fieldReadings/${id}`);
        }
      }
      if (decision === 'approved' && target) {
        await addOrUpdateAuditLog({
          buildingId: target.buildingId,
          month: target.month,
          resource: target.resource,
          value: target.value,
          unit: target.unit,
          notes: `Approved ${target.source} reading${target.notes ? `: ${target.notes}` : ''}`,
          verified: true,
        });
      } else {
        pushHistory(`Field Reading ${decision}`, target?.buildingCode || id, `${reviewer} ${decision} submission.`);
        showToast(`Field reading ${decision}`);
      }
    },
    [addOrUpdateAuditLog, fieldReadings, isAdminVerified, pushHistory, showToast, user]
  );

  const setSpikeThresholdPct = useCallback((pct: number) => {
    setSpikeThresholdPctState(Math.max(5, Math.min(100, Math.round(pct))));
  }, []);

  const setAlertEmail = useCallback((email: string) => {
    setAlertEmailState(email.trim().slice(0, 120));
  }, []);

  const setAlertChannelConfig = useCallback((patch: Partial<AlertChannelConfig>) => {
    setAlertChannelConfigState((prev) => ({ ...prev, ...patch }));
  }, []);

  const dispatchWebhookAlert = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    const fbUser = auth.currentUser;
    if (!fbUser) {
      const msg = 'Sign in with Google to dispatch live webhook alerts.';
      showToast(msg);
      return { ok: false, error: msg };
    }
    const url = alertChannelConfig.webhookUrl.trim();
    if (!url) {
      const msg = 'Configure an HTTPS Slack, Teams, or Webhook URL first.';
      showToast(msg);
      return { ok: false, error: msg };
    }

    const spikes = detectMonthlySpikes(buildings, logs, spikeThresholdPct);
    try {
      const idToken = await fbUser.getIdToken();
      const res = await fetch('/api/alerts/dispatch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          channelType: alertChannelConfig.channelType,
          webhookUrl: url,
          channelLabel: alertChannelConfig.channelLabel || 'ABBS Campus Operations',
          thresholdPct: spikeThresholdPct,
          recipientEmail: alertEmail,
          campusName: settings.campusName,
          spikes,
        }),
      });
      const data = (await res.json()) as {
        status?: 'sent' | 'failed';
        httpStatus?: number;
        targetSummary?: string;
        dispatchedAt?: string;
        error?: string;
      };

      const record: AlertDispatchRecord = {
        id: `disp-${Date.now()}`,
        channelType: alertChannelConfig.channelType,
        targetSummary: data.targetSummary || url.replace(/^https?:\/\//, '').slice(0, 40),
        spikesCount: spikes.length,
        status: res.ok && data.status === 'sent' ? 'sent' : 'failed',
        httpStatus: data.httpStatus ?? res.status,
        dispatchedAt: data.dispatchedAt || new Date().toISOString(),
        detail: res.ok
          ? `Delivered ${spikes.length} spike alert(s) to ${alertChannelConfig.channelType.toUpperCase()}`
          : data.error || `HTTP ${res.status}`,
      };
      setAlertDispatchHistory((prev) => [record, ...prev].slice(0, 30));

      if (!res.ok) {
        showToast(data.error || 'Webhook delivery failed');
        return { ok: false, error: data.error || 'Webhook delivery failed' };
      }

      pushHistory(
        'Dispatch Alert Webhook',
        alertChannelConfig.channelType.toUpperCase(),
        record.detail
      );
      showToast(`Alert dispatched to ${alertChannelConfig.channelType.toUpperCase()}`);
      return { ok: true };
    } catch {
      const msg = 'Network error dispatching webhook alert.';
      showToast(msg);
      return { ok: false, error: msg };
    }
  }, [
    alertChannelConfig,
    alertEmail,
    buildings,
    logs,
    pushHistory,
    settings.campusName,
    showToast,
    spikeThresholdPct,
  ]);

  const dispatchEmailAlert = useCallback(
    async (params?: {
      to?: string;
      reportType?: 'spike_alert' | 'faculty_digest';
    }): Promise<{ ok: boolean; provider?: string; error?: string }> => {
      const fbUser = auth.currentUser;
      if (!fbUser) {
        const msg = 'Sign in with Google to send automated email alerts.';
        showToast(msg);
        return { ok: false, error: msg };
      }

      const to = (params?.to ?? alertEmail).trim();
      const reportType = params?.reportType ?? 'spike_alert';
      if (!to) {
        const msg = 'Enter an institutional email recipient first.';
        showToast(msg);
        return { ok: false, error: msg };
      }

      const spikes = detectMonthlySpikes(buildings, logs, spikeThresholdPct);
      const latestMonth = [...new Set(logs.map((l) => l.month))].sort().pop() || '2026-12';
      const monthLogs = logs.filter((l) => l.month === latestMonth);
      const summaryStats = {
        totalElectricityKwh: monthLogs.filter((l) => l.resource === 'electricity').reduce((s, l) => s + l.value, 0),
        totalWaterKl: monthLogs.filter((l) => l.resource === 'water').reduce((s, l) => s + l.value, 0),
        totalWasteKg: monthLogs.filter((l) => l.resource === 'waste').reduce((s, l) => s + l.value, 0),
        pendingReviews: fieldReadings.filter((r) => r.approvalStatus === 'pending').length,
        openTasks: tasks.filter((t) => t.status !== 'completed').length,
      };

      try {
        const idToken = await fbUser.getIdToken();
        const res = await fetch('/api/alerts/email', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            to,
            reportType,
            campusName: settings.campusName,
            thresholdPct: spikeThresholdPct,
            spikes,
            summaryStats,
          }),
        });
        const data = (await res.json()) as {
          status?: 'sent' | 'failed';
          provider?: string;
          targetSummary?: string;
          dispatchedAt?: string;
          error?: string;
        };

        const record: AlertDispatchRecord = {
          id: `email-${Date.now()}`,
          channelType: 'email',
          targetSummary: data.targetSummary || to,
          spikesCount: spikes.length,
          status: res.ok && data.status === 'sent' ? 'sent' : 'failed',
          httpStatus: res.status,
          dispatchedAt: data.dispatchedAt || new Date().toISOString(),
          detail: res.ok
            ? `Sent ${reportType === 'faculty_digest' ? 'Faculty Digest' : 'Spike Alert'} via ${data.provider || 'SMTP'}`
            : data.error || `HTTP ${res.status}`,
        };
        setAlertDispatchHistory((prev) => [record, ...prev].slice(0, 30));

        if (!res.ok) {
          showToast(data.error || 'Email delivery not configured');
          return { ok: false, error: data.error || 'Email delivery failed' };
        }
        pushHistory('Dispatch Email Alert', reportType, record.detail);
        showToast(
          reportType === 'faculty_digest'
            ? `Weekly Faculty Digest emailed to ${to}`
            : `Spike alert emailed to ${to}`
        );
        return { ok: true, provider: data.provider };
      } catch {
        const msg = 'Network error dispatching email alert.';
        showToast(msg);
        return { ok: false, error: msg };
      }
    },
    [alertEmail, buildings, fieldReadings, logs, pushHistory, settings.campusName, showToast, spikeThresholdPct, tasks]
  );

  const registerTelemetryDevice = useCallback(
    async (device: TelemetryDeviceRecord) => {
      setTelemetryDevices((prev) => [device, ...prev.filter((d) => d.deviceId !== device.deviceId)]);
      if (isAdminVerified && user) {
        try {
          const payload: Record<string, unknown> = {
            deviceId: device.deviceId,
            label: device.label.slice(0, 120),
            status: device.status,
            tokenId: device.tokenId,
            issuedByUid: user.uid,
            issuedAt: device.issuedAt,
            expiresAt: device.expiresAt,
            updatedAt: serverTimestamp(),
          };
          if (device.buildingCode) payload.buildingCode = device.buildingCode.slice(0, 10);
          if (device.revokedAt) payload.revokedAt = device.revokedAt;
          if (device.lastSeenAt) payload.lastSeenAt = device.lastSeenAt;
          if (device.lastReadingSummary) payload.lastReadingSummary = device.lastReadingSummary.slice(0, 160);
          await setDoc(doc(db, 'telemetryDevices', device.deviceId), payload, { merge: true });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `telemetryDevices/${device.deviceId}`);
        }
      }
      pushHistory('Issue BMS Token', device.deviceId, `Issued 90-day key for ${device.deviceId}${device.buildingCode ? ` (${device.buildingCode})` : ''}.`);
    },
    [isAdminVerified, pushHistory, user]
  );

  const revokeTelemetryDevice = useCallback(
    async (deviceId: string) => {
      const revokedAt = new Date().toISOString();
      const target = telemetryDevices.find((d) => d.deviceId === deviceId);
      setTelemetryDevices((prev) =>
        prev.map((d) => (d.deviceId === deviceId ? { ...d, status: 'revoked', revokedAt } : d))
      );

      const fbUser = auth.currentUser;
      if (fbUser) {
        try {
          const idToken = await fbUser.getIdToken();
          await fetch(`/api/telemetry/devices/${encodeURIComponent(deviceId)}/revoke`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${idToken}` },
          });
        } catch {
          // Server fallback
        }
      }

      if (isAdminVerified && user && target) {
        try {
          await setDoc(
            doc(db, 'telemetryDevices', deviceId),
            {
              deviceId: target.deviceId,
              label: target.label.slice(0, 120),
              buildingCode: target.buildingCode || '',
              status: 'revoked',
              tokenId: target.tokenId,
              issuedByUid: target.issuedByUid,
              issuedAt: target.issuedAt,
              expiresAt: target.expiresAt,
              revokedAt,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `telemetryDevices/${deviceId}`);
        }
      }
      pushHistory('Revoke BMS Device', deviceId, `Revoked active key for ${deviceId}.`);
      showToast(`Device ${deviceId} revoked immediately`);
    },
    [isAdminVerified, pushHistory, showToast, telemetryDevices, user]
  );

  const submitEcoCheckin = useCallback(
    async (input: {
      departmentCode: DepartmentCode;
      activityType: EcoCheckinActivity;
      note?: string;
    }): Promise<EcoCheckinRecord | null> => {
      const points = ECO_CHECKIN_POINTS[input.activityType];
      const id = `chk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const record: EcoCheckinRecord = {
        id,
        departmentCode: input.departmentCode,
        activityType: input.activityType,
        points,
        note: (input.note || '').trim().slice(0, 240),
        submittedByUid: user?.uid || 'local-session',
        submittedByName: user?.displayName || 'Campus Member',
        createdAt: new Date().toISOString(),
      };
      setEcoCheckins((prev) => [record, ...prev].slice(0, 100));
      setEcoProgress((prev) => {
        const next = { ...prev, xp: prev.xp + points };
        saveEcoProgress(next);
        return next;
      });

      if (user?.emailVerified && authReady) {
        try {
          await setDoc(doc(db, 'ecoCheckins', id), {
            id,
            departmentCode: record.departmentCode,
            activityType: record.activityType,
            points: record.points,
            note: record.note,
            submittedByUid: user.uid,
            submittedByName: record.submittedByName.slice(0, 120),
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `ecoCheckins/${id}`);
        }
      }

      pushHistory('Eco-Drive Check-In', input.departmentCode, `${record.submittedByName} earned +${points} pts (${input.activityType.replace('_', ' ')}).`);
      showToast(`+${points} pts awarded to ${input.departmentCode} leaderboard!`);
      return record;
    },
    [authReady, pushHistory, showToast, user]
  );

  const addMobilityLog = useCallback(
    (entry: Omit<Scope3MobilityLog, 'id' | 'submittedByUid' | 'submittedByName' | 'updatedAt'>) => {
      const id = `mob-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const record: Scope3MobilityLog = {
        ...entry,
        id,
        submittedByUid: user?.uid || 'local-session',
        submittedByName: user?.displayName || 'Campus Reporter',
        updatedAt: new Date().toISOString(),
      };
      setScope3Mobility((prev) => [record, ...prev]);
      if (user?.emailVerified && authReady) {
        void setDoc(doc(db, 'scope3Mobility', id), {
          id,
          month: record.month,
          mode: record.mode,
          participants: record.participants,
          tripsPerWeek: record.tripsPerWeek,
          avgDistanceKm: record.avgDistanceKm,
          notes: (record.notes || '').slice(0, 300),
          submittedByUid: user.uid,
          submittedByName: record.submittedByName.slice(0, 120),
          updatedAt: serverTimestamp(),
        }).catch((err) => {
          handleFirestoreError(err, OperationType.CREATE, `scope3Mobility/${id}`);
        });
      }
      pushHistory('Log Scope 3 Commute', entry.mode, `Added ${entry.participants} commuters (${entry.avgDistanceKm} km avg).`);
      showToast('Campus commute cohort logged');
    },
    [authReady, pushHistory, showToast, user]
  );

  const addEwasteManifest = useCallback(
    (entry: Omit<EwasteManifest, 'id' | 'submittedByUid' | 'updatedAt'>) => {
      const id = `ew-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const record: EwasteManifest = {
        ...entry,
        id,
        submittedByUid: user?.uid || 'local-session',
        updatedAt: new Date().toISOString(),
      };
      setEwasteManifests((prev) => [record, ...prev]);
      if (user?.emailVerified && authReady) {
        void setDoc(doc(db, 'ewasteManifests', id), {
          id,
          manifestCode: record.manifestCode.slice(0, 40),
          buildingId: record.buildingId,
          category: record.category,
          weightKg: record.weightKg,
          recyclerName: record.recyclerName.slice(0, 160),
          form6Status: record.form6Status,
          disposalDate: record.disposalDate.slice(0, 20),
          hazardousRecoveryNote: (record.hazardousRecoveryNote || '').slice(0, 400),
          submittedByUid: user.uid,
          updatedAt: serverTimestamp(),
        }).catch((err) => {
          handleFirestoreError(err, OperationType.CREATE, `ewasteManifests/${id}`);
        });
      }
      pushHistory('Log E-Waste Manifest', entry.manifestCode, `Logged ${entry.weightKg} kg (${entry.form6Status}).`);
      showToast(`E-waste manifest ${entry.manifestCode} logged`);
    },
    [authReady, pushHistory, showToast, user]
  );

  const updateEwasteStatus = useCallback(
    (id: string, form6Status: EwasteManifest['form6Status']) => {
      const target = ewasteManifests.find((e) => e.id === id);
      setEwasteManifests((prev) =>
        prev.map((e) => (e.id === id ? { ...e, form6Status, updatedAt: new Date().toISOString() } : e))
      );
      if (isAdminVerified && user && target) {
        void setDoc(
          doc(db, 'ewasteManifests', id),
          {
            id: target.id,
            manifestCode: target.manifestCode,
            buildingId: target.buildingId,
            category: target.category,
            weightKg: target.weightKg,
            recyclerName: target.recyclerName,
            form6Status,
            disposalDate: target.disposalDate,
            hazardousRecoveryNote: target.hazardousRecoveryNote || '',
            submittedByUid: target.submittedByUid,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ).catch((err) => {
          handleFirestoreError(err, OperationType.UPDATE, `ewasteManifests/${id}`);
        });
      }
      pushHistory('Update Form-6 Status', target?.manifestCode || id, `Marked e-waste manifest as ${form6Status}.`);
      showToast(`Manifest status updated to ${form6Status.replace('_', ' ')}`);
    },
    [ewasteManifests, isAdminVerified, pushHistory, showToast, user]
  );

  const syncTelemetryReadings = useCallback(
    async (records: TelemetryIngestRecord[]): Promise<number> => {
      if (records.length === 0) return 0;
      const codeMap = new Map(buildings.map((b) => [b.code.toUpperCase(), b]));
      const syncedIds: string[] = [];
      let imported = 0;
      for (const rec of records) {
        const b = codeMap.get(rec.buildingCode.toUpperCase());
        if (!b) continue;
        await addOrUpdateAuditLog({
          buildingId: b.id,
          month: rec.month,
          resource: rec.resource,
          value: rec.value,
          unit: rec.unit,
          notes: `BMS Telemetry (${rec.deviceId})${rec.notes ? `: ${rec.notes}` : ''}`,
          verified: !b.isConcept,
        });
        syncedIds.push(rec.id);
        imported += 1;
      }
      if (syncedIds.length > 0 && auth.currentUser) {
        try {
          const idToken = await auth.currentUser.getIdToken();
          await fetch('/api/telemetry/mark-synced', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({ ids: syncedIds }),
          });
        } catch {
          // Non-fatal
        }
      }
      if (imported > 0) {
        showToast(`Synced ${imported} smart-meter reading(s) into audit ledger`);
      }
      return imported;
    },
    [addOrUpdateAuditLog, buildings, showToast]
  );

  const addOccupancyPeriod = useCallback(
    (period: Omit<OccupancyPeriod, 'id'>) => {
      setOccupancyPeriods((prev) => [{ ...period, id: `occ-${Date.now()}` }, ...prev]);
      pushHistory('Add Occupancy Period', 'Occupancy', `Added period: ${period.label}`);
      showToast('Occupancy period saved');
    },
    [pushHistory, showToast]
  );

  const updateDirectoryUserRole = useCallback(
    async (uid: string, role: UserRole) => {
      if (!isAdminVerified || !user) {
        showToast('Only the verified campus administrator can change user roles.');
        return;
      }
      const target = directoryUsers.find((u) => u.uid === uid);
      setDirectoryUsers((prev) => prev.map((u) => (u.uid === uid ? { ...u, role } : u)));
      if (role === 'admin') {
        setAdminAllowlist((prev) =>
          prev.some((a) => a.uid === uid)
            ? prev
            : [
                ...prev,
                {
                  uid,
                  displayName: target?.displayName,
                  email: target?.email,
                  grantedBy: user?.displayName || 'Admin',
                  note: 'Promoted via Role Manager',
                },
              ]
        );
      } else {
        setAdminAllowlist((prev) => prev.filter((a) => a.uid !== uid));
      }

      if (isAdminVerified && user && !uid.startsWith('demo-')) {
        try {
          await setDoc(
            doc(db, 'users', uid),
            {
              uid,
              displayName: (target?.displayName || 'ABBS Campus Member').slice(0, 120),
              email: (target?.email || '').slice(0, 160),
              role: role === 'guest' ? 'student' : role,
              departmentCode: target?.departmentCode || 'ENV',
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
          if (role === 'admin') {
            await setDoc(doc(db, 'admins', uid), {
              uid,
              email: (target?.email || '').slice(0, 160),
              displayName: (target?.displayName || 'Faculty Admin').slice(0, 120),
              grantedBy: user.uid,
              grantedAt: serverTimestamp(),
              note: 'Granted via Earthlytics Role Manager',
            });
          } else if (uid !== user.uid) {
            await deleteDoc(doc(db, 'admins', uid)).catch(() => undefined);
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
        }
      }

      pushHistory('Update User Role', target?.displayName || uid, `Updated role to ${role}.`);
      showToast(`Updated ${target?.displayName || 'member'} to ${role}`);
    },
    [directoryUsers, isAdminVerified, pushHistory, showToast, user]
  );

  const grantUserAccess = useCallback(
    async (entry: {
      uid: string;
      displayName: string;
      email?: string;
      departmentCode: DepartmentCode;
      role: UserRole;
    }) => {
      if (!isAdminVerified || !user) {
        showToast('Only the verified campus administrator can grant access.');
        return;
      }
      const cleanUid = entry.uid.trim().replace(/[^a-zA-Z0-9_-]/g, '');
      if (!cleanUid) {
        showToast('Enter a valid Firebase user UID');
        return;
      }
      const normalizedRole: UserRole = entry.role === 'guest' ? 'student' : entry.role;
      const summary: UserRecordSummary = {
        uid: cleanUid,
        displayName: entry.displayName.trim().slice(0, 120) || 'ABBS Faculty Member',
        email: entry.email?.trim().slice(0, 160),
        role: normalizedRole,
        departmentCode: entry.departmentCode,
        status: isAdminVerified ? 'Cloud Verified' : 'Local Session',
      };
      setDirectoryUsers((prev) => {
        const rest = prev.filter((u) => u.uid !== cleanUid);
        return [summary, ...rest];
      });
      if (normalizedRole === 'admin') {
        setAdminAllowlist((prev) => [
          {
            uid: cleanUid,
            displayName: summary.displayName,
            email: summary.email,
            grantedBy: user?.displayName || 'Admin',
            note: 'Added via Role Manager',
          },
          ...prev.filter((a) => a.uid !== cleanUid),
        ]);
      }

      if (isAdminVerified && user) {
        try {
          await setDoc(
            doc(db, 'users', cleanUid),
            {
              uid: cleanUid,
              displayName: summary.displayName,
              email: summary.email || '',
              role: normalizedRole,
              departmentCode: entry.departmentCode,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
          if (normalizedRole === 'admin') {
            await setDoc(doc(db, 'admins', cleanUid), {
              uid: cleanUid,
              email: summary.email || '',
              displayName: summary.displayName,
              grantedBy: user.uid,
              grantedAt: serverTimestamp(),
              note: 'Granted via Earthlytics Role Manager',
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `users/${cleanUid}`);
        }
      }
      pushHistory('Grant Access', summary.displayName, `Registered ${summary.displayName} as ${normalizedRole}.`);
      showToast(`Saved ${summary.displayName} (${normalizedRole})`);
    },
    [isAdminVerified, pushHistory, showToast, user]
  );

  // Local Eco Hub progress persistence
  const patchEco = useCallback((updater: (prev: LocalEcoProgress) => LocalEcoProgress) => {
    setEcoProgress((prev) => {
      const next = updater(prev);
      saveEcoProgress(next);
      return next;
    });
  }, []);

  const collectOrb = useCallback(
    (orbId: string) => {
      setEcoProgress((prev) => {
        if (prev.orbsFound.includes(orbId)) return prev;
        const next: LocalEcoProgress = {
          ...prev,
          orbsFound: [...prev.orbsFound, orbId],
          xp: prev.xp + 40,
        };
        saveEcoProgress(next);
        showToast(`Eco Orb found! (${next.orbsFound.length}/5) · +40 XP`);
        return next;
      });
    },
    [showToast]
  );

  const markBuildingVisited = useCallback(
    (buildingId: string) => {
      patchEco((prev) => {
        if (prev.visitedBuildings.includes(buildingId)) return prev;
        return {
          ...prev,
          visitedBuildings: [...prev.visitedBuildings, buildingId],
          xp: prev.xp + 20,
        };
      });
    },
    [patchEco]
  );

  const completeDailyMission = useCallback(() => {
    const today = new Date().toISOString().slice(0, 10);
    patchEco((prev) => {
      if (prev.dailyCompletedToday) return prev;
      return {
        ...prev,
        dailyCompletedToday: true,
        lastMissionDate: today,
        streakDays: prev.streakDays + 1,
        xp: prev.xp + 50,
      };
    });
    showToast('Daily mission complete! +50 XP');
  }, [patchEco, showToast]);

  const recordQuizScore = useCallback(
    (score: number) => {
      patchEco((prev) => ({
        ...prev,
        quizCompleted: true,
        quizBestScore: Math.max(prev.quizBestScore, score),
        xp: prev.xp + (score >= 2 ? 45 : 15),
      }));
      showToast(score >= 2 ? 'Quiz badge unlocked! +45 XP' : 'Quiz completed! +15 XP');
    },
    [patchEco, showToast]
  );

  const updateAvatar = useCallback(
    (avatar: AvatarConfig) => {
      patchEco((prev) => ({ ...prev, avatar }));
    },
    [patchEco]
  );

  const addPledge = useCallback(
    (name: string, department: string, pledge: string) => {
      const entry: EcoPledgeEntry = {
        id: `pledge-${Date.now()}`,
        name: name.trim().slice(0, 60) || 'ABBS Student',
        department,
        pledge: pledge.trim().slice(0, 220),
        createdAt: new Date().toISOString().slice(0, 10),
      };
      patchEco((prev) => ({ ...prev, pledges: [entry, ...prev.pledges].slice(0, 30), xp: prev.xp + 25 }));
      showToast('Eco Pledge signed! +25 XP');
    },
    [patchEco, showToast]
  );

  const resetDemoState = useCallback(() => {
    const freshLogs = generateSeedAuditLogs();
    setBuildings(SEED_BUILDINGS);
    setLogs(freshLogs);
    setTasks(SEED_TASKS);
    setInterventions(SEED_INTERVENTIONS);
    setDepartments(SEED_DEPARTMENTS);
    setAnomalies(SEED_ANOMALIES);
    setOccupancyPeriods(SEED_OCCUPANCY_PERIODS);
    setSettings(SEED_SETTINGS);
    setAuditAssumptions(DEFAULT_AUDIT_ASSUMPTIONS);
    setChangeRecords(DEMO_CHANGE_RECORDS);
    setScope3Mobility(SEED_SCOPE3_MOBILITY);
    setEwasteManifests(SEED_EWASTE_MANIFESTS);
    try {
      window.localStorage.removeItem(STORAGE_KEY_LOGS);
      window.localStorage.removeItem(STORAGE_KEY_TASKS);
      window.localStorage.removeItem(STORAGE_KEY_CHANGES);
      window.localStorage.removeItem(STORAGE_KEY_ASSUMPTIONS);
      window.localStorage.removeItem(STORAGE_KEY_MOBILITY);
      window.localStorage.removeItem(STORAGE_KEY_EWASTE);
    } catch {
      // Ignore storage errors
    }
    showToast('Demo dataset restored to baseline');
  }, [showToast]);

  const openEcoHub = useCallback((tab = 'daily') => {
    setEcoHubInitialTab(tab);
    setEcoHubOpen(true);
  }, []);

  const closeEcoHub = useCallback(() => setEcoHubOpen(false), []);

  const openSpotModal = useCallback((buildingId?: string) => {
    setSpotPresetBuildingId(buildingId ?? null);
    setSpotModalOpen(true);
  }, []);

  const reportSpotIssue = useCallback(
    async (input: {
      buildingId: string;
      issueType: SpotIssueType;
      locationHint?: string;
      photoDataUrl?: string;
    }): Promise<SpotIssue | null> => {
      const building = buildings.find((b) => b.id === input.buildingId);
      if (!building) return null;

      const record = buildSpotIssueRecord({
        building,
        issueType: input.issueType,
        locationHint: input.locationHint || '',
        photoDataUrl: input.photoDataUrl,
        reportedByUid: user?.uid || 'local-spotter',
        reportedByName: user?.displayName || 'Campus Reporter',
      });

      setSpotIssues((prev) => [record, ...prev].slice(0, 80));
      setEcoProgress((prev) => {
        const next = { ...prev, xp: prev.xp + 15 };
        saveEcoProgress(next);
        return next;
      });

      if (user?.emailVerified && authReady) {
        try {
          await setDoc(doc(db, 'campusSpots', record.id), {
            id: record.id,
            buildingId: record.buildingId,
            buildingCode: record.buildingCode.slice(0, 10),
            issueType: record.issueType,
            locationHint: record.locationHint.slice(0, 140),
            status: 'open',
            reportedByUid: user.uid,
            reportedByName: record.reportedByName.slice(0, 100),
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `campusSpots/${record.id}`);
        }
      }

      const meta = getSpotIssueMeta(record.issueType);
      pushHistory('Spot Issue', building.code, `${meta.label} reported in ${building.shortName}`);
      showToast(`${building.code} flagged: ${meta.label} (+15 XP)`);
      return record;
    },
    [authReady, buildings, pushHistory, showToast, user]
  );

  const resolveSpotIssue = useCallback(
    async (spotId: string) => {
      const fixerName = (user?.displayName || 'Campus Fix Team').slice(0, 100);
      const fixedAtIso = new Date().toISOString();
      const target = spotIssues.find((s) => s.id === spotId);

      setSpotIssues((prev) =>
        prev.map((s) =>
          s.id === spotId
            ? { ...s, status: 'fixed', fixedByName: fixerName, fixedAt: fixedAtIso }
            : s
        )
      );

      if (user?.emailVerified && authReady && !spotId.startsWith('spot-seed-')) {
        try {
          await updateDoc(doc(db, 'campusSpots', spotId), {
            status: 'fixed',
            fixedByName: fixerName,
            fixedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `campusSpots/${spotId}`);
        }
      }

      pushHistory('Resolve Spot Issue', target?.buildingCode || 'CAMPUS', `Marked spotted issue fixed by ${fixerName}`);
      showToast(`Marked fixed — ${target?.buildingCode || 'Building'} updated`);
    },
    [authReady, pushHistory, showToast, spotIssues, user]
  );

  const navigateToModule = useCallback((mod: PlatformModule) => {
    setActiveModule(mod);
    setActivePage('platform');
  }, []);

  const departmentLeaderboard = useMemo(() => {
    const bonusByDept = new Map<DepartmentCode, { points: number; count: number }>();
    for (const c of ecoCheckins) {
      const prev = bonusByDept.get(c.departmentCode) ?? { points: 0, count: 0 };
      bonusByDept.set(c.departmentCode, {
        points: prev.points + c.points,
        count: prev.count + 1,
      });
    }
    return departments
      .map((d) => {
        const extra = bonusByDept.get(d.code) ?? { points: 0, count: 0 };
        return {
          ...d,
          checkinCount: extra.count,
          livePoints: d.points + extra.points,
        };
      })
      .sort((a, b) => b.livePoints - a.livePoints);
  }, [departments, ecoCheckins]);

  const value = useMemo<EarthlyticsContextValue>(
    () => ({
      activePage,
      setActivePage,
      activeModule,
      setActiveModule,
      navigateToModule,
      themeMode,
      toggleTheme,
      authReady,
      user,
      userRole,
      isAdminVerified,
      roleMode,
      setRoleMode,
      signInWithGoogle,
      signOutUser,
      authError,
      clearAuthError: () => setAuthError(null),
      buildings,
      guides: SEED_GUIDES,
      logs,
      tasks,
      interventions,
      departments,
      occupancyPeriods,
      anomalies,
      history,
      notifications,
      settings,
      directoryUsers,
      adminAllowlist,
      auditAssumptions,
      changeRecords,
      fieldReadings,
      scope3Mobility,
      ewasteManifests,
      telemetryDevices,
      ecoCheckins,
      departmentLeaderboard,
      cloudSyncStatus,
      isOnline,
      offlineQueue,
      syncingOfflineQueue,
      syncOfflineQueueNow,
      spikeThresholdPct,
      alertEmail,
      alertChannelConfig,
      alertDispatchHistory,
      lastSpikeScanAt,
      qrPresetBuildingCode: initialRoute.qrBuildingCode,
      qrPresetResource: initialRoute.qrResource,
      toast,
      showToast,
      updateBuilding,
      addOrUpdateAuditLog,
      bulkImportLogs,
      addTask,
      updateTaskStatus,
      addIntervention,
      updateAnomalyStatus,
      addDepartmentPoints,
      submitEcoCheckin,
      markNotificationRead,
      markAllNotificationsRead,
      updateSettings,
      updateAuditAssumptions,
      addChangeRecord,
      updateChangeRecordStatus,
      reviewChangeRecord,
      deleteChangeRecord,
      submitFieldReading,
      reviewFieldReading,
      runSpikeScan,
      setSpikeThresholdPct,
      setAlertEmail,
      setAlertChannelConfig,
      dispatchWebhookAlert,
      dispatchEmailAlert,
      addMobilityLog,
      addEwasteManifest,
      updateEwasteStatus,
      syncTelemetryReadings,
      registerTelemetryDevice,
      revokeTelemetryDevice,
      addOccupancyPeriod,
      updateDirectoryUserRole,
      grantUserAccess,
      ecoProgress,
      collectOrb,
      markBuildingVisited,
      completeDailyMission,
      recordQuizScore,
      updateAvatar,
      addPledge,
      resetDemoState,
      ecoHubOpen,
      ecoHubInitialTab,
      openEcoHub,
      closeEcoHub,
      accessModalOpen,
      setAccessModalOpen,
      selectedBuildingId,
      setSelectedBuildingId,
      buildingTerminalTab,
      setBuildingTerminalTab,
      aiFocusBuildingCode,
      setAiFocusBuildingCode,
      lang,
      setLang,
      t,
      spotIssues,
      spotModalOpen,
      setSpotModalOpen,
      spotPresetBuildingId,
      setSpotPresetBuildingId,
      openSpotModal,
      reportSpotIssue,
      resolveSpotIssue,
    }),
    [
      activePage,
      activeModule,
      navigateToModule,
      themeMode,
      toggleTheme,
      authReady,
      user,
      userRole,
      isAdminVerified,
      roleMode,
      setRoleMode,
      signInWithGoogle,
      signOutUser,
      authError,
      buildings,
      logs,
      tasks,
      interventions,
      departments,
      occupancyPeriods,
      anomalies,
      history,
      notifications,
      settings,
      directoryUsers,
      adminAllowlist,
      auditAssumptions,
      changeRecords,
      fieldReadings,
      scope3Mobility,
      ewasteManifests,
      telemetryDevices,
      ecoCheckins,
      departmentLeaderboard,
      cloudSyncStatus,
      isOnline,
      offlineQueue,
      syncingOfflineQueue,
      syncOfflineQueueNow,
      spikeThresholdPct,
      alertEmail,
      alertChannelConfig,
      alertDispatchHistory,
      lastSpikeScanAt,
      initialRoute.qrBuildingCode,
      initialRoute.qrResource,
      toast,
      showToast,
      updateBuilding,
      addOrUpdateAuditLog,
      bulkImportLogs,
      addTask,
      updateTaskStatus,
      addIntervention,
      updateAnomalyStatus,
      addDepartmentPoints,
      submitEcoCheckin,
      markNotificationRead,
      markAllNotificationsRead,
      updateSettings,
      updateAuditAssumptions,
      addChangeRecord,
      updateChangeRecordStatus,
      reviewChangeRecord,
      deleteChangeRecord,
      submitFieldReading,
      reviewFieldReading,
      runSpikeScan,
      setSpikeThresholdPct,
      setAlertEmail,
      setAlertChannelConfig,
      dispatchWebhookAlert,
      dispatchEmailAlert,
      addMobilityLog,
      addEwasteManifest,
      updateEwasteStatus,
      syncTelemetryReadings,
      registerTelemetryDevice,
      revokeTelemetryDevice,
      addOccupancyPeriod,
      updateDirectoryUserRole,
      grantUserAccess,
      ecoProgress,
      collectOrb,
      markBuildingVisited,
      completeDailyMission,
      recordQuizScore,
      updateAvatar,
      addPledge,
      resetDemoState,
      ecoHubOpen,
      ecoHubInitialTab,
      openEcoHub,
      closeEcoHub,
      accessModalOpen,
      selectedBuildingId,
      buildingTerminalTab,
      aiFocusBuildingCode,
      lang,
      setLang,
      t,
      spotIssues,
      spotModalOpen,
      spotPresetBuildingId,
      openSpotModal,
      reportSpotIssue,
      resolveSpotIssue,
    ]
  );

  return <EarthlyticsContext.Provider value={value}>{children}</EarthlyticsContext.Provider>;
}

export function useEarthlytics(): EarthlyticsContextValue {
  const ctx = useContext(EarthlyticsContext);
  if (!ctx) throw new Error('useEarthlytics must be used inside EarthlyticsProvider');
  return ctx;
}
