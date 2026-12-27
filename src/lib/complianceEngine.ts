import { jsPDF } from 'jspdf';
import { GOV_CALCULATION_CONSTANTS, GOV_REFERENCE_SOURCES } from '../data/govReferences';
import { computeEwasteTotals, computeMobilityTotals } from './scope3';
import type {
  AnomalyAlert,
  AuditAssumptions,
  AuditLog,
  BeforeAfterChangeRecord,
  CampusBuilding,
  CampusSettings,
  ConservationTask,
  EwasteManifest,
  FieldMeterReading,
  Intervention,
  OccupancyPeriod,
  PlatformModule,
  Scope3MobilityLog,
} from '../types/earthlytics';

export type ComplianceFrameworkId = 'naac' | 'nirf' | 'iso14001' | 'ghg';
export type ClauseStatus = 'pass' | 'partial' | 'gap';

export interface ComplianceClause {
  id: string;
  framework: ComplianceFrameworkId;
  code: string;
  title: string;
  requirement: string;
  status: ClauseStatus;
  score: number; // 0..100
  measuredMetric: string;
  evidenceSummary: string;
  evidenceCount: number;
  regulationRef: string;
  targetModule: PlatformModule;
  actionHint: string;
}

export interface FrameworkSummary {
  id: ComplianceFrameworkId;
  shortName: string;
  name: string;
  authority: string;
  description: string;
  score: number;
  passedCount: number;
  partialCount: number;
  gapCount: number;
  totalClauses: number;
  totalEvidenceCount: number;
  clauses: ComplianceClause[];
}

export interface GhgInventorySummary {
  scope1Tonnes: number;
  scope1Note: string;
  scope2Tonnes: number;
  scope2FactorKgPerKwh: number;
  scope3MobilityTonnes: number;
  scope3WasteTonnes: number;
  scope3TotalTonnes: number;
  verifiedAvoidedTonnes: number;
  totalGrossTonnes: number;
}

export interface PeriodSignOffRecord {
  period: string;
  checksum: string;
  recordCount: number;
  verifiedRecordCount: number;
  coordinatorName: string;
  approverName: string;
  note: string;
  signedAt: string;
}

export interface ComplianceEvaluationInput {
  buildings: CampusBuilding[];
  logs: AuditLog[];
  anomalies: AnomalyAlert[];
  tasks: ConservationTask[];
  interventions: Intervention[];
  changeRecords: BeforeAfterChangeRecord[];
  fieldReadings: FieldMeterReading[];
  scope3Mobility: Scope3MobilityLog[];
  ewasteManifests: EwasteManifest[];
  occupancyPeriods: OccupancyPeriod[];
  settings: CampusSettings;
  assumptions: AuditAssumptions;
}

export interface ComplianceEvaluationResult {
  latestMonth: string;
  checksum: string;
  overallReadinessPct: number;
  totalClauses: number;
  totalPassed: number;
  totalPartial: number;
  totalGaps: number;
  totalEvidenceItems: number;
  ghg: GhgInventorySummary;
  frameworks: FrameworkSummary[];
  metrics: {
    totalElectricityKwh: number;
    totalWaterKl: number;
    totalWasteKg: number;
    totalOccupancy: number;
    totalAreaSqm: number;
    annualEpiKwhPerSqm: number;
    waterLpcd: number;
    verifiedLogCount: number;
    totalLogCount: number;
    verifiedPct: number;
    photoEvidenceCount: number;
    geofenceVerifiedCount: number;
    approvedFieldCount: number;
    resolvedAnomalyCount: number;
    totalAnomalyCount: number;
    completedTaskCount: number;
    verifiedInterventionCount: number;
    ewasteCertifiedPct: number;
    cleanTransitSharePct: number;
  };
}

export const COMPLIANCE_LOCK_STORAGE_KEY = 'earthlytics_compliance_signoffs_v1';

export function computeRecordIntegrityChecksum(logs: AuditLog[], period: string): string {
  const canonical = logs
    .filter((l) => l.month === period)
    .map((l) => `${l.id}|${l.buildingId}|${l.resource}|${l.value}|${l.verified ? 1 : 0}|${l.updatedAt}`)
    .sort()
    .join(';');

  // Dual 32-bit FNV-1a checksum -> 16 hex char tamper-evident fingerprint
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5 ^ 0x9e3779b9;
  for (let i = 0; i < canonical.length; i += 1) {
    const ch = canonical.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch + (i & 0xff);
    h2 = Math.imul(h2, 0x01000193) >>> 0;
  }
  return `EL-${period.replace('-', '')}-${h1.toString(16).padStart(8, '0').toUpperCase()}${h2.toString(16).padStart(8, '0').toUpperCase()}`;
}

export function loadComplianceSignOffs(): Record<string, PeriodSignOffRecord> {
  try {
    const raw = window.localStorage.getItem(COMPLIANCE_LOCK_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, PeriodSignOffRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveComplianceSignOffs(records: Record<string, PeriodSignOffRecord>): void {
  try {
    window.localStorage.setItem(COMPLIANCE_LOCK_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors
  }
}

function statusFromScore(score: number): ClauseStatus {
  if (score >= 75) return 'pass';
  if (score >= 40) return 'partial';
  return 'gap';
}

function buildFrameworkSummary(
  id: ComplianceFrameworkId,
  shortName: string,
  name: string,
  authority: string,
  description: string,
  clauses: ComplianceClause[]
): FrameworkSummary {
  const totalClauses = clauses.length;
  const score =
    totalClauses > 0
      ? Math.round(clauses.reduce((s, c) => s + c.score, 0) / totalClauses)
      : 0;
  return {
    id,
    shortName,
    name,
    authority,
    description,
    score,
    passedCount: clauses.filter((c) => c.status === 'pass').length,
    partialCount: clauses.filter((c) => c.status === 'partial').length,
    gapCount: clauses.filter((c) => c.status === 'gap').length,
    totalClauses,
    totalEvidenceCount: clauses.reduce((s, c) => s + c.evidenceCount, 0),
    clauses,
  };
}

export function evaluateCampusCompliance(
  input: ComplianceEvaluationInput
): ComplianceEvaluationResult {
  const {
    buildings,
    logs,
    anomalies,
    tasks,
    interventions,
    changeRecords,
    fieldReadings,
    scope3Mobility,
    ewasteManifests,
    occupancyPeriods,
    settings,
    assumptions,
  } = input;

  const months = [...new Set(logs.map((l) => l.month))].sort();
  const latestMonth = months[months.length - 1] || '2026-12';
  const monthLogs = logs.filter((l) => l.month === latestMonth);
  const conceptIds = new Set(buildings.filter((b) => b.isConcept).map((b) => b.id));
  const coreBuildings = buildings.filter((b) => !b.isConcept);

  const totalElectricityKwh = monthLogs
    .filter((l) => l.resource === 'electricity')
    .reduce((s, l) => s + l.value, 0);
  const totalWaterKl = monthLogs
    .filter((l) => l.resource === 'water')
    .reduce((s, l) => s + l.value, 0);
  const totalWasteKg = monthLogs
    .filter((l) => l.resource === 'waste')
    .reduce((s, l) => s + l.value, 0);

  const totalOccupancy = Math.max(
    1,
    coreBuildings.reduce((s, b) => s + Math.max(0, b.occupancy), 0)
  );
  const totalAreaSqm = Math.max(
    1,
    coreBuildings.reduce((s, b) => s + Math.max(0, b.floorAreaSqm), 0)
  );

  const annualEpiKwhPerSqm = (totalElectricityKwh * 12) / totalAreaSqm;
  // Assume ~26 active campus operating days per month for LPCD conversion
  const waterLpcd = (totalWaterKl * 1000) / (totalOccupancy * 26);

  const eligibleLogs = monthLogs.filter((l) => !conceptIds.has(l.buildingId));
  const verifiedLogCount = eligibleLogs.filter((l) => l.verified).length;
  const totalLogCount = eligibleLogs.length;
  const verifiedPct = totalLogCount > 0 ? Math.round((verifiedLogCount / totalLogCount) * 100) : 0;

  const photoEvidenceCount = fieldReadings.filter((r) => r.hasPhotoProof).length;
  const geofenceVerifiedCount = fieldReadings.filter(
    (r) => r.geofenceStatus === 'verified_on_site'
  ).length;
  const approvedFieldCount = fieldReadings.filter((r) => r.approvalStatus === 'approved').length;

  const resolvedAnomalyCount = anomalies.filter((a) => a.status === 'resolved').length;
  const totalAnomalyCount = anomalies.length;
  const completedTaskCount = tasks.filter((t) => t.status === 'completed').length;
  const verifiedInterventionCount = interventions.filter(
    (i) => i.status === 'verified' || i.verificationStatus === 'verified'
  ).length;
  const approvedChangeCount = changeRecords.filter(
    (c) => c.status === 'verified' || c.approvalStatus === 'approved'
  ).length;

  const mobility = computeMobilityTotals(scope3Mobility);
  const ewaste = computeEwasteTotals(ewasteManifests);

  const hasSolarData =
    buildings.some((b) => b.category === 'solar') ||
    interventions.some((i) => i.title.toLowerCase().includes('solar'));
  const hasWaterData =
    buildings.some((b) => b.category === 'water_zone') ||
    interventions.some((i) => i.category === 'water');
  const hasWasteData =
    buildings.some((b) => b.category === 'recycling') || totalWasteKg > 0;

  const scope2Factor =
    assumptions.gridEmissionFactorKgPerKwh ||
    settings.gridEmissionFactorKgPerKwh ||
    GOV_CALCULATION_CONSTANTS.ceaGridEmissionFactorKgPerKwh;
  const scope2Tonnes = Number(((totalElectricityKwh * 12 * scope2Factor) / 1000).toFixed(1));
  // Illustrative Scope 1 estimate (backup DG set / cafeteria LPG not separately metered yet)
  const scope1Tonnes = Number(Math.max(1.2, scope2Tonnes * 0.04).toFixed(1));
  const scope3MobilityTonnes = Number((mobility.annualEmissionsKgCo2 / 1000).toFixed(1));
  // Landfill methane proxy for non-diverted waste fraction
  const landfillFraction = Math.max(0.1, 1 - settings.wasteRecyclingTargetPct / 100);
  const scope3WasteTonnes = Number(((totalWasteKg * 12 * landfillFraction * 0.45) / 1000).toFixed(1));
  const scope3TotalTonnes = Number((scope3MobilityTonnes + scope3WasteTonnes).toFixed(1));
  const verifiedAvoidedTonnes = Number(
    (
      interventions
        .filter((i) => i.status === 'verified' || i.verificationStatus === 'verified')
        .reduce((s, i) => s + Math.max(0, i.co2SavedKg), 0) / 1000
    ).toFixed(1)
  );

  // 1. NAAC Criterion 7.1
  const naacClauses: ComplianceClause[] = [
    {
      id: 'naac-712',
      framework: 'naac',
      code: '7.1.2',
      title: 'Alternate Energy & Energy Conservation',
      requirement:
        'Documented facilities for solar energy, LED retrofits, smart metering, and monthly kWh tracking.',
      status: statusFromScore(hasSolarData ? (verifiedPct >= 70 ? 90 : 75) : 50),
      score: hasSolarData ? (verifiedPct >= 70 ? 90 : 75) : 50,
      measuredMetric: `${Math.round(totalElectricityKwh).toLocaleString()} kWh/mo · EPI ${annualEpiKwhPerSqm.toFixed(1)} kWh/m²/yr`,
      evidenceSummary: `${monthLogs.filter((l) => l.resource === 'electricity').length} electricity logs · ${interventions.filter((i) => i.category === 'energy').length} energy interventions`,
      evidenceCount:
        monthLogs.filter((l) => l.resource === 'electricity').length +
        interventions.filter((i) => i.category === 'energy').length,
      regulationRef: 'BEE ECBC / ECSBC & KERC Tariff Order',
      targetModule: 'solar_rainwater',
      actionHint: 'Add verified solar generation readings and utility bill scans.',
    },
    {
      id: 'naac-713',
      framework: 'naac',
      code: '7.1.3',
      title: 'Solid, Liquid & E-Waste Management',
      requirement:
        'Segregated waste streams, composting/recycling logs, and KSPCB Form-6 e-waste manifests.',
      status: statusFromScore(
        ewaste.totalManifests > 0 ? Math.min(95, 55 + Math.round(ewaste.certifiedSharePct * 0.4)) : 45
      ),
      score: ewaste.totalManifests > 0 ? Math.min(95, 55 + Math.round(ewaste.certifiedSharePct * 0.4)) : 45,
      measuredMetric: `${Math.round(totalWasteKg).toLocaleString()} kg/mo · ${ewaste.certifiedSharePct}% e-waste Form-6 certified`,
      evidenceSummary: `${ewaste.form6IssuedCount}/${ewaste.totalManifests} Form-6 manifests issued · ${hasWasteData ? 'recycling zone mapped' : 'zone pending'}`,
      evidenceCount:
        monthLogs.filter((l) => l.resource === 'waste').length + ewaste.totalManifests,
      regulationRef: 'CPCB SWM Rules 2026 & E-Waste Rules',
      targetModule: 'scope3',
      actionHint: 'Attach Form-6 recycler certificates for all logged IT e-waste.',
    },
    {
      id: 'naac-714',
      framework: 'naac',
      code: '7.1.4',
      title: 'Water Conservation & Rainwater Harvesting',
      requirement:
        'Rainwater harvesting, tank/borewell metering, and per-person LPCD benchmarking against IS 1172.',
      status: statusFromScore(hasWaterData ? (waterLpcd <= 65 ? 88 : 70) : 45),
      score: hasWaterData ? (waterLpcd <= 65 ? 88 : 70) : 45,
      measuredMetric: `${Math.round(totalWaterKl).toLocaleString()} kL/mo · ~${waterLpcd.toFixed(0)} LPCD`,
      evidenceSummary: `${monthLogs.filter((l) => l.resource === 'water').length} water meter logs · ${interventions.filter((i) => i.category === 'water').length} water projects`,
      evidenceCount:
        monthLogs.filter((l) => l.resource === 'water').length +
        interventions.filter((i) => i.category === 'water').length,
      regulationRef: `CPHEEO / IS 1172 (${GOV_CALCULATION_CONSTANTS.cpheeoDayCollegeLpcd} LPCD day norm)`,
      targetModule: 'water',
      actionHint: 'Verify rainwater recharge pit maintenance and fix overnight leaks.',
    },
    {
      id: 'naac-715',
      framework: 'naac',
      code: '7.1.5',
      title: 'Green Campus & Sustainable Mobility',
      requirement:
        'Active green campus initiatives, clean commute tracking, and student-led conservation programs.',
      status: statusFromScore(
        scope3Mobility.length > 0 ? Math.min(95, 45 + Math.round(mobility.cleanTransitSharePct * 0.55)) : 40
      ),
      score:
        scope3Mobility.length > 0
          ? Math.min(95, 45 + Math.round(mobility.cleanTransitSharePct * 0.55))
          : 40,
      measuredMetric: `${mobility.cleanTransitSharePct}% clean commute share (${mobility.totalParticipants} logged)`,
      evidenceSummary: `${scope3Mobility.length} mobility survey records · ${tasks.length} conservation tasks`,
      evidenceCount: scope3Mobility.length + tasks.length,
      regulationRef: 'NAAC 7.1.5 Green Campus Practices',
      targetModule: 'campaigns',
      actionHint: 'Expand semester-wise student EV, bus, and cycling participation logs.',
    },
    {
      id: 'naac-716',
      framework: 'naac',
      code: '7.1.6',
      title: 'Quality Green & Energy Audits with Proof',
      requirement:
        'Verified baseline audits, photo/geo-tagged evidence, and before-after savings documentation.',
      status: statusFromScore(
        Math.min(100, Math.round(verifiedPct * 0.65 + (photoEvidenceCount > 0 ? 20 : 0) + (approvedChangeCount > 0 ? 15 : 0)))
      ),
      score: Math.min(
        100,
        Math.round(verifiedPct * 0.65 + (photoEvidenceCount > 0 ? 20 : 0) + (approvedChangeCount > 0 ? 15 : 0))
      ),
      measuredMetric: `${verifiedPct}% logs verified · ${photoEvidenceCount} photo proofs`,
      evidenceSummary: `${verifiedLogCount}/${totalLogCount} core records verified · ${approvedChangeCount} approved before/after records`,
      evidenceCount: verifiedLogCount + photoEvidenceCount + approvedChangeCount,
      regulationRef: 'NAAC 7.1.6 Quality Audit Sign-Off',
      targetModule: 'review_inbox',
      actionHint: 'Clear pending field readings in the Faculty Review Inbox before locking.',
    },
  ];

  // 2. NIRF Sustainability
  const nirfClauses: ComplianceClause[] = [
    {
      id: 'nirf-epi',
      framework: 'nirf',
      code: 'NIRF-E1',
      title: 'Energy Performance Index (EPI)',
      requirement: 'Track annualized electricity consumption per square meter across academic blocks.',
      status: statusFromScore(annualEpiKwhPerSqm <= 65 ? 92 : annualEpiKwhPerSqm <= 110 ? 74 : 52),
      score: annualEpiKwhPerSqm <= 65 ? 92 : annualEpiKwhPerSqm <= 110 ? 74 : 52,
      measuredMetric: `${annualEpiKwhPerSqm.toFixed(1)} kWh / m² / yr`,
      evidenceSummary: `${coreBuildings.length} active campus blocks (${Math.round(totalAreaSqm).toLocaleString()} m²)`,
      evidenceCount: coreBuildings.length,
      regulationRef: 'BEE Institutional Building Benchmark',
      targetModule: 'normalization',
      actionHint: 'Focus LED/HVAC retrofits on the highest kWh/m² blocks.',
    },
    {
      id: 'nirf-water',
      framework: 'nirf',
      code: 'NIRF-W1',
      title: 'Per-Capita Water Efficiency',
      requirement: 'Monitor normalized water usage per student/staff occupant across academic periods.',
      status: statusFromScore(waterLpcd <= 55 ? 90 : waterLpcd <= 90 ? 72 : 48),
      score: waterLpcd <= 55 ? 90 : waterLpcd <= 90 ? 72 : 48,
      measuredMetric: `~${waterLpcd.toFixed(0)} L / person / day`,
      evidenceSummary: `${occupancyPeriods.length} occupancy periods · ${totalOccupancy.toLocaleString()} active occupants`,
      evidenceCount: occupancyPeriods.length + monthLogs.filter((l) => l.resource === 'water').length,
      regulationRef: 'CPHEEO / IS 1172:1993',
      targetModule: 'occupancy',
      actionHint: 'Keep exam & holiday occupancy counts updated for fair normalization.',
    },
    {
      id: 'nirf-waste',
      framework: 'nirf',
      code: 'NIRF-S1',
      title: 'Waste Diversion & Composting Rate',
      requirement: 'Measure wet/dry segregation target and e-waste recycling compliance.',
      status: statusFromScore(
        Math.min(100, Math.round(settings.wasteRecyclingTargetPct * 0.7 + ewaste.certifiedSharePct * 0.3))
      ),
      score: Math.min(
        100,
        Math.round(settings.wasteRecyclingTargetPct * 0.7 + ewaste.certifiedSharePct * 0.3)
      ),
      measuredMetric: `${settings.wasteRecyclingTargetPct}% target diversion · ${ewaste.totalWeightKg} kg e-waste tracked`,
      evidenceSummary: `${ewaste.certifiedRecycledKg} kg certified recycled`,
      evidenceCount: ewaste.totalManifests + monthLogs.filter((l) => l.resource === 'waste').length,
      regulationRef: 'SBM-Urban & CPCB SWM Rules',
      targetModule: 'waste',
      actionHint: 'Record monthly weighed compost output from cafeteria wet waste.',
    },
    {
      id: 'nirf-action',
      framework: 'nirf',
      code: 'NIRF-G1',
      title: 'Verified Eco Interventions & Impact',
      requirement: 'Quantify implemented sustainability projects with INR and CO₂ savings.',
      status: statusFromScore(
        verifiedInterventionCount >= 2 ? 90 : interventions.length > 0 ? 68 : 30
      ),
      score: verifiedInterventionCount >= 2 ? 90 : interventions.length > 0 ? 68 : 30,
      measuredMetric: `${verifiedInterventionCount} verified · ${verifiedAvoidedTonnes} tCO₂e/yr avoided`,
      evidenceSummary: `${interventions.length} total tracked interventions · ${completedTaskCount} completed tasks`,
      evidenceCount: interventions.length + completedTaskCount,
      regulationRef: 'NIRF Sustainable Campus Reporting',
      targetModule: 'interventions',
      actionHint: 'Verify completed upgrades with post-implementation meter data.',
    },
  ];

  // 3. ISO 14001:2015 EMS
  const isoClauses: ComplianceClause[] = [
    {
      id: 'iso-61',
      framework: 'iso14001',
      code: 'Clause 6.1',
      title: 'Environmental Aspects & Baseline',
      requirement: 'Identify significant energy, water, and waste aspects across all operational sites.',
      status: statusFromScore(coreBuildings.length >= 6 && months.length >= 3 ? 92 : 65),
      score: coreBuildings.length >= 6 && months.length >= 3 ? 92 : 65,
      measuredMetric: `${coreBuildings.length} blocks · ${months.length} monthly periods`,
      evidenceSummary: `${logs.length} total audit log records across ${months.length} months`,
      evidenceCount: logs.length,
      regulationRef: 'ISO 14001:2015 §6.1.2',
      targetModule: 'buildings',
      actionHint: 'Ensure concept stations are segregated from active operational boundaries.',
    },
    {
      id: 'iso-75',
      framework: 'iso14001',
      code: 'Clause 7.5',
      title: 'Documented Information & Field Proof',
      requirement: 'Retain tamper-evident, traceable proof including timestamps, photos, and geolocation.',
      status: statusFromScore(
        Math.min(100, (photoEvidenceCount > 0 ? 45 : 15) + (geofenceVerifiedCount > 0 ? 30 : 0) + (approvedFieldCount > 0 ? 25 : 0))
      ),
      score: Math.min(
        100,
        (photoEvidenceCount > 0 ? 45 : 15) + (geofenceVerifiedCount > 0 ? 30 : 0) + (approvedFieldCount > 0 ? 25 : 0)
      ),
      measuredMetric: `${photoEvidenceCount} photo proofs · ${geofenceVerifiedCount} geo-verified`,
      evidenceSummary: `${approvedFieldCount}/${fieldReadings.length} field logs approved`,
      evidenceCount: fieldReadings.length,
      regulationRef: 'ISO 14001:2015 §7.5.3',
      targetModule: 'qr_log',
      actionHint: 'Attach meter photos and on-site GPS tags to QR field submissions.',
    },
    {
      id: 'iso-91',
      framework: 'iso14001',
      code: 'Clause 9.1',
      title: 'Monitoring, Measurement & Analysis',
      requirement: 'Continuously monitor resource usage, bill variances, and emission factors.',
      status: statusFromScore(verifiedPct >= 80 ? 90 : verifiedPct >= 50 ? 68 : 40),
      score: verifiedPct >= 80 ? 90 : verifiedPct >= 50 ? 68 : 40,
      measuredMetric: `${verifiedPct}% verified coverage (${latestMonth})`,
      evidenceSummary: `CEA factor ${scope2Factor} kg CO₂/kWh · ${changeRecords.length} delta records`,
      evidenceCount: verifiedLogCount + changeRecords.length,
      regulationRef: 'ISO 14001:2015 §9.1.1',
      targetModule: 'bill_scanner',
      actionHint: 'Scan monthly utility bills to cross-verify sub-meter readings.',
    },
    {
      id: 'iso-102',
      framework: 'iso14001',
      code: 'Clause 10.2',
      title: 'Nonconformity & Corrective Action (CAPA)',
      requirement: 'Detect spikes/anomalies, assign corrective tasks, and close out verified fixes.',
      status: statusFromScore(
        totalAnomalyCount === 0
          ? 85
          : Math.min(95, Math.round((resolvedAnomalyCount / totalAnomalyCount) * 65 + (tasks.length > 0 ? 30 : 0)))
      ),
      score:
        totalAnomalyCount === 0
          ? 85
          : Math.min(95, Math.round((resolvedAnomalyCount / totalAnomalyCount) * 65 + (tasks.length > 0 ? 30 : 0))),
      measuredMetric: `${resolvedAnomalyCount}/${totalAnomalyCount} anomalies resolved`,
      evidenceSummary: `${completedTaskCount}/${tasks.length} corrective tasks completed`,
      evidenceCount: totalAnomalyCount + tasks.length,
      regulationRef: 'ISO 14001:2015 §10.2',
      targetModule: 'anomalies',
      actionHint: 'Resolve open spike alerts using root-cause playbooks in Board Brief.',
    },
  ];

  // 4. GHG Protocol
  const ghgClauses: ComplianceClause[] = [
    {
      id: 'ghg-s1',
      framework: 'ghg',
      code: 'Scope 1',
      title: 'Direct Emissions Disclosure (Estimate)',
      requirement: 'Account for on-site backup DG diesel, LPG kitchens, and refrigerant leakage.',
      status: 'partial',
      score: 55,
      measuredMetric: `${scope1Tonnes} tCO₂e/yr (estimated proxy)`,
      evidenceSummary: 'Proxy estimated at ~4% of Scope 2 until DG/LPG fuel invoices are uploaded',
      evidenceCount: 1,
      regulationRef: 'GHG Protocol Corporate Standard (Scope 1)',
      targetModule: 'data_manager',
      actionHint: 'Upload diesel/LPG fuel logs to replace the Scope 1 proxy estimate.',
    },
    {
      id: 'ghg-s2',
      framework: 'ghg',
      code: 'Scope 2',
      title: 'Purchased Electricity (Location-Based)',
      requirement: 'Apply official national grid emission factors to verified electricity kWh.',
      status: statusFromScore(verifiedPct >= 75 ? 92 : 70),
      score: verifiedPct >= 75 ? 92 : 70,
      measuredMetric: `${scope2Tonnes} tCO₂e/yr @ ${scope2Factor} kg CO₂/kWh`,
      evidenceSummary: `${monthLogs.filter((l) => l.resource === 'electricity').length} building electricity logs`,
      evidenceCount: monthLogs.filter((l) => l.resource === 'electricity').length,
      regulationRef: 'CEA CO₂ Baseline Database v21.0 (FY 2024–25)',
      targetModule: 'carbon_ledger',
      actionHint: 'Lock monthly BESCOM kWh totals after faculty verification.',
    },
    {
      id: 'ghg-s3',
      framework: 'ghg',
      code: 'Scope 3',
      title: 'Commuting & Waste Value-Chain Emissions',
      requirement: 'Track Category 5 (waste generated in operations) and Category 7 (commuting).',
      status: statusFromScore(scope3Mobility.length > 0 && totalWasteKg > 0 ? 84 : 45),
      score: scope3Mobility.length > 0 && totalWasteKg > 0 ? 84 : 45,
      measuredMetric: `${scope3TotalTonnes} tCO₂e/yr (${scope3MobilityTonnes}t commute + ${scope3WasteTonnes}t waste)`,
      evidenceSummary: `${scope3Mobility.length} commute logs · ${ewaste.totalManifests} e-waste manifests`,
      evidenceCount: scope3Mobility.length + ewaste.totalManifests,
      regulationRef: 'GHG Protocol Scope 3 (Cat. 5 & Cat. 7)',
      targetModule: 'scope3',
      actionHint: 'Collect broader sample sizes for staff and student commute surveys.',
    },
    {
      id: 'ghg-dq',
      framework: 'ghg',
      code: 'QA / QC',
      title: 'Inventory Verification & Reductions',
      requirement: 'Maintain documented emission factors, exclusions, and verified mitigation savings.',
      status: statusFromScore(
        verifiedPct >= 70 && verifiedInterventionCount > 0 ? 88 : 60
      ),
      score: verifiedPct >= 70 && verifiedInterventionCount > 0 ? 88 : 60,
      measuredMetric: `${verifiedAvoidedTonnes} tCO₂e/yr verified reductions`,
      evidenceSummary: `${verifiedLogCount} verified source logs · ${verifiedInterventionCount} verified projects`,
      evidenceCount: verifiedLogCount + verifiedInterventionCount,
      regulationRef: 'ISO 14064-1 / GHG Protocol QA/QC',
      targetModule: 'board_brief',
      actionHint: 'Sign off the audit period to freeze the inventory checksum.',
    },
  ];

  const frameworks = [
    buildFrameworkSummary(
      'naac',
      'NAAC 7.1',
      'NAAC Criterion 7.1 — Green Audit',
      'National Assessment and Accreditation Council (India)',
      'Tracks institutional energy, water, waste, clean mobility, and quality green audit evidence.',
      naacClauses
    ),
    buildFrameworkSummary(
      'nirf',
      'NIRF',
      'NIRF Sustainability Readiness',
      'Ministry of Education, Govt. of India',
      'Benchmarks campus EPI, per-capita water, recycling performance, and verified eco projects.',
      nirfClauses
    ),
    buildFrameworkSummary(
      'iso14001',
      'ISO 14001',
      'ISO 14001:2015 — EMS Clauses',
      'International Organization for Standardization',
      'Covers aspect baselines, documented proof, operational monitoring, and anomaly CAPA closure.',
      isoClauses
    ),
    buildFrameworkSummary(
      'ghg',
      'GHG Protocol',
      'GHG Protocol — Scope 1, 2 & 3',
      'WRI / WBCSD & CEA India Grid Factor',
      'Compiles annual emissions inventory with transparent factors, proxy disclosures, and reductions.',
      ghgClauses
    ),
  ];

  const allClauses = frameworks.flatMap((f) => f.clauses);
  const totalClauses = allClauses.length;
  const overallReadinessPct =
    totalClauses > 0
      ? Math.round(allClauses.reduce((s, c) => s + c.score, 0) / totalClauses)
      : 0;

  return {
    latestMonth,
    checksum: computeRecordIntegrityChecksum(logs, latestMonth),
    overallReadinessPct,
    totalClauses,
    totalPassed: allClauses.filter((c) => c.status === 'pass').length,
    totalPartial: allClauses.filter((c) => c.status === 'partial').length,
    totalGaps: allClauses.filter((c) => c.status === 'gap').length,
    totalEvidenceItems: allClauses.reduce((s, c) => s + c.evidenceCount, 0),
    ghg: {
      scope1Tonnes,
      scope1Note: 'Illustrative proxy (4% of Scope 2) until DG diesel / LPG bills are logged.',
      scope2Tonnes,
      scope2FactorKgPerKwh: scope2Factor,
      scope3MobilityTonnes,
      scope3WasteTonnes,
      scope3TotalTonnes,
      verifiedAvoidedTonnes,
      totalGrossTonnes: Number((scope1Tonnes + scope2Tonnes + scope3TotalTonnes).toFixed(1)),
    },
    frameworks,
    metrics: {
      totalElectricityKwh: Math.round(totalElectricityKwh),
      totalWaterKl: Math.round(totalWaterKl),
      totalWasteKg: Math.round(totalWasteKg),
      totalOccupancy,
      totalAreaSqm: Math.round(totalAreaSqm),
      annualEpiKwhPerSqm: Number(annualEpiKwhPerSqm.toFixed(1)),
      waterLpcd: Number(waterLpcd.toFixed(1)),
      verifiedLogCount,
      totalLogCount,
      verifiedPct,
      photoEvidenceCount,
      geofenceVerifiedCount,
      approvedFieldCount,
      resolvedAnomalyCount,
      totalAnomalyCount,
      completedTaskCount,
      verifiedInterventionCount,
      ewasteCertifiedPct: ewaste.certifiedSharePct,
      cleanTransitSharePct: mobility.cleanTransitSharePct,
    },
  };
}

export function exportComplianceDossierCsv(
  evaluation: ComplianceEvaluationResult,
  selectedFramework: ComplianceFrameworkId | 'all'
): void {
  const esc = (v: unknown) => {
    const s = String(v ?? '');
    return `"${s.replace(/"/g, '""')}"`;
  };
  const frameworks =
    selectedFramework === 'all'
      ? evaluation.frameworks
      : evaluation.frameworks.filter((f) => f.id === selectedFramework);

  const lines = [
    ['Framework', 'Clause', 'Title', 'Status', 'ScorePct', 'MeasuredMetric', 'EvidenceSummary', 'EvidenceCount', 'RegulationRef', 'ActionHint', 'AuditPeriod', 'IntegrityChecksum'].join(','),
  ];

  frameworks.forEach((fw) => {
    fw.clauses.forEach((c) => {
      lines.push(
        [
          esc(fw.shortName),
          esc(c.code),
          esc(c.title),
          esc(c.status.toUpperCase()),
          c.score,
          esc(c.measuredMetric),
          esc(c.evidenceSummary),
          c.evidenceCount,
          esc(c.regulationRef),
          esc(c.actionHint),
          esc(evaluation.latestMonth),
          esc(evaluation.checksum),
        ].join(',')
      );
    });
  });

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `earthlytics-compliance-${selectedFramework}-${evaluation.latestMonth}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportComplianceDossierPdf(params: {
  evaluation: ComplianceEvaluationResult;
  settings: CampusSettings;
  selectedFramework: ComplianceFrameworkId | 'all';
  signOff?: PeriodSignOffRecord;
  coordinatorName: string;
  approverName: string;
}): void {
  const { evaluation, settings, selectedFramework, signOff, coordinatorName, approverName } = params;
  const doc = new jsPDF();
  const margin = 14;
  const pageWidth = 210;
  const contentWidth = pageWidth - margin * 2;
  const frameworks =
    selectedFramework === 'all'
      ? evaluation.frameworks
      : evaluation.frameworks.filter((f) => f.id === selectedFramework);

  const ensureSpace = (needed: number, yRef: { y: number }) => {
    if (yRef.y + needed > 276) {
      doc.addPage();
      yRef.y = 18;
    }
  };

  // Header
  doc.setFillColor(16, 32, 26);
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setTextColor(250, 204, 21);
  doc.setFontSize(8.5);
  doc.text('EARTHLYTICS · AUDIT-READY COMPLIANCE DOSSIER', margin, 10);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  const heading =
    selectedFramework === 'all'
      ? 'Multi-Framework Compliance Report'
      : frameworks[0]?.name || 'Compliance Report';
  doc.text(heading, margin, 19);
  doc.setFontSize(8.5);
  doc.text(
    `${settings.campusName} · Period ${evaluation.latestMonth} · Integrity Checksum: ${evaluation.checksum}`,
    margin,
    27
  );

  const yRef = { y: 42 };

  // Lock Status Box
  doc.setFillColor(signOff ? 232 : 254, signOff ? 245 : 249, signOff ? 238 : 231);
  doc.setDrawColor(signOff ? 27 : 217, signOff ? 77 : 155, signOff ? 58 : 38);
  doc.roundedRect(margin, yRef.y, contentWidth, 14, 2, 2, 'FD');
  doc.setTextColor(16, 32, 26);
  doc.setFontSize(8.5);
  const lockText = signOff
    ? `LOCKED & SIGNED OFF: Verified on ${new Date(signOff.signedAt).toLocaleString()} by ${signOff.approverName} (Coordinator: ${signOff.coordinatorName}).`
    : `DRAFT / UNLOCKED: ${evaluation.totalPassed}/${evaluation.totalClauses} clauses passing (${evaluation.overallReadinessPct}% readiness). Sign off in the Compliance Engine to lock this baseline.`;
  doc.text(doc.splitTextToSize(lockText, contentWidth - 8), margin + 4, yRef.y + 6);
  yRef.y += 22;

  // GHG Snapshot
  doc.setFontSize(11);
  doc.setTextColor(16, 32, 26);
  doc.text('GHG Protocol Annualized Inventory Summary', margin, yRef.y);
  yRef.y += 6;
  doc.setFontSize(8.5);
  doc.setTextColor(62, 78, 71);
  doc.text(
    `Scope 1 (est. proxy): ${evaluation.ghg.scope1Tonnes} tCO2e/yr   |   Scope 2 (grid): ${evaluation.ghg.scope2Tonnes} tCO2e/yr (@ ${evaluation.ghg.scope2FactorKgPerKwh} kg/kWh)   |   Scope 3: ${evaluation.ghg.scope3TotalTonnes} tCO2e/yr`,
    margin,
    yRef.y
  );
  yRef.y += 5;
  doc.text(
    `Gross Total: ${evaluation.ghg.totalGrossTonnes} tCO2e/yr   |   Verified Reductions: -${evaluation.ghg.verifiedAvoidedTonnes} tCO2e/yr   |   Verified Data Ratio: ${evaluation.metrics.verifiedPct}%`,
    margin,
    yRef.y
  );
  yRef.y += 9;

  // Frameworks & Clauses
  frameworks.forEach((fw) => {
    ensureSpace(26, yRef);
    doc.setFillColor(246, 248, 245);
    doc.rect(margin, yRef.y - 4, contentWidth, 10, 'F');
    doc.setFontSize(10.5);
    doc.setTextColor(27, 77, 58);
    doc.text(
      `${fw.shortName} — ${fw.name}   (Score: ${fw.score}% · ${fw.passedCount}/${fw.totalClauses} pass)`,
      margin + 2,
      yRef.y + 2.5
    );
    yRef.y += 10;

    fw.clauses.forEach((c) => {
      ensureSpace(18, yRef);
      doc.setFontSize(8.5);
      doc.setTextColor(16, 32, 26);
      const statusLabel = c.status === 'pass' ? '[PASS]' : c.status === 'partial' ? '[PARTIAL]' : '[GAP]';
      doc.text(`${statusLabel} ${c.code} · ${c.title} (${c.score}%)`, margin + 2, yRef.y);
      yRef.y += 4.3;

      doc.setFontSize(7.8);
      doc.setTextColor(82, 99, 91);
      doc.text(`Measured: ${c.measuredMetric}  |  Ref: ${c.regulationRef}`, margin + 4, yRef.y);
      yRef.y += 4;
      const evLines = doc.splitTextToSize(`Evidence: ${c.evidenceSummary}`, contentWidth - 6);
      doc.text(evLines, margin + 4, yRef.y);
      yRef.y += evLines.length * 3.8 + 3;
    });

    yRef.y += 4;
  });

  // Reference Citations
  ensureSpace(34, yRef);
  doc.setFontSize(10);
  doc.setTextColor(16, 32, 26);
  doc.text('Regulatory & Emission Factor Citations', margin, yRef.y);
  yRef.y += 5.5;
  GOV_REFERENCE_SOURCES.forEach((src) => {
    ensureSpace(5, yRef);
    doc.setFontSize(7.4);
    doc.setTextColor(27, 77, 58);
    doc.textWithLink(`${src.shortName} — ${src.title} (${src.keyBenchmark})`, margin, yRef.y, {
      url: src.url,
    });
    yRef.y += 4.2;
  });

  // Sign-Off Blocks
  ensureSpace(32, yRef);
  yRef.y += 10;
  const colW = (contentWidth - 18) / 2;
  doc.setDrawColor(16, 32, 26);
  doc.line(margin, yRef.y, margin + colW, yRef.y);
  doc.line(margin + colW + 18, yRef.y, pageWidth - margin, yRef.y);
  yRef.y += 5;
  doc.setFontSize(8.5);
  doc.setTextColor(16, 32, 26);
  doc.text(signOff?.coordinatorName || coordinatorName, margin, yRef.y);
  doc.text(signOff?.approverName || approverName, margin + colW + 18, yRef.y);
  yRef.y += 4.2;
  doc.setFontSize(7.4);
  doc.setTextColor(82, 99, 91);
  doc.text('Audit Coordinator Signature & Date', margin, yRef.y);
  doc.text('Principal / Approver Signature, Seal & Date', margin + colW + 18, yRef.y);

  doc.save(`earthlytics-compliance-dossier-${selectedFramework}-${evaluation.latestMonth}.pdf`);
}
