#!/usr/bin/env node
/**
 * Interaction tests for a device's details sheet (#289) and a light group's lights (#280), on the `device-sheets`
 * sheet: a tap on a tile whose action asks for Fluvy's sheet (`details: fluvy`) opens, for a robot, a lock, an alarm, a
 * camera, a 3D printer, an appliance and a car, the device's own card on the sheet's surface under the sheet's head —
 * a modal dialog named by the device, no taller than the phone, Home Assistant asked nothing — and Escape closes it.
 * The lock's slide is its card's (a tap unlocks nothing, a slide to its end does) and its "…" Home Assistant's dialog;
 * the alarm's mode that needs a code opens the card's keypad over the sheet. In a house that opens Fluvy's sheets
 * (`&sheets=fluvy`, the default), a light group's sheet asked for its lights (`members: true`) lists its five lamps;
 * a switch moves its lamp alone, a tap on a row opens that lamp's own sheet in the group's place, and its circle goes
 * back to the group's.
 * Real cards on the playground's simulated hass.
 * Exit code 1 on any failure.
 *   PLAYGROUND=http://127.0.0.1:5183/ node interactions-device-sheets.mjs
 */
import { calls, frame, moreInfo, reset, settle, startSuite } from './lib/suite.mjs';

const suite = await startSuite();
const { check } = suite;

const PHONE = { width: 360, height: 800 };
const TILES = 'Tiles that open them';
/** Each kind's tile by its name, the card its sheet holds, and the name it says: its device's, where that is another. */
const KINDS = [
  ['Robot vacuum', 'fluvy-vacuum-card'],
  ['Front door', 'fluvy-lock-card'],
  ['Alarm', 'fluvy-alarm-card'],
  ['Driveway', 'fluvy-camera-card'],
  ['P1S', 'fluvy-printer-card'],
  ['Washing machine', 'fluvy-appliance-card', 'Miele Waschmaschine'],
  ['Model Y', 'fluvy-vehicle-card'],
];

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
    const box = root.querySelector('.fv-sheet').getBoundingClientRect();
    return {
      tag: sheet.localName,
      card: sheet.firstElementChild?.localName ?? null,
      open: dialog?.open === true,
      modal: dialog?.matches(':modal') === true,
      title: root.getElementById('dt-title')?.textContent.trim(),
      back: root.querySelector('.dt-back')?.getAttribute('aria-label') ?? null,
      rows: [...root.querySelectorAll('.dt-rows .fv-row__title')].map((t) => t.textContent.trim()),
      top: box.top,
      bottom: box.bottom,
    };
  });

/** A part of the held card, found down its own shadow root, at its middle: where a finger lands on it. */
const middleOf = (page, card, selector) =>
  page.evaluate(
    ([card, selector]) => {
      const sheet = document.querySelector('body > fluvy-details-device');
      const el = sheet?.querySelector(card)?.shadowRoot?.querySelector(selector);
      if (!el) return null;
      el.scrollIntoView({ block: 'center' });
      const box = el.getBoundingClientRect();
      return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    },
    [card, selector],
  );

/* ---------- a tile of each kind opens the device's card in its sheet ---------- */
{
  const page = await suite.page('sheet=device-sheets&width=328&lang=en', {
    viewport: PHONE,
    reducedMotion: 'reduce',
  });
  for (const [name, card, device = name] of KINDS) {
    await reset(page);
    await tap(page, name);
    const sheet = await sheetOf(page);
    check(
      `${name}: a tap opens the device’s sheet, its own card in it, a modal dialog named by the device, Home Assistant asked nothing`,
      sheet?.tag === 'fluvy-details-device' &&
        sheet.card === card &&
        sheet.open &&
        sheet.modal &&
        sheet.title === device &&
        (await moreInfo(page)).length === 0,
      JSON.stringify([sheet, await moreInfo(page)]),
    );
    check(
      `${name}: the sheet is no taller than the phone`,
      sheet !== null && sheet.top >= 0 && sheet.bottom <= PHONE.height + 1,
      JSON.stringify(sheet),
    );
    await page.keyboard.press('Escape');
    await settle(page, 350);
    check(`${name}: Escape closes it`, (await sheetOf(page)) === null);
  }

  // the lock's slide is the card's: a tap on it unlocks nothing, a slide to its end does; its "…" is Home Assistant's
  await reset(page);
  await tap(page, 'Front door');
  const knob = await middleOf(page, 'fluvy-lock-card', '.dv-slide__knob');
  const end = await middleOf(page, 'fluvy-lock-card', '.dv-slide__end');
  await page.mouse.click(knob.x, knob.y);
  await settle(page, 300);
  const tapped = await calls(page);
  await page.mouse.move(knob.x, knob.y);
  await page.mouse.down();
  for (let step = 1; step <= 12; step += 1)
    await page.mouse.move(knob.x + ((end.x - knob.x) * step) / 12, knob.y);
  await page.mouse.up();
  await settle(page, 300);
  check(
    'the lock’s sheet: a tap on its slide unlocks nothing, a slide to its end unlocks the door, as on its card',
    tapped.length === 0 &&
      (await calls(page)).map((c) => `${c.s} ${c.t?.entity_id}`).join() ===
        'lock.unlock lock.front_door',
    JSON.stringify([tapped, await calls(page)]),
  );
  await page.locator('body > fluvy-details-device .dt-more').click();
  await settle(page, 350);
  check(
    'the lock’s sheet: its “…” steps aside for Home Assistant’s own details of the lock',
    (await sheetOf(page)) === null && (await moreInfo(page)).join() === 'lock.front_door',
    JSON.stringify(await moreInfo(page)),
  );

  // the alarm's Off needs its code: the card's keypad opens over the sheet, and nothing is disarmed yet
  await reset(page);
  await tap(page, 'Alarm');
  const off = await middleOf(page, 'fluvy-alarm-card', '.fv-option');
  await page.mouse.click(off.x, off.y);
  await settle(page, 400);
  const keypad = await page.evaluate(() => {
    const card = document.querySelector('body > fluvy-details-device > fluvy-alarm-card');
    const pad = card?.shadowRoot?.querySelector('fluvy-keypad');
    const dialog = pad?.shadowRoot?.querySelector('dialog');
    if (!dialog?.open) return null;
    const box = dialog.getBoundingClientRect();
    // what a finger finds at the keypad's middle: the keypad, over the sheet
    let hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    while (hit?.shadowRoot?.elementFromPoint)
      hit =
        hit.shadowRoot.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2) ?? hit;
    return { modal: dialog.matches(':modal'), over: pad.shadowRoot.contains(hit) };
  });
  check(
    'the alarm’s sheet: its Off asks for the code in the card’s keypad, over the sheet, disarming nothing yet',
    keypad?.modal === true &&
      keypad.over &&
      !(await calls(page)).some((c) => c.s.startsWith('alarm_control_panel.')),
    JSON.stringify([keypad, await calls(page)]),
  );
  await page.close();
}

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
