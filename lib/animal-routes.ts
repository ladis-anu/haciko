export const SUPPORTED_LOCALES = ['cs', 'en'] as const;

export type AppLocale = (typeof SUPPORTED_LOCALES)[number];
export type AnimalEventType = 'lost' | 'found';
export type AnimalTypeSlug = 'dog' | 'cat' | 'bird' | 'other' | string;
export type PublicRouteKey = 'report' | 'login' | 'register' | 'confirm' | 'rescueStations';
export type LocalizedRouteKey =
  | 'home'
  | 'lostList'
  | 'foundList'
  | 'report'
  | 'login'
  | 'register'
  | 'confirm'
  | 'rescueStationsList'
  | 'rescueStationsRegister'
  | 'rescueStationDetail'
  | 'animalDetail';
export type RouteSearchParams = Record<string, string | string[] | undefined>;

interface AnimalRouteDataLike {
  animal_type?: AnimalTypeSlug | null;
  city?: string | null;
  event_type?: AnimalEventType | null;
  id: number;
  name?: string | null;
}

interface StaticRouteDefinition {
  internalSegments: string[];
  kind: 'static';
  localizedSegments: Record<AppLocale, string[]>;
}

interface DynamicSlugRouteDefinition {
  internalSegments: string[];
  kind: 'dynamic-slug';
  localizedSegments: Record<AppLocale, string[]>;
  param: 'slug';
}

type RouteDefinition = StaticRouteDefinition | DynamicSlugRouteDefinition;

export interface BuildLocalizedPathOptions {
  locale: string;
  params?: Record<string, string | undefined>;
  route: LocalizedRouteKey;
  searchParams?: RouteSearchParams;
}

export interface ParsedLocalizedPath {
  locale: AppLocale;
  matchedAs: 'internal' | 'localized';
  params: Record<string, string>;
  route: LocalizedRouteKey;
}

const EVENT_SLUGS: Record<AppLocale, Record<AnimalEventType, string>> = {
  cs: {
    found: 'nalezene',
    lost: 'ztracene',
  },
  en: {
    found: 'found',
    lost: 'lost',
  },
};

const TYPE_SLUGS: Record<AppLocale, Record<string, string>> = {
  cs: {
    bird: 'ptak',
    cat: 'kocka',
    dog: 'pes',
    other: 'ostatni-zvire',
  },
  en: {
    bird: 'bird',
    cat: 'cat',
    dog: 'dog',
    other: 'other-animal',
  },
};

const STATIC_INTERNAL_PATH_ROUTES: Record<string, LocalizedRouteKey> = {
  '/': 'home',
  '/confirm': 'confirm',
  '/found': 'foundList',
  '/login': 'login',
  '/lost': 'lostList',
  '/register': 'register',
  '/report': 'report',
  '/rescue-stations': 'rescueStationsList',
  '/rescue-stations/register': 'rescueStationsRegister',
};

const PUBLIC_ROUTE_KEY_TO_ROUTE: Record<PublicRouteKey, LocalizedRouteKey> = {
  confirm: 'confirm',
  login: 'login',
  register: 'register',
  report: 'report',
  rescueStations: 'rescueStationsList',
};

const ROUTE_MATCH_ORDER: LocalizedRouteKey[] = [
  'home',
  'rescueStationsRegister',
  'rescueStationDetail',
  'animalDetail',
  'lostList',
  'foundList',
  'report',
  'login',
  'register',
  'confirm',
  'rescueStationsList',
];

export const ROUTE_MANIFEST = {
  animalDetail: {
    internalSegments: ['animal'],
    kind: 'dynamic-slug',
    localizedSegments: {
      cs: ['zvire'],
      en: ['animal'],
    },
    param: 'slug',
  },
  confirm: {
    internalSegments: ['confirm'],
    kind: 'static',
    localizedSegments: {
      cs: ['potvrzeni'],
      en: ['confirm'],
    },
  },
  foundList: {
    internalSegments: ['found'],
    kind: 'static',
    localizedSegments: {
      cs: ['nalezena-zvirata'],
      en: ['found'],
    },
  },
  home: {
    internalSegments: [],
    kind: 'static',
    localizedSegments: {
      cs: [],
      en: [],
    },
  },
  login: {
    internalSegments: ['login'],
    kind: 'static',
    localizedSegments: {
      cs: ['prihlaseni'],
      en: ['login'],
    },
  },
  lostList: {
    internalSegments: ['lost'],
    kind: 'static',
    localizedSegments: {
      cs: ['ztracena-zvirata'],
      en: ['lost'],
    },
  },
  register: {
    internalSegments: ['register'],
    kind: 'static',
    localizedSegments: {
      cs: ['registrace'],
      en: ['register'],
    },
  },
  report: {
    internalSegments: ['report'],
    kind: 'static',
    localizedSegments: {
      cs: ['nahlasit'],
      en: ['report'],
    },
  },
  rescueStationDetail: {
    internalSegments: ['rescue-stations'],
    kind: 'dynamic-slug',
    localizedSegments: {
      cs: ['zachranne-stanice'],
      en: ['rescue-stations'],
    },
    param: 'slug',
  },
  rescueStationsList: {
    internalSegments: ['rescue-stations'],
    kind: 'static',
    localizedSegments: {
      cs: ['zachranne-stanice'],
      en: ['rescue-stations'],
    },
  },
  rescueStationsRegister: {
    internalSegments: ['rescue-stations', 'register'],
    kind: 'static',
    localizedSegments: {
      cs: ['zachranne-stanice', 'registrace'],
      en: ['rescue-stations', 'register'],
    },
  },
} as const satisfies Record<LocalizedRouteKey, RouteDefinition>;

function normalizeLocale(value: string): AppLocale {
  return value === 'en' ? 'en' : 'cs';
}

function trimLeadingSlash(value: string): string {
  return value.replace(/^\/+/, '');
}

export function appendSearchParams(pathname: string, searchParams: RouteSearchParams): string {
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(searchParams)) {
    if (typeof value === 'string') {
      query.set(key, value);
      continue;
    }

    if (!Array.isArray(value)) {
      continue;
    }

    for (const item of value) {
      query.append(key, item);
    }
  }

  const queryString = query.toString();
  if (!queryString) {
    return pathname;
  }

  return `${pathname}?${queryString}`;
}

function buildPathFromSegments(locale: AppLocale, segments: string[], searchParams?: RouteSearchParams): string {
  const basePath = `/${locale}${segments.length > 0 ? `/${segments.join('/')}` : ''}`;
  return appendSearchParams(basePath, searchParams ?? {});
}

function buildSegmentsForRoute(
  route: LocalizedRouteKey,
  locale: AppLocale,
  kind: 'internal' | 'localized',
  params: Record<string, string | undefined> = {},
): string[] {
  const definition = ROUTE_MANIFEST[route];
  const baseSegments = kind === 'internal' ? definition.internalSegments : definition.localizedSegments[locale];

  if (definition.kind === 'static') {
    return [...baseSegments];
  }

  const slug = trimLeadingSlash(params[definition.param] ?? '');
  return slug ? [...baseSegments, slug] : [...baseSegments];
}

function matchRouteSegments(
  pathnameSegments: string[],
  definition: RouteDefinition,
  routeSegments: string[],
): Record<string, string> | null {
  if (definition.kind === 'static') {
    if (pathnameSegments.length !== routeSegments.length) {
      return null;
    }

    return routeSegments.every((segment, index) => pathnameSegments[index] === segment) ? {} : null;
  }

  if (pathnameSegments.length <= routeSegments.length) {
    return null;
  }

  const prefixMatches = routeSegments.every((segment, index) => pathnameSegments[index] === segment);
  if (!prefixMatches) {
    return null;
  }

  return {
    [definition.param]: pathnameSegments.slice(routeSegments.length).join('/'),
  };
}

function getAnimalRouteDefinition(route: LocalizedRouteKey, locale: AppLocale): string[] {
  return ROUTE_MANIFEST[route].localizedSegments[locale];
}

export function getOtherLocale(locale: AppLocale): AppLocale {
  return locale === 'cs' ? 'en' : 'cs';
}

export function buildLocalizedPath({
  locale: localeInput,
  params,
  route,
  searchParams,
}: BuildLocalizedPathOptions): string {
  const locale = normalizeLocale(localeInput);
  const segments = buildSegmentsForRoute(route, locale, 'localized', params);
  return buildPathFromSegments(locale, segments, searchParams);
}

export function buildInternalPath({
  locale: localeInput,
  params,
  route,
  searchParams,
}: BuildLocalizedPathOptions): string {
  const locale = normalizeLocale(localeInput);
  const segments = buildSegmentsForRoute(route, locale, 'internal', params);
  return buildPathFromSegments(locale, segments, searchParams);
}

export function parseLocalizedPath(pathname: string): ParsedLocalizedPath | null {
  const sanitizedPathname = pathname.startsWith('/') ? pathname : `/${pathname}`;
  const match = sanitizedPathname.match(/^\/(cs|en)(\/.*)?$/);
  if (!match) {
    return null;
  }

  const locale = normalizeLocale(match[1]);
  const pathnameSegments = (match[2] ?? '/').split('/').filter(Boolean);

  for (const route of ROUTE_MATCH_ORDER) {
    const definition = ROUTE_MANIFEST[route];
    const localizedMatch = matchRouteSegments(pathnameSegments, definition, definition.localizedSegments[locale]);
    if (localizedMatch) {
      return {
        locale,
        matchedAs: 'localized',
        params: localizedMatch,
        route,
      };
    }

    const internalMatch = matchRouteSegments(pathnameSegments, definition, definition.internalSegments);
    if (internalMatch) {
      return {
        locale,
        matchedAs: 'internal',
        params: internalMatch,
        route,
      };
    }
  }

  return null;
}

export function translateLocalizedPath(
  pathname: string,
  targetLocaleInput: string,
  searchParams?: RouteSearchParams,
): string {
  const targetLocale = normalizeLocale(targetLocaleInput);
  const parsed = parseLocalizedPath(pathname);
  if (!parsed) {
    const sanitizedPathname = pathname.startsWith('/') ? pathname : `/${pathname}`;
    const match = sanitizedPathname.match(/^\/(cs|en)(\/.*)?$/);
    const pathWithoutLocale = match ? match[2] || '/' : sanitizedPathname;
    return appendSearchParams(
      `/${targetLocale}${pathWithoutLocale === '/' ? '' : pathWithoutLocale}`,
      searchParams ?? {},
    );
  }

  return buildLocalizedPath({
    locale: targetLocale,
    params: parsed.params,
    route: parsed.route,
    searchParams,
  });
}

export function translateLocalizedPathname(pathname: string, targetLocaleInput: string): string {
  return translateLocalizedPath(pathname, targetLocaleInput);
}

export function getAnimalListSegment(locale: AppLocale, eventType: AnimalEventType): string {
  return getAnimalRouteDefinition(eventType === 'lost' ? 'lostList' : 'foundList', locale)[0] ?? eventType;
}

export function getAnimalDetailSegment(locale: AppLocale): string {
  return getAnimalRouteDefinition('animalDetail', locale)[0] ?? 'animal';
}

export function buildPublicPath(localeInput: string, routeKey: PublicRouteKey): string {
  return buildLocalizedPath({
    locale: localeInput,
    route: PUBLIC_ROUTE_KEY_TO_ROUTE[routeKey],
  });
}

export function buildRescueStationRegisterPath(localeInput: string): string {
  return buildLocalizedPath({
    locale: localeInput,
    route: 'rescueStationsRegister',
  });
}

export function buildRescueStationDetailPath(localeInput: string, slug: string): string {
  return buildLocalizedPath({
    locale: localeInput,
    params: { slug },
    route: 'rescueStationDetail',
  });
}

export function buildAnimalListPath(localeInput: string, eventType: AnimalEventType): string {
  return buildLocalizedPath({
    locale: localeInput,
    route: eventType === 'lost' ? 'lostList' : 'foundList',
  });
}

export function slugifyRoutePart(value: string | null | undefined): string {
  if (!value) {
    return '';
  }

  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

function getLocalizedEventSlug(locale: AppLocale, eventType: AnimalEventType | null | undefined): string {
  if (!eventType) {
    return '';
  }

  return EVENT_SLUGS[locale][eventType];
}

function getLocalizedAnimalTypeSlug(locale: AppLocale, animalType: AnimalTypeSlug | null | undefined): string {
  if (!animalType) {
    return '';
  }

  return TYPE_SLUGS[locale][animalType] ?? slugifyRoutePart(animalType);
}

export function buildAnimalDetailSlug(localeInput: string, animal: AnimalRouteDataLike): string {
  const locale = normalizeLocale(localeInput);
  const parts = [
    slugifyRoutePart(animal.name ?? ''),
    getLocalizedEventSlug(locale, animal.event_type),
    getLocalizedAnimalTypeSlug(locale, animal.animal_type),
    slugifyRoutePart(animal.city ?? ''),
  ].filter((part, index, values) => part.length > 0 && values.indexOf(part) === index);

  const prefix = parts.length > 0 ? parts.join('-') : 'listing';
  return `${prefix}-${animal.id}`;
}

export function buildAnimalDetailPath(localeInput: string, animal: AnimalRouteDataLike): string {
  return buildLocalizedPath({
    locale: localeInput,
    params: {
      slug: buildAnimalDetailSlug(localeInput, animal),
    },
    route: 'animalDetail',
  });
}

export function extractAnimalIdFromDetailSlug(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  if (/^\d+$/.test(trimmed)) {
    const numericOnly = Number(trimmed);
    return Number.isInteger(numericOnly) && numericOnly > 0 ? numericOnly : null;
  }

  const match = trimmed.match(/-(\d+)$/);
  if (!match) {
    return null;
  }

  const numericId = Number(match[1]);
  return Number.isInteger(numericId) && numericId > 0 ? numericId : null;
}

export function localizeAppPath(localeInput: string, href: string): string {
  const route = STATIC_INTERNAL_PATH_ROUTES[href];
  if (route) {
    return buildLocalizedPath({
      locale: localeInput,
      route,
    });
  }

  const locale = normalizeLocale(localeInput);
  const normalized = href === '/' ? '' : href;
  return `/${locale}${normalized}`;
}
