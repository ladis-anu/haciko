import type { PromotionJobType, PromotionStatus } from '#shared/types';

export interface PromotionJobRow {
  attempts: number;
  id: number;
  job_type: PromotionJobType;
  max_attempts: number;
  payload: Record<string, unknown> | null;
  promotion_id: number;
  status: 'queued' | 'processing' | 'retry' | 'done' | 'failed';
}

export interface PromotionRow {
  animal_id: number;
  end_at: string | null;
  id: number;
  last_error: string | null;
  locale: string | null;
  meta_ad_id: string | null;
  meta_ad_set_id: string | null;
  meta_campaign_id: string | null;
  meta_creative_id: string | null;
  payment_status: string | null;
  plan_code: string;
  promotion_status: string | null;
  retry_count: number | null;
  start_at: string | null;
  stripe_checkout_session_id: string | null;
  target_address: string | null;
  target_lat: number | null;
  target_lng: number | null;
  user_id: string;
}

export interface AnimalRow {
  city: string | null;
  event_type: 'lost' | 'found' | null;
  id: number;
  name: string | null;
  photo_url: string | null;
  status: string | null;
  street: string | null;
  zip: string | null;
}

export const PROMOTION_SELECT_COLUMNS =
  'id,animal_id,user_id,plan_code,payment_status,promotion_status,stripe_checkout_session_id,target_lat,target_lng,target_address,start_at,end_at,retry_count,last_error,meta_campaign_id,meta_ad_set_id,meta_ad_id,meta_creative_id,locale' as const;

export const ANIMAL_SELECT_COLUMNS = 'id,name,city,street,zip,status,event_type,photo_url' as const;
