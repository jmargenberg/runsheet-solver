import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('runsheet.tourDone', '1'));
  await page.goto('/');
  await expect(page.getByTestId('stats-summary')).toContainText('24 acts');
});

test('the analytics tab summarises the arrangement and updates live', async ({ page }) => {
  await page.getByTestId('rail-tab-analytics').click();
  const analytics = page.getByTestId('analytics');
  await expect(analytics).toBeVisible();

  // histogram (shared with cue sheet) shows the three conflicts
  await expect(page.getByTestId('hist-g0')).toHaveText('3');

  // load: every bucket carries 6 acts
  for (const bucket of ['early/set1', 'early/set2', 'late/set1', 'late/set2']) {
    await expect(page.getByTestId(`load-${bucket}`)).toContainText('6 acts');
  }

  // adherence renders kept/total for High-pref performers
  await expect(page.getByTestId('adherence-high')).toContainText('/');

  // live update: Shuffle clears the gap-0 bar in place
  await page.getByTestId('shuffle').click();
  await expect(page.getByTestId('hist-g0')).toHaveText('0', { timeout: 20_000 });
});
