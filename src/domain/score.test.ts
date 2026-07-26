import { describe, expect, it } from 'vitest';
import { scoreArrangement, spacingPenalty, isCompleteArrangement } from './score';
import { computeAdjacency } from './adjacency';
import { moveAct } from './arrangement';
import { defaultSettings, prefWeight } from './model';
import { loadReferenceImport } from './testing/fixture';
import { asActId, asPerformerId } from './ids';
import type { Arrangement, Performer } from './model';

const { result } = loadReferenceImport();
const acts = Object.values(result.acts);
const performers = Object.values(result.performers);
const settings = defaultSettings();

describe('scoreArrangement on the reference fixture', () => {
  const breakdown = scoreArrangement(result.arrangement, acts, performers, settings);

  it('counts the three real hard conflicts', () => {
    expect(breakdown.consecutive).toBe(3);
  });

  it('has no heavy-tight or constraint terms on a fresh import', () => {
    expect(breakdown.heavyTight).toBe(0);
    expect(breakdown.constraintViolations).toEqual({ critical: 0, medium: 0, low: 0 });
  });

  it('twoShow equals the pref-weighted count of split performers (heatmap agreement)', () => {
    const report = computeAdjacency(result.arrangement, performers);
    const expected = performers
      .filter((p) => report.heats.get(p.id)?.multiShow)
      .reduce((sum, p) => sum + prefWeight(p.singleShowPref), 0);
    expect(breakdown.twoShow).toBeCloseTo(expected, 10);
  });

  it('total is exactly the weighted sum of its parts', () => {
    const w = settings.weights;
    const expected =
      w.consecutive * breakdown.consecutive +
      w.heavyTight * breakdown.heavyTight +
      w.spacing * breakdown.spacing +
      w.twoShow * breakdown.twoShow;
    expect(breakdown.total).toBeCloseTo(expected, 10);
  });

  it('a no-op move leaves the score unchanged', () => {
    const same = moveAct(
      result.arrangement,
      result.arrangement.buckets['late/set1'][2] ?? asActId(''),
      'late/set1',
      2,
    );
    expect(scoreArrangement(same, acts, performers, settings).total).toBeCloseTo(
      breakdown.total,
      10,
    );
  });

  it('an adjacency costs strictly more than a separated pair (synthetic)', () => {
    const w = asActId('w');
    const x = asActId('x');
    const y = asActId('y');
    const z = asActId('z');
    const mkActs = [w, x, y, z].map((id) => ({
      id,
      name: String(id),
      locked: false,
      constraints: [],
    }));
    const shared: Performer = {
      id: asPerformerId('s'),
      name: 'Shared',
      aliases: [],
      enrolments: [
        { actId: w, heavyChange: false },
        { actId: x, heavyChange: false },
      ],
      singleShowPref: 'none',
      prefOverridden: false,
    };
    const adjacent: Arrangement = {
      buckets: { 'early/set1': [w, x, y, z], 'early/set2': [], 'late/set1': [], 'late/set2': [] },
    };
    const separated: Arrangement = {
      buckets: { 'early/set1': [w, y, z, x], 'early/set2': [], 'late/set1': [], 'late/set2': [] },
    };
    const sAdj = scoreArrangement(adjacent, mkActs, [shared], settings);
    const sSep = scoreArrangement(separated, mkActs, [shared], settings);
    expect(sAdj.consecutive).toBe(1);
    expect(sSep.consecutive).toBe(0);
    expect(sAdj.total).toBeGreaterThan(sSep.total);
  });
});

describe('spacingPenalty', () => {
  const mk = (buckets: Partial<Record<keyof Arrangement['buckets'], string[]>>): Arrangement => ({
    buckets: {
      'early/set1': (buckets['early/set1'] ?? []).map(asActId),
      'early/set2': (buckets['early/set2'] ?? []).map(asActId),
      'late/set1': (buckets['late/set1'] ?? []).map(asActId),
      'late/set2': (buckets['late/set2'] ?? []).map(asActId),
    },
  });
  const performer = (actIds: string[]): Performer => ({
    id: asPerformerId('p'),
    name: 'P',
    aliases: [],
    enrolments: actIds.map((a) => ({ actId: asActId(a), heavyChange: false })),
    singleShowPref: 'none',
    prefOverridden: false,
  });

  it('adjacent acts cost more than spread acts', () => {
    const tight = mk({ 'early/set1': ['x', 'y', 'z', 'w'] });
    const p = performer(['x', 'y']); // adjacent: d=1
    const spread = performer(['x', 'w']); // d=3
    expect(spacingPenalty(tight, p, 2)).toBeGreaterThan(spacingPenalty(tight, spread, 2));
  });

  it('a set boundary counts as extra slots (default 2)', () => {
    const arr = mk({ 'early/set1': ['x', 'y'], 'early/set2': ['z'] });
    const acrossBoundary = performer(['y', 'z']); // d = 1 (to end) + 2 (boundary) ... = 3
    expect(spacingPenalty(arr, acrossBoundary, 2)).toBeCloseTo(1 / 3, 10);
    // cross-show pairs cost nothing
    const arr2 = mk({ 'early/set1': ['x'], 'late/set1': ['y'] });
    expect(spacingPenalty(arr2, performer(['x', 'y']), 2)).toBe(0);
  });
});

describe('isCompleteArrangement', () => {
  it('accepts the fixture and rejects a dropped act', () => {
    expect(isCompleteArrangement(result.arrangement, acts)).toBe(true);
    const broken: Arrangement = {
      buckets: { ...result.arrangement.buckets, 'early/set1': [] },
    };
    expect(isCompleteArrangement(broken, acts)).toBe(false);
  });
});
