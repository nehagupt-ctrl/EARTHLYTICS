import test from 'node:test';
import assert from 'node:assert/strict';
import { buildUnifiedReviewInbox, filterReviewInbox, summarizeReviewCounts } from './reviewQueue.ts';
import type { BeforeAfterChangeRecord, FieldMeterReading } from '../types/earthlytics.ts';

test('buildUnifiedReviewInbox prioritizes pending items across QR, bills, and change records', () => {
  const readings: FieldMeterReading[] = [
    {
      id: 'fld-1',
      buildingId: 'adm',
      buildingCode: 'ADM',
      resource: 'electricity',
      month: '2026-12',
      value: 14200,
      unit: 'kWh',
      notes: 'BESCOM Dec bill',
      hasPhotoProof: true,
      photoFileName: 'bescom.pdf',
      photoUrl: 'https://firebasestorage.googleapis.com/example.pdf',
      source: 'bill_scan',
      approvalStatus: 'pending',
      submittedByUid: 'u1',
      submittedByName: 'Ananya',
      createdAt: '2026-12-26T09:00:00Z',
    },
    {
      id: 'fld-2',
      buildingId: 'hst',
      buildingCode: 'HST',
      resource: 'water',
      month: '2026-12',
      value: 520,
      unit: 'kL',
      notes: 'Hostel meter dial',
      hasPhotoProof: true,
      source: 'qr_scan',
      approvalStatus: 'approved',
      submittedByUid: 'u2',
      submittedByName: 'Karthik',
      createdAt: '2026-12-26T10:00:00Z',
    },
  ];

  const changes: BeforeAfterChangeRecord[] = [
    {
      id: 'chg-1',
      title: 'LED Retrofit Lab Wing',
      buildingId: 'cpl',
      resource: 'electricity',
      baselinePeriod: '2026-10',
      afterPeriod: '2026-12',
      beforeValue: 18000,
      afterValue: 14400,
      unit: 'kWh',
      occupancyAtBaseline: 240,
      occupancyAtAfter: 240,
      floorAreaSqm: 1200,
      actionSummary: 'Swapped 120 fixtures',
      ownerName: 'Prof. Arvind',
      departmentCode: 'CSE',
      status: 'in_progress',
      assumptionsNote: 'Constant schedule',
      approvalStatus: 'pending',
      updatedAt: '2026-12-26T11:00:00Z',
    },
  ];

  const inbox = buildUnifiedReviewInbox(readings, changes, { cpl: 'CPL' });
  assert.equal(inbox.length, 3);
  assert.equal(inbox[0].approvalStatus, 'pending');
  assert.equal(inbox[0].id, 'chg-1');
  assert.equal(inbox[1].id, 'fld-1');
  assert.equal(inbox[2].approvalStatus, 'approved');

  const counts = summarizeReviewCounts(inbox);
  assert.equal(counts.pending, 2);
  assert.equal(counts.pendingBills, 1);
  assert.equal(counts.pendingChanges, 1);
  assert.equal(counts.pendingQr, 0);

  const billsOnly = filterReviewInbox(inbox, 'pending', 'bill_scan');
  assert.equal(billsOnly.length, 1);
  assert.equal(billsOnly[0].evidenceUrl, 'https://firebasestorage.googleapis.com/example.pdf');
});
