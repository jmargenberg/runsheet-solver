import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildImport, defaultPref, findUndecidedPairs } from './performers';
import { parseRoster } from './csv';
import { tokeniseCsv } from '../io/csvText';
import { defaultSettings, type MergeDecision } from './model';
import { pairKey } from './similarity';

const thresholds = defaultSettings().prefThresholds;

const miniRoster = parseRoster(
  [
    ['Class A', 'Class B', 'Class C'],
    ['Amy Aardvark', 'Amy Aardvark', 'Amy Aardvark'],
    ['Beth Bison', 'Beth Bision', 'Cara Cat'],
    ['Dana Dingo', 'Cara Cat', ''],
  ],
  'columns',
);

describe('defaultPref (§4.2 table)', () => {
  it.each([
    [1, 'high'], // moot — no effect for single-class performers
    [2, 'high'],
    [3, 'medium'],
    [4, 'none'],
    [7, 'none'],
  ] as const)('%i classes -> %s', (count, expected) => {
    expect(defaultPref(count, thresholds)).toBe(expected);
  });
});

describe('findUndecidedPairs', () => {
  it('surfaces near-duplicates without a decision', () => {
    const pairs = findUndecidedPairs(miniRoster, []);
    expect(pairs.map((p) => pairKey(p.a, p.b))).toEqual([pairKey('Beth Bison', 'Beth Bision')]);
  });

  it('does not re-ask decided pairs (decisions persist, §8)', () => {
    const decisions: MergeDecision[] = [
      { nameA: 'Beth Bison', nameB: 'Beth Bision', decision: 'merge' },
    ];
    expect(findUndecidedPairs(miniRoster, decisions)).toEqual([]);
  });
});

describe('buildImport', () => {
  it('merges exact-duplicate names into one canonical performer', () => {
    const result = buildImport(miniRoster, [], thresholds);
    const amys = Object.values(result.performers).filter((p) => p.name === 'Amy Aardvark');
    expect(amys).toHaveLength(1);
    expect(amys[0]?.enrolments).toHaveLength(3);
  });

  it('merges a decided pair into one performer with both aliases', () => {
    const decisions: MergeDecision[] = [
      { nameA: 'Beth Bison', nameB: 'Beth Bision', decision: 'merge' },
    ];
    const result = buildImport(miniRoster, decisions, thresholds);
    const beths = Object.values(result.performers).filter((p) =>
      p.aliases.some((a) => a.startsWith('Beth')),
    );
    expect(beths).toHaveLength(1);
    expect(beths[0]?.enrolments).toHaveLength(2);
    expect(new Set(beths[0]?.aliases)).toEqual(new Set(['Beth Bison', 'Beth Bision']));
    // canonical display name is one of the variants
    expect(['Beth Bison', 'Beth Bision']).toContain(beths[0]?.name);
  });

  it('keeps a "separate" pair as two performers', () => {
    const decisions: MergeDecision[] = [
      { nameA: 'Beth Bison', nameB: 'Beth Bision', decision: 'separate' },
    ];
    const result = buildImport(miniRoster, decisions, thresholds);
    const beths = Object.values(result.performers).filter((p) => p.name.startsWith('Beth'));
    expect(beths).toHaveLength(2);
  });

  it('applies default single-show preferences by enrolment count', () => {
    const result = buildImport(miniRoster, [], thresholds);
    const byName = new Map(Object.values(result.performers).map((p) => [p.name, p]));
    expect(byName.get('Amy Aardvark')?.singleShowPref).toBe('medium'); // 3 classes
    expect(byName.get('Cara Cat')?.singleShowPref).toBe('high'); // 2 classes
    expect(byName.get('Dana Dingo')?.singleShowPref).toBe('high'); // 1 class (moot)
    expect(Object.values(result.performers).every((p) => !p.prefOverridden)).toBe(true);
  });

  it('lays out the default arrangement in CSV order across canonical bucket sizes', () => {
    const result = buildImport(miniRoster, [], thresholds);
    const b = result.arrangement.buckets;
    // 3 classes -> sizes {1,1,1,0}
    expect(b['early/set1']).toHaveLength(1);
    expect(b['early/set2']).toHaveLength(1);
    expect(b['late/set1']).toHaveLength(1);
    expect(b['late/set2']).toHaveLength(0);
    const orderedNames = [...b['early/set1'], ...b['early/set2'], ...b['late/set1']].map(
      (id) => result.acts[id]?.name,
    );
    expect(orderedNames).toEqual(['Class A', 'Class B', 'Class C']);
  });
});

describe('reference fixture import', () => {
  const text = readFileSync(
    join(__dirname, '../../docs/reference/2026-august-cherry-poppers-running-order.anon.csv'),
    'utf8',
  );
  const roster = parseRoster(tokeniseCsv(text));

  it('surfaces exactly the four planted near-duplicate pairs for review', () => {
    const pairs = findUndecidedPairs(roster, []);
    const keys = pairs.map((p) => pairKey(p.a, p.b)).sort();
    expect(keys).toEqual(
      [
        pairKey('Lavish Mongoose', 'Lavish Mogoose'),
        pairKey('Noble Osprey', 'Noble Osrey'),
        pairKey('Effervescent Dingo', 'Effervescent Digo'),
        pairKey('Sapphire Hedgehog', 'Sapphire Hegehog'),
      ].sort(),
    );
  });

  it('merging all four pairs yields 193 canonical performers; separating yields 197', () => {
    const pairs = findUndecidedPairs(roster, []);
    const mergeAll: MergeDecision[] = pairs.map((p) => ({
      nameA: p.a,
      nameB: p.b,
      decision: 'merge',
    }));
    const merged = buildImport(roster, mergeAll, thresholds);
    expect(Object.keys(merged.performers)).toHaveLength(193);

    const keepAll: MergeDecision[] = pairs.map((p) => ({
      nameA: p.a,
      nameB: p.b,
      decision: 'separate',
    }));
    const separate = buildImport(roster, keepAll, thresholds);
    expect(Object.keys(separate.performers)).toHaveLength(197);
  });

  it('total enrolments are preserved through the merge', () => {
    const pairs = findUndecidedPairs(roster, []);
    const mergeAll: MergeDecision[] = pairs.map((p) => ({
      nameA: p.a,
      nameB: p.b,
      decision: 'merge',
    }));
    const result = buildImport(roster, mergeAll, thresholds);
    const total = Object.values(result.performers).reduce((n, p) => n + p.enrolments.length, 0);
    expect(total).toBe(274);
  });

  it('the default arrangement is Tier-1 balanced: {6,6,6,6}', () => {
    const result = buildImport(roster, [], thresholds);
    const b = result.arrangement.buckets;
    expect(Object.values(b).map((ids) => ids.length)).toEqual([6, 6, 6, 6]);
  });
});
