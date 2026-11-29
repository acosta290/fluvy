#!/usr/bin/env node
/**
 * Interaction tests for a compact tile's line of its own (1.27, Discussion #262) on the playground's `tile-line` sheet:
 * a tile asked to be its own slider (`slider`) sets its level with a drag along it — relative, never a jump on grab,
 * sent once on release, its line saying the figure under the finger while it moves — and toggles nothing; a still
 * press is still the tile's tap (its toggle), a still press of 500 ms its hold (the details); a drag on a lamp asleep
 * wakes it at that level; a player's drag sets its volume; out of reach it slides nothing and its tap opens the
 * details. A round at its end (`quick_actions`) runs its own action and never the tile's — a blind's close, a player's
 * pause, a lamp's scene — and a drag that starts on a round moves no slider. On a touch screen a swipe up that starts
 * on a tile scrolls the page and sets nothing, and with hold to slide on (`&hold=1`) a finger that slides at once moves
 * nothing while one held still first sets the level once; a phone's column holds a blind's three rounds beside its
 * name, two a row none. The tiles keep their heights from their config alone (76, 88 with two name lines, 84 inside a
 * room's card and in the template card's card look). Real cards on the playground's simulated hass. Exit code 1 on
 * any failure.
 *   PLAYGROUND=http://127.0.0.1:5183/ node interactions-tile-line.mjs
 */
import { mousePointer, rulerGeometry } from './lib/gestures.mjs';
import { BASE, calls, frame, moreInfo, reset, settle, startSuite } from './lib/suite.mjs';

const suite = await startSuite();
const { check } = suite;
const page = await suite.sheet('tile-line');
const pointer = mousePointer(page);

const LIVING = 'A living room on four lines';
const said = (called) => JSON.stringify(called.map((c) => [c.s, c.d]));

/** A frame's tile (its `n`th), in the frame's card (`tag`). */
const tile = (title, n = 0, tag = 'fluvy-tiles-card') =>
  frame(page, title).locator(tag).first().locator('article.fv-tile').nth(n);
/** A tile's band (its ruler, as large as the tile), brought into view, and its geometry. */
const band = async (of) => {
  const box = of.locator('fluvy-ruler .fv-ruler').first();
  await box.scrollIntoViewIfNeeded();
  return rulerGeometry(box, box);
};
/** The level a tile's band stands at, as it says it. */
const level = async (of) =>
  Number(await of.locator('fluvy-ruler .fv-ruler').first().getAttribute('aria-valuenow'));
/** What a tile's line says. */
const line = (of) => of.locator('.fv-tile__state').first().textContent();
/** How much of its level's handle a tile's band shows: 1 under a finger that moves it, 0 at rest. */
const handle = (of) =>
  of
    .locator('fluvy-ruler')
    .first()
    .evaluate((el) => getComputedStyle(el.shadowRoot.querySelector('.sb-fill__handle')).opacity);
/** A round at a tile's end, by what a reader hears for it. */
const round = (of, name) => of.locator(`.lt-bulbs .lt-bulb[aria-label^="${name}"]`).first();
const height = (of) => of.evaluate((el) => Math.round(el.getBoundingClientRect().height));

/* ---------- the heights are the config's ---------- */
{
  const heights = [];
  for (const n of [0, 1, 2, 3]) heights.push(await height(tile(LIVING, n)));
  check(
    'a living room’s four lines are 76 each',
    heights.join(' ') === '76 76 76 76',
    heights.join(' '),
  );
  const two = await height(tile('A name in two lines'));
  check('a tile whose name takes two lines is 88', two === 88, String(two));
  const inner = await height(tile('Room card', 0, 'fluvy-room-card'));
  check('a room’s tile is 84', inner === 84, String(inner));
  const carded = await height(tile('Template card', 0, 'fluvy-template-card >> nth=1'));
  check('the template card’s card look is 84', carded === 84, String(carded));
  // the band is as large as its tile
  const ceiling = tile(LIVING);
  const geo = await band(ceiling);
  const box = await ceiling.boundingBox();
  check(
    'the band covers its tile',
    Math.round(geo.box.width) === Math.round(box.width) &&
      Math.round(geo.box.height) === Math.round(box.height),
    `${geo.box.width}×${geo.box.height} on ${box.width}×${box.height}`,
  );
}

/* ---------- a drag sets the level, once, and toggles nothing ---------- */
{
  const ceiling = tile(LIVING);
  const geo = await band(ceiling);
  await reset(page);
  const from = await level(ceiling);
  // grabbed at 40 % of the tile, 40 below the level: the level moves by the drag, never to the finger
  await pointer.move(geo.at(40), geo.y);
  await pointer.down();
  await pointer.move(geo.at(35), geo.y, 4);
  await pointer.move(geo.at(30), geo.y, 6);
  const moving = await line(ceiling);
  await pointer.wait(200);
  const gripped = await handle(ceiling);
  await pointer.up();
  await settle(page, 150);
  const slid = await calls(page);
  const rested = await handle(ceiling);
  check(
    'under the finger the level’s end shows its handle, and at rest none',
    gripped === '1' && rested === '0',
    `${gripped} → ${rested}`,
  );
  check(
    `a drag along the tile sets the brightness once, relative: light.turn_on ${from - 10} %`,
    slid.length === 1 && slid[0].s === 'light.turn_on' && slid[0].d.brightness_pct === from - 10,
    said(slid),
  );
  check(
    'its line says the figure under the finger while it moves',
    moving?.includes(`${from - 10} %`),
    String(moving),
  );
  await settle(page, 600);
  // a still press is the tile's tap: the lamp goes off
  await reset(page);
  await pointer.move(geo.at(50), geo.y);
  await pointer.down();
  await pointer.up();
  await settle(page, 150);
  const tapped = await calls(page);
  check(
    'a still press is the tile’s tap: light.turn_off',
    tapped.length === 1 && tapped[0].s === 'light.turn_off',
    said(tapped),
  );
  await settle(page, 600);
  // a still press of 500 ms is the tile's hold: its details, and nothing toggles
  await reset(page);
  await pointer.move(geo.at(50), geo.y);
  await pointer.down();
  await pointer.wait(650);
  await pointer.up();
  await settle(page, 200);
  const opened = await moreInfo(page);
  const after = await calls(page);
  check(
    'a still press of 500 ms opens the details, and nothing toggles',
    opened.length === 1 && opened[0] === 'light.tl_ceiling' && after.length === 0,
    `${JSON.stringify(opened)} ${said(after)}`,
  );
  await settle(page, 600);
}

/* ---------- a lamp asleep wakes at the level; a player's volume; out of reach, nothing ---------- */
{
  const shelf = tile('Asleep, out of reach, quiet');
  const geo = await band(shelf);
  await reset(page);
  await pointer.move(geo.at(10), geo.y);
  await pointer.down();
  await pointer.move(geo.at(20), geo.y, 4);
  await pointer.move(geo.at(30), geo.y, 6);
  await pointer.up();
  await settle(page, 150);
  const woke = await calls(page);
  check(
    'a drag along a lamp asleep wakes it at the level: light.turn_on 20 %',
    woke.length === 1 && woke[0].s === 'light.turn_on' && woke[0].d.brightness_pct === 20,
    said(woke),
  );
  await settle(page, 600);

  const speaker = tile(LIVING, 3);
  const at = await band(speaker);
  await reset(page);
  const volume = await level(speaker);
  await pointer.move(at.at(volume), at.y);
  await pointer.down();
  await pointer.move(at.at(volume + 5), at.y, 4);
  await pointer.move(at.at(volume + 10), at.y, 6);
  await pointer.up();
  await settle(page, 150);
  const set = await calls(page);
  check(
    `a drag along a player sets its volume once: media_player.volume_set ${(volume + 10) / 100}`,
    set.length === 1 &&
      set[0].s === 'media_player.volume_set' &&
      Math.round(set[0].d.volume_level * 100) === volume + 10,
    said(set),
  );
  await settle(page, 600);

  const gone = tile('Asleep, out of reach, quiet', 1);
  const dead = await band(gone);
  await reset(page);
  await pointer.move(dead.at(30), dead.y);
  await pointer.down();
  await pointer.move(dead.at(60), dead.y, 6);
  await pointer.up();
  await settle(page, 150);
  const none = await calls(page);
  await pointer.move(dead.at(30), dead.y);
  await pointer.down();
  await pointer.up();
  await settle(page, 150);
  const asked = await moreInfo(page);
  check(
    'out of reach, a drag sets nothing and a tap opens the details',
    none.length === 0 && asked.length === 1 && asked[0] === 'light.tl_hall',
    `${said(none)} ${JSON.stringify(asked)}`,
  );
  await settle(page, 600);
}

/* ---------- a round runs its own action, never the tile's ---------- */
for (const [what, n, name, service] of [
  ['the blind’s close', 2, 'Close', 'cover.close_cover'],
  ['the blind’s stop', 2, 'Stop', 'cover.stop_cover'],
  ['the speaker’s pause', 3, 'Pause', 'media_player.media_pause'],
  ['the lamp’s scene', 1, 'Reading', 'scene.turn_on'],
]) {
  const it = tile(LIVING, n);
  const button = round(it, name);
  await button.scrollIntoViewIfNeeded();
  await reset(page);
  await button.click();
  await settle(page, 200);
  const called = await calls(page);
  const opened = await moreInfo(page);
  check(
    `a tap on ${what} runs ${service}, and the tile neither toggles nor opens`,
    called.length === 1 && called[0].s === service && opened.length === 0,
    `${said(called)} ${JSON.stringify(opened)}`,
  );
  await settle(page, 600);
}
{
  // a press that starts on a round and slides off it is no drag of the tile's
  const blind = tile(LIVING, 2);
  const button = await round(blind, 'Close').boundingBox();
  await reset(page);
  const from = await level(blind);
  const x = button.x + button.width / 2;
  const y = button.y + button.height / 2;
  await pointer.move(x, y);
  await pointer.down();
  await pointer.move(x - 60, y, 6);
  await pointer.move(x - 120, y, 6);
  await pointer.up();
  await settle(page, 200);
  const called = await calls(page);
  check(
    'a press that starts on a round and slides moves no slider',
    called.every((c) => c.s !== 'cover.set_cover_position') && (await level(blind)) === from,
    said(called),
  );
  await settle(page, 600);
}

/* ---------- a touch screen: the page scrolls; hold to slide holds ---------- */
for (const hold of [false, true]) {
  const context = await suite.browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  const phone = await context.newPage();
  await phone.goto(`${BASE}?sheet=tile-line&width=360${hold ? '&hold=1' : ''}`);
  await phone.waitForSelector('html[data-ready="1"]');
  await phone.waitForTimeout(900);
  const cdp = await context.newCDPSession(phone);
  const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const slide = async (from, to, wait = 0, steps = 12) => {
    await touch('touchStart', [from]);
    if (wait) await phone.waitForTimeout(wait);
    for (let i = 1; i <= steps; i++) {
      await touch('touchMove', [
        { x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps },
      ]);
      await phone.waitForTimeout(16);
    }
    await touch('touchEnd', []);
  };
  const ceiling = frame(phone, LIVING)
    .locator('fluvy-tiles-card')
    .first()
    .locator('article')
    .first();
  await ceiling.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await phone.waitForTimeout(300);
  const box = await ceiling.boundingBox();
  const at = (f) => ({ x: box.x + box.width * f, y: box.y + box.height / 2 });
  const scrollY = () => phone.evaluate(() => Math.round(window.scrollY));
  const value = () =>
    ceiling.locator('fluvy-ruler .fv-ruler').first().getAttribute('aria-valuenow').then(Number);

  if (!hold) {
    // a phone's column holds a blind's open, stop and close beside its name; two a row hold none, their sliders stay
    const living = frame(phone, LIVING).locator('fluvy-tiles-card').first().locator('article');
    const blind = await living.nth(2).locator('.lt-bulbs .lt-bulb').count();
    const paired = await frame(phone, 'Two a row').locator('.lt-bulbs .lt-bulb').count();
    const bands = await frame(phone, 'Two a row').locator('fluvy-ruler[look="fill"]').count();
    check(
      'at a phone’s column the blind holds its three rounds; two a row hold none and keep their sliders',
      blind === 3 && paired === 0 && bands === 4,
      `blind ${blind} · two a row ${paired} rounds, ${bands} bands`,
    );
    await reset(phone);
    const before = await scrollY();
    const start = at(0.3);
    await slide(start, { x: start.x, y: start.y - 220 });
    await phone.waitForTimeout(600);
    const called = await calls(phone);
    const scrolled = (await scrollY()) - before;
    check(
      'on a touch screen a swipe up that starts on a tile scrolls the page and sets nothing',
      scrolled > 60 && called.length === 0,
      `scrolled ${scrolled} · ${said(called)}`,
    );
  } else {
    await reset(phone);
    const from = await value();
    await slide(at(0.4), at(0.6));
    await phone.waitForTimeout(600);
    const quick = await calls(phone);
    check(
      'with hold to slide on, a finger that slides along a tile at once moves nothing',
      quick.length === 0 && (await value()) === from,
      said(quick),
    );
    await reset(phone);
    await slide(at(0.6), at(0.4), 300, 14);
    await phone.waitForTimeout(600);
    const held = await calls(phone);
    check(
      `with hold to slide on, a finger held still, then sliding, sets ${from - 20} % once`,
      held.length === 1 && held[0].s === 'light.turn_on' && held[0].d.brightness_pct === from - 20,
      `${from} → ${said(held)}`,
    );
  }
  await context.close();
}

await suite.finish();
