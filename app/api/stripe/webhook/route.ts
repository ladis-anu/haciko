import { NextResponse } from 'next/server';
import StripeSdk from 'stripe';

import { getPromotionPlanByCode } from '@/lib/promotion-plans';
import { getStripeWebhookSecret, createStripeClient } from '@/lib/stripe/client';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function parseSessionAnimalId(session: StripeSdk.Checkout.Session): number | null {
  const metadataValue = session.metadata?.animal_id;
  if (!metadataValue) {
    return null;
  }
  const parsed = Number(metadataValue);
  return Number.isFinite(parsed) ? parsed : null;
}

async function markEventProcessed(
  eventId: string,
  status: 'processed' | 'ignored' | 'failed',
  error: string | null,
): Promise<void> {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    return;
  }

  await admin
    .from('stripe_webhook_events')
    .update({
      error,
      processed_at: new Date().toISOString(),
      status,
    })
    .eq('event_id', eventId);
}

async function queueLaunchJob(promotionId: number): Promise<void> {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    throw new Error('Supabase admin client not configured');
  }

  const { data: existing } = await admin
    .from('promotion_jobs')
    .select('id')
    .eq('promotion_id', promotionId)
    .eq('job_type', 'launch')
    .in('status', ['queued', 'processing', 'retry'])
    .limit(1)
    .maybeSingle();

  if (existing?.id) {
    return;
  }

  const { error } = await admin.from('promotion_jobs').insert({
    job_type: 'launch',
    payload: {},
    promotion_id: promotionId,
    run_after: new Date().toISOString(),
    status: 'queued',
  });

  if (error) {
    throw new Error(`Failed to queue promotion launch job: ${error.message}`);
  }
}

async function handleCheckoutCompleted(event: StripeSdk.Event, session: StripeSdk.Checkout.Session): Promise<void> {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    throw new Error('Supabase admin client not configured');
  }

  const animalId = parseSessionAnimalId(session);
  if (!animalId) {
    throw new Error('checkout.session.completed missing metadata.animal_id');
  }

  const plan = getPromotionPlanByCode(session.metadata?.plan_code);
  if (!plan) {
    throw new Error('checkout.session.completed has invalid plan metadata');
  }

  const total = session.amount_total ?? 0;
  const currency = (session.currency ?? '').toLowerCase();
  if (total === 0 || total !== plan.totalBudgetMinor || currency !== plan.currency) {
    throw new Error('checkout.session.completed amount/currency mismatch');
  }

  const userId = session.metadata?.user_id;
  if (!userId) {
    throw new Error('checkout.session.completed missing metadata.user_id');
  }

  const locale = session.metadata?.locale ?? 'cs';

  const upsertPayload = {
    animal_id: animalId,
    listing_tier: plan.code,
    locale,
    payment_status: 'paid',
    plan_code: plan.code,
    promotion_status: 'queued',
    stripe_checkout_session_id: session.id,
    stripe_customer_id: session.customer ? String(session.customer) : null,
    stripe_payment_intent_id: session.payment_intent ? String(session.payment_intent) : null,
    updated_at: new Date().toISOString(),
    user_id: userId,
  };

  const { data: promotionRow, error: upsertError } = await admin
    .from('listing_promotions')
    .upsert([upsertPayload], { onConflict: 'animal_id' })
    .select('id')
    .single();

  if (upsertError || !promotionRow) {
    throw new Error(`Failed to upsert paid listing promotion: ${upsertError?.message ?? 'missing row'}`);
  }

  await queueLaunchJob(Number(promotionRow.id));

  await markEventProcessed(event.id, 'processed', null);
}

async function handleCheckoutFailed(
  event: StripeSdk.Event,
  session: StripeSdk.Checkout.Session,
  nextStatus: 'failed' | 'expired',
) {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    throw new Error('Supabase admin client not configured');
  }

  const { error } = await admin
    .from('listing_promotions')
    .update({
      payment_status: nextStatus,
      promotion_status: 'none',
      updated_at: new Date().toISOString(),
    })
    .eq('stripe_checkout_session_id', session.id);

  if (error) {
    throw new Error(`Failed to update checkout failure state: ${error.message}`);
  }

  await markEventProcessed(event.id, 'processed', null);
}

export async function POST(req: Request) {
  const stripe = createStripeClient();
  if (!stripe) {
    return NextResponse.json({ error: 'Stripe not configured' }, { status: 500 });
  }

  const webhookSecret = getStripeWebhookSecret();
  if (!webhookSecret) {
    return NextResponse.json({ error: 'Stripe webhook secret not configured' }, { status: 500 });
  }

  const signature = req.headers.get('stripe-signature');
  if (!signature) {
    return NextResponse.json({ error: 'Missing stripe-signature header' }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: 'Supabase admin client not configured' }, { status: 500 });
  }

  const payload = await req.text();
  let event: StripeSdk.Event;

  try {
    event = stripe.webhooks.constructEvent(payload, signature, webhookSecret);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 400 });
  }

  const { error: recordError } = await admin.from('stripe_webhook_events').insert({
    event_id: event.id,
    event_type: event.type,
    payload: event as unknown as Record<string, unknown>,
    status: 'received',
  });

  if (recordError) {
    const duplicate = 'code' in recordError && recordError.code === '23505';
    if (duplicate) {
      return NextResponse.json({ ok: true, duplicate: true }, { status: 200 });
    }

    console.error(recordError);
    return NextResponse.json({ error: 'Failed to persist webhook event' }, { status: 500 });
  }

  try {
    if (event.type === 'checkout.session.completed') {
      await handleCheckoutCompleted(event, event.data.object as StripeSdk.Checkout.Session);
      return NextResponse.json({ ok: true }, { status: 200 });
    }

    if (event.type === 'checkout.session.expired') {
      await handleCheckoutFailed(event, event.data.object as StripeSdk.Checkout.Session, 'expired');
      return NextResponse.json({ ok: true }, { status: 200 });
    }

    if (event.type === 'checkout.session.async_payment_failed') {
      await handleCheckoutFailed(event, event.data.object as StripeSdk.Checkout.Session, 'failed');
      return NextResponse.json({ ok: true }, { status: 200 });
    }

    await markEventProcessed(event.id, 'ignored', null);
    return NextResponse.json({ ok: true, ignored: true }, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(error);
    await markEventProcessed(event.id, 'failed', message);
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}
