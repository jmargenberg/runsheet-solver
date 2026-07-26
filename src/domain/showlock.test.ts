import { describe, expect, it } from 'vitest';
import { canPlaceInBucket } from './arrangement';
import { asActId } from './ids';
import type { Arrangement } from './model';

const a = asActId('a');
const b = asActId('b');

const arrangement: Arrangement = {
  buckets: { 'early/set1': [a], 'early/set2': [], 'late/set1': [b], 'late/set2': [] },
};

describe('canPlaceInBucket (Lock shows drag guard)', () => {
  it('anything goes when shows are not locked', () => {
    expect(canPlaceInBucket(arrangement, a, 'late/set2', false)).toBe(true);
  });

  it('locked: an act may move within its show but not across', () => {
    expect(canPlaceInBucket(arrangement, a, 'early/set2', true)).toBe(true);
    expect(canPlaceInBucket(arrangement, a, 'early/set1', true)).toBe(true);
    expect(canPlaceInBucket(arrangement, a, 'late/set1', true)).toBe(false);
    expect(canPlaceInBucket(arrangement, b, 'early/set1', true)).toBe(false);
    expect(canPlaceInBucket(arrangement, b, 'late/set2', true)).toBe(true);
  });

  it('unplaced acts are unconstrained', () => {
    expect(canPlaceInBucket(arrangement, asActId('zz'), 'late/set1', true)).toBe(true);
  });
});
