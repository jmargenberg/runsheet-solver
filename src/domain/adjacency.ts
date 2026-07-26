/** Changeover gap computation — the single source of truth behind BOTH the
 *  proximity heatmap and the solver's score (spec §5 "the same number viewed
 *  two ways"). Pure functions over (arrangement, performers).
 *
 *  Adjacency is defined only within a single set: an interval or the gap
 *  between shows is a sufficient break (spec §3 Tier 2, §6.4). */

import type { ActId, PerformerId } from './ids';
import type { Arrangement, BucketKey, Performer, ShowKey } from './model';
import { BUCKET_KEYS, bucketShow } from './model';

/** A sufficient break (set/show boundary or single appearance). */
export const COMFORTABLE = Number.POSITIVE_INFINITY;

export interface Appearance {
  readonly actId: ActId;
  readonly bucket: BucketKey;
  readonly index: number;
}

export interface HardConflict {
  readonly performerId: PerformerId;
  readonly a: ActId; // earlier position
  readonly b: ActId; // later position
  readonly bucket: BucketKey;
}

export interface PerformerHeat {
  readonly performerId: PerformerId;
  /** Tightest same-set gap across all appearance pairs (COMFORTABLE if none). */
  readonly tightest: number;
  /** Tightest gap involving each specific appearance, for chip badges. */
  readonly perAct: ReadonlyMap<ActId, number>;
  /** Appears in both shows? (multi-show highlight mode, spec §6.2b) */
  readonly multiShow: boolean;
  /** Any heavy-change appearance with gap < 2 (spec §4.3). */
  readonly heavyTight: boolean;
}

export interface AdjacencyReport {
  readonly conflicts: readonly HardConflict[];
  readonly heats: ReadonlyMap<PerformerId, PerformerHeat>;
  /** Tightest-gap histogram over performers with 2+ acts (spec §6.4):
   *  gap0 (hard conflict) / gap1 / gap2 / gap3+ (includes boundary-only). */
  readonly histogram: { g0: number; g1: number; g2: number; g3plus: number };
}

export const appearancesOf = (arrangement: Arrangement, performer: Performer): Appearance[] => {
  const enrolled = new Set(performer.enrolments.map((e) => e.actId));
  const out: Appearance[] = [];
  for (const bucket of BUCKET_KEYS) {
    arrangement.buckets[bucket].forEach((actId, index) => {
      if (enrolled.has(actId)) out.push({ actId, bucket, index });
    });
  }
  return out;
};

/** Heat level for a chip / class aggregate, factoring heavy changes (§6.2a). */
export type HeatLevel = 'alarm' | 'gap1' | 'gap2' | 'gap3' | 'neutral';

export const heatLevel = (gap: number, heavy: boolean): HeatLevel => {
  if (gap <= 0) return 'alarm';
  if (heavy && gap === 1) return 'alarm';
  if (gap === 1) return 'gap1';
  if (gap === 2) return 'gap2';
  if (gap === 3) return 'gap3';
  return 'neutral';
};

export const computeAdjacency = (
  arrangement: Arrangement,
  performers: readonly Performer[],
): AdjacencyReport => {
  const conflicts: HardConflict[] = [];
  const heats = new Map<PerformerId, PerformerHeat>();
  const histogram = { g0: 0, g1: 0, g2: 0, g3plus: 0 };

  for (const performer of performers) {
    const apps = appearancesOf(arrangement, performer);
    if (apps.length === 0) continue;

    const heavyActs = new Set(
      performer.enrolments.filter((e) => e.heavyChange).map((e) => e.actId),
    );
    const perAct = new Map<ActId, number>(apps.map((a) => [a.actId, COMFORTABLE]));
    let tightest = COMFORTABLE;
    const shows = new Set<ShowKey>(apps.map((a) => bucketShow(a.bucket)));

    for (let i = 0; i < apps.length; i++) {
      for (let j = i + 1; j < apps.length; j++) {
        const x = apps[i];
        const y = apps[j];
        if (!x || !y || x.bucket !== y.bucket) continue; // boundary = sufficient break
        const gap = Math.abs(x.index - y.index) - 1;
        tightest = Math.min(tightest, gap);
        perAct.set(x.actId, Math.min(perAct.get(x.actId) ?? COMFORTABLE, gap));
        perAct.set(y.actId, Math.min(perAct.get(y.actId) ?? COMFORTABLE, gap));
        if (gap === 0) {
          const [first, second] = x.index < y.index ? [x, y] : [y, x];
          conflicts.push({
            performerId: performer.id,
            a: first.actId,
            b: second.actId,
            bucket: x.bucket,
          });
        }
      }
    }

    const heavyTight = apps.some(
      (a) => heavyActs.has(a.actId) && (perAct.get(a.actId) ?? COMFORTABLE) < 2,
    );

    heats.set(performer.id, {
      performerId: performer.id,
      tightest,
      perAct,
      multiShow: shows.size > 1,
      heavyTight,
    });

    if (apps.length >= 2) {
      if (tightest <= 0) histogram.g0 += 1;
      else if (tightest === 1) histogram.g1 += 1;
      else if (tightest === 2) histogram.g2 += 1;
      else histogram.g3plus += 1;
    }
  }

  return { conflicts, heats, histogram };
};

/** Class-level aggregate: the worst heat among a specific act's cast (§6.2a). */
export const actHeatLevel = (
  actId: ActId,
  performers: readonly Performer[],
  report: AdjacencyReport,
): HeatLevel => {
  const order: HeatLevel[] = ['alarm', 'gap1', 'gap2', 'gap3', 'neutral'];
  let worst: HeatLevel = 'neutral';
  for (const p of performers) {
    if (!p.enrolments.some((e) => e.actId === actId)) continue;
    const heat = report.heats.get(p.id);
    if (!heat) continue;
    const gap = heat.perAct.get(actId) ?? COMFORTABLE;
    const heavy = p.enrolments.some((e) => e.actId === actId && e.heavyChange);
    const level = heatLevel(gap, heavy);
    if (order.indexOf(level) < order.indexOf(worst)) worst = level;
  }
  return worst;
};
