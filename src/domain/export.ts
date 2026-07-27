/** Export serialisation (spec §9) — pure functions producing plain data.
 *  File download / pdfmake invocation happen at the I/O edge. */

import type { ActId } from './ids';
import type { RunDocument, ShowKey } from './model';
import { BUCKET_KEYS, bucketKey, bucketShow } from './model';
import { BUCKET_TAG, serialiseRosterColumns, type RosterClass } from './csv';

/** Cast names for an act, from canonical performers, name-sorted. */
const castOf = (doc: RunDocument, actId: ActId): string[] =>
  Object.values(doc.performers)
    .filter((p) => p.enrolments.some((e) => e.actId === actId))
    .map((p) => p.name)
    .sort((a, b) => a.localeCompare(b));

/** Round-trippable CSV rows: classes in final running order, bucket membership
 *  encoded in the header tag (spec §9.2). */
export const exportCsvRows = (doc: RunDocument): string[][] => {
  const classes: RosterClass[] = [];
  for (const bucket of BUCKET_KEYS) {
    for (const actId of doc.arrangement.buckets[bucket]) {
      const act = doc.acts[actId];
      if (!act) continue;
      classes.push({
        name: `${act.name} [${BUCKET_TAG[bucket]}]`,
        students: castOf(doc, actId),
      });
    }
  }
  return serialiseRosterColumns(classes);
};

/* ------------------------------------------------------------------ */
/* PDF (§9.1) — a pdfmake document definition mirroring the school's   */
/* printed running order. Plain data; rendered by src/io/pdf.ts.       */
/* ------------------------------------------------------------------ */

interface PdfText {
  readonly text: string;
  readonly style?: string;
  readonly margin?: [number, number, number, number];
  readonly pageBreak?: 'before';
}
type PdfContent = PdfText | { readonly table: unknown; readonly layout: string };

/** SET 1 / INTERVAL / SET 2 table rows for one show's buckets. */
const setRows = (doc: RunDocument, show: ShowKey): unknown[] => {
  const rows: unknown[] = [];
  for (const set of ['set1', 'set2'] as const) {
    const bucket = bucketKey(show, set);
    const acts = doc.arrangement.buckets[bucket];
    acts.forEach((actId, i) => {
      const act = doc.acts[actId];
      if (!act) return;
      rows.push([
        i === 0 ? { text: set === 'set1' ? 'SET 1' : 'SET 2', style: 'setLabel' } : '',
        { text: act.name, style: 'className' },
        { text: castOf(doc, actId).join(', '), style: 'cast' },
      ]);
    });
    if (set === 'set1') {
      rows.push([
        '',
        {
          text: `INTERVAL (approx. ${doc.meta.intervalMins} min)`,
          style: 'interval',
          colSpan: 2,
        },
        '',
      ]);
    }
  }
  return rows;
};

const showPage = (doc: RunDocument, show: ShowKey, first: boolean): PdfContent[] => {
  const m = doc.meta;
  const title = show === 'early' ? 'EARLY SHOW' : 'LATE SHOW';
  const doors = show === 'early' ? m.earlyDoors : m.lateDoors;
  const times = show === 'early' ? m.earlyShow : m.lateShow;
  const rows = setRows(doc, show);

  const content: PdfContent[] = [
    {
      text: m.title,
      style: 'docTitle',
      margin: [0, 0, 0, 4],
      ...(first ? {} : { pageBreak: 'before' as const }),
    },
    { text: title, style: 'showTitle', margin: [0, 0, 0, 8] },
    { text: `Date: ${m.date}   Venue: ${m.venue}`, style: 'meta', margin: [0, 0, 0, 8] },
    { text: m.standingNote, style: 'meta' },
    { text: `CALL TIME FOR ALL STUDENTS: ${m.callTime}`, style: 'meta' },
    { text: `TECH RUN: ${m.techRun} (for both shows)`, style: 'meta' },
    {
      text: `${title}: ${doors} Doors. Show ${times}`,
      style: 'meta',
      margin: [0, 0, 0, 10],
    },
    {
      table: { widths: [40, 130, '*'], body: rows },
      layout: 'lightHorizontalLines',
    },
    {
      text: 'CURTAIN CALL — EVERYONE ON STAGE',
      style: 'curtain',
      margin: [0, 10, 0, 0],
    },
  ];
  return content;
};

/** Single-show mode: one page, no show names anywhere — the acts all live in
 *  the early buckets but print as plain SET 1 / SET 2 with plain door times. */
const singleShowPage = (doc: RunDocument): PdfContent[] => {
  const m = doc.meta;
  return [
    { text: m.title, style: 'showTitle', margin: [0, 0, 0, 8] },
    { text: `Date: ${m.date}   Venue: ${m.venue}`, style: 'meta', margin: [0, 0, 0, 8] },
    { text: m.standingNote, style: 'meta' },
    { text: `CALL TIME FOR ALL STUDENTS: ${m.callTime}`, style: 'meta' },
    { text: `TECH RUN: ${m.techRun}`, style: 'meta' },
    { text: `Doors ${m.earlyDoors}. Show ${m.earlyShow}`, style: 'meta', margin: [0, 0, 0, 10] },
    {
      table: { widths: [40, 130, '*'], body: setRows(doc, 'early') },
      layout: 'lightHorizontalLines',
    },
    {
      text: 'CURTAIN CALL — EVERYONE ON STAGE',
      style: 'curtain',
      margin: [0, 10, 0, 0],
    },
  ];
};

export const buildRunSheetDocDefinition = (doc: RunDocument): Record<string, unknown> => ({
  pageSize: 'A4',
  pageOrientation: 'landscape',
  pageMargins: [36, 32, 36, 32],
  content:
    doc.showMode === 'single'
      ? singleShowPage(doc)
      : [...showPage(doc, 'early', true), ...showPage(doc, 'late', false)],
  styles: {
    docTitle: { fontSize: 10, bold: true, characterSpacing: 1 },
    showTitle: { fontSize: 26, bold: true },
    meta: { fontSize: 10 },
    setLabel: { fontSize: 10, bold: true },
    className: { fontSize: 10, bold: true },
    cast: { fontSize: 9 },
    interval: { fontSize: 9, italics: true, alignment: 'center' },
    curtain: { fontSize: 10, bold: true, alignment: 'center', characterSpacing: 2 },
  },
  defaultStyle: { fontSize: 10 },
});

/** All text content of a pdfmake doc definition, flattened (test helper). */
export const flattenPdfText = (node: unknown): string[] => {
  if (node === null || node === undefined) return [];
  if (typeof node === 'string') return node === '' ? [] : [node];
  if (Array.isArray(node)) return node.flatMap(flattenPdfText);
  if (typeof node === 'object') {
    const out: string[] = [];
    for (const [k, v] of Object.entries(node)) {
      if (k === 'text' && typeof v === 'string') out.push(v);
      else if (k === 'content' || k === 'table' || k === 'body' || Array.isArray(v)) {
        out.push(...flattenPdfText(v));
      } else if (typeof v === 'object') {
        out.push(...flattenPdfText(v));
      }
    }
    return out;
  }
  return [];
};

export { bucketShow };
