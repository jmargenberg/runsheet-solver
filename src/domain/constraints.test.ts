import { describe, expect, it } from 'vitest';
import { evaluateConstraints, isSatisfied, violationsByPriority } from './constraints';
import { asActId } from './ids';
import type { Act, Arrangement, ClassConstraint } from './model';

const a = asActId('a');
const b = asActId('b');
const c = asActId('c');
const d = asActId('d');

const arrangement: Arrangement = {
  buckets: {
    'early/set1': [a, b],
    'early/set2': [c],
    'late/set1': [d],
    'late/set2': [],
  },
};

const act = (id: ReturnType<typeof asActId>, constraints: ClassConstraint[] = []): Act => ({
  id,
  name: String(id),
  locked: false,
  constraints,
});

describe('isSatisfied', () => {
  it.each<[ClassConstraint, ReturnType<typeof asActId>, boolean]>([
    [{ type: 'mustBeInShow', show: 'early', priority: 'critical' }, a, true],
    [{ type: 'mustBeInShow', show: 'late', priority: 'critical' }, a, false],
    [{ type: 'mustBeInSet', set: 'set1', priority: 'medium' }, a, true],
    [{ type: 'mustBeInSet', set: 'set2', priority: 'medium' }, a, false],
    [{ type: 'preferOpening', priority: 'low' }, a, true], // first of early set 1
    [{ type: 'preferOpening', priority: 'low' }, b, false],
    [{ type: 'preferOpening', priority: 'low' }, c, false], // set2 never opens a show
    [{ type: 'preferClosing', priority: 'low' }, c, true], // last of early set 2
    [{ type: 'preferClosing', priority: 'low' }, a, false],
    [{ type: 'sameShowAs', other: b, priority: 'medium' }, a, true],
    [{ type: 'sameShowAs', other: d, priority: 'medium' }, a, false],
    [{ type: 'notSameSetAs', other: b, priority: 'medium' }, a, false],
    [{ type: 'notSameSetAs', other: c, priority: 'medium' }, a, true],
    [{ type: 'notAdjacentTo', other: b, priority: 'low' }, a, false],
    [{ type: 'notAdjacentTo', other: c, priority: 'low' }, a, true], // other set
  ])('%j on %s -> %s', (constraint, actId, expected) => {
    expect(isSatisfied(arrangement, actId, constraint)).toBe(expected);
  });
});

describe('evaluateConstraints / violationsByPriority', () => {
  it('collects violations across acts and buckets them by priority', () => {
    const acts = [
      act(a, [
        { type: 'mustBeInShow', show: 'late', priority: 'critical' }, // violated
        { type: 'preferOpening', priority: 'low' }, // satisfied
      ]),
      act(b, [{ type: 'mustBeInSet', set: 'set2', priority: 'medium' }]), // violated
      act(c, []),
      act(d, [{ type: 'preferClosing', priority: 'low' }]), // violated (set1)
    ];
    const violations = evaluateConstraints(arrangement, acts);
    expect(violations).toHaveLength(3);
    expect(violationsByPriority(violations)).toEqual({ critical: 1, medium: 1, low: 1 });
  });
});
