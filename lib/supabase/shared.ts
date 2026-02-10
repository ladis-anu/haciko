export function getSupabaseEnv(): { url: string; anonKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  // Support both names during migration.
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_KEY;

  // Don't throw here; render graceful "not configured" UI instead.
  return {
    anonKey: anonKey ?? '',
    url: url ?? '',
  };
}
