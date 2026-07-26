import { test, expect } from '@playwright/test';

test('app mounts and shows the RunSheet Solver brand', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('RunSheet Solver', { exact: true })).toBeVisible();
});
