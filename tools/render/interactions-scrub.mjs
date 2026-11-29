#!/usr/bin/env node
/**
 * A finger on a chart, on a phone (the owner's report, 1.27): on every surface that reads a chart by pointing at it
 * (`scrub()`: the Sensor card, the Chart card's plot and its strips, the Energy card's line, its whole house and its
 * sources, the Energy usage card, the Production card's hours and arrays, the History bars card, a details sheet's
 * day, the History page's charts and its state lines) a finger set down reads the chart there, slid along it keeps
 * reading it from one end to the other while the page stays still, and lifted lets the chart read now again; a swipe
 * up (or down, where the page ends under it) that starts on the chart still scrolls the page and leaves it at now
 * (#166); in a Swipe card of charts (#235's) a sideways slide on a plot reads the chart, as one on a ruler is the
 * ruler's, and one across the rest of the card turns its page. The touches are the browser's own
 * (`Input.dispatchTouchEvent`): a surface the browser may pan sideways is taken from the finger as soon as it slides
 * (`pointercancel`), as on a phone. Under `ENGINE=webkit` (Safari's engine, which takes no touch along a page from
 * here) each surface is checked for what Safari hands a slide by, its `touch-action`, and a finger's tap there in
 * WebKit's own touches reads the chart and lets it go. Exit code 1 on any failure.
 *   PLAYGROUND=http://127.0.0.1:5183/ node interactions-scrub.mjs
 *   ENGINE=webkit PLAYGROUND=http://127.0.0.1:5183/ node interactions-scrub.mjs
 */
import { BASE, ENGINE, frame, settle, startSuite } from './lib/suite.mjs';

const suite = await startSuite();
const { check } = suite;

const context = await suite.browser.newContext({
  hasTouch: true,
  isMobile: ENGINE !== 'firefox',
  viewport: { width: 390, height: 844 },
});

/** The History page, its clock pinned to the sheets' evening. */
const HISTORY = 'history=1&live=0&at=2026-09-17T21:47:12&lang=en';

/** Every surface that scrubs: its name, the playground page and frame it is read on, its card and its surface. */
const CHARTS = [
  [
    'the Sensor card',
    'sheet=ambient',
    'Sensors · two on one chart',
    'fluvy-sensor-card',
    '.am-chart',
  ],
  ['the Chart card', 'sheet=chart', 'Chart · history', 'fluvy-chart-card', '.ch-chart'],
  [
    'the Chart card’s strips',
    'sheet=chart-states',
    'Chart states · tablet and charger, a phone',
    'fluvy-chart-card',
    '.ch-strips',
  ],
  ['the Energy card’s line', 'sheet=energy', 'Energy', 'fluvy-energy-card', '.ef-chart'],
  [
    'the Energy card’s whole house',
    'sheet=flow',
    'Issue #49 · a phone',
    'fluvy-energy-card',
    '.en-chart',
  ],
  [
    'the Energy card’s sources',
    'sheet=flow',
    'By source · a hybrid inverter, with power',
    'fluvy-energy-card',
    '.en-chart',
  ],
  ['the Energy usage card', 'sheet=usage', 'A day', 'fluvy-energy-usage-card', '.eu-chart'],
  ['the Production card’s hours', 'sheet=solar', 'Production', 'fluvy-production-card', '.so-bars'],
  [
    'the Production card’s arrays',
    'sheet=arrays',
    'Two arrays',
    'fluvy-production-card',
    '.pr-chart',
  ],
  [
    'the History bars card',
    'sheet=history-bars',
    'House consumption',
    'fluvy-history-bars-card',
    '.hb-chart',
  ],
  [
    'a details sheet’s day',
    'sheet=details',
    'Living room · a measure over the house’s twelve hours',
    'fluvy-details-history',
    '.dh-plot',
  ],
  ['the History page’s chart', HISTORY, null, 'fluvy-history', '.hs-plot'],
  ['the History page’s state lines', HISTORY, null, 'fluvy-history', '.hs-lines'],
];

/** A playground page on the touch screen, ready, and the finger on it. */
async function open(query) {
  const page = await context.newPage();
  await page.goto(`${BASE}?${query}${query.startsWith('sheet=') ? '&width=360' : ''}`);
  await page.waitForSelector('html[data-ready="1"]');
  if (query.startsWith('history='))
    await page.waitForFunction(
      () => document.querySelector('fluvy-history')?.shadowRoot?.querySelector('.hs-main'),
      null,
      { timeout: 20000 },
    );
  await page.waitForTimeout(1200);
  const cdp = ENGINE === 'chromium' ? await context.newCDPSession(page) : null;
  const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  return { page, touch };
}

/**
 * A chart's surface brought to the middle of the screen: a point `f` along it, where it stands on the screen (what
 * the page's scroll moves, the window's or the History page's own), and what it reads — its card's place on it (the
 * scrub controller's, 0–1 or a slot's), null while it reads now.
 */
async function surface(on, title, tag, part) {
  const card = (title ? frame(on.page, title) : on.page).locator(tag).first();
  const target = card.locator(part).first();
  if (!(await target.count())) return null;
  await target.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await settle(on.page, 400);
  const box = await target.boundingBox();
  return {
    target,
    at: (f) => ({ x: box.x + box.width * f, y: box.y + box.height / 2 }),
    top: async () => Math.round((await target.boundingBox()).y),
    read: () => target.evaluate((el) => el.getRootNode().host.scrubber?.value ?? null),
  };
}

const shown = (values) => values.map((v) => (v === null ? 'now' : Number(v.toFixed(3)))).join(' ');

const pages = new Map();
for (const [name, query, title, tag, part] of CHARTS) {
  if (!pages.has(query)) pages.set(query, await open(query));
  const on = pages.get(query);
  const it = await surface(on, title, tag, part);
  if (!it) {
    check(`${name} is on the playground`, false, `no ${tag} ${part}`);
    continue;
  }

  if (ENGINE !== 'chromium') {
    const pans = await it.target.evaluate((el) => getComputedStyle(el).touchAction);
    check(
      `${ENGINE}: on ${name} a sideways slide is the chart’s, up and down the page’s`,
      pans === 'pan-y',
      `touch-action ${pans}`,
    );
    // WebKit's own finger: set down it reads where it is, lifted it reads now
    await it.target.evaluate((el) => {
      window.__downRead = undefined;
      el.addEventListener(
        'pointerdown',
        () => (window.__downRead = el.getRootNode().host.scrubber?.value ?? null),
        { once: true },
      );
    });
    const tap = it.at(0.5);
    await on.page.touchscreen.tap(tap.x, tap.y);
    await settle(on.page, 200);
    const down = await on.page.evaluate(() => window.__downRead);
    const after = await it.read();
    check(
      `${ENGINE}: a finger’s tap on ${name} reads it there, and lifted it reads now`,
      typeof down === 'number' && after === null,
      `${down} → ${after}`,
    );
    continue;
  }

  // a finger set down near the start and slid to near the end: read at every step, the page still
  const before = await it.top();
  const steps = 16;
  const values = [];
  await on.touch('touchStart', [it.at(0.08)]);
  await settle(on.page, 40);
  values.push(await it.read());
  for (let i = 1; i <= steps; i++) {
    await on.touch('touchMove', [it.at(0.08 + (0.84 * i) / steps)]);
    await on.page.waitForTimeout(16);
    values.push(await it.read());
  }
  const held = values.every((v) => v !== null);
  const along = values.every((v, i) => i === 0 || v === null || v >= values[i - 1]);
  const first = values[0];
  const last = values.at(-1);
  check(
    `a finger sliding along ${name} keeps reading it from one end to the other, the page still`,
    held && along && last > first && (await it.top()) === before,
    shown(values),
  );
  await on.touch('touchEnd', []);
  await settle(on.page, 200);
  const lifted = await it.read();
  check(`lifted from ${name}, the chart reads now`, lifted === null, `${lifted}`);

  // a swipe up that starts on the chart scrolls the page, and leaves it at now (#166); down, where the page ends under it
  let scrolled = 0;
  for (const way of [-1, 1]) {
    const from = it.at(0.5);
    const top = await it.top();
    await on.touch('touchStart', [from]);
    for (let i = 1; i <= 12; i++) {
      await on.touch('touchMove', [{ x: from.x, y: from.y + (way * 220 * i) / 12 }]);
      await on.page.waitForTimeout(16);
    }
    await on.touch('touchEnd', []);
    await settle(on.page, 600);
    scrolled = Math.abs((await it.top()) - top);
    if (scrolled > 60) break;
  }
  const rest = await it.read();
  check(
    `a swipe up or down from ${name} scrolls the page, and the chart reads now`,
    scrolled > 60 && rest === null,
    `scrolled ${scrolled} · ${rest}`,
  );
}

/* ---------- the owner's card: its readout says the time under the finger, and now again once it is lifted ---------- */
if (ENGINE === 'chromium') {
  const on = pages.get('sheet=flow');
  const it = await surface(on, 'Issue #49 · a phone', 'fluvy-energy-card', '.en-chart');
  const card = frame(on.page, 'Issue #49 · a phone').locator('fluvy-energy-card').first();
  const label = () =>
    card
      .locator('.ef-key .fv-readout__label')
      .first()
      .evaluate((el) => el.textContent.trim());
  const resting = await label();
  const said = [];
  await on.touch('touchStart', [it.at(0.3)]);
  for (let i = 1; i <= 8; i++) {
    await on.touch('touchMove', [it.at(0.3 + 0.05 * i)]);
    await on.page.waitForTimeout(16);
    said.push(await label());
  }
  await on.touch('touchEnd', []);
  await settle(on.page, 200);
  const back = await label();
  check(
    'the whole house read by a sliding finger says each moment’s time, then what it said at rest',
    said.every((s) => /\d:\d\d/.test(s)) && new Set(said).size > 1 && back === resting,
    `${resting} | ${said.join(', ')} | ${back}`,
  );
}

/*
 * ---------- a Swipe card of charts (#235's): a sideways slide on a plot is the chart's, as on a ruler; one across the
 * rest of the card turns its page ----------
 */
if (ENGINE === 'chromium') {
  const on = await open('sheet=swipe');
  const swipe = frame(on.page, 'Charts · a page each').locator('fluvy-swipe-card').first();
  await swipe.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await settle(on.page, 400);
  const turned = () =>
    swipe.evaluate((el) => {
      const track = el.shadowRoot.querySelector('.sw-track');
      return Math.round(track.scrollLeft / track.clientWidth);
    });
  const chart = swipe.locator('fluvy-chart-card').first();
  /** A finger across the card from its right to its left at `y`, what the first chart read on the way. */
  const across = async (y) => {
    const box = await swipe.boundingBox();
    const read = [];
    await on.touch('touchStart', [{ x: box.x + box.width * 0.8, y }]);
    for (let i = 1; i <= 12; i++) {
      await on.touch('touchMove', [{ x: box.x + box.width * (0.8 - (0.65 * i) / 12), y }]);
      await on.page.waitForTimeout(16);
      read.push(await chart.evaluate((el) => el.scrubber?.value ?? null));
    }
    await on.touch('touchEnd', []);
    await settle(on.page, 1200);
    return read;
  };
  const plot = await chart.locator('.ch-chart').boundingBox();
  const read = await across(plot.y + plot.height / 2);
  check(
    'in a Swipe card a sideways slide on a chart’s plot reads the chart, and the page stays',
    read.every((v) => v !== null) && read.at(-1) < read[0] && (await turned()) === 0,
    `${shown(read)} · page ${await turned()}`,
  );
  await across((await swipe.boundingBox()).y + 30);
  check('a slide across the card above the plot turns its page', (await turned()) === 1);
  pages.set('sheet=swipe', on);
}

for (const on of pages.values()) await on.page.close();
await context.close();
await suite.finish();
