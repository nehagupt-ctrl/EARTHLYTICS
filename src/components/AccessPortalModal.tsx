import { useState } from 'react';
import {
  BadgeCheck,
  Check,
  Compass,
  Copy,
  Eye,
  Languages,
  Lock,
  LogOut,
  Minus,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useEarthlytics } from '../context/EarthlyticsContext';
import { setAppLanguage, SUPPORTED_LANGUAGES, type SupportedLanguage } from '../i18n';
import {
  ALL_PLATFORM_MODULES,
  PERMISSION_MATRIX_ROWS,
  ROLE_CONFIG,
} from '../lib/rolePermissions';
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
    signInWithGoogle,
    signOutUser,
    authError,
    clearAuthError,
    navigateToModule,
    showToast,
    themeMode,
    setThemeMode,
  } = useEarthlytics();

  const [showMatrix, setShowMatrix] = useState(true);
  const { t, i18n } = useTranslation();
  const currentLang: SupportedLanguage =
    i18n.language === 'kn' || i18n.language === 'hi' ? i18n.language : 'en';

  if (!accessModalOpen) return null;

  const modes: Array<{
    id: RoleMode;
    icon: typeof ShieldCheck;
    activeClass: string;
    iconClass: string;
    launchLabel: string;
  }> = [
    {
      id: 'manage',
      icon: ShieldCheck,
      activeClass: 'bg-[#eef6f1] border-[#1b4d3a]',
      iconClass: 'text-[#1b4d3a]',
      launchLabel: 'Enter Admin Command Center',
    },
    {
      id: 'monitor',
      icon: Eye,
      activeClass: 'bg-[#edf6f9] border-[#145b68]',
      iconClass: 'text-[#145b68]',
      launchLabel: 'Open Viewer Oversight Brief',
    },
    {
      id: 'explore',
      icon: Compass,
      activeClass: 'bg-[#fdf8ea] border-[#d99b26]',
      iconClass: 'text-[#b47a10]',
      launchLabel: 'Open Student Action Hub',
    },
  ];

  const activeMeta = modes.find((m) => m.id === roleMode) || modes[2];
  const cloudBadgeLabel = !user
    ? t('portal.localSandbox')
    : isAdminVerified
      ? t('portal.cloudAdmin')
      : userRole === 'viewer'
        ? t('portal.cloudViewer')
        : t('portal.cloudStudent');

  const totalModules = ALL_PLATFORM_MODULES.length;

  return (
    <EarthPopupFrame
      kicker={t('portal.kicker')}
      title={t('portal.title')}
      subtitle={t('portal.subtitle')}
      icon={<ShieldCheck className="w-5 h-5" />}
      onClose={() => setAccessModalOpen(false)}
      closeLabel={t('portal.closeLabel')}
      maxWidthClass="max-w-2xl"
      bodyClassName="p-5 sm:p-6 space-y-5 max-h-[82vh] overflow-y-auto"
    >
      {/* Appearance (Light / Dark Mode) */}
      <div className="bg-[#f6f8f5] border border-[#d9e2dc] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-bold text-[#10201a]">{t('portal.appearanceTitle')}</div>
          <div className="text-[11px] text-[#52635b]">
            {t('portal.appearanceSub')}
          </div>
        </div>
        <div className="inline-flex items-center p-1 rounded-lg bg-white border border-[#d9e2dc] gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setThemeMode('light')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
              themeMode === 'light'
                ? 'bg-[#1b4d3a] text-[#facc15]'
                : 'text-[#52635b] hover:text-[#10201a]'
            }`}
          >
            <Sun className="w-3.5 h-3.5" /> {t('portal.light')}
          </button>
          <button
            type="button"
            onClick={() => setThemeMode('dark')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
              themeMode === 'dark'
                ? 'bg-[#1b4d3a] text-[#facc15]'
                : 'text-[#52635b] hover:text-[#10201a]'
            }`}
          >
            <Moon className="w-3.5 h-3.5" /> {t('portal.dark')}
          </button>
        </div>
      </div>

      {/* Language Selector */}
      <div className="bg-[#f6f8f5] border border-[#d9e2dc] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Languages className="w-4 h-4 text-[#1b4d3a] mt-0.5 shrink-0" />
          <div>
            <div className="text-xs font-bold text-[#10201a]">{t('portal.languageTitle')}</div>
            <div className="text-[11px] text-[#52635b]">{t('portal.languageSub')}</div>
          </div>
        </div>
        <div className="inline-flex items-center p-1 rounded-lg bg-white border border-[#d9e2dc] gap-1 shrink-0">
          {SUPPORTED_LANGUAGES.map((lang) => (
            <button
              key={lang.code}
              type="button"
              onClick={() => setAppLanguage(lang.code)}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                currentLang === lang.code
                  ? 'bg-[#1b4d3a] text-[#facc15]'
                  : 'text-[#52635b] hover:text-[#10201a]'
              }`}
            >
              {lang.nativeLabel}
            </button>
          ))}
        </div>
      </div>

      {/* Firebase Auth & Cloud Verification Status */}
      <div className="bg-[#f6f8f5] border border-[#d9e2dc] rounded-xl p-4">
        {user ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-[#10201a] truncate">
                  {user.displayName || 'ABBS Account'}
                </span>
                <span
                  className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-wide ${
                    isAdminVerified
                      ? 'bg-[#1b4d3a] text-[#facc15]'
                      : 'bg-white border border-[#d9e2dc] text-[#52635b]'
                  }`}
                >
                  {isAdminVerified ? <BadgeCheck className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                  {cloudBadgeLabel}
                </span>
              </div>
              <div className="text-xs text-[#52635b] truncate">{user.email}</div>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(user.uid);
                  showToast(t('portal.copiedUid'));
                }}
                className="inline-flex items-center gap-1 text-[11px] font-mono-tabular text-[#1b4d3a] hover:underline cursor-pointer"
                title={user.uid}
              >
                <Copy className="w-3 h-3" />
                {t('portal.copyUid')}: {user.uid.slice(0, 16)}...
              </button>
            </div>
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#a63d32] bg-white border border-[#d9e2dc] rounded-lg hover:bg-[#fee2e2]/40 shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              {t('portal.signOut')}
            </button>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-[#10201a]">{t('portal.signInTitle')}</span>
                <span className="text-[10px] font-bold uppercase tracking-wide text-[#52635b] bg-white border border-[#d9e2dc] px-2 py-0.5 rounded">
                  {t('portal.localSandbox')}
                </span>
              </div>
              <div className="text-xs text-[#52635b] mt-0.5">
                Connect your campus account to sync roles, proof photos, and cloud-verified audit logs.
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

      {/* First-Admin Setup Checklist */}
      {user && !isAdminVerified && (
        <div className="bg-[#fdf8ea] border border-[#e6ad3a]/60 rounded-xl p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-[#4a3208]">
              First-Admin Cloud Setup Checklist
            </div>
            <span className="text-[10px] font-bold uppercase tracking-wide text-[#92400e] bg-white/80 border border-[#e6ad3a]/50 px-2 py-0.5 rounded">
              Server-Verified Only
            </span>
          </div>
          <ol className="text-[11px] text-[#5c4314] space-y-1 list-decimal list-inside leading-relaxed">
            <li>Open your Firebase Console &rarr; Firestore Database &rarr; <span className="font-mono-tabular font-semibold">admins</span> collection.</li>
            <li>
              Add a document using your UID:{' '}
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(user.uid);
                  showToast('Copied your Firebase UID');
                }}
                className="font-mono-tabular font-bold underline cursor-pointer"
              >
                {user.uid.slice(0, 18)}... (Copy)
              </button>
            </li>
            <li>Deploy the updated <span className="font-mono-tabular font-semibold">firestore.rules</span> and <span className="font-mono-tabular font-semibold">storage.rules</span> files, then refresh this page.</li>
          </ol>
          <p className="text-[10px] text-[#78581d]">
            Client-side email bypasses are disabled so only accounts listed in <span className="font-mono-tabular">/admins</span> can modify shared campus records.
          </p>
        </div>
      )}

      {/* Role Mode Switcher */}
      <div>
        <div className="flex items-center justify-between mb-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#52635b]">
            Active Workspace Role
          </h3>
          <span className="text-[11px] text-[#52635b]">
            Sidebar, commands &amp; action buttons adapt instantly
          </span>
        </div>
        <div className="space-y-2.5">
          {modes.map((m) => {
            const Icon = m.icon;
            const cfg = ROLE_CONFIG[m.id];
            const active = roleMode === m.id;
            const isVerifiedCloud = m.id === 'manage' && isAdminVerified;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setRoleMode(m.id)}
                className={`w-full text-left flex items-start gap-3 p-3.5 rounded-xl border transition-colors cursor-pointer ${
                  active ? m.activeClass : 'bg-white border-[#d9e2dc] hover:border-[#1b4d3a]/50'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${cfg.accentBg} ${cfg.accentText}`}
                >
                  <Icon className="w-4.5 h-4.5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#10201a]">{cfg.title}</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular text-[11px] font-semibold text-[#52635b]">
                        {cfg.allowedModules.length}/{totalModules} views
                      </span>
                      {active && (
                        <span className="text-[11px] font-bold text-[#1b4d3a] bg-white border border-[#1b4d3a]/30 px-2 py-0.5 rounded">
                          Active
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-[#52635b] mt-0.5 leading-relaxed">{cfg.summary}</p>
                  {m.id === 'manage' && (
                    <div className="mt-1.5 text-[11px] font-semibold">
                      {isVerifiedCloud ? (
                        <span className="text-[#1b4d3a]">
                          Cloud Firestore admin writes enabled for your account.
                        </span>
                      ) : (
                        <span className="text-[#92400e]">
                          Preview only in this browser — cloud writes still require a verified /admins UID.
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Expandable Permission Matrix */}
      <div className="border border-[#d9e2dc] rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowMatrix((prev) => !prev)}
          className="w-full px-4 py-2.5 bg-[#f6f8f5] flex items-center justify-between text-xs font-bold text-[#10201a] cursor-pointer"
        >
          <span>Role Permissions Comparison</span>
          <span className="text-[#1b4d3a]">{showMatrix ? 'Hide' : 'Show'}</span>
        </button>
        {showMatrix && (
          <div className="overflow-x-auto bg-white">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#edf2ee] text-[#52635b]">
                  <th className="py-2.5 px-4 font-semibold">Capability</th>
                  <th className="py-2.5 px-3 text-center font-bold text-[#1b4d3a]">Admin</th>
                  <th className="py-2.5 px-3 text-center font-bold text-[#145b68]">Viewer</th>
                  <th className="py-2.5 px-3 text-center font-bold text-[#b47a10]">Student</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf2ee]">
                {PERMISSION_MATRIX_ROWS.map((row) => {
                  const renderCell = (mode: RoleMode) => {
                    const allowed = row.alwaysAllowed ? true : row.key ? ROLE_CONFIG[mode][row.key] : false;
                    return allowed ? (
                      <Check className="w-4 h-4 text-[#15803d] mx-auto" aria-label="Allowed" />
                    ) : (
                      <Minus className="w-4 h-4 text-[#cbd5e1] mx-auto" aria-label="Restricted" />
                    );
                  };
                  return (
                    <tr key={row.label}>
                      <td className="py-2 px-4 text-[#10201a]">{row.label}</td>
                      <td className="py-2 px-3 text-center">{renderCell('manage')}</td>
                      <td className="py-2 px-3 text-center">{renderCell('monitor')}</td>
                      <td className="py-2 px-3 text-center">{renderCell('explore')}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Role-Specific Footer Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#d9e2dc]">
        <button
          type="button"
          onClick={() => {
            setAccessModalOpen(false);
            navigateToModule('public_scorecard');
          }}
          className="px-3.5 py-2 text-xs font-semibold text-[#1b4d3a] bg-[#f1f7f3] border border-[#1b4d3a]/25 rounded-lg hover:border-[#1b4d3a] cursor-pointer"
        >
          Public Scorecard
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setAccessModalOpen(false);
              navigateToModule('overview');
            }}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#1b4d3a] rounded-lg hover:bg-[#143b2c] cursor-pointer"
          >
            {activeMeta.launchLabel}
          </button>
          <button
            type="button"
            onClick={() => setAccessModalOpen(false)}
            className="px-3.5 py-2 text-xs font-semibold text-[#10201a] bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </EarthPopupFrame>
  );
}

