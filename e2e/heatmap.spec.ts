import { test, expect } from '@playwright/test';

// The seeded example IS the reference arrangement — use it directly.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('runsheet.tourDone', '1'));
  await page.goto('/');
  await expect(page.getByTestId('stats-summary')).toContainText('24 acts');
});

test('the three real quick changes flag in heatmap mode', async ({ page }) => {
  // stats pills
  await expect(page.getByTestId('stat-quick')).toContainText('3 quick changes');

  // QUICK CHANGE badges on all six involved acts
  for (const act of [
    'Dirty Jazz',
    'Fan Dance Open',
    'Comic Strippers',
    'Femme Fatale Flow',
    'Boudoir Burlesque',
    'Hot But Lazy',
  ]) {
    await expect(page.getByTestId(`quick-change-${act}`)).toBeVisible();
  }

  // Silken Peacock (the real Sienna Curnow) renders at alarm heat with a 0 badge
  const chip = page.getByTestId('act-card-Dirty Jazz').getByTestId('chip-Silken Peacock');
  await expect(chip).toHaveAttribute('data-heat', 'alarm');
  await expect(chip.getByTestId('gap-badge')).toHaveText('0');
});

test('display modes are mutually exclusive', async ({ page }) => {
  const chip = page.getByTestId('act-card-Dirty Jazz').getByTestId('chip-Silken Peacock');
  await expect(chip).toHaveAttribute('data-heat', 'alarm');

  await page.getByTestId('mode-plain').click();
  await expect(chip).not.toHaveAttribute('data-heat');
  await expect(page.getByTestId('quick-change-Dirty Jazz')).not.toBeVisible();

  await page.getByTestId('mode-multi').click();
  await expect(page.getByTestId('heat-key')).toContainText('split performer');

  await page.getByTestId('mode-heat').click();
  await expect(chip).toHaveAttribute('data-heat', 'alarm');
});

test('clicking a name tracks the performer across the board', async ({ page }) => {
  // Gallant Narwhal (the real Kayla Hartland) appears in both shows
  const first = page.getByTestId('act-card-Burlesque Boas').getByTestId('chip-Gallant Narwhal');
  await first.click();
  await expect(first).toHaveAttribute('data-tracked', 'true');
  // every act containing them is ringed; here: their late-show acts too
  await expect(
    page.getByTestId('act-card-Fan Dance Open').getByTestId('chip-Gallant Narwhal'),
  ).toHaveAttribute('data-tracked', 'true');

  // the banner makes the tracked state obvious and releasable
  await expect(page.getByTestId('tracking-banner')).toContainText('Tracking Gallant Narwhal');
  await page.getByTestId('tracking-release').click();
  await expect(page.getByTestId('tracking-banner')).not.toBeVisible();
  await expect(first).not.toHaveAttribute('data-tracked');

  // Escape also releases
  await first.click();
  await expect(page.getByTestId('tracking-banner')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('tracking-banner')).not.toBeVisible();

  // clicking the chip again still toggles
  await first.click();
  await first.click();
  await expect(first).not.toHaveAttribute('data-tracked');
});
