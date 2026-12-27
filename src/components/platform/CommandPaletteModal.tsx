import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Compass,
  FileText,
  Lock,
  Search,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { useEarthlytics } from '../../context/EarthlyticsContext';
import {
  ROLE_CONFIG,
  canAccessModule,
  getRequiredRoleForModule,
} from '../../lib/rolePermissions';
import type { PlatformModule } from '../../types/earthlytics';

export interface CommandPaletteModuleItem {
  id: PlatformModule;
  label: string;
  workspace: string;
}

interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  modules: CommandPaletteModuleItem[];
}

export function CommandPaletteModal({
  open,
  onClose,
  modules,
}: CommandPaletteModalProps) {
  const {
    buildings,
    roleMode,
    setAccessModalOpen,
    setActiveModule,
    setActivePage,
    setSelectedBuildingId,
  } = useEarthlytics();

  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, open]);

  const q = query.trim().toLowerCase();

  const quickActions = useMemo(
    () =>
      [
        {
          id: 'qa-field',
          label: 'Launch Mobile Field-Audit Mode',
          hint: 'Offline-ready meter walk & camera proof',
          icon: Smartphone,
          allowed: true,
          run: () => setActivePage('field_mode'),
        },
        {
          id: 'qa-explore',
          label: 'Explore 2D Pixel Campus',
          hint: 'Interactive ABBS map with live alerts',
          icon: Compass,
          allowed: true,
          run: () => setActivePage('explore'),
        },
        {
          id: 'qa-brief',
          label: 'Open Executive Board Brief',
          hint: 'What-If budget optimizer & playbooks',
          icon: Sparkles,
          allowed: canAccessModule(roleMode, 'board_brief'),
          run: () => {
            setActivePage('platform');
            setActiveModule('board_brief');
          },
        },
        {
          id: 'qa-compliance',
          label: 'Open Compliance Engine',
          hint: 'NAAC 7.1, NIRF, ISO 14001 & GHG dossiers',
          icon: FileText,
          allowed: canAccessModule(roleMode, 'reports'),
          run: () => {
            setActivePage('platform');
            setActiveModule('reports');
          },
        },
      ].filter(
        (a) =>
          a.allowed &&
          (!q ||
            a.label.toLowerCase().includes(q) ||
            a.hint.toLowerCase().includes(q))
      ),
    [q, roleMode, setActiveModule, setActivePage]
  );

  const matchedModules = useMemo(() => {
    const allowedFirst = [...modules].sort((a, b) => {
      const aOk = canAccessModule(roleMode, a.id) ? 0 : 1;
      const bOk = canAccessModule(roleMode, b.id) ? 0 : 1;
      return aOk - bOk;
    });
    const list = q
      ? allowedFirst.filter(
          (m) =>
            m.label.toLowerCase().includes(q) ||
            m.workspace.toLowerCase().includes(q) ||
            m.id.toLowerCase().includes(q)
        )
      : allowedFirst.filter((m) => canAccessModule(roleMode, m.id)).slice(0, 8);
    return list.slice(0, 12);
  }, [modules, q, roleMode]);

  const matchedBuildings = useMemo(() => {
    if (!q) return buildings.slice(0, 4);
    return buildings
      .filter(
        (b) =>
          b.name.toLowerCase().includes(q) ||
          b.shortName.toLowerCase().includes(q) ||
          b.code.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [buildings, q]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-start justify-center pt-[10vh] px-4 bg-[#10201a]/60 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Quick command palette"
    >
      <div
        className="w-full max-w-xl bg-white rounded-2xl border border-[#d9e2dc] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#edf2ee]">
          <Search className="w-4 h-4 text-[#52635b] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a tool, building (e.g. ARY, CPL), or action..."
            className="flex-1 bg-transparent text-sm text-[#10201a] placeholder:text-[#7c8f85] focus:outline-none"
          />
          <span className="text-[10px] font-bold uppercase tracking-wide text-[#52635b] bg-[#f6f8f5] border border-[#d9e2dc] px-2 py-0.5 rounded shrink-0">
            {ROLE_CONFIG[roleMode].shortLabel}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="p-1 text-[#52635b] hover:text-[#10201a] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[62vh] overflow-y-auto p-2 space-y-3">
          {quickActions.length > 0 && (
            <div>
              <div className="px-3 py-1 text-[10px] font-bold tracking-wider uppercase text-[#7c8f85]">
                Quick Actions
              </div>
              <div className="space-y-0.5">
                {quickActions.map((action) => {
                  const Icon = action.icon;
                  return (
                    <button
                      key={action.id}
                      type="button"
                      onClick={() => {
                        action.run();
                        onClose();
                      }}
                      className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl hover:bg-[#f1f7f3] text-left cursor-pointer"
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-[#10201a] text-[#facc15] flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-xs font-bold text-[#10201a] truncate">
                            {action.label}
                          </span>
                          <span className="block text-[11px] text-[#52635b] truncate">
                            {action.hint}
                          </span>
                        </span>
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#7c8f85] shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {matchedModules.length > 0 && (
            <div>
              <div className="px-3 py-1 text-[10px] font-bold tracking-wider uppercase text-[#7c8f85]">
                Platform Views
              </div>
              <div className="space-y-0.5">
                {matchedModules.map((mod) => {
                  const allowed = canAccessModule(roleMode, mod.id);
                  const required = getRequiredRoleForModule(mod.id);
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => {
                        if (allowed) {
                          setActivePage('platform');
                          setActiveModule(mod.id);
                        } else {
                          setAccessModalOpen(true);
                        }
                        onClose();
                      }}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-left cursor-pointer ${
                        allowed ? 'hover:bg-[#f6f8f5]' : 'opacity-65 hover:bg-[#fdf8ea]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {!allowed && <Lock className="w-3.5 h-3.5 text-[#b47a10] shrink-0" />}
                        <span className="text-xs font-semibold text-[#10201a] truncate">
                          {mod.label}
                        </span>
                      </span>
                      <span className="text-[11px] text-[#52635b] shrink-0">
                        {allowed ? mod.workspace : `Requires ${ROLE_CONFIG[required].shortLabel}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {matchedBuildings.length > 0 && (
            <div>
              <div className="px-3 py-1 text-[10px] font-bold tracking-wider uppercase text-[#7c8f85]">
                Buildings &amp; Stations
              </div>
              <div className="space-y-0.5">
                {matchedBuildings.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setSelectedBuildingId(b.id);
                      onClose();
                    }}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl hover:bg-[#f6f8f5] text-left cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Building2 className="w-3.5 h-3.5 text-[#1b4d3a] shrink-0" />
                      <span className="text-xs font-semibold text-[#10201a] truncate">
                        {b.name}
                      </span>
                    </span>
                    <span className="font-mono-tabular text-[11px] text-[#52635b] shrink-0">
                      {b.code}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {quickActions.length === 0 &&
            matchedModules.length === 0 &&
            matchedBuildings.length === 0 && (
              <div className="py-10 text-center text-xs text-[#52635b]">
                No matches for &ldquo;{query}&rdquo;. Try a building code like ARY, or a tool like Solar or NAAC.
              </div>
            )}
        </div>

        <div className="px-4 py-2 border-t border-[#edf2ee] bg-[#f6f8f5] flex items-center justify-between text-[11px] text-[#52635b]">
          <span>Press Esc to close</span>
          <span className="font-mono-tabular">Ctrl / ⌘ + K</span>
        </div>
      </div>
    </div>
  );
}
