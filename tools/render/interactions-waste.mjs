#!/usr/bin/env node
/**
 * The Waste collection card (#282) on the playground's `waste` sheet (real cards, simulated hass). Exit code 1 on any
 * failure.
 *   PLAYGROUND=http://127.0.0.1:5183/ node interactions-waste.mjs
 * What it proves: the issue's picture at its own moment (22:43, three days and an hour before a collection at
 * midnight) says "in 4 days", its rows the soonest first, each 60 tall and 8 apart, the line's markers on their days; a
 * finger's tap on a row opens its type's details and a hold another's, the head running nothing; the tile's tap opens
 * the next type's; the reminder speaks the evening before, on the panel and on the tile; a calendar's types are named
 * by its events once they are read; in half a section every word stays whole in its box; and a type in a colour as
 * typed or as named, as light as the card or as dark as it, keeps its glyph and its marker legible, light and dark.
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
  JSON.stringify(await moreInfo(page)) === '["sensor.home_papier","sensor.home_restafval"]',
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

/* ---------- any colour (the owner's review of 1.27) ---------- */
/**
 * Of every type of a card: its glyph's contrast on its circle, and its marker's on the card, the greater of its fill's
 * and its edge's (`box-shadow`), each colour as the browser paints it.
 */
const legibility = (card) =>
  card.evaluate((element) => {
    const paint = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const rgba = (colour) => {
      paint.clearRect(0, 0, 1, 1);
      paint.fillStyle = colour;
      paint.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = paint.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a / 255];
    };
    const over = (top, under) =>
      top.slice(0, 3).map((v, i) => v * top[3] + under[i] * (1 - top[3]));
    const luminance = (rgb) =>
      rgb
        .map((v) => v / 255)
        .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    const ratio = (a, b) => {
      const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
      return (hi + 0.05) / (lo + 0.05);
    };
    const root = element.shadowRoot;
    const card = over(
      rgba(getComputedStyle(root.querySelector('.fv-card')).backgroundColor),
      [0, 0, 0],
    );
    const glyphs = [...root.querySelectorAll('.ws-row')].map((row) => {
      const wash = over(rgba(getComputedStyle(row).backgroundColor), card);
      const circle = row.querySelector('.fv-ico');
      const plate = over(rgba(getComputedStyle(circle).backgroundColor), wash);
      return ratio(over(rgba(getComputedStyle(circle).color), plate), plate);
    });
    const marks = [...root.querySelectorAll('.ws-mark > span')].map((mark) => {
      const style = getComputedStyle(mark);
      const edge = style.boxShadow.replace(/\s+-?\d[\d.]*px.*$|\s*inset\s*/g, '');
      return Math.max(
        ratio(over(rgba(style.backgroundColor), card), card),
        ratio(over(rgba(edge), card), card),
      );
    });
    return { glyphs, marks };
  });
const fixed = (list) => list.map((one) => one.toFixed(2)).join(' ');
for (const mode of ['light', 'dark']) {
  const coloured = await suite.sheet('waste', { width: 412, extra: `&mode=${mode}` });
  for (const title of ['Colours of your own', 'Colours as named', 'Black, blue and brown bins']) {
    const { glyphs, marks } = await legibility(frame(coloured, title).locator('fluvy-waste-card'));
    // a glyph at a glyph's 3:1 on its circle; a marker seen at a glance on the card (1.6, the grey ladder's own)
    check(
      `${mode}, ${title.toLowerCase()}: every glyph reads on its circle, every marker on the line`,
      glyphs.every((one) => one >= 3) && marks.every((one) => one >= 1.6),
      `glyphs ${fixed(glyphs)}; marks ${fixed(marks)}`,
    );
  }
  await coloured.close();
}

await suite.finish();
