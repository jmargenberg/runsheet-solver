/** Append-only history timeline (spec §7.4).
 *
 *  The timeline only ever grows; it never rewinds or truncates.
 *  - `record` appends a new state and moves the cursor to it.
 *  - `undo`/`redo` step the cursor along the timeline without modifying it.
 *  - `restore` pushes a NEW entry equal to an earlier one ("state is now equal to
 *    that earlier one") — nothing gets clobbered; you can always walk forward
 *    again to the work you did after.
 */

export interface Timeline<S> {
  readonly entries: readonly S[];
  readonly cursor: number; // index of the current state within entries
}

export const emptyTimeline = <S>(initial: S): Timeline<S> => ({
  entries: [initial],
  cursor: 0,
});

export const current = <S>(t: Timeline<S>): S => {
  const s = t.entries[t.cursor];
  if (s === undefined) throw new Error(`Timeline cursor ${t.cursor} out of range`);
  return s;
};

/** Append a new state (an edit). Always grows the timeline, never truncates,
 *  even when the cursor is not at the end. */
export const record = <S>(t: Timeline<S>, state: S): Timeline<S> => ({
  entries: [...t.entries, state],
  cursor: t.entries.length,
});

export const canUndo = <S>(t: Timeline<S>): boolean => t.cursor > 0;
export const canRedo = <S>(t: Timeline<S>): boolean => t.cursor < t.entries.length - 1;

export const undo = <S>(t: Timeline<S>): Timeline<S> =>
  canUndo(t) ? { ...t, cursor: t.cursor - 1 } : t;

export const redo = <S>(t: Timeline<S>): Timeline<S> =>
  canRedo(t) ? { ...t, cursor: t.cursor + 1 } : t;

/** Restore the state at `index` by PUSHING a new entry equal to it. */
export const restore = <S>(t: Timeline<S>, index: number): Timeline<S> => {
  const s = t.entries[index];
  if (s === undefined) return t;
  return record(t, s);
};
