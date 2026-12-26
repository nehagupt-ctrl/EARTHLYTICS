import { Check, Compass, Eye, Lock, LogOut, ShieldCheck } from 'lucide-react';
import { useEarthlytics } from '../context/EarthlyticsContext';
import { canAccessModule, ROLE_CONFIG } from '../lib/rolePermissions';
import { EarthPopupFrame } from './EarthPopupFrame';
import type { RoleMode } from '../types/earthlytics';

export function AccessPortalModal() {
  const {
    accessModalOpen,
    setAccessModalOpen,
    user,
    userRole,
    isAdminVerified,
    roleMode,
    setRoleMode,
    activeModule,
    setActiveModule,
    signInWithGoogle,
    signOutUser,
    authError,
    clearAuthError,
    navigateToModule,
    fieldReadings,
    changeRecords,
    ecoProgress,
  } = useEarthlytics();

  if (!accessModalOpen) return null;

  const pendingApprovals =
    fieldReadings.filter((r) => r.approvalStatus === 'pending').length +
    changeRecords.filter((c) => (c.approvalStatus ?? 'approved') === 'pending').length;

  const modes: Array<{
    id: RoleMode;
    icon: typeof ShieldCheck;
    iconColor: string;
    stat: string;
  }> = [
    {
      id: 'manage',
      icon: ShieldCheck,
      iconColor: 'text-[#1b4d3a]',
      stat: pendingApprovals > 0 ? `${pendingApprovals} pending review` : `${ROLE_CONFIG.manage.allowedModules.length} modules`,
    },
    {
      id: 'monitor',
      icon: Eye,
      iconColor: 'text-[#145b68]',
      stat: `${ROLE_CONFIG.monitor.allowedModules.length} read-only views`,
    },
    {
      id: 'explore',
      icon: Compass,
      iconColor: 'text-[#d99b26]',
      stat: `${ecoProgress.xp} XP · ${ecoProgress.streakDays}d streak`,
    },
  ];

  const handleSelectRole = (nextMode: RoleMode) => {
    setRoleMode(nextMode);
    if (!canAccessModule(nextMode, activeModule)) {
      setActiveModule('overview');
    }
  };

  const matrixRows: Array<{ label: string; manage: boolean; monitor: boolean; explore: boolean }> = [
    { label: 'View analytics, 3D Twin & Impact Studio', manage: true, monitor: true, explore: true },
    { label: 'Submit QR field meter readings', manage: true, monitor: false, explore: true },
    { label: 'Approve & publish pending submissions', manage: true, monitor: false, explore: false },
    { label: 'Bill Scanner OCR & Bulk CSV/Excel import', manage: true, monitor: false, explore: false },
    { label: 'Export PDF / Excel audit reports', manage: true, monitor: true, explore: false },
    { label: 'Manage users, roles & campus settings', manage: true, monitor: false, explore: false },
  ];

  return (
    <EarthPopupFrame
      kicker="ROLE & PERMISSIONS"
      title="Earthlytics Access Portal"
      subtitle="Switch workspace persona to experience real role-based permissions"
      icon={<ShieldCheck className="w-5 h-5" />}
      onClose={() => setAccessModalOpen(false)}
      closeLabel="Close Access Portal"
      maxWidthClass="max-w-2xl"
      bodyClassName="p-5 sm:p-6 space-y-5"
    >
      {/* Firebase Auth Status */}
      <div className="bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg p-4">
        {user ? (
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-sm font-bold text-[#10201a] truncate">
                {user.displayName || 'ABBS Account'}
              </div>
              <div className="text-xs text-[#52635b] truncate">
                {user.email} · Verified role: {userRole}
                {isAdminVerified ? ' (Cloud Admin Verified)' : ' (Local Role Preview)'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#a63d32] bg-white border border-[#d9e2dc] rounded-lg hover:bg-[#fee2e2]/40 shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-sm font-bold text-[#10201a]">Sign in with Google</div>
              <div className="text-xs text-[#52635b]">
                Connect your account to save submissions and sync verified Admin approvals to Firestore.
              </div>
            </div>
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#1b4d3a] rounded-lg hover:bg-[#143b2c] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Continue with Google
            </button>
          </div>
        )}
        {authError && (
          <div className="mt-3 flex items-center justify-between gap-2 text-xs text-[#a63d32] bg-[#fee2e2] px-3 py-2 rounded">
            <span>{authError}</span>
            <button type="button" onClick={clearAuthError} className="font-bold cursor-pointer">
              Dismiss
            </button>
          </div>
        )}
      </div>

      {/* Role Switcher Cards */}
      <div>
        <h3 className="text-xs font-semibold text-[#52635b] mb-2.5">Choose Active Workspace Persona</h3>
        <div className="space-y-2.5">
          {modes.map((m) => {
            const cfg = ROLE_CONFIG[m.id];
            const Icon = m.icon;
            const active = roleMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => handleSelectRole(m.id)}
                className={`w-full text-left flex items-start gap-3 p-3.5 rounded-lg border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#e8efe9] border-[#1b4d3a]'
                    : 'bg-white border-[#d9e2dc] hover:border-[#1b4d3a]/60'
                }`}
              >
                <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${m.iconColor}`} />
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#10201a]">{cfg.title}</span>
                    <span className="text-[11px] font-mono-tabular font-semibold text-[#1b4d3a]">
                      {active ? `Active · ${m.stat}` : m.stat}
                    </span>
                  </div>
                  <p className="text-xs text-[#52635b] mt-0.5">{cfg.summary}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Permission Comparison Matrix */}
      <div className="rounded-lg border border-[#d9e2dc] bg-white overflow-hidden">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-[#f6f8f5] border-b border-[#d9e2dc] text-[#52635b]">
              <th className="py-2 px-3 text-left font-semibold">Capability</th>
              <th className={`py-2 px-2 text-center font-semibold ${roleMode === 'manage' ? 'text-[#1b4d3a]' : ''}`}>
                Admin
              </th>
              <th className={`py-2 px-2 text-center font-semibold ${roleMode === 'monitor' ? 'text-[#145b68]' : ''}`}>
                Viewer
              </th>
              <th className={`py-2 px-2 text-center font-semibold ${roleMode === 'explore' ? 'text-[#b45309]' : ''}`}>
                Student
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#edf2ee]">
            {matrixRows.map((row) => (
              <tr key={row.label}>
                <td className="py-2 px-3 text-[#10201a]">{row.label}</td>
                {(['manage', 'monitor', 'explore'] as const).map((col) => (
                  <td key={col} className="py-2 px-2 text-center">
                    {row[col] ? (
                      <Check className="w-3.5 h-3.5 inline text-[#15803d]" aria-label="Allowed" />
                    ) : (
                      <Lock className="w-3 h-3 inline text-[#9db0a5]" aria-label="Restricted" />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#d9e2dc]">
        <button
          type="button"
          onClick={() => {
            setAccessModalOpen(false);
            navigateToModule('general_campus');
          }}
          className="text-xs font-semibold text-[#145b68] hover:underline cursor-pointer"
        >
          Open Standalone Any Campus Suite →
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setAccessModalOpen(false);
              navigateToModule('overview');
            }}
            className="px-4 py-2 text-xs font-semibold text-[#10201a] bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] cursor-pointer"
          >
            Open Dashboard
          </button>
          <button
            type="button"
            onClick={() => setAccessModalOpen(false)}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#1b4d3a] rounded-lg hover:bg-[#143b2c] cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </EarthPopupFrame>
  );
}
