/** CSV roster parsing — pure functions over already-tokenised rows (string[][]).
 *  papaparse does the RFC-4180 tokenising at the I/O edge (see src/io/csvText.ts);
 *  everything here is trivially unit-testable (spec §10, D-CSV). */

export type Orientation = 'columns' | 'rows';

/** Human-readable bucket tags used in exported class headers so the CSV is
 *  round-trippable with bucket membership included (spec §9.2):
 *  "Burlesque Boas [Early Set 1]". */
export const BUCKET_TAG: Record<string, string> = {
  'early/set1': 'Early Set 1',
  'early/set2': 'Early Set 2',
  'late/set1': 'Late Set 1',
  'late/set2': 'Late Set 2',
};

const TAG_RE = /\s*\[(early|late)\s*set\s*(1|2)\]\s*$/i;

export interface RosterClass {
  readonly name: string;
  readonly students: readonly string[];
  /** Present when the class header carried an explicit bucket tag. */
  readonly bucket?: 'early/set1' | 'early/set2' | 'late/set1' | 'late/set2';
}

export interface ParsedRoster {
  readonly classes: readonly RosterClass[];
  readonly orientation: Orientation;
}

const clean = (s: string): string => s.trim().replace(/\s+/g, ' ');

/** Drop fully-empty trailing rows/columns that CSV editors love to add. */
const trimGrid = (rows: readonly (readonly string[])[]): string[][] => {
  const grid = rows.map((r) => r.map(clean));
  while ((grid[grid.length - 1]?.every((c) => c === '') ?? false) && grid.length > 0) grid.pop();
  const width = Math.max(0, ...grid.map((r) => r.length));
  const isColEmpty = (c: number) => grid.every((r) => (r[c] ?? '') === '');
  let lastCol = width - 1;
  while (lastCol >= 0 && isColEmpty(lastCol)) lastCol--;
  return grid.map((r) => {
    const row = [];
    for (let c = 0; c <= lastCol; c++) row.push(r[c] ?? '');
    return row;
  });
};

/** Auto-detect orientation (spec §8). Class counts run 22–28 while class sizes cap
 *  around 14, so the longer axis is the classes axis: more columns than rows means
 *  the header row holds class names (column-oriented); more rows than columns means
 *  each row starts with a class name (row-oriented). Ties default to columns; a
 *  manual override toggle exists in the import UI either way (D-ORIENT). */
export const detectOrientation = (rows: readonly (readonly string[])[]): Orientation => {
  const grid = trimGrid(rows);
  const height = grid.length;
  const width = grid[0]?.length ?? 0;
  return width >= height ? 'columns' : 'rows';
};

export const parseRoster = (
  rows: readonly (readonly string[])[],
  orientation?: Orientation,
): ParsedRoster => {
  const grid = trimGrid(rows);
  const o = orientation ?? detectOrientation(grid);
  if (grid.length === 0) return { classes: [], orientation: o };

  /** Split an optional "[Early Set 1]"-style tag off a class header. */
  const parseHeader = (raw: string): { name: string; bucket?: RosterClass['bucket'] } => {
    const m = TAG_RE.exec(raw);
    if (!m) return { name: raw };
    const show = m[1]?.toLowerCase() === 'late' ? 'late' : 'early';
    const set = m[2] === '2' ? 'set2' : 'set1';
    return {
      name: raw.replace(TAG_RE, '').trim(),
      bucket: `${show}/${set}` as RosterClass['bucket'],
    };
  };

  const classes: RosterClass[] = [];
  if (o === 'columns') {
    const header = grid[0] ?? [];
    for (let c = 0; c < header.length; c++) {
      const raw = header[c] ?? '';
      if (raw === '') continue;
      const students = [];
      for (let r = 1; r < grid.length; r++) {
        const cell = grid[r]?.[c] ?? '';
        if (cell !== '') students.push(cell);
      }
      const { name, bucket } = parseHeader(raw);
      classes.push(bucket ? { name, students, bucket } : { name, students });
    }
  } else {
    for (const row of grid) {
      const raw = row[0] ?? '';
      if (raw === '') continue;
      const { name, bucket } = parseHeader(raw);
      const students = row.slice(1).filter((c) => c !== '');
      classes.push(bucket ? { name, students, bucket } : { name, students });
    }
  }
  return { classes, orientation: o };
};

/** Serialise a roster column-oriented (the import format, round-trippable §9.2). */
export const serialiseRosterColumns = (classes: readonly RosterClass[]): string[][] => {
  const height = Math.max(0, ...classes.map((c) => c.students.length));
  const header = classes.map((c) => c.name);
  const rows: string[][] = [header];
  for (let r = 0; r < height; r++) {
    rows.push(classes.map((c) => c.students[r] ?? ''));
  }
  return rows;
};
