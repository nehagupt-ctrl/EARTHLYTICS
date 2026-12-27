import {
  normalizeMonthString,
  normalizeResourceType,
  standardizeReadingValue,
} from './auditWorkflow';
import type { ResourceType } from '../types/earthlytics';

export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 5000;
export const MAX_IMPORT_VALUE = 10_000_000;

export interface ImportedLogRow {
  buildingCode: string;
  month: string;
  resource: ResourceType;
  value: number;
  notes?: string;
}

/**
 * Neutralize spreadsheet formula injection payloads when exporting strings into CSV or Excel cells.
 */
export function sanitizeSpreadsheetCell(value: unknown): string | number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }
  if (value === null || value === undefined) {
    return '';
  }
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

/**
 * Extract a trimmed Bearer token from an Authorization header value.
 */
export function extractBearerToken(authHeader?: string | null): string | null {
  if (!authHeader || typeof authHeader !== 'string') return null;
  const match = authHeader.match(/^\s*Bearer\s+(\S+)\s*$/i);
  if (!match || !match[1]) return null;
  return match[1].trim() || null;
}

/**
 * Parse a single CSV line handling double-quoted cells and escaped "" quotes.
 */
export function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

/**
 * Parse CSV text into row objects keyed by header name, guarding against BOM and huge files.
 */
export function parseCsvToObjects(
  csvText: string,
  maxRows: number = MAX_IMPORT_ROWS
): Record<string, unknown>[] {
  const cleaned = csvText.replace(/^\uFEFF/, '');
  const lines = cleaned
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0]).map((h) => h.trim());
  const rows: Record<string, unknown>[] = [];

  for (let i = 1; i < lines.length && rows.length < maxRows; i += 1) {
    const values = parseCsvLine(lines[i]);
    if (values.every((v) => v === '')) continue;

    const record: Record<string, unknown> = {};
    headers.forEach((header, idx) => {
      if (header) {
        record[header] = values[idx] ?? '';
      }
    });
    rows.push(record);
  }

  return rows;
}

/**
 * Normalize ExcelJS cell values (primitives, Date instances, richText, formula result, or hyperlink text).
 */
export function unwrapExcelCellValue(raw: unknown): unknown {
  if (raw === null || raw === undefined) return '';
  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) return '';
    const year = raw.getUTCFullYear();
    const month = String(raw.getUTCMonth() + 1).padStart(2, '0');
    return `${year}-${month}`;
  }
  if (typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if ('result' in obj && obj.result !== undefined) {
      return unwrapExcelCellValue(obj.result);
    }
    if (Array.isArray(obj.richText)) {
      return obj.richText
        .map((part) => (typeof (part as { text?: unknown }).text === 'string' ? (part as { text: string }).text : ''))
        .join('');
    }
    if (typeof obj.text === 'string') {
      return obj.text;
    }
  }
  return raw;
}

/**
 * Validate and normalize parsed CSV/XLSX objects into uniform ImportedLogRow entries.
 */
export function normalizeImportedSheetObjects(
  rawRows: Record<string, unknown>[],
  maxRows: number = MAX_IMPORT_ROWS
): ImportedLogRow[] {
  const results: ImportedLogRow[] = [];

  for (const row of rawRows.slice(0, maxRows)) {
    const buildingCode = String(
      row.BuildingCode ?? row.buildingCode ?? row.Building ?? row.code ?? row.Code ?? ''
    )
      .trim()
      .toUpperCase();

    const rawMonth = String(row.Month ?? row.month ?? row.Period ?? row.period ?? '').trim();
    const month = /^\d{4}-\d{2}$/.test(rawMonth) ? rawMonth : normalizeMonthString(rawMonth);

    const rawResource = String(row.Resource ?? row.resource ?? row.Type ?? row.type ?? '').trim();
    const resource = normalizeResourceType(rawResource);

    const numericRaw = Number(
      String(row.Value ?? row.value ?? row.Reading ?? row.reading ?? '')
        .replace(/,/g, '')
        .trim()
    );

    if (
      !buildingCode ||
      !month ||
      !resource ||
      !Number.isFinite(numericRaw) ||
      numericRaw < 0 ||
      numericRaw > MAX_IMPORT_VALUE
    ) {
      continue;
    }

    const rawUnit = String(row.Unit ?? row.unit ?? '').trim();
    const rawNotes = String(row.Notes ?? row.notes ?? row.Note ?? row.note ?? '').trim();

    if (rawUnit) {
      const converted = standardizeReadingValue(resource, numericRaw, rawUnit);
      if (converted.error || converted.value > MAX_IMPORT_VALUE) {
        continue;
      }
      const notes = [rawNotes, converted.conversionNote].filter(Boolean).join(' · ');
      results.push({
        buildingCode,
        month,
        resource,
        value: converted.value,
        notes,
      });
    } else {
      results.push({
        buildingCode,
        month,
        resource,
        value: numericRaw,
        notes: rawNotes,
      });
    }
  }

  return results;
}
