type SupportedLocale = 'cs' | 'en';

export interface ListingConfirmationAnimal {
  id: number;
  name: string | null;
  animal_type: string;
  event_type: 'lost' | 'found';
  city: string | null;
}

export interface BuildListingConfirmationEmailInput {
  locale: SupportedLocale;
  animal: ListingConfirmationAnimal;
  pageUrl: string;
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

export async function buildListingConfirmationEmail(input: BuildListingConfirmationEmailInput): Promise<BuiltEmail> {
  const messages = await loadMessages(input.locale);

  const t = (key: string, vars?: Record<string, string | number>) => {
    const raw = getNested(messages, key) ?? key;
    return vars ? formatTemplate(raw, vars) : raw;
  };

  const subject = t(`emails.listingConfirmation.subject.${input.animal.event_type}`, { animalId: input.animal.id });
  const intro = t(`emails.listingConfirmation.intro.${input.animal.event_type}`);
  const outro = t('emails.listingConfirmation.outro');

  const animalName = input.animal.name?.trim() ? input.animal.name.trim() : '';
  const animalLine = animalName ? `${animalName} (${input.animal.animal_type})` : input.animal.animal_type;

  const textLines: string[] = [
    intro,
    '',
    `${t('emails.listingConfirmation.labels.listing')}: ${input.pageUrl}`,
    `${t('emails.listingConfirmation.labels.animal')}: ${animalLine}`,
    `${t('emails.listingConfirmation.labels.eventType')}: ${input.animal.event_type}`,
    input.animal.city ? `${t('emails.listingConfirmation.labels.location')}: ${input.animal.city}` : '',
    '',
    outro,
  ].filter(Boolean);

  const html = [
    `<p>${escapeHtml(intro)}</p>`,
    `<p><strong>${escapeHtml(t('emails.listingConfirmation.labels.listing'))}:</strong> <a href="${escapeHtml(input.pageUrl)}">${escapeHtml(
      input.pageUrl,
    )}</a></p>`,
    `<p><strong>${escapeHtml(t('emails.listingConfirmation.labels.animal'))}:</strong> ${escapeHtml(animalLine)}</p>`,
    `<p><strong>${escapeHtml(t('emails.listingConfirmation.labels.eventType'))}:</strong> ${escapeHtml(input.animal.event_type)}</p>`,
    input.animal.city
      ? `<p><strong>${escapeHtml(t('emails.listingConfirmation.labels.location'))}:</strong> ${escapeHtml(input.animal.city)}</p>`
      : '',
    `<p>${escapeHtml(outro)}</p>`,
  ].join('');

  return {
    html,
    subject,
    text: textLines.join('\n'),
  };
}
