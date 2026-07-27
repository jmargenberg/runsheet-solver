import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { actsInOrder, mergeShowsIntoOne, moveAct, positionOf } from './arrangement';
import { asActId } from './ids';
import type { Arrangement } from './model';

const id = (s: string) => asActId(s);

const arr = (
  e1: string[],
  e2: string[] = [],
  l1: string[] = [],
  l2: string[] = [],
): Arrangement => ({
  buckets: {
    'early/set1': e1.map(id),
    'early/set2': e2.map(id),
    'late/set1': l1.map(id),
    'late/set2': l2.map(id),
  },
});

describe('positionOf / actsInOrder', () => {
  it('finds an act across buckets', () => {
    const a = arr(['a', 'b'], ['c'], ['d'], []);
    expect(positionOf(a, id('c'))).toEqual({ bucket: 'early/set2', index: 0 });
    expect(positionOf(a, id('zz'))).toBeNull();
  });

  it('actsInOrder walks buckets in show order', () => {
    const a = arr(['a'], ['b'], ['c'], ['d']);
    expect(actsInOrder(a)).toEqual(['a', 'b', 'c', 'd'].map(id));
  });
});

describe('mergeShowsIntoOne', () => {
  it('appends each late set after the matching early set, order preserved', () => {
    const a = arr(['a', 'b'], ['c'], ['d', 'e'], ['f']);
    const merged = mergeShowsIntoOne(a);
    expect(merged.buckets['early/set1']).toEqual(['a', 'b', 'd', 'e'].map(id));
    expect(merged.buckets['early/set2']).toEqual(['c', 'f'].map(id));
    expect(merged.buckets['late/set1']).toEqual([]);
    expect(merged.buckets['late/set2']).toEqual([]);
  });

  it('is idempotent and handles empty arrangements', () => {
    const a = arr(['a'], [], ['b'], []);
    const once = mergeShowsIntoOne(a);
    expect(mergeShowsIntoOne(once)).toEqual(once);
    const empty = arr([]);
    expect(mergeShowsIntoOne(empty)).toEqual(empty);
  });

  it('preserves the multiset of acts and does not mutate the input', () => {
    const a = arr(['a', 'b'], ['c'], ['d'], ['e', 'f']);
    const before = JSON.parse(JSON.stringify(a)) as Arrangement;
    const merged = mergeShowsIntoOne(a);
    expect(actsInOrder(merged).slice().sort()).toEqual(actsInOrder(a).slice().sort());
    expect(a).toEqual(before);
  });
});

describe('moveAct', () => {
  it('reorders within a bucket', () => {
    const a = arr(['a', 'b', 'c']);
    const next = moveAct(a, id('a'), 'early/set1', 2);
    expect(next.buckets['early/set1']).toEqual(['b', 'c', 'a'].map(id));
  });

  it('moves between buckets at the requested index', () => {
    const a = arr(['a', 'b'], ['c', 'd']);
    const next = moveAct(a, id('a'), 'early/set2', 1);
    expect(next.buckets['early/set1']).toEqual(['b'].map(id));
    expect(next.buckets['early/set2']).toEqual(['c', 'a', 'd'].map(id));
  });

  it('clamps the target index', () => {
    const a = arr(['a'], ['b']);
    const next = moveAct(a, id('a'), 'early/set2', 99);
    expect(next.buckets['early/set2']).toEqual(['b', 'a'].map(id));
    const next2 = moveAct(a, id('a'), 'early/set2', -5);
    expect(next2.buckets['early/set2']).toEqual(['a', 'b'].map(id));
  });

  it('is a no-op for unknown acts and does not mutate the input', () => {
    const a = arr(['a', 'b']);
    const before = JSON.parse(JSON.stringify(a)) as Arrangement;
    expect(moveAct(a, id('zz'), 'late/set1', 0)).toBe(a);
    moveAct(a, id('a'), 'late/set2', 0);
    expect(a).toEqual(before);
  });

  it('property: moves preserve the multiset of acts', () => {
    const bucketArb = fc.constantFrom(
      'early/set1' as const,
      'early/set2' as const,
      'late/set1' as const,
      'late/set2' as const,
    );
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.string({ minLength: 1 }), { minLength: 1, maxLength: 12 }),
        fc.nat(11),
        bucketArb,
        fc.nat(12),
        (names, pickIdx, toBucket, toIndex) => {
          // distribute names across buckets round-robin
          const buckets: Record<string, string[]> = {
            'early/set1': [],
            'early/set2': [],
            'late/set1': [],
            'late/set2': [],
          };
          names.forEach((n, i) => {
            const keys = Object.keys(buckets);
            buckets[keys[i % 4]!]!.push(n);
          });
          const a = arr(
            buckets['early/set1']!,
            buckets['early/set2'],
            buckets['late/set1'],
            buckets['late/set2'],
          );
          const target = names[pickIdx % names.length]!;
          const next = moveAct(a, id(target), toBucket, toIndex);
          expect(actsInOrder(next).slice().sort()).toEqual(names.map(id).slice().sort());
        },
      ),
    );
  });
});
