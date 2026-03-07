import { NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { Resend } from 'resend';
import { z } from 'zod';

import { buildWatchdogAlertEmail } from '@/lib/email/watchdog-alert-email-template';
import { resolveMatchTier, scoreMatch } from '@/lib/report-matching/score';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { watchdogCriteriaSchema } from '@/lib/watchdogs/schema';
import { buildAnimalDetailPath } from '@/lib/animal-routes';
import type {
  MatchCandidate,
  MatchProbe,
  MatchTier,
  MatchableAnimalType,
  MatchableGender,
  MatchableSize,
} from '@/lib/report-matching/score';

const requestSchema = z
  .object({
    animalId: z.number().int().positive(),
    locale: z.enum(['cs', 'en']).optional(),
    sendEmails: z.boolean().optional().default(true),
  })
  .strict();

interface AnimalListingRow {
  id: number;
  event_type: 'lost' | 'found';
  status: string | null;
  animal_type: MatchableAnimalType | null;
  breed_id: number | null;
  gender: MatchableGender | null;
  size: MatchableSize | null;
  color_codes?: string[] | null;
  color: string | null;
  region_id: number | null;
  district_id: number | null;
  event_date: string | null;
  last_seen: string | null;
  city: string | null;
  name: string | null;
}

interface WatchdogRow {
  id: number;
  user_id: string;
  min_match_score: number;
  criteria_json: unknown;
}

interface MatchedWatchdog {
  id: number;
  userId: string;
  score: number;
  tier: MatchTier;
}

function isMissingColorCodesColumnError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const maybe = error as { code?: unknown; message?: unknown };
  const code = typeof maybe.code === 'string' ? maybe.code : '';
  const message = typeof maybe.message === 'string' ? maybe.message : '';

  return (
    code === '42703' ||
    code === 'PGRST204' ||
    message.includes("Could not find the 'color_codes' column") ||
    message.includes('column color_codes does not exist')
  );
}

function extractColorCodesFromColor(color: string | null | undefined): string[] {
  if (!color) {
    return [];
  }

  return color
    .split(/[/,+;]| and | a | i /gi)
    .map((value) => value.trim().toLowerCase())
    .filter((value) => value.length > 0)
    .slice(0, 5);
}

function toCandidate(row: AnimalListingRow): MatchCandidate {
  return {
    animalType: row.animal_type,
    breedId: row.breed_id,
    colorCodes: Array.isArray(row.color_codes)
      ? row.color_codes.filter((value): value is string => typeof value === 'string')
      : extractColorCodesFromColor(row.color),
    districtId: row.district_id,
    eventDate: row.event_date,
    eventType: row.event_type,
    gender: row.gender,
    id: row.id,
    lastSeen: row.last_seen,
    regionId: row.region_id,
    size: row.size,
    status: row.status,
  };
}

function watchdogMatchesLocation(criteria: z.infer<typeof watchdogCriteriaSchema>, listing: AnimalListingRow): boolean {
  const districtFilter = criteria.districtId ?? null;
  const regionFilter = criteria.regionId ?? null;

  if (!districtFilter && !regionFilter) {
    return true;
  }

  if (districtFilter && listing.district_id === districtFilter) {
    return true;
  }

  if (regionFilter && listing.region_id === regionFilter) {
    return true;
  }

  return false;
}

function toProbe(criteria: z.infer<typeof watchdogCriteriaSchema>): MatchProbe {
  return {
    animalType: criteria.animalType,
    breedId: criteria.breedId,
    colorCodes: criteria.colorCodes,
    districtId: criteria.districtId,
    eventType: 'lost',
    gender: criteria.gender,
    regionId: criteria.regionId,
    size: criteria.size,
  };
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as unknown;
    const parsed = requestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          details: parsed.error.flatten(),
          error: 'Invalid request body.',
        },
        { status: 400 },
      );
    }

    const { animalId, locale, sendEmails } = parsed.data;
    const emailLocale = locale ?? 'cs';

    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json({ error: 'Supabase admin not configured' }, { status: 500 });
    }

    const selectBase =
      'id,event_type,status,animal_type,breed_id,gender,size,color,region_id,district_id,event_date,last_seen,city,name';

    let listing: AnimalListingRow | null = null;
    let listingError: unknown = null;

    ({ data: listing, error: listingError } = await admin
      .from('animal')
      .select(`${selectBase},color_codes`)
      .eq('id', animalId)
      .maybeSingle());

    if (listingError && isMissingColorCodesColumnError(listingError)) {
      ({ data: listing, error: listingError } = await admin
        .from('animal')
        .select(selectBase)
        .eq('id', animalId)
        .maybeSingle());
    }

    if (listingError) {
      console.error('Failed to load listing for watchdog evaluation:', listingError);
      return NextResponse.json({ error: 'Failed to load listing.' }, { status: 500 });
    }

    if (!listing) {
      return NextResponse.json({ error: 'Listing not found.' }, { status: 400 });
    }

    if (listing.event_type !== 'found') {
      return NextResponse.json({ error: "Only 'found' listings can be evaluated." }, { status: 400 });
    }

    const { data: activeWatchdogs, error: watchdogError } = await admin
      .from('watchdog_subscription')
      .select('id,user_id,min_match_score,criteria_json')
      .eq('is_active', true)
      .eq('target_event_type', 'found');

    if (watchdogError) {
      console.error('Failed to load active watchdog subscriptions:', watchdogError);
      return NextResponse.json({ error: 'Failed to load active watchdogs.' }, { status: 500 });
    }

    const candidate = toCandidate(listing);

    const filteredWatchdogs: Array<{ id: number; userId: string; minMatchScore: number; probe: MatchProbe }> = [];
    for (const row of (activeWatchdogs ?? []) as WatchdogRow[]) {
      const criteriaParsed = watchdogCriteriaSchema.safeParse(row.criteria_json ?? {});
      if (!criteriaParsed.success) {
        continue;
      }

      if (!watchdogMatchesLocation(criteriaParsed.data, listing)) {
        continue;
      }

      filteredWatchdogs.push({
        id: row.id,
        minMatchScore: row.min_match_score,
        probe: toProbe(criteriaParsed.data),
        userId: row.user_id,
      });
    }

    const matchedWatchdogs: MatchedWatchdog[] = [];
    for (const watchdog of filteredWatchdogs) {
      const { score } = scoreMatch(watchdog.probe, candidate);
      if (score >= watchdog.minMatchScore) {
        matchedWatchdogs.push({
          id: watchdog.id,
          score,
          tier: resolveMatchTier(score),
          userId: watchdog.userId,
        });
      }
    }

    let skippedDuplicateCount = 0;
    let sentCount = 0;
    let failedCount = 0;

    const matchedWatchdogIds = matchedWatchdogs.map((item) => item.id);

    const existingNotificationWatchdogIds = new Set<number>();
    if (matchedWatchdogIds.length > 0) {
      const { data: existingRows, error: existingError } = await admin
        .from('watchdog_notification_log')
        .select('watchdog_id')
        .eq('animal_id', listing.id)
        .in('watchdog_id', matchedWatchdogIds);

      if (existingError) {
        console.error('Failed to load existing watchdog notification logs:', existingError);
        return NextResponse.json({ error: 'Failed to evaluate duplicates.' }, { status: 500 });
      }

      for (const row of existingRows ?? []) {
        const watchdogIdRaw = (row as { watchdog_id?: unknown }).watchdog_id;
        const watchdogId = typeof watchdogIdRaw === 'number' ? watchdogIdRaw : Number(watchdogIdRaw);
        if (Number.isInteger(watchdogId) && watchdogId > 0) {
          existingNotificationWatchdogIds.add(watchdogId);
        }
      }
    }

    const resendApiKey = process.env.RESEND_API_KEY;
    const fromEmail = process.env.RESEND_FROM_EMAIL;
    const resend = sendEmails && resendApiKey ? new Resend(resendApiKey) : null;
    const origin = (await headers()).get('origin') ?? '';
    const listingPath = buildAnimalDetailPath(emailLocale, {
      animal_type: listing.animal_type ?? 'other',
      city: listing.city,
      event_type: listing.event_type,
      id: listing.id,
      name: listing.name,
    });
    const listingUrl = origin ? `${origin}${listingPath}` : listingPath;

    const emailByUserId = new Map<string, string | null>();

    for (const matched of matchedWatchdogs) {
      if (existingNotificationWatchdogIds.has(matched.id)) {
        skippedDuplicateCount += 1;
        continue;
      }

      const { data: createdLog, error: insertLogError } = await admin
        .from('watchdog_notification_log')
        .insert([
          {
            animal_id: listing.id,
            delivery_status: 'queued',
            error_message: null,
            match_score: matched.score,
            match_tier: matched.tier,
            sent_to_email: null,
            watchdog_id: matched.id,
          },
        ])
        .select('id')
        .single();

      if (insertLogError) {
        console.error('Failed to insert watchdog notification log:', insertLogError);
        failedCount += 1;
        continue;
      }

      const notificationLogId = (createdLog as { id?: number } | null)?.id;
      if (!notificationLogId) {
        failedCount += 1;
        continue;
      }

      if (!sendEmails) {
        continue;
      }

      const cachedEmail = emailByUserId.get(matched.userId);
      const recipientEmail =
        typeof cachedEmail !== 'undefined'
          ? cachedEmail
          : ((await admin.auth.admin.getUserById(matched.userId)).data.user?.email ?? null);

      if (typeof cachedEmail === 'undefined') {
        emailByUserId.set(matched.userId, recipientEmail);
      }

      if (!recipientEmail) {
        failedCount += 1;
        await admin
          .from('watchdog_notification_log')
          .update({
            delivery_status: 'failed',
            error_message: 'Recipient email not found.',
          })
          .eq('id', notificationLogId);
        continue;
      }

      if (!resend || !fromEmail) {
        failedCount += 1;
        await admin
          .from('watchdog_notification_log')
          .update({
            delivery_status: 'failed',
            error_message: 'Resend is not configured.',
            sent_to_email: recipientEmail,
          })
          .eq('id', notificationLogId);
        continue;
      }

      const { subject, text, html } = await buildWatchdogAlertEmail({
        animal: {
          animal_type: listing.animal_type ?? 'other',
          city: listing.city,
          event_type: listing.event_type,
          id: listing.id,
          name: listing.name,
        },
        locale: emailLocale,
        matchScore: matched.score,
        matchTier: matched.tier,
        pageUrl: listingUrl,
      });

      const { error: sendError } = await resend.emails.send({
        from: fromEmail,
        html,
        subject,
        text,
        to: recipientEmail,
      });

      if (sendError) {
        failedCount += 1;
        await admin
          .from('watchdog_notification_log')
          .update({
            delivery_status: 'failed',
            error_message: sendError.message ?? 'Failed to send email.',
            sent_to_email: recipientEmail,
          })
          .eq('id', notificationLogId);
        continue;
      }

      sentCount += 1;
      await admin
        .from('watchdog_notification_log')
        .update({
          delivery_status: 'sent',
          error_message: null,
          sent_at: new Date().toISOString(),
          sent_to_email: recipientEmail,
        })
        .eq('id', notificationLogId);

      await admin
        .from('watchdog_subscription')
        .update({ last_notified_at: new Date().toISOString() })
        .eq('id', matched.id);
    }

    return NextResponse.json({
      evaluatedCount: filteredWatchdogs.length,
      failedCount,
      matchedCount: matchedWatchdogs.length,
      matchedWatchdogIds,
      sentCount,
      skippedDuplicateCount,
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
    }

    console.error('Unexpected error in POST /api/watchdogs/evaluate-new-listing:', error);
    return NextResponse.json({ error: 'Unexpected error' }, { status: 500 });
  }
}
