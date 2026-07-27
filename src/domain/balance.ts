import type { Arrangement, BucketKey, DocShowMode } from './model';
import { BUCKET_KEYS } from './model';

/** Tier 1 balance (spec §3): shows split ceil/floor of N; each show's sets split
 *  ceil/floor of that show's count. Either side may take the larger half, so the
 *  invariant is simply "difference of at most one" at each level.
 *  In single-show mode the show-vs-show and late-set levels are vacuous (late
 *  buckets are empty by invariant), so only the early sets are compared. */

export interface BucketSizes {
  readonly 'early/set1': number;
  readonly 'early/set2': number;
  readonly 'late/set1': number;
  readonly 'late/set2': number;
}

export const bucketSizes = (a: Arrangement): BucketSizes => ({
  'early/set1': a.buckets['early/set1'].length,
  'early/set2': a.buckets['early/set2'].length,
  'late/set1': a.buckets['late/set1'].length,
  'late/set2': a.buckets['late/set2'].length,
});

export interface BalanceReport {
  readonly showsBalanced: boolean;
  readonly earlySetsBalanced: boolean;
  readonly lateSetsBalanced: boolean;
  readonly balanced: boolean;
  readonly earlyTotal: number;
  readonly lateTotal: number;
}

export const balanceReport = (sizes: BucketSizes, mode: DocShowMode = 'both'): BalanceReport => {
  const earlyTotal = sizes['early/set1'] + sizes['early/set2'];
  const lateTotal = sizes['late/set1'] + sizes['late/set2'];
  const single = mode === 'single';
  // single mode: cross-show and late-set comparisons are vacuously satisfied
  const showsBalanced = single || Math.abs(earlyTotal - lateTotal) <= 1;
  const earlySetsBalanced = Math.abs(sizes['early/set1'] - sizes['early/set2']) <= 1;
  const lateSetsBalanced = single || Math.abs(sizes['late/set1'] - sizes['late/set2']) <= 1;
  return {
    showsBalanced,
    earlySetsBalanced,
    lateSetsBalanced,
    balanced: showsBalanced && earlySetsBalanced && lateSetsBalanced,
    earlyTotal,
    lateTotal,
  };
};

export const isBalanced = (a: Arrangement): boolean => balanceReport(bucketSizes(a)).balanced;

/** Whether a specific bucket participates in a balance violation, for warning UI. */
export const bucketWarnings = (
  sizes: BucketSizes,
  mode: DocShowMode = 'both',
): Readonly<Record<BucketKey, boolean>> => {
  const r = balanceReport(sizes, mode);
  return {
    'early/set1': !r.showsBalanced || !r.earlySetsBalanced,
    'early/set2': !r.showsBalanced || !r.earlySetsBalanced,
    'late/set1': !r.showsBalanced || !r.lateSetsBalanced,
    'late/set2': !r.showsBalanced || !r.lateSetsBalanced,
  };
};

/** Canonical legal bucket sizes for N acts: shows split ceil/floor, the larger show's
 *  sets split ceil/floor of it, etc. One valid choice among the symmetric options —
 *  used by the solver as its structural invariant and by import for the default layout. */
export const canonicalBucketSizes = (n: number, mode: DocShowMode = 'both'): BucketSizes => {
  const early = mode === 'single' ? n : Math.ceil(n / 2);
  const late = n - early;
  return {
    'early/set1': Math.ceil(early / 2),
    'early/set2': early - Math.ceil(early / 2),
    'late/set1': Math.ceil(late / 2),
    'late/set2': late - Math.ceil(late / 2),
  };
};

/** The multiset of bucket sizes for N acts, e.g. N=25 -> {7,6,6,6} (spec worked example). */
export const legalSizeMultiset = (n: number): number[] => {
  const s = canonicalBucketSizes(n);
  return BUCKET_KEYS.map((k) => s[k]).sort((a, b) => b - a);
};
