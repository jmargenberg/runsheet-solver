import { beforeEach, describe, expect, it } from 'vitest';
import { newDocument, useStore } from './store';
import { storage } from '../persistence/storage';
import { parseRoster } from '../domain/csv';
import type { RunDocument } from '../domain/model';

const resetStore = () => {
  localStorage.clear();
  localStorage.setItem('runsheet.seeded', '1'); // suppress first-run example seeding
  useStore.setState(useStore.getInitialState(), true);
  useStore.getState().init();
};

/** Four classes -> canonical layout puts one act in each of the four buckets. */
const fourClassRoster = parseRoster(
  [
    ['Class A', 'Class B', 'Class C', 'Class D'],
    ['Amy Aardvark', 'Beth Bison', 'Cara Cat', 'Dana Deer'],
  ],
  'columns',
);

describe('showMode backwards compatibility', () => {
  beforeEach(resetStore);

  it('a stored document without showMode loads as both-shows mode', () => {
    useStore.getState().createDocument('Legacy');
    const id = useStore.getState().currentDocId;
    if (!id) throw new Error('no doc');
    // simulate a document written by the pre-feature app
    const key = `runsheet.doc.${id}`;
    const raw = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, unknown>;
    delete raw.showMode;
    delete raw.showsLocked;
    localStorage.setItem(key, JSON.stringify(raw));
    const loaded = storage.loadDocument(id);
    expect(loaded?.showMode).toBe('both');
    expect(loaded?.showsLocked).toBe(false);
  });

  it('a starred snapshot without showMode loads as both-shows mode', () => {
    useStore.getState().createDocument('Legacy');
    useStore.getState().starCurrent('pre-feature star');
    const id = useStore.getState().currentDocId;
    if (!id) throw new Error('no doc');
    const key = `runsheet.stars.${id}`;
    const raw = JSON.parse(localStorage.getItem(key) ?? '[]') as {
      document: Record<string, unknown>;
    }[];
    for (const star of raw) delete star.document.showMode;
    localStorage.setItem(key, JSON.stringify(raw));
    const stars = storage.loadStars(id);
    expect(stars[0]?.document.showMode).toBe('both');
  });

  it('new documents default to single-show mode', () => {
    expect(newDocument('X', 1).showMode).toBe('single');
    useStore.getState().createDocument('Fresh');
    expect(useStore.getState().doc?.showMode).toBe('single');
  });
});

describe('setShowMode', () => {
  beforeEach(resetStore);

  /** A two-show document with one act in each of the four buckets. */
  const importFourActs = (): RunDocument => {
    useStore.getState().createDocument('four-acts');
    useStore.getState().setShowMode('both'); // new docs default to single now
    useStore.getState().commitImport(fourClassRoster, []);
    const doc = useStore.getState().doc;
    if (!doc) throw new Error('no doc');
    return doc;
  };

  it('both -> single merges late sets after early sets, order kept, late emptied', () => {
    const doc = importFourActs();
    const expectSet1 = [
      ...doc.arrangement.buckets['early/set1'],
      ...doc.arrangement.buckets['late/set1'],
    ];
    const expectSet2 = [
      ...doc.arrangement.buckets['early/set2'],
      ...doc.arrangement.buckets['late/set2'],
    ];
    useStore.getState().setShowMode('single');
    const next = useStore.getState().doc;
    expect(next?.showMode).toBe('single');
    expect(next?.arrangement.buckets['early/set1']).toEqual(expectSet1);
    expect(next?.arrangement.buckets['early/set2']).toEqual(expectSet2);
    expect(next?.arrangement.buckets['late/set1']).toEqual([]);
    expect(next?.arrangement.buckets['late/set2']).toEqual([]);
  });

  it('both -> single clears the doc show lock and per-act mustBeInShow rules', () => {
    const doc = importFourActs();
    const actId = doc.arrangement.buckets['late/set1'][0];
    if (!actId) throw new Error('no late act');
    useStore.getState().setShowsLocked(true);
    useStore.getState().addConstraint(actId, {
      type: 'mustBeInShow',
      show: 'late',
      priority: 'critical',
    });
    useStore.getState().addConstraint(actId, {
      type: 'preferOpening',
      priority: 'low',
    });
    useStore.getState().setShowMode('single');
    const next = useStore.getState().doc;
    expect(next?.showsLocked).toBe(false);
    // the show pin is stripped; unrelated rules survive
    expect(next?.acts[actId]?.constraints).toEqual([{ type: 'preferOpening', priority: 'low' }]);
  });

  it('the whole switch is one timeline entry and one undo restores everything', () => {
    const doc = importFourActs();
    const actId = doc.arrangement.buckets['late/set1'][0];
    if (!actId) throw new Error('no late act');
    useStore.getState().setShowsLocked(true);
    useStore.getState().addConstraint(actId, {
      type: 'mustBeInShow',
      show: 'late',
      priority: 'critical',
    });
    const before = useStore.getState().doc;
    const entriesBefore = useStore.getState().timeline?.entries.length ?? 0;

    useStore.getState().setShowMode('single');
    expect(useStore.getState().timeline?.entries.length).toBe(entriesBefore + 1);

    useStore.getState().undo();
    const restored = useStore.getState().doc;
    expect(restored?.showMode).toBe('both');
    expect(restored?.showsLocked).toBe(true);
    expect(restored?.arrangement).toEqual(before?.arrangement);
    expect(restored?.acts[actId]?.constraints).toHaveLength(1);

    useStore.getState().redo();
    expect(useStore.getState().doc?.showMode).toBe('single');
    expect(useStore.getState().doc?.arrangement.buckets['late/set1']).toEqual([]);
  });

  it('single -> both flips the mode without touching the arrangement', () => {
    importFourActs();
    useStore.getState().setShowMode('single');
    const merged = useStore.getState().doc?.arrangement;
    useStore.getState().setShowMode('both');
    const next = useStore.getState().doc;
    expect(next?.showMode).toBe('both');
    expect(next?.arrangement).toEqual(merged);
  });

  it('setting the current mode again is a no-op (no history entry)', () => {
    importFourActs();
    const entries = useStore.getState().timeline?.entries.length;
    useStore.getState().setShowMode('both');
    expect(useStore.getState().timeline?.entries.length).toBe(entries);
  });

  it('the mode persists to storage', () => {
    importFourActs();
    useStore.getState().setShowMode('single');
    const id = useStore.getState().currentDocId;
    if (!id) throw new Error('no doc');
    expect(storage.loadDocument(id)?.showMode).toBe('single');
  });
});

describe('commitImport into a single-mode document', () => {
  beforeEach(resetStore);

  it('normalises the canonical split so late buckets stay empty', () => {
    useStore.getState().createDocument('Single');
    useStore.getState().setShowMode('single');
    useStore.getState().commitImport(fourClassRoster, []);
    const doc = useStore.getState().doc;
    expect(doc?.showMode).toBe('single');
    expect(doc?.arrangement.buckets['late/set1']).toEqual([]);
    expect(doc?.arrangement.buckets['late/set2']).toEqual([]);
    expect(
      (doc?.arrangement.buckets['early/set1'].length ?? 0) +
        (doc?.arrangement.buckets['early/set2'].length ?? 0),
    ).toBe(4);
  });

  it('normalises explicit [Late Set N] header tags too', () => {
    const tagged = parseRoster(
      [
        ['Class A [Early Set 1]', 'Class B [Late Set 1]', 'Class C [Late Set 2]'],
        ['Amy Aardvark', 'Beth Bison', 'Cara Cat'],
      ],
      'columns',
    );
    useStore.getState().createDocument('Single');
    useStore.getState().setShowMode('single');
    useStore.getState().commitImport(tagged, []);
    const doc = useStore.getState().doc;
    const names = (bucket: 'early/set1' | 'early/set2') =>
      doc?.arrangement.buckets[bucket].map((id) => doc.acts[id]?.name);
    expect(doc?.arrangement.buckets['late/set1']).toEqual([]);
    expect(doc?.arrangement.buckets['late/set2']).toEqual([]);
    // late-tagged classes land after the early ones in the matching set
    expect(names('early/set1')).toEqual(['Class A', 'Class B']);
    expect(names('early/set2')).toEqual(['Class C']);
  });
});
