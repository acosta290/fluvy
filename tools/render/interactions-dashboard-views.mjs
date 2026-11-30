#!/usr/bin/env node
/**
 * The automatic dashboard on a phone: no view reaches past the screen's edge, from its first frame on (#104), at 360,
 * 390 and 412, light and dark, with the house's frame and without; at 360 every view, its rooms, its appliances and its
 * lists too; and the dashboards of a tab a room (the Rooms dashboard's rooms as tabs, Lights, Climate) hold a dozen
 * rooms in one row that scrolls, none of their views reaching past the edge (#202). Exit code 1 on any failure.
 *   PLAYGROUND=http://127.0.0.1:5184/ node interactions-dashboard-views.mjs
 *
 * It opens every view of several dashboards one after the other, the longest walk of the suites, so it comes in parts:
 * `@parts 8`, visual.mjs runs it as that many processes (`FLUVY_SUITE_PART=k/8`), each a share of the pages, at once
 * where it runs suites at once and one after the other where it does not (CI). Run alone, it walks every page.
 */
import { startSuite } from './lib/suite.mjs';

const suite = await startSuite();
const { check } = suite;

/**
 * Each view (`tabs`: the tabs' alone; `slice` [k, n]: every n-th of them from the k-th) drawn afresh, as a tab opens
 * it, and how far the page reached past the screen's edge: right after its cards first drew, in every frame while they
 * settle, and at rest. The views that did, each with how far.
 */
const sweep = (page, tabs, slice = [0, 1]) =>
  page.evaluate(
    async ({ tabs, slice }) => {
      const se = document.scrollingElement;
      const past = [];
      const views = (await window.fluvyAutomaticViews()).filter(({ tab }) => !tabs || tab);
      for (const [at, { path }] of views.entries()) {
        if (at % slice[1] !== slice[0]) continue;
        let widest = 0;
        let watching = true;
        const watch = () => {
          widest = Math.max(widest, se.scrollWidth - se.clientWidth);
          if (watching) requestAnimationFrame(watch);
        };
        requestAnimationFrame(watch);
        await window.fluvyAutomaticView(path);
        widest = Math.max(widest, se.scrollWidth - se.clientWidth);
        await new Promise((resolve) => setTimeout(resolve, 500));
        watching = false;
        widest = Math.max(widest, se.scrollWidth - se.clientWidth);
        if (widest > 0) past.push(`${path} +${widest}`);
      }
      return past;
    },
    { tabs, slice },
  );
const phone = (width, query) =>
  suite.page(`dashboard=auto&width=${width}&${query}`, {
    viewport: { width, height: 780 },
    wait: 300,
  });
/** The header's row: the tabs it shows, by name, and whether it scrolls. */
const row = (page) =>
  page.evaluate(() => {
    const sr = document.querySelector('hui-root').shadowRoot;
    const nav = sr.querySelector('ha-tab-group')?.shadowRoot.querySelector('.nav');
    return {
      names: [...sr.querySelectorAll('ha-tab-group-tab')]
        .filter((tab) => getComputedStyle(tab).display !== 'none')
        .map((tab) => tab.getAttribute('aria-label') ?? ''),
      nav: nav ? { scroll: nav.scrollWidth, client: nav.clientWidth } : null,
    };
  });

/** What it checks, a page each, in an order that spreads the long walks over the parts. */
const units = [];
for (const width of [360, 390, 412])
  for (const mode of ['light', 'dark'])
    for (const frame of [false, true])
      units.push(async () => {
        const page = await phone(width, `mode=${mode}${frame ? '&frame=1&floating=1' : ''}`);
        const past = await sweep(page, true);
        check(
          `a phone ${width} wide, ${mode}, ${frame ? 'the house’s frame on' : 'no frame'}: no tab of the automatic dashboard reaches past the screen, from its first frame (#104)`,
          past.length === 0,
          past.join(', '),
        );
        await page.close();
      });
// every view, its rooms, its appliances and its lists too, at the narrowest (22 minutes on one page), a sixteenth of
// them a page
const EVERY = 16;
for (let at = 0; at < EVERY; at++)
  units.splice(at * 2 + 1, 0, async () => {
    const page = await phone(360, 'mode=light');
    const past = await sweep(page, false, [at, EVERY]);
    check(
      `a phone 360 wide: no view of the automatic dashboard (its rooms, its appliances, its lists) reaches past the screen (${at + 1} of ${EVERY})`,
      past.length === 0,
      past.join(', '),
    );
    await page.close();
  });
// the dashboards of a tab a room (1.22, #202), on a house of twelve rooms: the header's row holds every tab and
// scrolls, and no view (a room's tab, a page behind it) reaches past the screen
for (const [query, first, tabs] of [
  [`template=rooms&options=${encodeURIComponent('{"rooms_as":"tabs"}')}`, 'All rooms', 13],
  ['template=lights', 'All lights', 13],
  ['template=climate', 'Whole home', 10],
])
  units.push(async () => {
    const page = await phone(360, `mode=light&house=room-tabs&${query}`);
    const { names, nav } = await row(page);
    check(
      `a phone 360 wide, ${query}: "${first}" and a tab a room, one row that scrolls (#202)`,
      names[0] === first && names.length === tabs && nav && nav.scroll > nav.client,
      JSON.stringify({ names, nav }),
    );
    const past = await sweep(page, false);
    check(
      `a phone 360 wide, ${query}: no view reaches past the screen`,
      past.length === 0,
      past.join(', '),
    );
    await page.close();
  });

for (const [at, unit] of units.entries()) if (suite.mine(at)) await unit();

await suite.finish();
