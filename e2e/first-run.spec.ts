import { test, expect } from '@playwright/test';

const REAL_EXAMPLE_PASSWORD = 'REDACTED-ROTATED';

test('a brand-new user is seeded with the anonymised example document', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('runsheet.tourDone', '1'));
  await page.goto('/');
  await expect(page.getByTestId('doc-menu-button')).toContainText('Example Showcase (anonymised)');
  await expect(page.getByTestId('stats-summary')).toContainText('24 acts');
  await expect(page.getByTestId('stats-summary')).toContainText('193 performers');
  // the example is not re-seeded after the user deletes it
  await page.getByTestId('doc-menu-button').click();
  await page.getByTestId('delete-doc').click();
  await page.getByTestId('delete-doc-confirm').click();
  await page.reload();
  await expect(page.getByTestId('empty-new-doc')).toBeVisible();
});

test('the import dialog offers the example CSV as a download', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('runsheet.tourDone', '1'));
  await page.goto('/');
  await page.getByTestId('import-csv').click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByTestId('download-example').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('example-runsheet.csv');
});

test('the encrypted real example loads with the right password only', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('runsheet.seeded', '1'));
  await page.goto('/');
  await page.getByTestId('import-csv').click();
  await page.getByTestId('load-real-example').click();

  // wrong password -> clean error, nothing loads
  await page.getByTestId('example-password').fill('wrong-password');
  await page.getByTestId('decrypt-confirm').click();
  await expect(page.getByTestId('decrypt-error')).toBeVisible();

  // right password -> roster parses; the four REAL name-variant pairs surface
  await page.getByTestId('example-password').fill(REAL_EXAMPLE_PASSWORD);
  await page.getByTestId('decrypt-confirm').click();
  await expect(page.getByTestId('import-summary')).toContainText('24 classes');
  const pairs = page.getByTestId('import-dialog').locator('[data-testid^="namepair-"]');
  await expect(pairs).toHaveCount(4);
  for (const pair of await pairs.all()) {
    await pair.getByTestId('pair-merge').click();
  }
  await page.getByTestId('import-confirm').click();
  await expect(page.getByTestId('stats-summary')).toContainText('24 acts');
  await expect(page.getByTestId('stats-summary')).toContainText('193 performers');
  await expect(page.getByTestId('doc-menu-button')).toContainText(
    '2026-august-cherry-poppers-running-order',
  );
});
