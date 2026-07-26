import { test, expect } from '@playwright/test';
import { join } from 'node:path';

const FIXTURE = join(
  process.cwd(),
  'docs/reference/2026-august-cherry-poppers-running-order.anon.csv',
);

test.beforeEach(async ({ page }) => {
  // suppress first-run example seeding; these specs need a clean slate
  await page.addInitScript(() => {
    localStorage.setItem('runsheet.seeded', '1');
    localStorage.setItem('runsheet.tourDone', '1');
  });
  await page.goto('/');
});

test('import the reference CSV, resolve the merge review, and see the roster', async ({ page }) => {
  await page.getByTestId('import-csv').click();
  await page.getByTestId('import-file').setInputFiles(FIXTURE);

  // summary shows the parsed shape
  await expect(page.getByTestId('import-summary')).toContainText('24 classes');
  await expect(page.getByTestId('import-summary')).toContainText('274 names');

  // exactly four near-duplicate pairs to resolve; Import disabled until decided
  const pairs = page.getByTestId('import-dialog').locator('[data-testid^="namepair-"]');
  await expect(pairs).toHaveCount(4);
  await expect(page.getByTestId('import-confirm')).toBeDisabled();

  for (const pair of await pairs.all()) {
    await pair.getByTestId('pair-merge').click();
  }
  await page.getByTestId('import-confirm').click();

  // merged: 193 canonical performers across 24 acts, balanced 12/12
  await expect(page.getByTestId('stats-summary')).toContainText('24 acts');
  await expect(page.getByTestId('stats-summary')).toContainText('193 performers');
  await expect(page.getByTestId('stats-summary')).toContainText('balance 12/12');

  // document was created from the file name
  await expect(page.getByTestId('doc-menu-button')).toContainText(
    '2026-august-cherry-poppers-running-order',
  );
});

test('the merge review is reachable later and re-decidable', async ({ page }) => {
  // import, merging all pairs
  await page.getByTestId('import-csv').click();
  await page.getByTestId('import-file').setInputFiles(FIXTURE);
  const pairs = page.getByTestId('import-dialog').locator('[data-testid^="namepair-"]');
  await expect(pairs).toHaveCount(4);
  for (const pair of await pairs.all()) {
    await pair.getByTestId('pair-merge').click();
  }
  await page.getByTestId('import-confirm').click();
  await expect(page.getByTestId('stats-summary')).toContainText('193 performers');

  // reopen the review; all four pairs are listed with their decisions
  await page.getByTestId('names-review').click();
  const reviewPairs = page.getByTestId('names-dialog').locator('[data-testid^="namepair-"]');
  await expect(reviewPairs).toHaveCount(4);

  // flip one pair to keep-separate -> 194 performers
  await reviewPairs.first().getByTestId('pair-separate').click();
  await page.getByTestId('names-save').click();
  await expect(page.getByTestId('stats-summary')).toContainText('194 performers');
});

test('re-importing the same file does not re-ask decided pairs', async ({ page }) => {
  await page.getByTestId('import-csv').click();
  await page.getByTestId('import-file').setInputFiles(FIXTURE);
  const pairs = page.getByTestId('import-dialog').locator('[data-testid^="namepair-"]');
  await expect(pairs).toHaveCount(4);
  for (const pair of await pairs.all()) {
    await pair.getByTestId('pair-merge').click();
  }
  await page.getByTestId('import-confirm').click();

  // second import of the same file: no pairs to decide, import ready immediately
  await page.getByTestId('import-csv').click();
  await page.getByTestId('import-file').setInputFiles(FIXTURE);
  await expect(page.getByTestId('import-summary')).toContainText('24 classes');
  await expect(page.getByTestId('import-dialog').locator('[data-testid^="namepair-"]')).toHaveCount(
    0,
  );
  await expect(page.getByTestId('import-confirm')).toBeEnabled();
  await page.getByTestId('import-confirm').click();
  await expect(page.getByTestId('stats-summary')).toContainText('193 performers');
});
