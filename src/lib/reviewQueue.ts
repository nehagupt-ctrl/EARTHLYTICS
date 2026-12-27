import type {
  BeforeAfterChangeRecord,
  FieldMeterReading,
  GeoTag,
  ResourceType,
} from '../types/earthlytics';

export type ReviewItemKind = 'qr_scan' | 'bill_scan' | 'change_record';
export type ReviewFilterKind = 'all' | ReviewItemKind;
export type ReviewFilterStatus = 'all' | 'pending' | 'approved' | 'rejected';

export interface ReviewInboxItem {
  key: string;
  id: string;
  kind: ReviewItemKind;
  buildingId: string;
  buildingCode: string;
  resource: ResourceType;
  periodLabel: string;
  primaryMetric: string;
  secondaryMetric?: string;
  title: string;
  notes: string;
  submittedByName: string;
  submittedAt: string;
  approvalStatus: 'pending' | 'approved' | 'rejected';
  hasEvidence: boolean;
  evidenceName?: string;
  evidenceUrl?: string;
  evidenceMimeType?: string;
  geoTag?: GeoTag;
  reviewedNote?: string;
  reviewedBy?: string;
}

export interface ReviewQueueCounts {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  pendingQr: number;
  pendingBills: number;
  pendingChanges: number;
}

export function buildUnifiedReviewInbox(
  fieldReadings: FieldMeterReading[],
  changeRecords: BeforeAfterChangeRecord[],
  buildingCodeById: Record<string, string> = {}
): ReviewInboxItem[] {
  const items: ReviewInboxItem[] = [];

  for (const r of fieldReadings) {
    const kind: ReviewItemKind = r.source === 'bill_scan' ? 'bill_scan' : 'qr_scan';
    items.push({
      key: `field-${r.id}`,
      id: r.id,
      kind,
      buildingId: r.buildingId,
      buildingCode: r.buildingCode,
      resource: r.resource,
      periodLabel: r.month,
      primaryMetric: `${r.value.toLocaleString()} ${r.unit}`,
      title: kind === 'bill_scan' ? `${r.buildingCode} Scanned Utility Bill` : `${r.buildingCode} Field Meter Log`,
      notes: r.notes || 'Submitted without extra notes.',
      submittedByName: r.submittedByName || 'Campus Contributor',
      submittedAt: r.createdAt || '',
      approvalStatus: r.approvalStatus,
      hasEvidence: Boolean(r.hasPhotoProof || r.photoUrl || r.photoFileName),
      evidenceName: r.photoFileName,
      evidenceUrl: r.photoUrl,
      evidenceMimeType: r.photoMimeType,
      geoTag: r.geoTag,
      reviewedNote: r.reviewedNote,
      reviewedBy: r.reviewedBy,
    });
  }

  for (const c of changeRecords) {
    const code = buildingCodeById[c.buildingId] || c.buildingId.toUpperCase();
    const delta = c.beforeValue > 0 ? Math.round(((c.afterValue - c.beforeValue) / c.beforeValue) * 100) : 0;
    const status = c.approvalStatus ?? 'approved';
    items.push({
      key: `change-${c.id}`,
      id: c.id,
      kind: 'change_record',
      buildingId: c.buildingId,
      buildingCode: code,
      resource: c.resource,
      periodLabel: `${c.baselinePeriod} → ${c.afterPeriod}`,
      primaryMetric: `${c.beforeValue.toLocaleString()} → ${c.afterValue.toLocaleString()} ${c.unit}`,
      secondaryMetric: `${delta > 0 ? '+' : ''}${delta}% change`,
      title: c.title,
      notes: c.actionSummary || c.assumptionsNote || 'Before/after conservation record.',
      submittedByName: c.submittedByName || c.ownerName || 'Campus Contributor',
      submittedAt: c.updatedAt || '',
      approvalStatus: status,
      hasEvidence: false,
      reviewedNote: c.reviewedNote,
      reviewedBy: c.reviewedBy,
    });
  }

  const statusOrder = { pending: 0, rejected: 1, approved: 2 } as const;
  return items.sort((a, b) => {
    const orderDiff = statusOrder[a.approvalStatus] - statusOrder[b.approvalStatus];
    if (orderDiff !== 0) return orderDiff;
    return b.submittedAt.localeCompare(a.submittedAt);
  });
}

export function filterReviewInbox(
  items: ReviewInboxItem[],
  statusFilter: ReviewFilterStatus,
  kindFilter: ReviewFilterKind
): ReviewInboxItem[] {
  return items.filter((item) => {
    if (statusFilter !== 'all' && item.approvalStatus !== statusFilter) return false;
    if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
    return true;
  });
}

export function summarizeReviewCounts(items: ReviewInboxItem[]): ReviewQueueCounts {
  let pending = 0;
  let approved = 0;
  let rejected = 0;
  let pendingQr = 0;
  let pendingBills = 0;
  let pendingChanges = 0;

  for (const item of items) {
    if (item.approvalStatus === 'pending') {
      pending += 1;
      if (item.kind === 'qr_scan') pendingQr += 1;
      else if (item.kind === 'bill_scan') pendingBills += 1;
      else pendingChanges += 1;
    } else if (item.approvalStatus === 'approved') {
      approved += 1;
    } else {
      rejected += 1;
    }
  }

  return {
    total: items.length,
    pending,
    approved,
    rejected,
    pendingQr,
    pendingBills,
    pendingChanges,
  };
}
