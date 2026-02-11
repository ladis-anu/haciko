'use client';

import { useState } from 'react';
import { Copy } from 'lucide-react';

import { Button } from '@/components/ui/button';

interface MaskedContactFieldProps {
  label: string;
  value: string | null;
  type: 'email' | 'phone';
  copyLabel: string;
  copiedLabel: string;
}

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
  const digits = phone.replaceAll(/\s+/g, '');
  if (digits.length <= 4) {
    return `***${digits}`;
  }
  const tail = digits.slice(-3);
  return `***${tail}`;
}

export function MaskedContactField({ label, value, type, copyLabel, copiedLabel }: MaskedContactFieldProps) {
  const [copied, setCopied] = useState(false);

  const displayValue = value?.trim() ? (type === 'email' ? maskEmail(value.trim()) : maskPhone(value.trim())) : null;

  const handleCopy = async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value.trim());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch (error) {
      console.error(error);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <span className="font-medium">{label}:</span>
      <span className="break-words">{displayValue ?? '—'}</span>
      {value?.trim() ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-6 w-6 shrink-0"
          onClick={handleCopy}
          aria-label={copyLabel}
          title={copyLabel}>
          {copied ? <span className="text-xs text-emerald-600">✓</span> : <Copy className="h-3 w-3" />}
        </Button>
      ) : null}
      {copied ? <span className="text-xs text-muted-foreground">{copiedLabel}</span> : null}
    </div>
  );
}
