import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { detectOrientation, parseRoster, serialiseRosterColumns } from './csv';
import { tokeniseCsv } from '../io/csvText';

const columnRows = [
  ['Burlesque Boas', 'Silk Fans', 'Femme Dommes'],
  ['Amy Aardvark', 'Cara Cat', 'Amy Aardvark'],
  ['Beth Bison', 'Dana Dingo', ''],
  ['', 'Amy Aardvark', ''],
];

const rowRows = [
  ['Burlesque Boas', 'Amy Aardvark', 'Beth Bison'],
  ['Silk Fans', 'Cara Cat', 'Dana Dingo', 'Amy Aardvark'],
  ['Femme Dommes', 'Amy Aardvark'],
];

describe('detectOrientation', () => {
  it('wide grids are column-oriented, tall grids row-oriented', () => {
    // real scale: ~24 classes x ~15 rows
    const wide: string[][] = [
      Array.from({ length: 24 }, () => 'Class'),
      ...Array.from({ length: 14 }, () => Array.from({ length: 24 }, () => 'x')),
    ];
    expect(detectOrientation(wide)).toBe('columns');
    const tall: string[][] = Array.from({ length: 24 }, () => ['Class', 'a', 'b', 'c']);
    expect(detectOrientation(tall)).toBe('rows');
  });
});

describe('parseRoster', () => {
  it('parses column-oriented rosters, skipping blank cells', () => {
    const r = parseRoster(columnRows, 'columns');
    expect(r.classes.map((c) => c.name)).toEqual(['Burlesque Boas', 'Silk Fans', 'Femme Dommes']);
    expect(r.classes[1]?.students).toEqual(['Cara Cat', 'Dana Dingo', 'Amy Aardvark']);
    expect(r.classes[2]?.students).toEqual(['Amy Aardvark']);
  });

  it('parses row-oriented rosters', () => {
    const r = parseRoster(rowRows, 'rows');
    expect(r.classes.map((c) => c.name)).toEqual(['Burlesque Boas', 'Silk Fans', 'Femme Dommes']);
    expect(r.classes[1]?.students).toEqual(['Cara Cat', 'Dana Dingo', 'Amy Aardvark']);
  });

  it('both orientations of the same roster parse identically', () => {
    const a = parseRoster(columnRows, 'columns');
    const b = parseRoster(rowRows, 'rows');
    expect(a.classes).toEqual(b.classes);
  });

  it('trims whitespace and drops empty trailing rows/columns', () => {
    const messy = [
      ['  Class A ', 'Class B', ''],
      [' Amy  Aardvark ', 'Beth Bison', ''],
      ['', '', ''],
    ];
    const r = parseRoster(messy, 'columns');
    expect(r.classes.map((c) => c.name)).toEqual(['Class A', 'Class B']);
    expect(r.classes[0]?.students).toEqual(['Amy Aardvark']);
  });

  it('round-trips through serialiseRosterColumns', () => {
    const original = parseRoster(columnRows, 'columns');
    const rows = serialiseRosterColumns(original.classes);
    const reparsed = parseRoster(rows, 'columns');
    expect(reparsed.classes).toEqual(original.classes);
  });
});

describe('reference fixture (anonymised August 2026 running order)', () => {
  const text = readFileSync(
    join(__dirname, '../../docs/reference/2026-august-cherry-poppers-running-order.anon.csv'),
    'utf8',
  );
  const roster = parseRoster(tokeniseCsv(text));

  it('auto-detects the columnar orientation', () => {
    expect(roster.orientation).toBe('columns');
  });

  it('parses 24 classes with 274 enrolment slots', () => {
    expect(roster.classes).toHaveLength(24);
    expect(roster.classes.reduce((n, c) => n + c.students.length, 0)).toBe(274);
  });

  it('keeps CSV class order (early set 1 first)', () => {
    expect(roster.classes[0]?.name).toBe('Burlesque Boas');
    expect(roster.classes[23]?.name).toBe('Floor Show');
  });
});
