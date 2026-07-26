/** Tier 3 class-constraint evaluation (spec §3). Pure. */

import type { ActId } from './ids';
import type { Act, Arrangement, ClassConstraint, Priority } from './model';
import { bucketSet, bucketShow } from './model';
import { positionOf } from './arrangement';

export interface ConstraintViolation {
  readonly actId: ActId;
  readonly constraint: ClassConstraint;
}

/** Is a single constraint satisfied under the arrangement? Acts not yet placed
 *  count as violating placement constraints (they cannot satisfy them). */
export const isSatisfied = (
  arrangement: Arrangement,
  actId: ActId,
  c: ClassConstraint,
): boolean => {
  const pos = positionOf(arrangement, actId);
  if (!pos) return false;
  switch (c.type) {
    case 'mustBeInShow':
      return bucketShow(pos.bucket) === c.show;
    case 'mustBeInSet':
      return bucketSet(pos.bucket) === c.set;
    case 'preferOpening':
      // the natural show opener: first slot of set 1 of its show
      return bucketSet(pos.bucket) === 'set1' && pos.index === 0;
    case 'preferClosing': {
      // the natural finale: last slot of set 2 of its show
      if (bucketSet(pos.bucket) !== 'set2') return false;
      return pos.index === arrangement.buckets[pos.bucket].length - 1;
    }
    case 'sameShowAs': {
      const other = positionOf(arrangement, c.other);
      return other !== null && bucketShow(other.bucket) === bucketShow(pos.bucket);
    }
    case 'notSameSetAs': {
      const other = positionOf(arrangement, c.other);
      return other === null || other.bucket !== pos.bucket;
    }
    case 'notAdjacentTo': {
      const other = positionOf(arrangement, c.other);
      if (other === null || other.bucket !== pos.bucket) return true;
      return Math.abs(other.index - pos.index) > 1;
    }
  }
};

export const evaluateConstraints = (
  arrangement: Arrangement,
  acts: readonly Act[],
): ConstraintViolation[] => {
  const out: ConstraintViolation[] = [];
  for (const act of acts) {
    for (const c of act.constraints) {
      if (!isSatisfied(arrangement, act.id, c)) out.push({ actId: act.id, constraint: c });
    }
  }
  return out;
};

export const violationsByPriority = (
  violations: readonly ConstraintViolation[],
): Record<Priority, number> => {
  const counts: Record<Priority, number> = { critical: 0, medium: 0, low: 0 };
  for (const v of violations) counts[v.constraint.priority] += 1;
  return counts;
};
