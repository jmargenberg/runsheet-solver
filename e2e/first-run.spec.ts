import { test, expect } from '@playwright/test';

// SECRET POLICY (see AGENTS.md): the unlock password must NEVER appear in the
// repo. It comes from the environment — locally via REAL_EXAMPLE_PASSWORD=...,
// in CI via the repository secret of the same name. Without it, the decrypt
// test is skipped (the wrong-password path still runs).
const REAL_EXAMPLE_PASSWORD = process.env.REAL_EXAMPLE_PASSWORD;

test('a brand-new user is seeded with the anonymised example document', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('runsheet.tourDone', '1'));
  await page.goto('/');
  await expect(page.getByTestId('doc-menu-button')).toContainText('Example Showcase (anonymised)');
  // only the early show's half of the sample, seeded in single-show mode
  await expect(page.getByTestId('stats-summary')).toContainText('12 acts');
  await expect(page.getByTestId('stats-summary')).toContainText('113 performers');
  await expect(page.getByTestId('show-mode')).toHaveValue('single');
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

test('a wrong password fails cleanly and loads nothing', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('runsheet.seeded', '1'));
  await page.goto('/');
  await page.getByTestId('import-csv').click();
  await page.getByTestId('load-real-example').click();
  await page.getByTestId('example-password').fill('wrong-password');
  await page.getByTestId('decrypt-confirm').click();
  await expect(page.getByTestId('decrypt-error')).toBeVisible();
});

test('the eye button reveals and re-hides the typed password', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('runsheet.seeded', '1'));
  await page.goto('/');
  await page.getByTestId('import-csv').click();
  await page.getByTestId('load-real-example').click();
  const input = page.getByTestId('example-password');
  await input.fill('peek-a-boo');
  await expect(input).toHaveAttribute('type', 'password');
  await page.getByTestId('toggle-password-visibility').click();
  await expect(input).toHaveAttribute('type', 'text');
  await expect(input).toHaveValue('peek-a-boo');
  await page.getByTestId('toggle-password-visibility').click();
  await expect(input).toHaveAttribute('type', 'password');
});

test('the encrypted real example loads with the right password', async ({ page }) => {
  test.skip(!REAL_EXAMPLE_PASSWORD, 'REAL_EXAMPLE_PASSWORD env var not set');
  await page.addInitScript(() => localStorage.setItem('runsheet.seeded', '1'));
  await page.goto('/');
  await page.getByTestId('import-csv').click();
  await page.getByTestId('load-real-example').click();

  // right password -> roster parses; the four REAL name-variant pairs surface
  await page.getByTestId('example-password').fill(REAL_EXAMPLE_PASSWORD ?? '');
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
