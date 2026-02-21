'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Loader2, Sparkles } from 'lucide-react';

import type { AnimalBreed } from '#shared/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

type EventType = 'lost' | 'found';
type AnimalType = 'dog' | 'cat' | 'bird' | 'other';
type Gender = 'male' | 'female' | 'unknown';
type Size = 'tiny' | 'small' | 'medium' | 'large';

type MatchTier = 'near_exact' | 'strong' | 'possible' | 'weak';

interface AnalyzePhotoResponse {
  inferred: {
    animalType: AnimalType | null;
    breedCandidates: string[];
    colorHints: string[];
    confidence: number;
    description: string;
    gender: Gender;
    size: Size | null;
  };
  queryEmbedding?: number[];
}

interface MatchItem {
  id: number;
  confidence: number;
  score: number;
  tier: MatchTier;
  isNearExact: boolean;
  name: string | null;
  photoUrl: string | null;
  summary: {
    city: string | null;
  };
}

interface MatchesResponse {
  hasNearExactMatch: boolean;
  matches: MatchItem[];
}

interface ListingAiSearchProps {
  breeds: AnimalBreed[];
  districtId?: number | null;
  regionId?: number | null;
  reportEventType: EventType;
}

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function resolveBreedId(candidates: string[], animalType: AnimalType | null, breeds: AnimalBreed[]): number | null {
  if (!animalType) {
    return null;
  }

  const normalizedBreedMap = new Map(
    breeds.filter((breed) => breed.animal_type === animalType).map((breed) => [normalize(breed.name), breed.id]),
  );

  for (const candidate of candidates) {
    const id = normalizedBreedMap.get(normalize(candidate));
    if (id) {
      return id;
    }
  }

  return null;
}

export function ListingAiSearch({ breeds, districtId = null, regionId = null, reportEventType }: ListingAiSearchProps) {
  const t = useTranslations();
  const locale = useLocale();

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [nearExact, setNearExact] = useState(false);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }

    const nextPreview = URL.createObjectURL(selectedFile);
    setPreviewUrl(nextPreview);
    return () => {
      URL.revokeObjectURL(nextPreview);
    };
  }, [selectedFile]);

  const hasLocation = Boolean(districtId || regionId);
  const topMatches = useMemo(() => matches.slice(0, 6), [matches]);

  const analyzePhoto = async () => {
    if (!selectedFile) {
      setErrorMessage(t('pages.report.ai.photoRequired'));
      return;
    }

    setIsProcessing(true);
    setErrorMessage(null);

    try {
      const formData = new FormData();
      formData.append('photo', selectedFile);

      const analyzeResponse = await fetch('/api/report/analyze-photo', {
        body: formData,
        method: 'POST',
      });

      if (!analyzeResponse.ok) {
        throw new Error(t('pages.report.ai.analyzeFailed'));
      }

      const analyzeJson = (await analyzeResponse.json()) as AnalyzePhotoResponse;
      const inferred = analyzeJson.inferred;
      const resolvedBreedId = resolveBreedId(inferred.breedCandidates, inferred.animalType, breeds);

      const matchResponse = await fetch('/api/report/matches', {
        body: JSON.stringify({
          animalType: inferred.animalType ?? undefined,
          breedId: resolvedBreedId ?? undefined,
          colorCodes: inferred.colorHints,
          districtId: districtId ?? undefined,
          eventType: reportEventType,
          gender: inferred.gender,
          includeSameEventType: false,
          limit: 8,
          queryEmbedding: analyzeJson.queryEmbedding,
          regionId: regionId ?? undefined,
          size: inferred.size ?? undefined,
        }),
        headers: {
          'content-type': 'application/json',
        },
        method: 'POST',
      });

      if (!matchResponse.ok) {
        throw new Error(t('pages.report.ai.matchFailed'));
      }

      const matchJson = (await matchResponse.json()) as MatchesResponse;
      setMatches(matchJson.matches);
      setNearExact(matchJson.hasNearExactMatch);
    } catch (error) {
      console.error(error);
      setErrorMessage(error instanceof Error ? error.message : t('pages.report.ai.unexpectedError'));
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="h-5 w-5" />
          {t('pages.listAiSearch.title')}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">{t('pages.listAiSearch.description')}</p>

        <div className="space-y-2">
          <Input
            type="file"
            accept="image/*"
            onChange={(event) => {
              const file = event.target.files?.[0] ?? null;
              setSelectedFile(file);
            }}
          />
          {previewUrl ? (
            <img
              src={previewUrl}
              alt={t('pages.report.ai.previewAlt')}
              className="h-44 w-full rounded-md object-cover"
            />
          ) : null}
          <Button type="button" onClick={() => void analyzePhoto()} disabled={isProcessing || !selectedFile}>
            {isProcessing ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {t('pages.report.ai.processing')}
              </>
            ) : (
              t('pages.listAiSearch.analyzeCta')
            )}
          </Button>
        </div>

        {nearExact ? (
          <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {t('pages.listAiSearch.nearExactWarning')}
          </div>
        ) : null}

        {!hasLocation ? <p className="text-xs text-muted-foreground">{t('pages.report.ai.locationTip')}</p> : null}

        {topMatches.length ? (
          <div className="space-y-3">
            <h3 className="text-sm font-medium">{t('pages.report.ai.closestMatches')}</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {topMatches.map((match) => (
                <article key={match.id} className="overflow-hidden rounded-md border border-border">
                  {match.photoUrl ? (
                    <img
                      src={match.photoUrl}
                      alt={match.name ?? t('pages.animal.photoAltFallback')}
                      className="h-28 w-full object-cover"
                    />
                  ) : null}
                  <div className="space-y-2 p-3">
                    <p className="text-sm font-semibold">{match.name ?? t('common.notProvided')}</p>
                    <p className="text-xs text-muted-foreground">
                      {t('pages.report.ai.matchMeta', {
                        confidence: match.confidence,
                        score: match.score,
                      })}
                    </p>
                    <p className="text-xs text-muted-foreground">{match.summary.city ?? t('common.notProvided')}</p>
                    <Button asChild size="sm" variant="outline" className="w-full">
                      <Link href={`/${locale}/animal/${match.id}`}>{t('pages.report.ai.openListing')}</Link>
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        ) : null}

        {errorMessage ? <p className="text-sm text-rose-700">{errorMessage}</p> : null}
      </CardContent>
    </Card>
  );
}
