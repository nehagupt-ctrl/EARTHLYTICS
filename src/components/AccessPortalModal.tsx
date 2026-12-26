import { Eye, Compass, ShieldCheck, LogOut, X } from 'lucide-react';
import { useEarthlytics } from '../context/EarthlyticsContext';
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
  } = useEarthlytics();

  if (!accessModalOpen) return null;

  const modes: Array<{
    id: RoleMode;
    title: string;
    subtitle: string;
    icon: typeof ShieldCheck;
    accent: string;
  }> = [
    {
      id: 'manage',
      title: 'Admin · Manage Mode',
      subtitle: 'Edit buildings, log audits, upload CSV/Excel, manage tasks, anomalies & history.',
      icon: ShieldCheck,
      accent: 'text-[#1b4d3a]',
    },
    {
      id: 'monitor',
      title: 'Faculty · Monitor Mode',
      subtitle: 'Read-only live analytics, verified indicators, anomaly review & PDF/Excel exports.',
      icon: Eye,
      accent: 'text-[#145b68]',
    },
    {
      id: 'explore',
      title: 'Student / Guest · Explore Mode',
      subtitle: 'Interactive campus map, eco tips, daily missions, quiz, and Eco Hub.',
      icon: Compass,
      accent: 'text-[#d99b26]',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center pixel-modal-backdrop p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Access Portal"
    >
      <div className="w-full max-w-xl bg-white pixel-popup-light overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 bg-[#10201a] text-white border-b-4 border-[#facc15]">
          <div>
            <h2 className="font-pixel-title text-xs text-[#facc15] leading-relaxed">EARTHLYTICS ACCESS PORTAL</h2>
            <p className="font-pixel-ui text-[10px] text-[#d9e2dc] mt-1">Acharya Bangalore B-School (ABBS), Bengaluru</p>
          </div>
          <button
            type="button"
            onClick={() => setAccessModalOpen(false)}
            className="p-1.5 bg-[#162922] border-2 border-[#facc15] text-[#facc15] hover:bg-[#facc15] hover:text-[#10201a] cursor-pointer"
            aria-label="Close Access Portal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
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
                    {isAdminVerified ? ' (Cloud Admin)' : ''}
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
                    Connect your account to save roles and persist admin audit updates in Firestore.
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

          {/* Role Mode Switcher */}
          <div>
            <h3 className="text-xs font-semibold text-[#52635b] mb-2.5">Workspace Access Mode</h3>
            <div className="space-y-2.5">
              {modes.map((m) => {
                const Icon = m.icon;
                const active = roleMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setRoleMode(m.id)}
                    className={`w-full text-left flex items-start gap-3 p-3.5 rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#e8efe9] border-[#1b4d3a]'
                        : 'bg-white border-[#d9e2dc] hover:border-[#1b4d3a]/60'
                    }`}
                  >
                    <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${m.accent}`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#10201a]">{m.title}</span>
                        {active && (
                          <span className="text-xs font-semibold text-[#1b4d3a]">Active</span>
                        )}
                      </div>
                      <p className="text-xs text-[#52635b] mt-0.5">{m.subtitle}</p>
                    </div>
                  </button>
                );
              })}
            </div>
            {roleMode === 'manage' && !isAdminVerified && (
              <p className="text-[11px] text-[#52635b] mt-2.5">
                Previewing Manage Mode in this browser session. Cloud Firestore writes require your user UID to be registered under <span className="font-mono-tabular">/admins</span>.
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#d9e2dc]">
            <button
              type="button"
              onClick={() => {
                setAccessModalOpen(false);
                navigateToModule('overview');
              }}
              className="px-4 py-2 text-xs font-semibold text-[#10201a] bg-[#f6f8f5] border border-[#d9e2dc] rounded-lg hover:border-[#1b4d3a] cursor-pointer"
            >
              Open Analytics Dashboard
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
      </div>
    </div>
  );
}
