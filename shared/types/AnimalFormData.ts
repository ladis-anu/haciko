import type { AnimalType } from './AnimalType';
import type { ListingTier } from './Promotion';

export interface AnimalFormData {
  event_type: 'lost' | 'found';
  animal_type: AnimalType;
  breed_id: number | null;
  name: string | null;
  gender: 'male' | 'female' | 'unknown' | null;
  color: string | null;
  color_codes?: Array<string> | null;
  age: number | null;
  size: 'tiny' | 'small' | 'medium' | 'large' | null;
  reward: number | null;
  event_date: string | null;
  region_id: number | null;
  district_id: number | null;
  city: string | null;
  street: string | null;
  zip: string | null;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  additional_comment?: string | null;
  photo_urls: Array<string> | null;
  photo_url: string | null;
  listing_tier?: ListingTier | null;
}

export interface AnimalDetail extends AnimalFormData {
  id: number;
  status: string | null;
  last_seen: string | null;
}
