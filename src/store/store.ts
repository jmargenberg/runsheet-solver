import { create } from 'zustand';
import { castDraft, produce, type Draft } from 'immer';
import type { ActId, DocumentId, PerformerId } from '../domain/ids';
import { newDocumentId } from '../domain/ids';
import type { Arrangement, BucketKey, DocShowMode } from '../domain/model';
import { mergeShowsIntoOne, moveAct } from '../domain/arrangement';
import { solve } from '../domain/solver';
import type {
  ClassConstraint,
  MergeDecision,
  RunDocument,
  Settings,
  StarredSnapshot,
} from '../domain/model';
import { defaultSettings, defaultShowMeta, emptyArrangement } from '../domain/model';
import type { ParsedRoster } from '../domain/csv';
import {
  buildImport,
  buildPerformersForActs,
  carryOverPerformerSettings,
  defaultPref,
} from '../domain/performers';
import type { SingleShowPref } from '../domain/model';
import { pairKey } from '../domain/similarity';
import type { Timeline } from '../domain/history';
import * as history from '../domain/history';
import type { DocIndexEntry, SaveResult } from '../persistence/storage';
import { storage } from '../persistence/storage';
import { parseRoster } from '../domain/csv';
import { tokeniseCsv } from '../io/csvText';
import { findUndecidedPairs } from '../domain/performers';
import exampleCsv from '../assets/example-runsheet.csv?raw';

export const EXAMPLE_DOC_NAME = 'Example Showcase (anonymised)';

/* ------------------------------------------------------------------ */
/* Document factory                                                    */
/* ------------------------------------------------------------------ */

export const newDocument = (name: string, now: number = Date.now()): RunDocument => ({
  id: newDocumentId(),
  name,
  createdAt: now,
  updatedAt: now,
  acts: {},
  performers: {},
  arrangement: emptyArrangement(),
  mergeDecisions: [],
  meta: defaultShowMeta(),
  showsLocked: false,
  // Maison mostly runs single-show events now — new documents (including the
  // first-run seeded example) start in single mode; existing stored documents
  // keep whatever mode they were saved with ('both' when the field is absent).
  showMode: 'single',
  roster: null,
  rosterActIds: [],
});

/* ------------------------------------------------------------------ */
/* Store shape                                                         */
/* ------------------------------------------------------------------ */

export type StorageError = 'quota' | 'unavailable' | null;

/** Mutually exclusive board display modes (spec §6.2). */
export type ViewMode = 'heat' | 'multi' | 'plain';

export interface AppState {
  /** Session-only view state. */
  readonly viewMode: ViewMode;
  readonly trackedPerformerId: PerformerId | null;
  readonly selectedActId: ActId | null;
  setViewMode: (m: ViewMode) => void;
  /** Click a name to track them across the board; click again to release. */
  toggleTrackedPerformer: (id: PerformerId) => void;
  setTrackedPerformer: (id: PerformerId | null) => void;
  /** Select an act to open its panel in the rail; null closes it. */
  selectAct: (id: ActId | null) => void;
  toggleActLock: (id: ActId) => void;
  addConstraint: (actId: ActId, constraint: ClassConstraint) => void;
  removeConstraint: (actId: ActId, index: number) => void;

  /** Manual single-show preference — marks the performer as overridden so
   *  auto-defaults never clobber it (spec §4.2). */
  setPerformerPref: (id: PerformerId, pref: SingleShowPref) => void;
  /** Toggle the heavy-change flag on one (performer, act) enrolment (§4.3). */
  toggleHeavyChange: (id: PerformerId, actId: ActId) => void;
  /** Change the §4.2 thresholds and re-apply defaults to non-overridden performers. */
  updatePrefThresholds: (thresholds: Settings['prefThresholds']) => void;

  readonly settings: Settings;
  readonly docIndex: readonly DocIndexEntry[];
  readonly currentDocId: DocumentId | null;
  /** The current working document (the timeline entry under the cursor). */
  readonly doc: RunDocument | null;
  /** In-memory append-only timeline — ephemeral by design (spec §7.4). */
  readonly timeline: Timeline<RunDocument> | null;
  readonly stars: readonly StarredSnapshot[];
  readonly storageError: StorageError;

  init: () => void;
  createDocument: (name: string) => void;
  openDocument: (id: DocumentId) => void;
  renameDocument: (id: DocumentId, name: string) => void;
  duplicateDocument: (id: DocumentId) => void;
  deleteDocument: (id: DocumentId) => void;

  /** Apply a pure edit to the current document: records a new timeline entry
   *  (append-only) and persists. All document mutations flow through here. */
  applyEdit: (recipe: (draft: Draft<RunDocument>) => void) => void;

  /** Commit a parsed CSV import: replaces roster/acts/performers/arrangement on
   *  the current document (creating one if needed), keeps decided merge pairs,
   *  and carries over manual performer settings by name (spec §8, §4.2). */
  commitImport: (
    roster: ParsedRoster,
    newDecisions: readonly MergeDecision[],
    suggestedName?: string,
  ) => void;

  /** Re-run the similarity merge with an updated decision set — the review
   *  step reachable after import. Act ids stay stable. */
  applyMergeReview: (decisions: readonly MergeDecision[]) => void;

  /** Move an act to a bucket position (drag-and-drop drop). One history entry. */
  moveActTo: (actId: ActId, bucket: BucketKey, index: number) => void;

  /** Adopt a whole arrangement (a finished drag preview). One history entry. */
  commitArrangement: (arrangement: Arrangement) => void;

  /** Document-level "Lock shows": acts stay in their announced show. */
  setShowsLocked: (locked: boolean) => void;

  /** Switch between the two-show night and a single show. Going to 'single'
   *  merges the late show into the early one (per set, late appended after
   *  early, order kept) and clears show locks — one undoable history entry.
   *  Confirmation is the caller's job; this applies unconditionally. */
  setShowMode: (mode: DocShowMode) => void;

  /** Run the solver and adopt its arrangement (one history entry, spec §5). */
  shuffle: () => void;
  undo: () => void;
  redo: () => void;
  restoreRevision: (index: number) => void;

  starCurrent: (label: string) => void;
  restoreStar: (starId: string) => void;
  removeStar: (starId: string) => void;

  updateSettings: (recipe: (draft: Draft<Settings>) => void) => void;
  clearStorageError: () => void;
}

const trackSave = (r: SaveResult): StorageError => (r.ok ? null : r.error);

export const useStore = create<AppState>()((set, get) => {
  /** Persist the current doc + index entry; returns any storage error. */
  const persistDoc = (doc: RunDocument, index: readonly DocIndexEntry[]): StorageError => {
    const r1 = storage.saveDocument(doc);
    const r2 = storage.saveDocIndex(index);
    return trackSave(r1) ?? trackSave(r2);
  };

  const touchIndex = (index: readonly DocIndexEntry[], doc: RunDocument): DocIndexEntry[] =>
    index.map((e) => (e.id === doc.id ? { ...e, name: doc.name, updatedAt: doc.updatedAt } : e));

  return {
    settings: defaultSettings(),
    docIndex: [],
    currentDocId: null,
    doc: null,
    timeline: null,
    stars: [],
    storageError: null,
    viewMode: 'heat',
    trackedPerformerId: null,
    selectedActId: null,

    setViewMode: (m) => set({ viewMode: m }),
    toggleTrackedPerformer: (id) => {
      set((s) => ({ trackedPerformerId: s.trackedPerformerId === id ? null : id }));
    },
    setTrackedPerformer: (id) => set({ trackedPerformerId: id }),
    selectAct: (id) => set({ selectedActId: id }),
    toggleActLock: (id) => {
      get().applyEdit((draft) => {
        const act = draft.acts[id];
        if (act) act.locked = !act.locked;
      });
    },
    setPerformerPref: (id, pref) => {
      get().applyEdit((draft) => {
        const p = draft.performers[id];
        if (p) {
          p.singleShowPref = pref;
          p.prefOverridden = true;
        }
      });
    },

    toggleHeavyChange: (id, actId) => {
      get().applyEdit((draft) => {
        const p = draft.performers[id];
        if (!p) return;
        p.enrolments = p.enrolments.map((e) =>
          e.actId === actId ? { ...e, heavyChange: !e.heavyChange } : e,
        );
      });
    },

    updatePrefThresholds: (thresholds) => {
      get().updateSettings((s) => {
        s.prefThresholds = { ...thresholds };
      });
      // live re-default for everyone the organiser has NOT manually set (§4.2)
      if (get().doc) {
        get().applyEdit((draft) => {
          for (const p of Object.values(draft.performers)) {
            if (!p.prefOverridden) {
              p.singleShowPref = defaultPref(p.enrolments.length, thresholds);
            }
          }
        });
      }
    },

    addConstraint: (actId, constraint) => {
      get().applyEdit((draft) => {
        const act = draft.acts[actId];
        if (act) act.constraints = castDraft([...act.constraints, constraint]);
      });
    },
    removeConstraint: (actId, index) => {
      get().applyEdit((draft) => {
        const act = draft.acts[actId];
        if (act) act.constraints = castDraft(act.constraints.filter((_, i) => i !== index));
      });
    },

    init: () => {
      const settings = storage.loadSettings() ?? defaultSettings();
      const docIndex = storage.loadDocIndex();
      const savedId = storage.loadCurrentDocId();
      const currentDocId = savedId && docIndex.some((e) => e.id === savedId) ? savedId : null;
      const doc = currentDocId ? storage.loadDocument(currentDocId) : null;
      set({
        settings,
        docIndex,
        currentDocId: doc ? currentDocId : null,
        doc,
        timeline: doc ? history.emptyTimeline(doc) : null,
        stars: doc && currentDocId ? storage.loadStars(currentDocId) : [],
      });

      // First run with no data: seed the bundled anonymised example so a new
      // user lands on a working board, not an empty screen (D-SEED).
      if (docIndex.length === 0 && !storage.getFlag('seeded')) {
        storage.setFlag('seeded');
        const parsed = parseRoster(tokeniseCsv(exampleCsv));
        // seed only the early show's classes (the first canonical half): new
        // documents are single-show, so the example should be one show too —
        // the full 24-class CSV stays available via the import dialog
        const roster: ParsedRoster = {
          ...parsed,
          classes: parsed.classes.slice(0, Math.ceil(parsed.classes.length / 2)),
        };
        // the planted name-variant pairs map to single real students -> merge
        const decisions: MergeDecision[] = findUndecidedPairs(roster, []).map((p) => ({
          nameA: p.a,
          nameB: p.b,
          decision: 'merge',
        }));
        get().commitImport(roster, decisions, EXAMPLE_DOC_NAME);
      }
    },

    createDocument: (name) => {
      const doc = newDocument(name);
      const docIndex = [
        ...get().docIndex,
        { id: doc.id, name: doc.name, updatedAt: doc.updatedAt },
      ];
      const err = persistDoc(doc, docIndex);
      storage.saveCurrentDocId(doc.id);
      set({
        docIndex,
        currentDocId: doc.id,
        doc,
        timeline: history.emptyTimeline(doc),
        stars: [],
        storageError: err,
      });
    },

    openDocument: (id) => {
      const doc = storage.loadDocument(id);
      if (!doc) return;
      storage.saveCurrentDocId(id);
      set({
        currentDocId: id,
        doc,
        timeline: history.emptyTimeline(doc),
        stars: storage.loadStars(id),
      });
    },

    renameDocument: (id, name) => {
      const { doc, docIndex, currentDocId } = get();
      const index = docIndex.map((e) => (e.id === id ? { ...e, name } : e));
      if (currentDocId === id && doc) {
        const next = { ...doc, name, updatedAt: Date.now() };
        const err = persistDoc(next, touchIndex(index, next));
        set((s) => ({
          doc: next,
          docIndex: touchIndex(index, next),
          timeline: s.timeline ? history.record(s.timeline, next) : s.timeline,
          storageError: err,
        }));
      } else {
        const stored = storage.loadDocument(id);
        if (stored) storage.saveDocument({ ...stored, name, updatedAt: Date.now() });
        const err = trackSave(storage.saveDocIndex(index));
        set({ docIndex: index, storageError: err });
      }
    },

    duplicateDocument: (id) => {
      const source = get().currentDocId === id ? get().doc : storage.loadDocument(id);
      if (!source) return;
      const now = Date.now();
      const copy: RunDocument = {
        ...source,
        id: newDocumentId(),
        name: `${source.name} copy`,
        createdAt: now,
        updatedAt: now,
      };
      const docIndex = [
        ...get().docIndex,
        { id: copy.id, name: copy.name, updatedAt: copy.updatedAt },
      ];
      const err = persistDoc(copy, docIndex);
      storage.saveCurrentDocId(copy.id);
      set({
        docIndex,
        currentDocId: copy.id,
        doc: copy,
        timeline: history.emptyTimeline(copy),
        stars: [],
        storageError: err,
      });
    },

    deleteDocument: (id) => {
      storage.deleteDocument(id);
      const docIndex = get().docIndex.filter((e) => e.id !== id);
      storage.saveDocIndex(docIndex);
      if (get().currentDocId === id) {
        const nextEntry = docIndex[0] ?? null;
        const doc = nextEntry ? storage.loadDocument(nextEntry.id) : null;
        storage.saveCurrentDocId(doc ? doc.id : null);
        set({
          docIndex,
          currentDocId: doc ? doc.id : null,
          doc,
          timeline: doc ? history.emptyTimeline(doc) : null,
          stars: doc ? storage.loadStars(doc.id) : [],
        });
      } else {
        set({ docIndex });
      }
    },

    applyEdit: (recipe) => {
      const { doc, timeline, docIndex } = get();
      if (!doc || !timeline) return;
      const next = produce(doc, (draft) => {
        recipe(draft);
        draft.updatedAt = Date.now();
      });
      const nextIndex = touchIndex(docIndex, next);
      const err = persistDoc(next, nextIndex);
      set({
        doc: next,
        timeline: history.record(timeline, next),
        docIndex: nextIndex,
        storageError: err,
      });
    },

    commitImport: (roster, newDecisions, suggestedName) => {
      if (!get().doc) {
        get().createDocument(suggestedName ?? 'Imported running order');
      }
      const existing = get().doc;
      if (!existing) return;
      // keep prior decisions unless the new set overrides the same pair
      const overridden = new Set(newDecisions.map((d) => pairKey(d.nameA, d.nameB)));
      const decisions = [
        ...existing.mergeDecisions.filter((d) => !overridden.has(pairKey(d.nameA, d.nameB))),
        ...newDecisions,
      ];
      const result = buildImport(roster, decisions, get().settings.prefThresholds);
      const performers = carryOverPerformerSettings(
        Object.values(existing.performers),
        result.performers,
      );
      // single-show docs never hold acts in the late buckets — normalise the
      // import's canonical 4-way split (and any [Late Set N] tags) up front
      const arrangement =
        existing.showMode === 'single' ? mergeShowsIntoOne(result.arrangement) : result.arrangement;
      get().applyEdit((draft) => {
        draft.acts = castDraft(result.acts);
        draft.performers = castDraft(performers);
        draft.arrangement = castDraft(arrangement);
        draft.mergeDecisions = castDraft(decisions);
        draft.roster = castDraft({ classes: roster.classes });
        draft.rosterActIds = castDraft(result.actIdsInOrder);
      });
    },

    applyMergeReview: (decisions) => {
      const { doc, settings } = get();
      if (!doc?.roster) return;
      const roster: ParsedRoster = { classes: doc.roster.classes, orientation: 'columns' };
      const rebuilt = buildPerformersForActs(
        roster,
        decisions,
        settings.prefThresholds,
        doc.rosterActIds,
      );
      const performers = carryOverPerformerSettings(Object.values(doc.performers), rebuilt);
      get().applyEdit((draft) => {
        draft.performers = castDraft(performers);
        draft.mergeDecisions = castDraft(decisions);
      });
    },

    moveActTo: (actId, bucket, index) => {
      get().applyEdit((draft) => {
        draft.arrangement = castDraft(moveAct(draft.arrangement, actId, bucket, index));
      });
    },

    commitArrangement: (arrangement) => {
      const { doc } = get();
      if (!doc || JSON.stringify(doc.arrangement) === JSON.stringify(arrangement)) return;
      get().applyEdit((draft) => {
        draft.arrangement = castDraft(arrangement);
      });
    },

    setShowsLocked: (locked) => {
      get().applyEdit((draft) => {
        draft.showsLocked = locked;
      });
    },

    setShowMode: (mode) => {
      const { doc } = get();
      if (!doc || doc.showMode === mode) return;
      get().applyEdit((draft) => {
        draft.showMode = mode;
        if (mode !== 'single') return; // back to 'both': late buckets are already empty
        draft.arrangement = castDraft(mergeShowsIntoOne(doc.arrangement));
        // show locks pin acts to a show — meaningless with only one show
        draft.showsLocked = false;
        for (const act of Object.values(draft.acts)) {
          act.constraints = castDraft(act.constraints.filter((c) => c.type !== 'mustBeInShow'));
        }
      });
    },

    shuffle: () => {
      const { doc, settings } = get();
      if (!doc) return;
      // fixed seed reproduces a run; otherwise each press explores anew (§5)
      const seed = settings.solverSeed ?? Math.floor(Math.random() * 2 ** 31);
      const { arrangement } = solve(
        doc.arrangement,
        Object.values(doc.acts),
        Object.values(doc.performers),
        settings,
        { seed, showsLocked: doc.showsLocked, showMode: doc.showMode },
      );
      get().applyEdit((draft) => {
        draft.arrangement = castDraft(arrangement);
      });
    },

    undo: () => {
      const { timeline, docIndex } = get();
      if (!timeline || !history.canUndo(timeline)) return;
      const t = history.undo(timeline);
      const doc = history.current(t);
      const nextIndex = touchIndex(docIndex, doc);
      const err = persistDoc(doc, nextIndex);
      set({ timeline: t, doc, docIndex: nextIndex, storageError: err });
    },

    redo: () => {
      const { timeline, docIndex } = get();
      if (!timeline || !history.canRedo(timeline)) return;
      const t = history.redo(timeline);
      const doc = history.current(t);
      const nextIndex = touchIndex(docIndex, doc);
      const err = persistDoc(doc, nextIndex);
      set({ timeline: t, doc, docIndex: nextIndex, storageError: err });
    },

    restoreRevision: (index) => {
      const { timeline, docIndex } = get();
      if (!timeline) return;
      const t = history.restore(timeline, index);
      const doc = history.current(t);
      const nextIndex = touchIndex(docIndex, doc);
      const err = persistDoc(doc, nextIndex);
      set({ timeline: t, doc, docIndex: nextIndex, storageError: err });
    },

    starCurrent: (label) => {
      const { doc, stars, currentDocId } = get();
      if (!doc || !currentDocId) return;
      const star: StarredSnapshot = {
        id: crypto.randomUUID(),
        label,
        at: Date.now(),
        document: doc,
      };
      const next = [...stars, star];
      const err = trackSave(storage.saveStars(currentDocId, next));
      set({ stars: next, storageError: err });
    },

    restoreStar: (starId) => {
      const { stars, timeline, docIndex } = get();
      const star = stars.find((s) => s.id === starId);
      if (!star || !timeline) return;
      const t = history.record(timeline, star.document);
      const doc = history.current(t);
      const nextIndex = touchIndex(docIndex, doc);
      const err = persistDoc(doc, nextIndex);
      set({ timeline: t, doc, docIndex: nextIndex, storageError: err });
    },

    removeStar: (starId) => {
      const { stars, currentDocId } = get();
      if (!currentDocId) return;
      const next = stars.filter((s) => s.id !== starId);
      const err = trackSave(storage.saveStars(currentDocId, next));
      set({ stars: next, storageError: err });
    },

    updateSettings: (recipe) => {
      const next = produce(get().settings, recipe);
      const err = trackSave(storage.saveSettings(next));
      set({ settings: next, storageError: err });
    },

    clearStorageError: () => set({ storageError: null }),
  };
});
