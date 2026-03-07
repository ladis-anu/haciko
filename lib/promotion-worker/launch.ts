import type { SupabaseClient } from '@supabase/supabase-js';

import { isMetaAdsEnabled } from '@/lib/env';
import { geocodeAddress } from '@/lib/geocoding/google';
import { createMetaPromotion } from '@/lib/meta-ads/client';
import { getPromotionPlanByCode } from '@/lib/promotion-plans';
import { assertPromotionStatusTransition } from '@/lib/promotion-status';
import { buildAnimalDetailPath } from '@/lib/animal-routes';

import { markJobDone } from './claim';
import { queueStopJobIfMissing } from './stop';
import type { PromotionJobRow } from './types';
import { addDays, fetchPromotionWithAnimal, normalizePromotionStatus, resolvePromotionLocale } from './utils';

export async function handleLaunchJob(admin: SupabaseClient, job: PromotionJobRow): Promise<void> {
  const { promotion, animal } = await fetchPromotionWithAnimal(admin, job.promotion_id);

  if (animal.event_type !== 'lost') {
    throw new Error('Paid promotion launch is only supported for lost listings.');
  }

  if (promotion.payment_status !== 'paid') {
    throw new Error(`Promotion ${promotion.id} is not paid yet.`);
  }

  const plan = getPromotionPlanByCode(promotion.plan_code);
  if (!plan) {
    throw new Error(`Unsupported promotion plan code: ${promotion.plan_code}`);
  }

  const currentStatus = normalizePromotionStatus(promotion.promotion_status);
  assertPromotionStatusTransition(currentStatus, 'launching');

  const launchingUpdatedAt = new Date().toISOString();
  await admin
    .from('listing_promotions')
    .update({
      promotion_status: 'launching',
      updated_at: launchingUpdatedAt,
    })
    .eq('id', promotion.id);

  const geocoded =
    typeof promotion.target_lat === 'number' && typeof promotion.target_lng === 'number'
      ? {
          formattedAddress:
            promotion.target_address ?? [animal.street, animal.city, animal.zip].filter(Boolean).join(', '),
          lat: promotion.target_lat,
          lng: promotion.target_lng,
        }
      : await geocodeAddress({ city: animal.city, street: animal.street, zip: animal.zip });

  const startAt = new Date();
  const endAt = addDays(startAt, plan.durationDays);

  let metaIds: { adId: string; adSetId: string; campaignId: string; creativeId: string };
  if (isMetaAdsEnabled()) {
    const appBaseUrl = process.env.APP_BASE_URL?.trim();
    if (!appBaseUrl) {
      throw new Error('APP_BASE_URL is required when META_ADS_ENABLED=true');
    }

    const locale = resolvePromotionLocale(promotion);

    metaIds = await createMetaPromotion({
      budgetMinor: plan.totalBudgetMinor,
      destinationUrl: `${appBaseUrl.replace(/\/$/, '')}${buildAnimalDetailPath(locale, animal)}`,
      endAtIso: endAt.toISOString(),
      imageUrl: animal.photo_url,
      listingTitle: animal.name?.trim() ? animal.name.trim() : `Lost pet #${animal.id}`,
      locationLabel: animal.city?.trim() ? animal.city.trim() : 'unknown area',
      radiusKm: plan.radiusKm,
      startAtIso: startAt.toISOString(),
      targetLat: geocoded.lat,
      targetLng: geocoded.lng,
    });
  } else {
    metaIds = {
      adId: `dry-run-ad-${promotion.id}`,
      adSetId: `dry-run-adset-${promotion.id}`,
      campaignId: `dry-run-campaign-${promotion.id}`,
      creativeId: `dry-run-creative-${promotion.id}`,
    };
  }

  await admin
    .from('listing_promotions')
    .update({
      end_at: endAt.toISOString(),
      last_error: null,
      last_error_at: null,
      meta_ad_id: metaIds.adId,
      meta_ad_set_id: metaIds.adSetId,
      meta_campaign_id: metaIds.campaignId,
      meta_creative_id: metaIds.creativeId,
      promotion_status: 'active',
      retry_count: 0,
      start_at: startAt.toISOString(),
      target_address: geocoded.formattedAddress,
      target_lat: geocoded.lat,
      target_lng: geocoded.lng,
      updated_at: new Date().toISOString(),
    })
    .eq('id', promotion.id);

  await queueStopJobIfMissing(admin, promotion.id, endAt.toISOString());
  await markJobDone(admin, job.id);
}
