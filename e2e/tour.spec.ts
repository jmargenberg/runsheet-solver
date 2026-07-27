import { test, expect } from '@playwright/test';

test('a new user gets the guided tour; finishing it sets the flag', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('tour')).toBeVisible();
  await expect(page.getByTestId('tour')).toContainText('Welcome to RunSheet Solver');

  // step through every card
  for (let i = 0; i < 5; i++) {
    await page.getByTestId('tour-next').click();
  }
  await expect(page.getByTestId('tour')).toContainText('Your own showcase');
  await page.getByTestId('tour-next').click(); // Finish
  await expect(page.getByTestId('tour')).not.toBeVisible();

  // not shown again after reload
  await page.reload();
  await expect(page.getByTestId('stats-summary')).toContainText('12 acts');
  await expect(page.getByTestId('tour')).not.toBeVisible();
});

test('the tour can be skipped and re-run from the ? button', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('tour')).toBeVisible();
  await page.getByTestId('tour-skip').click();
  await expect(page.getByTestId('tour')).not.toBeVisible();

  await page.getByTestId('tour-restart').click();
  await expect(page.getByTestId('tour')).toBeVisible();
});
