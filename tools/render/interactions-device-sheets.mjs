#!/usr/bin/env node
/**
 * Interaction tests for a light group's lights (#280), on the `device-sheets` sheet: in a house that opens Fluvy's
 * sheets (`&sheets=fluvy`, the default), a group's sheet asked for its lights (`members: true`) lists its five lamps; a
 * switch moves its lamp alone, a tap on a row opens that lamp's own sheet in the group's place, and its circle goes back
 * to the group's.
 * Real cards on the playground's simulated hass.
 * Exit code 1 on any failure.
 *   PLAYGROUND=http://127.0.0.1:5183/ node interactions-device-sheets.mjs
 */
import { calls, frame, reset, settle, startSuite } from './lib/suite.mjs';

const suite = await startSuite();
const { check } = suite;

const PHONE = { width: 360, height: 800 };
const TILES = 'Tiles that open them';

/** A finger on a tile of the frame, by its whole name: a real click at its middle. */
async function tap(page, name) {
  const tile = frame(page, TILES)
    .locator('fluvy-tiles-card .fv-tile')
    .filter({ has: page.locator('.fv-tile__name', { hasText: new RegExp(`^\\s*${name}\\s*$`) }) });
  await tile.scrollIntoViewIfNeeded();
  const box = await tile.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await settle(page, 400);
}

/** The sheet open on the page's body, as the page sees it; null when none is. */
const sheetOf = (page) =>
  page.evaluate(() => {
    const sheet = [...document.body.children].find((el) =>
      el.localName.startsWith('fluvy-details-'),
    );
    if (!sheet) return null;
    const root = sheet.shadowRoot;
    const dialog = root.querySelector('dialog');
    return {
      tag: sheet.localName,
      open: dialog?.open === true,
      title: root.getElementById('dt-title')?.textContent.trim(),
      back: root.querySelector('.dt-back')?.getAttribute('aria-label') ?? null,
      rows: [...root.querySelectorAll('.dt-rows .fv-row__title')].map((t) => t.textContent.trim()),
    };
  });

/* ---------- a light group's sheet lists its lamps, in a house that opens Fluvy's sheets (the default) ---------- */
{
  const page = await suite.page('sheet=device-sheets&width=328&lang=en&sheets=fluvy', {
    viewport: PHONE,
    reducedMotion: 'reduce',
  });
  await reset(page);
  await tap(page, 'Downstairs');
  let sheet = await sheetOf(page);
  check(
    'a group’s tile asking for its lights opens its sheet listing its five lamps, under its own controls',
    sheet?.tag === 'fluvy-details-light' &&
      sheet.title === 'Downstairs' &&
      sheet.rows.join() === 'Sofa lamp,Floor lamp,Dining pendant,Bookshelf strip,Reading lamp',
    JSON.stringify(sheet),
  );
  const row = (name) =>
    page
      .locator('body > fluvy-details-light .dt-rows .fv-row')
      .filter({ has: page.locator('.fv-row__title', { hasText: name }) });
  await row('Bookshelf strip').locator('.fv-hit').click();
  await settle(page, 300);
  const c = await calls(page);
  check(
    'a lamp’s switch turns that lamp on alone, and opens nothing',
    c.length === 1 &&
      c[0].s === 'light.turn_on' &&
      c[0].t.entity_id === 'light.dv_shelf' &&
      (await sheetOf(page))?.title === 'Downstairs',
    JSON.stringify(c),
  );
  await row('Sofa lamp').locator('.fv-row__title').click();
  await settle(page, 400);
  sheet = await sheetOf(page);
  const count = await page.evaluate(
    () =>
      [...document.body.children].filter((el) => el.localName.startsWith('fluvy-details-')).length,
  );
  check(
    'a tap on a lamp’s row opens its own sheet in the group’s place, its circle the way back',
    sheet?.title === 'Sofa lamp' && sheet.open && sheet.back === 'Back · Downstairs' && count === 1,
    JSON.stringify([sheet, count]),
  );
  await page.locator('body > fluvy-details-light .dt-back').click();
  await settle(page, 400);
  sheet = await sheetOf(page);
  check(
    'the way back opens the group’s sheet again, with its lamps',
    sheet?.title === 'Downstairs' && sheet.rows.length === 5 && sheet.back === null,
    JSON.stringify(sheet),
  );
  await page.keyboard.press('Escape');
  await settle(page, 350);
  check('Escape closes it', (await sheetOf(page)) === null);
  await page.close();
}

await suite.finish();
