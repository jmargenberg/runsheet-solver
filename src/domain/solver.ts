/** The solver behind "Shuffle" (spec §5).
 *
 *  1. Fix the structure: Tier-1 bucket sizes are computed up front and every
 *     candidate arrangement satisfies them by construction. Locked acts keep
 *     their exact positions throughout.
 *  2. Seed from the most-constrained performers first: unlocked acts are placed
 *     one at a time (acts carrying the busiest performers first), each into the
 *     free slot that currently scores best.
 *  3. Improve by local search: random pairwise swaps and within-bucket moves
 *     that preserve bucket sizes, accepting non-worsening candidates, keeping
 *     the best seen. Time-boxed and/or iteration-capped; seedable for
 *     reproducibility (D-RNG).
 */

import type { ActId } from './ids';
import type { Act, Arrangement, BucketKey, DocShowMode, Performer, Settings } from './model';
import { BUCKET_KEYS } from './model';
import { canonicalBucketSizes, bucketSizes, balanceReport } from './balance';
import { scoreArrangement } from './score';

/** Small, fast, seedable PRNG (mulberry32). */
export const mulberry32 = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export interface SolveOptions {
  readonly seed: number;
  /** Wall-clock budget; also stops after `maxIterations` if provided. */
  readonly timeBoxMs?: number;
  readonly maxIterations?: number;
  /** Stop early after this many iterations without improving the best score —
   *  keeps a synchronous Shuffle press snappy once converged. */
  readonly stallLimit?: number;
  /** "Lock shows" (tickets already sold): every act stays in the show it is
   *  currently in; only order and set placement within that show may change. */
  readonly showsLocked?: boolean;
  /** Single-show documents: all acts go in the early buckets; the late buckets
   *  are sized 0 so nothing can ever be placed there. Defaults to 'both'. */
  readonly showMode?: DocShowMode;
  readonly now?: () => number;
}

export interface SolveResult {
  readonly arrangement: Arrangement;
  readonly iterations: number;
}

interface Slot {
  readonly bucket: BucketKey;
  readonly index: number;
}

/** Bucket sizes the solver will build to: canonical Tier-1 sizes, unless a
 *  locked act sits beyond them — then the current sizes are kept as-is.
 *  With shows locked, each show keeps its current act count and splits it
 *  ceil/floor between its two sets. */
const targetSizes = (
  arrangement: Arrangement,
  acts: readonly Act[],
  showsLocked: boolean,
  showMode: DocShowMode,
): Record<BucketKey, number> => {
  if (showsLocked) {
    const early =
      arrangement.buckets['early/set1'].length + arrangement.buckets['early/set2'].length;
    const late = arrangement.buckets['late/set1'].length + arrangement.buckets['late/set2'].length;
    return {
      'early/set1': Math.ceil(early / 2),
      'early/set2': early - Math.ceil(early / 2),
      'late/set1': Math.ceil(late / 2),
      'late/set2': late - Math.ceil(late / 2),
    };
  }
  const canonical = canonicalBucketSizes(acts.length, showMode);
  const lockedOk = acts.every((a) => {
    if (!a.locked) return true;
    for (const b of BUCKET_KEYS) {
      const i = arrangement.buckets[b].indexOf(a.id);
      if (i !== -1) return i < canonical[b];
    }
    return true; // unplaced locked act — nothing to preserve
  });
  if (lockedOk) return { ...canonical };
  const current = bucketSizes(arrangement);
  return { ...current };
};

export const solve = (
  arrangement: Arrangement,
  acts: readonly Act[],
  performers: readonly Performer[],
  settings: Settings,
  options: SolveOptions,
): SolveResult => {
  const rng = mulberry32(options.seed);
  const now = options.now ?? Date.now;
  const deadline = now() + (options.timeBoxMs ?? settings.solverTimeBoxMs);
  const maxIterations = options.maxIterations ?? Number.POSITIVE_INFINITY;

  const showsLocked = options.showsLocked ?? false;
  const sizes = targetSizes(arrangement, acts, showsLocked, options.showMode ?? 'both');
  const actById = new Map(acts.map((a) => [a.id, a]));

  // each act's announced show (its show in the input arrangement)
  const homeShow = new Map<ActId, 'early' | 'late'>();
  for (const b of BUCKET_KEYS) {
    for (const actId of arrangement.buckets[b]) {
      homeShow.set(actId, b.startsWith('early') ? 'early' : 'late');
    }
  }
  const allowedIn = (actId: ActId, bucket: BucketKey): boolean => {
    if (!showsLocked) return true;
    const home = homeShow.get(actId);
    return home === undefined || bucket.startsWith(home);
  };

  // -- 1. fixed structure: locked acts pinned, everything else cleared --------
  const grid: Record<BucketKey, (ActId | null)[]> = {
    'early/set1': [],
    'early/set2': [],
    'late/set1': [],
    'late/set2': [],
  };
  for (const b of BUCKET_KEYS) {
    grid[b] = Array.from({ length: sizes[b] }, () => null);
  }
  const lockedIds = new Set<ActId>();
  for (const b of BUCKET_KEYS) {
    arrangement.buckets[b].forEach((actId, i) => {
      const act = actById.get(actId);
      if (act?.locked && i < sizes[b]) {
        grid[b][i] = actId;
        lockedIds.add(actId);
      }
    });
  }

  const toArrangement = (): Arrangement => ({
    buckets: {
      'early/set1': grid['early/set1'].filter((x): x is ActId => x !== null),
      'early/set2': grid['early/set2'].filter((x): x is ActId => x !== null),
      'late/set1': grid['late/set1'].filter((x): x is ActId => x !== null),
      'late/set2': grid['late/set2'].filter((x): x is ActId => x !== null),
    },
  });

  // -- 2. seed most-constrained-first ----------------------------------------
  // weight each act by the "busy-ness" of its performers (enrolment count,
  // heavy changes double) so the hardest classes are placed while the board
  // is still empty enough to spread them.
  const actWeight = new Map<ActId, number>();
  for (const p of performers) {
    const w = p.enrolments.length + p.enrolments.filter((e) => e.heavyChange).length;
    if (w <= 1) continue;
    for (const e of p.enrolments) {
      actWeight.set(e.actId, (actWeight.get(e.actId) ?? 0) + w);
    }
  }
  const unplaced = acts
    .filter((a) => !lockedIds.has(a.id))
    .sort((a, b) => (actWeight.get(b.id) ?? 0) - (actWeight.get(a.id) ?? 0));

  const freeSlots = (): Slot[] => {
    const out: Slot[] = [];
    for (const b of BUCKET_KEYS) {
      grid[b].forEach((cell, index) => {
        if (cell === null) out.push({ bucket: b, index });
      });
    }
    return out;
  };

  const evaluate = (): number =>
    scoreArrangement(toArrangement(), acts, performers, settings).total;

  for (const act of unplaced) {
    const slots = freeSlots().filter((s) => allowedIn(act.id, s.bucket));
    let best: Slot | null = null;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const slot of slots) {
      const row = grid[slot.bucket];
      row[slot.index] = act.id;
      const s = evaluate() + rng() * 1e-6; // random tie-break
      row[slot.index] = null;
      if (s < bestScore) {
        bestScore = s;
        best = slot;
      }
    }
    if (best) {
      grid[best.bucket][best.index] = act.id;
    }
  }

  // -- 3. local search --------------------------------------------------------
  // mutable slot list of unlocked positions
  const unlockedSlots: Slot[] = [];
  for (const b of BUCKET_KEYS) {
    grid[b].forEach((cell, index) => {
      if (cell === null || !lockedIds.has(cell)) unlockedSlots.push({ bucket: b, index });
    });
  }

  let currentScore = evaluate();
  let bestArrangement = toArrangement();
  let bestScore = currentScore;
  let iterations = 0;
  let stalled = 0;
  const stallLimit = options.stallLimit ?? 4000;

  const pick = (): Slot | null =>
    unlockedSlots.length === 0
      ? null
      : (unlockedSlots[Math.floor(rng() * unlockedSlots.length)] ?? null);

  while (iterations < maxIterations && stalled < stallLimit && now() < deadline) {
    iterations += 1;
    stalled += 1;
    const s1 = pick();
    const s2 = pick();
    if (!s1 || !s2 || (s1.bucket === s2.bucket && s1.index === s2.index)) continue;
    const row1 = grid[s1.bucket];
    const row2 = grid[s2.bucket];
    const a = row1[s1.index] ?? null;
    const b = row2[s2.index] ?? null;
    if (a === null && b === null) continue;
    // shows locked: a swap may not move either occupant out of its home show
    if (a !== null && !allowedIn(a, s2.bucket)) continue;
    if (b !== null && !allowedIn(b, s1.bucket)) continue;

    // swap (covers cross-bucket swap and within-bucket reorder alike)
    row1[s1.index] = b;
    row2[s2.index] = a;
    const s = evaluate();
    if (s <= currentScore) {
      currentScore = s;
      if (s < bestScore) {
        bestScore = s;
        bestArrangement = toArrangement();
        stalled = 0;
      }
    } else {
      // revert
      row1[s1.index] = a;
      row2[s2.index] = b;
    }
  }

  return { arrangement: bestArrangement, iterations };
};

/** Convenience: does an arrangement satisfy Tier-1 balance? (test helper) */
export const arrangementBalanced = (a: Arrangement): boolean =>
  balanceReport(bucketSizes(a)).balanced;
