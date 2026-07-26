import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './store';
import { parseRoster } from '../domain/csv';

const resetStore = () => {
  localStorage.clear();
  localStorage.setItem('runsheet.seeded', '1'); // suppress first-run example seeding
  useStore.setState(useStore.getInitialState(), true);
  useStore.getState().init();
};

// Amy: 3 classes, Beth: 2, Cara: 1
const roster = parseRoster(
  [
    ['Class A', 'Class B', 'Class C'],
    ['Amy Aardvark', 'Amy Aardvark', 'Amy Aardvark'],
    ['Beth Bison', 'Beth Bison', 'Cara Cat'],
  ],
  'columns',
);

const performerByName = (name: string) =>
  Object.values(useStore.getState().doc?.performers ?? {}).find((p) => p.name === name);

describe('per-performer settings (§4.2, §4.3)', () => {
  beforeEach(() => {
    resetStore();
    useStore.getState().commitImport(roster, []);
  });

  it('setPerformerPref marks the performer as manually overridden', () => {
    const amy = performerByName('Amy Aardvark');
    expect(amy?.singleShowPref).toBe('medium'); // 3 classes -> default medium
    useStore.getState().setPerformerPref(amy!.id, 'none');
    const after = performerByName('Amy Aardvark');
    expect(after?.singleShowPref).toBe('none');
    expect(after?.prefOverridden).toBe(true);
  });

  it('toggleHeavyChange flips exactly one enrolment', () => {
    const beth = performerByName('Beth Bison');
    const actId = beth!.enrolments[0]!.actId;
    useStore.getState().toggleHeavyChange(beth!.id, actId);
    const after = performerByName('Beth Bison');
    expect(after?.enrolments.find((e) => e.actId === actId)?.heavyChange).toBe(true);
    expect(after?.enrolments.filter((e) => e.heavyChange)).toHaveLength(1);
    useStore.getState().toggleHeavyChange(beth!.id, actId);
    expect(performerByName('Beth Bison')?.enrolments.some((e) => e.heavyChange)).toBe(false);
  });

  it('updatePrefThresholds re-applies defaults, but never to overridden performers', () => {
    const amy = performerByName('Amy Aardvark');
    const beth = performerByName('Beth Bison');
    useStore.getState().setPerformerPref(beth!.id, 'none'); // manual override

    // raise the High threshold so 3-class Amy becomes High by default
    useStore.getState().updatePrefThresholds({ high: 3, medium: 5 });

    expect(performerByName('Amy Aardvark')?.singleShowPref).toBe('high');
    expect(performerByName('Beth Bison')?.singleShowPref).toBe('none'); // untouched
    expect(useStore.getState().settings.prefThresholds).toEqual({ high: 3, medium: 5 });
    // amy stays un-overridden so future re-defaults still reach her
    expect(performerByName('Amy Aardvark')?.prefOverridden).toBe(false);
    void amy;
  });

  it('settings persist across reload; overrides survive re-import', () => {
    const amy = performerByName('Amy Aardvark');
    useStore.getState().setPerformerPref(amy!.id, 'none');
    useStore.getState().updatePrefThresholds({ high: 4, medium: 6 });

    // reload
    useStore.setState(useStore.getInitialState(), true);
    useStore.getState().init();
    expect(useStore.getState().settings.prefThresholds).toEqual({ high: 4, medium: 6 });

    // re-import: Amy keeps her manual 'none' despite defaults saying 'high'
    useStore.getState().commitImport(roster, []);
    const after = performerByName('Amy Aardvark');
    expect(after?.singleShowPref).toBe('none');
    expect(after?.prefOverridden).toBe(true);
  });
});
