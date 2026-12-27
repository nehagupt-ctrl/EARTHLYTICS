import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { AlertTriangle, Award, Check, CheckCircle2, Download, ExternalLink, FileCheck2, Mail, MessageCircle, Minus, Plus, RefreshCw, Search, Send, ShieldCheck, Stethoscope, Trophy, Webhook } from 'lucide-react';
import { CAMPUS_ASSETS } from '../../data/assets';
import { GOV_REFERENCE_MAP, GOV_REFERENCE_SOURCES } from '../../data/govReferences';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import { computeLevel } from '../../lib/ecoState';
import { buildMailtoAlertHref, buildWhatsAppAlertHref, detectMonthlySpikes } from '../../lib/campusUpgrades';
import { BESCOM_TARIFF_CATALOG, CEA_GRID_PRESETS, computeBescomMonthlyBill } from '../../lib/bescomTariffs';
import { exportNaacGreenAuditPdf } from '../../lib/exports';
import { PERMISSION_MATRIX_ROWS, ROLE_CONFIG } from '../../lib/rolePermissions';
import { BuildingPortrait } from '../PixelArt';
import { CampusSiteMap } from './CampusSiteMap';
import { CompostEnergyGuide } from './CompostEnergyGuide';
import { SimpleReportPanel } from './SimpleReportPanel';
import { ComplianceEngineView } from './ComplianceEngineView';
import { BackupRestoreCard } from './BackupRestoreCard';
import { AuditTrailCard } from './AuditTrailCard';
import { GreenCertificateModal } from './GreenCertificateModal';
import type {
  AlertChannelType,
  BescomTariffCategory,
  CeaGridPresetId,
  DepartmentCode,
  EcoCheckinActivity,
  PlatformModule,
  RoleMode,
  UserRole,
} from '../../types/earthlytics';

export function OperationsViews({ module }: { module: PlatformModule }) {
  const {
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
    user,
    isAdminVerified,
    cloudSyncStatus,
    roleMode,
    ecoProgress,
    setSelectedBuildingId,
    addTask,
    updateTaskStatus,
    addIntervention,
    updateAnomalyStatus,
    markNotificationRead,
    markAllNotificationsRead,
    updateSettings,
    addOccupancyPeriod,
    updateDirectoryUserRole,
    grantUserAccess,
    setAccessModalOpen,
    showToast,
    openEcoHub,
    resetDemoState,
    auditAssumptions,
    updateAuditAssumptions,
    runSpikeScan,
    spikeThresholdPct,
    setSpikeThresholdPct,
    alertEmail,
    setAlertEmail,
    alertChannelConfig,
    setAlertChannelConfig,
    alertDispatchHistory,
    dispatchWebhookAlert,
    dispatchEmailAlert,
    lastSpikeScanAt,
    scope3Mobility,
    ewasteManifests,
    fieldReadings,
    changeRecords,
    ecoCheckins,
    departmentLeaderboard,
    submitEcoCheckin,
  } = useEarthlytics();

  const months = useMemo(() => [...new Set(logs.map((l) => l.month))].sort(), [logs]);
  const latestMonth = months[months.length - 1] || '2026-12';
  const latestLogs = useMemo(() => logs.filter((l) => l.month === latestMonth), [logs, latestMonth]);

  // Task form state
  const [taskTitle, setTaskTitle] = useState('');
  const [taskBuilding, setTaskBuilding] = useState(buildings[0]?.id || 'adm');
  const [taskDept, setTaskDept] = useState<DepartmentCode>('ENV');
  const [taskSavings, setTaskSavings] = useState('');

  // Intervention form state
  const [intTitle, setIntTitle] = useState('');
  const [intBuilding, setIntBuilding] = useState(buildings[0]?.id || 'ary');
  const [intSavingInr, setIntSavingInr] = useState('');
  const [intCo2, setIntCo2] = useState('');

  // Occupancy form
  const [occLabel, setOccLabel] = useState('');
  const [occStudents, setOccStudents] = useState('2100');
  const [occStaff, setOccStaff] = useState('160');

  // Settings draft
  const [settingsDraft, setSettingsDraft] = useState(settings);

  // NAAC sign-off names
  const [naacCoordinator, setNaacCoordinator] = useState('Dr. Kavitha Nair (Audit Coordinator)');
  const [naacPrincipal, setNaacPrincipal] = useState('Principal, ABBS Bengaluru');

  // Role Manager form state
  const [grantUid, setGrantUid] = useState('');
  const [grantName, setGrantName] = useState('');
  const [grantEmail, setGrantEmail] = useState('');
  const [grantDept, setGrantDept] = useState<DepartmentCode>('ENV');
  const [grantRole, setGrantRole] = useState<UserRole>('admin');
  const [savingRole, setSavingRole] = useState(false);

  // Automated webhook & email dispatch UI state
  const [dispatchingWebhook, setDispatchingWebhook] = useState(false);
  const [webhookStatusMsg, setWebhookStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [dispatchingEmail, setDispatchingEmail] = useState<null | 'spike_alert' | 'faculty_digest'>(null);
  const [emailStatusMsg, setEmailStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Eco-Drive Cross-Device Check-In form state
  const [checkinDept, setCheckinDept] = useState<DepartmentCode>('ENV');
  const [checkinActivity, setCheckinActivity] = useState<EcoCheckinActivity>('bicycle_commute');
  const [checkinNote, setCheckinNote] = useState('');
  const [submittingCheckin, setSubmittingCheckin] = useState(false);

  // NAAC All-In-One Dossier PDF export loading state
  const [exportingNaac, setExportingNaac] = useState(false);

  // Anomaly Diagnose & Plan UI state
  const [openDiagId, setOpenDiagId] = useState<string | null>(null);
  const [diagChecks, setDiagChecks] = useState<Record<string, boolean>>({});
  const [diagTasksCreated, setDiagTasksCreated] = useState<Record<string, boolean>>({});

  // Role Manager filter & search state
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'viewer' | 'student'>('all');
  const [userSearch, setUserSearch] = useState('');
  const [certOpen, setCertOpen] = useState(false);

  if (module === 'buildings') {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#10201a]">Building Management</h1>
            <p className="text-sm text-[#52635b]">10 ABBS campus & reference blocks · 3 proposed concept lawn kiosks</p>
          </div>
          <a
            href={CAMPUS_ASSETS.turiya360Url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 bg-[#1e3a8a] text-white rounded-lg"
          >
            Real 360° Campus Tour <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
        <CampusSiteMap title="ABBS Building Site Map & Anomaly Pins" />
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {buildings.map((b) => {
            const e = latestLogs.find((l) => l.buildingId === b.id && l.resource === 'electricity')?.value ?? 0;
            const w = latestLogs.find((l) => l.buildingId === b.id && l.resource === 'water')?.value ?? 0;
            const openCount = anomalies.filter((a) => a.buildingId === b.id && a.status !== 'resolved').length;
            return (
              <div
                key={b.id}
                className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="h-36 relative bg-[#10201a]">
                    <BuildingPortrait building={b} className="w-full h-full" />
                    <span className="absolute bottom-2 left-2 font-pixel-ui text-[9px] px-2 py-0.5 bg-[#10201a]/90 text-[#facc15] border border-[#facc15]">
                      {b.code}
                    </span>
                  </div>
                  <div className="p-4">
                    <div className="text-xs text-[#52635b] mb-1">
                      {b.isConcept ? 'Concept Kiosk' : b.isNearCampusRef ? 'Near-Campus Ref' : b.category.replace('_', ' ')}
                      {openCount > 0 ? ` · ${openCount} open alert` : ''}
                    </div>
                    <h2 className="text-sm font-bold text-[#10201a]">{b.name}</h2>
                    <div className="mt-3 flex items-center justify-between text-xs font-mono-tabular text-[#52635b]">
                      <span>{e.toLocaleString()} kWh</span>
                      <span>{w.toLocaleString()} kL</span>
                      <span>{b.floorAreaSqm.toLocaleString()} m²</span>
                    </div>
                  </div>
                </div>
                <div className="px-4 pb-4">
                  <button
                    type="button"
                    onClick={() => setSelectedBuildingId(b.id)}
                    className="w-full py-2 text-xs font-semibold bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] text-[#10201a] cursor-pointer"
                  >
                    {roleMode === 'manage' ? 'Inspect & Edit Terminal' : 'Open Building Terminal'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (module === 'analytics') {
    const monthlySeries = months.map((m) => {
      const mLogs = logs.filter((l) => l.month === m);
      return {
        month: m,
        electricity: Math.round(mLogs.filter((l) => l.resource === 'electricity').reduce((s, l) => s + l.value, 0) / 1000),
        water: mLogs.filter((l) => l.resource === 'water').reduce((s, l) => s + l.value, 0),
        waste: mLogs.filter((l) => l.resource === 'waste').reduce((s, l) => s + l.value, 0),
      };
    });
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#10201a]">Resource Analytics</h1>
          <p className="text-sm text-[#52635b]">Six-month campus-wide trajectory across electricity (MWh), water (kL), and waste (kg)</p>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <h2 className="text-sm font-bold text-[#10201a] mb-4">Multi-Resource Trend</h2>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#52635b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#52635b' }} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="electricity" name="Electricity (MWh)" stroke="#d99b26" strokeWidth={2.5} />
                <Line type="monotone" dataKey="water" name="Water (kL)" stroke="#145b68" strokeWidth={2.5} />
                <Line type="monotone" dataKey="waste" name="Waste (kg)" stroke="#1b4d3a" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    );
  }

  if (module === 'normalization') {
    const normRows = buildings
      .filter((b) => !b.isConcept)
      .map((b) => {
        const e = latestLogs.find((l) => l.buildingId === b.id && l.resource === 'electricity')?.value ?? 0;
        const w = latestLogs.find((l) => l.buildingId === b.id && l.resource === 'water')?.value ?? 0;
        return {
          code: b.code,
          name: b.name,
          kwhPerSqm: Number((e / Math.max(1, b.floorAreaSqm)).toFixed(2)),
          kwhPerOcc: Number((e / Math.max(1, b.occupancy)).toFixed(1)),
          klPerOcc: Number((w / Math.max(1, b.occupancy)).toFixed(2)),
        };
      });

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[#10201a]">Consumption Normalization</h1>
          <p className="text-sm text-[#52635b]">
            Benchmarking intensity per square meter (EUI) and per occupant ({latestMonth}) ·{' '}
            <a
              href={GOV_REFERENCE_MAP.bee.url}
              target="_blank"
              rel="noopener noreferrer"
              className="underline text-[#1b4d3a] hover:text-[#143b2c]"
            >
              BEE EPI Method
            </a>{' '}
            ·{' '}
            <a
              href={GOV_REFERENCE_MAP.cpheeo.url}
              target="_blank"
              rel="noopener noreferrer"
              className="underline text-[#1b4d3a] hover:text-[#143b2c]"
            >
              CPHEEO 135/45 LPCD
            </a>
          </p>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
          <h2 className="text-sm font-bold text-[#10201a] mb-4">Electricity Intensity (kWh / m²)</h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={normRows}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#52635b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#52635b' }} />
                <Tooltip />
                <Bar dataKey="kwhPerSqm" name="kWh / m²" fill="#145b68" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#f6f8f5] border-b border-[#d9e2dc] text-[#52635b]">
                <th className="py-3 px-4">Building</th>
                <th className="py-3 px-4 text-right">kWh / m²</th>
                <th className="py-3 px-4 text-right">kWh / Occupant</th>
                <th className="py-3 px-4 text-right">kL Water / Occupant</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf2ee]">
              {normRows.map((r) => (
                <tr key={r.code}>
                  <td className="py-2.5 px-4 font-semibold text-[#10201a]">{r.code} · {r.name}</td>
                  <td className="py-2.5 px-4 text-right font-mono-tabular">{r.kwhPerSqm}</td>
                  <td className="py-2.5 px-4 text-right font-mono-tabular">{r.kwhPerOcc}</td>
                  <td className="py-2.5 px-4 text-right font-mono-tabular">{r.klPerOcc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (module === 'anomalies') {
    const liveSpikes = detectMonthlySpikes(buildings, logs, spikeThresholdPct);
    const mailtoHref = buildMailtoAlertHref({
      recipientEmail: alertEmail || 'estate@abbs.edu.in',
      campusName: settings.campusName,
      spikes: liveSpikes,
    });
    const whatsappHref = buildWhatsAppAlertHref({
      campusName: settings.campusName,
      spikes: liveSpikes,
    });

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#10201a]">Anomaly Detection &amp; Live Spike Alerts</h1>
            <p className="text-sm text-[#52635b]">
              Compare the latest month against rolling baselines and notify estate staff whenever consumption spikes.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => runSpikeScan()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Run Spike Scan
            </button>
            <button
              type="button"
              disabled={dispatchingWebhook || !alertChannelConfig.webhookUrl.trim()}
              onClick={() => {
                setDispatchingWebhook(true);
                setWebhookStatusMsg(null);
                void dispatchWebhookAlert()
                  .then((res) => {
                    setWebhookStatusMsg({
                      ok: res.ok,
                      text: res.ok
                        ? `Dispatched ${liveSpikes.length} spike alert(s) to ${alertChannelConfig.channelType.toUpperCase()}.`
                        : res.error || 'Webhook delivery failed.',
                    });
                  })
                  .finally(() => setDispatchingWebhook(false));
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#10201a] text-[#facc15] rounded-lg hover:bg-[#1b4d3a] disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              {dispatchingWebhook ? 'Dispatching...' : `Dispatch ${alertChannelConfig.channelType.toUpperCase()} Alert`}
            </button>
            <button
              type="button"
              disabled={dispatchingEmail !== null || !alertEmail.trim()}
              onClick={() => {
                setDispatchingEmail('spike_alert');
                setEmailStatusMsg(null);
                void dispatchEmailAlert({ reportType: 'spike_alert' })
                  .then((res) => {
                    setEmailStatusMsg({
                      ok: res.ok,
                      text: res.ok
                        ? `Spike alert email delivered to ${alertEmail} via ${res.provider || 'SMTP'}.`
                        : res.error || 'Email delivery not configured on server.',
                    });
                  })
                  .finally(() => setDispatchingEmail(null));
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] text-[#10201a] disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <Mail className="w-3.5 h-3.5 text-[#1b4d3a]" />
              {dispatchingEmail === 'spike_alert' ? 'Sending Email...' : 'Email Spike Alert'}
            </button>
            <button
              type="button"
              disabled={dispatchingEmail !== null || !alertEmail.trim()}
              onClick={() => {
                setDispatchingEmail('faculty_digest');
                setEmailStatusMsg(null);
                void dispatchEmailAlert({ reportType: 'faculty_digest' })
                  .then((res) => {
                    setEmailStatusMsg({
                      ok: res.ok,
                      text: res.ok
                        ? `Faculty Weekly Digest emailed to ${alertEmail} via ${res.provider || 'SMTP'}.`
                        : res.error || 'Email delivery not configured on server.',
                    });
                  })
                  .finally(() => setDispatchingEmail(null));
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] text-[#10201a] disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <Mail className="w-3.5 h-3.5 text-[#145b68]" />
              {dispatchingEmail === 'faculty_digest' ? 'Sending Digest...' : 'Send Faculty Digest'}
            </button>
            {liveSpikes.length > 0 && (
              <>
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#15803d] hover:bg-[#166534] text-white rounded-lg whitespace-nowrap"
                >
                  <MessageCircle className="w-3.5 h-3.5" /> WhatsApp Alert
                </a>
                <a
                  href={mailtoHref}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#52635b] underline whitespace-nowrap"
                >
                  Mailto Fallback
                </a>
              </>
            )}
          </div>
        </div>

        <div className="bg-white border border-[#d9e2dc] rounded-xl p-4 grid sm:grid-cols-3 gap-4 items-end text-xs">
          <div>
            <div className="flex justify-between font-semibold text-[#52635b] mb-1">
              <label htmlFor="spike-threshold">Spike Threshold</label>
              <span className="font-mono-tabular text-[#10201a]">+{spikeThresholdPct}%</span>
            </div>
            <input
              id="spike-threshold"
              type="range"
              min={5}
              max={60}
              step={5}
              value={spikeThresholdPct}
              onChange={(e) => setSpikeThresholdPct(Number(e.target.value))}
              className="w-full accent-[#a63d32]"
            />
          </div>
          <div>
            <label htmlFor="spike-email" className="block font-semibold text-[#52635b] mb-1">
              Automated Email &amp; Digest Recipient
            </label>
            <input
              id="spike-email"
              type="email"
              value={alertEmail}
              onChange={(e) => setAlertEmail(e.target.value)}
              placeholder="estate@abbs.edu.in"
              className="w-full px-3 py-1.5 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
            />
          </div>
          <div className="text-[11px] text-[#52635b] sm:text-right">
            Live check: <strong className="text-[#10201a] font-mono-tabular">{liveSpikes.length}</strong> block(s) ≥ +{spikeThresholdPct}%
            {lastSpikeScanAt ? ` · Last scanned ${lastSpikeScanAt.slice(11, 16)}` : ''}
          </div>
        </div>

        {emailStatusMsg && (
          <div
            className={`px-4 py-3 rounded-xl border text-xs ${
              emailStatusMsg.ok
                ? 'bg-[#eef6f1] border-[#b9d7c5] text-[#1b4d3a]'
                : 'bg-[#fef9e7] border-[#e6ad3a]/70 text-[#4a3208]'
            }`}
          >
            {emailStatusMsg.text}
          </div>
        )}

        {/* Automated Slack / Teams / HTTPS Webhook Alert Channel */}
        <section className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-[#10201a]">
              <Webhook className="w-4 h-4 text-[#145b68]" /> Automated Alert Channel (Slack / Teams / HTTPS Webhook)
            </div>
            <span className="text-[11px] text-[#52635b]">
              HTTPS public endpoints only · Signed-in faculty/admin required
            </span>
          </div>

          <div className="grid sm:grid-cols-4 gap-3">
            <div>
              <label htmlFor="alert-channel-type" className="block font-semibold text-[#52635b] mb-1">
                Channel Format
              </label>
              <select
                id="alert-channel-type"
                value={alertChannelConfig.channelType}
                onChange={(e) => setAlertChannelConfig({ channelType: e.target.value as AlertChannelType })}
                className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
              >
                <option value="slack">Slack Incoming Webhook</option>
                <option value="teams">Microsoft Teams Webhook</option>
                <option value="webhook">Custom HTTPS JSON Webhook</option>
              </select>
            </div>
            <div>
              <label htmlFor="alert-channel-label" className="block font-semibold text-[#52635b] mb-1">
                Channel Name
              </label>
              <input
                id="alert-channel-label"
                type="text"
                value={alertChannelConfig.channelLabel}
                onChange={(e) => setAlertChannelConfig({ channelLabel: e.target.value })}
                placeholder="#campus-estate-alerts"
                className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="alert-webhook-url" className="block font-semibold text-[#52635b] mb-1">
                HTTPS Webhook Endpoint URL
              </label>
              <input
                id="alert-webhook-url"
                type="url"
                value={alertChannelConfig.webhookUrl}
                onChange={(e) => setAlertChannelConfig({ webhookUrl: e.target.value })}
                placeholder="https://hooks.slack.com/services/..."
                className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular text-[#10201a]"
              />
            </div>
          </div>

          {webhookStatusMsg && (
            <div
              className={`px-3.5 py-2.5 rounded-lg border ${
                webhookStatusMsg.ok
                  ? 'bg-[#eef6f1] border-[#b9d7c5] text-[#1b4d3a]'
                  : 'bg-[#fdf2f2] border-[#f5c2c0] text-[#a63d32]'
              }`}
            >
              {webhookStatusMsg.text}
            </div>
          )}

          {alertDispatchHistory.length > 0 && (
            <div className="pt-3 border-t border-[#edf2ee]">
              <div className="text-[11px] font-semibold text-[#52635b] mb-2">Recent Alert Dispatches</div>
              <div className="space-y-1.5">
                {alertDispatchHistory.slice(0, 4).map((d) => (
                  <div
                    key={d.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#f6f8f5] text-[11px]"
                  >
                    <span className="font-semibold text-[#10201a] uppercase">
                      {d.channelType} · <span className="font-mono-tabular font-normal text-[#52635b]">{d.targetSummary}</span>
                    </span>
                    <span className={d.status === 'sent' ? 'text-[#1b4d3a] font-semibold' : 'text-[#a63d32] font-semibold'}>
                      {d.status === 'sent' ? `Sent (${d.spikesCount} alerts)` : d.detail} · {d.dispatchedAt.slice(11, 16)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <div className="space-y-3">
          {anomalies.map((a) => {
            const b = buildings.find((x) => x.id === a.buildingId);
            const diagOpen = openDiagId === a.id;
            const likelyCauses =
              a.resource === 'electricity'
                ? [
                    'HVAC chillers or lab ACs running past scheduled class hours or set below 24°C',
                    'Unscheduled weekend / night equipment loads or failing power-factor capacitor bank',
                    'Sub-meter CT drift or overlapping billing-cycle days against BESCOM invoice',
                  ]
                : a.resource === 'water'
                  ? [
                      'Continuous cistern/flush valve leak or underground supply pipe seepage',
                      'Overhead tank float-valve stuck causing night-time overflow',
                      'Unlogged extra tanker delivery or garden irrigation valve left open',
                    ]
                  : [
                      'Event/canteen surge without wet-vs-dry segregation at source',
                      'Compost pit maintenance pause diverting wet waste to municipal haul',
                      'Double-weighed collection slip logged for the same period',
                    ];
            const checklist =
              a.resource === 'electricity'
                ? [
                    `Audit main DB panel & evening load log in ${b?.shortName || a.buildingId.toUpperCase()}`,
                    'Check AC thermostats (target 24–25°C) and auto-off timers',
                    'Verify sub-meter dial photo against last verified entry',
                  ]
                : a.resource === 'water'
                  ? [
                      `Inspect washroom flush valves & rooftop tank float in ${b?.shortName || a.buildingId.toUpperCase()}`,
                      'Compare overnight flowmeter delta between 11 PM and 5 AM',
                      'Check rainwater recharge pit & STP recycling bypass line',
                    ]
                  : [
                      `Audit bin segregation station at ${b?.shortName || a.buildingId.toUpperCase()}`,
                      'Re-weigh wet organic vs dry recyclable streams for 3 days',
                      'Confirm compost/biogas pit transfer log is up to date',
                    ];
            const autoTaskTitle =
              a.resource === 'electricity'
                ? `Investigate +${a.deviationPct}% power spike at ${b?.code || a.buildingId.toUpperCase()} & tune AC schedules`
                : a.resource === 'water'
                  ? `Leak check & flowmeter audit at ${b?.code || a.buildingId.toUpperCase()} (+${a.deviationPct}% surge)`
                  : `Segregation & haul audit at ${b?.code || a.buildingId.toUpperCase()} (+${a.deviationPct}% waste spike)`;
            const estSavings =
              a.resource === 'electricity'
                ? `${Math.max(120, Math.round(Math.abs(a.deviationPct) * 35))} kWh/mo`
                : a.resource === 'water'
                  ? `${Math.max(15, Math.round(Math.abs(a.deviationPct) * 3.5))} kL/mo`
                  : `${Math.max(40, Math.round(Math.abs(a.deviationPct) * 12))} kg/mo`;
            const taskKey = a.id;
            const created = Boolean(diagTasksCreated[taskKey]);

            return (
              <div key={a.id} className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1 max-w-2xl">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#52635b]">
                      <AlertTriangle className={`w-4 h-4 ${a.severity === 'high' ? 'text-[#a63d32]' : 'text-[#d99b26]'}`} />
                      <span className="font-bold text-[#10201a] uppercase">{a.severity}</span>
                      <span>·</span>
                      <span>{b?.code || a.buildingId.toUpperCase()} ({a.resource})</span>
                      <span>·</span>
                      <span className="font-mono-tabular">+{a.deviationPct}%</span>
                      <span>·</span>
                      <span>{a.detectedAt}</span>
                    </div>
                    <p className="text-sm text-[#10201a] leading-relaxed">{a.summary}</p>
                    <div className="text-xs text-[#52635b]">Status: <span className="capitalize font-semibold">{a.status}</span></div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(`*Earthlytics ${a.severity.toUpperCase()} Alert*\n${b?.code || a.buildingId.toUpperCase()} (${a.resource}, +${a.deviationPct}%)\n${a.summary}`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-[#15803d] hover:bg-[#166534] text-white"
                      title="Share alert on WhatsApp"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                    </a>
                    <a
                      href={`mailto:${encodeURIComponent(alertEmail || 'estate@abbs.edu.in')}?subject=${encodeURIComponent(`[Earthlytics] ${b?.code || a.buildingId.toUpperCase()} ${a.resource} +${a.deviationPct}%`)}&body=${encodeURIComponent(a.summary)}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-white border border-[#d9e2dc] hover:border-[#1b4d3a] text-[#10201a]"
                      title="Send alert email"
                    >
                      <Mail className="w-3.5 h-3.5 text-[#145b68]" /> Email
                    </a>
                    <button
                      type="button"
                      onClick={() => setOpenDiagId(diagOpen ? null : a.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                        diagOpen
                          ? 'bg-[#10201a] text-[#facc15] border-[#10201a]'
                          : 'bg-[#f1f7f3] text-[#1b4d3a] border-[#1b4d3a]/30 hover:border-[#1b4d3a]'
                      }`}
                    >
                      <Stethoscope className="w-3.5 h-3.5" />
                      {diagOpen ? 'Hide Diagnosis' : 'Diagnose & Plan'}
                    </button>
                    {roleMode === 'manage' && (
                      <select
                        aria-label={`Status for anomaly ${a.id}`}
                        value={a.status}
                        onChange={(e) => void updateAnomalyStatus(a.id, e.target.value as typeof a.status)}
                        className="px-3 py-1.5 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
                      >
                        <option value="open">Open</option>
                        <option value="investigating">Investigating</option>
                        <option value="resolved">Resolved</option>
                      </select>
                    )}
                  </div>
                </div>

                {diagOpen && (
                  <div className="pt-4 border-t border-[#edf2ee] grid md:grid-cols-2 gap-4 text-xs">
                    <div className="space-y-2">
                      <div className="font-bold uppercase tracking-wider text-[10px] text-[#52635b]">
                        Likely Root Causes
                      </div>
                      <ul className="space-y-1.5 text-[#10201a]">
                        {likelyCauses.map((cause) => (
                          <li key={cause} className="flex items-start gap-2 bg-[#f6f8f5] px-3 py-2 rounded-lg">
                            <span className="text-[#d99b26] font-bold">•</span>
                            <span>{cause}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="space-y-3">
                      <div>
                        <div className="font-bold uppercase tracking-wider text-[10px] text-[#52635b] mb-2">
                          Inspection Checklist
                        </div>
                        <div className="space-y-1.5">
                          {checklist.map((step, idx) => {
                            const ck = `${a.id}-${idx}`;
                            const checked = Boolean(diagChecks[ck]);
                            return (
                              <label
                                key={ck}
                                className={`flex items-start gap-2.5 px-3 py-2 rounded-lg border cursor-pointer ${
                                  checked
                                    ? 'bg-[#eef6f1] border-[#b9d7c5] text-[#1b4d3a] line-through'
                                    : 'bg-white border-[#d9e2dc] text-[#10201a]'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setDiagChecks((prev) => ({ ...prev, [ck]: !prev[ck] }))
                                  }
                                  className="mt-0.5 accent-[#1b4d3a]"
                                />
                                <span>{step}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      {roleMode === 'manage' && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#edf2ee]">
                          <span className="text-[11px] text-[#52635b]">
                            Est. recovery: <strong className="font-mono-tabular text-[#1b4d3a]">{estSavings}</strong>
                          </span>
                          <button
                            type="button"
                            disabled={created}
                            onClick={async () => {
                              await addTask({
                                title: autoTaskTitle,
                                buildingId: a.buildingId,
                                departmentCode: a.resource === 'electricity' ? 'FAC' : 'ENV',
                                priority: a.severity === 'high' ? 'high' : 'medium',
                                status: 'planned',
                                ownerName: 'Estate & Audit Lead',
                                estimatedSavings: estSavings,
                                dueDate: '2027-01-31',
                              });
                              if (a.status === 'open') {
                                await updateAnomalyStatus(a.id, 'investigating');
                              }
                              setDiagTasksCreated((prev) => ({ ...prev, [taskKey]: true }));
                              showToast(`Created task & marked ${a.buildingId.toUpperCase()} investigating`);
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#1b4d3a] text-[#facc15] hover:bg-[#143b2c] disabled:opacity-60 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            {created ? 'Task Added to Queue' : 'Create Conservation Task'}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (module === 'tasks') {
    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-bold text-[#10201a]">Conservation Tasks</h1>
          <p className="text-sm text-[#52635b]">Action items across departments and campus blocks</p>
        </div>
        {roleMode === 'manage' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!taskTitle.trim()) return;
              await addTask({
                title: taskTitle.trim(),
                buildingId: taskBuilding,
                departmentCode: taskDept,
                priority: 'medium',
                status: 'planned',
                ownerName: 'Campus Admin',
                estimatedSavings: taskSavings.trim() || 'TBD',
                dueDate: '2027-02-15',
              });
              setTaskTitle('');
              setTaskSavings('');
            }}
            className="bg-white border border-[#d9e2dc] rounded-xl p-4 grid sm:grid-cols-4 gap-3"
          >
            <input
              type="text"
              required
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="New conservation task title"
              className="sm:col-span-2 px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
            />
            <select value={taskBuilding} onChange={(e) => setTaskBuilding(e.target.value)} className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg">
              {buildings.map((b) => <option key={b.id} value={b.id}>{b.code} — {b.shortName}</option>)}
            </select>
            <select value={taskDept} onChange={(e) => setTaskDept(e.target.value as DepartmentCode)} className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg">
              {departments.map((d) => <option key={d.code} value={d.code}>{d.code}</option>)}
            </select>
            <input
              type="text"
              value={taskSavings}
              onChange={(e) => setTaskSavings(e.target.value)}
              placeholder="Estimated savings (e.g. 400 kWh/mo)"
              className="sm:col-span-3 px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
            />
            <button type="submit" className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg cursor-pointer">
              <Plus className="w-3.5 h-3.5" /> Add Task
            </button>
          </form>
        )}
        <div className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#f6f8f5] border-b border-[#d9e2dc] text-[#52635b]">
                <th className="py-3 px-4">Task</th>
                <th className="py-3 px-4">Block · Dept</th>
                <th className="py-3 px-4">Est. Savings</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf2ee]">
              {tasks.map((t) => (
                <tr key={t.id}>
                  <td className="py-3 px-4 font-semibold text-[#10201a]">{t.title}</td>
                  <td className="py-3 px-4 text-[#52635b]">{t.buildingId.toUpperCase()} · {t.departmentCode}</td>
                  <td className="py-3 px-4 font-mono-tabular text-[#1b4d3a]">{t.estimatedSavings}</td>
                  <td className="py-3 px-4">
                    {roleMode === 'manage' ? (
                      <select
                        value={t.status}
                        onChange={(e) => void updateTaskStatus(t.id, e.target.value as typeof t.status)}
                        className="px-2 py-1 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded"
                      >
                        <option value="planned">Planned</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Completed</option>
                      </select>
                    ) : (
                      <span className="capitalize text-[#10201a]">{t.status.replace('_', ' ')}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (module === 'interventions') {
    const totalInr = interventions.reduce((s, i) => s + i.annualSavingInr, 0);
    const totalCo2 = interventions.reduce((s, i) => s + i.co2SavedKg, 0);
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#10201a]">Impact Tracker (Interventions)</h1>
            <p className="text-sm text-[#52635b]">
              Annualized savings INR <span className="font-mono-tabular font-semibold text-[#10201a]">{totalInr.toLocaleString()}</span> ·{' '}
              <span className="font-mono-tabular font-semibold text-[#1b4d3a]">{totalCo2.toLocaleString()} kg CO2e/yr</span>
            </p>
          </div>
        </div>
        {roleMode === 'manage' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!intTitle.trim()) return;
              await addIntervention({
                title: intTitle.trim(),
                buildingId: intBuilding,
                category: 'energy',
                status: 'proposed',
                beforeMetric: 'Baseline',
                afterMetric: 'Target pending',
                annualSavingInr: Number(intSavingInr) || 0,
                co2SavedKg: Number(intCo2) || 0,
              });
              setIntTitle('');
              setIntSavingInr('');
              setIntCo2('');
            }}
            className="bg-white border border-[#d9e2dc] rounded-xl p-4 grid sm:grid-cols-5 gap-3"
          >
            <input type="text" required value={intTitle} onChange={(e) => setIntTitle(e.target.value)} placeholder="Intervention title" className="sm:col-span-2 px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg" />
            <select value={intBuilding} onChange={(e) => setIntBuilding(e.target.value)} className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg">
              {buildings.map((b) => <option key={b.id} value={b.id}>{b.code}</option>)}
            </select>
            <input type="number" value={intSavingInr} onChange={(e) => setIntSavingInr(e.target.value)} placeholder="INR / yr" className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular" />
            <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg cursor-pointer">Log Upgrade</button>
          </form>
        )}
        <div className="grid md:grid-cols-2 gap-4">
          {interventions.map((i) => (
            <div key={i.id} className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-2">
              <div className="text-xs text-[#52635b] capitalize">{i.category} · {i.buildingId.toUpperCase()} · {i.status}</div>
              <h2 className="text-sm font-bold text-[#10201a]">{i.title}</h2>
              <div className="text-xs text-[#52635b]">{i.beforeMetric} → <strong className="text-[#10201a]">{i.afterMetric}</strong></div>
              <div className="pt-2 border-t border-[#edf2ee] flex justify-between text-xs font-mono-tabular">
                <span className="text-[#d99b26] font-semibold">₹{i.annualSavingInr.toLocaleString()} / yr</span>
                <span className="text-[#1b4d3a] font-semibold">{i.co2SavedKg.toLocaleString()} kg CO2e / yr</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (module === 'gamification' || module === 'achievements') {
    const levelInfo = computeLevel(ecoProgress.xp);
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#10201a]">
              {module === 'gamification' ? 'Campus Gamification' : 'Achievements & Leaderboard'}
            </h1>
            <p className="text-sm text-[#52635b]">Level {levelInfo.level} · {levelInfo.title} · {ecoProgress.xp} XP</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCertOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#e6ad3a] hover:bg-[#f0ba4b] text-[#10201a] border border-[#7d5a12] rounded-lg cursor-pointer"
            >
              <Trophy className="w-4 h-4" /> Monthly Green Certificate
            </button>
            <button
              type="button"
              onClick={() => openEcoHub('pledge')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1b4d3a] text-[#facc15] rounded-lg cursor-pointer"
            >
              <Award className="w-4 h-4" /> Open Eco Hub &amp; Certificate
            </button>
          </div>
          <GreenCertificateModal open={certOpen} onClose={() => setCertOpen(false)} />
        </div>
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
            <div className="text-xs text-[#52635b]">Hidden Eco Orbs</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#d99b26] mt-1">{ecoProgress.orbsFound.length} / 5</div>
          </div>
          <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
            <div className="text-xs text-[#52635b]">Buildings Explored</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#145b68] mt-1">{ecoProgress.visitedBuildings.length} / 13</div>
          </div>
          <div className="bg-white border border-[#d9e2dc] rounded-xl p-5">
            <div className="text-xs text-[#52635b]">Quiz Best Score</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#1b4d3a] mt-1">{ecoProgress.quizBestScore} / 3</div>
          </div>
        </div>
        <div className="grid lg:grid-cols-2 gap-5">
          {/* Cross-Device Eco-Drive Check-In Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSubmittingCheckin(true);
              void submitEcoCheckin({
                departmentCode: checkinDept,
                activityType: checkinActivity,
                note: checkinNote,
              }).finally(() => {
                setCheckinNote('');
                setSubmittingCheckin(false);
              });
            }}
            className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-4 text-xs"
          >
            <div>
              <h2 className="text-sm font-bold text-[#10201a]">Log Campus Eco-Drive Check-In</h2>
              <p className="text-xs text-[#52635b] mt-0.5">
                Syncs verified student/faculty check-ins directly to the shared Firestore department leaderboard.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3">
              <div>
                <label htmlFor="eco-dept-select" className="block font-semibold text-[#52635b] mb-1">
                  Department
                </label>
                <select
                  id="eco-dept-select"
                  value={checkinDept}
                  onChange={(e) => setCheckinDept(e.target.value as DepartmentCode)}
                  className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
                >
                  {departments.map((d) => (
                    <option key={d.code} value={d.code}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="eco-activity-select" className="block font-semibold text-[#52635b] mb-1">
                  Verified Eco Activity
                </label>
                <select
                  id="eco-activity-select"
                  value={checkinActivity}
                  onChange={(e) => setCheckinActivity(e.target.value as EcoCheckinActivity)}
                  className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
                >
                  <option value="bicycle_commute">Bicycle / Walk Commute (+25 pts)</option>
                  <option value="ev_commute">EV / BMTC Transit Commute (+20 pts)</option>
                  <option value="ewaste_drop">IT E-Waste Drop-Off (+35 pts)</option>
                  <option value="qr_audit_walk">QR Meter Audit Walk (+30 pts)</option>
                  <option value="lights_off_pledge">After-Hours Lab Shutdown (+15 pts)</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="eco-checkin-note" className="block font-semibold text-[#52635b] mb-1">
                Location / Verification Note (optional)
              </label>
              <input
                id="eco-checkin-note"
                type="text"
                value={checkinNote}
                onChange={(e) => setCheckinNote(e.target.value)}
                placeholder="e.g. Parked cycle at ADM stand or dropped old adapter at CPL"
                className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
              />
            </div>
            <button
              type="submit"
              disabled={submittingCheckin}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> {submittingCheckin ? 'Syncing Check-In...' : 'Log Check-In & Boost Department'}
            </button>
          </form>

          {/* Live Cross-Device Department Standings */}
          <div className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#10201a]">
                <Trophy className="w-4 h-4 text-[#d99b26]" /> Live Cross-Device Department Leaderboard
              </div>
              <span className="text-[11px] font-mono-tabular text-[#52635b]">
                {ecoCheckins.length} synced check-in(s)
              </span>
            </div>
            <div className="divide-y divide-[#edf2ee]">
              {departmentLeaderboard.map((d, idx) => (
                <div key={d.code} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <span className="font-semibold text-[#10201a]">
                      #{idx + 1} · {d.code} — {d.name}
                    </span>
                    <div className="text-[11px] text-[#52635b]">
                      {d.checkinCount} live check-in(s)
                    </div>
                  </div>
                  <span className="font-mono-tabular font-bold text-[#1b4d3a]">
                    {d.livePoints.toLocaleString()} pts
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (module === 'reports') {
    const monthlyWasteKg = Math.round(
      latestLogs.filter((l) => l.resource === 'waste').reduce((s, l) => s + l.value, 0)
    );
    return (
      <div className="space-y-8">
        <ComplianceEngineView
          coordinatorName={naacCoordinator}
          principalName={naacPrincipal}
          onCoordinatorChange={setNaacCoordinator}
          onPrincipalChange={setNaacPrincipal}
        />
        <SimpleReportPanel />
        <CompostEnergyGuide
          monthlyCampusWasteKg={monthlyWasteKg}
          assumptions={auditAssumptions}
          onUpdateAssumptions={updateAuditAssumptions}
        />
      </div>
    );
  }

  if (module === 'occupancy') {
    return (
      <div className="space-y-5">
        <h1 className="text-2xl font-bold text-[#10201a]">Occupancy Management</h1>
        {roleMode === 'manage' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!occLabel.trim()) return;
              addOccupancyPeriod({
                label: occLabel.trim(),
                dateRange: '2027-01-01 to 2027-04-30',
                activeStudents: Number(occStudents) || 0,
                activeStaff: Number(occStaff) || 0,
                operatingDays: 90,
                notes: 'Added via Occupancy Manager',
              });
              setOccLabel('');
            }}
            className="bg-white border border-[#d9e2dc] rounded-xl p-4 grid sm:grid-cols-4 gap-3"
          >
            <input type="text" required value={occLabel} onChange={(e) => setOccLabel(e.target.value)} placeholder="Period label" className="sm:col-span-2 px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg" />
            <input type="number" value={occStudents} onChange={(e) => setOccStudents(e.target.value)} placeholder="Students" className="px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular" />
            <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg cursor-pointer">Add Period</button>
          </form>
        )}
        <div className="space-y-3">
          {occupancyPeriods.map((p) => (
            <div key={p.id} className="bg-white border border-[#d9e2dc] rounded-xl p-4 flex flex-wrap justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#10201a]">{p.label}</h2>
                <p className="text-xs text-[#52635b] mt-0.5">{p.dateRange} · {p.notes}</p>
              </div>
              <div className="text-xs font-mono-tabular text-right text-[#10201a]">
                <div>{p.activeStudents.toLocaleString()} students</div>
                <div className="text-[#52635b]">{p.activeStaff} staff · {p.operatingDays} days</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (module === 'history') {
    return (
      <div className="space-y-5">
        <AuditTrailCard />
      </div>
    );
  }

  if (module === 'users') {
    const canManageCloudRoles = roleMode === 'manage';
    const safeCsv = (val: string) => {
      const s = String(val ?? '');
      const neutralized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return `"${neutralized.replace(/"/g, '""')}"`;
    };
    const filteredDirectory = directoryUsers.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      const q = userSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q) ||
        u.departmentCode.toLowerCase().includes(q)
      );
    });
    const adminCount = directoryUsers.filter((u) => u.role === 'admin').length;
    const viewerCount = directoryUsers.filter((u) => u.role === 'viewer').length;
    const studentCount = directoryUsers.filter((u) => u.role === 'student').length;

    const handleExportCsv = () => {
      const header = ['Name', 'UID', 'Email', 'Department', 'Role', 'Status'].join(',');
      const rows = filteredDirectory.map((u) =>
        [u.displayName, u.uid, u.email || '', u.departmentCode, u.role, u.status].map(safeCsv).join(',')
      );
      const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'earthlytics-role-directory.csv';
      link.click();
      URL.revokeObjectURL(url);
      showToast('Exported role directory CSV');
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#10201a]">Role Manager &amp; Faculty Access</h1>
            <p className="text-sm text-[#52635b] mt-0.5">
              Promote faculty reviewers, assign department auditors, compare role capabilities, and manage cloud admin allowlist permissions.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-[#d9e2dc] text-[#10201a] rounded-lg hover:border-[#1b4d3a] cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
            {!isAdminVerified && (
              <button
                type="button"
                onClick={() => setAccessModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#1b4d3a] text-[#facc15] rounded-lg hover:bg-[#143b2c] cursor-pointer whitespace-nowrap"
              >
                <ShieldCheck className="w-3.5 h-3.5" /> Sign in for Cloud Sync
              </button>
            )}
          </div>
        </div>

        {/* Account Verification & Role Breakdown Strip */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
            <div className="text-xs text-[#52635b]">Signed-In Account</div>
            <div className="text-sm font-bold text-[#10201a] mt-1 truncate">
              {user ? user.displayName || user.email : 'Guest Preview'}
            </div>
            <div className="text-[11px] mt-1 flex items-center justify-between gap-2">
              <span className={isAdminVerified ? 'font-bold text-[#1b4d3a]' : 'text-[#92400e] font-semibold'}>
                {isAdminVerified ? 'Cloud Admin Verified' : 'Local Session Only'}
              </span>
              {user && (
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(user.uid);
                    showToast('Copied your Firebase UID');
                  }}
                  className="font-mono-tabular text-[#1b4d3a] underline cursor-pointer"
                  title={user.uid}
                >
                  UID
                </button>
              )}
            </div>
          </div>
          <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
            <div className="text-xs text-[#52635b]">Admins (Manage)</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#1b4d3a] mt-1">
              {Math.max(adminAllowlist.length, adminCount)}
            </div>
            <div className="text-[11px] text-[#52635b] mt-1">
              {ROLE_CONFIG.manage.allowedModules.length} views · /admins allowlist
            </div>
          </div>
          <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
            <div className="text-xs text-[#52635b]">Faculty / Viewers</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#145b68] mt-1">{viewerCount}</div>
            <div className="text-[11px] text-[#52635b] mt-1">
              {ROLE_CONFIG.monitor.allowedModules.length} read-only views
            </div>
          </div>
          <div className="bg-white border border-[#d9e2dc] rounded-xl p-4">
            <div className="text-xs text-[#52635b]">Student Contributors</div>
            <div className="font-mono-tabular text-2xl font-bold text-[#b47a10] mt-1">{studentCount}</div>
            <div className="text-[11px] text-[#52635b] mt-1">
              {ROLE_CONFIG.explore.allowedModules.length} field &amp; eco views
            </div>
          </div>
        </div>

        {/* Cloud sync notice when previewing locally */}
        {!isAdminVerified && (
          <div className="bg-[#fef9e7] border border-[#e6ad3a]/60 rounded-xl p-4 text-xs text-[#4a3208]">
            <strong>Local Session Preview:</strong> Role updates made right now update this browser session only. To enforce cloud-wide permissions in Firestore (<span className="font-mono-tabular">/admins</span> and <span className="font-mono-tabular">/users</span>), sign in with a verified Admin account (sync status: <span className="font-mono-tabular capitalize">{cloudSyncStatus}</span>).
          </div>
        )}

        {/* Add / Grant Faculty Role Form */}
        {canManageCloudRoles && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!grantUid.trim() || !grantName.trim()) return;
              setSavingRole(true);
              void grantUserAccess({
                uid: grantUid,
                displayName: grantName,
                email: grantEmail || undefined,
                departmentCode: grantDept,
                role: grantRole,
              }).finally(() => {
                setSavingRole(false);
                setGrantUid('');
                setGrantName('');
                setGrantEmail('');
              });
            }}
            className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-3 text-xs"
          >
            <div>
              <h2 className="text-sm font-bold text-[#10201a]">Grant or Register Faculty / Student Access</h2>
              <p className="text-xs text-[#52635b] mt-0.5">
                Paste a campus member&apos;s Firebase UID (copied from their Access Portal card) to assign <span className="font-mono-tabular">admin</span>, <span className="font-mono-tabular">viewer</span>, or <span className="font-mono-tabular">student</span> permissions.
              </p>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label htmlFor="role-uid" className="block font-semibold text-[#52635b] mb-1">
                  User UID
                </label>
                <input
                  id="role-uid"
                  type="text"
                  required
                  value={grantUid}
                  onChange={(e) => setGrantUid(e.target.value)}
                  placeholder="Firebase UID"
                  className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular text-[#10201a]"
                />
              </div>
              <div>
                <label htmlFor="role-name" className="block font-semibold text-[#52635b] mb-1">
                  Full Name
                </label>
                <input
                  id="role-name"
                  type="text"
                  required
                  value={grantName}
                  onChange={(e) => setGrantName(e.target.value)}
                  placeholder="Dr. / Prof. Name"
                  className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
                />
              </div>
              <div>
                <label htmlFor="role-email" className="block font-semibold text-[#52635b] mb-1">
                  Email (optional)
                </label>
                <input
                  id="role-email"
                  type="email"
                  value={grantEmail}
                  onChange={(e) => setGrantEmail(e.target.value)}
                  placeholder="faculty@abbs.edu.in"
                  className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
                />
              </div>
              <div>
                <label htmlFor="role-dept" className="block font-semibold text-[#52635b] mb-1">
                  Department
                </label>
                <select
                  id="role-dept"
                  value={grantDept}
                  onChange={(e) => setGrantDept(e.target.value as DepartmentCode)}
                  className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
                >
                  {(['ENV', 'CSE', 'SCI', 'MEC', 'ADM', 'FAC'] as DepartmentCode[]).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="role-level" className="block font-semibold text-[#52635b] mb-1">
                  Access Role
                </label>
                <select
                  id="role-level"
                  value={grantRole}
                  onChange={(e) => setGrantRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
                >
                  <option value="admin">admin (Faculty Approver)</option>
                  <option value="viewer">viewer (Monitor)</option>
                  <option value="student">student (Field Logger)</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingRole}
                className="px-4 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg hover:bg-[#143b2c] disabled:opacity-50 cursor-pointer"
              >
                {savingRole ? 'Saving Role...' : 'Save Role Assignment'}
              </button>
            </div>
          </form>
        )}

        {/* Member Role Directory with Filter + Search */}
        <div className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#edf2ee] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-[#10201a] mr-2">Campus Directory</h2>
              {(['all', 'admin', 'viewer', 'student'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoleFilter(r)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md capitalize cursor-pointer ${
                    roleFilter === r
                      ? 'bg-[#1b4d3a] text-[#facc15]'
                      : 'bg-[#f6f8f5] text-[#52635b] hover:text-[#10201a]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <div className="relative min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[#7c8f85] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search name, email, dept..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
              />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#f6f8f5] border-b border-[#d9e2dc] text-[#52635b]">
                  <th className="py-3 px-4">Member</th>
                  <th className="py-3 px-4">UID / Email</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf2ee]">
                {filteredDirectory.map((u) => {
                  const isSelf = Boolean(user && u.uid === user.uid);
                  return (
                    <tr key={u.uid}>
                      <td className="py-3 px-4 font-semibold text-[#10201a]">
                        {u.displayName}
                        {isSelf && <span className="ml-1.5 text-[10px] font-bold text-[#1b4d3a]">(You)</span>}
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-[#52635b]">
                        {u.email || u.uid}
                      </td>
                      <td className="py-3 px-4 text-[#52635b]">{u.departmentCode}</td>
                      <td className="py-3 px-4">
                        {canManageCloudRoles && !isSelf ? (
                          <select
                            aria-label={`Role for ${u.displayName}`}
                            value={u.role}
                            onChange={(e) => void updateDirectoryUserRole(u.uid, e.target.value as UserRole)}
                            className="px-2 py-1 bg-[#f6f8f5] border border-[#d9e2dc] rounded text-[#10201a]"
                          >
                            <option value="student">student</option>
                            <option value="viewer">viewer</option>
                            <option value="admin">admin</option>
                          </select>
                        ) : (
                          <span className="capitalize font-semibold text-[#10201a]">
                            {u.role}
                            {isSelf ? ' (protected)' : ''}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-[#1b4d3a]">{u.status}</td>
                    </tr>
                  );
                })}
                {filteredDirectory.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#52635b]">
                      No members match your current filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Inline Role Capability Matrix */}
        <div className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-[#edf2ee]">
            <h2 className="text-sm font-bold text-[#10201a]">Permission Matrix (Admin vs Viewer vs Student)</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#f6f8f5] border-b border-[#d9e2dc] text-[#52635b]">
                  <th className="py-2.5 px-4">Capability</th>
                  <th className="py-2.5 px-4 text-center text-[#1b4d3a]">Admin ({ROLE_CONFIG.manage.allowedModules.length} views)</th>
                  <th className="py-2.5 px-4 text-center text-[#145b68]">Viewer ({ROLE_CONFIG.monitor.allowedModules.length} views)</th>
                  <th className="py-2.5 px-4 text-center text-[#b47a10]">Student ({ROLE_CONFIG.explore.allowedModules.length} views)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf2ee]">
                {PERMISSION_MATRIX_ROWS.map((row) => {
                  const cell = (mode: RoleMode) => {
                    const ok = row.alwaysAllowed ? true : row.key ? ROLE_CONFIG[mode][row.key] : false;
                    return ok ? (
                      <Check className="w-4 h-4 text-[#15803d] mx-auto" aria-label="Allowed" />
                    ) : (
                      <Minus className="w-4 h-4 text-[#cbd5e1] mx-auto" aria-label="Restricted" />
                    );
                  };
                  return (
                    <tr key={row.label}>
                      <td className="py-2.5 px-4 text-[#10201a]">{row.label}</td>
                      <td className="py-2.5 px-4 text-center">{cell('manage')}</td>
                      <td className="py-2.5 px-4 text-center">{cell('monitor')}</td>
                      <td className="py-2.5 px-4 text-center">{cell('explore')}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (module === 'departments') {
    return (
      <div className="space-y-5">
        <h1 className="text-2xl font-bold text-[#10201a]">Department Management</h1>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {departments.map((d) => (
            <div key={d.code} className="bg-white border border-[#d9e2dc] rounded-xl p-5 space-y-2">
              <div className="text-xs font-mono-tabular font-bold text-[#1b4d3a]">{d.code}</div>
              <h2 className="text-sm font-bold text-[#10201a]">{d.name}</h2>
              <p className="text-xs text-[#52635b]">{d.head} · {d.membersCount} members</p>
              <p className="text-xs text-[#10201a] pt-2 border-t border-[#edf2ee]">{d.focusArea}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (module === 'notifications') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-[#10201a]">Notifications</h1>
          <button
            type="button"
            onClick={markAllNotificationsRead}
            className="text-xs font-semibold px-3 py-1.5 bg-white border border-[#d9e2dc] rounded-lg cursor-pointer"
          >
            Mark all read
          </button>
        </div>
        <div className="space-y-3">
          {notifications.map((n) => (
            <div key={n.id} className={`bg-white border rounded-xl p-4 flex justify-between gap-4 ${n.read ? 'border-[#d9e2dc] opacity-75' : 'border-[#1b4d3a]'}`}>
              <div>
                <h2 className="text-sm font-bold text-[#10201a]">{n.title}</h2>
                <p className="text-xs text-[#52635b] mt-1">{n.body}</p>
                <span className="text-[11px] font-mono-tabular text-[#52635b]">{n.createdAt}</span>
              </div>
              {!n.read && (
                <button type="button" onClick={() => markNotificationRead(n.id)} className="text-xs text-[#1b4d3a] font-semibold shrink-0 cursor-pointer">
                  <CheckCircle2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (module === 'settings') {
    const monthlyKwh = latestLogs
      .filter((l) => l.resource === 'electricity')
      .reduce((s, l) => s + l.value, 0);
    const settingsBill = computeBescomMonthlyBill({
      monthlyKwh: monthlyKwh || 140000,
      assumptions: auditAssumptions,
    });
    return (
      <div className="space-y-5 max-w-2xl">
        <h1 className="text-2xl font-bold text-[#10201a]">Platform &amp; BESCOM Tariff Settings</h1>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateSettings(settingsDraft);
            updateAuditAssumptions({
              electricityTariffInr: settingsDraft.electricityTariffInr,
              waterTariffInr: settingsDraft.waterTariffInr,
              gridEmissionFactorKgPerKwh: settingsDraft.gridEmissionFactorKgPerKwh,
            });
          }}
          className="bg-white border border-[#d9e2dc] rounded-xl p-6 space-y-4"
        >
          <div>
            <label htmlFor="settings-campus-name" className="block text-xs font-semibold text-[#52635b] mb-1">
              Campus Name
            </label>
            <input
              id="settings-campus-name"
              type="text"
              value={settingsDraft.campusName}
              onChange={(e) => setSettingsDraft({ ...settingsDraft, campusName: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="settings-bescom" className="block text-xs font-semibold text-[#52635b] mb-1">
                BESCOM Tariff Category
              </label>
              <select
                id="settings-bescom"
                value={auditAssumptions.tariffCategory || 'ht2b_institutional'}
                onChange={(e) => {
                  const cat = e.target.value as BescomTariffCategory;
                  const nextAssump = { ...auditAssumptions, tariffCategory: cat };
                  updateAuditAssumptions(nextAssump);
                  if (cat !== 'custom_flat') {
                    const b = computeBescomMonthlyBill({
                      monthlyKwh: monthlyKwh || 140000,
                      assumptions: nextAssump,
                    });
                    setSettingsDraft((prev) => ({
                      ...prev,
                      electricityTariffInr: b.effectiveRateInrPerKwh,
                    }));
                    updateAuditAssumptions({ electricityTariffInr: b.effectiveRateInrPerKwh });
                  }
                }}
                className="w-full px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
              >
                {Object.values(BESCOM_TARIFF_CATALOG).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="settings-cea-preset" className="block text-xs font-semibold text-[#52635b] mb-1">
                CEA India Grid Factor Preset
              </label>
              <select
                id="settings-cea-preset"
                value={auditAssumptions.ceaPresetId || 'cea_v21_national'}
                onChange={(e) => {
                  const presetId = e.target.value as CeaGridPresetId;
                  const preset = CEA_GRID_PRESETS.find((p) => p.id === presetId);
                  updateAuditAssumptions({
                    ceaPresetId: presetId,
                    ...(presetId !== 'custom' && preset
                      ? { gridEmissionFactorKgPerKwh: preset.factorKgPerKwh }
                      : {}),
                  });
                  if (presetId !== 'custom' && preset) {
                    setSettingsDraft((prev) => ({
                      ...prev,
                      gridEmissionFactorKgPerKwh: preset.factorKgPerKwh,
                    }));
                  }
                }}
                className="w-full px-3 py-2 text-xs bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg text-[#10201a]"
              >
                {CEA_GRID_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#52635b] mb-1">Electricity (INR/kWh)</label>
              <input type="number" step="0.1" value={settingsDraft.electricityTariffInr} onChange={(e) => setSettingsDraft({ ...settingsDraft, electricityTariffInr: Number(e.target.value) })} className="w-full px-3 py-2 text-sm bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#52635b] mb-1">Water (INR/kL)</label>
              <input type="number" step="1" value={settingsDraft.waterTariffInr} onChange={(e) => setSettingsDraft({ ...settingsDraft, waterTariffInr: Number(e.target.value) })} className="w-full px-3 py-2 text-sm bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#52635b] mb-1">
                CO₂ Factor (kg/kWh){' '}
                <a
                  href={GOV_REFERENCE_MAP.cea.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline text-[#1b4d3a] font-normal"
                >
                  CEA v21.0
                </a>
              </label>
              <input type="number" step="0.001" value={settingsDraft.gridEmissionFactorKgPerKwh} onChange={(e) => setSettingsDraft({ ...settingsDraft, gridEmissionFactorKgPerKwh: Number(e.target.value) })} className="w-full px-3 py-2 text-sm bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg font-mono-tabular" />
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#f6f8f5] border border-[#d9e2dc] text-xs flex flex-wrap items-center justify-between gap-2">
            <span className="text-[#52635b]">
              Active BESCOM Monthly Model ({monthlyKwh.toLocaleString()} kWh):
            </span>
            <span className="font-mono-tabular font-bold text-[#10201a]">
              ₹{settingsBill.totalBillInr.toLocaleString()} · ₹{settingsBill.effectiveRateInrPerKwh}/kWh
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button type="submit" className="px-4 py-2 text-xs font-semibold bg-[#1b4d3a] text-white rounded-lg cursor-pointer">Save Settings</button>
            <button type="button" onClick={resetDemoState} className="px-4 py-2 text-xs font-semibold text-[#a63d32] border border-[#d9e2dc] rounded-lg cursor-pointer">Restore Baseline Demo Data</button>
          </div>
        </form>
        <BackupRestoreCard />
        <AuditTrailCard />
      </div>
    );
  }

  // Guidebook / Knowledge Base
  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-[#10201a]">Earthlytics Knowledge Base &amp; Official Sources</h1>
        <p className="text-sm text-[#52635b] mt-1">
          Verified Indian government databases, standards, and formulas behind every calculation in Earthlytics.
        </p>
      </div>

      {/* Official Government Reference Registry */}
      <div className="bg-white border border-[#d9e2dc] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#edf2ee]">
          <h2 className="font-bold text-base text-[#10201a]">Official Government Websites &amp; Baselines</h2>
          <p className="text-xs text-[#52635b] mt-0.5">
            Click any agency link to open the official government portal directly in a new tab.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#f6f8f5] border-b border-[#d9e2dc] text-[#52635b]">
                <th className="py-3 px-4">Agency &amp; Ministry</th>
                <th className="py-3 px-4">Reference / Rule</th>
                <th className="py-3 px-4">Key Factor / Norm</th>
                <th className="py-3 px-4 text-right">Official Link</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf2ee]">
              {GOV_REFERENCE_SOURCES.map((src) => (
                <tr key={src.id} className="hover:bg-[#f6f8f5]/60">
                  <td className="py-3 px-4 align-top">
                    <div className="font-bold text-[#10201a]">{src.shortName}</div>
                    <div className="text-[11px] text-[#52635b] mt-0.5">{src.ministry}</div>
                  </td>
                  <td className="py-3 px-4 align-top">
                    <div className="font-medium text-[#10201a]">{src.title}</div>
                    <div className="text-[11px] text-[#52635b] mt-0.5">{src.usedFor}</div>
                  </td>
                  <td className="py-3 px-4 align-top font-mono-tabular font-semibold text-[#1b4d3a] whitespace-nowrap">
                    {src.keyBenchmark}
                  </td>
                  <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] text-[#10201a]"
                    >
                      Visit Site <ExternalLink className="w-3 h-3 text-[#1b4d3a]" />
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Plain-English Calculation Formulas */}
      <div className="bg-white border border-[#d9e2dc] rounded-xl p-6 space-y-4 text-sm text-[#10201a] leading-relaxed">
        <section>
          <h2 className="font-bold text-base mb-2">1. Formulas Used in Calculations</h2>
          <div className="space-y-2 text-xs text-[#52635b]">
            <p>
              <strong className="text-[#10201a]">Grid Carbon Emissions (CEA v21.0):</strong>{' '}
              <span className="font-mono-tabular text-[#10201a]">Electricity (kWh) × 0.710 kg CO₂/kWh</span> (FY 2024–25 weighted average incl. renewables).
            </p>
            <p>
              <strong className="text-[#10201a]">Energy Performance Index (BEE):</strong>{' '}
              <span className="font-mono-tabular text-[#10201a]">Electricity (kWh) ÷ Floor Area (m²)</span> — annualized as kWh/m²/year for fair comparison.
            </p>
            <p>
              <strong className="text-[#10201a]">Daily Water Benchmark (CPHEEO / IS 1172):</strong>{' '}
              <span className="font-mono-tabular text-[#10201a]">(Monthly Water kL × 1,000) ÷ (Occupants × 30 days)</span> compared against 135 LPCD (hostel) or 45 LPCD (day college).
            </p>
            <p>
              <strong className="text-[#10201a]">Solid Waste Compliance (CPCB SWM Rules 2026):</strong>{' '}
              Tracks 4-stream segregation (wet, dry, sanitary, special care) and Bulk Waste Generator thresholds (≥ 100 kg/day, ≥ 20,000 m², or ≥ 40,000 L/day water).
            </p>
            <p>
              <strong className="text-[#10201a]">Bio &amp; Vermi-Compost Energy Equivalent (Illustrative):</strong>{' '}
              Combines avoided diesel haulage (0.08 kWh/kg), avoided synthetic fertilizer manufacturing energy (1.15 kWh/kg, calibrated conservatively against Indian urea LCA of 9–14 kWh-eq/kg), reduced water-pump runtime (0.12 kWh/kg), and optional biogas (0.18 kWh/kg).
            </p>
          </div>
        </section>

        <section className="pt-3 border-t border-[#edf2ee]">
          <h2 className="font-bold text-base mb-1">2. Campus Scope &amp; Data Labels</h2>
          <p className="text-xs text-[#52635b] leading-relaxed">
            Earthlytics tracks Acharya Bangalore B-School (ABBS), Andrahalli Main Road, Off Magadi Road, Bengaluru. Ten campus and residential buildings (ADM, ARY, CHN, CPL, LIB, BMR, CAF, RAT, SPT, HST) include 6 months of illustrative baseline demo readings. The Hostel Zone (HST) is marked as a near-campus residential reference. The 3 green-lawn kiosks (ENK, WTK, WSK) are clearly labeled as proposed concept stations — not verified installed campus hardware.
          </p>
        </section>

        <section className="pt-3 border-t border-[#edf2ee]">
          <h2 className="font-bold text-base mb-1">3. Role-Based Access Modes</h2>
          <p className="text-xs text-[#52635b] leading-relaxed">
            <strong>Manage Mode (Admin):</strong> Inline building edits, manual audit logging, CSV/Excel bulk imports, task updates, and anomaly triage. Cloud writes require Google Sign-In with an allowlisted UID in Firestore <span className="font-mono-tabular">/admins</span>.
            <br />
            <strong>Monitor Mode (Faculty / Viewer):</strong> Read-only access to live charts, verified indicators, normalized metrics, and PDF/Excel report downloads.
            <br />
            <strong>Explore Mode (Student / Guest):</strong> Playable 16-bit campus map, guide NPCs, scavenger orbs, Eco Quiz, Avatar customizer, Pledge Wall, and EcoMind AI Q&amp;A.
          </p>
        </section>
      </div>
    </div>
  );
}
