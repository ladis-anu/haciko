'use client';

import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';

import type { AnimalFilters } from './types';

import { Button } from '@/components/ui/button';
import { formatAnimalColorLabel } from '@/lib/animal-colors';

interface ActiveFiltersProps {
  filters: AnimalFilters;
  referenceData: {
    breeds: { id: number; name: string }[];
    regions: { id: number; name: string }[];
    districts: { id: number; name: string }[];
  };
  onClearFilter: (key: keyof AnimalFilters) => void;
  onClearAll: () => void;
}

function getActiveFilterLabels(
  filters: AnimalFilters,
  referenceData: ActiveFiltersProps['referenceData'],
  t: (key: string) => string,
  tAnimal: (key: string) => string,
): { key: keyof AnimalFilters; label: string }[] {
  const labels: { key: keyof AnimalFilters; label: string }[] = [];

  if (filters.animalType) {
    const typeKey = filters.animalType as 'dog' | 'cat' | 'bird' | 'other';
    labels.push({
      key: 'animalType',
      label: tAnimal(`types.${typeKey}`),
    });
  }
  if (filters.breedId) {
    const breed = referenceData.breeds.find((b) => b.id === filters.breedId);
    if (breed) {
      labels.push({
        key: 'breedId',
        label: breed.name,
      });
    }
  }
  if (filters.gender) {
    labels.push({
      key: 'gender',
      label: tAnimal(`genders.${filters.gender}`),
    });
  }
  if (filters.size) {
    labels.push({
      key: 'size',
      label: tAnimal(`sizes.${filters.size}`),
    });
  }
  if (filters.reward) {
    labels.push({
      key: 'reward',
      label: `${tAnimal('reward.label')}: ${tAnimal(`reward.${filters.reward === 'with' ? 'yes' : 'no'}`)}`,
    });
  }
  if (filters.color?.trim()) {
    const translatedColor = formatAnimalColorLabel(filters.color, (key) =>
      key.startsWith('animal.') ? tAnimal(key.slice('animal.'.length)) : tAnimal(key),
    );
    labels.push({
      key: 'color',
      label: translatedColor ?? filters.color.trim(),
    });
  }
  if (filters.regionId) {
    const region = referenceData.regions.find((r) => r.id === filters.regionId);
    if (region) {
      labels.push({
        key: 'regionId',
        label: region.name,
      });
    }
  }
  if (filters.districtId) {
    const district = referenceData.districts.find((d) => d.id === filters.districtId);
    if (district) {
      labels.push({
        key: 'districtId',
        label: district.name,
      });
    }
  }
  if (filters.city?.trim()) {
    labels.push({
      key: 'city',
      label: filters.city.trim(),
    });
  }

  return labels;
}

export function ActiveFilters({ filters, referenceData, onClearFilter, onClearAll }: ActiveFiltersProps) {
  const t = useTranslations('filters');
  const tAnimal = useTranslations('animal');

  const activeFilters = getActiveFilterLabels(filters, referenceData, t, tAnimal);

  if (activeFilters.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm font-medium">{t('activeFilters')}:</span>
      {activeFilters.map((filter) => (
        <div
          key={filter.key}
          className="flex items-center gap-1 rounded-full bg-secondary px-3 py-1 text-sm text-secondary-foreground">
          <span>{filter.label}</span>
          <Button
            variant="ghost"
            size="icon"
            className="h-4 w-4 rounded-full p-0 hover:bg-secondary-foreground/20"
            onClick={() => onClearFilter(filter.key)}>
            <X className="h-3 w-3" />
            <span className="sr-only">{t('clear')}</span>
          </Button>
        </div>
      ))}
      <Button variant="ghost" size="sm" onClick={onClearAll}>
        {t('clearAll')}
      </Button>
    </div>
  );
}
