import { expect, type Page } from '@playwright/test';

/** New documents (including the seeded example) start in single-show mode.
 *  Specs that exercise two-show behaviour call this to switch the current doc
 *  to 'both' and rebuild the canonical four-bucket layout from the roster
 *  order — byte-identical to what the seed/import produced when 'both' was
 *  the default, so existing act-name/bucket assertions keep holding.
 *  One applyEdit call = exactly ONE history entry. */
export const useTwoShowLayout = async (page: Page) => {
  await page.evaluate(() => {
    interface Draft {
      showMode: 'both' | 'single';
      arrangement: { buckets: Record<string, string[]> };
    }
    interface StoreShape {
      getState: () => {
        doc: { rosterActIds: string[] } | null;
        applyEdit: (recipe: (draft: Draft) => void) => void;
      };
    }
    const store = (window as unknown as { __store: StoreShape }).__store;
    const doc = store.getState().doc;
    if (!doc) throw new Error('no document to lay out');
    const ids = [...doc.rosterActIds];
    const n = ids.length;
    const early = Math.ceil(n / 2);
    const late = n - early;
    const sizes = [
      Math.ceil(early / 2),
      early - Math.ceil(early / 2),
      Math.ceil(late / 2),
      late - Math.ceil(late / 2),
    ];
    const keys = ['early/set1', 'early/set2', 'late/set1', 'late/set2'];
    const buckets: Record<string, string[]> = {};
    let offset = 0;
    keys.forEach((k, i) => {
      buckets[k] = ids.slice(offset, offset + (sizes[i] ?? 0));
      offset += sizes[i] ?? 0;
    });
    store.getState().applyEdit((draft) => {
      draft.showMode = 'both';
      draft.arrangement = { buckets };
    });
  });
  await expect(page.getByText('LATE SHOW', { exact: true })).toBeVisible();
};
