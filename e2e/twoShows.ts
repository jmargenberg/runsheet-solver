import { expect, type Page } from '@playwright/test';
import { join } from 'node:path';

export const FIXTURE = join(
  process.cwd(),
  'docs/reference/2026-august-cherry-poppers-running-order.anon.csv',
);

/** Import the full 24-class reference CSV, merging all near-duplicate pairs. */
export const importFixture = async (page: Page) => {
  await page.getByTestId('import-csv').click();
  await page.getByTestId('import-file').setInputFiles(FIXTURE);
  const pairs = page.getByTestId('import-dialog').locator('[data-testid^="namepair-"]');
  await expect(pairs).toHaveCount(4);
  for (const pair of await pairs.all()) {
    await pair.getByTestId('pair-merge').click();
  }
  await page.getByTestId('import-confirm').click();
  await expect(page.getByTestId('stats-summary')).toContainText('24 acts');
};

/** New documents (including the seeded example) start in single-show mode.
 *  Specs that exercise two-show behaviour call this to switch the current doc
 *  to 'both' and rebuild the canonical four-bucket layout from the roster
 *  order — byte-identical to what the seed/import produced when 'both' was
 *  the default, so existing act-name/bucket assertions keep holding.
 *  One applyEdit call = exactly ONE history entry. */
export const applyTwoShowLayout = async (page: Page) => {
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

/** Standard setup for specs written against the 24-act two-show reference
 *  board (3 known quick changes): skip seeding, import the fixture, restore
 *  the canonical two-show layout. */
export const gotoTwoShowReference = async (page: Page) => {
  await page.addInitScript(() => {
    localStorage.setItem('runsheet.seeded', '1');
    localStorage.setItem('runsheet.tourDone', '1');
  });
  await page.goto('/');
  await importFixture(page);
  await applyTwoShowLayout(page);
};
