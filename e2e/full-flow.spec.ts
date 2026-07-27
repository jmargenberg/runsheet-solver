import { test, expect, type Page } from '@playwright/test';
import { join } from 'node:path';
import { applyTwoShowLayout } from './twoShows';

const FIXTURE = join(
  process.cwd(),
  'docs/reference/2026-august-cherry-poppers-running-order.anon.csv',
);

/** Scroll-aware drag (see board.spec.ts). */
const dragTo = async (page: Page, handleTestId: string, targetTestId: string) => {
  const handle = page.getByTestId(handleTestId);
  // centre the handle so drag-start geometry is identical regardless of the
  // scroll position a previous drag left behind
  await handle.evaluate((el) => {
    el.scrollIntoView({ block: 'center' });
  });
  await page.waitForTimeout(80);
  const from = await handle.boundingBox();
  const viewport = page.viewportSize();
  if (!from || !viewport) throw new Error('missing handle box or viewport');
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2 + 12, { steps: 4 });
  for (let i = 0; i < 80; i++) {
    const to = await page.getByTestId(targetTestId).boundingBox();
    if (!to) throw new Error('target vanished mid-drag');
    const cx = to.x + to.width / 2;
    const cy = to.y + to.height / 2;
    if (cy > 80 && cy < viewport.height - 80) {
      await page.mouse.move(cx, cy, { steps: 10 });
      await page.waitForTimeout(120);
      break;
    }
    const edgeY = cy <= 80 ? 30 : viewport.height - 30;
    await page.mouse.move(Math.min(cx, viewport.width - 40), edgeY, { steps: 4 });
    await page.waitForTimeout(140);
  }
  await page.mouse.up();
};

/** The whole organiser journey in one sitting (spec §10 e2e flow). */
test('import → merge review → drag → Shuffle → star → export → re-import', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('runsheet.seeded', '1');
    localStorage.setItem('runsheet.tourDone', '1');
  });
  await page.goto('/');

  // 1. import the roster, resolving the four look-alike pairs as merges
  await page.getByTestId('import-csv').click();
  await page.getByTestId('import-file').setInputFiles(FIXTURE);
  const pairs = page.getByTestId('import-dialog').locator('[data-testid^="namepair-"]');
  await expect(pairs).toHaveCount(4);
  for (const pair of await pairs.all()) {
    await pair.getByTestId('pair-merge').click();
  }
  await page.getByTestId('import-confirm').click();
  await expect(page.getByTestId('stats-summary')).toContainText('193 performers');
  await applyTwoShowLayout(page); // imported docs start single-show now

  // 2. the reference arrangement carries its three real quick changes
  await expect(page.getByTestId('hist-g0')).toHaveText('3');

  // 3. drag an act across sets — balance warning appears; drag it back is undo
  await dragTo(page, 'act-handle-Burlesque Boas', 'act-card-Fan Dance Inter');
  await expect(page.getByTestId('bucket-count-early/set1')).toContainText('uneven');
  await expect
    .poll(async () => {
      await page.getByTestId('undo').click();
      return page
        .getByTestId('bucket-count-early/set1')
        .textContent()
        .then((t) => t ?? '');
    })
    .toBe('6 acts');

  // 4. star the current state, then Shuffle the conflicts away
  await page.getByTestId('star').click();
  await page.getByTestId('star-label').fill('as imported');
  await page.getByTestId('star-save').click();
  await page.getByTestId('star').click();
  await page.getByTestId('shuffle').click();
  await expect(page.getByTestId('hist-g0')).toHaveText('0', { timeout: 20_000 });
  await expect(page.getByTestId('stat-quick')).toContainText('0 quick changes');

  // 5. export the solved order and re-import it — the arrangement round-trips
  await page.getByTestId('export-menu').click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByTestId('export-csv').click();
  const download = await downloadPromise;
  await page.getByTestId('import-csv').click();
  await page.getByTestId('import-file').setInputFiles(await download.path());
  await expect(page.getByTestId('import-confirm')).toBeEnabled();
  await page.getByTestId('import-confirm').click();
  await expect(page.getByTestId('hist-g0')).toHaveText('0');
  await expect(page.getByTestId('stats-summary')).toContainText('193 performers');

  // 6. the starred pre-shuffle state is still restorable
  await page.getByTestId('star').click();
  await page.getByTestId('star-restore').click();
  await expect(page.getByTestId('hist-g0')).toHaveText('3');
});
