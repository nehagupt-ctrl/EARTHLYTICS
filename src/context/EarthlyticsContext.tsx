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
import { computeRollingBaseline } from '../lib/auditMetrics';
import {
  loadEcoProgress,
  saveEcoProgress,
  type EcoPledgeEntry,
  type LocalEcoProgress,
} from '../lib/ecoState';
import type {
  AnomalyAlert,
  AppPage,
  AuditLog,
  AvatarConfig,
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

export interface WorkflowTaskDraft {
  title: string;
  buildingId: string;
  departmentCode: DepartmentCode;
  estimatedSavings: string;
  priority: ConservationTask['priority'];
  sourceAnomalyId?: string;
}

export interface WorkflowInterventionDraft {
  title: string;
  buildingId: string;
  category: Intervention['category'];
  baselinePeriod: string;
  baselineRecord: string;
  followUpPeriod: string;
  followUpRecord: string;
  evidenceRef: string;
}

interface EarthlyticsContextValue {
  // Navigation
  activePage: AppPage;
  setActivePage: (page: AppPage) => void;
  activeModule: PlatformModule;
  setActiveModule: (mod: PlatformModule) => void;
  navigateToModule: (mod: PlatformModule) => void;
  taskDraft: WorkflowTaskDraft | null;
  setTaskDraft: (draft: WorkflowTaskDraft | null) => void;
  interventionDraft: WorkflowInterventionDraft | null;
  setInterventionDraft: (draft: WorkflowInterventionDraft | null) => void;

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

  // Toast feedback
  toast: { id: number; message: string } | null;
  showToast: (message: string) => void;

  // Mutations (syncs to Firestore when admin verified, always updates live UI state)
  updateBuilding: (id: string, patch: Partial<CampusBuilding>) => Promise<void>;
  addOrUpdateAuditLog: (
    log: Omit<AuditLog, 'id' | 'updatedAt' | 'updatedBy'>
  ) => Promise<{ flaggedAnomaly: AnomalyAlert | null }>;
  bulkImportLogs: (rows: Array<{ buildingCode: string; month: string; resource: ResourceType; value: number; notes?: string }>) => Promise<number>;
  addTask: (task: Omit<ConservationTask, 'id'>) => Promise<void>;
  updateTaskStatus: (id: string, status: ConservationTask['status']) => Promise<void>;
  addIntervention: (item: Omit<Intervention, 'id'>) => Promise<void>;
  updateInterventionVerification: (
    id: string,
    patch: Partial<
      Pick<
        Intervention,
        | 'baselinePeriod'
        | 'baselineRecord'
        | 'followUpPeriod'
        | 'followUpRecord'
        | 'evidenceType'
        | 'evidenceRef'
        | 'verifierName'
        | 'verifiedAt'
        | 'verificationStatus'
        | 'verificationNotes'
        | 'status'
      >
    >
  ) => Promise<void>;
  updateAnomalyStatus: (id: string, status: AnomalyAlert['status']) => Promise<void>;
  addDepartmentPoints: (code: DepartmentCode, delta: number) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  updateSettings: (patch: Partial<CampusSettings>) => void;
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

const AUDIT_STORAGE_KEY = 'earthlytics_audit_state_v2';

function loadSavedAuditState() {
  try {
    const raw = window.localStorage.getItem(AUDIT_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as {
      logs?: AuditLog[];
      tasks?: ConservationTask[];
      interventions?: Intervention[];
      anomalies?: AnomalyAlert[];
    };
  } catch {
    return null;
  }
}

export function EarthlyticsProvider({ children }: { children: React.ReactNode }) {
  const [savedAudit] = useState(() => loadSavedAuditState());
  const [activePage, setActivePage] = useState<AppPage>('home');
  const [activeModule, setActiveModule] = useState<PlatformModule>('overview');
  const [taskDraft, setTaskDraft] = useState<WorkflowTaskDraft | null>(null);
  const [interventionDraft, setInterventionDraft] = useState<WorkflowInterventionDraft | null>(null);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdminVerified, setIsAdminVerified] = useState(false);
  const [userRole, setUserRole] = useState<UserRole>('guest');
  const [roleMode, setRoleModeState] = useState<RoleMode>('explore');
  const [authError, setAuthError] = useState<string | null>(null);

  const [buildings, setBuildings] = useState<CampusBuilding[]>(SEED_BUILDINGS);
  const [logs, setLogs] = useState<AuditLog[]>(() =>
    savedAudit?.logs?.length ? savedAudit.logs : generateSeedAuditLogs()
  );
  const [tasks, setTasks] = useState<ConservationTask[]>(() =>
    savedAudit?.tasks?.length ? savedAudit.tasks : SEED_TASKS
  );
  const [interventions, setInterventions] = useState<Intervention[]>(() =>
    savedAudit?.interventions?.length ? savedAudit.interventions : SEED_INTERVENTIONS
  );
  const [departments, setDepartments] = useState<DepartmentRecord[]>(SEED_DEPARTMENTS);
  const [occupancyPeriods, setOccupancyPeriods] = useState<OccupancyPeriod[]>(SEED_OCCUPANCY_PERIODS);
  const [anomalies, setAnomalies] = useState<AnomalyAlert[]>(() =>
    savedAudit?.anomalies?.length ? savedAudit.anomalies : SEED_ANOMALIES
  );
  const [history, setHistory] = useState<HistoryEntry[]>(SEED_HISTORY);
  const [notifications, setNotifications] = useState<CampusNotification[]>(SEED_NOTIFICATIONS);
  const [settings, setSettings] = useState<CampusSettings>(SEED_SETTINGS);
  const [directoryUsers, setDirectoryUsers] = useState<UserRecordSummary[]>(INITIAL_DIRECTORY);

  // Persist live audit workflow data locally so entered readings/anomalies/tasks/verifications survive reload
  useEffect(() => {
    try {
      window.localStorage.setItem(
        AUDIT_STORAGE_KEY,
        JSON.stringify({ logs, tasks, interventions, anomalies })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [logs, tasks, interventions, anomalies]);

  const [ecoProgress, setEcoProgress] = useState<LocalEcoProgress>(() => loadEcoProgress());
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);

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
    async (
      input: Omit<AuditLog, 'id' | 'updatedAt' | 'updatedBy'>
    ): Promise<{ flaggedAnomaly: AnomalyAlert | null }> => {
      const id = `${input.buildingId}-${input.month}-${input.resource[0]}`;
      const record: AuditLog = {
        ...input,
        id,
        updatedBy: user?.displayName || 'Live Audit Session',
        updatedAt: new Date().toISOString(),
      };

      const nextLogs = logs.some(
        (l) =>
          l.buildingId === input.buildingId &&
          l.month === input.month &&
          l.resource === input.resource
      )
        ? logs.map((l) =>
            l.buildingId === input.buildingId &&
            l.month === input.month &&
            l.resource === input.resource
              ? record
              : l
          )
        : [...logs, record];

      setLogs(nextLogs);

      const building = buildings.find((b) => b.id === input.buildingId);
      const stats = computeRollingBaseline(nextLogs, input.buildingId, input.resource, input.month);
      const thresholdPct = input.resource === 'water' ? 12 : 15;
      let flaggedAnomaly: AnomalyAlert | null = null;

      if (stats.windowMonths.length >= 2 && stats.baselineMean > 0 && stats.deviationPct > thresholdPct) {
        const severity: AnomalyAlert['severity'] =
          stats.deviationPct >= 20 ? 'high' : 'medium';
        const anomalyId = `anom-${input.buildingId}-${input.resource}-${input.month}`;
        const windowLabel = `${stats.windowMonths[0]} to ${stats.windowMonths[stats.windowMonths.length - 1]} (${stats.windowMonths.length} prior months)`;
        const resourceChecks: Record<ResourceType, string[]> = {
          electricity: [
            `Inspect overnight sub-meter load between 8 PM and 6 AM in ${building?.shortName || input.buildingId.toUpperCase()}.`,
            'Verify HVAC setbacks, lighting timers, and equipment shutdown policies.',
            'Cross-check against exam, fest, or workshop occupancy logs for this month.',
          ],
          water: [
            `Check overhead tank float valves and overflow pipes in ${building?.shortName || input.buildingId.toUpperCase()}.`,
            'Reconcile inline meter readings against tanker delivery logs.',
            'Inspect washrooms and supply lines for silent leaks.',
          ],
          waste: [
            `Review daily segregated weigh slips for ${building?.shortName || input.buildingId.toUpperCase()}.`,
            'Separate event-day peaks from regular recurring waste output.',
            'Check 4-stream wet/dry sorting bin capacity and contamination rate.',
          ],
        };
        const resourceFactors: Record<ResourceType, string[]> = {
          electricity: [
            `Entered reading (${input.value.toLocaleString()} ${input.unit}) exceeded prior mean (${stats.baselineMean.toLocaleString()} ${input.unit}) by +${stats.deviationPct}%.`,
            'Possible extended evening hours, equipment standby load, or cooling setpoint drift.',
          ],
          water: [
            `Entered reading (${input.value.toLocaleString()} ${input.unit}) exceeded prior mean (${stats.baselineMean.toLocaleString()} ${input.unit}) by +${stats.deviationPct}%.`,
            'Possible leakage, valve overflow, or increased residential/event demand.',
          ],
          waste: [
            `Entered reading (${input.value.toLocaleString()} ${input.unit}) exceeded prior mean (${stats.baselineMean.toLocaleString()} ${input.unit}) by +${stats.deviationPct}%.`,
            'Possible catering/event surge, higher packaging volume, or sorting disruption.',
          ],
        };

        flaggedAnomaly = {
          id: anomalyId,
          buildingId: input.buildingId,
          resource: input.resource,
          month: input.month,
          severity,
          summary: `${building?.shortName || input.buildingId.toUpperCase()} ${input.resource} rose +${stats.deviationPct}% above rolling baseline in ${input.month}.`,
          deviationPct: Math.round(stats.deviationPct),
          status: 'open',
          detectedAt: new Date().toISOString().slice(0, 10),
          unit: input.unit,
          actualValue: input.value,
          baselineMean: stats.baselineMean,
          baselineWindow: windowLabel,
          thresholdRule: `Auto-flagged when reading exceeds rolling baseline by > +${thresholdPct}% (High severity ≥ +20%) or z-score > +1.8σ.`,
          reasonFlagged: `Logged value of ${input.value.toLocaleString()} ${input.unit} for ${input.month} exceeded the ${stats.windowMonths.length}-month rolling average of ${stats.baselineMean.toLocaleString()} ${input.unit} (+${stats.deviationPct}%, z=${stats.zScore}σ).`,
          contributingFactors: resourceFactors[input.resource],
          recommendedChecks: resourceChecks[input.resource],
        };

        setAnomalies((prev) => {
          const exists = prev.some((a) => a.id === anomalyId);
          if (exists) return prev.map((a) => (a.id === anomalyId ? flaggedAnomaly! : a));
          return [flaggedAnomaly!, ...prev];
        });
        setNotifications((prev) => [
          {
            id: `notif-${Date.now()}`,
            title: `Anomaly Auto-Flagged: ${building?.code || input.buildingId.toUpperCase()} ${input.resource}`,
            body: `${input.value.toLocaleString()} ${input.unit} in ${input.month} is +${stats.deviationPct}% above baseline (${stats.baselineMean.toLocaleString()} ${input.unit}).`,
            severity: 'warning',
            read: false,
            createdAt: new Date().toISOString().slice(0, 10),
          },
          ...prev,
        ]);
      }

      pushHistory(
        'Log Audit Reading',
        `${building?.code || input.buildingId.toUpperCase()} / ${input.resource}`,
        `Saved ${input.value.toLocaleString()} ${input.unit} for ${input.month}${flaggedAnomaly ? ` (auto-flagged +${flaggedAnomaly.deviationPct}% anomaly)` : ''}.`
      );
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
      showToast(
        flaggedAnomaly
          ? `Saved ${input.value.toLocaleString()} ${input.unit} — Anomaly auto-flagged (+${flaggedAnomaly.deviationPct}%)`
          : `Logged ${input.value.toLocaleString()} ${input.unit} for ${input.month}`
      );
      return { flaggedAnomaly };
    },
    [buildings, isAdminVerified, logs, pushHistory, showToast, user]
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
      pushHistory(
        'Add Intervention',
        input.buildingId.toUpperCase(),
        `Logged intervention: ${input.title} (Verification: ${input.verificationStatus.replace('_', ' ')})`
      );
      showToast('Intervention added to Impact Tracker');
    },
    [pushHistory, showToast]
  );

  const updateInterventionVerification = useCallback(
    async (
      id: string,
      patch: Partial<
        Pick<
          Intervention,
          | 'baselinePeriod'
          | 'baselineRecord'
          | 'followUpPeriod'
          | 'followUpRecord'
          | 'evidenceType'
          | 'evidenceRef'
          | 'verifierName'
          | 'verifiedAt'
          | 'verificationStatus'
          | 'verificationNotes'
          | 'status'
        >
      >
    ) => {
      setInterventions((prev) =>
        prev.map((item) => {
          if (item.id !== id) return item;
          const nextVerification = patch.verificationStatus ?? item.verificationStatus;
          const nextStatus =
            patch.status ??
            (nextVerification === 'verified' ? 'verified' : item.status === 'verified' ? 'active' : item.status);
          return {
            ...item,
            ...patch,
            status: nextStatus,
            verifiedAt:
              nextVerification === 'verified'
                ? patch.verifiedAt || new Date().toISOString().slice(0, 10)
                : patch.verifiedAt,
          };
        })
      );
      pushHistory(
        'Verify Intervention',
        id,
        `Updated verification record${patch.verificationStatus ? ` to ${patch.verificationStatus.replace('_', ' ')}` : ''}${patch.verifierName ? ` by ${patch.verifierName}` : ''}.`
      );
      showToast('Intervention evidence record updated');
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
    try {
      window.localStorage.removeItem(AUDIT_STORAGE_KEY);
    } catch {
      // Ignore storage removal errors
    }
    setBuildings(SEED_BUILDINGS);
    setLogs(generateSeedAuditLogs());
    setTasks(SEED_TASKS);
    setInterventions(SEED_INTERVENTIONS);
    setDepartments(SEED_DEPARTMENTS);
    setAnomalies(SEED_ANOMALIES);
    setOccupancyPeriods(SEED_OCCUPANCY_PERIODS);
    setSettings(SEED_SETTINGS);
    setTaskDraft(null);
    setInterventionDraft(null);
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
      taskDraft,
      setTaskDraft,
      interventionDraft,
      setInterventionDraft,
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
      toast,
      showToast,
      updateBuilding,
      addOrUpdateAuditLog,
      bulkImportLogs,
      addTask,
      updateTaskStatus,
      addIntervention,
      updateInterventionVerification,
      updateAnomalyStatus,
      addDepartmentPoints,
      markNotificationRead,
      markAllNotificationsRead,
      updateSettings,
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
      taskDraft,
      interventionDraft,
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
      toast,
      showToast,
      updateBuilding,
      addOrUpdateAuditLog,
      bulkImportLogs,
      addTask,
      updateTaskStatus,
      addIntervention,
      updateInterventionVerification,
      updateAnomalyStatus,
      addDepartmentPoints,
      markNotificationRead,
      markAllNotificationsRead,
      updateSettings,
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
