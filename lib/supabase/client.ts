import { createBrowserClient } from '@supabase/ssr';

import { getSupabaseEnv } from './shared';

export function createSupabaseBrowserClient() {
  const { url, anonKey } = getSupabaseEnv();
  if (!url || !anonKey) {
    return null;
  }
  return createBrowserClient(url, anonKey);
}
