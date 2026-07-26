import { describe, expect, it } from 'vitest';
import { computeAnalytics } from './analytics';
import { computeAdjacency } from './adjacency';
import { loadReferenceImport } from './testing/fixture';
import type { ClassConstraint } from './model';

const { result } = loadReferenceImport();
const acts = Object.values(result.acts);
const performers = Object.values(result.performers);

describe('computeAnalytics on the reference fixture', () => {
  const analytics = computeAnalytics(result.arrangement, acts, performers);

  it('bucket load matches the arrangement and cast sizes', () => {
    for (const bucket of ['early/set1', 'early/set2', 'late/set1', 'late/set2'] as const) {
      expect(analytics.load[bucket].acts).toBe(6);
      expect(analytics.load[bucket].performers).toBeGreaterThan(30);
    }
    const totalActs = Object.values(analytics.load).reduce((n, l) => n + l.acts, 0);
    expect(totalActs).toBe(24);
  });

  it('adherence counts split performers against their preference tiers', () => {
    const report = computeAdjacency(result.arrangement, performers);
    const highs = performers.filter((p) => p.enrolments.length >= 2 && p.singleShowPref === 'high');
    expect(analytics.adherence.high.total).toBe(highs.length);
    const keptHighs = highs.filter((p) => !report.heats.get(p.id)?.multiShow);
    expect(analytics.adherence.high.kept).toBe(keptHighs.length);
    expect(analytics.adherence.high.kept).toBeLessThanOrEqual(analytics.adherence.high.total);
  });

  it('no rules and no heavy changes on a fresh import', () => {
    expect(analytics.rules.critical).toEqual({ met: 0, violated: 0 });
    expect(analytics.heavy).toEqual({ tight: 0, total: 0 });
  });

  it('rules bucket into met vs violated by priority', () => {
    const violated: ClassConstraint = { type: 'mustBeInShow', show: 'late', priority: 'medium' };
    const met: ClassConstraint = { type: 'mustBeInShow', show: 'early', priority: 'medium' };
    const actsWithRules = acts.map((a, i) =>
      i === 0 ? { ...a, constraints: [violated, met] } : a,
    );
    // act 0 (Burlesque Boas) is in the early show: one met, one violated
    const a = computeAnalytics(result.arrangement, actsWithRules, performers);
    expect(a.rules.medium).toEqual({ met: 1, violated: 1 });
  });

  it('heavy-change health counts tight heavy appearances', () => {
    // make Silken Peacock's Dirty Jazz appearance heavy — it sits at gap 0
    const heavyPerformers = performers.map((p) =>
      p.name === 'Silken Peacock'
        ? {
            ...p,
            enrolments: p.enrolments.map((e, i) => (i === 0 ? { ...e, heavyChange: true } : e)),
          }
        : p,
    );
    const a = computeAnalytics(result.arrangement, acts, heavyPerformers);
    expect(a.heavy.total).toBe(1);
    expect(a.heavy.tight).toBe(1);
  });
});
