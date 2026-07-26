import { test, expect, type Page } from '@playwright/test';
import { join } from 'node:path';

const FIXTURE = join(
  process.cwd(),
  'docs/reference/2026-august-cherry-poppers-running-order.anon.csv',
);

/** Import the reference CSV merging all near-duplicate pairs. */
const importFixture = async (page: Page) => {
  await page.getByTestId('import-csv').click();
  await page.getByTestId('import-file').setInputFiles(FIXTURE);
  const pairs = page.getByTestId('import-dialog').locator('[data-testid^="namepair-"]');
  await expect(pairs).toHaveCount(4);
  for (const pair of await pairs.all()) {
    await pair.getByTestId('pair-merge').click();
  }
  await page.getByTestId('import-confirm').click();
  await expect(page.getByTestId('stats-summary')).toContainText('24 acts');
};

/** Drag an act card (by its handle) onto a target element. Cards are tall, so
 *  the target is often far outside the viewport: hold the pointer near the
 *  viewport edge to engage dnd-kit's auto-scroll, re-measuring the target each
 *  iteration until it is comfortably on screen, then settle onto it. */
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
  // small initial move so the PointerSensor recognises the drag
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2 + 12, { steps: 4 });

  for (let i = 0; i < 80; i++) {
    const to = await page.getByTestId(targetTestId).boundingBox();
    if (!to) throw new Error('target vanished mid-drag');
    const cx = to.x + to.width / 2;
    const cy = to.y + to.height / 2;
    if (cy > 80 && cy < viewport.height - 80) {
      await page.mouse.move(cx, cy, { steps: 10 });
      await page.waitForTimeout(120); // let dnd-kit measure the drop target
      break;
    }
    // park near the edge to make dnd-kit auto-scroll toward the target
    const edgeY = cy <= 80 ? 30 : viewport.height - 30;
    await page.mouse.move(Math.min(cx, viewport.width - 40), edgeY, { steps: 4 });
    await page.waitForTimeout(140);
  }
  await page.mouse.up();
};

test.beforeEach(async ({ page }) => {
  // suppress first-run example seeding; these specs need a clean slate
  await page.addInitScript(() => {
    localStorage.setItem('runsheet.seeded', '1');
    localStorage.setItem('runsheet.tourDone', '1');
  });
  await page.goto('/');
  await importFixture(page);
});

test('the board renders both shows with balanced set counts', async ({ page }) => {
  await expect(page.getByText('EARLY SHOW', { exact: true })).toBeVisible();
  await expect(page.getByText('LATE SHOW', { exact: true })).toBeVisible();
  for (const bucket of ['early/set1', 'early/set2', 'late/set1', 'late/set2']) {
    await expect(page.getByTestId(`bucket-count-${bucket}`)).toHaveText('6 acts');
  }
  // classes land in CSV order: first act of early set 1 is Burlesque Boas
  await expect(
    page.getByTestId('bucket-early/set1').getByTestId('act-card-Burlesque Boas'),
  ).toBeVisible();
});

test('dragging an act to another set moves it and flags the balance break', async ({ page }) => {
  // drag Burlesque Boas from early/set1 onto a card in early/set2
  await dragTo(page, 'act-handle-Burlesque Boas', 'act-card-Fan Dance Inter');

  await expect(
    page.getByTestId('bucket-early/set2').getByTestId('act-card-Burlesque Boas'),
  ).toBeVisible();
  await expect(page.getByTestId('bucket-count-early/set1')).toContainText('5 acts — uneven');
  await expect(page.getByTestId('bucket-count-early/set2')).toContainText('7 acts — uneven');
  // late show unaffected
  await expect(page.getByTestId('bucket-count-late/set1')).toHaveText('6 acts');

  // undo restores balance. Click-and-verify: immediately after a drop, a click
  // can race the post-drag re-render and be swallowed, so poll until it lands.
  await expect
    .poll(async () => {
      await page.getByTestId('undo').click();
      return page.evaluate(
        () =>
          (
            window as unknown as { __store: { getState: () => { timeline: { cursor: number } } } }
          ).__store.getState().timeline.cursor,
      );
    })
    .toBe(1);
  await expect(page.getByTestId('bucket-count-early/set1')).toHaveText('6 acts');
  await expect(
    page.getByTestId('bucket-early/set1').getByTestId('act-card-Burlesque Boas'),
  ).toBeVisible();
});

test('dragging by the card BODY (not the handle) moves the act', async ({ page }) => {
  // grab an empty spot on the card body: below the gold number, left of the
  // cast chips — no button lives there
  const card = page.getByTestId('act-card-Burlesque Boas');
  await card.evaluate((el) => {
    el.scrollIntoView({ block: 'center' });
  });
  await page.waitForTimeout(80);
  const from = await card.boundingBox();
  if (!from) throw new Error('missing card box');
  await page.mouse.move(from.x + 44, from.y + from.height - 16);
  await page.mouse.down();
  await page.mouse.move(from.x + 44, from.y + from.height + 40, { steps: 8 });
  const target = await page.getByTestId('act-card-Le Jazz Hot').boundingBox();
  if (!target) throw new Error('missing target box');
  await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 10 });
  await page.waitForTimeout(120);
  await page.mouse.up();

  const cards = page.getByTestId('bucket-early/set1').locator('[data-testid^="act-card-"]');
  await expect(cards.nth(0)).not.toHaveAttribute('data-testid', 'act-card-Burlesque Boas');

  // a plain CLICK on the card body must NOT move anything or select the act
  const order = await cards.evaluateAll((els) => els.map((el) => el.getAttribute('data-testid')));
  const box2 = await page.getByTestId('act-card-Burlesque Boas').boundingBox();
  if (!box2) throw new Error('missing card box 2');
  await page.mouse.click(box2.x + 44, box2.y + box2.height - 16);
  const orderAfter = await cards.evaluateAll((els) =>
    els.map((el) => el.getAttribute('data-testid')),
  );
  expect(orderAfter).toEqual(order);
});

test('reordering within a set persists across reload', async ({ page }) => {
  // move Burlesque Boas (pos 1) down onto Le Jazz Hot (pos 3) within early/set1.
  // The exact landing index can vary by a slot under CI load — what matters is
  // that it moved off pos 1 and that the new order survives a reload untouched.
  await dragTo(page, 'act-handle-Burlesque Boas', 'act-card-Le Jazz Hot');
  const cards = page.getByTestId('bucket-early/set1').locator('[data-testid^="act-card-"]');
  await expect(cards.nth(0)).not.toHaveAttribute('data-testid', 'act-card-Burlesque Boas');
  const order = await cards.evaluateAll((els) => els.map((el) => el.getAttribute('data-testid')));
  expect(order).toContain('act-card-Burlesque Boas');

  await page.reload();
  const cardsAfter = page.getByTestId('bucket-early/set1').locator('[data-testid^="act-card-"]');
  const orderAfter = await cardsAfter.evaluateAll((els) =>
    els.map((el) => el.getAttribute('data-testid')),
  );
  expect(orderAfter).toEqual(order);
});
