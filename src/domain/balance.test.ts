import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  balanceReport,
  bucketWarnings,
  canonicalBucketSizes,
  legalSizeMultiset,
  type BucketSizes,
} from './balance';

const sizes = (a: number, b: number, c: number, d: number): BucketSizes => ({
  'early/set1': a,
  'early/set2': b,
  'late/set1': c,
  'late/set2': d,
});

describe('canonicalBucketSizes', () => {
  it('matches the spec worked example: N=25 -> {7,6,6,6}', () => {
    expect(legalSizeMultiset(25)).toEqual([7, 6, 6, 6]);
    const s = canonicalBucketSizes(25);
    expect(s['early/set1'] + s['early/set2']).toBe(13);
    expect(s['late/set1'] + s['late/set2']).toBe(12);
  });

  it.each([
    [22, [6, 6, 5, 5]],
    [23, [6, 6, 6, 5]],
    [24, [6, 6, 6, 6]],
    [25, [7, 6, 6, 6]],
    [26, [7, 7, 6, 6]],
    [27, [7, 7, 7, 6]],
    [28, [7, 7, 7, 7]],
  ])('N=%i -> %j', (n, expected) => {
    expect(legalSizeMultiset(n)).toEqual(expected);
  });

  it('always sums to N and each level differs by at most one (property)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 200 }), (n) => {
        const s = canonicalBucketSizes(n);
        const total = s['early/set1'] + s['early/set2'] + s['late/set1'] + s['late/set2'];
        expect(total).toBe(n);
        expect(balanceReport(s).balanced).toBe(true);
      }),
    );
  });
});

describe('balanceReport', () => {
  it('accepts the reference layout (6,6,6,6)', () => {
    expect(balanceReport(sizes(6, 6, 6, 6)).balanced).toBe(true);
  });

  it('accepts either show taking the larger half', () => {
    expect(balanceReport(sizes(6, 6, 7, 6)).balanced).toBe(true);
    expect(balanceReport(sizes(7, 6, 6, 6)).balanced).toBe(true);
  });

  it('rejects an uneven show split', () => {
    const r = balanceReport(sizes(7, 7, 6, 5));
    expect(r.showsBalanced).toBe(false);
    expect(r.balanced).toBe(false);
  });

  it('rejects an uneven set split within a show', () => {
    const r = balanceReport(sizes(8, 5, 6, 7));
    expect(r.earlySetsBalanced).toBe(false);
    expect(r.lateSetsBalanced).toBe(true);
    expect(r.balanced).toBe(false);
  });
});

describe('single-show mode', () => {
  it('canonicalBucketSizes puts everything in the early sets', () => {
    expect(canonicalBucketSizes(25, 'single')).toEqual(sizes(13, 12, 0, 0));
    expect(canonicalBucketSizes(0, 'single')).toEqual(sizes(0, 0, 0, 0));
  });

  it('balanceReport only compares the early sets', () => {
    // a full single-show board is wildly "uneven" by two-show rules
    expect(balanceReport(sizes(12, 12, 0, 0)).balanced).toBe(false);
    expect(balanceReport(sizes(12, 12, 0, 0), 'single').balanced).toBe(true);
    expect(balanceReport(sizes(14, 10, 0, 0), 'single').balanced).toBe(false);
  });

  it('bucketWarnings never flags the (empty) late buckets', () => {
    const ok = bucketWarnings(sizes(12, 12, 0, 0), 'single');
    expect(Object.values(ok).some(Boolean)).toBe(false);
    const uneven = bucketWarnings(sizes(14, 10, 0, 0), 'single');
    expect(uneven['early/set1']).toBe(true);
    expect(uneven['early/set2']).toBe(true);
    expect(uneven['late/set1']).toBe(false);
    expect(uneven['late/set2']).toBe(false);
  });
});

describe('bucketWarnings', () => {
  it('flags only the show whose sets are uneven', () => {
    const w = bucketWarnings(sizes(8, 5, 6, 7));
    expect(w['early/set1']).toBe(true);
    expect(w['early/set2']).toBe(true);
    expect(w['late/set1']).toBe(false);
    expect(w['late/set2']).toBe(false);
  });

  it('flags all buckets when the show totals are uneven', () => {
    const w = bucketWarnings(sizes(7, 7, 6, 5));
    expect(Object.values(w).every(Boolean)).toBe(true);
  });
});
