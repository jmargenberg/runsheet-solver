/** Aggregate arrangement analytics (spec §6.4). Pure; built on the same
 *  adjacency report as the heatmap and score. */

import type { Act, Arrangement, BucketKey, Performer, Priority } from './model';
import { BUCKET_KEYS } from './model';
import { computeAdjacency, type AdjacencyReport } from './adjacency';
import { evaluateConstraints } from './constraints';

export interface Analytics {
  /** Of performers with 2+ acts and a given single-show preference, how many
   *  actually sit within one show. */
  readonly adherence: {
    readonly high: { kept: number; total: number };
    readonly medium: { kept: number; total: number };
  };
  /** Act count and unique performer headcount per bucket (Tier-1 visibility). */
  readonly load: Readonly<Record<BucketKey, { acts: number; performers: number }>>;
  /** Organiser-defined rules met vs violated, by priority. */
  readonly rules: Readonly<Record<Priority, { met: number; violated: number }>>;
  /** Heavy-change appearances below gap 2 vs all heavy-change appearances. */
  readonly heavy: { tight: number; total: number };
}

export const computeAnalytics = (
  arrangement: Arrangement,
  acts: readonly Act[],
  performers: readonly Performer[],
  precomputedReport?: AdjacencyReport,
): Analytics => {
  const report = precomputedReport ?? computeAdjacency(arrangement, performers);

  const adherence = {
    high: { kept: 0, total: 0 },
    medium: { kept: 0, total: 0 },
  };
  for (const p of performers) {
    if (p.enrolments.length < 2) continue;
    const heat = report.heats.get(p.id);
    if (!heat) continue;
    if (p.singleShowPref === 'high') {
      adherence.high.total += 1;
      if (!heat.multiShow) adherence.high.kept += 1;
    } else if (p.singleShowPref === 'medium') {
      adherence.medium.total += 1;
      if (!heat.multiShow) adherence.medium.kept += 1;
    }
  }

  const load = {} as Record<BucketKey, { acts: number; performers: number }>;
  for (const bucket of BUCKET_KEYS) {
    const actIds = new Set(arrangement.buckets[bucket]);
    const heads = new Set(
      performers.filter((p) => p.enrolments.some((e) => actIds.has(e.actId))).map((p) => p.id),
    );
    load[bucket] = { acts: actIds.size, performers: heads.size };
  }

  const violations = evaluateConstraints(arrangement, acts);
  const violatedCount: Record<Priority, number> = { critical: 0, medium: 0, low: 0 };
  for (const v of violations) violatedCount[v.constraint.priority] += 1;
  const totalCount: Record<Priority, number> = { critical: 0, medium: 0, low: 0 };
  for (const act of acts) {
    for (const c of act.constraints) totalCount[c.priority] += 1;
  }
  const rules: Record<Priority, { met: number; violated: number }> = {
    critical: {
      met: totalCount.critical - violatedCount.critical,
      violated: violatedCount.critical,
    },
    medium: { met: totalCount.medium - violatedCount.medium, violated: violatedCount.medium },
    low: { met: totalCount.low - violatedCount.low, violated: violatedCount.low },
  };

  let heavyTight = 0;
  let heavyTotal = 0;
  for (const p of performers) {
    const heat = report.heats.get(p.id);
    for (const e of p.enrolments) {
      if (!e.heavyChange) continue;
      heavyTotal += 1;
      if ((heat?.perAct.get(e.actId) ?? Infinity) < 2) heavyTight += 1;
    }
  }

  return { adherence, load, rules, heavy: { tight: heavyTight, total: heavyTotal } };
};
