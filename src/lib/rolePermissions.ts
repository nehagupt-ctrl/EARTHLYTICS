import type { PlatformModule, RoleMode } from '../types/earthlytics';

export interface RoleCapabilities {
  id: RoleMode;
  shortLabel: string;
  title: string;
  tagline: string;
  summary: string;
  canApproveSubmissions: boolean;
  canEditAuditLogs: boolean;
  canBulkImport: boolean;
  canScanBills: boolean;
  canSubmitFieldReadings: boolean;
  canManageUsers: boolean;
  canEditSettings: boolean;
  canResolveAnomalies: boolean;
  canExportReports: boolean;
  accentBg: string;
  accentText: string;
  allowedModules: PlatformModule[];
}

export const ALL_PLATFORM_MODULES: PlatformModule[] = [
  'overview',
  'board_brief',
  'war_room',
  'approvals',
  'review_inbox',
  'heatmap',
  'digest',
  'campaigns',
  'power_down',
  'eco_rewards',
  'carbon_ledger',
  'tariff_optimizer',
  'calendar_tariff',
  'water_simulator',
  'kiosk',
  'public_scorecard',
  'capex_planner',
  'impact_studio',
  'campus_3d',
  'general_campus',
  'multi_campus_bench',
  'buildings',
  'audit_workflow',
  'bill_scanner',
  'bill_reconciliation',
  'qr_log',
  'qr_signage',
  'green_grades',
  'bms_telemetry',
  'electricity',
  'water',
  'waste',
  'canteen_waste',
  'waste_sorter',
  'zero_waste_events',
  'shutdown_sweep',
  'data_manager',
  'occupancy',
  'analytics',
  'scope3',
  'mobility_planner',
  'normalization',
  'solar_rainwater',
  'solar_battery',
  'net_zero',
  'ecomind',
  'anomalies',
  'tasks',
  'interventions',
  'gamification',
  'achievements',
  'reports',
  'history',
  'users',
  'departments',
  'guidebook',
  'notifications',
  'settings',
  'forecasting',
  'fault_tree',
  'audit_verifier',
  'naac_binder',
  'monte_carlo',
  'peer_benchmark',
];

export const VIEWER_MODULES: PlatformModule[] = [
  'overview',
  'board_brief',
  'war_room',
  'heatmap',
  'digest',
  'campaigns',
  'power_down',
  'eco_rewards',
  'carbon_ledger',
  'tariff_optimizer',
  'calendar_tariff',
  'water_simulator',
  'kiosk',
  'public_scorecard',
  'capex_planner',
  'impact_studio',
  'campus_3d',
  'general_campus',
  'multi_campus_bench',
  'buildings',
  'audit_workflow',
  'bill_reconciliation',
  'qr_signage',
  'green_grades',
  'analytics',
  'scope3',
  'mobility_planner',
  'normalization',
  'solar_rainwater',
  'solar_battery',
  'canteen_waste',
  'waste_sorter',
  'zero_waste_events',
  'shutdown_sweep',
  'net_zero',
  'anomalies',
  'interventions',
  'ecomind',
  'reports',
  'departments',
  'guidebook',
  'notifications',
  'forecasting',
  'fault_tree',
  'audit_verifier',
  'naac_binder',
  'monte_carlo',
  'peer_benchmark',
];

export const STUDENT_MODULES: PlatformModule[] = [
  'overview',
  'heatmap',
  'campaigns',
  'power_down',
  'eco_rewards',
  'mobility_planner',
  'canteen_waste',
  'waste_sorter',
  'zero_waste_events',
  'shutdown_sweep',
  'kiosk',
  'public_scorecard',
  'campus_3d',
  'impact_studio',
  'general_campus',
  'qr_log',
  'qr_signage',
  'green_grades',
  'approvals',
  'tasks',
  'gamification',
  'achievements',
  'ecomind',
  'solar_rainwater',
  'guidebook',
  'notifications',
  'peer_benchmark',
  'audit_verifier',
];

export const ROLE_CONFIG: Record<RoleMode, RoleCapabilities> = {
  manage: {
    id: 'manage',
    shortLabel: 'Admin',
    title: 'Admin · Manage Mode',
    tagline: 'Full Campus Control',
    summary:
      'Review & approve student submissions, scan utility bills, bulk-import CSV/Excel, manage users & tariffs, and publish official audit records.',
    canApproveSubmissions: true,
    canEditAuditLogs: true,
    canBulkImport: true,
    canScanBills: true,
    canSubmitFieldReadings: true,
    canManageUsers: true,
    canEditSettings: true,
    canResolveAnomalies: true,
    canExportReports: true,
    accentBg: 'bg-[#1b4d3a]',
    accentText: 'text-[#facc15]',
    allowedModules: ALL_PLATFORM_MODULES,
  },
  monitor: {
    id: 'monitor',
    shortLabel: 'Viewer',
    title: 'Faculty / Viewer · Monitor Mode',
    tagline: 'Read-Only Oversight',
    summary:
      'Inspect verified analytics, 3D Campus Twin, Impact Studio, anomalies, NAAC reports, and exports without risking accidental edits.',
    canApproveSubmissions: false,
    canEditAuditLogs: false,
    canBulkImport: false,
    canScanBills: false,
    canSubmitFieldReadings: false,
    canManageUsers: false,
    canEditSettings: false,
    canResolveAnomalies: false,
    canExportReports: true,
    accentBg: 'bg-[#145b68]',
    accentText: 'text-[#e0f2fe]',
    allowedModules: VIEWER_MODULES,
  },
  explore: {
    id: 'explore',
    shortLabel: 'Student',
    title: 'Student · Contributor Mode',
    tagline: 'Field Action & Rewards',
    summary:
      'Log QR meter readings for approval, track your submission status, complete conservation tasks, explore 3D campus, and earn Eco XP.',
    canApproveSubmissions: false,
    canEditAuditLogs: false,
    canBulkImport: false,
    canScanBills: false,
    canSubmitFieldReadings: true,
    canManageUsers: false,
    canEditSettings: false,
    canResolveAnomalies: false,
    canExportReports: false,
    accentBg: 'bg-[#e6ad3a]',
    accentText: 'text-[#10201a]',
    allowedModules: STUDENT_MODULES,
  },
};

export function canAccessModule(roleMode: RoleMode, moduleId: PlatformModule): boolean {
  if (moduleId === 'general_campus') return true;
  return ROLE_CONFIG[roleMode].allowedModules.includes(moduleId);
}

export function getRequiredRoleForModule(moduleId: PlatformModule): RoleMode {
  if (STUDENT_MODULES.includes(moduleId)) return 'explore';
  if (VIEWER_MODULES.includes(moduleId)) return 'monitor';
  return 'manage';
}

export const PERMISSION_MATRIX_ROWS: Array<{
  label: string;
  alwaysAllowed?: boolean;
  key?: keyof Pick<
    RoleCapabilities,
    | 'canExportReports'
    | 'canSubmitFieldReadings'
    | 'canApproveSubmissions'
    | 'canBulkImport'
    | 'canManageUsers'
    | 'canEditSettings'
  >;
}> = [
  { label: 'View campus dashboards, 3D Twin & Impact Studio', alwaysAllowed: true },
  { label: 'Submit QR field meter readings', key: 'canSubmitFieldReadings' },
  { label: 'Approve & publish pending submissions', key: 'canApproveSubmissions' },
  { label: 'Bulk CSV/Excel & Bill Scanner import', key: 'canBulkImport' },
  { label: 'Export PDF / Excel audit reports', key: 'canExportReports' },
  { label: 'Manage users, roles & campus settings', key: 'canManageUsers' },
];

