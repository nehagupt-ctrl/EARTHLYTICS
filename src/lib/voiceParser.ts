import type { CampusBuilding, ResourceType } from '../types/earthlytics';

export interface ParsedVoiceMeterReading {
  buildingId?: string;
  buildingCode?: string;
  resource?: ResourceType;
  value?: number;
  month?: string;
  notes: string;
}

/**
 * Extracts structured building, resource, reading value, and month from spoken
 * voice transcripts like "Hostel water reading 640 kL morning dial".
 */
export function parseVoiceMeterTranscript(
  rawTranscript: string,
  buildings: CampusBuilding[]
): ParsedVoiceMeterReading {
  const text = rawTranscript.trim();
  const lower = text.toLowerCase();

  let matchedBuilding: CampusBuilding | undefined;
  for (const b of buildings) {
    if (b.isConcept) continue;
    const codeRegex = new RegExp(`\\b${b.code.toLowerCase()}\\b`);
    if (
      codeRegex.test(lower) ||
      lower.includes(b.shortName.toLowerCase()) ||
      lower.includes(b.name.toLowerCase())
    ) {
      matchedBuilding = b;
      break;
    }
  }

  // Friendly campus aliases when someone speaks naturally
  if (!matchedBuilding) {
    const aliases: Array<[RegExp, string]> = [
      [/\b(hostel|dorm|residential)\b/i, 'HST'],
      [/\b(computer lab|cs lab|labs)\b/i, 'CPL'],
      [/\b(library|books)\b/i, 'LIB'],
      [/\b(canteen|cafe|cafeteria|hideout)\b/i, 'CAF'],
      [/\b(auditorium|bmr)\b/i, 'BMR'],
      [/\b(aryabhata)\b/i, 'ARY'],
      [/\b(chanakya)\b/i, 'CHN'],
      [/\b(admin|office)\b/i, 'ADM'],
      [/\b(sports|court|turf|gym)\b/i, 'SPT'],
      [/\b(ratnam|lawn|garden)\b/i, 'RAT'],
    ];
    for (const [pattern, code] of aliases) {
      if (pattern.test(lower)) {
        matchedBuilding = buildings.find((b) => b.code === code && !b.isConcept);
        if (matchedBuilding) break;
      }
    }
  }

  let resource: ResourceType | undefined;
  if (/\b(electricity|power|kwh|mwh|meter|unit|solar|energy)\b/i.test(lower)) {
    resource = 'electricity';
  }
  if (/\b(water|kl|kilolitre|kiloliter|tank|borewell|bwssb)\b/i.test(lower)) {
    resource = 'water';
  }
  if (/\b(waste|compost|garbage|trash|kg|kilogram|wet waste|dry waste)\b/i.test(lower)) {
    resource = 'waste';
  }

  const monthMatch = text.match(/\b(202\d-(?:0[1-9]|1[0-2]))\b/);
  const cleanedForNum = text.replace(/\b202\d-(?:0[1-9]|1[0-2])\b/g, ' ').replace(/,/g, '');
  const numberMatches = cleanedForNum.match(/\b\d+(?:\.\d+)?\b/g);
  const value = numberMatches && numberMatches.length > 0 ? Number(numberMatches[0]) : undefined;

  return {
    buildingId: matchedBuilding?.id,
    buildingCode: matchedBuilding?.code,
    resource,
    value: value !== undefined && Number.isFinite(value) && value > 0 ? value : undefined,
    month: monthMatch?.[1],
    notes: text.slice(0, 240),
  };
}
