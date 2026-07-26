import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  // suppress first-run example seeding; these specs need a clean slate
  await page.addInitScript(() => {
    localStorage.setItem('runsheet.seeded', '1');
    localStorage.setItem('runsheet.tourDone', '1');
  });
  await page.goto('/');
});

test('create a document from the empty state and it persists across reload', async ({ page }) => {
  await page.getByTestId('empty-new-doc').click();
  await expect(page.getByTestId('doc-menu-button')).toHaveText(/Untitled running order/);

  await page.reload();
  await expect(page.getByTestId('doc-menu-button')).toHaveText(/Untitled running order/);
});

test('rename, duplicate, switch and delete documents', async ({ page }) => {
  await page.getByTestId('empty-new-doc').click();

  // rename
  await page.getByTestId('doc-menu-button').click();
  await page.getByTestId('rename-doc').click();
  await page.getByTestId('rename-input').fill('August Showcase');
  await page.getByTestId('rename-confirm').click();
  await expect(page.getByTestId('doc-menu-button')).toHaveText(/August Showcase/);

  // duplicate switches to the copy
  await page.getByTestId('duplicate-doc').click();
  await expect(page.getByTestId('doc-menu-button')).toHaveText(/August Showcase copy/);

  // switch back to the original
  await page.getByTestId('doc-menu-button').click();
  await page.getByTestId('doc-item-August Showcase').click();
  await expect(page.getByTestId('doc-menu-button')).toHaveText(/^August Showcase▾$/);

  // delete the original -> falls back to the copy
  await page.getByTestId('doc-menu-button').click();
  await page.getByTestId('delete-doc').click();
  await page.getByTestId('delete-doc-confirm').click();
  await expect(page.getByTestId('doc-menu-button')).toHaveText(/August Showcase copy/);

  // delete the copy -> back to the empty state
  await page.getByTestId('doc-menu-button').click();
  await page.getByTestId('delete-doc').click();
  await page.getByTestId('delete-doc-confirm').click();
  await expect(page.getByTestId('empty-new-doc')).toBeVisible();
});

test('creating a second document from the menu switches to it', async ({ page }) => {
  await page.getByTestId('empty-new-doc').click();
  await page.getByTestId('doc-menu-button').click();
  await page.getByTestId('new-doc-name').fill('Second draft');
  await page.getByTestId('new-doc-create').click();
  await expect(page.getByTestId('doc-menu-button')).toHaveText(/Second draft/);
});
