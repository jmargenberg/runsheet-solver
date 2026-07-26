/** pdfmake at the I/O edge (D-PDF): renders the pure doc definition and
 *  triggers a client-side download. */
import pdfMake from 'pdfmake/build/pdfmake';
import pdfFonts from 'pdfmake/build/vfs_fonts';
import type { RunDocument } from '../domain/model';
import { buildRunSheetDocDefinition } from '../domain/export';
import type { TDocumentDefinitions } from 'pdfmake/interfaces';

// vfs shape moved between pdfmake 0.2.x point releases — support both.
const fonts = pdfFonts as unknown as { pdfMake?: { vfs: Record<string, string> } } & {
  vfs?: Record<string, string>;
};
pdfMake.vfs = fonts.pdfMake?.vfs ?? fonts.vfs ?? {};

export const downloadRunSheetPdf = (doc: RunDocument): void => {
  const def = buildRunSheetDocDefinition(doc) as unknown as TDocumentDefinitions;
  const safe = doc.name.replace(/[^\w-]+/g, '-').toLowerCase();
  pdfMake.createPdf(def).download(`${safe}-run-sheet.pdf`);
};
