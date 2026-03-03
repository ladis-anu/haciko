import type { RescueStationRegion, RescueStationRegionKey } from '#shared/types';

export const RESCUE_STATION_REGIONS: RescueStationRegion[] = [
  { key: 'west_bohemia', name_cs: 'Západní Čechy', name_en: 'West Bohemia', sort_order: 1 },
  { key: 'northwest_bohemia', name_cs: 'Severozápadní Čechy', name_en: 'Northwest Bohemia', sort_order: 2 },
  { key: 'central_bohemia', name_cs: 'Střední Čechy', name_en: 'Central Bohemia', sort_order: 3 },
  { key: 'south_bohemia', name_cs: 'Jižní Čechy', name_en: 'South Bohemia', sort_order: 4 },
  { key: 'northeast_bohemia', name_cs: 'Severovýchodní Čechy', name_en: 'Northeast Bohemia', sort_order: 5 },
  {
    key: 'bohemian_moravian_border',
    name_cs: 'Českomoravské pomezí',
    name_en: 'Bohemian-Moravian Border',
    sort_order: 6,
  },
  {
    key: 'north_moravia_silesia',
    name_cs: 'Severní Morava a Slezsko',
    name_en: 'North Moravia and Silesia',
    sort_order: 7,
  },
  {
    key: 'south_central_moravia',
    name_cs: 'Jižní a Střední Morava',
    name_en: 'South and Central Moravia',
    sort_order: 8,
  },
];

export const SOURCE_REGION_LABEL_TO_KEY: Record<string, RescueStationRegionKey> = {
  'Západní Čechy': 'west_bohemia',
  'Severozápadní Čechy': 'northwest_bohemia',
  'Střední Čechy': 'central_bohemia',
  'Jižní Čechy': 'south_bohemia',
  'Severovýchodní Čechy': 'northeast_bohemia',
  'Českomoravské pomezí': 'bohemian_moravian_border',
  'Severní Morava a Slezsko': 'north_moravia_silesia',
  'Jižní a Střední Morava': 'south_central_moravia',
};

export function toRegionLabel(region: RescueStationRegion, locale: string): string {
  return locale === 'cs' ? region.name_cs : region.name_en;
}

export function mapSourceRegionLabelToKey(label: string | null | undefined): RescueStationRegionKey | null {
  if (!label) {
    return null;
  }
  return SOURCE_REGION_LABEL_TO_KEY[label.trim()] ?? null;
}
