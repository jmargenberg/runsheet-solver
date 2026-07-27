import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { arrangementBalanced, mulberry32, solve } from './solver';
import { scoreArrangement } from './score';
import { computeAdjacency } from './adjacency';
import { actsInOrder, mergeShowsIntoOne, moveAct, positionOf } from './arrangement';
import { defaultSettings } from './model';
import type { Act, Arrangement, ClassConstraint, Performer } from './model';
import { asActId, asPerformerId } from './ids';
import { loadReferenceImport } from './testing/fixture';
import { bucketShow } from './model';

const settings = defaultSettings();
const OPTS = { seed: 42, maxIterations: 1500, timeBoxMs: 60_000 };

const { result } = loadReferenceImport();
const refActs = Object.values(result.acts);
const refPerformers = Object.values(result.performers);

describe('mulberry32', () => {
  it('is deterministic per seed', () => {
    const a = mulberry32(7);
    const b = mulberry32(7);
    const c = mulberry32(8);
    const seqA = [a(), a(), a()];
    const seqB = [b(), b(), b()];
    const seqC = [c(), c(), c()];
    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
  });
});

describe('solve on the reference fixture', () => {
  const solved = solve(result.arrangement, refActs, refPerformers, settings, OPTS);

  it('keeps every act placed exactly once', () => {
    const ids = actsInOrder(solved.arrangement);
    expect(ids).toHaveLength(refActs.length);
    expect(new Set(ids).size).toBe(refActs.length);
  });

  it('satisfies Tier-1 balance', () => {
    expect(arrangementBalanced(solved.arrangement)).toBe(true);
  });

  it('eliminates the three hard conflicts (they are all fixable)', () => {
    const report = computeAdjacency(solved.arrangement, refPerformers);
    expect(report.conflicts).toHaveLength(0);
  });

  it('never worsens the score', () => {
    const before = scoreArrangement(result.arrangement, refActs, refPerformers, settings).total;
    const after = scoreArrangement(solved.arrangement, refActs, refPerformers, settings).total;
    expect(after).toBeLessThanOrEqual(before);
  });

  it('is deterministic for a fixed seed and explores with different seeds', () => {
    const again = solve(result.arrangement, refActs, refPerformers, settings, OPTS);
    expect(again.arrangement).toEqual(solved.arrangement);
    const other = solve(result.arrangement, refActs, refPerformers, settings, {
      ...OPTS,
      seed: 43,
    });
    expect(other.arrangement).not.toEqual(solved.arrangement);
  });

  it('respects locked acts exactly', () => {
    // lock Dirty Jazz at its current spot (late/set1 #0)
    const locked = refActs.map((a) => (a.name === 'Dirty Jazz' ? { ...a, locked: true } : a));
    const lockedId = locked.find((a) => a.locked)?.id;
    const before = positionOf(result.arrangement, lockedId ?? asActId(''));
    const out = solve(result.arrangement, locked, refPerformers, settings, OPTS);
    const after = positionOf(out.arrangement, lockedId ?? asActId(''));
    expect(after).toEqual(before);
    expect(arrangementBalanced(out.arrangement)).toBe(true);
  });

  it('honours a critical must-be-in-show constraint', () => {
    const constraint: ClassConstraint = {
      type: 'mustBeInShow',
      show: 'late',
      priority: 'critical',
    };
    const acts = refActs.map((a) =>
      a.name === 'Burlesque Boas' ? { ...a, constraints: [constraint] } : a,
    );
    const target = acts.find((a) => a.constraints.length > 0)?.id;
    const out = solve(result.arrangement, acts, refPerformers, settings, OPTS);
    const pos = positionOf(out.arrangement, target ?? asActId(''));
    expect(pos).not.toBeNull();
    expect(bucketShow(pos?.bucket ?? 'early/set1')).toBe('late');
  });
});

describe('solve with shows locked (tickets already sold)', () => {
  const showOf = (arrangement: Arrangement, actId: string): 'early' | 'late' | null => {
    for (const b of ['early/set1', 'early/set2', 'late/set1', 'late/set2'] as const) {
      if (arrangement.buckets[b].some((id) => id === actId)) {
        return b.startsWith('early') ? 'early' : 'late';
      }
    }
    return null;
  };

  const solved = solve(result.arrangement, refActs, refPerformers, settings, {
    ...OPTS,
    showsLocked: true,
  });

  it('keeps every act in its announced show', () => {
    for (const act of refActs) {
      expect(showOf(solved.arrangement, act.id)).toBe(showOf(result.arrangement, act.id));
    }
  });

  it('still fixes all three hard conflicts (they are within-show fixable)', () => {
    const report = computeAdjacency(solved.arrangement, refPerformers);
    expect(report.conflicts).toHaveLength(0);
  });

  it('keeps every act placed exactly once and per-show sets balanced', () => {
    const ids = actsInOrder(solved.arrangement);
    expect(ids).toHaveLength(refActs.length);
    expect(new Set(ids).size).toBe(refActs.length);
    expect(arrangementBalanced(solved.arrangement)).toBe(true);
  });

  it('holds even when the shows are deliberately uneven (13/11)', () => {
    // move one late act into the early show, then lock shows: 13/11 must persist
    const lateActId = result.arrangement.buckets['late/set1'][5];
    const uneven = moveAct(result.arrangement, lateActId ?? asActId(''), 'early/set2', 0);
    const out = solve(uneven, refActs, refPerformers, settings, {
      ...OPTS,
      showsLocked: true,
    });
    const earlyCount =
      out.arrangement.buckets['early/set1'].length + out.arrangement.buckets['early/set2'].length;
    expect(earlyCount).toBe(13);
    for (const act of refActs) {
      expect(showOf(out.arrangement, act.id)).toBe(showOf(uneven, act.id));
    }
    expect(actsInOrder(out.arrangement)).toHaveLength(refActs.length);
  });
});

describe('solve in single-show mode', () => {
  const merged = mergeShowsIntoOne(result.arrangement);
  const solved = solve(merged, refActs, refPerformers, settings, {
    ...OPTS,
    showMode: 'single',
  });

  it('keeps the late buckets empty', () => {
    expect(solved.arrangement.buckets['late/set1']).toEqual([]);
    expect(solved.arrangement.buckets['late/set2']).toEqual([]);
  });

  it('places every act exactly once, split ceil/floor across the two sets', () => {
    const ids = actsInOrder(solved.arrangement);
    expect(ids).toHaveLength(refActs.length);
    expect(new Set(ids).size).toBe(refActs.length);
    const s1 = solved.arrangement.buckets['early/set1'].length;
    const s2 = solved.arrangement.buckets['early/set2'].length;
    expect(s1).toBe(Math.ceil(refActs.length / 2));
    expect(s2).toBe(refActs.length - s1);
  });

  it('never worsens the score', () => {
    const before = scoreArrangement(merged, refActs, refPerformers, settings).total;
    const after = scoreArrangement(solved.arrangement, refActs, refPerformers, settings).total;
    expect(after).toBeLessThanOrEqual(before);
  });

  it('respects a position-locked act and still leaves the late buckets empty', () => {
    const lockedId = merged.buckets['early/set1'][0];
    const locked = refActs.map((a) => (a.id === lockedId ? { ...a, locked: true } : a));
    const out = solve(merged, locked, refPerformers, settings, { ...OPTS, showMode: 'single' });
    expect(positionOf(out.arrangement, lockedId ?? asActId(''))).toEqual({
      bucket: 'early/set1',
      index: 0,
    });
    expect(out.arrangement.buckets['late/set1']).toEqual([]);
    expect(out.arrangement.buckets['late/set2']).toEqual([]);
  });
});

describe('solver property: Tier 1 is invariant', () => {
  it('never returns an unbalanced or incomplete arrangement (random small casts)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 4, max: 12 }), // acts
        fc.integer({ min: 0, max: 2 ** 31 - 1 }), // seed
        fc.array(fc.tuple(fc.nat(11), fc.nat(11), fc.nat(11)), { maxLength: 20 }), // perf enrolments
        (nActs, seed, enrolTriples) => {
          const acts: Act[] = Array.from({ length: nActs }, (_, i) => ({
            id: asActId(`act-${i}`),
            name: `Act ${i}`,
            locked: false,
            constraints: [],
          }));
          const performers: Performer[] = enrolTriples.map((t, i) => {
            const ids = [...new Set(t.map((x) => x % nActs))];
            return {
              id: asPerformerId(`p-${i}`),
              name: `P${i}`,
              aliases: [],
              enrolments: ids.map((x) => ({
                actId: asActId(`act-${x}`),
                heavyChange: false,
              })),
              singleShowPref: 'high' as const,
              prefOverridden: false,
            };
          });
          // start from everything dumped in one bucket (worst case input)
          const start: Arrangement = {
            buckets: {
              'early/set1': acts.map((a) => a.id),
              'early/set2': [],
              'late/set1': [],
              'late/set2': [],
            },
          };
          const out = solve(start, acts, performers, settings, {
            seed,
            maxIterations: 60,
            timeBoxMs: 60_000,
          });
          const ids = actsInOrder(out.arrangement);
          expect(ids).toHaveLength(nActs);
          expect(new Set(ids).size).toBe(nActs);
          expect(arrangementBalanced(out.arrangement)).toBe(true);
        },
      ),
      { numRuns: 25 },
    );
  });
});
