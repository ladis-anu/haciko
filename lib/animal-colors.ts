export const ANIMAL_COLOR_KEYS = [
  'black',
  'white',
  'brown',
  'gray',
  'ginger',
  'golden',
  'cream',
  'beige',
  'tan',
  'red',
  'blue',
] as const;

export type AnimalColorKey = (typeof ANIMAL_COLOR_KEYS)[number];

export const COMMON_ANIMAL_COLOR_COMBINATIONS: ReadonlyArray<ReadonlyArray<AnimalColorKey>> = [
  ['black', 'white'],
  ['brown', 'white'],
  ['ginger', 'white'],
  ['gray', 'white'],
  ['black', 'brown'],
  ['black', 'tan'],
];

const TOKEN_TO_COLOR_KEY: Record<string, AnimalColorKey> = {
  beige: 'beige',
  bezova: 'beige',
  bezove: 'beige',
  bezovy: 'beige',
  bil: 'white',
  bila: 'white',
  bile: 'white',
  bily: 'white',
  black: 'black',
  blue: 'blue',
  brown: 'brown',
  buff: 'cream',
  cerna: 'black',
  cerne: 'black',
  cerny: 'black',
  cervena: 'red',
  cervene: 'red',
  cerveny: 'red',
  cream: 'cream',
  creme: 'cream',
  creamy: 'cream',
  ginger: 'ginger',
  gold: 'golden',
  golden: 'golden',
  gray: 'gray',
  grey: 'gray',
  hneda: 'brown',
  hnede: 'brown',
  hnedy: 'brown',
  kremova: 'cream',
  kremove: 'cream',
  kremovy: 'cream',
  modra: 'blue',
  modre: 'blue',
  modry: 'blue',
  orange: 'ginger',
  oranzova: 'ginger',
  oranzove: 'ginger',
  oranzovy: 'ginger',
  piskova: 'tan',
  piskove: 'tan',
  piskovy: 'tan',
  plava: 'tan',
  plave: 'tan',
  plavy: 'tan',
  red: 'red',
  rezava: 'ginger',
  rezave: 'ginger',
  rezavy: 'ginger',
  russet: 'ginger',
  ryzava: 'ginger',
  ryzave: 'ginger',
  ryzavy: 'ginger',
  seda: 'gray',
  sede: 'gray',
  sedy: 'gray',
  tan: 'tan',
  white: 'white',
  zlata: 'golden',
  zlate: 'golden',
  zlaty: 'golden',
};

const COMBINATION_KEYS_BY_COMPACT_TOKEN: Record<string, ReadonlyArray<AnimalColorKey>> = {
  blackandwhite: ['black', 'white'],
  blackwhite: ['black', 'white'],
  bilycerny: ['black', 'white'],
  cernabila: ['black', 'white'],
  cernabile: ['black', 'white'],
  cernabily: ['black', 'white'],
  cernobila: ['black', 'white'],
  cernobile: ['black', 'white'],
  cernobily: ['black', 'white'],
  tricolor: ['black', 'brown', 'white'],
  trikolor: ['black', 'brown', 'white'],
};

const IGNORED_TOKENS = new Set(['a', 'and', 'i', 's', 'se', 'w', 'with']);

const COLOR_SEARCH_TERMS: Record<AnimalColorKey, ReadonlyArray<string>> = {
  beige: ['beige', 'bez', 'béž'],
  black: ['black', 'cern', 'čern'],
  blue: ['blue', 'modr'],
  brown: ['brown', 'hned', 'hněd'],
  cream: ['cream', 'krem', 'krém'],
  ginger: ['ginger', 'orange', 'ryz', 'ryž', 'rez'],
  golden: ['gold', 'golden', 'zlat'],
  gray: ['gray', 'grey', 'sed', 'šed'],
  red: ['red', 'cerv', 'červ'],
  tan: ['tan', 'pisk', 'písk', 'plav'],
  white: ['white', 'bil', 'bíl'],
};

function normalizeText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function tokenizeColorText(value: string): Array<string> {
  return normalizeText(value)
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 0);
}

function tokenizeRawColorText(value: string): Array<string> {
  return value
    .trim()
    .toLowerCase()
    .split(/[^\p{L}0-9]+/u)
    .filter((token) => token.length > 0);
}

function compactToken(value: string): string {
  return tokenizeColorText(value).join('');
}

function dedupeColorKeys(keys: Array<AnimalColorKey>): Array<AnimalColorKey> {
  const seen = new Set<AnimalColorKey>();
  const out: Array<AnimalColorKey> = [];
  for (const key of keys) {
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    out.push(key);
  }
  return out;
}

function getColorLabel(key: AnimalColorKey, t: (key: string) => string): string {
  const i18nKey = `animal.colors.${key}`;
  try {
    return t(i18nKey);
  } catch {
    return key;
  }
}

export function extractAnimalColorKeys(value: string): Array<AnimalColorKey> {
  if (!value.trim()) {
    return [];
  }

  const keys: Array<AnimalColorKey> = [];
  const compactInput = compactToken(value);

  const comboKeys = COMBINATION_KEYS_BY_COMPACT_TOKEN[compactInput];
  if (comboKeys) {
    keys.push(...comboKeys);
  }

  const tokens = tokenizeColorText(value);
  for (const token of tokens) {
    const tokenCombo = COMBINATION_KEYS_BY_COMPACT_TOKEN[token];
    if (tokenCombo) {
      keys.push(...tokenCombo);
      continue;
    }
    const key = TOKEN_TO_COLOR_KEY[token];
    if (key) {
      keys.push(key);
    }
  }

  return dedupeColorKeys(keys);
}

export function getAnimalColorSuggestions(t: (key: string) => string): Array<string> {
  const colorLabels = ANIMAL_COLOR_KEYS.map((key) => getColorLabel(key, t));
  const combinationLabels = COMMON_ANIMAL_COLOR_COMBINATIONS.map((combo) =>
    combo.map((key) => getColorLabel(key, t)).join(' / '),
  );
  return [...new Set([...combinationLabels, ...colorLabels])];
}

export function formatAnimalColorLabel(value: string | null | undefined, t: (key: string) => string): string | null {
  if (!value || !value.trim()) {
    return null;
  }

  const trimmed = value.trim();
  const keys = extractAnimalColorKeys(trimmed);
  if (keys.length === 0) {
    return trimmed;
  }

  const meaningfulTokens = tokenizeColorText(trimmed).filter((token) => !IGNORED_TOKENS.has(token));
  const everyTokenRecognized = meaningfulTokens.every(
    (token) => Boolean(TOKEN_TO_COLOR_KEY[token]) || Boolean(COMBINATION_KEYS_BY_COMPACT_TOKEN[token]),
  );

  if (!everyTokenRecognized) {
    return trimmed;
  }

  if (keys.length === 1 && meaningfulTokens.length === 1) {
    return getColorLabel(keys[0], t);
  }

  if (keys.length >= 2 && meaningfulTokens.length <= 3) {
    return keys.map((key) => getColorLabel(key, t)).join(' / ');
  }

  return trimmed;
}

export function buildAnimalColorSearchTerms(value: string): Array<string> {
  if (!value.trim()) {
    return [];
  }

  const terms = new Set<string>();
  const rawTokens = tokenizeRawColorText(value).filter((token) => {
    const normalized = normalizeText(token);
    return normalized.length >= 2 && !IGNORED_TOKENS.has(normalized);
  });
  for (const token of rawTokens) {
    terms.add(token);
  }
  const normalizedTokens = tokenizeColorText(value).filter((token) => token.length >= 2 && !IGNORED_TOKENS.has(token));
  for (const token of normalizedTokens) {
    terms.add(token);
  }

  const keys = extractAnimalColorKeys(value);
  for (const key of keys) {
    for (const term of COLOR_SEARCH_TERMS[key]) {
      terms.add(term);
    }
  }

  return [...terms].slice(0, 12);
}
