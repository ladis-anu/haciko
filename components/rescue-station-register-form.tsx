'use client';

import { useEffect, useMemo, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';

import type { RescueStationRegion } from '#shared/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

const EMPTY = '';

export function RescueStationRegisterForm() {
  const locale = useLocale();
  const t = useTranslations();

  const [regions, setRegions] = useState<RescueStationRegion[]>([]);
  const [isLoadingRegions, setIsLoadingRegions] = useState(true);
  const [regionError, setRegionError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [regionKey, setRegionKey] = useState('');
  const [stationType, setStationType] = useState('');
  const [address, setAddress] = useState('');
  const [coverageArea, setCoverageArea] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [submittedByName, setSubmittedByName] = useState('');
  const [submittedByEmail, setSubmittedByEmail] = useState('');
  const [submittedByPhone, setSubmittedByPhone] = useState('');
  const [moderationNote, setModerationNote] = useState('');

  const [submitState, setSubmitState] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setIsLoadingRegions(true);
      setRegionError(null);
      try {
        const res = await fetch('/api/rescue-stations');
        if (!res.ok) {
          throw new Error('Failed to load regions');
        }
        const json = (await res.json()) as { regions?: RescueStationRegion[] };
        if (cancelled) {
          return;
        }
        const nextRegions = Array.isArray(json.regions) ? json.regions : [];
        setRegions(nextRegions);
        if (nextRegions.length > 0) {
          setRegionKey(nextRegions[0].key);
        }
      } catch (error) {
        console.error('Failed to load rescue station regions for register form:', error);
        if (!cancelled) {
          setRegionError(t('pages.rescueStations.register.loadRegionsFailed'));
        }
      } finally {
        if (!cancelled) {
          setIsLoadingRegions(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [t]);

  const isSubmitDisabled = useMemo(() => {
    if (submitState === 'submitting') {
      return true;
    }
    return !name.trim() || !address.trim() || !phone.trim() || !email.trim() || !regionKey;
  }, [address, email, name, phone, regionKey, submitState]);

  const resetForm = () => {
    setName('');
    setStationType('');
    setAddress('');
    setCoverageArea('');
    setPhone('');
    setEmail('');
    setWebsiteUrl('');
    setSourceUrl('');
    setSubmittedByName('');
    setSubmittedByEmail('');
    setSubmittedByPhone('');
    setModerationNote('');
  };

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSubmitDisabled) {
      return;
    }

    setSubmitState('submitting');
    setSubmitMessage(null);

    const payload = {
      address: address.trim(),
      coverage_area: coverageArea.trim() || undefined,
      email: email.trim(),
      moderation_note: moderationNote.trim() || undefined,
      name: name.trim(),
      phone: phone.trim(),
      region_key: regionKey,
      source_url: sourceUrl.trim() || undefined,
      station_type: stationType.trim() || undefined,
      submitted_by_email: submittedByEmail.trim() || undefined,
      submitted_by_name: submittedByName.trim() || undefined,
      submitted_by_phone: submittedByPhone.trim() || undefined,
      website_url: websiteUrl.trim() || undefined,
    };

    try {
      const res = await fetch('/api/rescue-stations/register', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const json = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(json?.error ?? 'Request failed');
      }

      setSubmitState('success');
      setSubmitMessage(t('pages.rescueStations.register.success'));
      resetForm();
    } catch (error) {
      console.error('Failed to submit rescue station registration:', error);
      setSubmitState('error');
      setSubmitMessage(t('pages.rescueStations.register.error'));
    }
  };

  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>{t('pages.rescueStations.register.title')}</CardTitle>
        <CardDescription>{t('pages.rescueStations.register.subtitle')}</CardDescription>
      </CardHeader>
      <CardContent>
        {regionError ? <p className="mb-4 text-sm text-rose-700">{regionError}</p> : null}
        <form className="grid gap-4" onSubmit={onSubmit}>
          <div className="grid gap-2">
            <Label htmlFor="name">{t('forms.rescueStations.name')}</Label>
            <Input id="name" value={name} onChange={(event) => setName(event.target.value)} required />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="region">{t('forms.rescueStations.region')}</Label>
            <Select
              value={regionKey || EMPTY}
              onValueChange={setRegionKey}
              disabled={isLoadingRegions || regions.length === 0}>
              <SelectTrigger id="region" aria-label={t('forms.rescueStations.region')}>
                <SelectValue placeholder={t('forms.rescueStations.region')} />
              </SelectTrigger>
              <SelectContent>
                {regions.map((region) => (
                  <SelectItem key={region.key} value={region.key}>
                    {locale === 'cs' ? region.name_cs : region.name_en}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="stationType">{t('forms.rescueStations.stationType')}</Label>
            <Input id="stationType" value={stationType} onChange={(event) => setStationType(event.target.value)} />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="address">{t('forms.rescueStations.address')}</Label>
            <Textarea id="address" value={address} onChange={(event) => setAddress(event.target.value)} required />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="coverageArea">{t('forms.rescueStations.coverageArea')}</Label>
            <Textarea
              id="coverageArea"
              value={coverageArea}
              onChange={(event) => setCoverageArea(event.target.value)}
            />
          </div>

          <div className="grid gap-2 sm:grid-cols-2 sm:gap-4">
            <div className="grid gap-2">
              <Label htmlFor="phone">{t('forms.rescueStations.phone')}</Label>
              <Input id="phone" value={phone} onChange={(event) => setPhone(event.target.value)} required />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="email">{t('forms.rescueStations.email')}</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2 sm:gap-4">
            <div className="grid gap-2">
              <Label htmlFor="websiteUrl">{t('forms.rescueStations.website')}</Label>
              <Input
                id="websiteUrl"
                type="url"
                value={websiteUrl}
                onChange={(event) => setWebsiteUrl(event.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="sourceUrl">{t('forms.rescueStations.sourceUrl')}</Label>
              <Input
                id="sourceUrl"
                type="url"
                value={sourceUrl}
                onChange={(event) => setSourceUrl(event.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-3 sm:gap-4">
            <div className="grid gap-2">
              <Label htmlFor="submittedByName">{t('forms.rescueStations.submitterName')}</Label>
              <Input
                id="submittedByName"
                value={submittedByName}
                onChange={(event) => setSubmittedByName(event.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="submittedByEmail">{t('forms.rescueStations.submitterEmail')}</Label>
              <Input
                id="submittedByEmail"
                type="email"
                value={submittedByEmail}
                onChange={(event) => setSubmittedByEmail(event.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="submittedByPhone">{t('forms.rescueStations.submitterPhone')}</Label>
              <Input
                id="submittedByPhone"
                value={submittedByPhone}
                onChange={(event) => setSubmittedByPhone(event.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="moderationNote">{t('forms.rescueStations.note')}</Label>
            <Textarea
              id="moderationNote"
              value={moderationNote}
              onChange={(event) => setModerationNote(event.target.value)}
            />
          </div>

          <Button type="submit" disabled={isSubmitDisabled}>
            {submitState === 'submitting'
              ? t('pages.rescueStations.register.submitting')
              : t('pages.rescueStations.register.submit')}
          </Button>

          {submitMessage ? (
            <p className={submitState === 'success' ? 'text-sm text-emerald-700' : 'text-sm text-rose-700'}>
              {submitMessage}
            </p>
          ) : null}
        </form>
      </CardContent>
    </Card>
  );
}
