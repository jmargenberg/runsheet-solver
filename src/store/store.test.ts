import { beforeEach, describe, expect, it } from 'vitest';
import { newDocument, useStore } from './store';
import { storage } from '../persistence/storage';

/** Reset localStorage and the store between tests (jsdom provides localStorage). */
const resetStore = () => {
  localStorage.clear();
  localStorage.setItem('runsheet.seeded', '1'); // suppress first-run example seeding
  useStore.setState(useStore.getInitialState(), true);
  useStore.getState().init();
};

describe('document CRUD + persistence', () => {
  beforeEach(resetStore);

  it('creates, persists and opens a document', () => {
    useStore.getState().createDocument('August Showcase');
    const { doc, docIndex, currentDocId } = useStore.getState();
    expect(doc?.name).toBe('August Showcase');
    expect(docIndex).toHaveLength(1);
    expect(currentDocId).toBe(doc?.id);
    // survives a fresh init (simulated reload)
    useStore.setState(useStore.getInitialState(), true);
    useStore.getState().init();
    expect(useStore.getState().doc?.name).toBe('August Showcase');
  });

  it('renames the current document', () => {
    useStore.getState().createDocument('Draft');
    const id = useStore.getState().currentDocId;
    if (!id) throw new Error('no doc');
    useStore.getState().renameDocument(id, 'Final');
    expect(useStore.getState().doc?.name).toBe('Final');
    expect(storage.loadDocument(id)?.name).toBe('Final');
    expect(useStore.getState().docIndex[0]?.name).toBe('Final');
  });

  it('duplicates a document and switches to the copy', () => {
    useStore.getState().createDocument('Original');
    const originalId = useStore.getState().currentDocId;
    useStore.getState().duplicateDocument(originalId!);
    const { doc, docIndex } = useStore.getState();
    expect(doc?.name).toBe('Original copy');
    expect(doc?.id).not.toBe(originalId);
    expect(docIndex).toHaveLength(2);
  });

  it('deletes a document and falls back to the next one', () => {
    useStore.getState().createDocument('A');
    const aId = useStore.getState().currentDocId;
    useStore.getState().createDocument('B');
    const bId = useStore.getState().currentDocId;
    useStore.getState().deleteDocument(bId!);
    expect(useStore.getState().currentDocId).toBe(aId);
    expect(useStore.getState().docIndex).toHaveLength(1);
    expect(storage.loadDocument(bId!)).toBeNull();
  });

  it('deleting the last document leaves an empty state', () => {
    useStore.getState().createDocument('Only');
    useStore.getState().deleteDocument(useStore.getState().currentDocId!);
    expect(useStore.getState().doc).toBeNull();
    expect(useStore.getState().docIndex).toHaveLength(0);
  });
});

describe('edits, history and stars', () => {
  beforeEach(resetStore);

  it('applyEdit records an append-only timeline entry and persists', () => {
    useStore.getState().createDocument('Doc');
    useStore.getState().applyEdit((d) => {
      d.meta = { ...d.meta, venue: 'Max Watts (CBD)' };
    });
    const { doc, timeline, currentDocId } = useStore.getState();
    expect(doc?.meta.venue).toBe('Max Watts (CBD)');
    expect(timeline?.entries).toHaveLength(2);
    expect(storage.loadDocument(currentDocId!)?.meta.venue).toBe('Max Watts (CBD)');
  });

  it('undo/redo walk the timeline and persist the current state', () => {
    useStore.getState().createDocument('Doc');
    useStore.getState().applyEdit((d) => {
      d.meta = { ...d.meta, venue: 'V1' };
    });
    useStore.getState().applyEdit((d) => {
      d.meta = { ...d.meta, venue: 'V2' };
    });
    useStore.getState().undo();
    expect(useStore.getState().doc?.meta.venue).toBe('V1');
    useStore.getState().redo();
    expect(useStore.getState().doc?.meta.venue).toBe('V2');
    // timeline never shortened
    expect(useStore.getState().timeline?.entries).toHaveLength(3);
  });

  it('starring persists across a reload; the working timeline does not', () => {
    useStore.getState().createDocument('Doc');
    useStore.getState().applyEdit((d) => {
      d.meta = { ...d.meta, venue: 'Starred venue' };
    });
    useStore.getState().starCurrent('good version');
    expect(useStore.getState().timeline?.entries).toHaveLength(2);

    // simulate browser session end + reload
    useStore.setState(useStore.getInitialState(), true);
    useStore.getState().init();

    const { stars, timeline } = useStore.getState();
    expect(stars).toHaveLength(1);
    expect(stars[0]?.label).toBe('good version');
    expect(stars[0]?.document.meta.venue).toBe('Starred venue');
    // fresh session: timeline reset to a single entry
    expect(timeline?.entries).toHaveLength(1);
  });

  it('restoring a star pushes a new timeline entry (append-only)', () => {
    useStore.getState().createDocument('Doc');
    useStore.getState().applyEdit((d) => {
      d.meta = { ...d.meta, venue: 'Good' };
    });
    useStore.getState().starCurrent('keep');
    useStore.getState().applyEdit((d) => {
      d.meta = { ...d.meta, venue: 'Experiment' };
    });
    const starId = useStore.getState().stars[0]?.id;
    const before = useStore.getState().timeline?.entries.length ?? 0;
    useStore.getState().restoreStar(starId!);
    expect(useStore.getState().doc?.meta.venue).toBe('Good');
    expect(useStore.getState().timeline?.entries.length).toBe(before + 1);
  });
});

describe('settings persistence', () => {
  beforeEach(resetStore);

  it('updateSettings persists and survives reload', () => {
    useStore.getState().updateSettings((s) => {
      s.solverTimeBoxMs = 5000;
    });
    useStore.setState(useStore.getInitialState(), true);
    useStore.getState().init();
    expect(useStore.getState().settings.solverTimeBoxMs).toBe(5000);
  });
});

describe('newDocument', () => {
  it('creates an empty balanced document', () => {
    const d = newDocument('X', 123);
    expect(d.createdAt).toBe(123);
    expect(Object.keys(d.acts)).toHaveLength(0);
    expect(d.arrangement.buckets['early/set1']).toEqual([]);
  });
});
