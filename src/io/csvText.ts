/** papaparse at the I/O edge: raw CSV text <-> string[][] (D-CSV). */
import Papa from 'papaparse';

export const tokeniseCsv = (text: string): string[][] => {
  const result = Papa.parse<string[]>(text, { skipEmptyLines: false });
  return result.data;
};

export const toCsvText = (rows: readonly (readonly string[])[]): string =>
  Papa.unparse(rows.map((r) => [...r]));
