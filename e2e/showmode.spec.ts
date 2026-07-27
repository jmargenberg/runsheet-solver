import { test, expect, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('runsheet.tourDone', '1'));
  await page.goto('/');
  await expect(page.getByTestId('stats-summary')).toContainText('24 acts');
});

/** Act names per bucket, straight from the store. */
const bucketNames = async (page: Page) =>
  page.evaluate(() => {
    const s = (
      window as unknown as {
        __store: {
          getState: () => {
            doc: {
              acts: Record<string, { name: string }>;
              arrangement: { buckets: Record<string, string[]> };
            };
          };
        };
      }
    ).__store.getState();
    const out: Record<string, string[]> = {};
    for (const [bucket, ids] of Object.entries(s.doc.arrangement.buckets)) {
      out[bucket] = ids.map((id) => s.doc.acts[id].name);
    }
    return out;
  });

test('switching to one show warns, merges late after early per set, and is undoable', async ({
  page,
}) => {
  const before = await bucketNames(page);

  // cancel path: nothing changes
  await page.getByTestId('show-mode').selectOption('single');
  await expect(page.getByTestId('show-mode-confirm')).toBeVisible();
  await page.getByTestId('show-mode-cancel').click();
  await expect(page.getByTestId('show-mode')).toHaveValue('both');
  await expect(page.getByText('LATE SHOW', { exact: true })).toBeVisible();
  expect(await bucketNames(page)).toEqual(before);

  // confirm path: merge
  await page.getByTestId('show-mode').selectOption('single');
  await page.getByTestId('show-mode-confirm').click();
  await expect(page.getByTestId('show-mode')).toHaveValue('single');

  // late show gone from the board, no show headings at all
  await expect(page.getByText('LATE SHOW', { exact: true })).toBeHidden();
  await expect(page.getByText('EARLY SHOW', { exact: true })).toBeHidden();
  await expect(page.getByTestId('bucket-late/set1')).toHaveCount(0);
  await expect(page.getByTestId('bucket-late/set2')).toHaveCount(0);
  await expect(page.getByTestId('bucket-count-early/set1')).toHaveText('12 acts');
  await expect(page.getByTestId('bucket-count-early/set2')).toHaveText('12 acts');

  // merged order: early acts first, then the late acts, per set
  const after = await bucketNames(page);
  expect(after['early/set1']).toEqual([...before['early/set1'], ...before['late/set1']]);
  expect(after['early/set2']).toEqual([...before['early/set2'], ...before['late/set2']]);
  expect(after['late/set1']).toEqual([]);
  expect(after['late/set2']).toEqual([]);

  // show-specific controls hidden
  await expect(page.getByTestId('lock-shows')).toHaveCount(0);
  await expect(page.getByTestId('mode-multi')).toHaveCount(0);
  await expect(page.getByTestId('stat-both')).toHaveCount(0);

  // one undo restores the two-show board exactly
  await page.getByTestId('undo').click();
  await expect(page.getByTestId('show-mode')).toHaveValue('both');
  await expect(page.getByText('LATE SHOW', { exact: true })).toBeVisible();
  expect(await bucketNames(page)).toEqual(before);

  // redo returns to single
  await page.getByTestId('redo').click();
  await expect(page.getByTestId('show-mode')).toHaveValue('single');
  await expect(page.getByTestId('bucket-late/set1')).toHaveCount(0);
});

test('single-show mode persists across a reload', async ({ page }) => {
  await page.getByTestId('show-mode').selectOption('single');
  await page.getByTestId('show-mode-confirm').click();
  await expect(page.getByTestId('show-mode')).toHaveValue('single');

  await page.reload();
  await expect(page.getByTestId('stats-summary')).toContainText('24 acts');
  await expect(page.getByTestId('show-mode')).toHaveValue('single');
  await expect(page.getByText('LATE SHOW', { exact: true })).toBeHidden();
  await expect(page.getByTestId('bucket-count-early/set1')).toHaveText('12 acts');
});

test('shuffle in single-show mode keeps everything in the one show', async ({ page }) => {
  await page.getByTestId('show-mode').selectOption('single');
  await page.getByTestId('show-mode-confirm').click();
  await expect(page.getByTestId('bucket-count-early/set1')).toHaveText('12 acts');

  await page.getByTestId('shuffle').click();
  // wait for the solve to land (score summary re-renders with the new total)
  await expect(page.getByTestId('shuffle')).toHaveText('Shuffle', { timeout: 20_000 });

  const buckets = await bucketNames(page);
  expect(buckets['late/set1']).toEqual([]);
  expect(buckets['late/set2']).toEqual([]);
  expect(buckets['early/set1']).toHaveLength(12);
  expect(buckets['early/set2']).toHaveLength(12);
});

test('switching back to two shows needs no confirmation and shows empty late sets', async ({
  page,
}) => {
  await page.getByTestId('show-mode').selectOption('single');
  await page.getByTestId('show-mode-confirm').click();
  await expect(page.getByTestId('bucket-count-early/set1')).toHaveText('12 acts');

  await page.getByTestId('show-mode').selectOption('both');
  // no dialog — the switch is immediate
  await expect(page.getByTestId('show-mode-confirm')).toHaveCount(0);
  await expect(page.getByTestId('show-mode')).toHaveValue('both');
  await expect(page.getByText('LATE SHOW', { exact: true })).toBeVisible();
  // 24 vs 0 acts is legitimately uneven in two-show mode — the badge says so
  await expect(page.getByTestId('bucket-count-late/set1')).toHaveText('0 acts — uneven');
  await expect(page.getByTestId('bucket-count-late/set2')).toHaveText('0 acts — uneven');
  await expect(page.getByTestId('lock-shows')).toBeVisible();
});
