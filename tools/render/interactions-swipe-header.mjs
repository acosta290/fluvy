#!/usr/bin/env node
/**
 * Interaction tests for the Swipe card's header (#291) on the playground's `swipe-pages` sheet, in Chromium and in
 * WebKit (`ENGINE=webkit`, the engine #235's fade was made for). A tap on a header's chip or round turns to its page,
 * the item marked at once and the page laid beside the one in view, so the row slides to it as a swipe does: the
 * pages between never show and the row never fades; at rest it is laid out in its order again, standing on the page.
 * The next page glides in as ever; a bar on a header's card slides as its chips do; a trackpad's sideways wheel turns a
 * page and the marked item follows; an arrow on the header turns a page and the focus goes with its item; a card of the
 * person's held as the header asks for a page by its id (`fire-dom-event`, `fluvy_swipe`); with reduced motion a turn
 * is at once; every card stands as tall as it declares; and nothing writes a config.
 * Exit code 1 on any failure.
 *   PLAYGROUND=http://127.0.0.1:5513/ node interactions-swipe-header.mjs
 *   ENGINE=webkit PLAYGROUND=http://127.0.0.1:5513/ node interactions-swipe-header.mjs
 */
import { frame, settle, startSuite } from './lib/suite.mjs';

const suite = await startSuite();
const { check } = suite;

/** What a snapped row needs to come to rest, with room. */
const REST = 900;

/** The swipe card of a frame (its `n`th). */
const card = (page, title, n = 0) => frame(page, title).locator(':scope > fluvy-swipe-card').nth(n);

/** Where a swipe card stands: its page, its header's items and the marked ones, the page in view, its order, height. */
const seen = (locator) =>
  locator.evaluate((el) => {
    const root = el.shadowRoot;
    const track = root.querySelector('.sw-track');
    const items = [...root.querySelectorAll('.sw-head [data-page]')];
    const pages = [...root.querySelectorAll('.sw-page')];
    return {
      at: el.at_,
      items: items.length,
      current: items.flatMap((item, at) => (item.getAttribute('aria-current') ? [at] : [])),
      stops: items.map((item) => item.tabIndex),
      lit: items.flatMap((item, at) =>
        item.matches('.is-active, .is-on') && item.querySelector('.lt-bulb.is-on, .fv-chip__pill')
          ? [at]
          : [],
      ),
      shown: pages.findIndex(
        (box) =>
          !box.hidden &&
          Math.abs(box.getBoundingClientRect().left - track.getBoundingClientRect().left) < 2,
      ),
      order: pages.map((box) => Number(box.style.order)),
      held: [...el.children]
        .filter((child) => child.slot.startsWith('p'))
        .map((child) => Number(child.slot.slice(1)))
        .sort((a, b) => a - b),
      height: Math.round(el.getBoundingClientRect().height),
      declared: el.constructor.layoutHeight(el.config),
      focused: root.activeElement?.getAttribute('data-page') ?? null,
    };
  });

/**
 * What the row shows while a turn moves it, frame by frame for `ms`: each page that shows any of itself in the row, and
 * the row's least opacity (below 1: it faded).
 */
const watchTurn = (locator, ms = 700) =>
  locator.evaluate(
    (el, ms) =>
      new Promise((resolve) => {
        const root = el.shadowRoot;
        const track = root.querySelector('.sw-track');
        const shown = new Set();
        let faded = 1;
        const start = performance.now();
        const look = () => {
          const row = track.getBoundingClientRect();
          for (const box of root.querySelectorAll('.sw-page')) {
            const r = box.getBoundingClientRect();
            if (!box.hidden && Math.min(r.right, row.right) - Math.max(r.left, row.left) > 1)
              shown.add(Number(box.dataset.page));
          }
          faded = Math.min(faded, Number(getComputedStyle(track).opacity));
          if (performance.now() - start < ms) requestAnimationFrame(look);
          else resolve({ shown: [...shown].sort((a, b) => a - b), faded });
        };
        requestAnimationFrame(look);
      }),
    ms,
  );

/** Taps the `n`th item of a card's header, and watches the turn it makes. */
const tapItem = async (locator, n) => {
  const watching = watchTurn(locator);
  await locator.locator('.sw-head [data-page]').nth(n).click();
  const turn = await watching;
  await settle(locator.page(), REST);
  return turn;
};

const watchConfigs = (page) =>
  page.evaluate(() => {
    window.__configs = [];
    window.addEventListener('config-changed', (event) => window.__configs.push(event.detail), true);
  });

/* ---------- chips, rounds, bars, a trackpad, the keys ---------- */
{
  const page = await suite.sheet('swipe-pages');
  await watchConfigs(page);
  const chips = card(page, 'Header · chips');
  await chips.scrollIntoViewIfNeeded();
  let now = await seen(chips);
  check(
    'a chip a page over the pages, the first marked and the only stop of the Tab key',
    now.at === 0 &&
      now.items === 3 &&
      now.current.join() === '0' &&
      now.lit.join() === '0' &&
      now.stops.join() === '0,-1,-1',
    JSON.stringify(now),
  );
  // two pages on: laid beside the one in view, it slides in; the page between never shows, the row never fades
  let turn = await tapItem(chips, 2);
  now = await seen(chips);
  check(
    'a chip two pages on slides its page in beside the first, the page between never shown, nothing faded',
    turn.shown.join() === '0,2' && turn.faded === 1,
    JSON.stringify(turn),
  );
  check(
    'at rest it stands on that page, its chip marked, the row in its order again with its neighbour built',
    now.at === 2 &&
      now.shown === 2 &&
      now.current.join() === '2' &&
      now.order.join() === '0,1,2' &&
      now.held.join() === '1,2',
    JSON.stringify(now),
  );
  check(
    'having shown its tallest page, it stands as tall as it declares',
    Math.abs(now.height - now.declared) <= 1,
    `${now.height} / ${now.declared}`,
  );
  turn = await tapItem(chips, 0);
  now = await seen(chips);
  check(
    'and back to the first, sliding in from the other side',
    turn.shown.join() === '0,2' && turn.faded === 1 && now.at === 0 && now.shown === 0,
    `${JSON.stringify(turn)} · ${JSON.stringify(now)}`,
  );
  turn = await tapItem(chips, 1);
  now = await seen(chips);
  check(
    'the next page glides in as ever',
    turn.shown.join() === '0,1' && now.at === 1 && now.shown === 1 && now.current.join() === '1',
    `${JSON.stringify(turn)} · ${JSON.stringify(now)}`,
  );

  // a bar of a card that turns by its header slides as its chips do
  const watching = watchTurn(chips);
  await chips.locator('.sw-mark').nth(0).click();
  await settle(page, REST);
  const back = await watching;
  await chips.locator('.sw-mark').nth(2).click();
  await page.waitForTimeout(60);
  const faded = await chips.evaluate((el) =>
    Number(getComputedStyle(el.shadowRoot.querySelector('.sw-track')).opacity),
  );
  await settle(page, REST);
  now = await seen(chips);
  check(
    'a bar two pages on slides too, and the chip follows it',
    back.faded === 1 && faded === 1 && now.at === 2 && now.current.join() === '2',
    `${faded} · ${JSON.stringify(now)}`,
  );

  // the keys on the header: an arrow turns a page, the focus on its chip
  await chips.locator('.sw-head [data-page]').nth(2).focus();
  await page.keyboard.press('ArrowLeft');
  await settle(page, REST);
  now = await seen(chips);
  check(
    'an arrow on the header turns a page, the focus going with its chip',
    now.at === 1 && now.focused === '1' && now.current.join() === '1',
    JSON.stringify(now),
  );
  await page.keyboard.press('Home');
  await settle(page, REST);
  check('Home turns to the first page', (await seen(chips)).at === 0);

  // a trackpad's sideways wheel turns it (a page in Chromium; WebKit's wheel may carry it two): the chip follows.
  // A swipe past half the page: the row snaps to the nearest page, and of six steps of 40 a loaded machine may apply
  // under 180 of the 360 (seen at 164 to 177), the row then rightly back on its first page
  const box = await chips.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + 130);
  for (let i = 0; i < 8; i++) {
    await page.mouse.wheel(40, 0);
    await page.waitForTimeout(16);
  }
  await settle(page, REST * 1.5);
  now = await seen(chips);
  check(
    'a trackpad’s sideways wheel turns the row, and the chip of the page it comes to is marked',
    now.at > 0 && now.shown === now.at && now.current.join() === String(now.at),
    JSON.stringify(now),
  );

  // rounds: the one in view lit with its ring
  const rounds = card(page, 'Header · rounds');
  await rounds.scrollIntoViewIfNeeded();
  turn = await tapItem(rounds, 2);
  now = await seen(rounds);
  check(
    'a round two pages on slides its page in, and is lit',
    turn.shown.join() === '0,2' &&
      turn.faded === 1 &&
      now.at === 2 &&
      now.lit.join() === '2' &&
      now.current.join() === '2',
    `${JSON.stringify(turn)} · ${JSON.stringify(now)}`,
  );

  // a card of the person's as the header: its chip's tap asks for a page by its id
  const own = card(page, 'Header · a card of your own');
  const ownChip = (n) => own.locator('fluvy-chips-card .fv-chip').nth(n);
  await own.scrollIntoViewIfNeeded();
  await ownChip(2).click();
  await settle(page, REST);
  now = await seen(own);
  check(
    'a chip of a Chips card held as the header asks for its page by its id, and the row slides to it',
    now.at === 2 && now.shown === 2,
    JSON.stringify(now),
  );
  await ownChip(0).click();
  await settle(page, REST);
  check('and back to the first', (await seen(own)).at === 0);

  // a wall's rounds and their names
  const wall = card(page, 'Header · a wall');
  await wall.scrollIntoViewIfNeeded();
  turn = await tapItem(wall, 4);
  now = await seen(wall);
  check(
    'on a wall a round four pages on slides its page in',
    turn.shown.join() === '0,4' && turn.faded === 1 && now.at === 4 && now.shown === 4,
    `${JSON.stringify(turn)} · ${JSON.stringify(now)}`,
  );

  // going round, its marks its pages' icons: a mark two pages on slides its page in, and so does the way back round
  const round = card(page, 'Marks · a page’s own words');
  const mark = async (n) => {
    const watching = watchTurn(round);
    await round.locator('.sw-mark').nth(n).click();
    const turn = await watching;
    await settle(page, REST);
    return turn;
  };
  await round.scrollIntoViewIfNeeded();
  turn = await mark(2);
  now = await seen(round);
  check(
    'going round, a mark two pages on slides its page in, nothing faded',
    turn.shown.join() === '0,2' && turn.faded === 1 && now.at === 2 && now.shown === 2,
    `${JSON.stringify(turn)} · ${JSON.stringify(now)}`,
  );
  turn = await mark(0);
  now = await seen(round);
  check(
    'and to the first again, the row laid out round it once at rest',
    turn.shown.join() === '0,2' && turn.faded === 1 && now.at === 0 && now.shown === 0,
    `${JSON.stringify(turn)} · ${JSON.stringify(now)}`,
  );

  // its furthest page the tallest, never built before a chip turns to it: the card stood as tall from the first
  const far = card(page, 'Header · the furthest page the tallest');
  await far.scrollIntoViewIfNeeded();
  const first = await seen(far);
  await tapItem(far, 2);
  now = await seen(far);
  check(
    'its furthest page the tallest, it stands as tall from the first, that page’s card left out: a chip’s turn to it moves nothing under it',
    first.held.join() === '0,1' && now.at === 2 && now.height === first.height,
    `${first.height} → ${now.height} · held ${first.held.join()} → ${now.held.join()}`,
  );

  check('no tap wrote a config', (await page.evaluate(() => window.__configs?.length ?? 0)) === 0);
  await page.close();
}

/* ---------- reduced motion ---------- */
{
  const page = await suite.page('sheet=swipe-pages&width=360', { reducedMotion: 'reduce' });
  const chips = card(page, 'Header · chips');
  await chips.scrollIntoViewIfNeeded();
  await chips.locator('.sw-head [data-page]').nth(2).click();
  await page.waitForTimeout(80);
  const now = await seen(chips);
  check(
    'with reduced motion, a chip turns to its page at once',
    now.at === 2 && now.shown === 2,
    JSON.stringify(now),
  );
  await page.close();
}

await suite.finish();
