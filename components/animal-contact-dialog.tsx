'use client';

import { useEffect, useMemo, useState } from 'react';
import { Copy, Loader2, Mail } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

export interface AnimalContactDialogProps {
  animalId: number;
  eventType: 'lost' | 'found';
  reporterFullName: string | null;
  reporterEmail: string | null;
  reporterPhone: string | null;
  street: string | null;
  zip: string | null;
  triggerLabel?: string;
}

type SubmissionState = 'idle' | 'submitting' | 'success' | 'error';
type CopiedField = 'reporterEmail' | 'reporterPhone' | null;

function maskEmail(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) {
    return email;
  }
  const [local, domain] = parts;
  if (local.length <= 2) {
    return `**@${domain}`;
  }
  return `${local.slice(0, 1)}***${local.slice(-1)}@${domain}`;
}

function maskPhone(phone: string): string {
  const digits = phone.replaceAll(/\\s+/g, '');
  if (digits.length <= 4) {
    return `***${digits}`;
  }
  const tail = digits.slice(-3);
  return `***${tail}`;
}

export function AnimalContactDialog({
  animalId,
  eventType,
  reporterFullName,
  reporterEmail,
  reporterPhone,
  street,
  zip,
  triggerLabel,
}: AnimalContactDialogProps) {
  const t = useTranslations();
  const locale = useLocale();
  const [pageUrl, setPageUrl] = useState<string>('');
  const [message, setMessage] = useState<string>('');
  const [senderEmail, setSenderEmail] = useState<string>('');
  const [senderName, setSenderName] = useState<string>('');
  const [senderPhone, setSenderPhone] = useState<string>('');
  const [submissionState, setSubmissionState] = useState<SubmissionState>('idle');
  const [submissionMessage, setSubmissionMessage] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<CopiedField>(null);

  useEffect(() => {
    setPageUrl(window.location.href);
  }, []);

  const title = useMemo(
    () => (eventType === 'found' ? t('animal.claimPet') : t('animal.contactLostReporter')),
    [eventType, t],
  );

  const dialogDescription = useMemo(
    () =>
      eventType === 'lost'
        ? t('pages.animal.contactDialog.descriptionLost')
        : t('pages.animal.contactDialog.descriptionFound'),
    [eventType, t],
  );

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submissionState === 'submitting') {
      return;
    }

    setSubmissionState('submitting');
    setSubmissionMessage(t('pages.animal.contactDialog.sending'));

    try {
      const res = await fetch('/api/contact', {
        body: JSON.stringify({
          animalId,
          eventType,
          message,
          senderEmail,
          senderName,
          senderPhone,
          pageUrl,
          locale,
        }),
        headers: { 'content-type': 'application/json' },
        method: 'POST',
      });

      if (!res.ok) {
        throw new Error(`Request failed: ${res.status}`);
      }

      setSubmissionState('success');
      setSubmissionMessage(t('pages.animal.contactDialog.sentSuccess'));
    } catch (error) {
      console.error(error);
      setSubmissionState('error');
      setSubmissionMessage(t('pages.animal.contactDialog.sendError'));
    }
  };

  const copyToClipboard = async (field: CopiedField, value: string | null) => {
    if (!field || !value) {
      return;
    }
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 1500);
    } catch (error) {
      console.error(error);
    }
  };

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button className="w-full sm:w-auto">{triggerLabel ?? title}</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <div className="flex min-h-0 flex-1 flex-col gap-4">
          <DialogHeader className="shrink-0">
            <DialogTitle>{t('pages.animal.contactDialog.title')}</DialogTitle>
            <DialogDescription>{dialogDescription}</DialogDescription>
          </DialogHeader>

          <form className="flex min-h-0 flex-1 flex-col gap-4" onSubmit={onSubmit}>
            <div className="min-h-0 flex-1 space-y-4 pr-1">
              <div className="space-y-2">
                <Label htmlFor="senderEmail">{t('pages.animal.contactDialog.senderEmail')}</Label>
                <Input
                  id="senderEmail"
                  type="email"
                  required
                  value={senderEmail}
                  onChange={(e) => setSenderEmail(e.target.value)}
                  autoComplete="email"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="senderName">{t('pages.animal.contactDialog.senderName')}</Label>
                  <Input
                    id="senderName"
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                    autoComplete="name"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="senderPhone">{t('pages.animal.contactDialog.senderPhone')}</Label>
                  <Input
                    id="senderPhone"
                    value={senderPhone}
                    onChange={(e) => setSenderPhone(e.target.value)}
                    inputMode="tel"
                    autoComplete="tel"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="contactMessage">{t('pages.animal.contactDialog.messageLabel')}</Label>
                <Textarea
                  id="contactMessage"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={t('pages.animal.contactDialog.messagePlaceholder')}
                />
              </div>

              <div className="rounded-lg border bg-muted/30 p-4 text-sm">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <div className="text-xs font-medium text-muted-foreground">{t('form.fields.full_name')}</div>
                    <div className="mt-1 break-words">
                      {reporterFullName?.trim() ? reporterFullName.trim() : t('common.notProvided')}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-muted-foreground">{t('form.fields.email')}</div>
                    <div className="mt-1 flex items-start justify-between gap-2">
                      <div className="min-w-0 break-words">
                        {reporterEmail?.trim() ? maskEmail(reporterEmail.trim()) : t('common.notProvided')}
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 shrink-0"
                        onClick={() => copyToClipboard('reporterEmail', reporterEmail)}
                        disabled={!reporterEmail}
                        aria-label={t('pages.animal.contactDialog.copyEmail')}
                        title={t('pages.animal.contactDialog.copyEmail')}>
                        <Copy className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-muted-foreground">{t('form.fields.phone')}</div>
                    <div className="mt-1 flex items-start justify-between gap-2">
                      <div className="min-w-0 break-words">
                        {reporterPhone?.trim() ? maskPhone(reporterPhone.trim()) : t('common.notProvided')}
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 shrink-0"
                        onClick={() => copyToClipboard('reporterPhone', reporterPhone)}
                        disabled={!reporterPhone}
                        aria-label={t('pages.animal.contactDialog.copyPhone')}
                        title={t('pages.animal.contactDialog.copyPhone')}>
                        <Copy className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-muted-foreground">{t('form.fields.street')}</div>
                    <div className="mt-1 break-words">{street?.trim() ? street.trim() : t('common.notProvided')}</div>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-muted-foreground">{t('form.fields.zip')}</div>
                    <div className="mt-1 break-words">{zip?.trim() ? zip.trim() : t('common.notProvided')}</div>
                  </div>
                </div>

                {copiedField ? (
                  <div className="mt-3 text-xs text-muted-foreground">{t('pages.animal.contactDialog.copied')}</div>
                ) : null}
              </div>

              {submissionMessage ? (
                <div
                  className={[
                    'rounded-md border px-4 py-3 text-sm',
                    submissionState === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : submissionState === 'error'
                        ? 'border-rose-200 bg-rose-50 text-rose-900'
                        : 'border-amber-200 bg-amber-50 text-amber-900',
                  ].join(' ')}>
                  {submissionMessage}
                </div>
              ) : null}
            </div>

            <DialogFooter className="shrink-0 pt-2">
              <div className="flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
                <DialogClose asChild>
                  <Button type="button" variant="outline" className="w-full sm:w-auto">
                    {t('common.cancel')}
                  </Button>
                </DialogClose>
                <Button
                  type="submit"
                  disabled={submissionState === 'submitting' || submissionState === 'success'}
                  className="w-full sm:w-auto">
                  {submissionState === 'submitting' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Mail className="h-4 w-4" />
                  )}
                  {t('pages.animal.contactDialog.sendAction')}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
