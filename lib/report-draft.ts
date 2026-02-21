export type DraftPhotoStatus = 'idle' | 'uploading' | 'uploaded' | 'error';

export interface ReportDraftPhotoV1 {
  id: string;
  hasFile: boolean;
  publicUrl: string | null;
  storagePath: string | null;
  status: DraftPhotoStatus;
  error: string | null;
}

export interface ReportDraftV1 {
  version: 1;
  savedAt: number;
  step: 'edit' | 'review';
  eventType: 'lost' | 'found';
  listingTier: 'free' | 'paid_lost_boost';
  additionalComment?: string;
  animalType: 'dog' | 'cat' | 'bird' | 'other';
  breedId: number | null;
  name: string;
  gender: 'male' | 'female' | 'unknown';
  color: string;
  age: string;
  size: 'tiny' | 'small' | 'medium' | 'large';
  rewardOffered?: boolean;
  rewardAmount?: string;
  eventDate: string;
  regionId: number | null;
  districtId: number | null;
  city: string;
  street: string;
  zip: string;
  fullName: string;
  email: string;
  phone: string;
  photos: Array<ReportDraftPhotoV1>;
}

const SESSION_PREFIX = 'haciko:report-draft:v1:';
const DB_NAME = 'haciko';
const DB_VERSION = 1;
const STORE_NAME = 'reportDraftFiles';

interface StoredFileRecord {
  key: string;
  name: string;
  type: string;
  lastModified: number;
  blob: Blob;
}

function canUseDomStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.sessionStorage !== 'undefined';
}

function draftSessionKey(draftId: string): string {
  return `${SESSION_PREFIX}${draftId}`;
}

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB not available'));
  }

  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.addEventListener('error', () => reject(req.error ?? new Error('Failed to open IndexedDB')));
    req.addEventListener('upgradeneeded', () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    });
    req.addEventListener('success', () => resolve(req.result));
  });
}

function fileKey(draftId: string, photoId: string): string {
  return `${draftId}:${photoId}`;
}

export function saveReportDraftToSession(draftId: string, draft: ReportDraftV1): void {
  if (!canUseDomStorage()) {
    return;
  }
  window.sessionStorage.setItem(draftSessionKey(draftId), JSON.stringify(draft));
}

export function loadReportDraftFromSession(draftId: string): ReportDraftV1 | null {
  if (!canUseDomStorage()) {
    return null;
  }
  const raw = window.sessionStorage.getItem(draftSessionKey(draftId));
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }
    const maybe = parsed as { version?: unknown };
    if (maybe.version !== 1) {
      return null;
    }
    return parsed as ReportDraftV1;
  } catch {
    return null;
  }
}

export function deleteReportDraftFromSession(draftId: string): void {
  if (!canUseDomStorage()) {
    return;
  }
  window.sessionStorage.removeItem(draftSessionKey(draftId));
}

export async function saveReportDraftFiles(
  draftId: string,
  files: Array<{ photoId: string; file: File }>,
): Promise<void> {
  if (files.length === 0) {
    return;
  }
  const db = await openDb();

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);

    for (const { photoId, file } of files) {
      const record: StoredFileRecord = {
        blob: file,
        key: fileKey(draftId, photoId),
        lastModified: file.lastModified,
        name: file.name,
        type: file.type,
      };
      store.put(record);
    }

    tx.addEventListener('complete', () => resolve());
    tx.addEventListener('error', () => reject(tx.error ?? new Error('Failed to write draft files')));
    tx.addEventListener('abort', () => reject(tx.error ?? new Error('Draft file transaction aborted')));
  });
}

export async function loadReportDraftFiles(draftId: string, photoIds: Array<string>): Promise<Map<string, File>> {
  const out = new Map<string, File>();
  if (photoIds.length === 0) {
    return out;
  }

  const db = await openDb();
  await Promise.all(
    photoIds.map(async (photoId) => {
      const key = fileKey(draftId, photoId);
      const record = await new Promise<StoredFileRecord | null>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(key);
        req.addEventListener('error', () => reject(req.error ?? new Error('Failed to read draft file')));
        req.addEventListener('success', () => resolve((req.result as StoredFileRecord | undefined) ?? null));
      });

      if (!record) {
        return;
      }
      out.set(
        photoId,
        new File([record.blob], record.name, {
          lastModified: record.lastModified,
          type: record.type,
        }),
      );
    }),
  );

  return out;
}

export async function deleteReportDraftFiles(draftId: string): Promise<void> {
  const db = await openDb();
  const prefix = `${draftId}:`;

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const cursorReq = store.openCursor();
    cursorReq.addEventListener('error', () => reject(cursorReq.error ?? new Error('Failed to iterate draft files')));
    cursorReq.addEventListener('success', () => {
      const cursor = cursorReq.result as IDBCursorWithValue | null;
      if (!cursor) {
        return;
      }
      const record = cursor.value as StoredFileRecord;
      if (typeof record?.key === 'string' && record.key.startsWith(prefix)) {
        cursor.delete();
      }
      cursor.continue();
    });

    tx.addEventListener('complete', () => resolve());
    tx.addEventListener('error', () => reject(tx.error ?? new Error('Failed to delete draft files')));
    tx.addEventListener('abort', () => reject(tx.error ?? new Error('Draft delete transaction aborted')));
  });
}
