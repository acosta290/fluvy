#!/usr/bin/env node
/**
 * Interaction tests for a number's − and + on its tile (1.27, #297) on the playground's `tile-stepper` sheet: a tap
 * on a half steps the figure by the entity's own step at once and sends it once the taps stop — one call for a tap,
 * one for a burst of them, one for a half held down while it repeats — and never taps the tile: nor does a press on
 * the figure between the halves, nor one on a half out of reach, while a tap on the tile's words still opens its
 * details. A large tile's halves move its line's figure and its ruler with them; a tile that is its own slider too
 * says one figure for a drag and a step. On a touch screen a finger's tap steps once, and a swipe up that starts on
 * the pill scrolls the page and steps nothing. The tiles keep their heights from their config alone (168, 76, 108,
 * 88 with a name in two lines). Real cards on the playground's simulated hass. Exit code 1 on any failure.
 *   PLAYGROUND=http://127.0.0.1:5183/ node interactions-tile-stepper.mjs
 */
import { mousePointer, rulerGeometry } from './lib/gestures.mjs';
import { BASE, calls, frame, moreInfo, reset, settle, startSuite } from './lib/suite.mjs';

const suite = await startSuite();
const { check } = suite;
const page = await suite.sheet('tile-stepper');
const pointer = mousePointer(page);

const ROW = 'Numbers you can step · one a row';
/** Longer than the 650 a burst of taps waits before it is sent, and the mock's answer after it. */
const SENT = 1100;
/** Long enough for a ruler's spring to bring its level to a value set from outside, and short of that wait. */
const FOLLOWED = 450;
const said = (called) => JSON.stringify(called.map((c) => [c.s, c.d]));

/** A frame's tile (its `n`th), in the frame's card (`tag`, its `card`th). */
const tile = (title, n = 0, tag = 'fluvy-tiles-card', card = 0) =>
  frame(page, title).locator(tag).nth(card).locator('article.fv-tile').nth(n);
const half = (of, at) => of.locator('.fv-stepper__half').nth(at);
/** The figure between a tile's halves, as a number. */
const figure = async (of) =>
  Number(
    (await of.locator('.fv-stepper__value > span > span').first().textContent()).replace('−', '-'),
  );
const line = (of) => of.locator('.fv-tile__state').first().textContent();
const height = (of) => of.evaluate((el) => Math.round(el.getBoundingClientRect().height));
/** A real press at the centre of `of`, held `ms`: whatever the browser hit-tests there takes it. */
const press = async (of, ms = 0) => {
  await of.scrollIntoViewIfNeeded();
  const box = await of.boundingBox();
  await pointer.move(box.x + box.width / 2, box.y + box.height / 2);
  await pointer.down();
  if (ms) await pointer.wait(ms);
  await pointer.up();
};

/* ---------- the heights are the config's ---------- */
{
  const rows = [];
  for (const n of [0, 1, 2, 3]) rows.push(await height(tile(ROW, n)));
  check('four presets one a row are 76 each', rows.join(' ') === '76 76 76 76', rows.join(' '));
  const large = await height(tile('Large tiles', 0, 'fluvy-tile-card'));
  check('a large tile with its − and + is 168', large === 168, String(large));
  const mini = await height(tile('Mini tiles'));
  check('a mini tile with its − and + is 108', mini === 108, String(mini));
  const two = await height(tile('A name in two lines'));
  check('a tile whose name takes two lines is 88', two === 88, String(two));
  const gone = await height(tile('Out of reach, quiet'));
  check('out of reach it is 76', gone === 76, String(gone));
  // every half is a finger's target
  const targets = await frame(page, ROW)
    .locator('.fv-stepper__half')
    .evaluateAll((all) =>
      all.map((el) => {
        const { width, height } = el.getBoundingClientRect();
        return `${Math.round(width)}×${Math.round(height)}`;
      }),
    );
  check(
    'every half is 44 × 44',
    targets.length === 8 && targets.every((size) => size === '44×44'),
    targets.join(' '),
  );
}

/* ---------- a tap steps at once and is sent once ---------- */
{
  const comfort = tile(ROW, 0);
  await reset(page);
  const from = await figure(comfort);
  await press(half(comfort, 1));
  const shown = await figure(comfort);
  await settle(page, 300);
  const waiting = await calls(page);
  await settle(page, SENT);
  const sent = await calls(page);
  check(
    `a tap on + shows ${from + 0.5} at once and sends nothing yet`,
    shown === from + 0.5 && waiting.length === 0,
    `${shown} · ${said(waiting)}`,
  );
  check(
    `…and once the taps stop, input_number.set_value ${from + 0.5}, once`,
    sent.length === 1 && sent[0].s === 'input_number.set_value' && sent[0].d.value === from + 0.5,
    said(sent),
  );
  check('the figure stays once the number answers', (await figure(comfort)) === from + 0.5);
}

/* ---------- a burst of taps is one call, a held half too ---------- */
{
  const eco = tile(ROW, 1);
  await reset(page);
  const from = await figure(eco);
  for (let tap = 0; tap < 3; tap += 1) {
    await press(half(eco, 1));
    await pointer.wait(120);
  }
  await settle(page, SENT);
  const burst = await calls(page);
  check(
    `three quick taps are one call: ${from + 1.5}`,
    burst.length === 1 && burst[0].d.value === from + 1.5,
    said(burst),
  );
  const away = tile(ROW, 2);
  await reset(page);
  const before = await figure(away);
  // held past the 420 ms a half waits, it repeats every 110
  await press(half(away, 0), 900);
  const held = await figure(away);
  await settle(page, SENT);
  const repeated = await calls(page);
  const opened = await moreInfo(page);
  check(
    'a half held down repeats its step, and its last figure is sent once',
    held <= before - 1.5 && repeated.length === 1 && repeated[0].d.value === held,
    `${before} → ${held} · ${said(repeated)}`,
  );
  check('…and is never the tile’s hold: no details', opened.length === 0, JSON.stringify(opened));
}

/* ---------- the pill is its own, the tile's tap what it was ---------- */
{
  const frost = tile(ROW, 3);
  await reset(page);
  await press(frost.locator('.fv-stepper__value'));
  await settle(page, 400);
  const between = [await calls(page), await moreInfo(page)];
  check(
    'a press on the figure between the halves is nobody’s: no call, no details',
    between[0].length === 0 && between[1].length === 0,
    `${said(between[0])} ${JSON.stringify(between[1])}`,
  );
  await press(frost.locator('.fv-tile__name'));
  await settle(page, 400);
  const opened = await moreInfo(page);
  check(
    'a tap on the tile’s words still opens its details',
    opened.length === 1 && opened[0] === 'input_number.ts_frost',
    JSON.stringify(opened),
  );
  const boiler = tile('Out of reach, quiet');
  await reset(page);
  const disabled = await half(boiler, 1).isDisabled();
  await press(half(boiler, 1));
  await settle(page, SENT);
  const none = [await calls(page), await moreInfo(page)];
  check(
    'out of reach a half is disabled, and a press on it does nothing',
    disabled && none[0].length === 0 && none[1].length === 0,
    `${disabled} ${said(none[0])} ${JSON.stringify(none[1])}`,
  );
}

/* ---------- a large tile: the line's figure and the ruler follow ---------- */
{
  const eco = tile('Large tiles', 0, 'fluvy-tile-card', 1);
  const ruler = eco.locator('fluvy-ruler .fv-ruler').first();
  await reset(page);
  const from = Number(await ruler.getAttribute('aria-valuenow'));
  await press(half(eco, 1));
  const words = (await line(eco))?.trim();
  // the knob travels there on its spring, before the number has been told
  await settle(page, FOLLOWED);
  const stands = [Number(await ruler.getAttribute('aria-valuenow')), (await calls(page)).length];
  await settle(page, SENT);
  const sent = await calls(page);
  check(
    `a large tile’s + moves its line’s figure and its ruler to ${from + 0.5}, before it is sent`,
    words?.includes(`${(from + 0.5).toFixed(1)} °C`) && stands[0] === from + 0.5 && stands[1] === 0,
    `${words} · ${stands.join(' · ')}`,
  );
  check('…and is sent once', sent.length === 1 && sent[0].d.value === from + 0.5, said(sent));
}

/* ---------- its own slider too: a drag and a step say one figure ---------- */
{
  const sub = tile('Its own slider too', 1);
  const box = sub.locator('fluvy-ruler .fv-ruler').first();
  await box.scrollIntoViewIfNeeded();
  const geo = await rulerGeometry(box, box);
  const level = async () => Number(await box.getAttribute('aria-valuenow'));
  await reset(page);
  const from = await level();
  // grabbed on the tile's words and slid a fifth of the tile along it: four of the scale's twenty steps
  await pointer.move(geo.at(20), geo.y);
  await pointer.down();
  await pointer.move(geo.at(30), geo.y, 4);
  await pointer.move(geo.at(40), geo.y, 6);
  const under = await figure(sub);
  await pointer.up();
  await settle(page, 300);
  const slid = await calls(page);
  check(
    `a drag along the tile moves the figure between the halves under the finger: ${from + 4}`,
    under === from + 4,
    String(under),
  );
  check(
    '…and is sent once, on release',
    slid.length === 1 && slid[0].s === 'number.set_value' && slid[0].d.value === from + 4,
    said(slid),
  );
  await settle(page, 400);
  await reset(page);
  await press(half(sub, 1));
  const shown = await figure(sub);
  await settle(page, FOLLOWED);
  const stepped = [shown, await level(), (await calls(page)).length];
  await settle(page, SENT);
  const sent = await calls(page);
  check(
    `a step then moves the band with the figure, before it is sent: ${from + 5}`,
    stepped[0] === from + 5 && stepped[1] === from + 5 && stepped[2] === 0,
    stepped.join(' · '),
  );
  check('…and is sent once', sent.length === 1 && sent[0].d.value === from + 5, said(sent));
}

/* ---------- a touch screen: a tap steps once, a swipe scrolls ---------- */
{
  const context = await suite.browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  const phone = await context.newPage();
  await phone.goto(`${BASE}?sheet=tile-stepper&width=358`);
  await phone.waitForSelector('html[data-ready="1"]');
  await phone.waitForTimeout(900);
  const cdp = await context.newCDPSession(phone);
  const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const frost = frame(phone, ROW).locator('fluvy-tiles-card').first().locator('article').nth(3);
  await frost.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await phone.waitForTimeout(300);
  const plus = await frost.locator('.fv-stepper__half').nth(1).boundingBox();
  const at = { x: plus.x + plus.width / 2, y: plus.y + plus.height / 2 };
  const shown = async () =>
    Number(await frost.locator('.fv-stepper__value > span > span').first().textContent());
  const from = await shown();
  await reset(phone);
  await touch('touchStart', [at]);
  await phone.waitForTimeout(60);
  await touch('touchEnd', []);
  await phone.waitForTimeout(SENT);
  const tapped = await calls(phone);
  check(
    `a finger’s tap on + steps once: ${from + 0.5}`,
    (await shown()) === from + 0.5 && tapped.length === 1 && tapped[0].d.value === from + 0.5,
    `${await shown()} · ${said(tapped)}`,
  );
  await reset(phone);
  const before = await phone.evaluate(() => Math.round(window.scrollY));
  await touch('touchStart', [at]);
  for (let i = 1; i <= 12; i += 1) {
    await touch('touchMove', [{ x: at.x, y: at.y - (220 * i) / 12 }]);
    await phone.waitForTimeout(16);
  }
  await touch('touchEnd', []);
  await phone.waitForTimeout(SENT);
  const swiped = await calls(phone);
  const scrolled = (await phone.evaluate(() => Math.round(window.scrollY))) - before;
  check(
    'a swipe up that starts on the pill scrolls the page and steps nothing',
    scrolled > 60 && swiped.length === 0,
    `scrolled ${scrolled} · ${said(swiped)}`,
  );
  await context.close();
}

await suite.finish();
