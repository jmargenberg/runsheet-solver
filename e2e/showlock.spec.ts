import { test, expect, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('runsheet.tourDone', '1'));
  await page.goto('/');
  await expect(page.getByTestId('stats-summary')).toContainText('24 acts');
});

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

test('locking shows keeps every act in its show through a Shuffle, and still solves', async ({
  page,
}) => {
  await page.getByTestId('lock-shows').click();
  await expect(page.getByTestId('lock-shows')).toContainText('Shows locked');
  await expect(page.getByTestId('show-locked-early')).toBeVisible();
  await expect(page.getByTestId('show-locked-late')).toBeVisible();

  // remember which show each act is in (the announced split)
  const showOf = async () =>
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
      const out: Record<string, string> = {};
      for (const [bucket, ids] of Object.entries(s.doc.arrangement.buckets)) {
        for (const id of ids) {
          out[s.doc.acts[id].name] = bucket.startsWith('early') ? 'early' : 'late';
        }
      }
      return out;
    });
  const before = await showOf();

  await page.getByTestId('shuffle').click();
  await expect(page.getByTestId('hist-g0')).toHaveText('0', { timeout: 20_000 });

  const after = await showOf();
  expect(after).toEqual(before);

  // survives reload (persisted on the document)
  await page.reload();
  await expect(page.getByTestId('lock-shows')).toContainText('Shows locked');
});

test('cross-show drags are hard-blocked while shows are locked', async ({ page }) => {
  await page.getByTestId('lock-shows').click();

  // try to drag an early-show act into the late show — it must bounce back
  await dragTo(page, 'act-handle-Burlesque Boas', 'act-card-Fan Dance Open');
  await expect(
    page.getByTestId('bucket-early/set1').getByTestId('act-card-Burlesque Boas'),
  ).toBeVisible();
  await expect(page.getByTestId('bucket-count-late/set1')).toHaveText('6 acts');

  // within-show moves stay free
  await dragTo(page, 'act-handle-Burlesque Boas', 'act-card-Fan Dance Inter');
  await expect(
    page.getByTestId('bucket-early/set2').getByTestId('act-card-Burlesque Boas'),
  ).toBeVisible();

  // unlock: the cross-show drag now works. Check-then-click poll: right after
  // a drag, a click can race the re-render and be swallowed — retry until the
  // state actually flips (idempotent: only clicks while still locked).
  await expect
    .poll(async () => {
      const txt = (await page.getByTestId('lock-shows').textContent()) ?? '';
      if (txt.includes('Shows locked')) {
        await page.getByTestId('lock-shows').click();
      }
      return page.getByTestId('lock-shows').textContent();
    })
    .toContain('Lock shows');
  await dragTo(page, 'act-handle-Burlesque Boas', 'act-card-Fan Dance Open');
  await expect(
    page.getByTestId('bucket-late/set1').getByTestId('act-card-Burlesque Boas'),
  ).toBeVisible();
});
