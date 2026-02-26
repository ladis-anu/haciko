const STORAGE_PREFIX = 'haciko:ai-matching-state:v2';
const DEFAULT_TTL_MS = 6 * 60 * 60 * 1000;

interface PersistedAiState<T> {
  context: string;
  savedAt: number;
  state: T;
  ttlMs: number;
  version: 2;
}

export interface LoadedAiState<T> {
  isExpired: boolean;
  savedAt: number;
  state: T;
}

function canUseSessionStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.sessionStorage !== 'undefined';
}

function storageKey(context: string): string {
  return `${STORAGE_PREFIX}:${context}`;
}

export function persistAiState<T>(context: string, state: T, ttlMs = DEFAULT_TTL_MS): void {
  if (!canUseSessionStorage()) {
    return;
  }

  const payload: PersistedAiState<T> = {
    context,
    savedAt: Date.now(),
    state,
    ttlMs,
    version: 2,
  };

  try {
    window.sessionStorage.setItem(storageKey(context), JSON.stringify(payload));
  } catch {
    // Ignore storage write errors (quota/private mode/etc.).
  }
}

export function loadAiState<T>(context: string): LoadedAiState<T> | null {
  if (!canUseSessionStorage()) {
    return null;
  }

  try {
    const raw = window.sessionStorage.getItem(storageKey(context));
    if (!raw) {
      return null;
    }

    const parsed = JSON.parse(raw) as Partial<PersistedAiState<T>>;
    if (parsed.version !== 2) {
      return null;
    }

    const state = parsed.state;
    const savedAt = typeof parsed.savedAt === 'number' ? parsed.savedAt : 0;
    const ttlMs = typeof parsed.ttlMs === 'number' ? parsed.ttlMs : DEFAULT_TTL_MS;

    if (!state || !savedAt) {
      return null;
    }

    return {
      isExpired: Date.now() - savedAt > ttlMs,
      savedAt,
      state,
    };
  } catch {
    return null;
  }
}

export function clearAiState(context: string): void {
  if (!canUseSessionStorage()) {
    return;
  }

  try {
    window.sessionStorage.removeItem(storageKey(context));
  } catch {
    // Ignore remove errors.
  }
}
