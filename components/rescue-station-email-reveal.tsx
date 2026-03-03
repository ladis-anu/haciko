'use client';

import { Copy, Eye, Mail } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';

export interface RescueStationEmailRevealProps {
  email: string;
  mode: 'actions' | 'inline';
  sendLabel?: string;
}

function maskEmail(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) {
    return '***';
  }
  const [local, domain] = parts;
  if (local.length <= 2) {
    return `**@${domain}`;
  }
  return `${local.slice(0, 1)}***${local.slice(-1)}@${domain}`;
}

export function RescueStationEmailReveal({ email, mode, sendLabel }: RescueStationEmailRevealProps) {
  const t = useTranslations();
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);

  const normalizedEmail = email.trim();
  if (normalizedEmail.length === 0) {
    return null;
  }

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(normalizedEmail);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1_500);
    } catch (error) {
      console.error('Failed to copy rescue station email:', error);
    }
  };

  if (mode === 'actions') {
    return (
      <div className="flex flex-wrap gap-2">
        {!revealed ? (
          <Button size="sm" variant="outline" onClick={() => setRevealed(true)}>
            <Eye className="mr-1 h-3.5 w-3.5" />
            {t('pages.rescueStations.contact.revealEmail')}
          </Button>
        ) : (
          <>
            <Button asChild size="sm" variant="outline">
              <a href={`mailto:${normalizedEmail}`}>
                <Mail className="mr-1 h-3.5 w-3.5" />
                {sendLabel ?? t('pages.rescueStations.detail.email')}
              </a>
            </Button>
            <Button size="sm" variant="outline" onClick={() => void onCopy()}>
              <Copy className="mr-1 h-3.5 w-3.5" />
              {copied ? t('pages.rescueStations.contact.copied') : t('pages.rescueStations.contact.copyEmail')}
            </Button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <p>{revealed ? normalizedEmail : maskEmail(normalizedEmail)}</p>
      <div className="flex flex-wrap gap-2">
        {!revealed ? (
          <Button size="sm" variant="outline" onClick={() => setRevealed(true)}>
            <Eye className="mr-1 h-3.5 w-3.5" />
            {t('pages.rescueStations.contact.revealEmail')}
          </Button>
        ) : (
          <>
            <Button asChild size="sm" variant="outline">
              <a href={`mailto:${normalizedEmail}`}>
                <Mail className="mr-1 h-3.5 w-3.5" />
                {sendLabel ?? t('pages.rescueStations.detail.email')}
              </a>
            </Button>
            <Button size="sm" variant="outline" onClick={() => void onCopy()}>
              <Copy className="mr-1 h-3.5 w-3.5" />
              {copied ? t('pages.rescueStations.contact.copied') : t('pages.rescueStations.contact.copyEmail')}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
