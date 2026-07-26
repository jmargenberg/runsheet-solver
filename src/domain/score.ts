/** The objective function (spec §5). Lower is better. Built ON TOP of the same
 *  adjacency computation the heatmap renders — score and heatmap are one number
 *  viewed two ways; keep it that way. */

import type { Act, Arrangement, Performer, Settings } from './model';
import { BUCKET_KEYS, bucketKey, bucketShow, prefWeight, type ShowKey } from './model';
import { computeAdjacency, type AdjacencyReport } from './adjacency';
import { evaluateConstraints, violationsByPriority } from './constraints';

export interface ScoreBreakdown {
  /** Adjacent same-performer pairs (Tier 2 hard conflicts). */
  readonly consecutive: number;
  /** Heavy-change appearances currently at gap < 2 (§4.3). */
  readonly heavyTight: number;
  /** Σ spacing penalties — rewards even spread within a show (§5). */
  readonly spacing: number;
  /** Σ split-show penalties weighted by performer preference (§4.2). */
  readonly twoShow: number;
  readonly constraintViolations: { critical: number; medium: number; low: number };
  readonly total: number;
}

/** Timeline position of an appearance within its show: slot index, with a set
 *  boundary worth `setBoundarySlots` extra slots (spacing only, §5). */
const timelinePositions = (
  arrangement: Arrangement,
  performer: Performer,
  show: ShowKey,
  setBoundarySlots: number,
): number[] => {
  const enrolled = new Set(performer.enrolments.map((e) => e.actId));
  const set1 = arrangement.buckets[bucketKey(show, 'set1')];
  const set2 = arrangement.buckets[bucketKey(show, 'set2')];
  const positions: number[] = [];
  set1.forEach((actId, i) => {
    if (enrolled.has(actId)) positions.push(i);
  });
  set2.forEach((actId, i) => {
    if (enrolled.has(actId)) positions.push(set1.length + setBoundarySlots + i);
  });
  return positions;
};

/** Penalty for uneven spacing: Σ 1/d over consecutive same-show appearance
 *  pairs, d in slots. Tight pairs dominate; comfortable pairs cost little. */
export const spacingPenalty = (
  arrangement: Arrangement,
  performer: Performer,
  setBoundarySlots: number,
): number => {
  let penalty = 0;
  for (const show of ['early', 'late'] as const) {
    const pos = timelinePositions(arrangement, performer, show, setBoundarySlots);
    pos.sort((a, b) => a - b);
    for (let i = 1; i < pos.length; i++) {
      const d = Math.max(1, (pos[i] ?? 0) - (pos[i - 1] ?? 0));
      penalty += 1 / d;
    }
  }
  return penalty;
};

/** Count of heavy-change appearances with gap < 2, from the adjacency report. */
export const heavyTightCount = (
  performers: readonly Performer[],
  report: AdjacencyReport,
): number => {
  let count = 0;
  for (const p of performers) {
    const heat = report.heats.get(p.id);
    if (!heat) continue;
    for (const e of p.enrolments) {
      if (e.heavyChange && (heat.perAct.get(e.actId) ?? Infinity) < 2) count += 1;
    }
  }
  return count;
};

export const scoreArrangement = (
  arrangement: Arrangement,
  acts: readonly Act[],
  performers: readonly Performer[],
  settings: Settings,
  precomputedReport?: AdjacencyReport,
): ScoreBreakdown => {
  const report = precomputedReport ?? computeAdjacency(arrangement, performers);
  const w = settings.weights;

  const consecutive = report.conflicts.length;
  const heavyTight = heavyTightCount(performers, report);

  let spacing = 0;
  let twoShow = 0;
  for (const p of performers) {
    if (p.enrolments.length < 2) continue;
    spacing += spacingPenalty(arrangement, p, settings.setBoundarySlots);
    if (report.heats.get(p.id)?.multiShow) twoShow += prefWeight(p.singleShowPref);
  }

  const violations = violationsByPriority(evaluateConstraints(arrangement, acts));

  const total =
    w.consecutive * consecutive +
    w.heavyTight * heavyTight +
    w.spacing * spacing +
    w.twoShow * twoShow +
    w.critical * violations.critical +
    w.medium * violations.medium +
    w.low * violations.low;

  return { consecutive, heavyTight, spacing, twoShow, constraintViolations: violations, total };
};

/** Sanity helper: every act placed exactly once. */
export const isCompleteArrangement = (arrangement: Arrangement, acts: readonly Act[]): boolean => {
  const placed = BUCKET_KEYS.flatMap((b) => arrangement.buckets[b]);
  return placed.length === acts.length && new Set(placed).size === acts.length;
};

export { bucketShow };
