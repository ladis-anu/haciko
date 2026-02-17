import type { SupabaseClient } from '@supabase/supabase-js';

import type { PromotionJobRow } from './types';

/**
 * Claims up to `limit` due jobs using optimistic concurrency.
 *
 * NOTE: There is a small race window where two concurrent worker invocations
 * could SELECT the same jobs before either applies its UPDATE. The `.eq('status', job.status)`
 * guard prevents double-processing, but one worker may "miss" a cycle. This is
 * acceptable for the current 5-minute cron frequency. For stricter guarantees,
 * consider a Postgres RPC using `FOR UPDATE SKIP LOCKED`.
 */
export async function claimDueJobs(admin: SupabaseClient, limit = 10): Promise<Array<PromotionJobRow>> {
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
      // Another worker likely claimed this job — safe to skip.
      continue;
    }
    if (!claimed) {
      continue;
    }

    claimedJobs.push(claimed as PromotionJobRow);
  }

  return claimedJobs;
}

export async function markJobDone(admin: SupabaseClient, jobId: number): Promise<void> {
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
