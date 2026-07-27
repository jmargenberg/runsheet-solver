import type { ActId, DocumentId, PerformerId } from './ids';

/* ------------------------------------------------------------------ */
/* Buckets                                                             */
/* ------------------------------------------------------------------ */

export type ShowKey = 'early' | 'late';
export type SetKey = 'set1' | 'set2';

/** Whether a document runs the full two-show night or a single show. In single
 *  mode only the early buckets are used; the late buckets stay empty. */
export type DocShowMode = 'both' | 'single';

/** One of the four SHOW/SET slots an act can live in (spec §2). */
export type BucketKey = 'early/set1' | 'early/set2' | 'late/set1' | 'late/set2';

export const BUCKET_KEYS: readonly BucketKey[] = [
  'early/set1',
  'early/set2',
  'late/set1',
  'late/set2',
];

export const bucketShow = (b: BucketKey): ShowKey => (b.startsWith('early') ? 'early' : 'late');
export const bucketSet = (b: BucketKey): SetKey => (b.endsWith('set1') ? 'set1' : 'set2');
export const bucketKey = (show: ShowKey, set: SetKey): BucketKey => `${show}/${set}`;

/* ------------------------------------------------------------------ */
/* Acts, performers, enrolments                                        */
/* ------------------------------------------------------------------ */

export type Priority = 'critical' | 'medium' | 'low';

/** Organiser-defined class-level constraints (spec §3 Tier 3). */
export type ClassConstraint =
  | { readonly type: 'mustBeInShow'; readonly show: ShowKey; readonly priority: Priority }
  | { readonly type: 'mustBeInSet'; readonly set: SetKey; readonly priority: Priority }
  | { readonly type: 'preferOpening'; readonly priority: Priority }
  | { readonly type: 'preferClosing'; readonly priority: Priority }
  | { readonly type: 'sameShowAs'; readonly other: ActId; readonly priority: Priority }
  | { readonly type: 'notSameSetAs'; readonly other: ActId; readonly priority: Priority }
  | { readonly type: 'notAdjacentTo'; readonly other: ActId; readonly priority: Priority };

/** A single class's performance — the unit that gets ordered and moved. */
export interface Act {
  readonly id: ActId;
  readonly name: string;
  readonly locked: boolean;
  readonly constraints: readonly ClassConstraint[];
}

/** How hard the solver tries to keep a performer's acts in one show (spec §4.2). */
export type SingleShowPref = 'high' | 'medium' | 'none';

/** A (performer, class) pairing; heavyChange marks an elaborate costume (§4.3). */
export interface Enrolment {
  readonly actId: ActId;
  readonly heavyChange: boolean;
}

/** Canonical performer entity with stable ID and merged aliases (spec §4.1). */
export interface Performer {
  readonly id: PerformerId;
  readonly name: string;
  readonly aliases: readonly string[];
  readonly enrolments: readonly Enrolment[];
  readonly singleShowPref: SingleShowPref;
  /** True once the organiser set the pref manually — auto-defaults must not clobber it. */
  readonly prefOverridden: boolean;
}

/* ------------------------------------------------------------------ */
/* Arrangement                                                         */
/* ------------------------------------------------------------------ */

/** Assignment of every act to one bucket, plus an order within that bucket. */
export interface Arrangement {
  readonly buckets: Readonly<Record<BucketKey, readonly ActId[]>>;
}

export const emptyArrangement = (): Arrangement => ({
  buckets: { 'early/set1': [], 'early/set2': [], 'late/set1': [], 'late/set2': [] },
});

/* ------------------------------------------------------------------ */
/* Similarity-merge decisions (persist so re-import doesn't re-ask §8) */
/* ------------------------------------------------------------------ */

export interface MergeDecision {
  /** Normalised name pair, sorted, joined — the stable key for the decision. */
  readonly nameA: string;
  readonly nameB: string;
  readonly decision: 'merge' | 'separate';
}

/* ------------------------------------------------------------------ */
/* Show-day print metadata (display only — never affects scheduling §2)*/
/* ------------------------------------------------------------------ */

export interface ShowMeta {
  readonly title: string;
  readonly date: string;
  readonly venue: string;
  readonly callTime: string;
  readonly techRun: string;
  readonly standingNote: string;
  readonly earlyDoors: string;
  readonly earlyShow: string;
  readonly lateDoors: string;
  readonly lateShow: string;
  readonly intervalMins: string;
  readonly turnaroundMins: string;
}

export const defaultShowMeta = (): ShowMeta => ({
  title: 'Showcase',
  date: '',
  venue: '',
  callTime: '2pm',
  techRun: '2.30-5pm',
  standingNote: 'TWO SHOWS - One set of call times for all students',
  earlyDoors: '5pm',
  earlyShow: '5.30-6.45pm',
  lateDoors: '7.30pm',
  lateShow: '8-9.15pm',
  intervalMins: '15',
  turnaroundMins: '30',
});

/* ------------------------------------------------------------------ */
/* Document                                                            */
/* ------------------------------------------------------------------ */

/** One running order, with a name. The unit of persistence (spec §7.2). */
export interface RunDocument {
  readonly id: DocumentId;
  readonly name: string;
  readonly createdAt: number;
  readonly updatedAt: number;
  readonly acts: Readonly<Record<ActId, Act>>;
  readonly performers: Readonly<Record<PerformerId, Performer>>;
  readonly arrangement: Arrangement;
  readonly mergeDecisions: readonly MergeDecision[];
  readonly meta: ShowMeta;
  /** Document-level "Lock shows": every act stays in its current show (tickets
   *  already sold against the announced split); running order and set placement
   *  within each show remain completely free. */
  readonly showsLocked: boolean;
  /** Single show vs the classic early+late double. Stored per document so an
   *  in-progress two-show runsheet is never affected by the switch elsewhere. */
  readonly showMode: DocShowMode;
  /** The imported roster (class name -> raw student names), kept so the
   *  name-merge review can be revisited after import (spec §8). Class order
   *  matches `rosterActIds`, which pins each roster class to its stable act. */
  readonly roster: {
    readonly classes: readonly { readonly name: string; readonly students: readonly string[] }[];
  } | null;
  readonly rosterActIds: readonly ActId[];
}

/** A starred snapshot — the only history that survives the session (spec §7.4). */
export interface StarredSnapshot {
  readonly id: string;
  readonly label: string;
  readonly at: number;
  readonly document: RunDocument;
}

/* ------------------------------------------------------------------ */
/* Settings (app-level, persisted; spec §5 weights + §4.2 thresholds)  */
/* ------------------------------------------------------------------ */

export interface Weights {
  readonly consecutive: number;
  readonly heavyTight: number;
  readonly spacing: number;
  readonly twoShow: number;
  readonly critical: number;
  readonly medium: number;
  readonly low: number;
}

export interface Settings {
  readonly weights: Weights;
  readonly solverTimeBoxMs: number;
  /** Optional fixed seed for reproducible Shuffle runs; null = explore freely. */
  readonly solverSeed: number | null;
  /** A set boundary is worth this many slots for spacing purposes only (§5). */
  readonly setBoundarySlots: number;
  /** Enrolment-count thresholds for default single-show preference (§4.2):
   *  count <= high -> 'high'; count <= medium -> 'medium'; else 'none'. */
  readonly prefThresholds: { readonly high: number; readonly medium: number };
}

export const defaultSettings = (): Settings => ({
  weights: {
    consecutive: 100,
    heavyTight: 40,
    spacing: 1,
    twoShow: 10,
    critical: 1000,
    medium: 25,
    low: 5,
  },
  solverTimeBoxMs: 3000,
  solverSeed: null,
  setBoundarySlots: 2,
  prefThresholds: { high: 2, medium: 3 },
});

/** performerWeight for the two-show penalty, from their single-show pref (§5). */
export const prefWeight = (p: SingleShowPref): number =>
  p === 'high' ? 1 : p === 'medium' ? 0.4 : 0;
