/** Near-duplicate name detection (spec §4.1/§8): Damerau–Levenshtein distance
 *  catches transpositions (Tahlia/Tahila) and dropped letters (Chloe/Choe);
 *  a Soundex-style phonetic key widens the net for sound-alike spellings.
 *  Dependency-free and pure (D-SIMILARITY). */
/* eslint-disable @typescript-eslint/no-non-null-assertion --
   index arithmetic over a preallocated distance matrix and validated loops;
   every access is within bounds by construction. */

export const normaliseName = (s: string): string => s.trim().replace(/\s+/g, ' ').toLowerCase();

/** Damerau–Levenshtein distance (optimal string alignment variant). */
export const editDistance = (a: string, b: string): number => {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  // (m+1) x (n+1) matrix, flattened
  const w = n + 1;
  const d = new Array<number>((m + 1) * w);
  for (let i = 0; i <= m; i++) d[i * w] = i;
  for (let j = 0; j <= n; j++) d[j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(
        d[(i - 1) * w + j]! + 1, // deletion
        d[i * w + j - 1]! + 1, // insertion
        d[(i - 1) * w + j - 1]! + cost, // substitution
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, d[(i - 2) * w + j - 2]! + 1); // transposition
      }
      d[i * w + j] = best;
    }
  }
  return d[m * w + n]!;
};

/** Classic Soundex code for a single word. */
export const soundex = (word: string): string => {
  const s = word.toLowerCase().replace(/[^a-z]/g, '');
  if (s === '') return '';
  const codes: Record<string, string> = {
    b: '1',
    f: '1',
    p: '1',
    v: '1',
    c: '2',
    g: '2',
    j: '2',
    k: '2',
    q: '2',
    s: '2',
    x: '2',
    z: '2',
    d: '3',
    t: '3',
    l: '4',
    m: '5',
    n: '5',
    r: '6',
  };
  const first = s[0]!;
  let out = first.toUpperCase();
  let prev = codes[first] ?? '';
  for (let i = 1; i < s.length && out.length < 4; i++) {
    const ch = s[i]!;
    const code = codes[ch] ?? '';
    if (code !== '' && code !== prev) out += code;
    if (ch !== 'h' && ch !== 'w') prev = code;
  }
  return out.padEnd(4, '0');
};

/** Phonetic key for a full name: per-word Soundex, joined. */
export const phoneticKey = (name: string): string =>
  normaliseName(name).split(' ').map(soundex).join(' ');

export interface NamePair {
  readonly a: string; // display form (first-seen casing)
  readonly b: string;
}

/** Stable key for a pair of names, independent of order. */
export const pairKey = (a: string, b: string): string => {
  const [x, y] = [normaliseName(a), normaliseName(b)].sort();
  return `${x}::${y}`;
};

/** Are two distinct names similar enough to ask the organiser about? */
export const isNearDuplicate = (a: string, b: string): boolean => {
  const na = normaliseName(a);
  const nb = normaliseName(b);
  if (na === nb) return false;
  const dist = editDistance(na, nb);
  if (dist <= 2) return true;
  return dist <= 3 && phoneticKey(na) === phoneticKey(nb);
};

/** All near-duplicate pairs among a set of distinct display names. */
export const findNearDuplicatePairs = (names: readonly string[]): NamePair[] => {
  // dedupe by normalised form, keeping first-seen display casing
  const seen = new Map<string, string>();
  for (const n of names) {
    const key = normaliseName(n);
    if (!seen.has(key)) seen.set(key, n.trim().replace(/\s+/g, ' '));
  }
  const distinct = [...seen.values()];
  const pairs: NamePair[] = [];
  for (let i = 0; i < distinct.length; i++) {
    for (let j = i + 1; j < distinct.length; j++) {
      const a = distinct[i]!;
      const b = distinct[j]!;
      if (isNearDuplicate(a, b)) pairs.push({ a, b });
    }
  }
  return pairs;
};
