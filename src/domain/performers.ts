/** Build canonical performer entities from a parsed roster (spec §4.1, §8).
 *  Exact-duplicate names merge automatically; near-duplicate pairs merge or stay
 *  separate according to the organiser's persisted decisions. */

import type { ActId, PerformerId } from './ids';
import { newActId, newPerformerId } from './ids';
import type { Act, Arrangement, MergeDecision, Performer, Settings, SingleShowPref } from './model';
import { BUCKET_KEYS } from './model';
import { canonicalBucketSizes } from './balance';
import type { ParsedRoster } from './csv';
import { findNearDuplicatePairs, normaliseName, pairKey, type NamePair } from './similarity';

/** Near-duplicate pairs that have no recorded decision yet — the review step. */
export const findUndecidedPairs = (
  roster: ParsedRoster,
  decisions: readonly MergeDecision[],
): NamePair[] => {
  const decided = new Set(decisions.map((d) => pairKey(d.nameA, d.nameB)));
  const allNames = roster.classes.flatMap((c) => c.students);
  return findNearDuplicatePairs(allNames).filter((p) => !decided.has(pairKey(p.a, p.b)));
};

/** Default single-show preference from enrolment count (spec §4.2). */
export const defaultPref = (
  enrolmentCount: number,
  thresholds: Settings['prefThresholds'],
): SingleShowPref =>
  enrolmentCount <= thresholds.high
    ? 'high'
    : enrolmentCount <= thresholds.medium
      ? 'medium'
      : 'none';

export interface ImportResult {
  readonly acts: Readonly<Record<ActId, Act>>;
  readonly performers: Readonly<Record<PerformerId, Performer>>;
  readonly arrangement: Arrangement;
  /** Act ids in CSV class order — pins roster classes to stable acts. */
  readonly actIdsInOrder: readonly ActId[];
}

/** Rebuild canonical performers for an existing document whose acts are already
 *  created — used when the organiser revisits the merge review after import
 *  (spec §8: "reachable later from the UI"). Act ids stay stable. */
export const buildPerformersForActs = (
  roster: ParsedRoster,
  decisions: readonly MergeDecision[],
  thresholds: Settings['prefThresholds'],
  actIdByClassIndex: readonly ActId[],
): Record<PerformerId, Performer> => {
  const allNames = roster.classes.flatMap((c) => c.students);
  const roots = buildNameGroups(allNames, decisions);

  interface Draft {
    variants: Map<string, { display: string; count: number }>;
    enrolments: Set<ActId>;
  }
  const drafts = new Map<string, Draft>();

  roster.classes.forEach((cls, i) => {
    const actId = actIdByClassIndex[i];
    if (!actId) return;
    for (const raw of cls.students) {
      const norm = normaliseName(raw);
      const root = roots.get(norm) ?? norm;
      let draft = drafts.get(root);
      if (!draft) {
        draft = { variants: new Map(), enrolments: new Set() };
        drafts.set(root, draft);
      }
      const display = raw.trim().replace(/\s+/g, ' ');
      const v = draft.variants.get(norm);
      draft.variants.set(norm, { display: v?.display ?? display, count: (v?.count ?? 0) + 1 });
      draft.enrolments.add(actId);
    }
  });

  const performers: Record<PerformerId, Performer> = {};
  for (const draft of drafts.values()) {
    const id = newPerformerId();
    let best: { display: string; count: number } | null = null;
    for (const v of draft.variants.values()) {
      if (!best || v.count > best.count) best = v;
    }
    const aliases = [...draft.variants.values()].map((v) => v.display);
    const enrolments = [...draft.enrolments].map((actId) => ({ actId, heavyChange: false }));
    performers[id] = {
      id,
      name: best?.display ?? '',
      aliases,
      enrolments,
      singleShowPref: defaultPref(enrolments.length, thresholds),
      prefOverridden: false,
    };
  }
  return performers;
};

/** Carry manual per-performer settings (single-show override, heavy-change flags)
 *  across a rebuild, matching by any normalised alias. Auto-defaults must not
 *  silently overwrite a manual override (spec §4.2). */
export const carryOverPerformerSettings = (
  previous: readonly Performer[],
  next: Readonly<Record<PerformerId, Performer>>,
): Record<PerformerId, Performer> => {
  const byAlias = new Map<string, Performer>();
  for (const p of previous) {
    byAlias.set(normaliseName(p.name), p);
    for (const a of p.aliases) byAlias.set(normaliseName(a), p);
  }
  const out: Record<PerformerId, Performer> = {};
  for (const [id, p] of Object.entries(next) as [PerformerId, Performer][]) {
    const old =
      byAlias.get(normaliseName(p.name)) ??
      p.aliases.map((a) => byAlias.get(normaliseName(a))).find((m) => m !== undefined);
    if (!old) {
      out[id] = p;
      continue;
    }
    const heavySet = new Set(old.enrolments.filter((e) => e.heavyChange).map((e) => e.actId));
    out[id] = {
      ...p,
      singleShowPref: old.prefOverridden ? old.singleShowPref : p.singleShowPref,
      prefOverridden: old.prefOverridden,
      enrolments: p.enrolments.map((e) =>
        heavySet.has(e.actId) ? { ...e, heavyChange: true } : e,
      ),
    };
  }
  return out;
};

/** Union-find over normalised names, seeded by the organiser's merge decisions. */
const buildNameGroups = (
  names: readonly string[],
  decisions: readonly MergeDecision[],
): Map<string, string> => {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r) ?? r;
    // path compression
    let c = x;
    while (parent.get(c) !== r) {
      const next = parent.get(c) ?? r;
      parent.set(c, r);
      c = next;
    }
    return r;
  };
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };
  for (const n of names) {
    const key = normaliseName(n);
    if (!parent.has(key)) parent.set(key, key);
  }
  for (const d of decisions) {
    if (d.decision !== 'merge') continue;
    const a = normaliseName(d.nameA);
    const b = normaliseName(d.nameB);
    if (parent.has(a) && parent.has(b)) union(a, b);
  }
  // resolve every name to its root
  const roots = new Map<string, string>();
  for (const key of parent.keys()) roots.set(key, find(key));
  return roots;
};

/** Build acts, canonical performers and the default arrangement from a roster.
 *  Default arrangement = CSV class order distributed across the four buckets in
 *  their canonical Tier-1 sizes (spec §8). */
export const buildImport = (
  roster: ParsedRoster,
  decisions: readonly MergeDecision[],
  thresholds: Settings['prefThresholds'],
): ImportResult => {
  // acts, in CSV order
  const actIds: ActId[] = [];
  const acts: Record<ActId, Act> = {};
  for (const cls of roster.classes) {
    const id = newActId();
    actIds.push(id);
    acts[id] = { id, name: cls.name, locked: false, constraints: [] };
  }

  const performers = buildPerformersForActs(roster, decisions, thresholds, actIds);

  // arrangement: explicit bucket tags win (round-tripped export, §9.2);
  // otherwise CSV order distributed to canonical Tier-1 bucket sizes (§8)
  const buckets: Record<string, ActId[]> = {
    'early/set1': [],
    'early/set2': [],
    'late/set1': [],
    'late/set2': [],
  };
  const allTagged =
    roster.classes.length > 0 && roster.classes.every((c) => c.bucket !== undefined);
  if (allTagged) {
    roster.classes.forEach((cls, i) => {
      const id = actIds[i];
      if (id && cls.bucket) buckets[cls.bucket]?.push(id);
    });
  } else {
    const sizes = canonicalBucketSizes(actIds.length);
    let cursor = 0;
    for (const bucket of BUCKET_KEYS) {
      buckets[bucket] = actIds.slice(cursor, cursor + sizes[bucket]);
      cursor += sizes[bucket];
    }
  }

  return {
    acts,
    performers,
    arrangement: {
      buckets: buckets as Record<(typeof BUCKET_KEYS)[number], ActId[]>,
    },
    actIdsInOrder: actIds,
  };
};
