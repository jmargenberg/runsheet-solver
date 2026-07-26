import { describe, expect, it } from 'vitest';
import { COMFORTABLE, actHeatLevel, computeAdjacency, heatLevel } from './adjacency';
import { ANON, loadReferenceImport } from './testing/fixture';
import { asActId, asPerformerId } from './ids';
import type { Arrangement, Performer } from './model';

const { result, actIdByName, performerByName } = loadReferenceImport();
const performers = Object.values(result.performers);
const report = computeAdjacency(result.arrangement, performers);

const conflictActNames = report.conflicts.map((c) => {
  const nameOf = (id: string) => Object.values(result.acts).find((a) => a.id === id)?.name ?? '?';
  return `${nameOf(c.a)} -> ${nameOf(c.b)}`;
});

describe('§13 reference fixtures', () => {
  it('flags exactly the three late-show adjacencies — the early show is clean', () => {
    expect([...conflictActNames].sort()).toEqual(
      [
        'Dirty Jazz -> Fan Dance Open',
        'Comic Strippers -> Femme Fatale Flow',
        'Boudoir Burlesque -> Hot But Lazy',
      ].sort(),
    );
  });

  it('attributes each conflict to the right performer', () => {
    const nameOf = (id: string) => Object.values(result.acts).find((a) => a.id === id)?.name ?? '?';
    const byPerformer = new Map(
      report.conflicts.map((c) => [
        performers.find((p) => p.id === c.performerId)?.name,
        `${nameOf(c.a)} -> ${nameOf(c.b)}`,
      ]),
    );
    expect(byPerformer.get(ANON.siennaCurnow)).toBe('Dirty Jazz -> Fan Dance Open');
    expect(byPerformer.get(ANON.nicoleMesic)).toBe('Comic Strippers -> Femme Fatale Flow');
    expect(byPerformer.get(ANON.jazMorice)).toBe('Boudoir Burlesque -> Hot But Lazy');
  });

  it('a set boundary is a sufficient break, not a conflict', () => {
    // Femme Dommes closes early set 1; Hot But Lazy: Chair opens early set 2.
    // Performers in both (e.g. the real Megan Ariss) must NOT be flagged.
    const femmeDommes = actIdByName.get('Femme Dommes');
    const hotChair = actIdByName.get('Hot But Lazy: Chair');
    const inBoth = performers.filter(
      (p) =>
        p.enrolments.some((e) => e.actId === femmeDommes) &&
        p.enrolments.some((e) => e.actId === hotChair),
    );
    expect(inBoth.length).toBeGreaterThan(0); // the fixture really exercises this
    for (const p of inBoth) {
      expect(report.conflicts.some((c) => c.performerId === p.id)).toBe(false);
    }
  });

  it('histogram: exactly three performers at gap 0', () => {
    expect(report.histogram.g0).toBe(3);
    const counted =
      report.histogram.g0 + report.histogram.g1 + report.histogram.g2 + report.histogram.g3plus;
    expect(counted).toBe(performers.filter((p) => p.enrolments.length >= 2).length);
  });

  it('multi-show performers are detected (e.g. the real Kayla Hartland)', () => {
    const kayla = performerByName.get(ANON.kaylaHartland);
    expect(kayla).toBeDefined();
    expect(report.heats.get(kayla?.id ?? asPerformerId(''))?.multiShow).toBe(true);
    expect([...report.heats.values()].filter((h) => h.multiShow).length).toBeGreaterThan(3);
  });

  it('per-act gaps power the chip badges: Silken Peacock shows 0 in both acts', () => {
    const p = performerByName.get(ANON.siennaCurnow);
    const heat = report.heats.get(p?.id ?? asPerformerId(''));
    expect(heat?.perAct.get(actIdByName.get('Dirty Jazz') ?? asActId(''))).toBe(0);
    expect(heat?.perAct.get(actIdByName.get('Fan Dance Open') ?? asActId(''))).toBe(0);
    expect(heat?.tightest).toBe(0);
  });

  it('acts in a conflict aggregate to alarm-level class heat', () => {
    expect(actHeatLevel(actIdByName.get('Dirty Jazz') ?? asActId(''), performers, report)).toBe(
      'alarm',
    );
    expect(actHeatLevel(actIdByName.get('Fundamentals') ?? asActId(''), performers, report)).toBe(
      'neutral',
    );
  });
});

describe('heatLevel', () => {
  it('maps gaps to levels, with heavy changes intensified (§4.3)', () => {
    expect(heatLevel(0, false)).toBe('alarm');
    expect(heatLevel(1, true)).toBe('alarm'); // heavy change at gap 1 = max alarm
    expect(heatLevel(1, false)).toBe('gap1');
    expect(heatLevel(2, false)).toBe('gap2');
    expect(heatLevel(3, false)).toBe('gap3');
    expect(heatLevel(4, false)).toBe('neutral');
    expect(heatLevel(COMFORTABLE, false)).toBe('neutral');
  });
});

describe('heavy-change tightness', () => {
  it('a heavy change at gap 1 sets heavyTight', () => {
    const a1 = asActId('a1');
    const a2 = asActId('a2');
    const a3 = asActId('a3');
    const p: Performer = {
      id: asPerformerId('p1'),
      name: 'Heavy Hitter',
      aliases: ['Heavy Hitter'],
      enrolments: [
        { actId: a1, heavyChange: true },
        { actId: a3, heavyChange: false },
      ],
      singleShowPref: 'high',
      prefOverridden: false,
    };
    const arrangement: Arrangement = {
      buckets: {
        'early/set1': [a1, a2, a3],
        'early/set2': [],
        'late/set1': [],
        'late/set2': [],
      },
    };
    const r = computeAdjacency(arrangement, [p]);
    expect(r.heats.get(p.id)?.tightest).toBe(1);
    expect(r.heats.get(p.id)?.heavyTight).toBe(true);
    expect(r.conflicts).toHaveLength(0); // not a hard conflict, a soft alarm
  });
});
