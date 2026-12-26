import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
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
  deleteChangeRecord: (id: string) => void;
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

function readStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function getInitialRoute(): { page: AppPage; module: PlatformModule } {
  try {
    const params = new URLSearchParams(window.location.search);
    const modParam = params.get('module') as PlatformModule | null;
    if (modParam) {
      return { page: 'platform', module: modParam };
    }
    if (params.get('autostart') === '1') {
      return { page: 'platform', module: 'audit_workflow' };
    }
  } catch {
    // Ignore URL parsing errors
  }
  return { page: 'home', module: 'overview' };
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
    readStoredJson(STORAGE_KEY_CHANGES, DEMO_CHANGE_RECORDS)
  );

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
      setAuditAssumptions((prev) => ({ ...prev, ...patch }));
      pushHistory('Update Audit Assumptions', 'Workflow', 'Updated normalization or compost energy assumptions.');
      showToast('Audit assumptions saved');
    },
    [pushHistory, showToast]
  );

  const addChangeRecord = useCallback(
    (record: Omit<BeforeAfterChangeRecord, 'id' | 'updatedAt'>) => {
      const next: BeforeAfterChangeRecord = {
        ...record,
        id: `chg-${Date.now()}`,
        updatedAt: new Date().toISOString(),
      };
      setChangeRecords((prev) => [next, ...prev]);
      pushHistory('Add Before/After Change', record.buildingId.toUpperCase(), `Added change report: ${record.title}`);
      showToast('Before-and-after change saved');
    },
    [pushHistory, showToast]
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

  const deleteChangeRecord = useCallback(
    (id: string) => {
      setChangeRecords((prev) => prev.filter((r) => r.id !== id));
      showToast('Change record removed');
    },
    [showToast]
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
      deleteChangeRecord,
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
      deleteChangeRecord,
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
