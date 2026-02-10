type SupportedLocale = 'cs' | 'en';

export interface ContactEmailAnimal {
  id: number;
  name: string | null;
  animal_type: string;
}

export interface ContactEmailSender {
  email: string;
  name?: string;
  phone?: string;
}

export interface BuildContactEmailInput {
  locale: SupportedLocale;
  eventType: 'lost' | 'found';
  animal: ContactEmailAnimal;
  sender: ContactEmailSender;
  pageUrl: string;
  message: string;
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

export async function buildContactEmail(input: BuildContactEmailInput): Promise<BuiltEmail> {
  const messages = await loadMessages(input.locale);

  const t = (key: string, vars?: Record<string, string | number>) => {
    const raw = getNested(messages, key) ?? key;
    return vars ? formatTemplate(raw, vars) : raw;
  };

  const subject = t(`emails.contact.subject.${input.eventType}`, { animalId: input.animal.id });
  const intro = t(`emails.contact.intro.${input.eventType}`);

  const animalName = input.animal.name?.trim() ? input.animal.name.trim() : '';
  const animalLine = animalName ? `${animalName} (${input.animal.animal_type})` : input.animal.animal_type;

  const senderLines = [
    `${t('emails.contact.labels.senderEmail')}: ${input.sender.email}`,
    input.sender.name ? `${t('emails.contact.labels.senderName')}: ${input.sender.name}` : null,
    input.sender.phone ? `${t('emails.contact.labels.senderPhone')}: ${input.sender.phone}` : null,
  ].filter(Boolean) as string[];

  const messageText = input.message.trim() ? input.message.trim() : t('emails.contact.fallback.noMessage');

  const textLines: string[] = [
    intro,
    '',
    `${t('emails.contact.labels.listing')}: ${input.pageUrl}`,
    `${t('emails.contact.labels.animal')}: ${animalLine}`,
    '',
    `${t('emails.contact.labels.sender')}:`,
    ...senderLines.map((l) => `  ${l}`),
    '',
    `${t('emails.contact.labels.message')}:`,
    messageText,
  ];

  const html = [
    `<p>${escapeHtml(intro)}</p>`,
    `<p><strong>${escapeHtml(t('emails.contact.labels.listing'))}:</strong> <a href="${escapeHtml(input.pageUrl)}">${escapeHtml(input.pageUrl)}</a></p>`,
    `<p><strong>${escapeHtml(t('emails.contact.labels.animal'))}:</strong> ${escapeHtml(animalLine)}</p>`,
    `<p><strong>${escapeHtml(t('emails.contact.labels.sender'))}:</strong><br/>${senderLines.map((l) => escapeHtml(l)).join('<br/>')}</p>`,
    `<p><strong>${escapeHtml(t('emails.contact.labels.message'))}:</strong><br/>${escapeHtml(messageText).replaceAll(/\n/g, '<br/>')}</p>`,
  ].join('');

  return {
    html,
    subject,
    text: textLines.join('\n'),
  };
}
