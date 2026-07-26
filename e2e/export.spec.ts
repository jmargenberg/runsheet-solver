import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('runsheet.tourDone', '1'));
  await page.goto('/');
  await expect(page.getByTestId('stats-summary')).toContainText('24 acts');
});

test('show-day metadata is editable and persists', async ({ page }) => {
  await page.getByTestId('meta-venue').fill('Max Watts (CBD)');
  await page.getByTestId('meta-venue').blur();
  await page.reload();
  await expect(page.getByTestId('meta-venue')).toHaveValue('Max Watts (CBD)');
});

test('CSV export round-trips through import, reconstructing the arrangement', async ({ page }) => {
  // make a distinctive edit: shuffle to a new arrangement first
  await page.getByTestId('shuffle').click();
  await expect(page.getByTestId('hist-g0')).toHaveText('0', { timeout: 20_000 });

  // remember the first act of each bucket
  const firstActs: string[] = [];
  for (const bucket of ['early/set1', 'early/set2', 'late/set1', 'late/set2']) {
    const first = page
      .getByTestId(`bucket-${bucket}`)
      .locator('[data-testid^="act-card-"]')
      .first();
    firstActs.push((await first.getAttribute('data-testid')) ?? '');
  }

  // export
  await page.getByTestId('export-menu').click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByTestId('export-csv').click();
  const download = await downloadPromise;
  const path = await download.path();

  // re-import the downloaded file (no new merge questions — names are canonical)
  await page.getByTestId('import-csv').click();
  await page.getByTestId('import-file').setInputFiles(path);
  await expect(page.getByTestId('import-summary')).toContainText('24 classes');
  await expect(page.getByTestId('import-dialog').locator('[data-testid^="namepair-"]')).toHaveCount(
    0,
  );
  await page.getByTestId('import-confirm').click();

  // identical arrangement
  await expect(page.getByTestId('hist-g0')).toHaveText('0');
  for (const [i, bucket] of ['early/set1', 'early/set2', 'late/set1', 'late/set2'].entries()) {
    const first = page
      .getByTestId(`bucket-${bucket}`)
      .locator('[data-testid^="act-card-"]')
      .first();
    await expect(first).toHaveAttribute('data-testid', firstActs[i] ?? '');
  }
});

test('PDF export produces a download', async ({ page }) => {
  await page.getByTestId('export-menu').click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByTestId('export-pdf').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/run-sheet\.pdf$/);
});
