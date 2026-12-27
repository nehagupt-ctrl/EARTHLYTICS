import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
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
  SEED_GUIDES,
  SEED_HISTORY,
  SEED_INTERVENTIONS,
  SEED_NOTIFICATIONS,
  SEED_OCCUPANCY_PERIODS,
  SEED_SETTINGS,
  SEED_TASKS,
  generateSeedAuditLogs,
} from '../data/seedData';
import { auth, db, googleProvider, handleFirestoreError, OperationType, testConnection } from '../lib/firebase';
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
import type {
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
  FieldMeterReading,
  GuideNPC,
  HistoryEntry,
  Intervention,
  OccupancyPeriod,
  PlatformModule,
  ResourceType,
  RoleMode,
  UserRole,
} from '../types/earthlytics';

interface UserRecordSummary {
  uid: string;
  displayName: string;
  role: UserRole;
  departmentCode: DepartmentCode;
  status: string;
}

interface EarthlyticsContextValue {
  // Navigation
  activePage: AppPage;
  setActivePage: (page: AppPage) => void;
  activeModule: PlatformModule;
  setActiveModule: (mod: PlatformModule) => void;
  navigateToModule: (mod: PlatformModule) => void;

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
  auditAssumptions: AuditAssumptions;
  changeRecords: BeforeAfterChangeRecord[];
  fieldReadings: FieldMeterReading[];
  cloudSyncStatus: 'local' | 'syncing' | 'synced';
  spikeThresholdPct: number;
  alertEmail: string;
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
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  updateSettings: (patch: Partial<CampusSettings>) => void;
  updateAuditAssumptions: (patch: Partial<AuditAssumptions>) => void;
  addChangeRecord: (record: Omit<BeforeAfterChangeRecord, 'id' | 'updatedAt'>) => void;
  updateChangeRecordStatus: (id: string, status: BeforeAfterChangeRecord['status']) => void;
  reviewChangeRecord: (id: string, decision: 'approved' | 'rejected', note?: string) => Promise<void>;
  deleteChangeRecord: (id: string) => void;
  submitFieldReading: (
    reading: Omit<FieldMeterReading, 'id' | 'createdAt' | 'approvalStatus' | 'submittedByUid' | 'submittedByName'>
  ) => Promise<FieldMeterReading>;
  reviewFieldReading: (id: string, decision: 'approved' | 'rejected') => Promise<void>;
  runSpikeScan: (customThresholdPct?: number) => number;
  setSpikeThresholdPct: (pct: number) => void;
  setAlertEmail: (email: string) => void;
  addOccupancyPeriod: (period: Omit<OccupancyPeriod, 'id'>) => void;
  updateDirectoryUserRole: (uid: string, role: UserRole) => void;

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
  aiFocusBuildingCode: string | undefined;
  setAiFocusBuildingCode: (code: string | undefined) => void;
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
const STORAGE_KEY_CHANGES = 'earthlytics_change_records_v1';
const STORAGE_KEY_ASSUMPTIONS = 'earthlytics_audit_assumptions_v1';
const STORAGE_KEY_FIELD_READINGS = 'earthlytics_field_readings_v1';
const STORAGE_KEY_SPIKE_THRESHOLD = 'earthlytics_spike_threshold_v1';
const STORAGE_KEY_ALERT_EMAIL = 'earthlytics_alert_email_v1';

const VALID_MODULES = new Set<PlatformModule>([
  'overview', 'approvals', 'impact_studio', 'campus_3d', 'heatmap', 'digest', 'campaigns', 'carbon_ledger', 'tariff_optimizer', 'kiosk', 'capex_planner', 'audit_workflow', 'bill_scanner', 'solar_rainwater', 'net_zero', 'qr_log',
  'buildings', 'electricity', 'water', 'waste', 'data_manager', 'occupancy', 'analytics',
  'normalization', 'ecomind', 'anomalies', 'tasks', 'interventions', 'gamification',
  'achievements', 'reports', 'history', 'users', 'departments', 'guidebook', 'notifications', 'settings',
]);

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
} {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('page') === 'any_campus' || params.get('module') === 'general_campus') {
      return { page: 'any_campus', module: 'overview', qrBuildingCode: null, qrResource: null };
    }
    const modParam = params.get('module') as PlatformModule | null;
    const rawBuilding = params.get('building');
    const qrBuildingCode = rawBuilding ? rawBuilding.replace(/[^a-zA-Z0-9_-]/g, '').toUpperCase().slice(0, 10) : null;
    const rawRes = params.get('resource');
    const qrResource: ResourceType | null =
      rawRes === 'electricity' || rawRes === 'water' || rawRes === 'waste' ? rawRes : null;
    if (modParam && VALID_MODULES.has(modParam)) {
      return { page: 'platform', module: modParam, qrBuildingCode, qrResource };
    }
    if (params.get('autostart') === '1') {
      return { page: 'platform', module: 'audit_workflow', qrBuildingCode, qrResource };
    }
  } catch {
    // Ignore URL parsing errors
  }
  return { page: 'home', module: 'overview', qrBuildingCode: null, qrResource: null };
}

export function EarthlyticsProvider({ children }: { children: React.ReactNode }) {
  const initialRoute = useMemo(() => getInitialRoute(), []);
  const [activePage, setActivePage] = useState<AppPage>(initialRoute.page);
  const [activeModule, setActiveModule] = useState<PlatformModule>(initialRoute.module);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdminVerified, setIsAdminVerified] = useState(false);
  const [userRole, setUserRole] = useState<UserRole>('guest');
  const [roleMode, setRoleModeState] = useState<RoleMode>('explore');
  const [authError, setAuthError] = useState<string | null>(null);

  const [buildings, setBuildings] = useState<CampusBuilding[]>(SEED_BUILDINGS);
  const [logs, setLogs] = useState<AuditLog[]>(() => readStoredJson(STORAGE_KEY_LOGS, generateSeedAuditLogs()));
  const [tasks, setTasks] = useState<ConservationTask[]>(() => readStoredJson(STORAGE_KEY_TASKS, SEED_TASKS));
  const [interventions, setInterventions] = useState<Intervention[]>(SEED_INTERVENTIONS);
  const [departments, setDepartments] = useState<DepartmentRecord[]>(SEED_DEPARTMENTS);
  const [occupancyPeriods, setOccupancyPeriods] = useState<OccupancyPeriod[]>(SEED_OCCUPANCY_PERIODS);
  const [anomalies, setAnomalies] = useState<AnomalyAlert[]>(SEED_ANOMALIES);
  const [history, setHistory] = useState<HistoryEntry[]>(SEED_HISTORY);
  const [notifications, setNotifications] = useState<CampusNotification[]>(SEED_NOTIFICATIONS);
  const [settings, setSettings] = useState<CampusSettings>(SEED_SETTINGS);
  const [directoryUsers, setDirectoryUsers] = useState<UserRecordSummary[]>(INITIAL_DIRECTORY);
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
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'local' | 'syncing' | 'synced'>('local');
  const [spikeThresholdPct, setSpikeThresholdPctState] = useState<number>(() =>
    readStoredJson<number>(STORAGE_KEY_SPIKE_THRESHOLD, 15)
  );
  const [alertEmail, setAlertEmailState] = useState<string>(() =>
    readStoredJson<string>(STORAGE_KEY_ALERT_EMAIL, 'estate@abbs.edu.in')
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

  const [ecoHubOpen, setEcoHubOpen] = useState(false);
  const [ecoHubInitialTab, setEcoHubInitialTab] = useState('daily');
  const [accessModalOpen, setAccessModalOpen] = useState(false);
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null);
  const [aiFocusBuildingCode, setAiFocusBuildingCode] = useState<string | undefined>(undefined);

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
        let verifiedAdmin = false;
        try {
          const adminSnap = await getDoc(doc(db, 'admins', fbUser.uid));
          verifiedAdmin = adminSnap.exists();
        } catch {
          verifiedAdmin = false;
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
              role: 'student',
              departmentCode: 'ENV',
              xp: ecoProgress.xp,
              updatedAt: serverTimestamp(),
            });
          }
        } catch {
          // Non-fatal if rules deny profile creation before email verification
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

  // One-time cloud sync when signed in (bounded getDocs, respects RBAC rules)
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

        // Approved change records + user's own submissions (or all for admin)
        const changesQuery = isAdminVerified
          ? query(collection(db, 'changeRecords'), limit(50))
          : query(collection(db, 'changeRecords'), where('approvalStatus', '==', 'approved'), limit(50));
        const changesSnap = await getDocs(changesQuery);
        if (!cancelled && !changesSnap.empty) {
          const remote = changesSnap.docs.map((d) => d.data() as BeforeAfterChangeRecord);
          setChangeRecords((prev) => {
            const byId = new Map(prev.map((r) => [r.id, r]));
            remote.forEach((r) => byId.set(r.id, { ...r, updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : new Date().toISOString() }));
            return [...byId.values()];
          });
        }

        // Field readings scoped by role
        const readingsQuery = isAdminVerified
          ? query(collection(db, 'fieldReadings'), limit(50))
          : query(collection(db, 'fieldReadings'), where('submittedByUid', '==', user!.uid), limit(50));
        const readingsSnap = await getDocs(readingsQuery);
        if (!cancelled && !readingsSnap.empty) {
          const remoteReadings = readingsSnap.docs.map((d) => d.data() as FieldMeterReading);
          setFieldReadings((prev) => {
            const byId = new Map(prev.map((r) => [r.id, r]));
            remoteReadings.forEach((r) => byId.set(r.id, { ...r, createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString() }));
            return [...byId.values()];
          });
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
      setRoleModeState(mode);
      const label = mode === 'manage' ? 'Manage Mode (Admin Preview)' : mode === 'monitor' ? 'Monitor Mode (Read-Only)' : 'Explore Mode';
      showToast(`Switched view to ${label}`);
    },
    [showToast]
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
      setTasks((prev) => [{ ...input, id }, ...prev]);
      pushHistory('Create Task', input.departmentCode, `Created task: ${input.title}`);
      showToast('Conservation task added');
    },
    [pushHistory, showToast]
  );

  const updateTaskStatus = useCallback(
    async (id: string, status: ConservationTask['status']) => {
      setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)));
      pushHistory('Update Task Status', id, `Changed task status to ${status.replace('_', ' ')}.`);
      showToast(`Task marked ${status.replace('_', ' ')}`);
    },
    [pushHistory, showToast]
  );

  const addIntervention = useCallback(
    async (input: Omit<Intervention, 'id'>) => {
      const id = `int-${Date.now()}`;
      setInterventions((prev) => [{ ...input, id }, ...prev]);
      pushHistory('Add Intervention', input.buildingId.toUpperCase(), `Logged intervention: ${input.title}`);
      showToast('Intervention added to Impact Tracker');
    },
    [pushHistory, showToast]
  );

  const updateAnomalyStatus = useCallback(
    async (id: string, status: AnomalyAlert['status']) => {
      setAnomalies((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));
      pushHistory('Update Anomaly', id, `Marked anomaly alert as ${status}.`);
      showToast(`Anomaly marked ${status}`);
    },
    [pushHistory, showToast]
  );

  const addDepartmentPoints = useCallback((code: DepartmentCode, delta: number) => {
    setDepartments((prev) => prev.map((d) => (d.code === code ? { ...d, points: d.points + delta } : d)));
  }, []);

  const markNotificationRead = useCallback((id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    showToast('All notifications marked read');
  }, [showToast]);

  const updateSettings = useCallback(
    (patch: Partial<CampusSettings>) => {
      setSettings((prev) => ({ ...prev, ...patch }));
      pushHistory('Update Settings', 'Tariffs & Factors', 'Updated campus utility tariff or emission factors.');
      showToast('Campus settings saved');
    },
    [pushHistory, showToast]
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
        isAdminVerified || roleMode === 'manage' ? 'approved' : 'pending';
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

  const submitFieldReading = useCallback(
    async (
      reading: Omit<FieldMeterReading, 'id' | 'createdAt' | 'approvalStatus' | 'submittedByUid' | 'submittedByName'>
    ): Promise<FieldMeterReading> => {
      const autoApprove = isAdminVerified || roleMode === 'manage';
      const entry: FieldMeterReading = {
        ...reading,
        id: `fld-${Date.now()}`,
        approvalStatus: autoApprove ? 'approved' : 'pending',
        submittedByUid: user?.uid || 'field-guest',
        submittedByName: user?.displayName || 'Campus Volunteer',
        createdAt: new Date().toISOString(),
      };
      setFieldReadings((prev) => [entry, ...prev].slice(0, 80));

      if (user?.emailVerified && authReady) {
        try {
          await setDoc(doc(db, 'fieldReadings', entry.id), {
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
            source: entry.source,
            approvalStatus: isAdminVerified ? 'approved' : 'pending',
            submittedByUid: user.uid,
            submittedByName: (user.displayName || 'ABBS Volunteer').slice(0, 120),
            createdAt: serverTimestamp(),
          });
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
        showToast(`${entry.buildingCode} reading sent for faculty approval`);
      }
      return entry;
    },
    [addOrUpdateAuditLog, authReady, isAdminVerified, pushHistory, roleMode, showToast, user]
  );

  const reviewFieldReading = useCallback(
    async (id: string, decision: 'approved' | 'rejected') => {
      const target = fieldReadings.find((r) => r.id === id);
      setFieldReadings((prev) =>
        prev.map((r) => (r.id === id ? { ...r, approvalStatus: decision } : r))
      );
      if (isAdminVerified && user) {
        try {
          await updateDoc(doc(db, 'fieldReadings', id), { approvalStatus: decision });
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
        showToast(`Field reading ${decision}`);
      }
    },
    [addOrUpdateAuditLog, fieldReadings, isAdminVerified, showToast, user]
  );

  const setSpikeThresholdPct = useCallback((pct: number) => {
    setSpikeThresholdPctState(Math.max(5, Math.min(100, Math.round(pct))));
  }, []);

  const setAlertEmail = useCallback((email: string) => {
    setAlertEmailState(email.trim().slice(0, 120));
  }, []);

  const addOccupancyPeriod = useCallback(
    (period: Omit<OccupancyPeriod, 'id'>) => {
      setOccupancyPeriods((prev) => [{ ...period, id: `occ-${Date.now()}` }, ...prev]);
      pushHistory('Add Occupancy Period', 'Occupancy', `Added period: ${period.label}`);
      showToast('Occupancy period saved');
    },
    [pushHistory, showToast]
  );

  const updateDirectoryUserRole = useCallback(
    (uid: string, role: UserRole) => {
      setDirectoryUsers((prev) => prev.map((u) => (u.uid === uid ? { ...u, role } : u)));
      pushHistory('Update User Role', uid, `Updated role to ${role}.`);
      showToast(`Updated member role to ${role}`);
    },
    [pushHistory, showToast]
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
    try {
      window.localStorage.removeItem(STORAGE_KEY_LOGS);
      window.localStorage.removeItem(STORAGE_KEY_TASKS);
      window.localStorage.removeItem(STORAGE_KEY_CHANGES);
      window.localStorage.removeItem(STORAGE_KEY_ASSUMPTIONS);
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

  const navigateToModule = useCallback((mod: PlatformModule) => {
    if (mod === 'general_campus') {
      setActivePage('any_campus');
      return;
    }
    setActiveModule(mod);
    setActivePage('platform');
  }, []);

  const value = useMemo<EarthlyticsContextValue>(
    () => ({
      activePage,
      setActivePage,
      activeModule,
      setActiveModule,
      navigateToModule,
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
      auditAssumptions,
      changeRecords,
      fieldReadings,
      cloudSyncStatus,
      spikeThresholdPct,
      alertEmail,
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
      addOccupancyPeriod,
      updateDirectoryUserRole,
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
      aiFocusBuildingCode,
      setAiFocusBuildingCode,
    }),
    [
      activePage,
      activeModule,
      navigateToModule,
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
      auditAssumptions,
      changeRecords,
      fieldReadings,
      cloudSyncStatus,
      spikeThresholdPct,
      alertEmail,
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
      addOccupancyPeriod,
      updateDirectoryUserRole,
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
      aiFocusBuildingCode,
    ]
  );

  return <EarthlyticsContext.Provider value={value}>{children}</EarthlyticsContext.Provider>;
}

export function useEarthlytics(): EarthlyticsContextValue {
  const ctx = useContext(EarthlyticsContext);
  if (!ctx) throw new Error('useEarthlytics must be used inside EarthlyticsProvider');
  return ctx;
}
