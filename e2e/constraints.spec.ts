import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('runsheet.tourDone', '1'));
  await page.goto('/');
  await expect(page.getByTestId('stats-summary')).toContainText('24 acts');
});

test('adding a critical must-be-in-show rule flags it, and Shuffle honours it', async ({
  page,
}) => {
  // Burlesque Boas currently opens the early show — demand the late show
  await page.getByTestId('act-name-Burlesque Boas').click();
  await page.getByTestId('add-rule').click();
  await page.getByTestId('rule-type').selectOption('mustBeInShow');
  await page.getByTestId('rule-show').selectOption('late');
  await page.getByTestId('rule-priority').selectOption('critical');
  await page.getByTestId('rule-save').click();

  // the rule shows on the panel and the violation reaches the cue sheet
  await expect(page.getByTestId('act-rules')).toContainText('Must be in the late show');
  await page.getByTestId('act-panel-close').click();
  const cue = page.getByTestId('cue-list').locator('[data-testid^="cue-rule"]');
  await expect(cue).toHaveCount(1);
  await expect(cue.first()).toContainText('RULE · CRITICAL');
  await expect(cue.first()).toContainText('Burlesque Boas');

  // Shuffle places the act in the late show and clears the violation
  await page.getByTestId('shuffle').click();
  await expect(page.getByTestId('hist-g0')).toHaveText('0', { timeout: 20_000 });
  await expect(
    page
      .locator('[data-testid="bucket-late/set1"], [data-testid="bucket-late/set2"]')
      .getByTestId('act-card-Burlesque Boas'),
  ).toBeVisible();
  await expect(page.getByTestId('cue-list').locator('[data-testid^="cue-rule"]')).toHaveCount(0);
});

test('rules can be removed again', async ({ page }) => {
  await page.getByTestId('act-name-Fundamentals').click();
  await page.getByTestId('add-rule').click();
  await page.getByTestId('rule-type').selectOption('preferClosing');
  await page.getByTestId('rule-priority').selectOption('low');
  await page.getByTestId('rule-save').click();
  await expect(page.getByTestId('act-rules')).toContainText('Prefer closing the show');

  await page.getByTestId('remove-rule-0').click();
  await expect(page.getByTestId('act-panel')).toContainText('No rules on this act.');
});

test('relational rules pick another act and read back correctly', async ({ page }) => {
  await page.getByTestId('act-name-Silk Fans Open').click();
  await page.getByTestId('add-rule').click();
  await page.getByTestId('rule-type').selectOption('notAdjacentTo');
  // choose Femme Dommes as the other act
  const other = page.getByTestId('rule-other');
  await other.selectOption({ label: 'Femme Dommes' });
  await page.getByTestId('rule-priority').selectOption('medium');
  await page.getByTestId('rule-save').click();
  await expect(page.getByTestId('act-rules')).toContainText('Not adjacent to Femme Dommes');
});
