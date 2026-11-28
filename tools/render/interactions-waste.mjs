#!/usr/bin/env node
/**
 * The Waste collection card (#282) on the playground's `waste` sheet (real cards, simulated hass). Exit code 1 on any
 * failure.
 *   PLAYGROUND=http://127.0.0.1:5183/ node interactions-waste.mjs
 * What it proves: the issue's picture at its own moment (22:43, three days and an hour before a collection at
 * midnight) says "in 4 days", its rows the soonest first, each 60 tall and 8 apart, the line's markers on their days; a
 * finger's tap on a row opens its type's details and a hold another's, the head running nothing; the tile's tap opens
 * the next type's; the reminder speaks the evening before, on the panel and on the tile; a calendar's types are named
 * by its events once they are read; and in half a section every word stays whole in its box.
 */
import { frame, moreInfo, reset, settle, startSuite } from './lib/suite.mjs';

const suite = await startSuite();
const { check } = suite;

/** A finger on a surface: a tap, or held for 700 ms, at its centre. */
const press = async (page, locator, hold = false) => {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(hold ? 700 : 40);
  await page.mouse.up();
  await settle(page, 300);
};
const texts = async (locator) => (await locator.allTextContents()).map((one) => one.trim());

const page = await suite.sheet('waste', { width: 412 });

/* ---------- the issue's picture ---------- */
const picture = frame(page, 'The issue’s picture').locator('fluvy-waste-card');
check(
  'the next collection: residual on Monday 30 November, in 4 days at 22:43 (never the 3 its hours round to)',
  (await texts(picture.locator('.ws-next > *'))).join(' | ') ===
    'Next collection | Residual | Monday 30 November · in 4 days',
  (await texts(picture.locator('.ws-next > *'))).join(' | '),
);
const rows = picture.locator('.ws-row');
const boxes = await rows.evaluateAll((all) => all.map((row) => row.getBoundingClientRect()));
check(
  'a row a type, the soonest first, each 60 tall and 8 apart, its days to go at its end',
  (await texts(picture.locator('.ws-row .fv-row__title'))).join() === 'Residual,Organic,Paper' &&
    (await texts(picture.locator('.ws-row > .fv-row__value'))).join() ===
      'In 4 days,In 11 days,In 27 days' &&
    boxes.every((box) => box.height === 60) &&
    boxes.slice(1).every((box, index) => box.top - boxes[index].bottom === 8),
  JSON.stringify(boxes.map((box) => [box.top, box.height])),
);
const marks = await picture
  .locator('.ws-mark')
  .evaluateAll((all) => all.map((mark) => mark.getBoundingClientRect()));
const line = await picture.locator('.ws-line').boundingBox();
check(
  'the next two weeks: a marker on the 4th day and the 11th, on their share of the line, none for the 27th',
  marks.length === 2 &&
    [4, 11].every((day, index) => {
      const centre = marks[index].x + marks[index].width / 2 - line.x;
      return Math.abs(centre - (8 + (day / 14) * (line.width - 16))) <= 1;
    }),
  JSON.stringify(marks.map((mark) => mark.x - line.x)),
);

await reset(page);
await press(page, rows.nth(2));
await press(page, rows.nth(0), true);
await press(page, picture.locator('.fv-card__title'));
check(
  'a tap on paper’s row opens its details, a hold on residual’s its own; the head runs nothing',
  JSON.stringify(await moreInfo(page)) === '["sensor.adegeest_papier","sensor.adegeest_restafval"]',
  JSON.stringify(await moreInfo(page)),
);

/* ---------- the tile and the reminder ---------- */
const tile = frame(page, 'Tiles').locator('fluvy-waste-card').first();
await reset(page);
await press(page, tile);
check(
  'the tile says the next collection and opens its type’s details at a tap',
  (await texts(tile.locator('.fv-tile__name'))).join() === 'Residual' &&
    JSON.stringify(await moreInfo(page)) === '["sensor.afvalwijzer_restafval"]',
  JSON.stringify(await moreInfo(page)),
);
const evening = frame(page, 'The reminder').locator('fluvy-waste-card');
check(
  'the evening before, "Put out tonight" on the panel washed in its colour and on the tile; until 08:00, "Put out now"',
  (await texts(evening.nth(0).locator('.ws-next > .fv-label'))).join() === 'Put out tonight' &&
    (await evening.nth(0).locator('.ws-next.is-tinted').count()) === 1 &&
    (await texts(evening.nth(1).locator('.fv-tile__state'))).join() === 'Put out tonight' &&
    (await texts(evening.nth(2).locator('.fv-tile__state'))).join() === 'Put out now',
  (await texts(evening.locator('.fv-tile__state'))).join(),
);

/* ---------- a calendar ---------- */
const calendar = frame(page, 'A calendar').locator('fluvy-waste-card');
check(
  'a calendar’s types, named by the events that say their words, once they are read',
  (await texts(calendar.locator('.ws-row .fv-row__title'))).join() ===
    'General waste,Garden waste,Recycling' &&
    (await texts(calendar.locator('.ws-row > .fv-row__value'))).join() ===
      'In 5 days,In 5 days,In 8 days',
  (await texts(calendar.locator('.ws-row .fv-row__title'))).join(),
);

/* ---------- half a section ---------- */
const halves = frame(page, 'Halves').locator('fluvy-waste-card');
const whole = await halves.evaluateAll((cards) =>
  cards.every((card) =>
    [
      ...card.shadowRoot.querySelectorAll('.fv-row__sub, .fv-row__value, .ws-when, .fv-label'),
    ].every((words) => words.scrollWidth <= words.clientWidth + 0.5),
  ),
);
check('in half a section every day, every count and every label stays whole', whole);

await suite.finish();
