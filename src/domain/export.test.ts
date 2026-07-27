import { describe, expect, it } from 'vitest';
import { buildRunSheetDocDefinition, exportCsvRows, flattenPdfText } from './export';
import { parseRoster } from './csv';
import { buildImport } from './performers';
import { mergeShowsIntoOne, moveAct } from './arrangement';
import { defaultSettings, defaultShowMeta, type RunDocument } from './model';
import { asDocumentId } from './ids';
import { loadReferenceImport } from './testing/fixture';

const { result } = loadReferenceImport();

const mkDoc = (arrangement = result.arrangement): RunDocument => ({
  id: asDocumentId('doc'),
  name: 'August Showcase',
  createdAt: 0,
  updatedAt: 0,
  acts: result.acts,
  performers: result.performers,
  arrangement,
  mergeDecisions: [],
  showsLocked: false,
  showMode: 'both',
  meta: {
    ...defaultShowMeta(),
    title: 'MAISON BURLESQUE CHERRY POPPERS SHOWCASE',
    date: 'Sunday 2nd August 2026',
    venue: 'Max Watts (CBD)',
  },
  roster: null,
  rosterActIds: [],
});

describe('CSV export (§9.2)', () => {
  it('emits classes in final running order with bucket tags', () => {
    const rows = exportCsvRows(mkDoc());
    const header = rows[0] ?? [];
    expect(header).toHaveLength(24);
    expect(header[0]).toBe('Burlesque Boas [Early Set 1]');
    expect(header[6]).toBe('Hot But Lazy: Chair [Early Set 2]');
    expect(header[23]).toBe('Floor Show [Late Set 2]');
  });

  it('round-trips: export -> parse -> buildImport reconstructs the arrangement', () => {
    // perturb the arrangement first so we're not just testing the default layout
    const perturbed = moveAct(
      result.arrangement,
      result.arrangement.buckets['early/set1'][0]!,
      'late/set2',
      3,
    );
    const doc = mkDoc(perturbed);
    const rows = exportCsvRows(doc);
    const reparsed = parseRoster(rows);
    const rebuilt = buildImport(reparsed, [], defaultSettings().prefThresholds);

    // same class names, in the same buckets, in the same order
    const nameOf = (acts: typeof rebuilt.acts, id: string) =>
      Object.values(acts).find((a) => a.id === id)?.name;
    for (const bucket of ['early/set1', 'early/set2', 'late/set1', 'late/set2'] as const) {
      const original = doc.arrangement.buckets[bucket].map((id) => doc.acts[id]?.name);
      const roundTripped = rebuilt.arrangement.buckets[bucket].map((id) =>
        nameOf(rebuilt.acts, id),
      );
      expect(roundTripped).toEqual(original);
    }

    // same performer count (merges already resolved into canonical names)
    expect(Object.keys(rebuilt.performers)).toHaveLength(Object.keys(doc.performers).length);
  });

  it('bucket tags are stripped from class names on import', () => {
    const rows = exportCsvRows(mkDoc());
    const reparsed = parseRoster(rows);
    expect(reparsed.classes[0]?.name).toBe('Burlesque Boas');
    expect(reparsed.classes[0]?.bucket).toBe('early/set1');
  });
});

describe('PDF doc definition (§9.1)', () => {
  const def = buildRunSheetDocDefinition(mkDoc());
  const text = flattenPdfText(def).join('\n');

  it('has per-show pages with the printed header block', () => {
    expect(text).toContain('EARLY SHOW');
    expect(text).toContain('LATE SHOW');
    expect(text).toContain('MAISON BURLESQUE CHERRY POPPERS SHOWCASE');
    expect(text).toContain('Date: Sunday 2nd August 2026   Venue: Max Watts (CBD)');
    expect(text).toContain('CALL TIME FOR ALL STUDENTS: 2pm');
    expect(text).toContain('TECH RUN: 2.30-5pm (for both shows)');
    expect(text).toContain('TWO SHOWS - One set of call times for all students');
  });

  it('single-show mode prints one page with no show names', () => {
    const doc: RunDocument = {
      ...mkDoc(mergeShowsIntoOne(result.arrangement)),
      showMode: 'single',
    };
    const def = buildRunSheetDocDefinition(doc);
    const singleText = flattenPdfText(def).join('\n');
    expect(singleText).not.toContain('EARLY SHOW');
    expect(singleText).not.toContain('LATE SHOW');
    expect(singleText).not.toContain('(for both shows)');
    expect(singleText).toContain('MAISON BURLESQUE CHERRY POPPERS SHOWCASE');
    expect(singleText).toContain('TECH RUN: 2.30-5pm');
    expect(singleText).toContain(`Doors ${doc.meta.earlyDoors}. Show ${doc.meta.earlyShow}`);
    // one page: exactly one SET 1 block, one interval, one curtain call
    expect(singleText.match(/SET 1/g)).toHaveLength(1);
    expect(singleText.match(/INTERVAL/g)).toHaveLength(1);
    expect(singleText.match(/CURTAIN CALL/g)).toHaveLength(1);
    // every act still prints
    expect(singleText).toContain('Burlesque Boas');
    expect(singleText).toContain('Floor Show');
  });

  it('lists sets, classes, casts, interval and curtain call', () => {
    expect(text).toContain('SET 1');
    expect(text).toContain('SET 2');
    expect(text).toContain('Burlesque Boas');
    expect(text).toContain('Floor Show');
    expect(text).toContain('INTERVAL (approx. 15 min)');
    expect(text).toContain('CURTAIN CALL — EVERYONE ON STAGE');
    // a known cast member appears
    expect(text).toContain('Gallant Narwhal');
  });
});
