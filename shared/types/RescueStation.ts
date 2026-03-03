export const RESCUE_STATION_REGION_KEYS = [
  'west_bohemia',
  'northwest_bohemia',
  'central_bohemia',
  'south_bohemia',
  'northeast_bohemia',
  'bohemian_moravian_border',
  'north_moravia_silesia',
  'south_central_moravia',
] as const;

export type RescueStationRegionKey = (typeof RESCUE_STATION_REGION_KEYS)[number];

export type RescueStationStatus = 'pending' | 'approved' | 'rejected';

export interface RescueStationRegion {
  key: RescueStationRegionKey;
  name_cs: string;
  name_en: string;
  sort_order: number;
}

export interface RescueStationPhoto {
  id: number;
  rescue_station_id: number;
  image_url: string;
  thumb_url: string | null;
  alt: string | null;
  sort_order: number;
  created_at: string;
}

export interface RescueStation {
  id: number;
  slug: string;
  name: string;
  status: RescueStationStatus;
  region_key: RescueStationRegionKey;
  station_type: string | null;
  address: string | null;
  coverage_area: string | null;
  phone: string | null;
  email: string | null;
  website_url: string | null;
  source_url: string | null;
  source_region_label: string | null;
  map_lat: number | null;
  map_lng: number | null;
  map_label: string | null;
  cover_image_url: string | null;
  submitted_by_user_id: string | null;
  submitted_by_name: string | null;
  submitted_by_email: string | null;
  submitted_by_phone: string | null;
  moderation_note: string | null;
  approved_by_user_id: string | null;
  approved_at: string | null;
  is_seeded: boolean;
  created_at: string;
  updated_at: string;
  photos?: RescueStationPhoto[];
}

export interface RescueStationListItem {
  id: number;
  slug: string;
  name: string;
  region_key: RescueStationRegionKey;
  address: string | null;
  phone: string | null;
  email: string | null;
  map_lat: number | null;
  map_lng: number | null;
  cover_image_url: string | null;
}

export interface RescueStationRegistrationInput {
  name: string;
  region_key: RescueStationRegionKey;
  station_type?: string;
  address: string;
  coverage_area?: string;
  phone: string;
  email: string;
  website_url?: string;
  source_url?: string;
  source_region_label?: string;
  map_lat?: number;
  map_lng?: number;
  map_label?: string;
  cover_image_url?: string;
  submitted_by_name?: string;
  submitted_by_email?: string;
  submitted_by_phone?: string;
  moderation_note?: string;
}

export interface RescueStationAdminUpsertInput {
  slug?: string;
  name: string;
  status?: RescueStationStatus;
  region_key: RescueStationRegionKey;
  station_type?: string;
  address?: string;
  coverage_area?: string;
  phone?: string;
  email?: string;
  website_url?: string;
  source_url?: string;
  source_region_label?: string;
  map_lat?: number;
  map_lng?: number;
  map_label?: string;
  cover_image_url?: string;
  moderation_note?: string;
  approved_at?: string | null;
  approved_by_user_id?: string | null;
  photos?: Array<{
    alt?: string;
    image_url: string;
    sort_order?: number;
    thumb_url?: string;
  }>;
}
