/** Pure arrangement operations: move/reorder acts across the four buckets. */

import type { ActId } from './ids';
import type { Arrangement, BucketKey } from './model';
import { BUCKET_KEYS } from './model';

export interface ActPosition {
  readonly bucket: BucketKey;
  readonly index: number;
}

/** With "Lock shows" on, an act may only be placed in buckets of the show it is
 *  currently in (its announced show). Used to hard-block cross-show drags. */
export const canPlaceInBucket = (
  a: Arrangement,
  actId: ActId,
  bucket: BucketKey,
  showsLocked: boolean,
): boolean => {
  if (!showsLocked) return true;
  const pos = positionOf(a, actId);
  if (!pos) return true;
  const show = pos.bucket.startsWith('early') ? 'early' : 'late';
  return bucket.startsWith(show);
};

/** Collapse both shows into one: per set, early acts first, then late acts
 *  appended after them, relative order preserved. Late buckets end up empty.
 *  Idempotent — reapplying to an already-single arrangement changes nothing. */
export const mergeShowsIntoOne = (a: Arrangement): Arrangement => ({
  buckets: {
    'early/set1': [...a.buckets['early/set1'], ...a.buckets['late/set1']],
    'early/set2': [...a.buckets['early/set2'], ...a.buckets['late/set2']],
    'late/set1': [],
    'late/set2': [],
  },
});

export const positionOf = (a: Arrangement, actId: ActId): ActPosition | null => {
  for (const bucket of BUCKET_KEYS) {
    const index = a.buckets[bucket].indexOf(actId);
    if (index !== -1) return { bucket, index };
  }
  return null;
};

/** All acts in running order: early set 1 → early set 2 → late set 1 → late set 2. */
export const actsInOrder = (a: Arrangement): ActId[] =>
  BUCKET_KEYS.flatMap((b) => [...a.buckets[b]]);

/** Move an act to `toBucket` at `toIndex` (clamped). Unknown act -> unchanged.
 *  The index is interpreted against the target bucket *after* removal, which is
 *  what a drag-and-drop drop position means. */
export const moveAct = (
  a: Arrangement,
  actId: ActId,
  toBucket: BucketKey,
  toIndex: number,
): Arrangement => {
  const from = positionOf(a, actId);
  if (!from) return a;

  const buckets = { ...a.buckets };
  const source = [...buckets[from.bucket]];
  source.splice(from.index, 1);
  buckets[from.bucket] = source;

  const target = from.bucket === toBucket ? source : [...buckets[toBucket]];
  const clamped = Math.max(0, Math.min(toIndex, target.length));
  target.splice(clamped, 0, actId);
  buckets[toBucket] = target;

  return { buckets };
};
