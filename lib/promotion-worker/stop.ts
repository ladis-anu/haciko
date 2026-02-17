import type { SupabaseClient } from '@supabase/supabase-js';

import type { PromotionStatus } from '#shared/types';
import { isMetaAdsEnabled } from '@/lib/env';
import { pauseMetaPromotion } from '@/lib/meta-ads/client';
import { assertPromotionStatusTransition } from '@/lib/promotion-status';

import { markJobDone } from './claim';
import type { PromotionJobRow } from './types';
import { fetchPromotionWithAnimal, normalizePromotionStatus } from './utils';

export async function queueStopJobIfMissing(
  admin: SupabaseClient,
  promotionId: number,
  runAfterIso: string,
): Promise<void> {
  const { data: existing } = await admin
    .from('promotion_jobs')
    .select('id')
    .eq('promotion_id', promotionId)
    .eq('job_type', 'stop')
    .in('status', ['queued', 'processing', 'retry'])
    .limit(1)
    .maybeSingle();

  if (existing?.id) {
    return;
  }

  const { error } = await admin.from('promotion_jobs').insert({
    job_type: 'stop',
    payload: {},
    promotion_id: promotionId,
    run_after: runAfterIso,
    status: 'queued',
  });

  if (error) {
    throw new Error(`Failed to queue stop job: ${error.message}`);
  }
}

export async function handleStopJob(admin: SupabaseClient, job: PromotionJobRow): Promise<void> {
  const { promotion, animal } = await fetchPromotionWithAnimal(admin, job.promotion_id);

  const currentStatus = normalizePromotionStatus(promotion.promotion_status);
  if (currentStatus === 'completed' || currentStatus === 'failed' || currentStatus === 'stopped_saved') {
    await markJobDone(admin, job.id);
    return;
  }

  if (isMetaAdsEnabled()) {
    await pauseMetaPromotion({ adSetId: promotion.meta_ad_set_id, campaignId: promotion.meta_campaign_id });
  }

  const finalStatus: PromotionStatus = animal.status === 'saved' ? 'stopped_saved' : 'completed';
  assertPromotionStatusTransition(currentStatus, finalStatus);

  await admin
    .from('listing_promotions')
    .update({
      last_error: null,
      last_error_at: null,
      promotion_status: finalStatus,
      updated_at: new Date().toISOString(),
    })
    .eq('id', promotion.id);

  await markJobDone(admin, job.id);
}

export async function queueStopJobsForSavedListings(admin: SupabaseClient): Promise<number> {
  const { data: activePromotions, error: promotionError } = await admin
    .from('listing_promotions')
    .select('id,animal_id,promotion_status')
    .in('promotion_status', ['active', 'launching'])
    .limit(500);

  if (promotionError) {
    throw new Error(`Failed to scan active promotions: ${promotionError.message}`);
  }

  const promotions = (activePromotions ?? []) as Array<{ animal_id: number; id: number; promotion_status: string }>;
  if (promotions.length === 0) {
    return 0;
  }

  const animalIds = promotions.map((promotion) => promotion.animal_id);
  const { data: savedAnimals, error: savedError } = await admin
    .from('animal')
    .select('id')
    .in('id', animalIds)
    .eq('status', 'saved');

  if (savedError) {
    throw new Error(`Failed to find saved animals: ${savedError.message}`);
  }

  const savedAnimalSet = new Set((savedAnimals ?? []).map((animal) => Number(animal.id)));
  if (savedAnimalSet.size === 0) {
    return 0;
  }

  let enqueued = 0;
  for (const promotion of promotions) {
    if (!savedAnimalSet.has(promotion.animal_id)) {
      continue;
    }

    await queueStopJobIfMissing(admin, promotion.id, new Date().toISOString());
    enqueued += 1;
  }

  return enqueued;
}
