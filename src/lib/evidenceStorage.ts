import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from './firebase';
import type { GeoTag } from '../types/earthlytics';

export const MAX_EVIDENCE_BYTES = 4 * 1024 * 1024;
export const MAX_OFFLINE_PREVIEW_BYTES = 480 * 1024;

export function sanitizeEvidenceFileName(rawName: string): string {
  const baseName = rawName.split(/[\\/]/).pop() || '';
  const cleaned = baseName
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^[._]+|[._]+$/g, '');
  return (cleaned || 'meter_evidence.jpg').slice(0, 80);
}

export function buildStorageEvidencePath(
  uid: string,
  source: 'qr_scan' | 'bill_scan' | 'manual',
  fileName: string,
  uniqueId = `${Date.now()}`
): string {
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '') || 'anonymous';
  const safeName = sanitizeEvidenceFileName(fileName);
  return `evidence/${safeUid}/${source}_${uniqueId}_${safeName}`;
}

export function formatGeoTag(geo?: GeoTag | null): string {
  if (!geo || !Number.isFinite(geo.lat) || !Number.isFinite(geo.lng)) return '';
  const latDir = geo.lat >= 0 ? 'N' : 'S';
  const lngDir = geo.lng >= 0 ? 'E' : 'W';
  const acc =
    typeof geo.accuracyMeters === 'number' && Number.isFinite(geo.accuracyMeters)
      ? ` (±${Math.round(geo.accuracyMeters)}m)`
      : '';
  return `${Math.abs(geo.lat).toFixed(4)}° ${latDir}, ${Math.abs(geo.lng).toFixed(4)}° ${lngDir}${acc}`;
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const commaIdx = dataUrl.indexOf(',');
  const header = commaIdx >= 0 ? dataUrl.slice(0, commaIdx) : '';
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const mimeMatch = header.match(/data:([^;]+);base64/i);
  const mimeType = mimeMatch?.[1] || 'image/jpeg';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export interface PreparedEvidenceAsset {
  blob: Blob;
  dataUrl?: string;
  mimeType: string;
  fileName: string;
  byteSize: number;
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Could not read evidence file.'));
    reader.readAsDataURL(blob);
  });
}

export async function prepareEvidenceFile(
  file: File,
  options: { maxDimension?: number; quality?: number } = {}
): Promise<PreparedEvidenceAsset> {
  const maxDimension = options.maxDimension ?? 1400;
  const quality = options.quality ?? 0.78;
  const safeName = sanitizeEvidenceFileName(file.name);

  // PDFs or small non-raster files pass through directly without canvas conversion
  if (file.type === 'application/pdf' || !file.type.startsWith('image/')) {
    if (file.size > MAX_EVIDENCE_BYTES) {
      throw new Error('Evidence file must be 4 MB or smaller.');
    }
    const dataUrl = file.size <= MAX_OFFLINE_PREVIEW_BYTES ? await readBlobAsDataUrl(file) : undefined;
    return {
      blob: file,
      dataUrl,
      mimeType: file.type || 'application/pdf',
      fileName: safeName,
      byteSize: file.size,
    };
  }

  // Compress images client-side on an offscreen canvas to preserve meter clarity under ~350 KB
  const sourceDataUrl = await readBlobAsDataUrl(file);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode selected image.'));
    el.src = sourceDataUrl;
  });

  const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
  const targetWidth = Math.max(1, Math.round((img.width || 1) * scale));
  const targetHeight = Math.max(1, Math.round((img.height || 1) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      blob: file,
      dataUrl: sourceDataUrl.length <= MAX_OFFLINE_PREVIEW_BYTES ? sourceDataUrl : undefined,
      mimeType: file.type || 'image/jpeg',
      fileName: safeName,
      byteSize: file.size,
    };
  }

  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
  const outMime = 'image/jpeg';
  const compressedBlob = await new Promise<Blob>((resolve) => {
    canvas.toBlob(
      (b) => resolve(b || file),
      outMime,
      quality
    );
  });

  const outName = safeName.replace(/\.[a-z0-9]+$/i, '') + '.jpg';
  const compressedDataUrl =
    compressedBlob.size <= MAX_OFFLINE_PREVIEW_BYTES ? await readBlobAsDataUrl(compressedBlob) : undefined;

  return {
    blob: compressedBlob,
    dataUrl: compressedDataUrl,
    mimeType: compressedBlob.type || outMime,
    fileName: outName,
    byteSize: compressedBlob.size,
  };
}

export function captureCurrentGeoTag(timeoutMs = 5000): Promise<GeoTag | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, timeoutMs + 250);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracyMeters: Math.round(pos.coords.accuracy),
        });
      },
      () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(null);
      },
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60_000 }
    );
  });
}

export async function uploadEvidenceToStorage(params: {
  uid: string;
  source: 'qr_scan' | 'bill_scan' | 'manual';
  blob: Blob;
  fileName: string;
  mimeType: string;
  docId?: string;
}): Promise<{
  photoUrl?: string;
  storagePath?: string;
  uploadStatus: 'uploaded' | 'local_fallback';
  error?: string;
}> {
  const storagePath = buildStorageEvidencePath(params.uid, params.source, params.fileName, params.docId);
  try {
    const fileRef = ref(storage, storagePath);
    await uploadBytes(fileRef, params.blob, {
      contentType: params.mimeType,
      customMetadata: {
        source: params.source,
        uploadedBy: params.uid,
      },
    });
    const photoUrl = await getDownloadURL(fileRef);
    return {
      photoUrl,
      storagePath,
      uploadStatus: 'uploaded',
    };
  } catch (err) {
    return {
      uploadStatus: 'local_fallback',
      error: err instanceof Error ? err.message : 'Storage upload unavailable',
    };
  }
}
