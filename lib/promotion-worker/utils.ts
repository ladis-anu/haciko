import type { SupabaseClient } from '@supabase/supabase-js';

import type { PromotionStatus } from '#shared/types';

import type { AnimalRow, PromotionRow } from './types';
import { ANIMAL_SELECT_COLUMNS, PROMOTION_SELECT_COLUMNS } from './types';

const DEFAULT_LOCALE = 'cs';

function isPromotionStatus(value: string | null | undefined): value is PromotionStatus {
  return (
    value === 'none' ||
    value === 'queued' ||
    value === 'launching' ||
    value === 'active' ||
    value === 'stopped_saved' ||
    value === 'completed' ||
    value === 'failed'
  );
}

export function normalizePromotionStatus(value: string | null | undefined): PromotionStatus {
  if (isPromotionStatus(value)) {
    return value;
  }
  return 'none';
}

export function getCronSecretFromRequest(req: Request): string | null {
  const fromHeader = req.headers.get('x-internal-cron-secret')?.trim();
  if (fromHeader) {
    return fromHeader;
  }

  const authHeader = req.headers.get('authorization')?.trim();
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.slice('Bearer '.length).trim() || null;
  }

  return null;
}

export function addMinutes(input: Date, minutes: number): Date {
  return new Date(input.getTime() + minutes * 60 * 1000);
}

export function addDays(input: Date, days: number): Date {
  return new Date(input.getTime() + days * 24 * 60 * 60 * 1000);
}

export function retryDelayMinutes(attempts: number): number {
  const exponent = Math.max(0, attempts - 1);
  return Math.min(5 * 2 ** exponent, 180);
}

export function resolvePromotionLocale(promotion: PromotionRow): string {
  return promotion.locale?.trim() || DEFAULT_LOCALE;
}

export async function fetchPromotionWithAnimal(
  admin: SupabaseClient,
  promotionId: number,
): Promise<{ animal: AnimalRow; promotion: PromotionRow }> {
  const { data: promotion, error: promotionError } = await admin
    .from('listing_promotions')
    .select(PROMOTION_SELECT_COLUMNS)
    .eq('id', promotionId)
    .single();

  if (promotionError || !promotion) {
    throw new Error(`Failed to load promotion ${promotionId}: ${promotionError?.message ?? 'not found'}`);
  }

  const { data: animal, error: animalError } = await admin
    .from('animal')
    .select(ANIMAL_SELECT_COLUMNS)
    .eq('id', promotion.animal_id)
    .single();

  if (animalError || !animal) {
    throw new Error(`Failed to load animal for promotion ${promotionId}: ${animalError?.message ?? 'not found'}`);
  }

  return {
    animal: animal as AnimalRow,
    promotion: promotion as PromotionRow,
  };
}
