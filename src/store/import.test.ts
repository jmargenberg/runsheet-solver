import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { parseRoster } from '../domain/csv';
import type { PerformerId } from '../domain/ids';

const resetStore = () => {
  localStorage.clear();
  localStorage.setItem('runsheet.seeded', '1'); // suppress first-run example seeding
  useStore.setState(useStore.getInitialState(), true);
  useStore.getState().init();
};

const roster = parseRoster(
  [
    ['Class A', 'Class B'],
    ['Amy Aardvark', 'Amy Aardvark'],
    ['Beth Bison', 'Beth Bision'],
  ],
  'columns',
);

describe('commitImport', () => {
  beforeEach(resetStore);

  it('creates a document when none exists and populates it', () => {
    useStore.getState().commitImport(roster, [], 'my-import');
    const { doc } = useStore.getState();
    expect(doc?.name).toBe('my-import');
    expect(Object.keys(doc?.acts ?? {})).toHaveLength(2);
    expect(doc?.roster?.classes).toHaveLength(2);
    expect(doc?.rosterActIds).toHaveLength(2);
  });

  it('applies merge decisions and persists them on the document', () => {
    useStore
      .getState()
      .commitImport(roster, [{ nameA: 'Beth Bison', nameB: 'Beth Bision', decision: 'merge' }]);
    const { doc } = useStore.getState();
    expect(Object.keys(doc?.performers ?? {})).toHaveLength(2); // Amy + merged Beth
    expect(doc?.mergeDecisions).toHaveLength(1);
  });

  it('re-import carries over manual performer overrides by name (§4.2)', () => {
    useStore.getState().commitImport(roster, []);
    const before = useStore.getState().doc;
    const amyId = Object.values(before?.performers ?? {}).find(
      (p) => p.name === 'Amy Aardvark',
    )?.id;
    // manual override
    useStore.getState().applyEdit((d) => {
      const amy = d.performers[amyId as PerformerId];
      if (amy) {
        amy.singleShowPref = 'none';
        amy.prefOverridden = true;
      }
    });
    // re-import the same roster
    useStore.getState().commitImport(roster, []);
    const after = useStore.getState().doc;
    const amy = Object.values(after?.performers ?? {}).find((p) => p.name === 'Amy Aardvark');
    expect(amy?.singleShowPref).toBe('none');
    expect(amy?.prefOverridden).toBe(true);
  });
});

describe('applyMergeReview', () => {
  beforeEach(resetStore);

  it('rebuilds performers with stable act ids when a decision changes', () => {
    useStore
      .getState()
      .commitImport(roster, [{ nameA: 'Beth Bison', nameB: 'Beth Bision', decision: 'merge' }]);
    const actIdsBefore = useStore.getState().doc?.rosterActIds;
    expect(Object.keys(useStore.getState().doc?.performers ?? {})).toHaveLength(2);

    useStore
      .getState()
      .applyMergeReview([{ nameA: 'Beth Bison', nameB: 'Beth Bision', decision: 'separate' }]);
    const doc = useStore.getState().doc;
    expect(Object.keys(doc?.performers ?? {})).toHaveLength(3);
    expect(doc?.rosterActIds).toEqual(actIdsBefore);
    // acts untouched
    expect(Object.keys(doc?.acts ?? {})).toHaveLength(2);
  });
});
