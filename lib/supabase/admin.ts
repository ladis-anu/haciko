import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Module-level cache. In serverless environments the cached client persists
 * across warm invocations. If SUPABASE_SERVICE_ROLE_KEY is rotated, a
 * redeployment (cold start) is required for the new key to take effect.
 */
let cachedClient: SupabaseClient | null | undefined;

export function createSupabaseAdminClient(): SupabaseClient | null {
  if (typeof cachedClient !== 'undefined') {
    return cachedClient;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

  if (!url || !serviceRoleKey) {
    cachedClient = null;
    return cachedClient;
  }

  cachedClient = createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
  return cachedClient;
}
