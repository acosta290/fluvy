// @vitest-environment happy-dom
import type { EntityView, HaFormSchemaItem, HomeAssistant } from '@fluvy/core';
import { describe, expect, it } from 'vitest';
import { flowStage } from '../energy-family.js';
import { allocate } from '../energy-model/allocate.js';
import { clearPeriodCache } from '../energy-model/period.js';
import { shortName } from '../energy/power.js';
import { normaliseConfig } from '../shared/config.js';
import { writesZero } from '../shared/units.js';
import { brokenName, FluvyEnergyFlowCard } from './energy-flow-card.js';
import { getConfigForm, lists } from './energy-flow-editor.js';
import {
  arcLengths,
  arcs,
  at,
  crossLayout,
  drawn,
  endAngle,
  HEAD,
  HOUSE_CIRC,
  lane,
  onCircle,
  pulseFrames,
  railIn,
  RING,
  rowsLayout,
  TEXT,
  upTo,
  paramAt,
  type RowNode,
  type RowsLayout,
  type WayMode,
} from './geometry.js';
import { budget, density, pace, type Pulse } from './motion.js';
import { lanesOf, said, waysOf, type SceneNode, type WayWords } from './scene.js';

const dist = (p: readonly number[], q: readonly number[]): number =>
  Math.hypot((p[0] ?? 0) - (q[0] ?? 0), (p[1] ?? 0) - (q[1] ?? 0));

describe('the arrowhead ends the lane', () => {
  const l = lane([60, 42], 0, onCircle([292, 122], RING, 200), 20, 100);

  it('its tip is the lane’s end, and the lane stops 7 px before it (5 on a thin lane)', () => {
    const acc = arcLengths(l);
    const total = acc[acc.length - 1] ?? 0;
    const lane7 = drawn(l, 'lane');
    const thin = drawn(l, 'thin');
    expect(lane7.run).toBeCloseTo(total - HEAD.lane.trim, 5);
    expect(thin.run).toBeCloseTo(total - HEAD.thin.trim, 5);
    // the body's last point is 7 px of curve before the tip
    const cut = at(upTo(l, paramAt(acc, lane7.run)), 1);
    expect(dist(cut, l.b)).toBeGreaterThan(6.5);
    expect(dist(cut, l.b)).toBeLessThan(7.01);
    expect(lane7.head).toContain(
      `translate(${Math.round(l.b[0] * 10) / 10},${Math.round(l.b[1] * 10) / 10})`,
    );
  });

  it('points along the lane’s last tangent', () => {
    const straight = lane([0, 0], 0, [100, 0], 0, 30);
    expect(endAngle(straight)).toBeCloseTo(0);
    expect(drawn(straight).head).toContain('rotate(0)');
  });

  it('without heads the lane runs its whole length', () => {
    const acc = arcLengths(l);
    expect(drawn(l, 'lane', false).run).toBeCloseTo(acc[acc.length - 1] ?? 0, 5);
  });
});

describe('rows', () => {
  /** A node whose words read `now` and can read `steady` wide, in the ways it may say its way, its label on one line. */
  const widths = (steady: number, now = steady, ...ways: [WayMode, number][]) =>
    [['inline', steady] as [WayMode, number], ...ways].map(([way, wide]) => ({
      way,
      lines: 1 as const,
      steady: wide,
      now: way === 'inline' ? now : Math.min(now, wide),
    }));
  const node = (pair = false) => ({ words: widths(100), pair });
  /** The house's words: "House" over "4.1 kW". */
  const house = { houseWordsH: 36, houseWordsW: 48 };

  it('the #19 house: a lane for the sun, a pair for the grid, a lane for the battery, 6 px off the ring', () => {
    const r = rowsLayout({ width: 320, nodes: [node(), node(true), node()], ...house });
    expect(r.narrow).toBe(false);
    expect(r.lanes.map((l) => `${l.node}.${l.index}`)).toEqual(['0.0', '1.0', '1.1', '2.0']);
    for (const l of r.lanes) expect(dist(l.path.b, r.house)).toBeCloseTo(RING, 5);
    // the pair: two lanes 16 px apart where they leave the words
    const [a, b] = r.lanes.filter((l) => l.node === 1);
    expect((b?.path.a[1] ?? 0) - (a?.path.a[1] ?? 0)).toBe(16);
  });

  it('keeps 20 px of ring between neighbouring contacts, 16 inside a pair', () => {
    const r = rowsLayout({ width: 320, nodes: [node(), node(true), node()], ...house });
    const ends = r.lanes.map((l) => l.path.b);
    for (let i = 1; i < ends.length; i++) {
      const gap = dist(ends[i - 1] ?? [0, 0], ends[i] ?? [0, 0]);
      expect(gap).toBeGreaterThan(i === 2 ? 15.5 : 19.5);
    }
  });

  it('a lane shorter than 56 px is no lane: the card lists', () => {
    expect(rowsLayout({ width: 248, nodes: [node(), node(), node()], ...house }).narrow).toBe(true);
    expect(rowsLayout({ width: 320, nodes: [node(), node(), node()], ...house }).narrow).toBe(
      false,
    );
  });

  it('lists by the words as they can read, whatever the figures say now (#170)', () => {
    // a battery whose words can read "8.9 kW discharging" (124): lanes at 320 with a day's figure or a month's
    const battery = (now: number) => ({ words: widths(124, now), pair: false });
    const day = rowsLayout({ width: 320, nodes: [node(), battery(103)], ...house });
    const month = rowsLayout({ width: 320, nodes: [node(), battery(134)], ...house });
    expect([day.narrow, month.narrow]).toEqual([false, false]);
    // the lanes leave after the words as they can read, and after a figure that reads wider than the usual as far as
    // every lane stays one (56 px: the house's ring at 258), where a month's "134" took the lane to 54
    expect(day.tail).toBe(192);
    expect(month.tail).toBe(200);
    expect(month.house[0] - RING - month.tail).toBeGreaterThanOrEqual(56);
    // and where no way of its words leaves a lane, the card lists at any figure
    const long = (now: number) => ({ words: widths(140, now), pair: false });
    expect(rowsLayout({ width: 320, nodes: [node(), long(60)], ...house }).narrow).toBe(true);
    expect(rowsLayout({ width: 320, nodes: [node(), long(140)], ...house }).narrow).toBe(true);
  });

  it('where its way beside its figure leaves no lane, a node says it on the line under it, a pair by a glyph (#170)', () => {
    // "8,9 kW descargando" (135) leaves 54 px at 320: the word goes under the figure, the grid's pair takes glyphs
    const battery = { words: widths(135, 120, ['line', 98], ['glyph', 70]), pair: false };
    const grid = { words: widths(140, 120, ['glyph', 72]), pair: true };
    const r = rowsLayout({ width: 320, nodes: [node(), grid, battery], ...house });
    expect(r.narrow).toBe(false);
    expect(r.ways).toEqual(['inline', 'glyph', 'line']);
    expect(r.tail).toBe(168);
    // each way is taken only where the one before leaves no lane; none leaving one, the card lists
    expect(rowsLayout({ width: 400, nodes: [node(), grid, battery], ...house }).ways).toEqual([
      'inline',
      'inline',
      'inline',
    ]);
    const wordy = { words: widths(160, 160, ['line', 150], ['glyph', 150]), pair: false };
    expect(rowsLayout({ width: 320, nodes: [node(), wordy], ...house }).narrow).toBe(true);
  });

  it('a long name on two lines keeps the lanes where one line would list them (#183)', () => {
    // "Wechselrichter Süddach" (176) leaves no lane at 320; "Wechselrichter" over "Süddach" (104) does
    const long = {
      words: [
        { way: 'inline' as const, lines: 1 as const, steady: 176, now: 176 },
        { way: 'inline' as const, lines: 2 as const, steady: 104, now: 104 },
      ],
      pair: false,
    };
    const r = rowsLayout({ width: 320, nodes: [long, node(), node()], ...house });
    expect(r.narrow).toBe(false);
    expect([r.ways, r.lines]).toEqual([
      ['inline', 'inline', 'inline'],
      [2, 1, 1],
    ]);
    // one line where it leaves a lane
    expect(rowsLayout({ width: 420, nodes: [long, node()], ...house }).lines).toEqual([1, 1]);
  });

  /** A long name: 190 wide on one line, `two` on two and `three` on three, its way beside its figure. */
  const named = (two: number, three: number, pair = false) => ({
    words: (
      [
        [1, 190],
        [2, two],
        [3, three],
      ] as const
    ).map(([lines, steady]) => ({ way: 'inline' as const, lines, steady, now: steady })),
    pair,
  });

  it('where two lines leave no lane, a long name takes three and keeps the lanes 56 long (#202)', () => {
    // "逆变器 E2 南 MPPT 累计发电量" at 312 (a 430 px phone at 125 %): 128 on two lines leaves 54, 76 on three 106
    const r = rowsLayout({ width: 312, nodes: [named(128, 76), node(), node()], ...house });
    expect(r.narrow).toBe(false);
    expect(r.lines).toEqual([3, 1, 1]);
    expect(r.house[0] - RING - r.tail).toBeGreaterThanOrEqual(56);
    expect(r.height).toBe(flowStage(3));
    // where two lines leave one, three are never taken
    expect(rowsLayout({ width: 320, nodes: [named(128, 76), node()], ...house }).lines).toEqual([
      2, 1,
    ]);
  });

  it('three lines come last: a node that holds on one line or two in any of its ways keeps it (#202)', () => {
    // its way on the line under its figure leaves a lane on one line: it says it so, as it did, never three lines
    const battery = {
      words: [
        { way: 'inline' as const, lines: 1 as const, steady: 190, now: 190 },
        { way: 'inline' as const, lines: 3 as const, steady: 76, now: 76 },
        { way: 'line' as const, lines: 1 as const, steady: 120, now: 120 },
      ],
      pair: false,
    };
    const r = rowsLayout({ width: 312, nodes: [node(), battery], ...house });
    expect([r.ways, r.lines]).toEqual([
      ['inline', 'line'],
      [1, 1],
    ]);
  });

  it('a card that draws its lanes today draws them as it did, whatever three lines its names could take (#202)', () => {
    const today = (n: RowNode): RowNode => ({
      ...n,
      words: n.words.filter((w) => w.lines < 3),
    });
    /** Whether a node's words leave a lane 56 long on one line or two at `width`, as every one had to before. */
    const held = (width: number, n: RowNode): boolean =>
      n.words.some(
        (w) => w.lines < 3 && width - 28 - RING - Math.ceil((TEXT + w.steady + 12) / 4) * 4 >= 56,
      );
    let drawn = 0;
    for (let width = 200; width <= 720; width += 2)
      for (const nodes of [
        [named(128, 76), node(), node()],
        [named(104, 80), named(140, 92, true), node()],
        [node(true), named(96, 64), named(150, 110), node()],
      ] as RowNode[][]) {
        if (!nodes.every((n) => held(width, n))) continue;
        drawn++;
        expect(rowsLayout({ width, nodes, ...house })).toEqual(
          rowsLayout({ width, nodes: nodes.map(today), ...house }),
        );
      }
    expect(drawn).toBeGreaterThan(300);
  });

  it('lanes 48 long are a long name’s last resort, where its three lines leave no lane 56 long (#202)', () => {
    // at 280 (a 390 px phone at 125 %) its three lines (100) leave 50, the others' one line (80) 70
    const short = () => ({ words: widths(80), pair: false });
    const r = rowsLayout({ width: 280, nodes: [named(150, 100), short(), short()], ...house });
    expect(r.narrow).toBe(false);
    expect(r.lines).toEqual([3, 1, 1]);
    const lane = r.house[0] - RING - r.tail;
    expect(lane).toBeGreaterThanOrEqual(48);
    expect(lane).toBeLessThan(56);
    expect(r.height).toBe(flowStage(3));
    // where not even 48 is left, the card lists
    expect(
      rowsLayout({ width: 256, nodes: [named(150, 100), short(), short()], ...house }).narrow,
    ).toBe(true);
  });

  it('words that are no long name and leave no lane 56 long list as they did, whatever 48 would leave (#202)', () => {
    // "Battery · 100 %" saying its way under its figure (108) leaves 50 on a 360 px phone at 100 % (288): the list
    const battery = { words: widths(108), pair: false };
    expect(rowsLayout({ width: 288, nodes: [node(), node(true), battery], ...house }).narrow).toBe(
      true,
    );
    // beside a long name on three lines, too
    expect(
      rowsLayout({ width: 280, nodes: [named(150, 100), node(), node()], ...house }).narrow,
    ).toBe(true);
  });

  it('three lines and short lanes are taken only where the stage the card declares holds them (#202)', () => {
    // between two pairs, the house's words 90 wide would hang under the lanes past the stage: the card lists, where
    // "4.1 kW" (40) lets it draw
    const pairs = (houseWordsW: number) =>
      rowsLayout({
        width: 232,
        nodes: [
          named(150, 40),
          { words: widths(40), pair: true },
          { words: widths(40), pair: true },
        ],
        houseWordsH: 36,
        houseWordsW,
      });
    expect(pairs(90).narrow).toBe(true);
    expect([pairs(40).narrow, pairs(40).lines[0], pairs(40).height]).toEqual([
      false,
      3,
      flowStage(3),
    ]);
  });

  it('the stage is the height the card declares, whatever its words and its ways (#170)', () => {
    for (const count of [1, 2, 3, 4, 5]) {
      const nodes = Array.from({ length: count }, (_, i) => node(i === count - 1));
      expect(rowsLayout({ width: 320, nodes, ...house }).height).toBe(flowStage(count));
    }
    // three lines under the last node; the list's rows, three lines a node and 6 between, in two
    expect(flowStage(3)).toBe(232);
    expect(flowStage(2)).toBe(168);
  });

  /** How near the middle of a lane, in or out, comes to the house's words standing in [left, right]. */
  const nearest = (r: RowsLayout, left: number, right: number): number => {
    let near = Infinity;
    for (const path of [...r.lanes.map((l) => l.path), ...r.out])
      for (let i = 0; i <= 200; i++) {
        const [x, y] = at(path, i / 200);
        const dx = Math.max(left - x, 0, x - right);
        const dy = Math.max(r.houseWords - y, 0, y - (r.houseWords + 36));
        near = Math.min(near, Math.hypot(dx, dy));
      }
    return near;
  };
  const wideHouse = { houseWordsH: 36, houseWordsW: 67 }; // "13.4 kWh", as wide as the house's figures read

  it('#170: the house’s words keep every lane 4 px off them, however many rows come in under the house', () => {
    for (const nodes of [
      [node(), node(), node()],
      [node(), node(true), node(true)],
      [node(), node(), node(), node()],
      [node(), node(), node(true), node(), node()],
    ])
      for (const width of [320, 372, 600]) {
        const r = rowsLayout({ width, nodes, ...wideHouse });
        // a lane's half (3) and 4 clear
        expect(nearest(r, width - 67, width)).toBeGreaterThanOrEqual(7);
      }
  });

  it('a fan whose lanes would take the house’s words past the stage leans up, so the stage is what the card declares', () => {
    // pairs under the house's "88,888 W" (75): its words stood 4 to 8 px past the stage at 226 to 362
    for (let width = 226; width <= 400; width += 2)
      for (const nodes of [
        [node(), node(true), node(true)],
        [node(true), node(), node(true)],
        [node(true), node(true), node(true)],
        [node(), node(true)],
      ]) {
        const r = rowsLayout({ width, nodes, houseWordsH: 36, houseWordsW: 75 });
        if (r.narrow) continue;
        expect(r.height).toBe(flowStage(nodes.length));
        expect(nearest(r, width - 75, width)).toBeGreaterThanOrEqual(7);
      }
  });

  it('they hang under the ring where no lane comes through, lower where one would, in the stage the rows ask', () => {
    const three = rowsLayout({ width: 320, nodes: [node(), node(), node()], ...house });
    expect(three.houseWords).toBe(three.house[1] + 36);
    // five rows: lower, and the stage as tall as five rows make it, as the card declares
    const five = rowsLayout({ width: 320, nodes: [1, 2, 3, 4, 5].map(() => node()), ...wideHouse });
    expect(five.houseWords).toBeGreaterThan(five.house[1] + 36);
    expect(five.height).toBe(flowStage(5));
  });

  it('beside consumers they stand centred under the house, clear of the lanes in and out', () => {
    const r = rowsLayout({
      width: 696,
      nodes: [1, 2, 3, 4].map(() => node()),
      ...wideHouse,
      consumers: [1, 2, 3].map(() => ({ wordsH: 36, wordsW: 80 })),
    });
    expect(nearest(r, 348 - 33.5, 348 + 33.5)).toBeGreaterThanOrEqual(7);
  });

  it('gives a house’s own name the room the lanes leave it, never less than its column (#277)', () => {
    for (const nodes of [
      [node(), node(), node()],
      [node(), node(true), node(true)],
      [node(), node(), node(), node()],
    ])
      for (const width of [320, 372, 600]) {
        const r = rowsLayout({ width, nodes, ...wideHouse });
        expect(r.houseRoom).toBeGreaterThanOrEqual(67);
        expect(r.houseRoom).toBeLessThanOrEqual(width - r.tail - 12);
        expect(nearest(r, width - r.houseRoom, width)).toBeGreaterThanOrEqual(6.5);
        // a name its column holds leaves the words where they are; a longer one hangs lower where the lanes leave it
        // more room, in the stage the card declares, every lane as it was
        expect(rowsLayout({ width, nodes, ...wideHouse, houseNameW: 60 })).toEqual(r);
        const named = rowsLayout({ width, nodes, ...wideHouse, houseNameW: 140 });
        expect(named.lanes).toEqual(r.lanes);
        expect(named.height).toBe(r.height);
        expect(named.houseWords).toBeGreaterThanOrEqual(r.houseWords);
        expect(named.houseRoom).toBeGreaterThanOrEqual(r.houseRoom);
        expect(nearest(named, width - named.houseRoom, width)).toBeGreaterThanOrEqual(6.5);
      }
    // beside consumers, centred under the house in its place's 120 at most
    const wide = rowsLayout({
      width: 696,
      nodes: [1, 2, 3].map(() => node()),
      ...wideHouse,
      consumers: [1, 2].map(() => ({ wordsH: 36, wordsW: 80 })),
    });
    expect(wide.houseRoom).toBeGreaterThanOrEqual(67);
    expect(wide.houseRoom).toBeLessThanOrEqual(120);
  });

  it('the stage ends at the last words, on the 4 px grid', () => {
    const r = rowsLayout({ width: 320, nodes: [node(), node(), node()], ...house });
    expect(r.height % 4).toBe(0);
    expect(r.height).toBeGreaterThanOrEqual(202 + 22);
  });

  it('consumers move the house to the middle and get a lane each', () => {
    const r = rowsLayout({
      width: 696,
      nodes: [node(), node(), node()],
      ...house,
      consumers: [
        { wordsH: 36, wordsW: 80 },
        { wordsH: 36, wordsW: 80 },
      ],
    });
    expect(r.house[0]).toBe(348);
    expect(r.out).toHaveLength(2);
  });

  it('the rail bends 12 px, or the whole drop when the row is closer to the house', () => {
    expect(railIn(100, 42, 132, 122)).toContain('Q132,42 132,54');
    expect(railIn(100, 114, 132, 122)).toContain('Q132,114 132,122');
  });
});

describe('the cross', () => {
  it('hangs the house’s words under its ring, lower where the battery’s lane would brush them, in its 292', () => {
    expect(crossLayout(320, 40).houseWords).toBe(186);
    // "12.4 kW" and wider: under the lane, 4 px clear of its middle's half
    for (const wide of [60, 67, 90]) {
      const g = crossLayout(320, wide);
      expect(g.houseWords + 36).toBeLessThanOrEqual(292);
      for (let i = 0; i <= 200; i++) {
        const [x, y] = at(g.lanes.batteryHouse, i / 200);
        if (x > 320 - wide - 7) expect(y + 7).toBeLessThanOrEqual(g.houseWords);
      }
    }
  });

  it('gives a house’s own name the room the lanes and the grid’s words leave it (#277)', () => {
    for (const grid of [0, 90, 120]) {
      const g = crossLayout(320, 62, { gridWordsW: grid });
      expect(g.houseRoom).toBeGreaterThanOrEqual(62);
      expect(g.houseRoom).toBeLessThanOrEqual(320 - grid - 12);
      expect(g.houseWords).toBe(crossLayout(320, 62).houseWords);
    }
    // a longer name hangs lower, where the battery's lane leaves it the room, in the cross's 292
    const long = crossLayout(320, 62, { gridWordsW: 90, houseNameW: 150 });
    expect(long.houseWords + 36).toBeLessThanOrEqual(292);
    expect(long.houseRoom).toBeGreaterThan(crossLayout(320, 62, { gridWordsW: 90 }).houseRoom);
  });

  it('is mirrored about the middle of the grid and the house', () => {
    const g = crossLayout(320);
    expect(g.sun[0]).toBe((g.grid[0] + g.house[0]) / 2);
    expect(g.battery[0]).toBe(g.sun[0]);
    // every lane into the house arrives 6 px off its ring
    for (const key of ['sunHouse', 'gridHouse', 'batteryHouse'] as const)
      expect(dist(g.lanes[key].b, g.house)).toBeCloseTo(RING, 5);
  });
});

describe('the house’s arcs', () => {
  it('share the ring by origin, 4 px apart, and draw nothing for a share of 0', () => {
    const list = arcs([
      { key: 'solar', value: 0.54 },
      { key: 'battery', value: 0 },
      { key: 'grid', value: 0.46 },
    ]);
    expect(list.map((a) => a.key)).toEqual(['solar', 'battery', 'grid']);
    expect(Number(list[0]?.dash.split(' ')[0])).toBeCloseTo(0.54 * HOUSE_CIRC - 4, 1);
    expect(list[1]?.dash.startsWith('0.00 ')).toBe(true);
    expect(Number(list[2]?.offset)).toBeCloseTo(-0.54 * HOUSE_CIRC, 1);
  });
});

describe('pulses', () => {
  const l = lane([0, 0], 0, [200, 0], 0, 60);

  it('travel the lane up to the head, fading in and out', () => {
    const frames = pulseFrames(l, 193, 23, 6, 8);
    expect(frames[0]?.transform).toBe('translate(-23.00px, -3.00px) rotate(0.00deg)');
    expect(frames[frames.length - 1]?.transform).toMatch(/^translate\(170\.00px, -3\.00px\)/);
    expect(frames[0]?.opacity).toBe('0.000');
    expect(frames[frames.length - 1]?.opacity).toBe('0.000');
  });

  it('run at 24 → 72 px/s as a share of the house’s peak', () => {
    expect(pace(0, 6000)).toBe(24);
    expect(pace(6000, 6000)).toBe(72);
    expect(pace(12000, 6000)).toBe(72);
  });

  it('never more than eight on a card: every flowing lane its first, then the extras by strength', () => {
    const p = (key: string, watts: number, run = 300): Pulse => ({
      key,
      path: l,
      run,
      watts,
      ink: 'en-ink--solar',
      body: '',
    });
    expect(density(500, 120)).toBe(1);
    expect(density(4000, 300)).toBe(5);
    const counts = budget([p('small', 200), p('big', 4000), p('mid', 2000)], 'full');
    expect(counts.get('big')).toBe(5);
    expect(counts.get('mid')).toBe(2);
    expect(counts.get('small')).toBe(1);
    // the approved wide frame: six lanes, each moving
    const six = budget(
      [4600, 900, 300, 3700, 1200, 900].map((w, i) => p(`l${i}`, w, 160)),
      'full',
    );
    expect([...six.values()].every((n) => n >= 1)).toBe(true);
    expect([...six.values()].reduce((a, b) => a + b, 0)).toBe(8);
    expect([...budget([p('a', 4000), p('b', 4000)], 'calm').values()]).toEqual([1, 1]);
  });
});

describe('the scene', () => {
  const words: WayWords = {
    in: 'in',
    out: 'out',
    charging: 'charging',
    discharging: 'discharging',
    charged: 'charged',
    discharged: 'discharged',
  };
  const a = allocate({ solar: 3200, fromGrid: 1900, toGrid: 400, fromBattery: 0, toBattery: 600 });
  const origins = {
    allocation: a,
    solar: { tone: 'solar' as const },
    grid: { tone: 'grid' as const },
    battery: { tone: 'battery' as const },
  };
  const grid = (into: number, out: number, pair = true): SceneNode => ({
    kind: 'grid',
    ink: { tone: 'grid' },
    reading: { in: into, out },
    threshold: 10,
    pair,
  });

  it('#19: the grid imports and exports at once — two lanes, the export in the sun’s colour', () => {
    const [first, second] = lanesOf(grid(1900, 400), origins);
    expect(first).toMatchObject({ way: 'in', rest: false, hidden: false, ink: { tone: 'grid' } });
    expect(second).toMatchObject({
      way: 'out',
      rest: false,
      hidden: false,
      ink: { tone: 'solar' },
    });
    expect(said(grid(1900, 400), words)).toEqual({
      first: { value: 1900, way: 'in', out: false },
      second: { value: 400, way: 'out', out: true },
      idle: false,
    });
  });

  it('a grid that only exports turns its one lane round; the second waits hidden', () => {
    const [first, second] = lanesOf(grid(0, 1900), origins);
    expect(first).toMatchObject({ way: 'out', rest: false });
    expect(second).toMatchObject({ hidden: true });
  });

  it('a battery charging from the sun runs out of the house in the sun’s colour', () => {
    const battery: SceneNode = {
      kind: 'battery',
      ink: { tone: 'battery' },
      reading: { in: 0, out: 600 },
      threshold: 10,
      pair: false,
    };
    expect(lanesOf(battery, origins)).toEqual([
      { way: 'out', rest: false, hidden: false, watts: 600, ink: { tone: 'solar' } },
    ]);
    expect(said(battery, words).first).toEqual({ value: 600, way: 'charging', out: true });
    expect(said(battery, words, (total) => total > 0).first).toEqual({
      value: 600,
      way: 'charged',
      out: true,
    });
  });

  it('cheap hours: the grid charging the battery is lilac', () => {
    const night = allocate({
      solar: 0,
      fromGrid: 4200,
      toGrid: 0,
      fromBattery: 0,
      toBattery: 3600,
    });
    const battery: SceneNode = {
      kind: 'battery',
      ink: { tone: 'battery' },
      reading: { in: 0, out: 3600 },
      threshold: 10,
      pair: false,
    };
    expect(lanesOf(battery, { ...origins, allocation: night })[0]?.ink).toEqual({ tone: 'grid' });
  });

  it('a flow below its threshold rests, and its words say 0', () => {
    const solar: SceneNode = {
      kind: 'solar',
      ink: { tone: 'solar' },
      reading: { in: 4, out: 0 },
      threshold: 10,
      pair: false,
    };
    expect(lanesOf(solar, origins)[0]).toMatchObject({ way: 'in', rest: true });
    expect(said(solar, words)).toEqual({ first: { value: 0, way: '', out: false }, idle: true });
  });

  it('over a period every total is said as it is, rounded only by its decimals; under the threshold it rests (#109)', () => {
    // two decimals of a kWh, as `decimals: 2` writes a day's totals
    const reads = (total: number): boolean =>
      !writesZero(total, { unit: 'kWh', divisor: 1000, digits: 2 });
    // a day's 0.05 kWh of sun, a hair under the 50 Wh its lane rests below: Home Assistant's dashboard says 0.05
    const solar: SceneNode = {
      kind: 'solar',
      ink: { tone: 'solar' },
      reading: { in: 49.999999999997, out: 0 },
      threshold: 50,
      pair: false,
    };
    expect(said(solar, words, reads)).toEqual({
      first: { value: 49.999999999997, way: '', out: false },
      idle: true,
    });
    expect(lanesOf(solar, origins)[0]).toMatchObject({ rest: true });
    const battery: SceneNode = { ...solar, kind: 'battery', reading: { in: 0, out: 20 } };
    expect(said(battery, words, reads)).toEqual({
      first: { value: 20, way: 'charged', out: true },
      idle: true,
    });
    // both ways over the day: each said, the one that flowed lighting the figures
    expect(said({ ...grid(3000, 20), threshold: 50 }, words, reads)).toEqual({
      first: { value: 3000, way: 'in', out: false },
      second: { value: 20, way: 'out', out: true },
      idle: false,
    });
    // what its decimals write as 0.00 rests at 0, its way unsaid
    expect(said({ ...battery, reading: { in: 4, out: 0 } }, words, reads)).toEqual({
      first: { value: 0, way: '', out: false },
      idle: true,
    });
  });

  it('a node says its ways in its kind’s words, a moment’s or a period’s; the sun none', () => {
    expect(waysOf('solar', words, false)).toBeNull();
    expect(waysOf('grid', words, true)).toEqual(['in', 'out']);
    expect(waysOf('battery', words, false)).toEqual(['discharging', 'charging']);
    expect(waysOf('vehicle', words, true)).toEqual(['discharged', 'charged']);
  });

  it('an unreadable source says nothing it does not know', () => {
    expect(said({ ...grid(0, 0), reading: { in: null, out: null } }, words).first.value).toBeNull();
  });
});

describe('1.3’s YAML', () => {
  const spec = FluvyEnergyFlowCard.aliases;
  it('reads the flat keys as sources, and never writes them', () => {
    const config = normaliseConfig(
      {
        type: 'custom:fluvy-energy-flow-card',
        solar_power: 'sensor.pv',
        grid_power: 'sensor.grid',
        grid_invert: true,
        battery_power: 'sensor.battery',
        battery_level: 'sensor.soc',
        home_power: 'sensor.house',
        flow_style: 'ribbons',
      },
      spec ?? {},
    );
    expect(config).toEqual({
      type: 'custom:fluvy-energy-flow-card',
      sources: [
        { type: 'solar', power: 'sensor.pv' },
        { type: 'grid', power: 'sensor.grid', invert: true },
        { type: 'battery', power: 'sensor.battery', level: 'sensor.soc' },
      ],
      home: 'sensor.house',
      flow_style: 'stream',
    });
  });

  it('a list under `power` is read as phases; sources written leave the flat keys unread', () => {
    const config = normaliseConfig(
      {
        type: 'custom:fluvy-energy-flow-card',
        sources: [{ type: 'grid', power: ['sensor.l1', 'sensor.l2'] }],
        grid_power: 'sensor.old',
      },
      spec ?? {},
    );
    expect(config).toEqual({
      type: 'custom:fluvy-energy-flow-card',
      sources: [{ type: 'grid', phases: ['sensor.l1', 'sensor.l2'] }],
    });
  });
});

describe('the sources editor', () => {
  const sources = lists.find((list) => list.key === 'sources');
  const names = (schema: readonly HaFormSchemaItem[]): string[] =>
    schema.flatMap((item) => (item.schema ? names(item.schema) : [item.name]));
  const shown = (item: Record<string, unknown>): string[] =>
    names(sources?.schemaOf?.(item) ?? sources?.schema ?? []);

  it('shows each kind what it is read by', () => {
    expect(shown({ type: 'grid' })).toEqual(
      expect.arrayContaining(['power', 'phases', 'import', 'export']),
    );
    expect(shown({ type: 'grid' })).not.toContain('level');
    expect(shown({ type: 'solar' })).not.toContain('export');
    expect(shown({ type: 'battery' })).toEqual(expect.arrayContaining(['level', 'capacity']));
    expect(shown({ type: 'battery' })).not.toContain('phases');
  });

  it('gathers the house’s meter, name and icon under the house, and offers the ways’ words, icon or none (#277)', () => {
    const form = getConfigForm();
    const house = form.schema.find((item) => item.title === 'House');
    expect(house?.title).toBe('House');
    expect(names(house?.schema ?? [])).toEqual(['home', 'home_name', 'home_icon']);
    const ways = names(form.schema).includes('ways');
    expect(ways).toBe(true);
    const label = (name: string) => form.computeLabel?.({ name } as HaFormSchemaItem, (k) => k);
    expect([label('home_name'), label('home_icon'), label('ways')]).toEqual([
      'Name',
      'Icon',
      'Direction',
    ]);
  });

  it('offers a consumer its own meter over a period, or where it names one (#330)', () => {
    const consumers = lists.find((list) => list.key === 'consumers');
    const fields = (item: Record<string, unknown>, card: Record<string, unknown>): string[] =>
      names(consumers?.schemaOf?.(item, card) ?? []);
    expect(fields({ entity: 'sensor.car' }, {})).toEqual(['entity', 'name', 'icon', 'color']);
    expect(fields({ entity: 'sensor.car' }, { period: 'live' })).not.toContain('energy');
    expect(fields({ entity: 'sensor.car' }, { period: 'week' })).toEqual([
      'entity',
      'energy',
      'name',
      'icon',
      'color',
    ]);
    expect(fields({ entity: 'sensor.car', energy: 'sensor.car_energy' }, {})).toContain('energy');
    const label = consumers?.computeLabel?.({ name: 'energy' } as HaFormSchemaItem, (k) => k);
    expect(label).toBe('Energy');
  });

  it('asks a source that flows both ways how it says its way (#277)', () => {
    for (const type of ['grid', 'battery', 'vehicle']) expect(shown({ type })).toContain('way');
    for (const type of ['solar', 'generator']) expect(shown({ type })).not.toContain('way');
  });

  it('keeps a field the source already carries, and the same form for the same answer', () => {
    expect(shown({ type: 'solar', export: 'sensor.out' })).toContain('export');
    expect(sources?.schemaOf?.({ type: 'grid' })).toBe(sources?.schemaOf?.({ type: 'grid' }));
    expect(names(sources?.schemaOf?.({ type: 'nope' }) ?? [])).toEqual(
      names(sources?.schema ?? []),
    );
  });
});

describe('a long name on two lines (#183)', () => {
  /** A width of a character each, a Chinese or Japanese one two. */
  const width = (text: string): number =>
    [...text].reduce((w, c) => w + (/[\u3000-\u9fff]/.test(c) ? 2 : 1), 0);

  it('breaks at the space that leaves its lines the most even, its charge at the end of the second', () => {
    expect(brokenName('Wechselrichter Süddach', '', width)).toEqual(['Wechselrichter', 'Süddach']);
    expect(brokenName('East roof array', '', width)).toEqual(['East roof', 'array']);
    expect(brokenName('Garage battery', ' · 100 %', width)).toEqual(['Garage', 'battery']);
  });

  it('breaks between two Chinese or Japanese characters, never inside a word of another script', () => {
    expect(brokenName('逆变器 E2 南 MPPT 累计发电量', '', width)).toEqual([
      '逆变器 E2 南',
      'MPPT 累计发电量',
    ]);
    expect(brokenName('太陽光発電量', '', width)).toEqual(['太陽光', '発電量']);
    expect(brokenName('Wechselrichter', '', width)).toBeNull();
    // a small kana never begins a line
    expect(brokenName('バッテリー', '', width)?.[1]).not.toMatch(/^[ッー]/);
  });

  it('never leaves a Chinese or Japanese character alone on a line: a name that would stays whole, its charge under it', () => {
    // a battery's "电 / 池 · 64 %" at 295 and 298: the name whole on the first line, its charge alone on the second
    expect(brokenName('电池', ' · 100 %', width)).toEqual(['电池', '']);
    expect(brokenName('储能柜', ' · 100 %', width)).toEqual(['储能柜', '']);
    // a name that breaks elsewhere keeps each of its words whole there
    expect(brokenName('家用电池', ' · 100 %', width)).toEqual(['家用', '电池']);
    expect(brokenName('逆变器 E2 南 MPPT 累计发电量', '', width, 3)).not.toContainEqual('南');
    // with no charge to take the second line it breaks nowhere, as a word of one script does not
    expect(brokenName('电池', '', width)).toBeNull();
    expect(brokenName('电池', ' · 100 %', width, 3)).toBeNull();
    expect(brokenName('Battery', ' · 100 %', width)).toBeNull();
    // on three lines, "バッ / テ / リー · 100 %": the name on two lines, its charge alone on the third
    const three = brokenName('バッテリー', ' · 100 %', width, 3);
    expect(three).toHaveLength(3);
    expect(three?.[2]).toBe('');
    expect(three?.slice(0, 2).join('')).toBe('バッテリー');
    expect(three?.some((line) => [...line].length === 1)).toBe(false);
    // a name of another script with no break of its own takes no third line for its charge
    expect(brokenName('Wechselrichter Süddach', ' · 100 %', width, 3)).toBeNull();
  });

  it('on three lines (#202) where its widest comes out the narrowest, by the same breaks, its charge ending the last', () => {
    expect(brokenName('逆变器 E2 南 MPPT 累计发电量', '', width, 3)).toEqual([
      '逆变器',
      'E2 南 MPPT',
      '累计发电量',
    ]);
    expect(brokenName('南侧屋顶光伏逆变器功率', '', width, 3)).toEqual([
      '南侧屋',
      '顶光伏逆',
      '变器功率',
    ]);
    // a charge counts on the last line
    expect(brokenName('North garage roof array', '', width, 3)).toEqual([
      'North',
      'garage',
      'roof array',
    ]);
    expect(brokenName('North garage roof array', ' · 100 %', width, 3)).toEqual([
      'North',
      'garage roof',
      'array',
    ]);
    // a name with one break has no three lines
    expect(brokenName('Wechselrichter Süddach', '', width, 3)).toBeNull();
  });
});

describe('several sources of a kind', () => {
  if (!customElements.get('fluvy-energy-flow-card'))
    customElements.define('fluvy-energy-flow-card', FluvyEnergyFlowCard);
  const power = (id: string, state: string, name?: string) => ({
    entity_id: id,
    state,
    attributes: {
      unit_of_measurement: 'W',
      device_class: 'power',
      ...(name ? { friendly_name: name } : {}),
    },
    last_changed: '',
    last_updated: '',
  });
  interface House {
    /** The arrays' sensors' names, and the registries that tie them to their devices. */
    readonly names?: readonly [string, string];
    readonly entities?: Record<string, unknown>;
    readonly devices?: Record<string, unknown>;
  }
  /** The flow as it reads two arrays (E1, E2) and the grid bringing 300 W. */
  const sceneOf = async (
    e1: string,
    e2: string,
    house: House = {},
  ): Promise<{ houseValue: number | null; nodes: readonly { label: string }[] }> => {
    const card = document.createElement('fluvy-energy-flow-card') as FluvyEnergyFlowCard;
    card.setConfig({
      type: 'custom:fluvy-energy-flow-card',
      sources: [
        { type: 'solar', power: 'sensor.e1' },
        { type: 'solar', power: 'sensor.e2' },
        { type: 'grid', power: 'sensor.grid' },
      ],
    });
    card.hass = {
      language: 'en',
      locale: { language: 'en', number_format: 'language', time_format: '24' },
      config: {},
      themes: { darkMode: false },
      states: {
        'sensor.e1': power('sensor.e1', e1, house.names?.[0]),
        'sensor.e2': power('sensor.e2', e2, house.names?.[1]),
        'sensor.grid': power('sensor.grid', '300'),
      },
      entities: house.entities ?? {},
      devices: house.devices ?? {},
      areas: {},
      localize: (key: string) => key,
      callWS: async () => ({}),
    } as unknown as HomeAssistant;
    document.body.append(card);
    await card.updateComplete;
    const scene = (
      card as unknown as {
        build(): { houseValue: number | null; nodes: readonly { label: string }[] };
      }
    ).build();
    card.remove();
    return scene;
  };

  it('counts an array that cannot be read as nothing while another reads; none read, the house is unknown (#140)', async () => {
    // E1's inverter offline, E2 making 942 W: the house uses 1242 W
    expect((await sceneOf('unavailable', '942')).houseValue).toBe(1242);
    expect((await sceneOf('600', '942')).houseValue).toBe(1842);
    expect((await sceneOf('unavailable', 'unavailable')).houseValue).toBeNull();
  });

  /** The labels of two arrays whose sensors are named `names`, on devices the house names "Inverter E1" and "Garage inverter". */
  const labelsOf = async (names: readonly [string, string], devices = true): Promise<string[]> =>
    (
      await sceneOf('900', '700', {
        names,
        ...(devices
          ? {
              entities: {
                'sensor.e1': { entity_id: 'sensor.e1', device_id: 'd1' },
                'sensor.e2': { entity_id: 'sensor.e2', device_id: 'd2' },
              },
              devices: {
                d1: { id: 'd1', name: 'Inverter E1', name_by_user: null },
                d2: { id: 'd2', name: 'SPH 6000', name_by_user: 'Garage inverter' },
              },
            }
          : {}),
      })
    ).nodes.map((n) => n.label);

  it('#170: two arrays whose sensors read the same are named by their devices, as the house names them', async () => {
    expect(await labelsOf(['MPPT 累计发电量', 'MPPT 累计发电量'])).toEqual([
      'Inverter E1',
      'Garage inverter',
      'Grid',
    ]);
    // "Kitchen roof solar power" and "Garage roof solar power" both read "solar"
    expect(await labelsOf(['Kitchen roof solar power', 'Garage roof solar power'])).toEqual([
      'Inverter E1',
      'Garage inverter',
      'Grid',
    ]);
  });

  it('a house whose names differ reads as it did; without its devices, as its sensors are named', async () => {
    expect(await labelsOf(['East roof power', 'West roof power'])).toEqual([
      'East roof',
      'West roof',
      'Grid',
    ]);
    expect(await labelsOf(['MPPT 累计发电量', 'MPPT 累计发电量'], false)).toEqual([
      'MPPT 累计发电量',
      'MPPT 累计发电量',
      'Grid',
    ]);
    // both "array" short: told apart by their sensors' whole names, without the words of a reading (#183)
    expect(
      await labelsOf(['North garage roof array power', 'South house roof array power'], false),
    ).toEqual(['North garage roof array', 'South house roof array', 'Grid']);
  });

  it('a name in Chinese or Japanese is never cut to its last phrase (#170)', async () => {
    expect(await labelsOf(['Inverter E1 累计发电量', 'Inverter E2 累计发电量'], false)).toEqual([
      'Inverter E1 累计发电量',
      'Inverter E2 累计发电量',
      'Grid',
    ]);
    const named = (name: string) =>
      shortName({ name, unit: '', deviceClass: undefined } as unknown as EntityView);
    expect(named('東 屋根 発電量 本日')).toBe('東 屋根 発電量 本日');
    expect(named('Kitchen speaker')).toBe('speaker');
    expect(named('Garage')).toBe('Garage');
  });
});

describe('the house’s own name and icon, and the ways’ words (#277)', () => {
  if (!customElements.get('fluvy-energy-flow-card'))
    customElements.define('fluvy-energy-flow-card', FluvyEnergyFlowCard);
  const watts = (id: string, state: string) => ({
    entity_id: id,
    state,
    attributes: { unit_of_measurement: 'W', device_class: 'power' },
    last_changed: '',
    last_updated: '',
  });
  /** The issue's heat pump: the sun bringing 1.5 kW, the grid 20 W, two batteries 560 W each. */
  const draw = async (config: Record<string, unknown> = {}): Promise<FluvyEnergyFlowCard> => {
    const card = document.createElement('fluvy-energy-flow-card') as FluvyEnergyFlowCard;
    card.setConfig({
      type: 'custom:fluvy-energy-flow-card',
      sources: [
        { type: 'solar', power: 'sensor.pv' },
        { type: 'grid', power: 'sensor.grid' },
        { type: 'battery', power: 'sensor.b1', name: 'Battery 1' },
        { type: 'battery', power: 'sensor.b2', name: 'Battery 2' },
      ],
      ...config,
    });
    card.hass = {
      language: 'en',
      locale: { language: 'en', number_format: 'language', time_format: '24' },
      config: {},
      themes: { darkMode: false },
      states: Object.fromEntries(
        [
          ['sensor.pv', '1500'],
          ['sensor.grid', '20'],
          ['sensor.b1', '560'],
          ['sensor.b2', '560'],
          ['sensor.pump', '2640'],
          ['sensor.compressor', '1900'],
        ].map(([id, state]) => [id, watts(id as string, state as string)]),
      ),
      entities: {},
      devices: {},
      areas: {},
      localize: (key: string) => key,
      callWS: async () => ({}),
    } as unknown as HomeAssistant;
    document.body.append(card);
    await card.updateComplete;
    return card;
  };
  /** An element's words, each of its texts apart. */
  const textOf = (element: Element): string => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const parts: string[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode())
      if (node.textContent?.trim()) parts.push(node.textContent.trim());
    return parts.join(' ');
  };
  /** What each node says, by its label, and the glyphs that say a way. */
  const spoken = (card: FluvyEnergyFlowCard) => {
    const root = card.shadowRoot!;
    return {
      words: [...root.querySelectorAll('.en-words')].map(textOf),
      glyphs: [...root.querySelectorAll('.en-words__way')].map((g) => g.getAttribute('aria-label')),
    };
  };

  it('says the ways in words by default, as before', async () => {
    const card = await draw();
    expect(spoken(card)).toEqual({
      words: [
        'Solar 1.5 kW',
        'Grid 0.02 kW in',
        'Battery 1 0.56 kW discharging',
        'Battery 2 0.56 kW discharging',
        'House 2.6 kW',
      ],
      glyphs: [],
    });
    card.remove();
  });

  it('says them by their lanes’ heads, or not at all, the card’s way or a source’s own', async () => {
    const icon = await draw({ ways: 'icon' });
    expect(spoken(icon)).toEqual({
      words: [
        'Solar 1.5 kW',
        'Grid 0.02 kW',
        'Battery 1 0.56 kW',
        'Battery 2 0.56 kW',
        'House 2.6 kW',
      ],
      glyphs: ['in', 'discharging', 'discharging'],
    });
    icon.remove();
    const none = await draw({ ways: 'none' });
    expect(spoken(none)).toEqual({
      words: [
        'Solar 1.5 kW',
        'Grid 0.02 kW',
        'Battery 1 0.56 kW',
        'Battery 2 0.56 kW',
        'House 2.6 kW',
      ],
      glyphs: [],
    });
    none.remove();
    // the card's none, the grid its words again and a battery its glyph
    const own = await draw({
      ways: 'none',
      sources: [
        { type: 'solar', power: 'sensor.pv' },
        { type: 'grid', power: 'sensor.grid', way: 'words' },
        { type: 'battery', power: 'sensor.b1', name: 'Battery 1', way: 'icon' },
      ],
    });
    expect(spoken(own)).toEqual({
      words: ['Solar 1.5 kW', 'Grid 0.02 kW in', 'Battery 1 0.56 kW', 'House 2.1 kW'],
      glyphs: ['discharging'],
    });
    own.remove();
  });

  it('names the node the flows end in and wears its icon, the lanes where they were', async () => {
    const house = await draw();
    const lanes = (card: FluvyEnergyFlowCard): string[] =>
      [...card.shadowRoot!.querySelectorAll('.en-stage > svg path')].map(
        (p) => p.getAttribute('d') ?? '',
      );
    const named = await draw({ home: 'sensor.pump', home_name: 'Heat pump', home_icon: 'heater' });
    expect(spoken(named).words.at(-1)).toBe('Heat pump 2.6 kW');
    expect(
      named.shadowRoot!.querySelector('.en-node--house [aria-label]')?.getAttribute('aria-label'),
    ).toBe('Heat pump');
    expect(lanes(named)).toEqual(lanes(house));
    // a long name stands in the room the lanes leave it, an ellipsis past it: the lanes and the stage as they were
    const long = await draw({ home_name: 'Ground source heat pump and hot water cylinder' });
    expect(lanes(long)).toEqual(lanes(house));
    expect(long.shadowRoot!.querySelector<HTMLElement>('.ef-house')!.style.maxWidth).toMatch(
      /^\d+px$/,
    );
    expect(long.shadowRoot!.querySelector<HTMLElement>('.en-stage')!.style.height).toBe(
      house.shadowRoot!.querySelector<HTMLElement>('.en-stage')!.style.height,
    );
    for (const card of [house, named, long]) card.remove();
  });

  it('a named node’s rest is its other devices, and a share is of it', async () => {
    const card = await draw({
      home: 'sensor.pump',
      home_name: 'Heat pump',
      consumers: [{ entity: 'sensor.compressor', name: 'Compressor' }],
    });
    const rows = [...card.shadowRoot!.querySelectorAll('.ef-rows .fv-row')].map(textOf);
    expect(rows).toEqual([
      expect.stringMatching(/^Compressor 72 %/),
      expect.stringMatching(/^Other devices 28 %/),
    ]);
    card.remove();
  });
});

describe('consumers over a period (#330)', () => {
  if (!customElements.get('fluvy-energy-flow-card'))
    customElements.define('fluvy-energy-flow-card', FluvyEnergyFlowCard);
  const sensor = (id: string, state: string, unit: 'W' | 'kWh') => ({
    entity_id: id,
    state,
    attributes: {
      unit_of_measurement: unit,
      device_class: unit === 'W' ? 'power' : 'energy',
      friendly_name: id.replace(/^sensor\./, '').replace(/_/g, ' '),
    },
    last_changed: '',
    last_updated: '',
  });
  /** A day's statistics (kWh): 6 in from the grid, 1 out, 10 from the sun (15 used), and the devices' meters. */
  const DAY: Record<string, number> = {
    'sensor.grid_in': 6,
    'sensor.grid_out': 1,
    'sensor.solar': 10,
    'sensor.zappi_energy': 5.4,
    'sensor.pump_energy': 3,
    'sensor.dryer_energy': 0.6,
  };
  const START = Date.parse('2026-09-17T00:00:00Z');
  const rowsFor = (table: Record<string, number>, ids: readonly string[]) =>
    Object.fromEntries(
      ids.flatMap((id) =>
        table[id] === undefined ? [] : [[id, [{ start: START, change: table[id] }]]],
      ),
    );
  const prefs = {
    energy_sources: [
      { type: 'grid', stat_energy_from: 'sensor.grid_in', stat_energy_to: 'sensor.grid_out' },
      { type: 'solar', stat_energy_from: 'sensor.solar' },
    ],
    device_consumption: [
      { stat_consumption: 'sensor.zappi_energy', stat_rate: 'sensor.zappi_power' },
      { stat_consumption: 'sensor.pump_energy', stat_rate: 'sensor.pump_power' },
    ],
  };
  /** A picker's collection over the day, its statistics those `stats` holds. */
  const pickerOf = (stats: Record<string, number>) => {
    const start = new Date(START);
    const end = new Date(START + 86_400_000 - 1);
    const state = { start, end, prefs, stats: rowsFor(stats, Object.keys(stats)) };
    return {
      start,
      end,
      state,
      subscribe(subscriber: (data: unknown) => void) {
        subscriber(state);
        return () => undefined;
      },
    };
  };
  /** The issue's wallbox among a house's consumers, drawn as `config` asks, a picker's statistics `followed`. */
  const draw = async (
    config: Record<string, unknown>,
    followed?: Record<string, number>,
  ): Promise<{ card: FluvyEnergyFlowCard; asked: Record<string, unknown>[] }> => {
    clearPeriodCache();
    const asked: Record<string, unknown>[] = [];
    const card = document.createElement('fluvy-energy-flow-card') as FluvyEnergyFlowCard;
    card.setConfig({
      type: 'custom:fluvy-energy-flow-card',
      _now: '2026-09-17T20:00:00Z',
      ...config,
    });
    card.hass = {
      language: 'en',
      locale: { language: 'en', number_format: 'language', time_format: '24' },
      config: {},
      themes: { darkMode: false },
      states: Object.fromEntries(
        [
          sensor('sensor.zappi_energy', '2574', 'kWh'),
          sensor('sensor.zappi_power', '7200', 'W'),
          sensor('sensor.pump_power', '900', 'W'),
          sensor('sensor.dryer_power', '0', 'W'),
          sensor('sensor.dryer_energy', '310', 'kWh'),
          sensor('sensor.kettle_power', '0', 'W'),
          sensor('sensor.kettle_energy', '41', 'kWh'),
          sensor('sensor.house_power', '9000', 'W'),
        ].map((s) => [s.entity_id, s]),
      ),
      entities: {},
      devices: {},
      areas: {},
      connection: followed ? { _energy_today: pickerOf(followed) } : {},
      localize: (key: string) => key,
      callWS: async (message: Record<string, unknown>) => {
        asked.push(message);
        if (message['type'] === 'energy/get_prefs') return prefs;
        return rowsFor(DAY, (message['statistic_ids'] as string[] | undefined) ?? []);
      },
    } as unknown as HomeAssistant;
    document.body.append(card);
    for (let i = 0; i < 4; i++) {
      await card.updateComplete;
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    return { card, asked };
  };
  /** The consumers' rows as they read: a name, a share, a figure. */
  const rowsOf = (card: FluvyEnergyFlowCard): string[] =>
    [...card.shadowRoot!.querySelectorAll('.ef-rows .fv-row')].map((row) => {
      const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
      const parts: string[] = [];
      for (let node = walker.nextNode(); node; node = walker.nextNode())
        if (node.textContent?.trim()) parts.push(node.textContent.trim());
      return parts.join(' ');
    });
  const consumers = [
    { entity: 'sensor.zappi_energy', name: 'Wallbox' },
    { entity: 'sensor.pump_power', name: 'Heat pump' },
    { entity: 'sensor.dryer_power', name: 'Dryer', energy: 'sensor.dryer_energy' },
  ];

  it('reads each consumer’s meter over the day, the rest of the house what they leave of what it used', async () => {
    const { card, asked } = await draw({ period: 'day', consumers });
    expect(rowsOf(card)).toEqual([
      'Wallbox 36 % of the house 5.4 kWh',
      'Heat pump 20 % of the house 3.0 kWh',
      'Dryer 4 % of the house 0.6 kWh',
      'Rest of the house 40 % of the house 6.0 kWh',
    ]);
    // each consumer's meter asked with the sources': its sensor, its dashboard device's, its own
    const ids = asked.find((m) => m['type'] === 'recorder/statistics_during_period')?.[
      'statistic_ids'
    ];
    expect(ids).toEqual(
      expect.arrayContaining(['sensor.zappi_energy', 'sensor.pump_energy', 'sensor.dryer_energy']),
    );
    card.remove();
  });

  it('a consumer with no meter to read says "—" in its place, the rest that cannot be known "—" in its row', async () => {
    const { card } = await draw({
      period: 'day',
      consumers: [...consumers, { entity: 'sensor.kettle_power', name: 'Kettle' }],
    });
    // the rows the card declares, the rest's among them: never 76 shorter
    expect(rowsOf(card)).toEqual([
      'Wallbox 36 % of the house 5.4 kWh',
      'Heat pump 20 % of the house 3.0 kWh',
      'Dryer 4 % of the house 0.6 kWh',
      'Kettle —',
      'Rest of the house —',
    ]);
    card.remove();
  });

  it('a meter the recorder keeps no statistics of reads "—", not 0, and leaves the rest unknown', async () => {
    const { card } = await draw({
      period: 'day',
      consumers: [
        ...consumers,
        { entity: 'sensor.kettle_power', name: 'Kettle', energy: 'sensor.kettle_energy' },
      ],
    });
    // where it read "0 Wh" and the rest of the house took the kettle's share
    expect(rowsOf(card)).toEqual([
      'Wallbox 36 % of the house 5.4 kWh',
      'Heat pump 20 % of the house 3.0 kWh',
      'Dryer 4 % of the house 0.6 kWh',
      'Kettle —',
      'Rest of the house —',
    ]);
    card.remove();
  });

  it('over a followed picker, asks only for the meters its statistics lack, over its range', async () => {
    const { card, asked } = await draw(
      { period: 'day', collection_key: 'energy_today', consumers },
      {
        'sensor.grid_in': 6,
        'sensor.grid_out': 1,
        'sensor.solar': 10,
        'sensor.zappi_energy': 5.4,
        'sensor.pump_energy': 3,
      },
    );
    expect(rowsOf(card)).toEqual([
      'Wallbox 36 % of the house 5.4 kWh',
      'Heat pump 20 % of the house 3.0 kWh',
      'Dryer 4 % of the house 0.6 kWh',
      'Rest of the house 40 % of the house 6.0 kWh',
    ]);
    const stats = asked.filter((m) => m['type'] === 'recorder/statistics_during_period');
    expect(stats.map((m) => m['statistic_ids'])).toEqual([['sensor.dryer_energy']]);
    card.remove();
  });

  it('live, an energy meter among the consumers reads the power its Energy dashboard device draws', async () => {
    const { card } = await draw({
      sources: [{ type: 'grid', power: 'sensor.house_power' }],
      consumers: consumers.slice(0, 2),
    });
    expect(rowsOf(card)).toEqual([
      'Wallbox 80 % of the house 7.2 kW',
      'Heat pump 10 % of the house 0.9 kW',
      'Rest of the house 10 % of the house 0.9 kW',
    ]);
    card.remove();
  });

  it('a live card of power sensors asks nothing of the Energy dashboard, as before', async () => {
    const { card, asked } = await draw({
      sources: [{ type: 'grid', power: 'sensor.house_power' }],
      consumers: [{ entity: 'sensor.pump_power', name: 'Heat pump' }],
    });
    expect(asked).toEqual([]);
    card.remove();
  });

  it('over a period, the rest of the house is said from 50 Wh, a moment’s threshold', () => {
    const card = document.createElement('fluvy-energy-flow-card') as unknown as {
      consumers(house: number | null, period: 'day' | null): readonly { key: string }[];
      consumerList(): unknown[];
      periodValue(): number;
      liveValue(): number;
      entity(): EntityView;
      nameFor(): string;
    };
    card.consumerList = () => [{ entity: 'sensor.a', name: 'A' }];
    card.entity = () => ({ name: 'A' }) as EntityView;
    card.nameFor = () => 'A';
    card.periodValue = () => 14_960;
    card.liveValue = () => 14_960;
    expect(card.consumers(15_000, 'day').map((c) => c.key)).toEqual(['consumer-0']);
    expect(card.consumers(15_010, 'day').map((c) => c.key)).toEqual(['consumer-0', 'rest']);
    expect(card.consumers(15_000, null).map((c) => c.key)).toEqual(['consumer-0', 'rest']);
  });
});
