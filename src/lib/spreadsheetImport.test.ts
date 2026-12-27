import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractBearerToken,
  normalizeImportedSheetObjects,
  parseCsvLine,
  parseCsvToObjects,
  sanitizeSpreadsheetCell,
  unwrapExcelCellValue,
} from './spreadsheetImport';

test('parseCsvLine respects quoted commas and escaped double quotes', () => {
  const row = parseCsvLine('ADM,2026-12,electricity,14250,"Peak ""summer"" meter, wing B"');
  assert.deepEqual(row, ['ADM', '2026-12', 'electricity', '14250', 'Peak "summer" meter, wing B']);
});

test('parseCsvToObjects strips BOM, ignores blank lines, and maps columns', () => {
  const csv = [
    '\uFEFFBuildingCode,Month,Resource,Value,Notes',
    'adm,2026-12,electricity,14250,"Verified BESCOM bill"',
    '',
    'CPL,Dec 2026,water,4500,Litres reading',
  ].join('\n');

  const rows = parseCsvToObjects(csv);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].BuildingCode, 'adm');
  assert.equal(rows[1].Month, 'Dec 2026');
});

test('normalizeImportedSheetObjects standardizes units, dates, and filters invalid values', () => {
  const rows = normalizeImportedSheetObjects([
    { BuildingCode: 'cpl', Period: 'Dec 2026', Type: 'power', Reading: '17.2', Unit: 'MWh', Note: 'Exam labs' },
    { BuildingCode: 'hst', Month: '2026-12', Resource: 'water', Value: 45000, Unit: 'L', Notes: 'Block tank' },
    { BuildingCode: 'adm', Month: '2026-12', Resource: 'waste', Value: -10, Notes: 'Invalid negative' },
    { BuildingCode: 'adm', Month: 'bad-month', Resource: 'electricity', Value: 100 },
    { BuildingCode: 'adm', Month: '2026-12', Resource: 'electricity', Value: 999999999 },
  ]);

  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0].buildingCode, 'CPL');
  assert.equal(rows[0].month, '2026-12');
  assert.equal(rows[0].resource, 'electricity');
  assert.equal(rows[0].value, 17200);
  assert.equal(rows[1].resource, 'water');
  assert.equal(rows[1].value, 45);
});

test('sanitizeSpreadsheetCell neutralizes formula injection prefixes without altering numbers', () => {
  assert.equal(sanitizeSpreadsheetCell('=CMD("calc")'), '\'=CMD("calc")');
  assert.equal(sanitizeSpreadsheetCell('+1+1'), '\'+1+1');
  assert.equal(sanitizeSpreadsheetCell('-500'), '\'-500');
  assert.equal(sanitizeSpreadsheetCell('@SUM(A1:A2)'), '\'@SUM(A1:A2)');
  assert.equal(sanitizeSpreadsheetCell(14250), 14250);
  assert.equal(sanitizeSpreadsheetCell('Verified BESCOM meter'), 'Verified BESCOM meter');
});

test('unwrapExcelCellValue extracts formula results, richText, Dates, and hyperlinks', () => {
  assert.equal(unwrapExcelCellValue({ result: 420, formula: 'SUM(A1:A2)' }), 420);
  assert.equal(unwrapExcelCellValue({ richText: [{ text: 'BESCOM ' }, { text: 'HT-2b' }] }), 'BESCOM HT-2b');
  assert.equal(unwrapExcelCellValue({ text: 'https://abbs.edu.in' }), 'https://abbs.edu.in');
  assert.equal(unwrapExcelCellValue(new Date('2026-12-01T00:00:00Z')), '2026-12');
});

test('extractBearerToken validates Authorization header cleanly', () => {
  assert.equal(extractBearerToken('Bearer eyJhbGciOiJSUzI1NiJ9.abc.def'), 'eyJhbGciOiJSUzI1NiJ9.abc.def');
  assert.equal(extractBearerToken('bearer  token_123 '), 'token_123');
  assert.equal(extractBearerToken('Basic dXNlcjpwYXNz'), null);
  assert.equal(extractBearerToken('Bearer '), null);
  assert.equal(extractBearerToken(undefined), null);
});
