#!/usr/bin/env node
/**
 * Runtime cost on the playground: what drawing a full page of cards costs (the time it is ready, and the layouts, style
 * recalculations and script it took, then what the faces settling and each card's safety net took after it), and the
 * per-update cost while every card receives a new `hass` twenty times a second for five seconds (each update touches
 * EVERY entity, the worst case: a real instance changes a handful). Long tasks (> 50 ms) are counted with a
 * PerformanceObserver; the budget is 0 long tasks over 100 ms.
 *   PLAYGROUND=http://127.0.0.1:5184/ node perf.mjs [--sheet home | --dashboard home] [--cards 40] [--cpu 4]
 *     [--updates 100] [--reads 1]
 * `--dashboard` draws a sheet's frames as a dashboard's view (under Home Assistant's header); `--updates 0` measures the
 * drawing alone; `--reads 1` also counts the reads that lay the page out (`offsetWidth`, `getBoundingClientRect`,
 * `getComputedStyle`), each counted by a wrapper that costs a little time of its own.
 */
import { chromium } from 'playwright';
import { launchOptions, PLAYGROUND } from './lib.mjs';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? fallback : process.argv[i + 1];
};
const BASE = PLAYGROUND;
const sheet = arg('sheet', '');
const dashboard = arg('dashboard', '');
const wanted = Number(arg('cards', 40));
const cpu = Number(arg('cpu', 1));
const updates = Number(arg('updates', 100));
const reads = arg('reads', '0') === '1';
/** How long after the page is ready its faces have settled: every card's safety net (1.2 s) has run. */
const SETTLE = 2000;

const browser = await chromium.launch(launchOptions);
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
const cdp = await page.context().newCDPSession(page);
if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
await cdp.send('Performance.enable');

// every card on the page (inside a dashboard's shadow roots too), the moment the page says it is ready, and (`--reads`)
// every read that lays it out
await page.addInitScript((counting) => {
  window.__cardsOnPage = () => {
    const found = [];
    const walk = (root) => {
      for (const el of root.querySelectorAll('*')) {
        if (el.tagName.startsWith('FLUVY-') && el.hass && el.config) found.push(el);
        else if (el.shadowRoot && !el.tagName.startsWith('FLUVY-')) walk(el.shadowRoot);
      }
    };
    walk(document);
    return found;
  };
  // the document itself: its <html> is not there yet
  new MutationObserver(() => {
    if (document.documentElement.dataset.ready === '1') window.__readyAt ??= performance.now();
  }).observe(document, { attributes: true, subtree: true, attributeFilter: ['data-ready'] });
  if (!counting) return;
  const counts = (window.__reads = {
    offsetWidth: 0,
    getBoundingClientRect: 0,
    getComputedStyle: 0,
  });
  const { Element, HTMLElement } = window;
  const offset = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth');
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
    ...offset,
    get() {
      counts.offsetWidth++;
      return offset.get.call(this);
    },
  });
  const rect = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = function () {
    counts.getBoundingClientRect++;
    return rect.call(this);
  };
  const computed = window.getComputedStyle;
  window.getComputedStyle = function (...args) {
    counts.getComputedStyle++;
    return computed.apply(this, args);
  };
}, reads);

/** The page's layout work so far, from the browser's own counters (durations in ms). */
async function work() {
  const { metrics } = await cdp.send('Performance.getMetrics');
  const m = Object.fromEntries(metrics.map(({ name, value }) => [name, value]));
  return {
    layouts: m.LayoutCount,
    layoutMs: m.LayoutDuration * 1000,
    styles: m.RecalcStyleCount,
    styleMs: m.RecalcStyleDuration * 1000,
    scriptMs: m.ScriptDuration * 1000,
    reads: reads ? await page.evaluate(() => ({ ...window.__reads })) : undefined,
  };
}

const said = (w, from) => {
  const d = (key) => w[key] - (from?.[key] ?? 0);
  const plus = from ? '+' : '';
  const counted = w.reads
    ? ` · reads: ${Object.keys(w.reads)
        .map((key) => `${key} ${plus}${w.reads[key] - (from?.reads?.[key] ?? 0)}`)
        .join(', ')}`
    : '';
  return `layouts ${plus}${d('layouts')} (${plus}${Math.round(d('layoutMs'))} ms) · style recalcs ${plus}${d('styles')} (${plus}${Math.round(d('styleMs'))} ms) · script ${plus}${Math.round(d('scriptMs'))} ms${counted}`;
};

// no sheet named: every sheet (`/` alone is the sheets' index)
// every sheet at once takes minutes on a slow processor: no deadline for its load, only for its ready
await page.goto(dashboard ? `${BASE}?dashboard=${dashboard}` : `${BASE}?sheet=${sheet || 'all'}`, {
  waitUntil: 'commit',
});
await page.waitForSelector('html[data-ready="1"]', { timeout: 0 });

const ready = await work();
const paint = await page.evaluate(() => {
  const p = Object.fromEntries(
    performance.getEntriesByType('paint').map((e) => [e.name, Math.round(e.startTime)]),
  );
  const nav = performance.getEntriesByType('navigation')[0];
  return {
    ...p,
    domContentLoaded: Math.round(nav.domContentLoadedEventEnd),
    ready: Math.round(window.__readyAt ?? performance.now()),
    cards: window.__cardsOnPage().length,
  };
});
console.log(
  `first paint ${paint['first-paint']} ms · first contentful paint ${paint['first-contentful-paint']} ms · DOMContentLoaded ${paint.domContentLoaded} ms · ready ${paint.ready} ms · ${paint.cards} cards on the page${cpu > 1 ? ` · CPU ×${cpu} slower` : ''}`,
);
console.log(`drawn, at ready: ${said(ready)}`);
await page.waitForTimeout(SETTLE * Math.max(1, cpu / 4));
console.log(`faces settled, after: ${said(await work(), ready)}`);

if (!updates) {
  await browser.close();
  process.exit(0);
}

const result = await page.evaluate(
  async ([count, times]) => {
    const cards = window.__cardsOnPage().slice(0, count);
    const base = window.fluvyMock.hass();
    const longTasks = [];
    const observer = new PerformanceObserver((entries) => {
      for (const e of entries.getEntries()) longTasks.push(Math.round(e.duration));
    });
    observer.observe({ type: 'longtask', buffered: false });
    const updateTimes = [];
    let frames = 0;
    let rafId;
    const countFrames = () => {
      frames++;
      rafId = requestAnimationFrame(countFrames);
    };
    rafId = requestAnimationFrame(countFrames);
    const started = performance.now();
    for (let i = 0; i < times; i++) {
      const t0 = performance.now();
      // every entity changes: a fresh state object per entity, numbers nudged so the DOM really updates
      const states = {};
      for (const [id, s] of Object.entries(base.states)) {
        const n = Number(s.state);
        states[id] = {
          ...s,
          state:
            Number.isFinite(n) && /\d/.test(s.state)
              ? String(Math.round((n + (i % 2 ? 0.1 : -0.1)) * 100) / 100)
              : s.state,
          last_updated: new Date().toISOString(),
        };
      }
      const next = { ...base, states };
      for (const card of cards) card.hass = next;
      await Promise.all(cards.map((c) => c.updateComplete));
      updateTimes.push(performance.now() - t0);
      const wait = 50 - (performance.now() - t0);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    }
    const elapsed = performance.now() - started;
    cancelAnimationFrame(rafId);
    await new Promise((r) => setTimeout(r, 120));
    observer.disconnect();
    for (const card of cards) card.hass = base;
    updateTimes.sort((a, b) => a - b);
    const at = (q) =>
      updateTimes[Math.min(updateTimes.length - 1, Math.floor(q * updateTimes.length))];
    return {
      cards: cards.length,
      elapsed: Math.round(elapsed),
      fps: Math.round((frames / elapsed) * 1000),
      median: at(0.5).toFixed(1),
      p95: at(0.95).toFixed(1),
      max: at(1).toFixed(1),
      mean: (updateTimes.reduce((a, b) => a + b, 0) / updateTimes.length).toFixed(1),
      longTasks,
    };
  },
  [wanted, updates],
);

const over = result.longTasks.filter((d) => d > 100);
console.log(
  `${result.cards} cards × ${updates} updates in ${result.elapsed} ms (target ${updates * 50}) · per update: median ${result.median} ms · mean ${result.mean} ms · p95 ${result.p95} ms · max ${result.max} ms · ${result.fps} fps during the burst`,
);
console.log(
  `long tasks (> 50 ms): ${result.longTasks.length}${result.longTasks.length ? ` [${result.longTasks.join(', ')}]` : ''} · over 100 ms: ${over.length}`,
);
await browser.close();
process.exit(over.length ? 1 : 0);
