#!/usr/bin/env node
/**
 * The Stack card (#275) on the playground's `stack` sheet (real cards on the simulated hass, Home Assistant's card
 * wrapper stood in for: `apps/playground/src/hui-card.ts`). Exit code 1 on any failure.
 *   PLAYGROUND=http://127.0.0.1:5183/ node interactions-stack.mjs
 * What it proves: the reporter's electricity is one surface: the flow and its two voltages draw none of their own and
 * stand in its column, a hairline in the middle of the 40 between them, the voltages side by side; his two locks
 * stand side by side on a phone with a hairline down between them, and a tap on a lock's head opens its details; the
 * living room across a desktop shares the row 3 : 2 : 2 and stands one under another on a phone; joined side by side,
 * every card's surface reaches the block's foot; a card hidden by its conditions leaves no room and no hairline, and
 * comes back with both as the guests arrive; Home Assistant's own card wears no surface of its own there, its tile
 * keeps one.
 */
import { frame, moreInfo, reset, settle, startSuite, tapHead } from './lib/suite.mjs';

const suite = await startSuite();
const { check } = suite;

/** The stack of a frame (its own, not one it holds). */
const stack = (page, title) => frame(page, title).locator(':scope > fluvy-stack-card').first();

/**
 * What a stack draws: its box, and each card it holds (the wrapper's box, whether it shows, the hairline before it
 * as the browser draws it, and the surface the card inside draws: its fill and its height).
 */
const seen = (locator) =>
  locator.evaluate((el) => {
    const box = (node) => {
      const rect = node.getBoundingClientRect();
      return {
        x: Math.round(rect.x),
        y: Math.round(rect.y),
        w: Math.round(rect.width),
        h: Math.round(rect.height),
      };
    };
    const root = el.shadowRoot;
    const surface = root.querySelector('[data-card]');
    return {
      surface: { ...box(surface), fill: getComputedStyle(surface).backgroundColor },
      row: root.querySelector('.st-cards')?.classList.contains('is-row') ?? false,
      cards: [...el.children].map((wrapper) => {
        const card = wrapper.firstElementChild;
        const own = card?.shadowRoot?.querySelector('.fv-card, .card');
        const rule = getComputedStyle(wrapper, '::before');
        return {
          tag: card?.localName ?? '',
          hidden: wrapper.hidden,
          ...box(wrapper),
          ruleTop: parseFloat(rule.top),
          ruleWidth: parseFloat(rule.width),
          fill: own ? getComputedStyle(own).backgroundColor : '',
          ownHeight: own ? Math.round(own.getBoundingClientRect().height) : 0,
        };
      }),
    };
  });
const clear = (colour) => colour === 'rgba(0, 0, 0, 0)' || colour === 'transparent';

const phone = await suite.sheet('stack');

/* ---------- the reporter's electricity ---------- */
const electricity = await seen(stack(phone, 'Electricity · one block'));
const [flow, voltages] = electricity.cards;
check(
  'the electricity is one surface: the flow and its voltages draw none of their own',
  !clear(electricity.surface.fill) && clear(flow.fill) && clear(voltages.fill),
  JSON.stringify(electricity.cards.map((card) => card.fill)),
);
check(
  'its cards stand in its column, 40 apart, a hairline in the middle before the voltages',
  voltages.y - (flow.y + flow.h) === 40 &&
    voltages.ruleTop === -20 &&
    flow.x - electricity.surface.x === 20,
  JSON.stringify({ flow, voltages }),
);
const pair = await seen(stack(phone, 'Electricity · one block').locator('fluvy-stack-card'));
check(
  'the two voltages stand side by side, each on half of the column',
  pair.row &&
    pair.cards.length === 2 &&
    pair.cards[0].y === pair.cards[1].y &&
    Math.abs(pair.cards[0].w - pair.cards[1].w) <= 1,
  JSON.stringify(pair.cards.map(({ x, y, w }) => ({ x, y, w }))),
);

/* ---------- his locks ---------- */
const locks = await seen(stack(phone, 'Locks · side by side'));
check(
  'his two locks stand side by side on a phone, a hairline down between them',
  locks.row &&
    locks.cards[0].y === locks.cards[1].y &&
    locks.cards[1].x - (locks.cards[0].x + locks.cards[0].w) === 40 &&
    locks.cards[1].ruleWidth === 1,
  JSON.stringify(locks.cards),
);
await reset(phone);
await tapHead(stack(phone, 'Locks · side by side').locator('fluvy-lock-card').first());
await settle(phone, 300);
check(
  'a tap on a lock’s head opens its details: the cards it holds keep their taps',
  JSON.stringify(await moreInfo(phone)) === '["lock.bk_front_door"]',
  JSON.stringify(await moreInfo(phone)),
);

/* ---------- a row on a phone, and on a desktop ---------- */
const narrow = await seen(stack(phone, 'A row · on a phone, one under another'));
check(
  'three in a row stand one under another on a phone, its hairlines across the column',
  !narrow.row && narrow.cards.every((card, at) => !at || card.y > narrow.cards[at - 1].y),
  JSON.stringify(narrow.cards.map(({ y, w }) => ({ y, w }))),
);

/* ---------- a card that hides ---------- */
const hides = () => seen(stack(phone, 'A card that hides'));
const before = await hides();
check(
  'a card hidden by its conditions leaves no room, and no hairline stands before the first that shows',
  before.cards[0].hidden &&
    before.cards[1].y - before.surface.y === 20 &&
    !Number.isFinite(before.cards[1].ruleTop),
  JSON.stringify(before.cards),
);
await phone.evaluate(() => window.fluvyMock.set('binary_sensor.bk_guests', 'on'));
await settle(phone, 400);
const guests = await hides();
check(
  'with guests the guest room’s lamp shows first, a hairline after it',
  !guests.cards[0].hidden &&
    guests.cards[1].y - (guests.cards[0].y + guests.cards[0].h) === 40 &&
    guests.cards[1].ruleTop === -20,
  JSON.stringify(guests.cards),
);
await phone.evaluate(() => window.fluvyMock.set('binary_sensor.bk_guests', 'off'));
await settle(phone, 400);
check('without them it is gone again', (await hides()).cards[0].hidden);

/* ---------- Home Assistant's own cards ---------- */
const theirs = await seen(stack(phone, 'Home Assistant’s cards on its surface'));
check(
  'Home Assistant’s own card wears no surface on it, its tile keeps one of its own',
  clear(theirs.cards[1].fill) && !clear(theirs.cards[2].fill),
  JSON.stringify(theirs.cards.map(({ tag, fill }) => ({ tag, fill }))),
);
await phone.close();

/* ---------- across a desktop ---------- */
const desk = await suite.sheet('stack', { width: 1400 });
const across = await seen(stack(desk, 'A row · 1400'));
const [lamp, heating, air] = across.cards;
check(
  'across a desktop the living room is one row, shared 3 : 2 : 2',
  across.row &&
    lamp.y === heating.y &&
    heating.y === air.y &&
    Math.abs(lamp.w / heating.w - 1.5) < 0.02 &&
    Math.abs(heating.w - air.w) <= 1,
  JSON.stringify(across.cards.map(({ x, w }) => ({ x, w }))),
);
const joined = await seen(stack(desk, 'A row · each keeps its surface · 1400'));
check(
  'joined side by side, every card’s surface reaches the block’s foot',
  joined.cards.every((card) => card.ownHeight === joined.surface.h && !clear(card.fill)),
  JSON.stringify(
    joined.cards.map(({ ownHeight, fill }) => ({ ownHeight, fill })).concat(joined.surface),
  ),
);
await desk.close();

await suite.finish();
