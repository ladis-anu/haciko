type SupportedLocale = 'cs' | 'en';

export interface WatchdogAlertAnimal {
  id: number;
  name: string | null;
  animal_type: string;
  event_type: 'lost' | 'found';
  city: string | null;
}

export interface BuildWatchdogAlertEmailInput {
  locale: SupportedLocale;
  animal: WatchdogAlertAnimal;
  pageUrl: string;
  matchScore: number;
  matchTier: 'near_exact' | 'strong' | 'possible' | 'weak';
}

export interface BuiltEmail {
  subject: string;
  text: string;
  html: string;
}

function getNested(obj: unknown, path: string): string | null {
  const parts = path.split('.');
  let cur: unknown = obj;
  for (const p of parts) {
    if (cur && typeof cur === 'object' && p in (cur as Record<string, unknown>)) {
      cur = (cur as Record<string, unknown>)[p];
    } else {
      return null;
    }
  }
  return typeof cur === 'string' ? cur : null;
}

function formatTemplate(template: string, vars: Record<string, string | number>): string {
  return template.replaceAll(/(#?)\{([a-zA-Z0-9_]+)\}/g, (_match, prefix, key) => {
    const value = vars[key];
    const rendered = value == null ? '' : String(value);
    return `${prefix ?? ''}${rendered}`;
  });
}

function escapeHtml(value: string): string {
  return value
    .replaceAll(/&/g, '&amp;')
    .replaceAll(/</g, '&lt;')
    .replaceAll(/>/g, '&gt;')
    .replaceAll(/"/g, '&quot;')
    .replaceAll(/'/g, '&#39;');
}

async function loadMessages(locale: SupportedLocale): Promise<unknown> {
  return (await import(`../../messages/${locale}.json`)).default;
}

export async function buildWatchdogAlertEmail(input: BuildWatchdogAlertEmailInput): Promise<BuiltEmail> {
  const messages = await loadMessages(input.locale);

  const t = (key: string, vars?: Record<string, string | number>) => {
    const raw = getNested(messages, key) ?? key;
    return vars ? formatTemplate(raw, vars) : raw;
  };

  const translatedAnimalType =
    getNested(messages, `animal.types.${input.animal.animal_type}`) ?? input.animal.animal_type;
  const translatedEventType =
    getNested(messages, `animal.events.${input.animal.event_type}`) ?? input.animal.event_type;

  const animalName = input.animal.name?.trim() ? input.animal.name.trim() : '';
  const animalLine = animalName ? `${animalName} (${translatedAnimalType})` : translatedAnimalType;

  const subject = t('emails.watchdogAlert.subject', { animalId: input.animal.id });
  const intro = t('emails.watchdogAlert.intro');
  const outro = t('emails.watchdogAlert.outro');

  const textLines: string[] = [
    intro,
    '',
    `${t('emails.watchdogAlert.labels.listing')}: ${input.pageUrl}`,
    `${t('emails.watchdogAlert.labels.animal')}: ${animalLine}`,
    `${t('emails.watchdogAlert.labels.eventType')}: ${translatedEventType}`,
    `${t('emails.watchdogAlert.labels.matchScore')}: ${input.matchScore}`,
    `${t('emails.watchdogAlert.labels.matchTier')}: ${t(`emails.watchdogAlert.tiers.${input.matchTier}`)}`,
    input.animal.city ? `${t('emails.watchdogAlert.labels.location')}: ${input.animal.city}` : '',
    '',
    outro,
  ].filter(Boolean);

  const html = [
    `<p>${escapeHtml(intro)}</p>`,
    `<p><strong>${escapeHtml(t('emails.watchdogAlert.labels.listing'))}:</strong> <a href="${escapeHtml(input.pageUrl)}">${escapeHtml(
      input.pageUrl,
    )}</a></p>`,
    `<p><strong>${escapeHtml(t('emails.watchdogAlert.labels.animal'))}:</strong> ${escapeHtml(animalLine)}</p>`,
    `<p><strong>${escapeHtml(t('emails.watchdogAlert.labels.eventType'))}:</strong> ${escapeHtml(translatedEventType)}</p>`,
    `<p><strong>${escapeHtml(t('emails.watchdogAlert.labels.matchScore'))}:</strong> ${escapeHtml(String(input.matchScore))}</p>`,
    `<p><strong>${escapeHtml(t('emails.watchdogAlert.labels.matchTier'))}:</strong> ${escapeHtml(
      t(`emails.watchdogAlert.tiers.${input.matchTier}`),
    )}</p>`,
    input.animal.city
      ? `<p><strong>${escapeHtml(t('emails.watchdogAlert.labels.location'))}:</strong> ${escapeHtml(input.animal.city)}</p>`
      : '',
    `<p>${escapeHtml(outro)}</p>`,
  ].join('');

  return {
    html,
    subject,
    text: textLines.join('\n'),
  };
}
