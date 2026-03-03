'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';

import type { RescueStationRegion } from '#shared/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const ALL_VALUE = '__all__';

export interface RescueStationsRegionFilterProps {
  regions: RescueStationRegion[];
  value: string | null;
}

export function RescueStationsRegionFilter({ regions, value }: RescueStationsRegionFilterProps) {
  const locale = useLocale();
  const t = useTranslations();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const onValueChange = (nextValue: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (nextValue === ALL_VALUE) {
      params.delete('region');
    } else {
      params.set('region', nextValue);
    }
    const query = params.toString();
    router.push(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  return (
    <Select value={value ?? ALL_VALUE} onValueChange={onValueChange}>
      <SelectTrigger className="h-12 w-full max-w-sm rounded-xl" aria-label={t('pages.rescueStations.filters.region')}>
        <SelectValue placeholder={t('pages.rescueStations.filters.region')} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL_VALUE}>{t('filters.all')}</SelectItem>
        {regions.map((region) => (
          <SelectItem key={region.key} value={region.key}>
            {locale === 'cs' ? region.name_cs : region.name_en}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
