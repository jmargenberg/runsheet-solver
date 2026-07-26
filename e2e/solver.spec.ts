import { test, expect } from '@playwright/test';

// Seeded example: 24 acts, 3 known hard conflicts — all fixable.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('runsheet.tourDone', '1'));
  await page.goto('/');
  await expect(page.getByTestId('stats-summary')).toContainText('24 acts');
});

test('Shuffle clears the hard conflicts and keeps Tier-1 balance', async ({ page }) => {
  await expect(page.getByTestId('hist-g0')).toHaveText('3');

  await page.getByTestId('shuffle').click();

  await expect(page.getByTestId('hist-g0')).toHaveText('0', { timeout: 20_000 });
  await expect(page.getByTestId('stat-quick')).toContainText('0 quick changes');
  for (const bucket of ['early/set1', 'early/set2', 'late/set1', 'late/set2']) {
    await expect(page.getByTestId(`bucket-count-${bucket}`)).toHaveText('6 acts');
  }
  // one history entry: a single undo returns to the original arrangement
  await page.getByTestId('undo').click();
  await expect(page.getByTestId('hist-g0')).toHaveText('3');
});

test('locked acts do not move when shuffling', async ({ page }) => {
  // lock the current opener
  await page.getByTestId('act-name-Burlesque Boas').click();
  await page.getByTestId('act-lock-toggle').click();
  await expect(page.getByTestId('act-card-Burlesque Boas')).toContainText('LOCKED');
  await page.getByTestId('act-panel-close').click(); // back to cue sheet + histogram

  await page.getByTestId('shuffle').click();
  await expect(page.getByTestId('hist-g0')).toHaveText('0', { timeout: 20_000 });

  // still the first card of early set 1
  const cards = page.getByTestId('bucket-early/set1').locator('[data-testid^="act-card-"]');
  await expect(cards.nth(0)).toHaveAttribute('data-testid', 'act-card-Burlesque Boas');
});
