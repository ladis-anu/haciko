import type { SupabaseClient } from '@supabase/supabase-js';
import { Resend } from 'resend';

import type { AnimalRow, PromotionJobRow, PromotionRow } from './types';
import { addMinutes, fetchPromotionWithAnimal, retryDelayMinutes } from './utils';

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

  try {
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
  } catch {
    // Alert delivery must not cause job failure — the promotion status is already
    // recorded and the error is surfaced in the DB rows.
  }
}

export async function handleJobFailure(
  admin: SupabaseClient,
  job: PromotionJobRow,
  error: unknown,
): Promise<void> {
  const message = error instanceof Error ? error.message : String(error);
  const { attempts } = job;
  const now = new Date();

  const { promotion, animal } = await fetchPromotionWithAnimal(admin, job.promotion_id);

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
