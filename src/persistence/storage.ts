/** Thin localStorage adapter — the only place that touches Storage (spec §10:
 *  side effects isolated at the edges). All values are JSON. Quota errors are
 *  surfaced as a result value, never thrown at callers. */

import type { DocumentId } from '../domain/ids';
import type { DocShowMode, RunDocument, Settings, StarredSnapshot } from '../domain/model';

const PREFIX = 'runsheet';
const key = {
  docIndex: `${PREFIX}.docIndex`,
  doc: (id: DocumentId) => `${PREFIX}.doc.${id}`,
  stars: (id: DocumentId) => `${PREFIX}.stars.${id}`,
  settings: `${PREFIX}.settings`,
  currentDoc: `${PREFIX}.currentDoc`,
};

export interface DocIndexEntry {
  readonly id: DocumentId;
  readonly name: string;
  readonly updatedAt: number;
}

export type SaveResult = { ok: true } | { ok: false; error: 'quota' | 'unavailable' };

const isQuotaError = (e: unknown): boolean =>
  e instanceof DOMException &&
  (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED');

// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- caller-specified read type
const readJson = <T>(k: string): T | null => {
  try {
    const raw = localStorage.getItem(k);
    return raw === null ? null : (JSON.parse(raw) as T);
  } catch {
    return null;
  }
};

const writeJson = (k: string, value: unknown): SaveResult => {
  try {
    localStorage.setItem(k, JSON.stringify(value));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: isQuotaError(e) ? 'quota' : 'unavailable' };
  }
};

/** Stored documents may predate newer fields — type the raw read accordingly.
 *  Applied to every document read (top-level docs AND starred snapshots). */
type StoredDocument = Omit<RunDocument, 'showsLocked' | 'showMode'> & {
  showsLocked?: boolean;
  showMode?: DocShowMode;
};
type StoredStar = Omit<StarredSnapshot, 'document'> & { document: StoredDocument };

const migrateDocument = (doc: StoredDocument): RunDocument => ({
  ...doc,
  showsLocked: doc.showsLocked ?? false,
  showMode: doc.showMode ?? 'both',
});

const remove = (k: string): void => {
  try {
    localStorage.removeItem(k);
  } catch {
    /* storage unavailable — nothing to remove */
  }
};

export const storage = {
  loadDocIndex: (): DocIndexEntry[] => readJson<DocIndexEntry[]>(key.docIndex) ?? [],
  saveDocIndex: (index: readonly DocIndexEntry[]): SaveResult => writeJson(key.docIndex, index),

  loadDocument: (id: DocumentId): RunDocument | null => {
    const doc = readJson<StoredDocument>(key.doc(id));
    if (!doc) return null;
    return migrateDocument(doc);
  },
  saveDocument: (doc: RunDocument): SaveResult => writeJson(key.doc(doc.id), doc),
  deleteDocument: (id: DocumentId): void => {
    remove(key.doc(id));
    remove(key.stars(id));
  },

  loadStars: (id: DocumentId): StarredSnapshot[] =>
    (readJson<StoredStar[]>(key.stars(id)) ?? []).map((star) => ({
      ...star,
      document: migrateDocument(star.document),
    })),
  saveStars: (id: DocumentId, stars: readonly StarredSnapshot[]): SaveResult =>
    writeJson(key.stars(id), stars),

  loadSettings: (): Settings | null => readJson<Settings>(key.settings),
  saveSettings: (s: Settings): SaveResult => writeJson(key.settings, s),

  loadCurrentDocId: (): DocumentId | null => readJson<DocumentId>(key.currentDoc),
  saveCurrentDocId: (id: DocumentId | null): SaveResult => writeJson(key.currentDoc, id),

  /** One-shot boolean flags (first-run seeding, tour completion, ...). */
  getFlag: (name: string): boolean => {
    try {
      return localStorage.getItem(`${PREFIX}.${name}`) === '1';
    } catch {
      return true; // storage unavailable: behave as "already done"
    }
  },
  setFlag: (name: string): void => {
    try {
      localStorage.setItem(`${PREFIX}.${name}`, '1');
    } catch {
      /* storage unavailable */
    }
  },
};
