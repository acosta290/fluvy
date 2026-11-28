#!/usr/bin/env node
/**
 * Cards as tall as their row (#276) on the playground's `stretch` sheet, whose frames lay their cards out as a section
 * of Home Assistant's grid does (`hui-grid-section`: a cell spanning its rows, Home Assistant's card wrapper inline in
 * it): the cards of a row that ask for it end level with its tallest, their surfaces reaching their cells' feet and
 * nothing outside a section asked; the chart's plot, the camera's picture and the map take the room, each part asking
 * its own height still; a row that shrinks takes its stretched cards down with it, to what they need and no more (no
 * card ratchets its row); a cell of fixed rows (#285) is filled only by a card that asks; the house's setting makes
 * every card of a row as tall as it, a card's own `stretch: false` winning, and draws nothing else anew.
 * Real cards on the playground's simulated hass. Exit code 1 on any failure.
 *   PLAYGROUND=http://127.0.0.1:5502/ node interactions-stretch.mjs
 */
import { frame, settle, startSuite } from './lib/suite.mjs';

const suite = await startSuite();
const { check } = suite;

/** Every card of a frame, in its order: whether it is marked, its cell's box and its surface's. */
const cardsOf = (page, title) =>
  frame(page, title).evaluate((el) =>
    [...el.querySelectorAll('.pg-cell')].map((cell) => {
      const card = cell.querySelector('hui-card > *');
      const surface = [...card.shadowRoot.children].find((node) => node.localName !== 'style');
      const box = (node) => {
        const { top, bottom, height } = node.getBoundingClientRect();
        return { top: Math.round(top), bottom: Math.round(bottom), height: Math.round(height) };
      };
      return {
        tag: card.localName,
        stretch: card.hasAttribute('stretch'),
        cell: box(cell),
        surface: box(surface),
        declared: card.constructor.layoutHeight?.(card.config),
      };
    }),
  );

/** Whether the cards' surfaces end on one line, each at its cell's foot. */
const level = (cards) =>
  cards.every(
    ({ surface, cell }) =>
      surface.bottom === cards[0].surface.bottom && surface.bottom === cell.bottom,
  );

/** A part of a card that takes the room: its own height (what it asks) and the height it is laid out at. */
const part = (page, title, tag, selector) =>
  frame(page, title)
    .locator(tag)
    .first()
    .evaluate((card, selector) => {
      const node = card.shadowRoot.querySelector(selector);
      return {
        own: parseFloat(node.style.height),
        laid: Math.round(node.getBoundingClientRect().height),
        drawn: Number(node.querySelector(':scope > svg')?.getAttribute('height') ?? 0),
      };
    }, selector);

/** Configs the frame's cards are given anew (by their order; none leaves one as it is). */
const reconfigure = (page, title, change) =>
  frame(page, title).evaluate((el, change) => {
    const cards = [...el.querySelectorAll('hui-card > *')];
    change.forEach((more, i) => {
      if (more) cards[i].setConfig({ ...cards[i].config, ...more });
    });
  }, change);

const page = await suite.sheet('stretch', { extra: '&at=2026-09-17T19:50:00Z' });

/* ---------- the reporter's row ---------- */
{
  const cards = await cardsOf(page, 'Stretch · the reporter’s row');
  check(
    'the reporter’s row ends level: the flow as tall as the gauges, each surface at its cell’s foot',
    cards.every((card) => card.stretch) && level(cards),
    JSON.stringify(cards),
  );
  const off = await cardsOf(page, 'Stretch · off, as in 1.26');
  const flow = off[2];
  check(
    'without it the row is as in 1.26: no card marked, the flow as tall as it is, under the gauges',
    off.every((card) => !card.stretch) &&
      flow.surface.height === flow.declared &&
      flow.surface.bottom < off[0].surface.bottom,
    JSON.stringify(off),
  );
  check(
    'a stretched row is as tall as its tallest card, never more',
    cards[0].surface.height === off[0].surface.height,
    `${cards[0].surface.height} against ${off[0].surface.height}`,
  );
}

/* ---------- the parts that take the room ---------- */
{
  const title = 'Stretch · a chart and a camera beside a thermostat';
  const cards = await cardsOf(page, title);
  check('a chart and a camera end level with the thermostat', level(cards), JSON.stringify(cards));
  const chart = await part(page, title, 'fluvy-chart-card', '.ch-chart');
  check(
    'the chart’s plot takes the room, drawn to it, its element asking its own height still',
    chart.own === 120 &&
      chart.laid > chart.own + 100 &&
      chart.drawn === Math.floor(chart.laid / 4) * 4,
    JSON.stringify(chart),
  );
  const camera = await part(page, title, 'fluvy-camera-card', '.dv-cam');
  check(
    'the camera’s picture takes the room',
    camera.laid > camera.own + 100,
    JSON.stringify(camera),
  );
  const map = await part(
    page,
    'Stretch · the map beside the cameras',
    'fluvy-map-card',
    '.mp-plate',
  );
  const beside = await cardsOf(page, 'Stretch · the map beside the cameras');
  check(
    'the map takes the room beside the cameras, level with them',
    map.laid > map.own && level(beside),
    JSON.stringify({ map, beside }),
  );
  const tiles = await frame(page, 'Stretch · the cameras beside a thermostat')
    .locator('fluvy-cameras-card')
    .evaluate((card) =>
      [...card.shadowRoot.querySelectorAll('.cm-tile')].map((tile) => {
        const plate = tile.querySelector('.dv-cam');
        return {
          own: parseFloat(plate.style.height),
          laid: Math.round(plate.getBoundingClientRect().height),
          bottom: Math.round(tile.getBoundingClientRect().bottom),
        };
      }),
    );
  const row = await cardsOf(page, 'Stretch · the cameras beside a thermostat');
  check(
    'the cameras’ rows share the room beside a thermostat, each picture taking its tile’s share alike',
    level(row) &&
      tiles.every((tile) => tile.laid > tile.own && tile.laid === tiles[0].laid) &&
      tiles.at(-1).bottom < row[0].surface.bottom,
    JSON.stringify({ tiles, row }),
  );
}

/* ---------- no ratchet: a row that shrinks takes its cards down ---------- */
{
  const title = 'Stretch · a chart and a camera beside a thermostat';
  const tall = await cardsOf(page, title);
  // the thermostat leaves the row (hidden, as Home Assistant hides a card whose conditions do not hold)
  const hide = (shown) =>
    frame(page, title).evaluate((el, shown) => {
      el.querySelector('.pg-cell').style.display = shown ? '' : 'none';
    }, shown);
  await hide(false);
  await settle(page, 600);
  const short = (await cardsOf(page, title)).slice(1);
  // what the chart and the camera need, asked of them without `stretch`
  await reconfigure(page, title, [null, { stretch: false }, { stretch: false }]);
  await settle(page, 600);
  const need = (await cardsOf(page, title)).slice(1).map((card) => card.surface.height);
  await reconfigure(page, title, [null, { stretch: true }, { stretch: true }]);
  await settle(page, 600);
  const again = (await cardsOf(page, title)).slice(1);
  const chart = await part(page, title, 'fluvy-chart-card', '.ch-chart');
  check(
    'a row that shrinks takes its stretched cards down to what the tallest of them needs, its chart drawn to its share',
    short.every((card) => card.surface.height === Math.max(...need)) &&
      level(short) &&
      short[0].surface.height < tall[0].surface.height &&
      JSON.stringify(again) === JSON.stringify(short) &&
      chart.drawn === 120 + Math.floor((chart.laid - 120) / 4) * 4,
    JSON.stringify({ tall: tall[1].surface, short, need, chart }),
  );
  await hide(true);
  await settle(page, 600);
  const back = await cardsOf(page, title);
  check(
    'and up again as the thermostat comes back',
    level(back) && back[1].surface.height === tall[1].surface.height,
    JSON.stringify(back),
  );
}

/* ---------- a cell of fixed rows (#285) ---------- */
{
  const [filled, own] = await cardsOf(page, 'Stretch · a chart in eight rows');
  check(
    'a chart in eight rows fills them where it asks (8 × 56 and 7 × 16 between), and is as tall as it declares where it does not',
    filled.stretch &&
      filled.surface.height === 560 &&
      filled.surface.bottom === filled.cell.bottom &&
      !own.stretch &&
      own.surface.height === own.declared,
    JSON.stringify({ filled, own }),
  );
  for (const [title, tag, selector] of [
    ['Stretch · the map in eight rows', 'fluvy-map-card', '.mp-plate'],
    ['Stretch · two cameras in eight rows', 'fluvy-cameras-card', '.dv-cam'],
    ['Stretch · a web page in seven rows', 'fluvy-web-card', '.wb-plate'],
  ]) {
    const [card] = await cardsOf(page, title);
    const room = await part(page, title, tag, selector);
    check(
      `${tag.replace(/^fluvy-|-card$/g, '')}: fills its rows, its picture taking the room`,
      card.surface.bottom === card.cell.bottom && room.laid > room.own,
      JSON.stringify({ card, room }),
    );
  }
}

/* ---------- the house's setting ---------- */
{
  const title = 'Stretch · off, as in 1.26';
  const house = (stretch) =>
    page.evaluate(
      (stretch) =>
        window.fluvyCardDefaults({
          opacity: 100,
          blur: true,
          unavailable: 'dashed',
          border: true,
          stretch,
        }),
      stretch,
    );
  await house(true);
  await settle(page, 600);
  const on = await cardsOf(page, title);
  check(
    'the house’s setting makes every card of a row as tall as it',
    on.every((card) => card.stretch) && level(on),
    JSON.stringify(on),
  );
  await reconfigure(page, title, [null, null, { stretch: false }]);
  await settle(page, 600);
  const own = await cardsOf(page, title);
  check(
    'a card’s own stretch: false wins over the house’s',
    !own[2].stretch && own[2].surface.height === own[2].declared && level(own.slice(0, 2)),
    JSON.stringify(own),
  );
  await reconfigure(page, title, [null, null, { stretch: undefined }]);
  await house(false);
  await settle(page, 600);
  const off = await cardsOf(page, title);
  check(
    'turned off, the row is ragged again',
    off.every((card) => !card.stretch) && off[2].surface.height === off[2].declared,
    JSON.stringify(off),
  );
}
await page.close();

/* ---------- never outside a section ---------- */
{
  const other = await suite.sheet('chart', { extra: '&stretch=1' });
  const marked = await other.evaluate(
    () =>
      [...document.querySelectorAll('[data-frame] *')].filter(
        (el) => el.localName.startsWith('fluvy-') && el.hasAttribute('stretch'),
      ).length,
  );
  check(
    'the house’s setting marks no card outside a section of the grid (a masonry view, a stack)',
    marked === 0,
    `${marked} marked`,
  );
  await other.close();
}

await suite.finish();
