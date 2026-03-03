import type {
  RescueStation,
  RescueStationListItem,
  RescueStationPhoto,
  RescueStationRegion,
  RescueStationStatus,
} from '#shared/types';

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object') {
    return null;
  }
  return value as Record<string, unknown>;
}

function asNullableString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asNullableNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return null;
}

function asBoolean(value: unknown): boolean {
  return value === true;
}

function asStatus(value: unknown): RescueStationStatus {
  if (value === 'approved' || value === 'rejected') {
    return value;
  }
  return 'pending';
}

export const RESCUE_STATION_REGION_SELECT = 'key,name_cs,name_en,sort_order' as const;

export const RESCUE_STATION_LIST_SELECT =
  'id,slug,name,region_key,address,phone,email,map_lat,map_lng,cover_image_url,status' as const;

export const RESCUE_STATION_DETAIL_SELECT =
  'id,slug,name,status,region_key,station_type,address,coverage_area,phone,email,website_url,source_url,source_region_label,map_lat,map_lng,map_label,cover_image_url,submitted_by_user_id,submitted_by_name,submitted_by_email,submitted_by_phone,moderation_note,approved_by_user_id,approved_at,is_seeded,created_at,updated_at' as const;

export const RESCUE_STATION_PHOTO_SELECT =
  'id,rescue_station_id,image_url,thumb_url,alt,sort_order,created_at' as const;

export function mapRescueStationRegionRow(row: unknown): RescueStationRegion | null {
  const record = asRecord(row);
  if (!record) {
    return null;
  }
  const key = asNullableString(record.key);
  const nameCs = asNullableString(record.name_cs);
  const nameEn = asNullableString(record.name_en);
  const sortOrder = asNullableNumber(record.sort_order);
  if (!key || !nameCs || !nameEn || sortOrder == null) {
    return null;
  }
  return {
    key: key as RescueStationRegion['key'],
    name_cs: nameCs,
    name_en: nameEn,
    sort_order: sortOrder,
  };
}

export function mapRescueStationRegionRows(rows: unknown): RescueStationRegion[] {
  if (!Array.isArray(rows)) {
    return [];
  }
  const regions = rows
    .map((row) => mapRescueStationRegionRow(row))
    .filter((row): row is RescueStationRegion => row !== null);
  const ordered: RescueStationRegion[] = [];
  for (const region of regions) {
    let insertIndex = ordered.length;
    for (let index = 0; index < ordered.length; index += 1) {
      if (region.sort_order < ordered[index].sort_order) {
        insertIndex = index;
        break;
      }
    }
    ordered.splice(insertIndex, 0, region);
  }
  return ordered;
}

export function mapRescueStationListRow(row: unknown): RescueStationListItem | null {
  const record = asRecord(row);
  if (!record) {
    return null;
  }

  const id = asNullableNumber(record.id);
  const slug = asNullableString(record.slug);
  const name = asNullableString(record.name);
  const regionKey = asNullableString(record.region_key);

  if (id == null || !slug || !name || !regionKey) {
    return null;
  }

  return {
    id,
    slug,
    name,
    region_key: regionKey as RescueStationListItem['region_key'],
    address: asNullableString(record.address),
    cover_image_url: asNullableString(record.cover_image_url),
    email: asNullableString(record.email),
    map_lat: asNullableNumber(record.map_lat),
    map_lng: asNullableNumber(record.map_lng),
    phone: asNullableString(record.phone),
  };
}

export function mapRescueStationListRows(rows: unknown): RescueStationListItem[] {
  if (!Array.isArray(rows)) {
    return [];
  }

  return rows.map((row) => mapRescueStationListRow(row)).filter((row): row is RescueStationListItem => row !== null);
}

export function mapRescueStationPhotoRow(row: unknown): RescueStationPhoto | null {
  const record = asRecord(row);
  if (!record) {
    return null;
  }

  const id = asNullableNumber(record.id);
  const stationId = asNullableNumber(record.rescue_station_id);
  const imageUrl = asNullableString(record.image_url);
  const sortOrder = asNullableNumber(record.sort_order);
  const createdAt = asNullableString(record.created_at);

  if (id == null || stationId == null || !imageUrl || sortOrder == null || !createdAt) {
    return null;
  }

  return {
    id,
    rescue_station_id: stationId,
    image_url: imageUrl,
    thumb_url: asNullableString(record.thumb_url),
    alt: asNullableString(record.alt),
    sort_order: sortOrder,
    created_at: createdAt,
  };
}

export function mapRescueStationPhotoRows(rows: unknown): RescueStationPhoto[] {
  if (!Array.isArray(rows)) {
    return [];
  }

  const photos = rows
    .map((row) => mapRescueStationPhotoRow(row))
    .filter((row): row is RescueStationPhoto => row !== null);
  const ordered: RescueStationPhoto[] = [];
  for (const photo of photos) {
    let insertIndex = ordered.length;
    for (let index = 0; index < ordered.length; index += 1) {
      if (photo.sort_order < ordered[index].sort_order) {
        insertIndex = index;
        break;
      }
    }
    ordered.splice(insertIndex, 0, photo);
  }
  return ordered;
}

export function mapRescueStationDetailRow(row: unknown): RescueStation | null {
  const record = asRecord(row);
  if (!record) {
    return null;
  }

  const id = asNullableNumber(record.id);
  const slug = asNullableString(record.slug);
  const name = asNullableString(record.name);
  const regionKey = asNullableString(record.region_key);
  const createdAt = asNullableString(record.created_at);
  const updatedAt = asNullableString(record.updated_at);

  if (id == null || !slug || !name || !regionKey || !createdAt || !updatedAt) {
    return null;
  }

  return {
    id,
    slug,
    name,
    status: asStatus(record.status),
    region_key: regionKey as RescueStation['region_key'],
    station_type: asNullableString(record.station_type),
    address: asNullableString(record.address),
    coverage_area: asNullableString(record.coverage_area),
    phone: asNullableString(record.phone),
    email: asNullableString(record.email),
    website_url: asNullableString(record.website_url),
    source_url: asNullableString(record.source_url),
    source_region_label: asNullableString(record.source_region_label),
    map_lat: asNullableNumber(record.map_lat),
    map_lng: asNullableNumber(record.map_lng),
    map_label: asNullableString(record.map_label),
    cover_image_url: asNullableString(record.cover_image_url),
    submitted_by_user_id: asNullableString(record.submitted_by_user_id),
    submitted_by_name: asNullableString(record.submitted_by_name),
    submitted_by_email: asNullableString(record.submitted_by_email),
    submitted_by_phone: asNullableString(record.submitted_by_phone),
    moderation_note: asNullableString(record.moderation_note),
    approved_by_user_id: asNullableString(record.approved_by_user_id),
    approved_at: asNullableString(record.approved_at),
    is_seeded: asBoolean(record.is_seeded),
    created_at: createdAt,
    updated_at: updatedAt,
  };
}
