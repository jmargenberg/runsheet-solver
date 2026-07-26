import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('runsheet.tourDone', '1'));
  await page.goto('/');
  await expect(page.getByTestId('stats-summary')).toContainText('24 acts');
});

test('star a state, keep working, restore the star; stars survive reload', async ({ page }) => {
  // label + star the pristine state
  await page.getByTestId('star').click();
  await page.getByTestId('star-label').fill('pristine');
  await page.getByTestId('star-save').click();
  await expect(page.getByTestId('star-item-pristine')).toBeVisible();
  await page.getByTestId('star').click(); // close menu

  // work: shuffle away the conflicts
  await page.getByTestId('shuffle').click();
  await expect(page.getByTestId('hist-g0')).toHaveText('0', { timeout: 20_000 });

  // restore the starred state — conflicts return
  await page.getByTestId('star').click();
  await page.getByTestId('star-restore').click();
  await expect(page.getByTestId('hist-g0')).toHaveText('3');

  // restore pushed forward — undo steps BACK to the shuffled state (append-only)
  await page.getByTestId('undo').click();
  await expect(page.getByTestId('hist-g0')).toHaveText('0');

  // stars persist across reload; the working timeline does not
  await page.reload();
  await expect(page.getByTestId('stats-summary')).toContainText('24 acts');
  await page.getByTestId('star').click();
  await expect(page.getByTestId('star-item-pristine')).toBeVisible();
  await expect(page.getByTestId('undo')).toBeDisabled();
});

test('stars can be removed', async ({ page }) => {
  await page.getByTestId('star').click();
  await page.getByTestId('star-label').fill('temp');
  await page.getByTestId('star-save').click();
  await expect(page.getByTestId('star-item-temp')).toBeVisible();
  await page.getByTestId('star-remove').click();
  await expect(page.getByTestId('star-item-temp')).not.toBeVisible();
});
