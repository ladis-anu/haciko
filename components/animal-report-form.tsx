'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { GripVertical, Loader2, Sparkles, Trash2, X } from 'lucide-react';

import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import type { DragEndEvent } from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

import type { AnimalBreed, District, ListingTier, Region } from '#shared/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { AnimalCard } from '@/components/animal-card';
import type { AnimalListItem } from '@/components/animal-card';
import { ReportAiAssistant } from '@/components/report-ai-assistant';
import { useReportStore } from '@/lib/stores/report-store';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { extractAnimalColorKeys, formatAnimalColorLabel, getAnimalColorSuggestions } from '@/lib/animal-colors';
import { toDateInputValue } from '@/lib/date';
import {
  deleteReportDraftFiles,
  deleteReportDraftFromSession,
  loadReportDraftFiles,
  loadReportDraftFromSession,
  saveReportDraftFiles,
  saveReportDraftToSession,
} from '@/lib/report-draft';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { buildAnimalDetailPath, buildPublicPath, localizeAppPath } from '@/lib/animal-routes';
import { cn } from '@/lib/utils';

type SubmissionState = 'idle' | 'submitting' | 'success' | 'error';
type CreateStep = 'edit' | 'review' | 'result';
type ConfirmationEmailState = 'idle' | 'sending' | 'sent' | 'error';
type PhotoItemStatus = 'idle' | 'uploading' | 'uploaded' | 'error';

type EventType = 'lost' | 'found';
type AnimalType = 'dog' | 'cat' | 'bird' | 'other';
type Gender = 'male' | 'female' | 'unknown';
type Size = 'tiny' | 'small' | 'medium' | 'large';

const MAX_PHOTOS = 8;
const COLOR_DATALIST_ID = 'animal-report-color-suggestions';
const REWARD_DRAFT_STORAGE_PREFIX = 'haciko:animal-report:reward:v1:';
const REWARD_OFFERED_QUERY_PARAM = 'rewardOffered';
const REWARD_AMOUNT_QUERY_PARAM = 'rewardAmount';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PAID_LISTING_PLAN_CODE: ListingTier = 'paid_lost_boost';
const IS_PAID_LISTING_UI_ENABLED = process.env.NEXT_PUBLIC_PAID_LISTING_ENABLED === 'true';
const MATCH_DECISION_MODE = process.env.NEXT_PUBLIC_REPORT_MATCH_DECISION_MODE ?? 'hard';

interface RewardDraftState {
  version: 1;
  rewardOffered: boolean;
  rewardAmount: string;
}

const readRewardDraftState = (key: string): RewardDraftState | null => {
  if (typeof window === 'undefined') {
    return null;
  }

  const sources = [window.sessionStorage, window.localStorage];
  for (const storage of sources) {
    try {
      const raw = storage.getItem(key);
      if (!raw) {
        continue;
      }
      const parsed = JSON.parse(raw) as { rewardAmount?: unknown; rewardOffered?: unknown; version?: unknown };
      if (parsed.version !== 1) {
        continue;
      }
      if (typeof parsed.rewardOffered !== 'boolean' || typeof parsed.rewardAmount !== 'string') {
        continue;
      }
      return { rewardAmount: parsed.rewardAmount, rewardOffered: parsed.rewardOffered, version: 1 };
    } catch {
      continue;
    }
  }

  return null;
};

const writeRewardDraftState = (key: string, draft: RewardDraftState): void => {
  if (typeof window === 'undefined') {
    return;
  }
  const serialized = JSON.stringify(draft);
  for (const storage of [window.sessionStorage, window.localStorage]) {
    try {
      storage.setItem(key, serialized);
    } catch {
      continue;
    }
  }
};

const removeRewardDraftState = (key: string): void => {
  if (typeof window === 'undefined') {
    return;
  }
  for (const storage of [window.sessionStorage, window.localStorage]) {
    try {
      storage.removeItem(key);
    } catch {
      continue;
    }
  }
};

interface PhotoItem {
  id: string;
  // If present, the photo is newly selected and requires upload.
  file?: File;
  previewUrl?: string;
  publicUrl?: string;
  storagePath?: string;
  status: PhotoItemStatus;
  error: string | null;
}

const ANIMAL_TYPES: { value: AnimalType; labelKey: string }[] = [
  { labelKey: 'animal.types.dog', value: 'dog' },
  { labelKey: 'animal.types.cat', value: 'cat' },
  { labelKey: 'animal.types.bird', value: 'bird' },
  { labelKey: 'animal.types.other', value: 'other' },
];

const GENDERS: { value: Gender; labelKey: string }[] = [
  { labelKey: 'animal.genders.male', value: 'male' },
  { labelKey: 'animal.genders.female', value: 'female' },
  { labelKey: 'animal.genders.unknown', value: 'unknown' },
];

const SIZES: { value: Size; labelKey: string }[] = [
  { labelKey: 'animal.sizes.tiny', value: 'tiny' },
  { labelKey: 'animal.sizes.small', value: 'small' },
  { labelKey: 'animal.sizes.medium', value: 'medium' },
  { labelKey: 'animal.sizes.large', value: 'large' },
];

export interface AnimalReportInitialValues {
  event_type: EventType;
  animal_type: AnimalType;
  breed_id: number | null;
  name: string | null;
  gender: Gender | null;
  color: string | null;
  age: number | null;
  size: Size | null;
  reward: number | null;
  event_date: string | null;
  region_id: number | null;
  district_id: number | null;
  city: string | null;
  street: string | null;
  zip: string | null;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  additional_comment: string | null;
  photo_urls: Array<string> | null;
  photo_url: string | null;
  status: string | null;
}

export interface AnimalReportFormProps {
  mode: 'create' | 'edit';
  initialEventType?: EventType;
  animalId?: number;
  initialValues?: Partial<AnimalReportInitialValues>;
}

export function AnimalReportForm({ mode, initialEventType, animalId, initialValues }: AnimalReportFormProps) {
  const t = useTranslations();
  const locale = useLocale();
  const searchParams = useSearchParams();
  const isEdit = mode === 'edit';
  const isCreate = mode === 'create';
  const photoDndContextId = useId();
  const rewardDraftStorageKey = useMemo(
    () => `${REWARD_DRAFT_STORAGE_PREFIX}${isEdit ? `edit:${animalId ?? 'unknown'}` : 'create'}`,
    [animalId, isEdit],
  );

  const readRewardDraftFromSearchParams = useCallback((): RewardDraftState | null => {
    const offeredParam = searchParams.get(REWARD_OFFERED_QUERY_PARAM);
    if (offeredParam !== 'yes' && offeredParam !== 'no') {
      return null;
    }

    const amountParam = searchParams.get(REWARD_AMOUNT_QUERY_PARAM);
    const rewardOffered = offeredParam === 'yes';
    return {
      rewardAmount: amountParam ?? '',
      rewardOffered,
      version: 1,
    };
  }, [searchParams]);

  const writeRewardDraftToUrl = useCallback((nextRewardOffered: boolean, nextRewardAmount: string) => {
    if (typeof window === 'undefined') {
      return;
    }

    const params = new URLSearchParams(window.location.search);
    params.set(REWARD_OFFERED_QUERY_PARAM, nextRewardOffered ? 'yes' : 'no');
    if (nextRewardAmount.trim().length > 0) {
      params.set(REWARD_AMOUNT_QUERY_PARAM, nextRewardAmount);
    } else {
      params.delete(REWARD_AMOUNT_QUERY_PARAM);
    }

    const query = params.toString();
    const nextUrl = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
    window.history.replaceState(window.history.state, '', nextUrl);
  }, []);

  const removeRewardDraftFromUrl = useCallback(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const params = new URLSearchParams(window.location.search);
    params.delete(REWARD_OFFERED_QUERY_PARAM);
    params.delete(REWARD_AMOUNT_QUERY_PARAM);
    const query = params.toString();
    const nextUrl = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
    window.history.replaceState(window.history.state, '', nextUrl);
  }, []);

  const [submissionState, setSubmissionState] = useState<SubmissionState>('idle');
  const [submissionMessage, setSubmissionMessage] = useState<string | null>(null);
  const [createStep, setCreateStep] = useState<CreateStep>('edit');
  const [createdAnimalId, setCreatedAnimalId] = useState<number | null>(null);
  const [confirmationEmailState, setConfirmationEmailState] = useState<ConfirmationEmailState>('idle');
  const [watchdogOptIn, setWatchdogOptIn] = useState<boolean>(true);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [authDialogOpen, setAuthDialogOpen] = useState(false);
  const [paymentRetryAnimalId, setPaymentRetryAnimalId] = useState<number | null>(null);
  const [listingTier, setListingTier] = useState<ListingTier>('free');

  // Zustand form state
  const {
    eventType,
    animalType,
    breedId,
    name,
    gender,
    color,
    age,
    size,
    eventDate,
    regionId,
    districtId,
    city,
    street,
    zip,
    fullName,
    email,
    phone,
    additionalComment,
    updateForm,
    resetForm: resetZustandForm,
    aiSuggestedFields,
    clearAiSuggestion,
    aiAnalysisTimestamp,
    aiMatches,
    aiNearExact,
    aiUserContinued,
    sessionId,
  } = useReportStore();

  const [rewardOffered, setRewardOffered] = useState<boolean>(initialValues?.reward != null);
  const [rewardAmount, setRewardAmount] = useState<string>(
    initialValues?.reward != null && Number(initialValues.reward) > 0 ? String(initialValues.reward) : '',
  );
  const skipInitialRewardPersistRef = useRef(true);
  const [listingStatus, setListingStatus] = useState<'lost' | 'saved'>(() =>
    initialValues?.status === 'saved' ? 'saved' : 'lost',
  );

  const aiAnalysisState = useMemo(() => {
    if (!aiAnalysisTimestamp || aiMatches.length === 0) return null;
    return {
      hasMatches: aiMatches.length > 0,
      hasNearExactMatch: aiNearExact,
      hasStrongMatch: aiMatches.some((match) => match.tier === 'strong'),
      hasStrongOrNearMatch: aiMatches.some((match) => match.tier === 'strong' || match.tier === 'near_exact'),
      matchIds: aiMatches.map((match) => match.id),
      sessionId,
      userContinued: aiUserContinued,
    };
  }, [aiAnalysisTimestamp, aiMatches, aiNearExact, aiUserContinued, sessionId]);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const photoUploadsRef = useRef<Record<string, Promise<string | null>>>({});
  const photosToDeleteRef = useRef<Set<string>>(new Set());
  const createId = () =>
    typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;

  const [photoLimitMessage, setPhotoLimitMessage] = useState<string | null>(null);
  const [photoItems, setPhotoItems] = useState<PhotoItem[]>(() => {
    const urls =
      (initialValues?.photo_urls?.filter((u): u is string => typeof u === 'string' && u.trim().length > 0) ?? []) || [];
    const fallback = initialValues?.photo_url && urls.length === 0 ? [initialValues.photo_url] : [];
    const merged = urls.length ? urls : fallback;
    return merged.map((url, idx) => ({
      error: null,
      id: `initial-photo-${idx}-${url}`,
      publicUrl: url,
      status: 'uploaded' as const,
      storagePath: undefined,
    }));
  });
  const photoItemsRef = useRef<PhotoItem[]>(photoItems);

  const [regions, setRegions] = useState<Region[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [breeds, setBreeds] = useState<AnimalBreed[]>([]);

  const statusRef = useRef<HTMLDivElement | null>(null);

  const hasMountedRef = useRef(false);
  const skipRegionResetRef = useRef(true);
  const skipTypeResetRef = useRef(true);
  const previousAnimalTypeRef = useRef<AnimalType | null>(null);

  useEffect(() => {
    // Sync initialValues to Zustand if they exist during initialization.
    if (hasMountedRef.current) {
      return;
    }

    // We only want to apply these on initial load or edit if explicitly set.
    if (initialValues && Object.keys(initialValues).length > 0) {
      updateForm({
        eventType: initialValues.event_type ?? initialEventType ?? 'lost',
        animalType: initialValues.animal_type ?? 'dog',
        breedId: initialValues.breed_id ?? null,
        name: initialValues.name ?? '',
        gender: (initialValues.gender as Gender | null) ?? 'unknown',
        color: initialValues.color ?? '',
        age: initialValues.age != null ? String(initialValues.age) : '',
        size: (initialValues.size as Size | null) ?? 'medium',
        eventDate: toDateInputValue(initialValues.event_date ?? null),
        regionId: initialValues.region_id ?? null,
        districtId: initialValues.district_id ?? null,
        city: initialValues.city ?? '',
        street: initialValues.street ?? '',
        zip: initialValues.zip ?? '',
        fullName: initialValues.full_name ?? '',
        email: initialValues.email ?? '',
        phone: initialValues.phone ?? '',
        additionalComment: initialValues.additional_comment ?? '',
      });
    } else if (initialEventType) {
      updateForm({ eventType: initialEventType });
    }

    hasMountedRef.current = true;
    skipRegionResetRef.current = true;
    skipTypeResetRef.current = true;
  }, [initialValues, initialEventType, updateForm]);

  useEffect(() => {
    // Removed old effect that resynced initialEventType
  }, []);

  useEffect(() => {
    skipInitialRewardPersistRef.current = true;
    const draft = readRewardDraftFromSearchParams() ?? readRewardDraftState(rewardDraftStorageKey);
    if (draft) {
      setRewardOffered(draft.rewardOffered);
      setRewardAmount(draft.rewardAmount);
    }
  }, [readRewardDraftFromSearchParams, rewardDraftStorageKey]);

  const persistRewardDraft = useCallback(
    (nextRewardOffered: boolean, nextRewardAmount: string) => {
      writeRewardDraftState(rewardDraftStorageKey, {
        rewardAmount: nextRewardAmount,
        rewardOffered: nextRewardOffered,
        version: 1,
      });
      writeRewardDraftToUrl(nextRewardOffered, nextRewardAmount);
    },
    [rewardDraftStorageKey, writeRewardDraftToUrl],
  );

  useEffect(() => {
    if (skipInitialRewardPersistRef.current) {
      skipInitialRewardPersistRef.current = false;
      return;
    }
    persistRewardDraft(rewardOffered, rewardAmount);
  }, [persistRewardDraft, rewardAmount, rewardOffered]);

  useEffect(() => {
    if (eventType !== 'lost' && listingTier !== 'free') {
      setListingTier('free');
    }
  }, [eventType, listingTier]);

  useEffect(() => {
    // Analysis state is now driven directly by selectors from Zustand, so we don't reset it manually on eventType change.
    // However, if we change the eventType we might want to clear the AI matches so they don't incorrectly apply to the new type context.
    const { updateAiState, aiMatches: storedAiMatches } = useReportStore.getState();
    if (storedAiMatches.length > 0) {
      updateAiState({
        aiMatches: [],
        aiNearExact: false,
        aiNoReliableMatches: false,
        aiUserContinued: false,
        aiLastMatchContext: null,
      });
    }
  }, [eventType]);

  useEffect(() => {
    if (typeof window === 'undefined' || !isCreate) {
      return;
    }

    const params = new URLSearchParams(window.location.search);
    let changed = false;

    if (eventType === 'lost' && params.has('type')) {
      params.delete('type');
      changed = true;
    } else if (eventType === 'found' && params.get('type') !== 'found') {
      params.set('type', 'found');
      changed = true;
    }

    if (changed) {
      const query = params.toString();
      const nextUrl = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
      window.history.replaceState(window.history.state, '', nextUrl);
    }
  }, [eventType, isCreate]);

  useEffect(() => {
    if (!isCreate) {
      return;
    }
    const paramDraftId = searchParams.get('draft');
    if (!paramDraftId) {
      return;
    }

    const draft = loadReportDraftFromSession(paramDraftId);
    if (!draft) {
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const photoIdsWithFiles = draft.photos.filter((p) => p.hasFile).map((p) => p.id);
        const fileMap = await loadReportDraftFiles(paramDraftId, photoIdsWithFiles);
        if (cancelled) {
          return;
        }

        skipRegionResetRef.current = true;
        skipTypeResetRef.current = true;
        const persistedRewardDraft = readRewardDraftFromSearchParams() ?? readRewardDraftState(rewardDraftStorageKey);

        setDraftId(paramDraftId);
        updateForm({
          eventType: draft.eventType,
          animalType: draft.animalType,
          breedId: draft.breedId,
          name: draft.name,
          gender: draft.gender,
          color: draft.color,
          age: draft.age,
          size: draft.size,
          eventDate: draft.eventDate,
          regionId: draft.regionId,
          districtId: draft.districtId,
          city: draft.city,
          street: draft.street,
          zip: draft.zip,
          fullName: draft.fullName,
          email: draft.email,
          phone: draft.phone,
          additionalComment: draft.additionalComment ?? '',
        });
        setListingTier(
          (draft as { listingTier?: ListingTier }).listingTier === PAID_LISTING_PLAN_CODE
            ? PAID_LISTING_PLAN_CODE
            : 'free',
        );
        setRewardOffered(persistedRewardDraft?.rewardOffered ?? draft.rewardOffered ?? false);
        setRewardAmount(persistedRewardDraft?.rewardAmount ?? draft.rewardAmount ?? '');

        const restoredPhotos: PhotoItem[] = draft.photos
          .map((p) => {
            const file = fileMap.get(p.id) ?? null;
            const previewUrl = file ? URL.createObjectURL(file) : undefined;
            const publicUrl = p.publicUrl ?? undefined;
            const storagePath = p.storagePath ?? undefined;
            const status: PhotoItemStatus = publicUrl ? 'uploaded' : file ? 'idle' : 'idle';

            if (!file && !publicUrl) {
              return null;
            }
            const nextItem: PhotoItem = {
              error: p.error,
              file: file ?? undefined,
              id: p.id,
              previewUrl,
              publicUrl,
              status,
              storagePath,
            };
            return nextItem;
          })
          .filter((p): p is PhotoItem => p !== null);

        setPhotoItems(restoredPhotos);

        const stepParam = searchParams.get('step');
        if (stepParam === 'review') {
          setCreateStep('review');
        } else {
          setCreateStep(draft.step);
        }
      } catch (error) {
        console.error(error);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isCreate, readRewardDraftFromSearchParams, rewardDraftStorageKey, searchParams, updateForm]);

  useEffect(() => {
    let cancelled = false;
    async function loadLookups() {
      try {
        const [regionsRes, districtsRes, breedsRes] = await Promise.all([
          fetch('/api/region'),
          fetch('/api/district'),
          fetch('/api/breed'),
        ]);

        if (!regionsRes.ok || !districtsRes.ok || !breedsRes.ok) {
          throw new Error('Failed to load lookups');
        }

        const [regionsJson, districtsJson, breedsJson] = (await Promise.all([
          regionsRes.json(),
          districtsRes.json(),
          breedsRes.json(),
        ])) as [Array<Region>, Array<District>, Array<AnimalBreed>];

        if (cancelled) {
          return;
        }
        setRegions(regionsJson);
        setDistricts(districtsJson);
        setBreeds(breedsJson);
      } catch (error) {
        console.error(error);
      }
    }

    void loadLookups();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    photoItemsRef.current = photoItems;
  }, [photoItems]);

  useEffect(
    () => () => {
      // Clean up object URLs on unmount.
      photoItemsRef.current.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
    },
    [],
  );

  useEffect(() => {
    if (!submissionMessage) {
      return;
    }
    const el = statusRef.current;
    if (!el) {
      return;
    }
    requestAnimationFrame(() => {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      el.focus();
    });
  }, [submissionMessage]);

  const visibleDistricts = useMemo(() => {
    if (!regionId) {
      return [];
    }
    return districts.filter((d) => d.region_id === regionId);
  }, [districts, regionId]);

  const visibleBreeds = useMemo(() => breeds.filter((b) => b.animal_type === animalType), [breeds, animalType]);

  const selectedRegionName = useMemo(() => regions.find((r) => r.id === regionId)?.name ?? null, [regions, regionId]);
  const selectedDistrictName = useMemo(
    () => districts.find((d) => d.id === districtId)?.name ?? null,
    [districts, districtId],
  );
  const selectedBreedName = useMemo(() => breeds.find((b) => b.id === breedId)?.name ?? null, [breeds, breedId]);
  const colorSuggestions = useMemo(() => getAnimalColorSuggestions((key) => t(key as never)), [t]);

  useEffect(() => {
    if (skipRegionResetRef.current) {
      skipRegionResetRef.current = false;
      return;
    }
    // Only reset the district when it no longer belongs to the selected region.
    // This avoids wiping the selection in edit mode due to incidental re-renders.
    if (!regionId) {
      updateForm({ districtId: null });
      return;
    }
    if (!districtId) {
      return;
    }
    if (districts.length === 0) {
      return;
    }
    const selectedDistrict = districts.find((d) => d.id === districtId) ?? null;
    if (selectedDistrict?.region_id === regionId) {
      return;
    }
    updateForm({ districtId: null });
  }, [districtId, districts, regionId, updateForm]);

  useEffect(() => {
    if (skipTypeResetRef.current) {
      skipTypeResetRef.current = false;
      // Initialize the baseline without clearing breed. This also avoids React Strict Mode
      // double-invoking effects on mount from wiping the selection.
      previousAnimalTypeRef.current = animalType;
      return;
    }
    if (previousAnimalTypeRef.current === animalType) {
      return;
    }
    previousAnimalTypeRef.current = animalType;
    updateForm({ breedId: null });
  }, [animalType, updateForm]);

  const resetForm = () => {
    setSubmissionState('idle');
    setSubmissionMessage(null);
    setCreateStep('edit');
    setCreatedAnimalId(null);
    setPaymentRetryAnimalId(null);
    setConfirmationEmailState('idle');
    setWatchdogOptIn(true);
    setListingTier('free');
    resetZustandForm();
    setPhotoLimitMessage(null);
    photoUploadsRef.current = {};
    photosToDeleteRef.current = new Set();
    photoItemsRef.current.forEach((item) => {
      if (item.previewUrl) {
        URL.revokeObjectURL(item.previewUrl);
      }
    });
    setPhotoItems([]);
    if (photoInputRef.current) {
      photoInputRef.current.value = '';
    }

    if (draftId) {
      deleteReportDraftFromSession(draftId);
      void deleteReportDraftFiles(draftId);
      setDraftId(null);
    }

    removeRewardDraftFromUrl();
  };

  const setValidationError = useCallback(
    (field: keyof AnimalReportInitialValues | 'photo_file', kind: 'required' | 'invalid' = 'required') => {
      setSubmissionState('error');
      setSubmissionMessage(
        t(kind === 'invalid' ? 'validation.invalid' : 'validation.required', {
          field: t(`form.fields.${field}` as const),
        }),
      );
    },
    [t],
  );

  const postMatchEvent = useCallback(
    async (payload: {
      eventName: 'analysis_completed' | 'near_exact_shown' | 'match_opened' | 'report_continued' | 'report_submitted';
      sessionId: string;
      nearExact?: boolean;
      matchedAnimalId?: number;
      matchedAnimalIds?: number[];
      metadata?: Record<string, unknown>;
    }) => {
      try {
        await fetch('/api/report/match-events', {
          body: JSON.stringify({
            ...payload,
            districtId: districtId ?? undefined,
            regionId: regionId ?? undefined,
            reportEventType: eventType,
          }),
          headers: {
            'content-type': 'application/json',
          },
          method: 'POST',
        });
      } catch (error) {
        console.error(error);
      }
    },
    [districtId, eventType, regionId],
  );

  const validateFormValues = useCallback((): { parsedAge: number | null; parsedRewardAmount: number | null } | null => {
    if (!eventDate) {
      setValidationError('event_date');
      return null;
    }
    if (!regionId) {
      setValidationError('region_id');
      return null;
    }
    if (!districtId) {
      setValidationError('district_id');
      return null;
    }
    if (!breedId) {
      setValidationError('breed_id');
      return null;
    }
    if (!color.trim()) {
      setValidationError('color');
      return null;
    }
    if (isCreate && photoItemsRef.current.length === 0) {
      setValidationError('photo_file');
      return null;
    }
    if (!city.trim()) {
      setValidationError('city');
      return null;
    }
    if (!zip.trim()) {
      setValidationError('zip');
      return null;
    }
    if (!fullName.trim()) {
      setValidationError('full_name');
      return null;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setValidationError('email');
      return null;
    }
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setValidationError('email', 'invalid');
      return null;
    }

    if (!phone.trim()) {
      setValidationError('phone');
      return null;
    }

    const requiresNearExactDecision = Boolean(
      isCreate && aiAnalysisState?.hasNearExactMatch && !aiAnalysisState.userContinued,
    );
    const requiresStrongDecisionForFound = Boolean(
      isCreate &&
      eventType === 'found' &&
      MATCH_DECISION_MODE === 'hard' &&
      aiAnalysisState?.hasStrongMatch &&
      !aiAnalysisState.userContinued,
    );

    if (requiresNearExactDecision || requiresStrongDecisionForFound) {
      setSubmissionState('error');
      setSubmissionMessage(t('pages.report.ai.decisionRequired'));
      return null;
    }

    const isLostEvent = eventType === 'lost';
    if (isLostEvent && !name.trim()) {
      setValidationError('name');
      return null;
    }
    if (isLostEvent && gender === 'unknown') {
      setValidationError('gender');
      return null;
    }
    if (isLostEvent && !street.trim()) {
      setValidationError('street');
      return null;
    }

    const trimmedAge = age.trim();
    if (isLostEvent && trimmedAge.length === 0) {
      setValidationError('age');
      return null;
    }
    let parsedAge: number | null = null;
    if (trimmedAge.length > 0) {
      const nextParsedAge = Number(trimmedAge);
      if (!Number.isFinite(nextParsedAge) || nextParsedAge < 0) {
        setValidationError('age', 'invalid');
        return null;
      }
      parsedAge = Math.round(nextParsedAge);
    }

    let parsedRewardAmount: number | null = null;
    if (isLostEvent && rewardOffered) {
      const trimmedRewardAmount = rewardAmount.trim();
      if (trimmedRewardAmount.length > 0) {
        const nextParsedValue = Number(trimmedRewardAmount);
        if (!Number.isFinite(nextParsedValue) || nextParsedValue < 0) {
          setValidationError('reward', 'invalid');
          return null;
        }
        parsedRewardAmount = Math.round(nextParsedValue);
      }
    }

    return { parsedAge, parsedRewardAmount };
  }, [
    age,
    aiAnalysisState,
    breedId,
    city,
    color,
    districtId,
    email,
    eventDate,
    eventType,
    fullName,
    gender,
    isCreate,
    name,
    phone,
    regionId,
    rewardAmount,
    rewardOffered,
    setValidationError,
    street,
    t,
    zip,
  ]);
  const getStoragePathFromPublicUrl = (publicUrl: string): string | null => {
    try {
      const url = new URL(publicUrl);
      const marker = '/storage/v1/object/public/photo/';
      const idx = url.pathname.indexOf(marker);
      if (idx === -1) {
        return null;
      }
      const path = url.pathname.slice(idx + marker.length);
      return decodeURIComponent(path);
    } catch {
      return null;
    }
  };

  const deleteFromStorageBestEffort = async (storagePaths: string[]) => {
    const unique = [...new Set(storagePaths.filter((p) => p && typeof p === 'string'))];
    if (unique.length === 0) {
      return;
    }
    try {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) {
        return;
      }
      const { error } = await supabase.storage.from('photo').remove(unique);
      if (error) {
        console.error(error);
      }
    } catch (error) {
      console.error(error);
    }
  };

  const uploadPhotoItem = useCallback(
    async (id: string): Promise<string | null> => {
      const existingPromise = photoUploadsRef.current[id];
      if (existingPromise) {
        return existingPromise;
      }

      const item = photoItemsRef.current.find((p) => p.id === id) ?? null;
      if (!item) {
        return null;
      }
      if (item.publicUrl) {
        return item.publicUrl;
      }
      const { file } = item;
      if (!file) {
        return null;
      }

      setPhotoItems((prev) => prev.map((p) => (p.id === id ? { ...p, error: null, status: 'uploading' as const } : p)));

      const promise = (async () => {
        const supabase = createSupabaseBrowserClient();
        if (!supabase) {
          throw new Error('Supabase not configured');
        }

        const uniqueToken =
          typeof crypto !== 'undefined' && 'randomUUID' in crypto
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random()}`;
        const { data: uploadData, error: uploadError } = await supabase.storage.from('photo').upload(uniqueToken, file);
        if (uploadError) {
          throw uploadError;
        }
        if (!uploadData) {
          return null;
        }

        const { data: urlData } = supabase.storage.from('photo').getPublicUrl(uploadData.path);
        const nextUrl = urlData.publicUrl ?? null;

        setPhotoItems((prev) =>
          prev.map((p) =>
            p.id === id
              ? {
                  ...p,
                  error: nextUrl ? null : t('pages.report.photoUploadFailed'),
                  publicUrl: nextUrl ?? undefined,
                  status: nextUrl ? ('uploaded' as const) : ('error' as const),
                  storagePath: uploadData.path,
                }
              : p,
          ),
        );

        return nextUrl;
      })().catch((error) => {
        console.error(error);
        setPhotoItems((prev) =>
          prev.map((p) =>
            p.id === id ? { ...p, error: t('pages.report.photoUploadFailed'), status: 'error' as const } : p,
          ),
        );
        return null;
      });

      photoUploadsRef.current[id] = promise;
      promise.finally(() => {
        // Avoid `delete` to satisfy `typescript-eslint(no-dynamic-delete)`.
        const { [id]: _removed, ...rest } = photoUploadsRef.current;
        photoUploadsRef.current = rest;
      });
      return promise;
    },
    [t],
  );

  const startUploadsForPending = useCallback(async () => {
    const pending = photoItemsRef.current.filter((p) => p.file && !p.publicUrl && p.status !== 'uploading');
    await Promise.all(pending.map((p) => uploadPhotoItem(p.id)));
  }, [uploadPhotoItem]);

  const ensureAllPhotosUploaded = async (): Promise<string[]> => {
    const urls: string[] = [];
    for (const item of photoItemsRef.current) {
      if (item.publicUrl) {
        urls.push(item.publicUrl);
        continue;
      }
      if (!item.file) {
        continue;
      }
      const nextUrl = await uploadPhotoItem(item.id);
      if (!nextUrl) {
        throw new Error(t('pages.report.photoUploadFailed'));
      }
      urls.push(nextUrl);
    }
    return urls;
  };

  useEffect(() => {
    // In create+review, pre-upload to hide latency while reading the review.
    if (!isCreate) {
      return;
    }
    if (createStep !== 'review') {
      return;
    }
    let cancelled = false;
    (async () => {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) {
        return;
      }
      try {
        const { data, error } = await supabase.auth.getUser();
        if (cancelled) {
          return;
        }
        if (error || !data.user) {
          // Upload only after login; otherwise RLS/policies may block storage writes.
          return;
        }
        void startUploadsForPending();
      } catch (error) {
        console.error(error);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [createStep, isCreate, startUploadsForPending]);

  const startPaidCheckout = async (animalIdToPromote: number): Promise<boolean> => {
    try {
      const response = await fetch('/api/promotions/checkout', {
        body: JSON.stringify({
          animalId: animalIdToPromote,
          locale,
          planCode: PAID_LISTING_PLAN_CODE,
        }),
        headers: { 'content-type': 'application/json' },
        method: 'POST',
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        const serverMessage = body?.error ?? '';
        throw new Error(serverMessage || `Checkout request failed (${response.status})`);
      }

      const body = (await response.json()) as { checkoutUrl?: string };
      const checkoutUrl = body.checkoutUrl?.trim();
      if (!checkoutUrl) {
        throw new Error('Checkout url missing in API response.');
      }

      window.location.assign(checkoutUrl);
      return true;
    } catch (error) {
      console.error(error);
      return false;
    }
  };

  const submitToSupabase = async (intent: 'create' | 'edit', createListingTier: ListingTier = 'free') => {
    if (submissionState === 'submitting') {
      return;
    }

    if (intent === 'edit' && !animalId) {
      console.error('Missing animalId for edit mode');
      setSubmissionState('error');
      setSubmissionMessage(t('pages.report.updateError'));
      return;
    }

    setSubmissionState('submitting');
    setPaymentRetryAnimalId(null);
    if (intent === 'edit') {
      setSubmissionMessage(t('pages.report.updating'));
    } else {
      const hasPendingUploads = photoItemsRef.current.some((p) => p.file && !p.publicUrl);
      setSubmissionMessage(hasPendingUploads ? t('pages.report.uploadingPhoto') : t('pages.report.savingReport'));
    }

    try {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) {
        throw new Error('Supabase not configured');
      }

      type OptionalAnimalColumn = 'photo_urls' | 'color_codes' | 'additional_comment';
      const OPTIONAL_ANIMAL_COLUMNS: readonly OptionalAnimalColumn[] = [
        'photo_urls',
        'color_codes',
        'additional_comment',
      ];
      const MAX_OPTIONAL_COLUMN_ATTEMPTS = OPTIONAL_ANIMAL_COLUMNS.length + 1;

      const isMissingColumnError = (err: unknown, column: OptionalAnimalColumn): boolean => {
        if (!err || typeof err !== 'object') {
          return false;
        }
        const maybe = err as { code?: unknown; message?: unknown };
        if (maybe.code === 'PGRST204' || maybe.code === '42703') {
          if (typeof maybe.message !== 'string') {
            return true;
          }
          return maybe.message.includes(`'${column}'`) || maybe.message.includes(`column ${column} does not exist`);
        }
        if (typeof maybe.message === 'string' && maybe.message.includes(`Could not find the '${column}' column`)) {
          return true;
        }
        return false;
      };

      const getMissingOptionalColumn = (err: unknown): OptionalAnimalColumn | null => {
        if (isMissingColumnError(err, 'photo_urls')) {
          return 'photo_urls';
        }
        if (isMissingColumnError(err, 'color_codes')) {
          return 'color_codes';
        }
        if (isMissingColumnError(err, 'additional_comment')) {
          return 'additional_comment';
        }
        return null;
      };

      const omitOptionalColumns = (
        payload: Record<string, unknown>,
        omittedColumns: ReadonlySet<OptionalAnimalColumn>,
      ): Record<string, unknown> => {
        let nextPayload: Record<string, unknown> = { ...payload };
        if (omittedColumns.has('photo_urls')) {
          const { photo_urls: _photoUrls, ...rest } = nextPayload;
          nextPayload = rest;
        }
        if (omittedColumns.has('color_codes')) {
          const { color_codes: _colorCodes, ...rest } = nextPayload;
          nextPayload = rest;
        }
        if (omittedColumns.has('additional_comment')) {
          const { additional_comment: _additionalComment, ...rest } = nextPayload;
          nextPayload = rest;
        }
        return nextPayload;
      };

      const validated = validateFormValues();
      if (!validated) {
        return;
      }

      const hasPendingUploads = photoItemsRef.current.some((p) => p.file && !p.publicUrl);
      if (intent === 'create' && hasPendingUploads) {
        setSubmissionMessage(t('pages.report.uploadingPhoto'));
      }
      const uploadedPhotoUrls = await ensureAllPhotosUploaded();
      if (intent === 'create') {
        setSubmissionMessage(t('pages.report.savingReport'));
      }

      const nextPhotoUrls = uploadedPhotoUrls.length ? uploadedPhotoUrls : null;
      const nextCoverUrl = uploadedPhotoUrls[0] ?? null;
      const nextColorCodes = extractAnimalColorKeys(color);
      const nextListingStatus = intent === 'create' ? ('lost' as const) : listingStatus;
      const nextReward = eventType === 'lost' && rewardOffered ? (validated.parsedRewardAmount ?? 0) : null;

      // RLS commonly requires `user_id = auth.uid()` on insert. If the user is logged in, set it.
      // If logged out, we'll omit it and let DB/RLS decide whether anonymous inserts are allowed.
      let reporterUserId: string | null = null;
      try {
        const { data, error } = await supabase.auth.getUser();
        // Ignore missing-session errors for logged-out users; other errors are still relevant.
        if (!error) {
          reporterUserId = data.user?.id ?? null;
        }
      } catch (error) {
        console.error(error);
      }

      const basePayload = {
        additional_comment: additionalComment.trim() ? additionalComment.trim() : null,
        age: validated.parsedAge,
        animal_type: animalType,
        breed_id: breedId,
        city,
        color,
        color_codes: nextColorCodes.length > 0 ? nextColorCodes : null,
        district_id: districtId,
        email,
        event_date: eventDate,
        event_type: eventType,
        full_name: fullName,
        gender: gender === 'unknown' ? null : gender,
        last_seen: eventDate,
        name,
        phone,
        photo_url: nextCoverUrl,
        photo_urls: nextPhotoUrls,
        region_id: regionId,
        reward: nextReward,
        size,
        status: nextListingStatus,
        street,
        zip,
      } as const;

      const applyPhotoUrlsFallback = () => {
        const keepCoverOnly = uploadedPhotoUrls.length > 1;
        if (!keepCoverOnly) {
          return;
        }
        const toDelete = photoItemsRef.current
          .slice(1)
          .map((p) => p.storagePath)
          .filter((p): p is string => typeof p === 'string' && p.length > 0);
        if (toDelete.length) {
          void deleteFromStorageBestEffort(toDelete);
        }
        setPhotoItems((prev) =>
          prev.slice(0, 1).map((p) => {
            if (p.previewUrl) {
              URL.revokeObjectURL(p.previewUrl);
            }
            return { ...p, error: null, file: undefined, previewUrl: undefined, status: 'uploaded' as const };
          }),
        );
      };

      let createdIdForCheckout: number | null = null;

      if (intent === 'edit') {
        const omittedColumns = new Set<OptionalAnimalColumn>();
        let didHandlePhotoUrlsFallback = false;
        let updateError: unknown = null;

        for (let attempt = 0; attempt < MAX_OPTIONAL_COLUMN_ATTEMPTS; attempt++) {
          const payload = omitOptionalColumns(basePayload as unknown as Record<string, unknown>, omittedColumns);
          ({ error: updateError } = await supabase.from('animal').update(payload).eq('id', animalId));

          if (!updateError) {
            break;
          }

          const missingColumn = getMissingOptionalColumn(updateError);
          if (!missingColumn || omittedColumns.has(missingColumn)) {
            break;
          }

          omittedColumns.add(missingColumn);
          if (missingColumn === 'photo_urls' && !didHandlePhotoUrlsFallback) {
            didHandlePhotoUrlsFallback = true;
            applyPhotoUrlsFallback();
          }
        }

        if (updateError) {
          throw updateError;
        }

        const queuedDeletes = [...photosToDeleteRef.current];
        photosToDeleteRef.current = new Set();
        void deleteFromStorageBestEffort(queuedDeletes);
      } else {
        const insertPayloadBase = reporterUserId ? { ...basePayload, user_id: reporterUserId } : basePayload;
        const omittedColumns = new Set<OptionalAnimalColumn>();
        let didHandlePhotoUrlsFallback = false;
        let insertedRow: unknown = null;
        let insertError: unknown = null;

        for (let attempt = 0; attempt < MAX_OPTIONAL_COLUMN_ATTEMPTS; attempt++) {
          const payload = omitOptionalColumns(insertPayloadBase as unknown as Record<string, unknown>, omittedColumns);
          ({ data: insertedRow, error: insertError } = await supabase
            .from('animal')
            .insert([payload])
            .select('id')
            .single());

          if (!insertError) {
            break;
          }

          const missingColumn = getMissingOptionalColumn(insertError);
          if (!missingColumn || omittedColumns.has(missingColumn)) {
            break;
          }

          omittedColumns.add(missingColumn);
          if (missingColumn === 'photo_urls' && !didHandlePhotoUrlsFallback) {
            didHandlePhotoUrlsFallback = true;
            applyPhotoUrlsFallback();
          }
        }

        if (insertError) {
          throw insertError;
        }

        const insertedIdRaw = (insertedRow as { id?: unknown } | null)?.id;
        const insertedId =
          typeof insertedIdRaw === 'number' ? insertedIdRaw : insertedIdRaw != null ? Number(insertedIdRaw) : null;
        setCreatedAnimalId(insertedId);
        createdIdForCheckout = insertedId;

        // Fire-and-forget confirmation email (non-blocking).
        if (insertedId) {
          setConfirmationEmailState('sending');
          void fetch('/api/listing-confirmation', {
            body: JSON.stringify({ animalId: insertedId, locale }),
            headers: { 'content-type': 'application/json' },
            method: 'POST',
          })
            .then((res) => {
              setConfirmationEmailState(res.ok ? 'sent' : 'error');
            })
            .catch((error: unknown) => {
              console.error(error);
              setConfirmationEmailState('error');
            });

          // Fire-and-forget watchdog evaluation + email notifications for new found listings.
          if (eventType === 'found') {
            void fetch('/api/watchdogs/evaluate-new-listing', {
              body: JSON.stringify({ animalId: insertedId, locale, sendEmails: true }),
              headers: { 'content-type': 'application/json' },
              method: 'POST',
            }).catch((error: unknown) => {
              console.error(error);
            });
          }

          // Lost-flow watchdog offer (default ON): create a watchdog from submitted listing scope.
          if (eventType === 'lost' && watchdogOptIn) {
            const colorCodes = extractAnimalColorKeys(color).slice(0, 5);
            void fetch('/api/watchdogs', {
              body: JSON.stringify({
                criteria: {
                  animalType,
                  breedId: breedId ?? undefined,
                  colorCodes: colorCodes.length > 0 ? colorCodes : undefined,
                  districtId: districtId ?? undefined,
                  gender: gender ?? undefined,
                  regionId: regionId ?? undefined,
                  size: size ?? undefined,
                },
                isActive: true,
                minMatchScore: 75,
              }),
              headers: { 'content-type': 'application/json' },
              method: 'POST',
            }).catch((error: unknown) => {
              console.error(error);
            });
          }
        }
      }

      // Drop File references after successful persistence; keep public URLs.
      setPhotoItems((prev) =>
        prev.map((p) => {
          if (p.previewUrl) {
            URL.revokeObjectURL(p.previewUrl);
          }
          return { ...p, error: null, file: undefined, previewUrl: undefined, status: 'uploaded' as const };
        }),
      );

      removeRewardDraftState(rewardDraftStorageKey);
      removeRewardDraftFromUrl();

      if (intent === 'create' && draftId) {
        deleteReportDraftFromSession(draftId);
        void deleteReportDraftFiles(draftId);
        setDraftId(null);
      }

      let finalMessage = intent === 'edit' ? t('pages.report.updateSuccess') : t('pages.report.submitSuccess');
      if (
        intent === 'create' &&
        createdIdForCheckout &&
        eventType === 'lost' &&
        createListingTier === PAID_LISTING_PLAN_CODE
      ) {
        setSubmissionMessage(t('pages.report.redirectingToPayment'));
        const checkoutStarted = await startPaidCheckout(createdIdForCheckout);
        if (checkoutStarted) {
          return;
        }
        setPaymentRetryAnimalId(createdIdForCheckout);
        finalMessage = t('pages.report.paidCheckoutFailedButListingCreated');
      }

      setSubmissionState('success');
      setSubmissionMessage(finalMessage);
    } catch (error) {
      const isRlsViolationError = (err: unknown): boolean => {
        if (!err || typeof err !== 'object') {
          return false;
        }
        const maybe = err as { code?: unknown; message?: unknown };
        if (maybe.code === '42501') {
          return true;
        }
        return (
          typeof maybe.message === 'string' &&
          (maybe.message.includes('row-level security') || maybe.message.includes('violates row-level security'))
        );
      };

      const errorMessage =
        error instanceof Error
          ? error.message
          : error && typeof error === 'object' && 'message' in error
            ? String((error as { message?: unknown }).message ?? '')
            : typeof error === 'string'
              ? error
              : '';

      // Next.js dev overlay sometimes renders Error objects as {}. Log a readable message too.
      console.error(errorMessage || error);
      setSubmissionState('error');
      const baseMessage =
        isRlsViolationError(error) || /row-level security/i.test(errorMessage)
          ? t('pages.report.permissionDenied')
          : intent === 'edit'
            ? t('pages.report.updateError')
            : t('pages.report.submitError');
      setSubmissionMessage(errorMessage ? `${baseMessage} (${errorMessage})` : baseMessage);
    }
  };

  async function onEditSubmit(e: React.FormEvent) {
    e.preventDefault();
    await submitToSupabase('edit');
  }

  const persistCreateDraft = useCallback(
    async (step: 'edit' | 'review', tier: ListingTier): Promise<string> => {
      const id = draftId ?? createId();

      saveReportDraftToSession(id, {
        additionalComment,
        age,
        animalType,
        breedId,
        city,
        color,
        districtId,
        email,
        eventDate,
        eventType,
        fullName,
        gender,
        listingTier: tier,
        name,
        phone,
        photos: photoItemsRef.current.map((p) => ({
          error: p.error,
          hasFile: Boolean(p.file),
          id: p.id,
          publicUrl: p.publicUrl ?? null,
          status: p.status,
          storagePath: p.storagePath ?? null,
        })),
        rewardAmount,
        rewardOffered,
        regionId,
        savedAt: Date.now(),
        size,
        step,
        street,
        version: 1,
        zip,
      });

      try {
        await saveReportDraftFiles(
          id,
          photoItemsRef.current
            .filter((p): p is PhotoItem & { file: File } => Boolean(p.file))
            .map((p) => ({ file: p.file, photoId: p.id })),
        );
      } catch (saveFilesError) {
        console.error(saveFilesError);
      }

      setDraftId(id);

      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        params.set('type', eventType);
        params.set('draft', id);
        params.set('step', step);
        window.history.replaceState({}, '', `${localizeAppPath(locale, '/report')}?${params.toString()}`);
      }

      return id;
    },
    [
      additionalComment,
      age,
      animalType,
      breedId,
      city,
      color,
      districtId,
      draftId,
      email,
      eventDate,
      eventType,
      fullName,
      gender,
      locale,
      name,
      phone,
      regionId,
      rewardAmount,
      rewardOffered,
      size,
      street,
      zip,
    ],
  );

  const onCreateEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submissionState === 'submitting') {
      return;
    }

    const validated = validateFormValues();
    if (!validated) {
      return;
    }

    setSubmissionState('idle');
    setSubmissionMessage(null);

    if (aiAnalysisState) {
      void postMatchEvent({
        eventName: 'report_continued',
        sessionId: aiAnalysisState.sessionId,
        matchedAnimalIds: aiAnalysisState.matchIds,
        metadata: {
          decisionConfirmed: aiAnalysisState.userContinued,
          hasMatches: aiAnalysisState.hasMatches,
          source: 'report_form',
          step: 'review',
        },
        nearExact: aiAnalysisState.hasNearExactMatch,
      });
    }

    await persistCreateDraft('review', listingTier);
    setCreateStep('review');
  };

  const onCreateConfirm = async (tierOverride?: ListingTier) => {
    const finalTier = tierOverride ?? listingTier;

    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setCreateStep('result');
      setSubmissionState('error');
      setSubmissionMessage(t('system.supabaseNotConfigured'));
      return;
    }

    try {
      const { data, error: userError } = await supabase.auth.getUser();
      if (userError || !data.user) {
        await persistCreateDraft('review', finalTier);
        setAuthDialogOpen(true);
        return;
      }
    } catch (error) {
      console.error(error);
      setAuthDialogOpen(true);
      return;
    }

    setListingTier(finalTier);
    setCreateStep('result');

    if (aiAnalysisState) {
      void postMatchEvent({
        eventName: 'report_submitted',
        sessionId: aiAnalysisState.sessionId,
        matchedAnimalIds: aiAnalysisState.matchIds,
        metadata: {
          decisionConfirmed: aiAnalysisState.userContinued,
          hasMatches: aiAnalysisState.hasMatches,
          source: 'report_form',
          step: 'submit',
        },
        nearExact: aiAnalysisState.hasNearExactMatch,
      });
    }

    await submitToSupabase('create', finalTier);
  };

  const onPhotosSelected = (files: FileList | null) => {
    const selected = [...(files ?? [])];
    if (selected.length === 0) {
      return;
    }

    const existingCount = photoItemsRef.current.length;
    const remaining = Math.max(0, MAX_PHOTOS - existingCount);
    const accepted = selected.slice(0, remaining);

    if (accepted.length < selected.length) {
      setPhotoLimitMessage(t('pages.report.tooManyPhotos', { max: MAX_PHOTOS }));
    } else {
      setPhotoLimitMessage(null);
    }

    const nextItems: PhotoItem[] = accepted.map((file) => ({
      error: null,
      file,
      id: createId(),
      previewUrl: URL.createObjectURL(file),
      status: 'idle',
    }));

    setPhotoItems((prev) => [...prev, ...nextItems]);
    if (photoInputRef.current) {
      photoInputRef.current.value = '';
    }
  };

  const removePhotoItem = (id: string) => {
    const item = photoItemsRef.current.find((p) => p.id === id) ?? null;
    if (!item) {
      return;
    }

    if (item.previewUrl) {
      URL.revokeObjectURL(item.previewUrl);
    }

    // If it was uploaded but not persisted yet (new file), delete immediately.
    if (item.file && item.storagePath) {
      void deleteFromStorageBestEffort([item.storagePath]);
    }

    // If it was an existing persisted URL (edit flow), queue deletion for after save.
    if (!item.file && item.publicUrl) {
      const path = item.storagePath ?? getStoragePathFromPublicUrl(item.publicUrl);
      if (path) {
        photosToDeleteRef.current.add(path);
      }
    }

    setPhotoItems((prev) => prev.filter((p) => p.id !== id));
    if (photoInputRef.current) {
      photoInputRef.current.value = '';
    }
  };

  const removeAllPhotos = () => {
    const items = photoItemsRef.current;
    const toDeleteNow: string[] = [];

    for (const item of items) {
      if (item.previewUrl) {
        URL.revokeObjectURL(item.previewUrl);
      }
      if (item.file && item.storagePath) {
        toDeleteNow.push(item.storagePath);
      }
      if (!item.file && item.publicUrl) {
        const path = item.storagePath ?? getStoragePathFromPublicUrl(item.publicUrl);
        if (path) {
          photosToDeleteRef.current.add(path);
        }
      }
    }

    if (toDeleteNow.length) {
      void deleteFromStorageBestEffort(toDeleteNow);
    }
    setPhotoItems([]);
    setPhotoLimitMessage(null);
    if (photoInputRef.current) {
      photoInputRef.current.value = '';
    }
  };

  const photoSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onPhotoDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) {
      return;
    }
    if (active.id === over.id) {
      return;
    }

    setPhotoItems((items) => {
      const oldIndex = items.findIndex((i) => i.id === String(active.id));
      const newIndex = items.findIndex((i) => i.id === String(over.id));
      if (oldIndex === -1 || newIndex === -1) {
        return items;
      }
      return arrayMove(items, oldIndex, newIndex);
    });
  };

  const title = (() => {
    if (isEdit) {
      return eventType === 'lost' ? t('pages.report.editTitleLost') : t('pages.report.editTitleFound');
    }
    return eventType === 'lost' ? t('pages.report.titleLost') : t('pages.report.titleFound');
  })();

  useEffect(() => {
    if (!isCreate || createStep !== 'review') {
      return;
    }

    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [createStep, isCreate]);

  if (isCreate && createStep === 'review') {
    const typeKey = animalType as 'dog' | 'cat' | 'bird' | 'other';
    const translatedType = ((): string => {
      const key = `animal.types.${typeKey}` as const;
      try {
        return t(key);
      } catch {
        return animalType;
      }
    })();
    const rewardReviewText = (() => {
      if (!rewardOffered) {
        return t('animal.reward.no');
      }
      const trimmedAmount = rewardAmount.trim();
      if (trimmedAmount.length > 0) {
        const parsed = Number(trimmedAmount);
        if (Number.isFinite(parsed) && parsed > 0) {
          return `${new Intl.NumberFormat(locale).format(parsed)} CZK`;
        }
      }
      return t('animal.reward.check');
    })();
    const translatedColor = formatAnimalColorLabel(color, (key) => t(key as never));
    const previewReward = rewardOffered ? Number.parseFloat(rewardAmount) : null;
    const previewAnimal: AnimalListItem = {
      animal_type: animalType,
      breed_name: selectedBreedName,
      city,
      color,
      district_id: districtId,
      event_type: eventType,
      gender,
      id: createdAnimalId ?? 0,
      last_seen: eventDate ? `${eventDate}T12:00:00.000Z` : null,
      name: name.trim() || null,
      photo_url: photoItems[0]?.publicUrl ?? photoItems[0]?.previewUrl,
      region_id: regionId,
      reward: rewardOffered && Number.isFinite(previewReward) ? previewReward : null,
      size,
      status: 'lost',
    };

    return (
      <div className="mx-auto max-w-6xl space-y-6">
        <h1 className="text-3xl font-bold text-primary">{t('form.review.title')}</h1>

        {photoItems.length ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
            <div>
              {photoItems.some((p) => p.status === 'uploading')
                ? t('pages.report.uploadingPhoto')
                : photoItems.some((p) => p.status === 'error')
                  ? t('pages.report.photoUploadFailed')
                  : null}
            </div>
            {photoItems.some((p) => p.status === 'error') ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const errored = photoItemsRef.current.filter((p) => p.file && p.status === 'error');
                  void Promise.all(errored.map((p) => uploadPhotoItem(p.id)));
                }}>
                {t('pages.report.retryUpload')}
              </Button>
            ) : null}
          </div>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>{t('form.report.animalInfo')}</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3 text-sm">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-muted-foreground">{t('form.fields.event_type')}</span>
                  <span className="font-medium">
                    {eventType === 'lost' ? t('animal.events.lost') : t('animal.events.found')}
                  </span>
                </div>
                {eventType === 'lost' ? (
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-muted-foreground">{t('form.fields.listing_tier')}</span>
                    <span className="font-medium">
                      {listingTier === PAID_LISTING_PLAN_CODE
                        ? t('form.report.listingTier.paidLabel')
                        : t('form.report.listingTier.freeLabel')}
                    </span>
                  </div>
                ) : null}
                <div className="flex items-center justify-between gap-4">
                  <span className="text-muted-foreground">{t('form.fields.event_date')}</span>
                  <span className="font-medium">{eventDate || t('common.notProvided')}</span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-muted-foreground">{t('form.fields.animal_type')}</span>
                  <span className="font-medium">{translatedType}</span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-muted-foreground">{t('form.fields.breed_id')}</span>
                  <span className="font-medium">{selectedBreedName ?? t('common.notProvided')}</span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-muted-foreground">{t('form.fields.name')}</span>
                  <span className="font-medium">{name?.trim() ? name.trim() : t('common.notProvided')}</span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-muted-foreground">{t('form.fields.gender')}</span>
                  <span className="font-medium">
                    {gender ? t(`animal.genders.${gender}` as const) : t('common.notProvided')}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-muted-foreground">{t('form.fields.size')}</span>
                  <span className="font-medium">
                    {size ? t(`animal.sizes.${size}` as const) : t('common.notProvided')}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-muted-foreground">{t('form.fields.color')}</span>
                  <span className="font-medium">{translatedColor ?? t('common.notProvided')}</span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-muted-foreground">{t('form.fields.age')}</span>
                  <span className="font-medium">{age?.trim() ? age.trim() : t('common.notProvided')}</span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-muted-foreground">{t('form.fields.additional_comment')}</span>
                  <span className="max-w-[65%] text-right font-medium">
                    {additionalComment.trim() || t('common.notProvided')}
                  </span>
                </div>
                {eventType === 'lost' ? (
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-muted-foreground">{t('animal.reward.label')}</span>
                    <span className="font-medium">{rewardReviewText}</span>
                  </div>
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t('filters.location')}</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3 text-sm">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-muted-foreground">{t('form.fields.region_id')}</span>
                  <span className="font-medium">{selectedRegionName ?? t('common.notProvided')}</span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-muted-foreground">{t('form.fields.district_id')}</span>
                  <span className="font-medium">{selectedDistrictName ?? t('common.notProvided')}</span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-muted-foreground">{t('form.fields.city')}</span>
                  <span className="font-medium">{city?.trim() ? city.trim() : t('common.notProvided')}</span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-muted-foreground">{t('form.fields.street')}</span>
                  <span className="font-medium">{street?.trim() ? street.trim() : t('common.notProvided')}</span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-muted-foreground">{t('form.fields.zip')}</span>
                  <span className="font-medium">{zip?.trim() ? zip.trim() : t('common.notProvided')}</span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  {eventType === 'lost' ? t('form.report.contactInfoOwner') : t('form.report.contactInfoFinder')}
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3 text-sm">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-muted-foreground">{t('form.fields.full_name')}</span>
                  <span className="font-medium">{fullName?.trim() ? fullName.trim() : t('common.notProvided')}</span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-muted-foreground">{t('form.fields.email')}</span>
                  <span className="font-medium">{email?.trim() ? email.trim() : t('common.notProvided')}</span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-muted-foreground">{t('form.fields.phone')}</span>
                  <span className="font-medium">{phone?.trim() ? phone.trim() : t('common.notProvided')}</span>
                </div>
              </CardContent>
            </Card>

            {eventType === 'lost' ? (
              <>
                <Card>
                  <CardHeader>
                    <CardTitle>{t('form.report.listingTier.label')}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <label
                      aria-label={t('form.report.listingTier.freeLabel')}
                      className="flex cursor-pointer items-start gap-3 rounded-md border border-input p-3">
                      <input
                        type="radio"
                        name="listingTierReview"
                        value="free"
                        checked={listingTier === 'free'}
                        onChange={() => setListingTier('free')}
                        className="mt-1 h-4 w-4"
                      />
                      <div className="space-y-1">
                        <p className="font-medium">{t('form.report.listingTier.freeLabel')}</p>
                        <p className="text-sm text-muted-foreground">{t('form.report.listingTier.freeHelp')}</p>
                      </div>
                    </label>

                    {IS_PAID_LISTING_UI_ENABLED ? (
                      <label
                        aria-label={t('form.report.listingTier.paidLabel')}
                        className="flex cursor-pointer items-start gap-3 rounded-md border border-input p-3">
                        <input
                          type="radio"
                          name="listingTierReview"
                          value={PAID_LISTING_PLAN_CODE}
                          checked={listingTier === PAID_LISTING_PLAN_CODE}
                          onChange={() => setListingTier(PAID_LISTING_PLAN_CODE)}
                          className="mt-1 h-4 w-4"
                        />
                        <div className="space-y-1">
                          <p className="font-medium">{t('form.report.listingTier.paidLabel')}</p>
                          <p className="text-sm text-muted-foreground">{t('form.report.listingTier.paidHelp')}</p>
                        </div>
                      </label>
                    ) : null}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>{t('form.report.watchdogOffer.title')}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <label
                      aria-label={t('form.report.watchdogOffer.label')}
                      className="flex cursor-pointer items-start gap-3 rounded-md border border-input p-3">
                      <input
                        type="checkbox"
                        checked={watchdogOptIn}
                        onChange={(e) => setWatchdogOptIn(e.target.checked)}
                        className="mt-1 h-4 w-4"
                      />
                      <div className="space-y-1">
                        <p className="font-medium">{t('form.report.watchdogOffer.label')}</p>
                        <p className="text-sm text-muted-foreground">{t('form.report.watchdogOffer.help')}</p>
                      </div>
                    </label>
                  </CardContent>
                </Card>
              </>
            ) : null}

            <div className="sticky bottom-3 z-10 flex flex-col gap-2 rounded-lg border bg-background/95 p-3 shadow-sm backdrop-blur sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" onClick={() => setCreateStep('edit')}>
                {t('common.back')}
              </Button>
              {eventType === 'lost' ? (
                <>
                  <Button
                    type="button"
                    variant={listingTier === 'free' ? 'default' : 'outline'}
                    onClick={() => void onCreateConfirm('free')}
                    disabled={
                      photoItems.some((p) => p.status === 'uploading') || photoItems.some((p) => p.status === 'error')
                    }>
                    {t('pages.report.submitFreeListing')}
                  </Button>
                  {IS_PAID_LISTING_UI_ENABLED ? (
                    <Button
                      type="button"
                      onClick={() => void onCreateConfirm(PAID_LISTING_PLAN_CODE)}
                      disabled={
                        photoItems.some((p) => p.status === 'uploading') || photoItems.some((p) => p.status === 'error')
                      }>
                      {t('pages.report.submitPaidListing')}
                    </Button>
                  ) : null}
                </>
              ) : (
                <Button
                  type="button"
                  onClick={() => void onCreateConfirm()}
                  disabled={
                    photoItems.some((p) => p.status === 'uploading') || photoItems.some((p) => p.status === 'error')
                  }>
                  {t('form.review.confirm')}
                </Button>
              )}
            </div>
          </div>

          <aside className="space-y-3 lg:sticky lg:top-6 lg:self-start">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold">{t('form.review.previewTitle')}</h2>
              <p className="text-sm text-muted-foreground">{t('form.review.previewDescription')}</p>
            </div>
            <div data-testid="report-preview-card">
              <AnimalCard animal={previewAnimal} interactive={false} />
            </div>
          </aside>
        </div>

        <Dialog open={authDialogOpen} onOpenChange={setAuthDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('pages.report.loginRequiredTitle')}</DialogTitle>
              <DialogDescription>{t('pages.report.loginRequiredDescription')}</DialogDescription>
            </DialogHeader>
            <p className="text-sm text-muted-foreground">{t('pages.report.loginRequired')}</p>
            <div className="mt-4 grid gap-2">
              <Button asChild disabled={!draftId}>
                <Link
                  href={`${buildPublicPath(locale, 'login')}?next=${encodeURIComponent(
                    `${localizeAppPath(locale, '/report')}?type=${eventType}&draft=${draftId ?? ''}&step=review`,
                  )}`}>
                  {t('auth.signIn')}
                </Link>
              </Button>
              <Button asChild variant="outline" disabled={!draftId}>
                <Link
                  href={`${buildPublicPath(locale, 'register')}?next=${encodeURIComponent(
                    `${localizeAppPath(locale, '/report')}?type=${eventType}&draft=${draftId ?? ''}&step=review`,
                  )}`}>
                  {t('auth.signUp')}
                </Link>
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  if (isCreate && createStep === 'result') {
    const confirmationLine =
      confirmationEmailState === 'sending'
        ? t('pages.report.confirmationEmailSending')
        : confirmationEmailState === 'sent'
          ? t('pages.report.confirmationEmailSent')
          : confirmationEmailState === 'error'
            ? t('pages.report.confirmationEmailFailed')
            : null;

    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <h1 className="text-3xl font-bold text-primary">{title}</h1>

        <div
          className={[
            'rounded-md border px-4 py-4 text-sm',
            submissionState === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : submissionState === 'error'
                ? 'border-rose-200 bg-rose-50 text-rose-900'
                : 'border-amber-200 bg-amber-50 text-amber-900',
          ].join(' ')}>
          <p>
            {submissionMessage ??
              (submissionState === 'submitting' ? t('pages.report.submitting') : t('common.notProvided'))}
          </p>
          {submissionState === 'success' && confirmationLine ? (
            <p className="mt-2 text-xs text-muted-foreground">{confirmationLine}</p>
          ) : null}
          {submissionState === 'success' ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {createdAnimalId ? (
                <Button asChild>
                  <Link href={buildAnimalDetailPath(locale, { id: createdAnimalId })}>{t('animal.viewDetails')}</Link>
                </Button>
              ) : null}
              {paymentRetryAnimalId ? (
                <Button
                  type="button"
                  onClick={() => {
                    void startPaidCheckout(paymentRetryAnimalId);
                  }}>
                  {t('pages.report.retryPaidCheckout')}
                </Button>
              ) : null}
              <Button asChild variant="outline">
                <Link href={`/${locale}/dashboard`}>{t('pages.report.goToDashboard')}</Link>
              </Button>
              <Button type="button" variant="outline" onClick={resetForm}>
                {t('pages.report.submitAnother')}
              </Button>
            </div>
          ) : submissionState === 'error' ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button type="button" onClick={() => void onCreateConfirm()}>
                {t('pages.report.tryAgain')}
              </Button>
              <Button type="button" variant="outline" onClick={() => setCreateStep('edit')}>
                {t('pages.report.backToEdit')}
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  const SortablePhotoTile = ({ item, idx }: { item: PhotoItem; idx: number }) => {
    const { attributes, listeners, setActivatorNodeRef, setNodeRef, transform, transition, isDragging } = useSortable({
      id: item.id,
    });

    const style: React.CSSProperties = {
      transform: CSS.Transform.toString(transform),
      transition,
    };

    const src = item.previewUrl ?? item.publicUrl ?? null;
    const isCover = idx === 0;

    return (
      <div
        ref={setNodeRef}
        style={style}
        className={cn(
          'relative touch-none overflow-hidden rounded-lg border bg-card',
          isCover ? 'border-foreground/50' : 'border-border',
          isDragging && 'opacity-70',
        )}>
        <div className="relative aspect-square w-full bg-muted">
          {src ? (
            <img src={src} alt={t('pages.animal.photoAltFallback')} className="h-full w-full object-cover" />
          ) : null}
        </div>

        {isCover ? (
          <div className="absolute bottom-1 left-1 z-20">
            <span className="rounded-md bg-background/80 px-2 py-0.5 text-[11px] font-medium text-foreground shadow-sm">
              {t('form.report.coverBadge')}
            </span>
          </div>
        ) : null}

        <button
          ref={setActivatorNodeRef}
          type="button"
          className="absolute left-1 top-1 z-20 inline-flex h-8 w-8 cursor-grab items-center justify-center rounded-md bg-background/80 text-foreground shadow-sm hover:bg-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 active:cursor-grabbing"
          aria-label="Reorder photo"
          {...attributes}
          {...listeners}>
          <GripVertical className="h-4 w-4 opacity-70" />
        </button>

        <div className="absolute right-1 top-1 z-20">
          <Button
            type="button"
            size="icon"
            variant="secondary"
            aria-label={t('pages.report.removePhoto')}
            onClick={() => removePhotoItem(item.id)}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        {item.status === 'uploading' ? (
          <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-background/70 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>{t('pages.report.uploadingPhoto')}</span>
          </div>
        ) : item.status === 'error' ? (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-background/80 p-2 text-center text-xs">
            <span className="text-rose-700">{item.error ?? t('pages.report.photoUploadFailed')}</span>
            <Button type="button" variant="outline" size="sm" onClick={() => void uploadPhotoItem(item.id)}>
              {t('pages.report.retryUpload')}
            </Button>
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <h1 className="text-3xl font-bold text-primary">{title}</h1>

      <div
        className={cn(
          'space-y-6',
          isCreate && 'lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-6 lg:space-y-0',
        )}>
        {isCreate ? (
          <aside className="space-y-3 lg:sticky lg:top-6 lg:order-2">
            <ReportAiAssistant breeds={breeds} eventType={eventType} regionId={regionId} districtId={districtId} />
          </aside>
        ) : null}

        <div className={cn('space-y-6', isCreate && 'lg:order-1')}>
          {isCreate ? (
            <Card>
              <CardHeader>
                <CardTitle>{t('pages.report.intent.title')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-muted-foreground">{t('pages.report.intent.description')}</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Button
                    type="button"
                    variant={eventType === 'lost' ? 'default' : 'outline'}
                    onClick={() => updateForm({ eventType: 'lost' })}>
                    {t('pages.report.intent.lost')}
                  </Button>
                  <Button
                    type="button"
                    variant={eventType === 'found' ? 'default' : 'outline'}
                    onClick={() => updateForm({ eventType: 'found' })}>
                    {t('pages.report.intent.found')}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : null}

          <form className="space-y-6" onSubmit={isEdit ? onEditSubmit : onCreateEditSubmit}>
            <div className={cn('grid gap-4', isEdit ? 'md:grid-cols-2' : 'md:grid-cols-1')}>
              {isEdit ? (
                <div className="space-y-2">
                  <Label htmlFor="eventType">{t('form.report.eventType')}</Label>
                  <select
                    id="eventType"
                    value={eventType}
                    onChange={(e) => updateForm({ eventType: e.target.value as EventType })}
                    disabled={isEdit}
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                    <option value="lost">{t('animal.events.lost')}</option>
                    <option value="found">{t('animal.events.found')}</option>
                  </select>
                </div>
              ) : null}

              <div className="space-y-2">
                <Label htmlFor="eventDate">
                  {eventType === 'lost' ? t('form.report.dateOfLoss') : t('form.report.dateOfFinding')}
                </Label>
                <Input
                  id="eventDate"
                  type="date"
                  required
                  value={eventDate}
                  onChange={(e) => updateForm({ eventDate: e.target.value })}
                />
              </div>
            </div>

            {isEdit ? (
              <Card>
                <CardHeader>
                  <CardTitle>{t('form.report.listingStatus.label')}</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-start gap-3">
                    <input
                      id="listingSaved"
                      type="checkbox"
                      checked={listingStatus === 'saved'}
                      disabled={submissionState === 'submitting'}
                      onChange={(e) => setListingStatus(e.target.checked ? 'saved' : 'lost')}
                      className="mt-1 h-4 w-4 rounded border border-input"
                    />
                    <div className="space-y-1">
                      <Label htmlFor="listingSaved" className="font-medium">
                        {t('form.report.listingStatus.savedCheckbox')}
                      </Label>
                      <p className="text-sm text-muted-foreground">{t('form.report.listingStatus.savedHelp')}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ) : null}

            <Card>
              <CardHeader>
                <CardTitle>{t('form.report.animalInfo')}</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 md:grid-cols-2">
                <div
                  className={cn(
                    'space-y-2 transition-all duration-300',
                    aiSuggestedFields.includes('animalType') &&
                      'relative rounded-md ring-2 ring-cyan-500/50 bg-cyan-50/50 p-2 dark:bg-cyan-950/20',
                  )}>
                  <Label htmlFor="animalType" className="flex items-center gap-1.5">
                    {t('form.report.animalType')}
                    {aiSuggestedFields.includes('animalType') && <Sparkles className="h-3.5 w-3.5 text-cyan-500" />}
                  </Label>
                  <select
                    id="animalType"
                    value={animalType}
                    onChange={(e) => {
                      updateForm({ animalType: e.target.value as AnimalType });
                      clearAiSuggestion('animalType');
                    }}
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                    {ANIMAL_TYPES.map((type) => (
                      <option key={type.value} value={type.value}>
                        {t(type.labelKey)}
                      </option>
                    ))}
                  </select>
                </div>

                <div
                  className={cn(
                    'space-y-2 transition-all duration-300',
                    aiSuggestedFields.includes('breedId') &&
                      'relative rounded-md ring-2 ring-cyan-500/50 bg-cyan-50/50 p-2 dark:bg-cyan-950/20',
                  )}>
                  <Label htmlFor="breed" className="flex items-center gap-1.5">
                    {t('form.report.breed')}
                    {aiSuggestedFields.includes('breedId') && <Sparkles className="h-3.5 w-3.5 text-cyan-500" />}
                  </Label>
                  <SearchableSelect
                    id="breed"
                    aria-label={t('form.report.breed')}
                    items={visibleBreeds.map((b) => ({ label: b.name, value: b.id.toString() }))}
                    value={breedId ? breedId.toString() : undefined}
                    placeholder={t('form.report.selectBreed')}
                    searchPlaceholder={t('filters.searchPlaceholder')}
                    emptyText={t('filters.emptyOptions')}
                    onChange={(v) => {
                      updateForm({ breedId: v ? Number(v) : null });
                      clearAiSuggestion('breedId');
                    }}
                    triggerClassName="h-10 rounded-md"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="name">
                    {eventType === 'lost' ? t('form.fields.name') : t('form.report.nameOptional')}
                  </Label>
                  <Input
                    id="name"
                    required={eventType === 'lost'}
                    value={name}
                    onChange={(e) => updateForm({ name: e.target.value })}
                    placeholder={t('form.report.namePlaceholder')}
                  />
                </div>

                <div
                  className={cn(
                    'space-y-2 transition-all duration-300',
                    aiSuggestedFields.includes('gender') &&
                      'relative rounded-md ring-2 ring-cyan-500/50 bg-cyan-50/50 p-2 dark:bg-cyan-950/20',
                  )}>
                  <Label htmlFor="gender" className="flex items-center gap-1.5">
                    {t('form.report.gender')}
                    {aiSuggestedFields.includes('gender') && <Sparkles className="h-3.5 w-3.5 text-cyan-500" />}
                  </Label>
                  <select
                    id="gender"
                    value={gender}
                    onChange={(e) => {
                      updateForm({ gender: e.target.value as Gender });
                      clearAiSuggestion('gender');
                    }}
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                    {GENDERS.map((g) => (
                      <option key={g.value} value={g.value}>
                        {t(g.labelKey)}
                      </option>
                    ))}
                  </select>
                </div>

                <div
                  className={cn(
                    'space-y-2 transition-all duration-300',
                    aiSuggestedFields.includes('color') &&
                      'relative rounded-md ring-2 ring-cyan-500/50 bg-cyan-50/50 p-2 dark:bg-cyan-950/20',
                  )}>
                  <Label htmlFor="color" className="flex items-center gap-1.5">
                    {t('form.report.color')}
                    {aiSuggestedFields.includes('color') && <Sparkles className="h-3.5 w-3.5 text-cyan-500" />}
                  </Label>
                  <Input
                    id="color"
                    required
                    list={COLOR_DATALIST_ID}
                    value={color}
                    onChange={(e) => {
                      updateForm({ color: e.target.value });
                      clearAiSuggestion('color');
                    }}
                    placeholder={t('form.report.colorPlaceholder')}
                  />
                  <p className="text-xs text-muted-foreground">{t('form.report.colorHint')}</p>
                  <datalist id={COLOR_DATALIST_ID}>
                    {colorSuggestions.map((suggestion) => (
                      <option key={suggestion} value={suggestion} />
                    ))}
                  </datalist>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="age">
                    {eventType === 'lost' ? t('form.fields.age') : t('form.report.ageOptional')}
                  </Label>
                  <Input
                    id="age"
                    inputMode="numeric"
                    required={eventType === 'lost'}
                    value={age}
                    onChange={(e) => updateForm({ age: e.target.value })}
                    placeholder={t('form.report.agePlaceholder')}
                  />
                </div>

                <div
                  className={cn(
                    'space-y-2 transition-all duration-300',
                    aiSuggestedFields.includes('size') &&
                      'relative rounded-md ring-2 ring-cyan-500/50 bg-cyan-50/50 p-2 dark:bg-cyan-950/20',
                  )}>
                  <Label htmlFor="size" className="flex items-center gap-1.5">
                    {t('form.report.size')}
                    {aiSuggestedFields.includes('size') && <Sparkles className="h-3.5 w-3.5 text-cyan-500" />}
                  </Label>
                  <select
                    id="size"
                    value={size}
                    onChange={(e) => {
                      updateForm({ size: e.target.value as Size });
                      clearAiSuggestion('size');
                    }}
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                    {SIZES.map((s) => (
                      <option key={s.value} value={s.value}>
                        {t(s.labelKey)}
                      </option>
                    ))}
                  </select>
                </div>
                {eventType === 'lost' ? (
                  <>
                    <div className="space-y-2">
                      <Label htmlFor="rewardOffered">{t('form.report.rewardOffered')}</Label>
                      <select
                        id="rewardOffered"
                        value={rewardOffered ? 'yes' : 'no'}
                        onChange={(e) => {
                          const nextHasReward = e.target.value === 'yes';
                          setRewardOffered(nextHasReward);
                          persistRewardDraft(nextHasReward, rewardAmount);
                        }}
                        className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                        <option value="no">{t('animal.reward.no')}</option>
                        <option value="yes">{t('animal.reward.yes')}</option>
                      </select>
                    </div>
                    {rewardOffered ? (
                      <div className="space-y-2">
                        <Label htmlFor="rewardAmount">{t('form.report.rewardAmount')}</Label>
                        <Input
                          id="rewardAmount"
                          type="number"
                          min="0"
                          step="1"
                          inputMode="numeric"
                          value={rewardAmount}
                          onChange={(e) => {
                            const nextRewardAmount = e.target.value;
                            setRewardAmount(nextRewardAmount);
                            persistRewardDraft(rewardOffered, nextRewardAmount);
                          }}
                        />
                      </div>
                    ) : null}
                  </>
                ) : null}

                <div className="space-y-2 md:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label htmlFor="photo">{t('form.report.photos')}</Label>
                    {photoItems.length ? (
                      <Button type="button" variant="outline" size="sm" onClick={removeAllPhotos}>
                        <Trash2 className="mr-2 h-4 w-4" />
                        {t('pages.report.removeAllPhotos')}
                      </Button>
                    ) : null}
                  </div>
                  <p className="text-xs text-muted-foreground">{t('form.report.coverHint')}</p>
                  {photoLimitMessage ? <p className="text-sm text-rose-600">{photoLimitMessage}</p> : null}

                  {photoItems.length ? (
                    <DndContext
                      id={photoDndContextId}
                      sensors={photoSensors}
                      collisionDetection={closestCenter}
                      onDragEnd={onPhotoDragEnd}>
                      <SortableContext items={photoItems.map((p) => p.id)} strategy={rectSortingStrategy}>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {photoItems.map((item, idx) => (
                            <SortablePhotoTile key={item.id} item={item} idx={idx} />
                          ))}
                        </div>
                      </SortableContext>
                    </DndContext>
                  ) : null}

                  <Input
                    id="photo"
                    type="file"
                    accept="image/*"
                    multiple
                    required={isCreate && photoItems.length === 0}
                    ref={photoInputRef}
                    onChange={(e) => onPhotosSelected(e.target.files)}
                  />
                </div>

                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="additionalComment">{t('form.report.additionalComment')}</Label>
                  <Textarea
                    id="additionalComment"
                    value={additionalComment}
                    onChange={(e) => updateForm({ additionalComment: e.target.value })}
                    maxLength={600}
                    rows={4}
                    placeholder={t('form.report.additionalCommentPlaceholder')}
                  />
                  <p className="text-xs text-muted-foreground">{t('form.report.additionalCommentHint')}</p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  {eventType === 'lost' ? t('form.report.placeOfLoss') : t('form.report.placeOfFinding')}
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="region">{t('form.report.region')}</Label>
                  <select
                    id="region"
                    required
                    value={regionId ?? ''}
                    onChange={(e) => updateForm({ regionId: e.target.value ? Number(e.target.value) : null })}
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                    <option value="">{t('form.report.selectRegion')}</option>
                    {regions.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="district">{t('form.report.district')}</Label>
                  <select
                    id="district"
                    required
                    value={districtId ?? ''}
                    onChange={(e) => updateForm({ districtId: e.target.value ? Number(e.target.value) : null })}
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                    disabled={!regionId}>
                    <option value="">{t('form.report.selectDistrict')}</option>
                    {visibleDistricts.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="city">{t('form.report.city')}</Label>
                  <Input id="city" required value={city} onChange={(e) => updateForm({ city: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="street">{t('form.report.street')}</Label>
                  <Input
                    id="street"
                    required={eventType === 'lost'}
                    value={street}
                    onChange={(e) => updateForm({ street: e.target.value })}
                  />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="zip">{t('form.report.zip')}</Label>
                  <Input id="zip" required value={zip} onChange={(e) => updateForm({ zip: e.target.value })} />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  {eventType === 'lost' ? t('form.report.contactInfoOwner') : t('form.report.contactInfoFinder')}
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="fullName">{t('form.fields.full_name')}</Label>
                  <Input
                    id="fullName"
                    required
                    value={fullName}
                    onChange={(e) => updateForm({ fullName: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">{t('form.report.email')}</Label>
                  <Input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => updateForm({ email: e.target.value })}
                  />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="phone">{t('form.report.phone')}</Label>
                  <Input id="phone" required value={phone} onChange={(e) => updateForm({ phone: e.target.value })} />
                </div>
              </CardContent>
            </Card>

            <div data-testid="cta-area" className="space-y-3">
              <Button className="w-full" type="submit" disabled={submissionState === 'submitting'}>
                {isEdit ? t('form.report.save') : t('pages.report.reviewCta')}
              </Button>

              {submissionMessage ? (
                <div
                  ref={statusRef}
                  tabIndex={-1}
                  aria-live="polite"
                  data-testid="form-status"
                  className={[
                    'rounded-md border px-4 py-3 text-sm outline-none',
                    submissionState === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : submissionState === 'error'
                        ? 'border-rose-200 bg-rose-50 text-rose-900'
                        : 'border-amber-200 bg-amber-50 text-amber-900',
                  ].join(' ')}>
                  <p>{submissionMessage}</p>
                  {submissionState === 'success' ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button asChild>
                        <Link href={`/${locale}/dashboard`}>{t('pages.report.goToDashboard')}</Link>
                      </Button>
                      {isEdit && animalId ? (
                        <Button asChild variant="outline">
                          <Link href={buildAnimalDetailPath(locale, { id: animalId })}>{t('animal.viewDetails')}</Link>
                        </Button>
                      ) : (
                        <Button type="button" variant="outline" onClick={resetForm}>
                          {t('pages.report.submitAnother')}
                        </Button>
                      )}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
