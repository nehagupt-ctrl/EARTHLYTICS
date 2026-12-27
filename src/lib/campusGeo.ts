import type { CampusBuilding, GeoTag } from '../types/earthlytics';

export interface CampusCoordinates {
  lat: number;
  lng: number;
  geofenceRadiusMeters: number;
}

// ABBS Bengaluru (Andrahalli Main Rd, Bengaluru) reference campus perimeter (~12.9896 N, 77.4962 E)
export const ABBS_CAMPUS_CENTER: GeoTag = {
  lat: 12.9896,
  lng: 77.4962,
};

export const BUILDING_GEO_COORDS: Record<string, CampusCoordinates> = {
  adm: { lat: 12.9894, lng: 77.4962, geofenceRadiusMeters: 120 },
  ary: { lat: 12.9897, lng: 77.4957, geofenceRadiusMeters: 130 },
  chn: { lat: 12.9897, lng: 77.4967, geofenceRadiusMeters: 130 },
  cpl: { lat: 12.9895, lng: 77.4952, geofenceRadiusMeters: 120 },
  lib: { lat: 12.9901, lng: 77.4954, geofenceRadiusMeters: 120 },
  bmr: { lat: 12.9902, lng: 77.4966, geofenceRadiusMeters: 130 },
  caf: { lat: 12.9901, lng: 77.4960, geofenceRadiusMeters: 110 },
  rat: { lat: 12.9898, lng: 77.4961, geofenceRadiusMeters: 120 },
  spt: { lat: 12.9891, lng: 77.4972, geofenceRadiusMeters: 150 },
  hst: { lat: 12.9912, lng: 77.4945, geofenceRadiusMeters: 250 },
  enk: { lat: 12.9896, lng: 77.4961, geofenceRadiusMeters: 120 },
  wsk: { lat: 12.9899, lng: 77.4964, geofenceRadiusMeters: 120 },
  wtk: { lat: 12.9893, lng: 77.4966, geofenceRadiusMeters: 120 },
};

/**
 * Great-circle Haversine distance in meters between two GPS coordinates.
 */
export function computeDistanceMeters(a: GeoTag, b: GeoTag): number {
  const earthRadiusM = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
  return Math.round(earthRadiusM * c);
}

export interface GeofenceVerificationResult {
  status: 'verified_on_site' | 'off_site' | 'unverified';
  distanceMeters?: number;
  allowedRadiusMeters: number;
  message: string;
}

export function verifyCampusGeofence(
  buildingId: string,
  geoTag?: GeoTag | null
): GeofenceVerificationResult {
  const target = BUILDING_GEO_COORDS[buildingId] ?? {
    ...ABBS_CAMPUS_CENTER,
    geofenceRadiusMeters: 200,
  };
  if (!geoTag || !Number.isFinite(geoTag.lat) || !Number.isFinite(geoTag.lng)) {
    return {
      status: 'unverified',
      allowedRadiusMeters: target.geofenceRadiusMeters,
      message: 'GPS not captured yet — tap "Tag GPS Location" for geofence check.',
    };
  }
  const distanceMeters = computeDistanceMeters(target, geoTag);
  const verified = distanceMeters <= target.geofenceRadiusMeters;
  return {
    status: verified ? 'verified_on_site' : 'off_site',
    distanceMeters,
    allowedRadiusMeters: target.geofenceRadiusMeters,
    message: verified
      ? `On-site verified (${distanceMeters} m from ${buildingId.toUpperCase()} meter zone)`
      : `Logged ${distanceMeters.toLocaleString()} m outside ${buildingId.toUpperCase()} zone (${target.geofenceRadiusMeters} m limit)`,
  };
}

export function getCampusSiteMapPosition(building: CampusBuilding): { xPct: number; yPct: number } {
  const xPct = Math.min(92, Math.max(8, Math.round((building.mapX / 1600) * 1000) / 10));
  const yPct = Math.min(90, Math.max(10, Math.round((building.mapY / 900) * 1000) / 10));
  return { xPct, yPct };
}
