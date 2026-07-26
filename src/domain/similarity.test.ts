import { describe, expect, it } from 'vitest';
import {
  editDistance,
  findNearDuplicatePairs,
  isNearDuplicate,
  pairKey,
  phoneticKey,
  soundex,
} from './similarity';

describe('editDistance (Damerau–Levenshtein)', () => {
  it('counts a transposition as one edit', () => {
    expect(editDistance('tahlia', 'tahila')).toBe(1);
  });
  it('counts a dropped letter as one edit', () => {
    expect(editDistance('chloe', 'choe')).toBe(1);
    expect(editDistance('kaitlind', 'katlind')).toBe(1);
    expect(editDistance('partridge', 'patridge')).toBe(1);
  });
  it('is zero only for identical strings', () => {
    expect(editDistance('abc', 'abc')).toBe(0);
    expect(editDistance('abc', 'abd')).toBe(1);
  });
});

describe('soundex / phoneticKey', () => {
  it('gives sound-alike spellings the same code', () => {
    expect(soundex('Robert')).toBe(soundex('Rupert'));
    expect(phoneticKey('Kaitlind Pita')).toBe(phoneticKey('Katlind Pita'));
  });
});

describe('the four §4.1 fixture pairs are caught', () => {
  it.each([
    ['Tahlia Crossley', 'Tahila Crossley'],
    ['Kaitlind Pita', 'Katlind Pita'],
    ['Alysia Partridge', 'Alysia Patridge'],
    ['Chloe Green', 'Choe Green'],
    // and their anonymised counterparts in the tracked fixture
    ['Lavish Mongoose', 'Lavish Mogoose'],
    ['Noble Osprey', 'Noble Osrey'],
    ['Effervescent Dingo', 'Effervescent Digo'],
    ['Sapphire Hedgehog', 'Sapphire Hegehog'],
  ])('%s ~ %s', (a, b) => {
    expect(isNearDuplicate(a, b)).toBe(true);
  });
});

describe('clearly distinct names are not flagged', () => {
  it.each([
    ['Kayla Hartland', 'Olivia Fall'],
    ['Megan Ariss', 'Marie Modrego'],
    ['James Baxter', 'Louise Baxter'],
    ['Sola Bloom', 'Melanie Blum'],
  ])('%s vs %s', (a, b) => {
    expect(isNearDuplicate(a, b)).toBe(false);
  });
});

describe('findNearDuplicatePairs', () => {
  it('finds exactly the planted pairs in a mixed list', () => {
    const names = [
      'Tahlia Crossley',
      'Kayla Hartland',
      'Tahila Crossley',
      'Olivia Fall',
      'Chloe Green',
      'Choe Green',
      'Chloe Green', // exact duplicate should not create extra pairs
    ];
    const pairs = findNearDuplicatePairs(names);
    const keys = pairs.map((p) => pairKey(p.a, p.b)).sort();
    expect(keys).toEqual(
      [pairKey('Tahlia Crossley', 'Tahila Crossley'), pairKey('Chloe Green', 'Choe Green')].sort(),
    );
  });
});
