const DEFAULT_REPORT_ADMIN_EMAILS = ['ladislav.sulc@gmail.com'] as const;

function parseConfiguredAdminEmails(raw: string | undefined): Set<string> {
  const configured = (raw ?? '')
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter((value) => value.length > 0);

  return new Set([...DEFAULT_REPORT_ADMIN_EMAILS, ...configured]);
}

const ADMIN_EMAILS = parseConfiguredAdminEmails(process.env.REPORT_ADMIN_EMAILS);

export function isReportAdminEmail(email: string | null | undefined): boolean {
  if (!email) {
    return false;
  }

  return ADMIN_EMAILS.has(email.trim().toLowerCase());
}
