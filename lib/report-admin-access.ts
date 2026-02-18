import { createSupabaseAdminClient } from '@/lib/supabase/admin';

const DEFAULT_REPORT_ADMIN_EMAILS = ['ladislav.sulc@gmail.com'] as const;

function parseConfiguredAdminEmails(raw: string | undefined): Set<string> {
  const configured = (raw ?? '')
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter((value) => value.length > 0);

  return new Set([...DEFAULT_REPORT_ADMIN_EMAILS, ...configured]);
}

const ADMIN_EMAILS = parseConfiguredAdminEmails(process.env.REPORT_ADMIN_EMAILS);

function isMissingTableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const maybe = error as { code?: unknown; message?: unknown };
  const code = typeof maybe.code === 'string' ? maybe.code : '';
  const message = typeof maybe.message === 'string' ? maybe.message : '';

  return code === '42P01' || code === 'PGRST205' || message.includes('user_roles');
}

export function isReportAdminEmail(email: string | null | undefined): boolean {
  if (!email) {
    return false;
  }

  return ADMIN_EMAILS.has(email.trim().toLowerCase());
}

export async function isReportAdminUser(params: {
  userId: string;
  email: string | null | undefined;
}): Promise<boolean> {
  const { userId, email } = params;

  const supabaseAdmin = createSupabaseAdminClient();
  if (!supabaseAdmin) {
    return isReportAdminEmail(email);
  }

  const { data, error } = await supabaseAdmin
    .from('user_roles')
    .select('role')
    .eq('user_id', userId)
    .in('role', ['owner', 'admin'])
    .limit(1);

  if (error) {
    if (isMissingTableError(error)) {
      return isReportAdminEmail(email);
    }

    console.error('Error reading user_roles for report admin check:', error);
    return false;
  }

  return (data?.length ?? 0) > 0;
}
