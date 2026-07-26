import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  canRedo,
  canUndo,
  current,
  emptyTimeline,
  record,
  redo,
  restore,
  undo,
  type Timeline,
} from './history';

describe('append-only timeline (spec §7.4)', () => {
  it('record appends and moves the cursor to the new entry', () => {
    let t = emptyTimeline('a');
    t = record(t, 'b');
    expect(t.entries).toEqual(['a', 'b']);
    expect(current(t)).toBe('b');
  });

  it('undo/redo step the cursor without modifying entries', () => {
    let t = emptyTimeline('a');
    t = record(t, 'b');
    t = record(t, 'c');
    t = undo(t);
    expect(current(t)).toBe('b');
    expect(t.entries).toHaveLength(3);
    t = redo(t);
    expect(current(t)).toBe('c');
  });

  it('undo at the start and redo at the end are no-ops', () => {
    const t = emptyTimeline('a');
    expect(canUndo(t)).toBe(false);
    expect(undo(t)).toBe(t);
    expect(canRedo(t)).toBe(false);
    expect(redo(t)).toBe(t);
  });

  it('restoring an earlier revision pushes a new equal entry — nothing clobbered', () => {
    let t = emptyTimeline('a');
    t = record(t, 'b');
    t = record(t, 'c');
    t = restore(t, 0);
    expect(t.entries).toEqual(['a', 'b', 'c', 'a']);
    expect(current(t)).toBe('a');
    // the work done after is still reachable by stepping back
    expect(current(undo(t))).toBe('c');
  });

  it('recording after an undo appends — the undone future is never truncated', () => {
    let t = emptyTimeline('a');
    t = record(t, 'b');
    t = undo(t); // viewing 'a'
    t = record(t, 'c');
    expect(t.entries).toEqual(['a', 'b', 'c']);
    expect(current(t)).toBe('c');
  });

  /** Random op sequences: the timeline never shrinks and the cursor stays valid. */
  it('property: no operation ever shortens the entries list', () => {
    const opArb = fc.oneof(
      fc.record({ kind: fc.constant<'record'>('record'), value: fc.integer() }),
      fc.record({ kind: fc.constant<'undo'>('undo') }),
      fc.record({ kind: fc.constant<'redo'>('redo') }),
      fc.record({
        kind: fc.constant<'restore'>('restore'),
        index: fc.integer({ min: 0, max: 50 }),
      }),
    );

    fc.assert(
      fc.property(fc.array(opArb, { maxLength: 60 }), (ops) => {
        let t: Timeline<number> = emptyTimeline(0);
        for (const op of ops) {
          const before = t.entries.length;
          switch (op.kind) {
            case 'record':
              t = record(t, op.value);
              break;
            case 'undo':
              t = undo(t);
              break;
            case 'redo':
              t = redo(t);
              break;
            case 'restore':
              t = restore(t, op.index);
              break;
          }
          expect(t.entries.length).toBeGreaterThanOrEqual(before);
          expect(t.cursor).toBeGreaterThanOrEqual(0);
          expect(t.cursor).toBeLessThan(t.entries.length);
        }
      }),
    );
  });
});
