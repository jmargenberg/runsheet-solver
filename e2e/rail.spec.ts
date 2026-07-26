import { test, expect } from '@playwright/test';

// Seeded example = the reference arrangement with 3 known quick changes.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('runsheet.tourDone', '1'));
  await page.goto('/');
  await expect(page.getByTestId('stats-summary')).toContainText('24 acts');
});

test('the cue sheet lists problems worst-first and the histogram counts them', async ({ page }) => {
  const cueList = page.getByTestId('cue-list');
  const entries = cueList.locator('[data-testid^="cue-"]');
  // three hard conflicts first
  await expect(entries.nth(0)).toContainText('QUICK CHANGE');
  await expect(entries.nth(1)).toContainText('QUICK CHANGE');
  await expect(entries.nth(2)).toContainText('QUICK CHANGE');
  await expect(entries.nth(0)).toContainText('Silken Peacock');
  await expect(entries.nth(0)).toContainText('Dirty Jazz → Fan Dance Open');

  // histogram: 3 at gap 0
  await expect(page.getByTestId('hist-g0')).toHaveText('3');
});

test('clicking a cue entry spotlights the performer on the board', async ({ page }) => {
  await page.getByTestId('cue-list').locator('[data-testid^="cue-conflict"]').first().click();
  await expect(
    page.getByTestId('act-card-Dirty Jazz').getByTestId('chip-Silken Peacock'),
  ).toHaveAttribute('data-tracked', 'true');
});

test('clicking an act name opens its panel; lock toggles and persists', async ({ page }) => {
  await page.getByTestId('act-name-Burlesque Boas').click();
  const panel = page.getByTestId('act-panel');
  await expect(panel).toContainText('Burlesque Boas');
  await expect(panel).toContainText('Early show · Set 1 · position 1');
  await expect(panel).toContainText('No rules on this act.');

  await page.getByTestId('act-lock-toggle').click();
  await expect(page.getByTestId('act-card-Burlesque Boas')).toContainText('LOCKED');

  await page.reload();
  await expect(page.getByTestId('act-card-Burlesque Boas')).toContainText('LOCKED');

  // unlock again
  await page.getByTestId('act-name-Burlesque Boas').click();
  await page.getByTestId('act-lock-toggle').click();
  await expect(page.getByTestId('act-card-Burlesque Boas')).not.toContainText('LOCKED');

  // close returns to the cue sheet
  await page.getByTestId('act-panel-close').click();
  await expect(page.getByTestId('cue-list')).toBeVisible();
});

test('cast rows in the act panel track the performer', async ({ page }) => {
  await page.getByTestId('act-name-Dirty Jazz').click();
  await page.getByTestId('panel-cast-Silken Peacock').click();
  await expect(
    page.getByTestId('act-card-Fan Dance Open').getByTestId('chip-Silken Peacock'),
  ).toHaveAttribute('data-tracked', 'true');
});
