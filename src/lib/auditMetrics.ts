import type { AuditLog, CampusBuilding, OccupancyPeriod, ResourceType } from '../types/earthlytics';

export function matchOccupancyPeriod(
  month: string,
  periods: OccupancyPeriod[]
): OccupancyPeriod | undefined {
  // Match explicit YYYY-MM inside dateRange (e.g., '2026-08-01 to 2026-11-30')
  const matched = periods.find((p) => {
    const parts = p.dateRange.split('to').map((s) => s.trim());
    if (parts.length !== 2) return false;
    const startYm = parts[0].slice(0, 7);
    const endYm = parts[1].slice(0, 7);
    return month >= startYm && month <= endYm;
  });
  return matched || periods[0];
}

export function getPeakHeadcount(periods: OccupancyPeriod[]): number {
  if (periods.length === 0) return 2315;
  return Math.max(
    1,
    ...periods.map((p) => p.activeStudents + p.activeStaff)
  );
}

export function getActiveOccupancyFactor(
  month: string,
  periods: OccupancyPeriod[]
): {
  period: OccupancyPeriod | undefined;
  activeTotal: number;
  peakTotal: number;
  factor: number;
} {
  const period = matchOccupancyPeriod(month, periods);
  const peakTotal = getPeakHeadcount(periods);
  const activeTotal = period ? period.activeStudents + period.activeStaff : peakTotal;
  const factor = Math.max(0.2, Math.min(1.5, activeTotal / peakTotal));
  return { period, activeTotal, peakTotal, factor };
}

export function computeRollingBaseline(
  logs: AuditLog[],
  buildingId: string,
  resource: ResourceType,
  targetMonth: string
): {
  actualValue: number;
  baselineMean: number;
  baselineStdDev: number;
  zScore: number;
  deviationPct: number;
  windowMonths: string[];
  hasActual: boolean;
} {
  const buildingLogs = logs
    .filter((l) => l.buildingId === buildingId && l.resource === resource)
    .sort((a, b) => a.month.localeCompare(b.month));

  const actualEntry = buildingLogs.find((l) => l.month === targetMonth);
  const prior = buildingLogs.filter((l) => l.month < targetMonth);
  const window = prior.slice(-5);

  const actualValue = actualEntry?.value ?? 0;
  if (window.length === 0) {
    return {
      actualValue,
      baselineMean: actualValue,
      baselineStdDev: 0,
      zScore: 0,
      deviationPct: 0,
      windowMonths: [],
      hasActual: Boolean(actualEntry),
    };
  }

  const mean = window.reduce((s, r) => s + r.value, 0) / window.length;
  const variance =
    window.reduce((s, r) => s + (r.value - mean) ** 2, 0) / Math.max(1, window.length);
  const stdDev = Math.sqrt(variance);
  const deviationPct = mean > 0 ? ((actualValue - mean) / mean) * 100 : 0;
  const zScore = stdDev > 0 ? (actualValue - mean) / stdDev : 0;

  return {
    actualValue,
    baselineMean: Math.round(mean),
    baselineStdDev: Number(stdDev.toFixed(1)),
    zScore: Number(zScore.toFixed(2)),
    deviationPct: Number(deviationPct.toFixed(1)),
    windowMonths: window.map((w) => w.month),
    hasActual: Boolean(actualEntry),
  };
}

export function getRecordTypeLabel(b: CampusBuilding | undefined): string {
  if (!b) return 'Campus record';
  if (b.isConcept) return 'Concept estimate';
  if (b.isNearCampusRef) return 'Near-campus ref';
  return 'Verified baseline';
}
