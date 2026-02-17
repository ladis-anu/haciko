import { timingSafeEqual } from 'node:crypto';

import { NextResponse } from 'next/server';

import { getInternalCronSecret } from '@/lib/env';
import { LOST_BOOST_CZK_1000_3D_20KM } from '@/lib/promotion-plans';
import { claimDueJobs } from '@/lib/promotion-worker/claim';
import { handleLaunchJob } from '@/lib/promotion-worker/launch';
import { handleJobFailure } from '@/lib/promotion-worker/retry';
import { handleStopJob, queueStopJobsForSavedListings } from '@/lib/promotion-worker/stop';
import type { PromotionJobRow } from '@/lib/promotion-worker/types';
import { getCronSecretFromRequest } from '@/lib/promotion-worker/utils';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function isSecretValid(incoming: string | null, expected: string): boolean {
  if (!incoming) {
    return false;
  }
  const a = Buffer.from(incoming);
  const b = Buffer.from(expected);
  if (a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}

async function processJob(admin: Parameters<typeof handleLaunchJob>[0], job: PromotionJobRow): Promise<void> {
  if (job.job_type === 'launch') {
    await handleLaunchJob(admin, job);
    return;
  }

  if (job.job_type === 'stop') {
    await handleStopJob(admin, job);
    return;
  }

  throw new Error(`Unknown job type: ${job.job_type}`);
}

async function runWorker(req: Request) {
  try {
    const expectedSecret = getInternalCronSecret() ?? process.env.CRON_SECRET ?? null;
    if (!expectedSecret) {
      return NextResponse.json({ error: 'INTERNAL_CRON_SECRET is not configured' }, { status: 500 });
    }

    const incomingSecret = getCronSecretFromRequest(req);
    if (!isSecretValid(incomingSecret, expectedSecret)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json({ error: 'Supabase admin client not configured' }, { status: 500 });
    }

    const queuedSavedStops = await queueStopJobsForSavedListings(admin);
    const jobs = await claimDueJobs(admin, 10);

    let processed = 0;
    let failed = 0;

    for (const job of jobs) {
      try {
        await processJob(admin, job);
        processed += 1;
      } catch (error) {
        failed += 1;
        try {
          await handleJobFailure(admin, job, error);
        } catch {
          // Failure handling itself failed — the job will remain in 'processing'
          // and will not be re-claimed until manual intervention. The original
          // error is already captured in the promotion row by handleJobFailure's
          // partial writes (if any).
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
  } catch {
    return NextResponse.json({ error: 'Unexpected error in promotion worker' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  return runWorker(req);
}

export async function GET(req: Request) {
  return runWorker(req);
}
