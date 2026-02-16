import { NextResponse } from 'next/server';
import { Resend } from 'resend';

import type { PromotionJobType, PromotionStatus } from '#shared/types';
import { getInternalCronSecret, isMetaAdsEnabled } from '@/lib/env';
import { geocodeAddress } from '@/lib/geocoding/google';
import { createMetaPromotion, pauseMetaPromotion } from '@/lib/meta-ads/client';
import { LOST_BOOST_CZK_1000_3D_20KM, getPromotionPlanByCode } from '@/lib/promotion-plans';
import { assertPromotionStatusTransition } from '@/lib/promotion-status';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface PromotionJobRow {
  attempts: number;
  id: number;
  job_type: PromotionJobType;
  max_attempts: number;
  payload: Record<string, unknown> | null;
  promotion_id: number;
  status: 'queued' | 'processing' | 'retry' | 'done' | 'failed';
}

interface PromotionRow {
  animal_id: number;
  end_at: string | null;
  id: number;
  last_error: string | null;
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
  meta_ad_set_id: string | null;
  meta_campaign_id: string | null;
  meta_ad_id: string | null;
  meta_creative_id: string | null;
}

interface AnimalRow {
  city: string | null;
  event_type: 'lost' | 'found' | null;
  id: number;
  name: string | null;
  photo_url: string | null;
  status: string | null;
  street: string | null;
  zip: string | null;
}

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

function normalizePromotionStatus(value: string | null | undefined): PromotionStatus {
  if (isPromotionStatus(value)) {
    return value;
  }
  return 'none';
}

function getCronSecretFromRequest(req: Request): string | null {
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

function addMinutes(input: Date, minutes: number): Date {
  return new Date(input.getTime() + minutes * 60 * 1000);
}

function addDays(input: Date, days: number): Date {
  return new Date(input.getTime() + days * 24 * 60 * 60 * 1000);
}

function retryDelayMinutes(attempts: number): number {
  const exponent = Math.max(0, attempts - 1);
  return Math.min(5 * 2 ** exponent, 180);
}

async function fetchPromotionWithAnimal(promotionId: number): Promise<{ animal: AnimalRow; promotion: PromotionRow }> {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    throw new Error('Supabase admin client not configured');
  }

  const { data: promotion, error: promotionError } = await admin
    .from('listing_promotions')
    .select(
      'id,animal_id,user_id,plan_code,payment_status,promotion_status,stripe_checkout_session_id,target_lat,target_lng,target_address,start_at,end_at,retry_count,last_error,meta_campaign_id,meta_ad_set_id,meta_ad_id,meta_creative_id',
    )
    .eq('id', promotionId)
    .single();

  if (promotionError || !promotion) {
    throw new Error(`Failed to load promotion ${promotionId}: ${promotionError?.message ?? 'not found'}`);
  }

  const { data: animal, error: animalError } = await admin
    .from('animal')
    .select('id,name,city,street,zip,status,event_type,photo_url')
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

async function queueStopJobIfMissing(promotionId: number, runAfterIso: string): Promise<void> {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    throw new Error('Supabase admin client not configured');
  }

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

async function markJobDone(jobId: number): Promise<void> {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    throw new Error('Supabase admin client not configured');
  }

  const { error } = await admin
    .from('promotion_jobs')
    .update({
      finished_at: new Date().toISOString(),
      last_error: null,
      last_error_at: null,
      status: 'done',
      updated_at: new Date().toISOString(),
    })
    .eq('id', jobId);

  if (error) {
    throw new Error(`Failed to mark job ${jobId} done: ${error.message}`);
  }
}

async function sendPromotionFailureAlert(
  promotion: PromotionRow,
  animal: AnimalRow,
  errorMessage: string,
): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.RESEND_FROM_EMAIL;
  const alertEmail = process.env.PROMOTION_ALERT_EMAIL;

  if (!apiKey || !fromEmail || !alertEmail) {
    return;
  }

  const resend = new Resend(apiKey);
  const subject = `Haciko paid promotion failed (promotion #${promotion.id})`;
  const text = [
    `Promotion ID: ${promotion.id}`,
    `Animal ID: ${animal.id}`,
    `Animal name: ${animal.name ?? 'N/A'}`,
    `User ID: ${promotion.user_id}`,
    `Last error: ${errorMessage}`,
  ].join('\n');

  await resend.emails.send({
    from: fromEmail,
    subject,
    text,
    to: alertEmail,
  });
}

async function handleLaunchJob(job: PromotionJobRow): Promise<void> {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    throw new Error('Supabase admin client not configured');
  }

  const { promotion, animal } = await fetchPromotionWithAnimal(job.promotion_id);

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

    metaIds = await createMetaPromotion({
      budgetMinor: plan.totalBudgetMinor,
      destinationUrl: `${appBaseUrl.replace(/\/$/, '')}/cs/animal/${animal.id}`,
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

  await queueStopJobIfMissing(promotion.id, endAt.toISOString());
  await markJobDone(job.id);
}

async function handleStopJob(job: PromotionJobRow): Promise<void> {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    throw new Error('Supabase admin client not configured');
  }

  const { promotion, animal } = await fetchPromotionWithAnimal(job.promotion_id);

  const currentStatus = normalizePromotionStatus(promotion.promotion_status);
  if (currentStatus === 'completed' || currentStatus === 'failed' || currentStatus === 'stopped_saved') {
    await markJobDone(job.id);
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

  await markJobDone(job.id);
}

async function handleJobFailure(job: PromotionJobRow, error: unknown): Promise<void> {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    throw new Error('Supabase admin client not configured');
  }

  const message = error instanceof Error ? error.message : String(error);
  const attempts = job.attempts;
  const now = new Date();

  const { promotion, animal } = await fetchPromotionWithAnimal(job.promotion_id);

  if (attempts >= job.max_attempts) {
    await admin
      .from('promotion_jobs')
      .update({
        finished_at: now.toISOString(),
        last_error: message,
        last_error_at: now.toISOString(),
        status: 'failed',
        updated_at: now.toISOString(),
      })
      .eq('id', job.id);

    await admin
      .from('listing_promotions')
      .update({
        last_error: message,
        last_error_at: now.toISOString(),
        promotion_status: 'failed',
        retry_count: attempts,
        updated_at: now.toISOString(),
      })
      .eq('id', job.promotion_id);

    await sendPromotionFailureAlert(promotion, animal, message);
    return;
  }

  const runAfter = addMinutes(now, retryDelayMinutes(attempts));
  await admin
    .from('promotion_jobs')
    .update({
      last_error: message,
      last_error_at: now.toISOString(),
      run_after: runAfter.toISOString(),
      status: 'retry',
      updated_at: now.toISOString(),
    })
    .eq('id', job.id);

  await admin
    .from('listing_promotions')
    .update({
      last_error: message,
      last_error_at: now.toISOString(),
      retry_count: attempts,
      updated_at: now.toISOString(),
    })
    .eq('id', job.promotion_id);
}

async function queueStopJobsForSavedListings(): Promise<number> {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    throw new Error('Supabase admin client not configured');
  }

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

    await queueStopJobIfMissing(promotion.id, new Date().toISOString());
    enqueued += 1;
  }

  return enqueued;
}

async function claimDueJobs(limit = 10): Promise<Array<PromotionJobRow>> {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    throw new Error('Supabase admin client not configured');
  }

  const nowIso = new Date().toISOString();
  const { data: dueJobs, error: dueJobsError } = await admin
    .from('promotion_jobs')
    .select('id,promotion_id,job_type,status,run_after,attempts,max_attempts,payload')
    .in('status', ['queued', 'retry'])
    .lte('run_after', nowIso)
    .order('run_after', { ascending: true })
    .limit(limit);

  if (dueJobsError) {
    throw new Error(`Failed to load due jobs: ${dueJobsError.message}`);
  }

  const claimedJobs: Array<PromotionJobRow> = [];

  for (const rawJob of dueJobs ?? []) {
    const job = rawJob as PromotionJobRow;
    const nextAttempts = Number(job.attempts) + 1;

    const { data: claimed, error: claimError } = await admin
      .from('promotion_jobs')
      .update({
        attempts: nextAttempts,
        status: 'processing',
        updated_at: new Date().toISOString(),
      })
      .eq('id', job.id)
      .eq('status', job.status)
      .select('id,promotion_id,job_type,status,attempts,max_attempts,payload')
      .maybeSingle();

    if (claimError) {
      console.error(claimError);
      continue;
    }
    if (!claimed) {
      continue;
    }

    claimedJobs.push(claimed as PromotionJobRow);
  }

  return claimedJobs;
}

async function processJob(job: PromotionJobRow): Promise<void> {
  if (job.job_type === 'launch') {
    await handleLaunchJob(job);
    return;
  }

  await handleStopJob(job);
}

async function runWorker(req: Request) {
  try {
    const expectedSecret = getInternalCronSecret() ?? process.env.CRON_SECRET ?? null;
    if (!expectedSecret) {
      return NextResponse.json({ error: 'INTERNAL_CRON_SECRET is not configured' }, { status: 500 });
    }

    const incomingSecret = getCronSecretFromRequest(req);
    if (incomingSecret !== expectedSecret) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json({ error: 'Supabase admin client not configured' }, { status: 500 });
    }

    const queuedSavedStops = await queueStopJobsForSavedListings();
    const jobs = await claimDueJobs(10);

    let processed = 0;
    let failed = 0;

    for (const job of jobs) {
      try {
        await processJob(job);
        processed += 1;
      } catch (error) {
        failed += 1;
        console.error(error);
        try {
          await handleJobFailure(job, error);
        } catch (failureError) {
          console.error(failureError);
        }
      }
    }

    return NextResponse.json(
      {
        failed,
        jobsClaimed: jobs.length,
        jobsProcessed: processed,
        plan: LOST_BOOST_CZK_1000_3D_20KM.code,
        queuedSavedStops,
      },
      { status: 200 },
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Unexpected error in promotion worker' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  return runWorker(req);
}

export async function GET(req: Request) {
  return runWorker(req);
}
