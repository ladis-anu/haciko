import type { RescueStationListItem } from '#shared/types';

export interface GeoCoordinates {
  lat: number;
  lng: number;
}

export interface NearestRescueStation {
  distanceKm: number;
  station: RescueStationListItem;
}

const EARTH_RADIUS_KM = 6_371;

function toRadians(value: number): number {
  return (value * Math.PI) / 180;
}

function isValidLatitude(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= -90 && value <= 90;
}

function isValidLongitude(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= -180 && value <= 180;
}

export function isValidCoordinates(value: unknown): value is GeoCoordinates {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const coords = value as { lat?: unknown; lng?: unknown };
  return isValidLatitude(coords.lat) && isValidLongitude(coords.lng);
}

export function haversineDistanceKm(from: GeoCoordinates, to: GeoCoordinates): number {
  const latDelta = toRadians(to.lat - from.lat);
  const lngDelta = toRadians(to.lng - from.lng);

  const lat1 = toRadians(from.lat);
  const lat2 = toRadians(to.lat);

  const sinLat = Math.sin(latDelta / 2);
  const sinLng = Math.sin(lngDelta / 2);
  const root = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;

  const arc = 2 * Math.atan2(Math.sqrt(root), Math.sqrt(1 - root));
  return EARTH_RADIUS_KM * arc;
}

export function findNearestRescueStation(
  stations: RescueStationListItem[],
  from: GeoCoordinates | null,
): NearestRescueStation | null {
  if (!from || stations.length === 0) {
    return null;
  }

  let nearest: NearestRescueStation | null = null;

  for (const station of stations) {
    if (!isValidLatitude(station.map_lat) || !isValidLongitude(station.map_lng)) {
      continue;
    }

    const distanceKm = haversineDistanceKm(from, {
      lat: station.map_lat,
      lng: station.map_lng,
    });

    if (!nearest) {
      nearest = { distanceKm, station };
      continue;
    }

    if (distanceKm < nearest.distanceKm) {
      nearest = { distanceKm, station };
      continue;
    }

    if (distanceKm === nearest.distanceKm) {
      const currentName = station.name.trim().toLocaleLowerCase('cs');
      const nearestName = nearest.station.name.trim().toLocaleLowerCase('cs');
      if (currentName < nearestName) {
        nearest = { distanceKm, station };
      }
    }
  }

  return nearest;
}
