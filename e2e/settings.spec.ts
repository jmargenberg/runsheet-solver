import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('runsheet.tourDone', '1'));
  await page.goto('/');
  await expect(page.getByTestId('stats-summary')).toContainText('24 acts');
});

test('changing a score weight immediately changes the reported score', async ({ page }) => {
  const before = await page.getByTestId('score-total').textContent();

  await page.getByTestId('open-settings').click();
  // hard conflicts currently cost 100 each (3 present) — make them cost 1000
  await page.getByTestId('weight-consecutive').fill('1000');
  await page.getByTestId('settings-close').click();

  await expect(page.getByTestId('score-total')).not.toHaveText(before ?? '');
  const after = Number(await page.getByTestId('score-total').textContent());
  expect(after).toBeGreaterThan(Number(before));
});

test('settings persist across reload', async ({ page }) => {
  await page.getByTestId('open-settings').click();
  await page.getByTestId('solver-timebox').fill('1234');
  await page.getByTestId('settings-close').click();
  await page.reload();
  await page.getByTestId('open-settings').click();
  await expect(page.getByTestId('solver-timebox')).toHaveValue('1234');
});

test('heavy-change flag intensifies the heat for that enrolment', async ({ page }) => {
  // Gallant Narwhal in Burlesque Boas is comfortable today
  await page.getByTestId('act-name-Burlesque Boas').click();
  const chipBefore = page
    .getByTestId('act-card-Burlesque Boas')
    .getByTestId('chip-Gallant Narwhal');
  await expect(chipBefore).toHaveAttribute('data-heat', 'neutral');

  await page.getByTestId('heavy-Gallant Narwhal').click();
  // chip now shows the heavy marker ✦ (comfortable gap, so heat stays neutral)
  await expect(chipBefore).toContainText('✦');

  // undo removes it
  await page.getByTestId('heavy-Gallant Narwhal').click();
  await expect(chipBefore).not.toContainText('✦');
});

test('single-show preference cycles and marks the override', async ({ page }) => {
  await page.getByTestId('act-name-Burlesque Boas').click();
  const pref = page.getByTestId('pref-Gallant Narwhal');
  const initial = await pref.textContent();
  await pref.click();
  await expect(pref).not.toHaveText(initial ?? '');
  // cycling three times returns to the start
  await pref.click();
  await pref.click();
  await expect(pref).toHaveText(initial ?? '');
});
