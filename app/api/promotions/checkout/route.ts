import { NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { z } from 'zod';

import { isPaidListingEnabled } from '@/lib/env';
import { LOST_BOOST_CZK_1000_3D_20KM, getPromotionPlanByCode } from '@/lib/promotion-plans';
import { createStripeClient } from '@/lib/stripe/client';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const requestSchema = z.object({
  animalId: z.number().int().positive(),
  locale: z.enum(['cs', 'en']).optional(),
  planCode: z.string().trim().optional(),
});

function getRequestOrigin(requestHeaders: Headers): string {
  const forwardedProto = requestHeaders.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const forwardedHost = requestHeaders.get('x-forwarded-host')?.split(',')[0]?.trim();
  const host = forwardedHost ?? requestHeaders.get('host')?.split(',')[0]?.trim();

  if (host) {
    return `${forwardedProto ?? 'https'}://${host}`;
  }

  const origin = requestHeaders.get('origin')?.trim();
  if (origin) {
    return origin;
  }

  return 'http://localhost:3000';
}

export async function POST(req: Request) {
  try {
    if (!isPaidListingEnabled()) {
      return NextResponse.json({ error: 'Paid listings are disabled.' }, { status: 403 });
    }

    const json = (await req.json()) as unknown;
    const parsed = requestSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ details: parsed.error.flatten(), error: 'Invalid request' }, { status: 400 });
    }

    const locale = parsed.data.locale ?? 'cs';
    const requestedPlan = getPromotionPlanByCode(parsed.data.planCode ?? LOST_BOOST_CZK_1000_3D_20KM.code);
    if (!requestedPlan || requestedPlan.code !== LOST_BOOST_CZK_1000_3D_20KM.code) {
      return NextResponse.json({ error: 'Invalid plan.' }, { status: 400 });
    }

    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });
    }

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: animal, error: animalError } = await supabase
      .from('animal')
      .select('id,event_type,name,city,email')
      .eq('id', parsed.data.animalId)
      .eq('user_id', user.id)
      .single();

    if (animalError || !animal) {
      return NextResponse.json({ error: 'Listing not found' }, { status: 404 });
    }

    if (animal.event_type !== 'lost') {
      return NextResponse.json({ error: 'Paid listings are available only for lost pets.' }, { status: 400 });
    }

    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json({ error: 'Supabase admin client not configured' }, { status: 500 });
    }

    const { data: existingPromotion, error: existingPromotionError } = await admin
      .from('listing_promotions')
      .select('id,payment_status,promotion_status')
      .eq('animal_id', animal.id)
      .maybeSingle();

    if (existingPromotionError) {
      console.error(existingPromotionError);
      return NextResponse.json({ error: 'Failed to inspect listing promotion state' }, { status: 500 });
    }

    const hasActiveOrPendingPromotion =
      existingPromotion &&
      ['checkout_created', 'paid'].includes(String(existingPromotion.payment_status ?? '')) &&
      ['none', 'queued', 'launching', 'active'].includes(String(existingPromotion.promotion_status ?? ''));

    if (hasActiveOrPendingPromotion) {
      return NextResponse.json(
        { error: 'A paid promotion is already active or pending for this listing.' },
        { status: 409 },
      );
    }

    const stripe = createStripeClient();
    if (!stripe) {
      return NextResponse.json({ error: 'Stripe not configured' }, { status: 500 });
    }

    const requestHeaders = await headers();
    const origin = getRequestOrigin(requestHeaders);
    const successUrl = `${origin}/${locale}/dashboard?promotion=paid-success&animalId=${animal.id}`;
    const cancelUrl = `${origin}/${locale}/dashboard?promotion=paid-cancel&animalId=${animal.id}`;

    const session = await stripe.checkout.sessions.create({
      cancel_url: cancelUrl,
      line_items: [
        {
          price_data: {
            currency: requestedPlan.currency,
            product_data: {
              description: 'Automated 3-day, 20km geo-targeted campaign on Facebook and Instagram.',
              name: 'Lost Pet Boost',
            },
            unit_amount: requestedPlan.totalBudgetMinor,
          },
          quantity: 1,
        },
      ],
      metadata: {
        animal_id: String(animal.id),
        locale,
        plan_code: requestedPlan.code,
        user_id: user.id,
      },
      mode: 'payment',
      success_url: successUrl,
      customer_email: typeof animal.email === 'string' ? animal.email : undefined,
    });

    if (!session.url) {
      return NextResponse.json({ error: 'Stripe did not return checkout url.' }, { status: 500 });
    }

    const upsertPayload = {
      animal_id: animal.id,
      end_at: null,
      listing_tier: requestedPlan.code,
      locale,
      payment_status: 'checkout_created',
      plan_code: requestedPlan.code,
      promotion_status: 'none',
      start_at: null,
      stripe_checkout_session_id: session.id,
      stripe_customer_id: session.customer ? String(session.customer) : null,
      stripe_payment_intent_id: null,
      user_id: user.id,
    };

    const { error: upsertError } = await admin
      .from('listing_promotions')
      .upsert([upsertPayload], { onConflict: 'animal_id' });
    if (upsertError) {
      console.error(upsertError);
      return NextResponse.json({ error: 'Failed to persist checkout state.' }, { status: 500 });
    }

    return NextResponse.json({ checkoutUrl: session.url }, { status: 200 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Unexpected error' }, { status: 500 });
  }
}
