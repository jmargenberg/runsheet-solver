import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('runsheet.tourDone', '1'));
  await page.goto('/');
  await expect(page.getByTestId('stats-summary')).toContainText('12 acts');
});

test('all anchored popovers close on outside click and on Escape', async ({ page }) => {
  // document menu
  await page.getByTestId('doc-menu-button').click();
  await expect(page.getByTestId('doc-menu')).toBeVisible();
  await page.getByTestId('stats-summary').click();
  await expect(page.getByTestId('doc-menu')).not.toBeVisible();

  // export menu
  await page.getByTestId('export-menu').click();
  await expect(page.getByTestId('export-pdf')).toBeVisible();
  await page.getByTestId('stats-summary').click();
  await expect(page.getByTestId('export-pdf')).not.toBeVisible();

  // star / history menu
  await page.getByTestId('star').click();
  await expect(page.getByTestId('star-menu')).toBeVisible();
  await page.getByTestId('stats-summary').click();
  await expect(page.getByTestId('star-menu')).not.toBeVisible();

  // Escape too
  await page.getByTestId('doc-menu-button').click();
  await expect(page.getByTestId('doc-menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('doc-menu')).not.toBeVisible();
});

test('the card corner lock toggles the position lock directly', async ({ page }) => {
  const card = page.getByTestId('act-card-Burlesque Boas');
  await expect(card).not.toContainText('LOCKED');
  await page.getByTestId('card-lock-Burlesque Boas').click();
  await expect(card).toContainText('LOCKED');
  // reflected in the act panel
  await page.getByTestId('act-name-Burlesque Boas').click();
  await expect(page.getByTestId('act-lock-toggle')).toContainText('LOCKED');
  // unlock from the card again
  await page.getByTestId('card-lock-Burlesque Boas').click();
  await expect(card).not.toContainText('LOCKED');
});
