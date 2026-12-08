import { resolveEntity, type HomeAssistant } from '@fluvy/core';
import { describe, expect, it } from 'vitest';
import { sankeyHeight } from '../energy-family.js';
import { allocatePeriod } from '../energy-model/period.js';
import type { PrefSource } from '../energy-model/prefs.js';
import {
  APART,
  BAR,
  GAP,
  layoutSankey,
  packLabels,
  RIBBONS,
  RIBBONS_LEAST,
  scaleOf,
  TIER,
  WORDS_GAP,
  type LaidNode,
  type SankeyLayout,
} from './layout.js';
import { crossingsOf, houseKids, idNamed, sankeyModel, ZERO, type DeviceInput } from './model.js';

/** The flow sheet's day, in four buckets: 4.1 in, 1.3 out, 11.2 of sun, 2.4 discharged, 3.0 charged. */
const SOURCES: PrefSource[] = [
  { kind: 'grid', measure: null, energyIn: ['grid_in'], energyOut: ['grid_out'] },
  { kind: 'solar', measure: null, energyIn: ['solar'], energyOut: [] },
  { kind: 'battery', measure: null, energyIn: ['battery_out'], energyOut: ['battery_in'] },
];
const rows = (values: readonly number[]) => values.map((change, i) => ({ start: i, change }));
const day = allocatePeriod(
  {
    grid_in: rows([2.0, 0.3, 0, 1.8]),
    grid_out: rows([0, 0.4, 0.9, 0]),
    solar: rows([0, 4.0, 7.2, 0]),
    battery_out: rows([1.4, 0, 0, 1.0]),
    battery_in: rows([0, 1.6, 1.4, 0]),
  },
  SOURCES,
);
const DEVICES: DeviceInput[] = [
  { index: 0, id: 'heat_pump', value: 5.1 },
  { index: 1, id: 'car', value: 3.8 },
  { index: 2, id: 'kitchen', value: 2.1 },
  { index: 3, id: 'oven', value: 1.1, parent: 'kitchen' },
];
const close = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9;

describe('the sankey’s model: the Energy dashboard’s figures, rows that do not cross', () => {
  const model = sankeyModel(day.totals, day.allocation, DEVICES, 4);

  it('reads each source’s meter, the house’s use and the allocation between them', () => {
    expect(model.sources.map((n) => [n.key, +n.value.toFixed(2)])).toEqual([
      ['grid', 4.1],
      ['battery', 2.4],
      ['solar', 11.2],
    ]);
    expect(model.targets.map((n) => [n.key, +n.value.toFixed(2)])).toEqual([
      ['house', 13.4],
      ['charged', 3.0],
      ['exported', 1.3],
    ]);
    expect(model.links.map((l) => `${l.from}→${l.to} ${l.value.toFixed(1)}`)).toEqual([
      'grid→house 4.1',
      'battery→house 2.4',
      'solar→house 6.9',
      'solar→charged 3.0',
      'solar→exported 1.3',
    ]);
    expect(model.total).toBeCloseTo(17.7, 10);
    expect(model.crossings).toBe(0);
  });

  it('draws the top-level devices largest first, then what they leave unmeasured, dashed', () => {
    expect(model.kids.map((n) => [n.key, +n.value.toFixed(2), n.dashed ?? false])).toEqual([
      ['device:0', 5.1, false],
      ['device:1', 3.8, false],
      ['device:2', 2.1, false],
      ['unmeasured', 2.4, true],
    ]);
  });

  it('leaves a figure of 0 out: no battery, no battery bar, no charge', () => {
    const t = { solar: 5, fromGrid: 2, toGrid: 1, fromBattery: 0, toBattery: 0 };
    const m = sankeyModel(
      t,
      {
        ...day.allocation,
        usedBattery: 0,
        gridToBattery: 0,
        batteryToGrid: 0,
        solarToBattery: 0,
        usedSolar: 4,
        usedGrid: 2,
        solarToGrid: 1,
      },
      [],
      4,
    );
    expect(m.sources.map((n) => n.key)).toEqual(['grid', 'solar']);
    expect(m.targets.map((n) => n.key)).toEqual(['house', 'exported']);
    expect(m.kids).toEqual([]);
    expect(m.sources.every((n) => n.value >= ZERO)).toBe(true);
  });

  it('reorders the rows when the grid charges the battery: the fewest crossings, one here, and none is possible', () => {
    const night = allocatePeriod(
      {
        grid_in: rows([6.0, 0.2, 0, 0.5]),
        grid_out: rows([0, 0, 2.0, 0]),
        solar: rows([0, 3.0, 6.0, 0]),
        battery_out: rows([0, 0, 0, 3.0]),
        battery_in: rows([4.0, 0.5, 1.5, 0]),
      },
      SOURCES,
    );
    const m = sankeyModel(night.totals, night.allocation, [], 4);
    expect(m.links.some((l) => l.from === 'grid' && l.to === 'charged')).toBe(true);
    // Grid · Battery · Solar would cross twice; the battery first leaves one (the grid and the sun both feed
    // the house and the battery: no order can avoid it)
    expect(
      crossingsOf(['grid', 'battery', 'solar'], ['house', 'charged', 'exported'], m.links).count,
    ).toBe(2);
    expect(m.sources.map((n) => n.key)).toEqual(['battery', 'grid', 'solar']);
    expect(m.targets.map((n) => n.key)).toEqual(['house', 'charged', 'exported']);
    expect(m.crossings).toBe(1);
  });
});

describe('the house’s devices', () => {
  it('past the cap, the smallest — two at least, as Home Assistant groups them — join “other devices”', () => {
    const many: DeviceInput[] = [
      { index: 0, id: 'a', value: 5 },
      { index: 1, id: 'b', value: 4 },
      { index: 2, id: 'c', value: 3 },
      { index: 3, id: 'd', value: 1 },
      { index: 4, id: 'e', value: 0.5 },
    ];
    expect(houseKids(20, many, 3).map((n) => [n.key, n.value])).toEqual([
      ['device:0', 5],
      ['device:1', 4],
      ['device:2', 3],
      ['other', 1.5],
      ['unmeasured', 6.5],
    ]);
    // one over the cap still groups two: a lone "other" would be a device by another name
    expect(houseKids(20, many.slice(0, 4), 3).map((n) => n.key)).toEqual([
      'device:0',
      'device:1',
      'other',
      'unmeasured',
    ]);
  });

  it('a device inside another is in its figure; one with no statistics or 0 is left out', () => {
    const kids = houseKids(
      10,
      [
        { index: 0, id: 'kitchen', value: 3 },
        { index: 1, id: 'oven', value: 2, parent: 'kitchen' },
        { index: 2, id: 'gone', value: null },
        { index: 3, id: 'idle', value: 0 },
        // a parent that is not listed: the device is the house's own
        { index: 4, id: 'lamp', value: 1, parent: 'nowhere' },
      ],
      4,
    );
    expect(kids.map((n) => [n.key, n.value])).toEqual([
      ['device:0', 3],
      ['device:4', 1],
      ['unmeasured', 6],
    ]);
  });

  it('devices that read more than the house leave nothing unmeasured; none at all, no row', () => {
    expect(houseKids(2, [{ index: 0, id: 'a', value: 3 }], 4).map((n) => n.key)).toEqual([
      'device:0',
    ]);
    expect(houseKids(5, [], 4)).toEqual([]);
    expect(houseKids(5, [{ index: 0, id: 'a', value: null }], 4)).toEqual([]);
  });
});

describe('the sankey’s geometry', () => {
  const model = sankeyModel(day.totals, day.allocation, DEVICES, 4);
  /** The approved figure's words, as the card's ruler measures them at 320. */
  const WORDS: Record<string, number> = {
    grid: 56,
    battery: 76,
    solar: 76,
    house: 64,
    charged: 72,
    exported: 76,
    'device:0': 80,
    'device:1': 56,
    'device:2': 64,
    unmeasured: 100,
  };
  const g = layoutSankey(model, 320, (key) => WORDS[key] ?? 60);

  it('one px-per-kWh scale for every bar and ribbon, the widest row filling the column', () => {
    const rows = [g.top, g.mid, g.kids];
    for (const row of rows)
      for (const n of row) expect(close(n.w, n.value * g.scale), n.key).toBe(true);
    // 17.7 kWh and two gaps fill 320
    expect(g.scale).toBeCloseTo((320 - 2 * GAP) / 17.7, 10);
    for (const row of rows) {
      const last = row[row.length - 1] as LaidNode;
      expect(last.x + last.w).toBeLessThanOrEqual(320 + 1e-9);
      row
        .slice(1)
        .forEach((n, i) =>
          expect(n.x - ((row[i] as LaidNode).x + (row[i] as LaidNode).w)).toBeCloseTo(GAP, 9),
        );
    }
    expect(scaleOf(model, 320)).toBe(g.scale);
  });

  it('the approved bands: a tier of source words, ribbons of 88, the house’s leaving under its words', () => {
    expect(g.y0).toBe(TIER + 8);
    expect(g.y1).toBe(g.y0 + BAR + RIBBONS);
    // the targets' words take two tiers (Exported under Charged), the devices' two (Not measured under)
    expect(g.y2).toBe(g.y1 + BAR + 8 + 2 * TIER + 12 + RIBBONS);
    expect(g.height).toBe(416);
    expect(g.stem).not.toBeNull();
    const house = g.mid.find((n) => n.key === 'house') as LaidNode;
    expect(g.stem?.w).toBeCloseTo(house.w, 9);
  });

  it('a card that names the devices in a legend asks for no words over their bars', () => {
    const legend = layoutSankey(model, 320, (key) => WORDS[key] ?? 60, { legend: true });
    const kidKeys = new Set(g.kids.map((n) => n.key));
    expect(legend.kids).toHaveLength(g.kids.length);
    expect(legend.labels.some((l) => kidKeys.has(l.key))).toBe(false);
    // the bars of the devices, the 8 px under them, and no tier of words there: the approved drawing's 344
    expect(legend.height).toBe(g.y2 + BAR + WORDS_GAP);
    expect(legend.height).toBe(344);
    expect(g.height - legend.height).toBeGreaterThan(0);
  });

  it('half a section stands as tall as a full column: its ribbons give their room to its words’ further tiers', () => {
    const full = layoutSankey(model, 320, (key) => WORDS[key] ?? 60, { legend: true });
    const narrow = layoutSankey(model, 112, (key) => WORDS[key] ?? 60, { legend: true });
    // at 112 the words take more tiers than at 320: the drawing would be taller
    expect(narrow.height).toBeGreaterThan(full.height);
    const held = layoutSankey(model, 112, (key) => WORDS[key] ?? 60, {
      legend: true,
      height: full.height,
    });
    expect(held.height).toBeCloseTo(full.height, 9);
    // both bands of ribbons alike, shorter than 88 and no shorter than 24
    const band = held.y1 - held.y0 - BAR;
    expect(band).toBeLessThan(RIBBONS);
    expect(band).toBeGreaterThanOrEqual(RIBBONS_LEAST);
    // a height no tier asks for leaves the ribbons their 88: nothing grows
    expect(
      layoutSankey(model, 320, (key) => WORDS[key] ?? 60, { legend: true, height: 1000 }).height,
    ).toBe(full.height);
    // words that leave the ribbons less than 24 a band keep their 24, and the drawing grows past the height asked
    const tight = layoutSankey(model, 112, (key) => WORDS[key] ?? 60, {
      legend: true,
      height: 200,
    });
    expect(tight.y1 - tight.y0 - BAR).toBe(RIBBONS_LEAST);
  });

  it('the card declares its drawing and its legend from its config alone, in the rows its names take at 320', () => {
    // the head (100) and the chips (60), the drawing (344); the legend 12 under it, 40 a row and 12 between rows.
    // "Not measured" holds no quarter of 320: a few of the Energy dashboard's devices and it, four items, two a row
    const legend = (rows: number): number => 12 + rows * 40 + (rows - 1) * 12;
    expect(sankeyHeight({ type: 'x' })).toBe(100 + 60 + 344 + legend(2));
    expect(sankeyHeight({ type: 'x', show_period: false, max_devices: 8 })).toBe(
      100 + 344 + legend(2),
    );
    expect(sankeyHeight({ type: 'x', show_period: false, max_devices: 1 })).toBe(
      100 + 344 + legend(1),
    );
    // one of its own and the rest of the house: one row; two and the rest, three, one a line (the legend's fold)
    expect(sankeyHeight({ type: 'x', show_period: false, devices: ['sensor.boiler_energy'] })).toBe(
      100 + 344 + legend(1),
    );
    expect(sankeyHeight({ type: 'x', show_period: false, devices: ['sensor.a', 'sensor.b'] })).toBe(
      100 + 344 + legend(3),
    );
    // the oven is in the kitchen's figure; past three, the smallest two are "Other devices": five items
    const own = {
      type: 'x',
      show_period: false,
      max_devices: 3,
      devices: [
        { entity: 'sensor.heat_pump_energy', name: 'Heat pump' },
        'sensor.car_energy',
        'sensor.kitchen_energy',
        { entity: 'sensor.oven_energy', parent: 'sensor.kitchen_energy' },
        'sensor.washer_energy',
        'sensor.fridge_energy',
      ],
    };
    expect(sankeyHeight(own)).toBe(100 + 344 + legend(3));
  });

  it('packs each row’s words on the 4 grid, 16 apart, inside the column: at the bar’s start, else its end', () => {
    const at = (key: string) => g.labels.find((l) => l.key === key);
    expect(at('grid')).toMatchObject({ x: 0, tier: 0, end: false });
    expect(at('solar')?.end).toBe(true);
    expect((at('solar')?.x ?? 0) + (at('solar')?.w ?? 0)).toBe(320);
    expect(at('exported')?.tier).toBe(1);
    expect(at('unmeasured')?.tier).toBe(1);
    for (const l of g.labels) {
      expect(l.x % 4, l.key).toBe(0);
      expect(l.y % 4, l.key).toBe(0);
      expect(l.x).toBeGreaterThanOrEqual(0);
      expect(l.x + l.w).toBeLessThanOrEqual(320);
    }
    for (const a of g.labels)
      for (const b of g.labels)
        if (a !== b && a.y === b.y && a.x < b.x)
          expect(b.x - (a.x + a.w)).toBeGreaterThanOrEqual(APART);
  });

  it('every ribbon starts and ends inside its bars; a device’s leaves the house’s stem', () => {
    expect(g.ribbons.map((r) => r.key)).toEqual([
      'grid-house',
      'battery-house',
      'solar-house',
      'solar-charged',
      'solar-exported',
      'house-device:0',
      'house-device:1',
      'house-device:2',
      'house-unmeasured',
    ]);
    const ink = Object.fromEntries(g.ribbons.map((r) => [r.key, r.ink]));
    expect(ink['solar-exported']).toBe('solar');
    expect(ink['house-device:0']).toBe('home');
  });

  it('a column too narrow for a word puts it on another tier, against the column’s end at worst', () => {
    const row: LaidNode[] = [
      { key: 'a', value: 1, ink: 'home', x: 0, w: 40 },
      { key: 'b', value: 1, ink: 'home', x: 48, w: 40 },
      { key: 'c', value: 1, ink: 'home', x: 96, w: 4 },
    ];
    const packed = packLabels(row, () => 90, 100);
    expect(packed.map((p) => p.tier)).toEqual([0, 1, 2]);
    // the last one's bar is at the column's end: its words end there too, right-aligned
    expect(packed[2]).toMatchObject({ end: true });
    expect((packed[2]?.x ?? 0) + (packed[2]?.w ?? 0)).toBeLessThanOrEqual(100);
    // a word wider than the column is the column, read from its start
    expect(
      packLabels([{ key: 'x', value: 1, ink: 'home', x: 30, w: 10 }], () => 400, 100)[0],
    ).toMatchObject({
      x: 0,
      w: 100,
      end: false,
    });
  });

  it('half a column keeps its words in two columns, the start and the end, in their bars’ order', () => {
    // four narrow bars across 132: at their starts the words would stand in four columns; here two a tier
    const row: LaidNode[] = [
      { key: 'a', value: 1, ink: 'home', x: 0, w: 28 },
      { key: 'b', value: 1, ink: 'home', x: 36, w: 28 },
      { key: 'c', value: 1, ink: 'home', x: 72, w: 28 },
      { key: 'd', value: 1, ink: 'home', x: 108, w: 24 },
    ];
    // a tier's first at the start, its second at the end, read left to right and down (#190)
    const packed = packLabels(row, () => 50, 132);
    expect(packed.map((p) => [p.x, p.end, p.tier])).toEqual([
      [0, false, 0],
      [80, true, 0],
      [0, false, 1],
      [80, true, 1],
    ]);
    // a word alone on its tier stands at the end where its bar is in the right half
    expect(packLabels(row.slice(1, 3), () => 90, 132).map((p) => [p.x, p.w, p.end])).toEqual([
      [0, 90, false],
      [40, 92, true],
    ]);
    // a column from 200 up keeps the words at their bars (the last one at its bar's end, the column's)
    const wide = packLabels(
      row.map((n) => ({ ...n, x: n.x * 2, w: n.w * 2 })),
      () => 50,
      264,
    );
    expect(wide.map((p) => p.x)).toEqual([0, 72, 144, 212]);
  });
});

describe('the words in their bars’ order, leaning to their bars (#190)', () => {
  const model = sankeyModel(day.totals, day.allocation, DEVICES, 4);
  /** The playground's words, as the card's ruler measures them. */
  const WORDS: Record<string, number> = {
    grid: 55,
    battery: 59,
    solar: 66,
    house: 65,
    charged: 61,
    exported: 67,
    'device:0': 72,
    'device:1': 55,
    'device:2': 56,
    other: 100,
    unmeasured: 99,
  };
  const measure = (key: string): number => WORDS[key] ?? 60;
  /** Each row's words: its keys a tier, in their order. */
  const tiers = (g: SankeyLayout, row: readonly LaidNode[]): string[][] => {
    const keys = new Set(row.map((n) => n.key));
    const own = g.labels.filter((l) => keys.has(l.key));
    return [...new Set(own.map((l) => l.y))]
      .sort((a, b) => a - b)
      .map((y) =>
        own
          .filter((l) => l.y === y)
          .sort((a, b) => a.x - b.x)
          .map((l) => l.key),
      );
  };
  /** Never out of order: down the rows' tiers (the sources' read up, from their bars) and across each tier. */
  const inOrder = (g: SankeyLayout): void => {
    for (const [row, up] of [
      [g.top, true],
      [g.mid, false],
      [g.kids, false],
    ] as const) {
      const read = tiers(g, row);
      expect((up ? read.reverse() : read).flat(), row.map((n) => n.key).join()).toEqual(
        row.map((n) => n.key),
      );
    }
  };

  it('a phone’s column (272) reads Heat pump · Car · Kitchen, where Car stood right of Kitchen', () => {
    const g = layoutSankey(model, 272, measure);
    inOrder(g);
    expect(tiers(g, g.top)).toEqual([['grid', 'battery', 'solar']]);
    expect(tiers(g, g.mid)).toEqual([['house', 'charged'], ['exported']]);
    expect(tiers(g, g.kids)).toEqual([['device:0', 'device:1', 'device:2'], ['unmeasured']]);
    // the height it had: the same tiers
    expect(g.height).toBe(416);
  });

  it('the reporter’s five words under the house: each under its bar, in order, never at the column’s end', () => {
    const rooms = sankeyModel(
      day.totals,
      day.allocation,
      [
        { index: 0, id: 'boiler', value: 4.2 },
        { index: 1, id: 'north', value: 2.6 },
        { index: 2, id: 'studio', value: 1.9 },
        { index: 3, id: 'south', value: 1.4 },
      ],
      4,
    );
    const words = (key: string): number =>
      ({ 'device:0': 54, 'device:1': 86, 'device:2': 55, 'device:3': 86, unmeasured: 100 })[key] ??
      measure(key);
    /** The devices' tiers at a column, each word with 8 of its bar under it. */
    const at = (width: number): string[][] => {
      const g = layoutSankey(rooms, width, words);
      inOrder(g);
      for (const l of g.labels.filter((label) => label.key.startsWith('device:'))) {
        const bar = g.kids.find((n) => n.key === l.key) as LaidNode;
        if (width >= 200)
          expect(
            Math.min(l.x + l.w, bar.x + bar.w) - Math.max(l.x, bar.x),
            l.key,
          ).toBeGreaterThanOrEqual(8);
      }
      return tiers(g, g.kids);
    };
    // 1.20 drew North room at the column's end, right of Studio, and three tiers read as a pile; here Studio stands
    // right-aligned to its bar and South room beside it
    expect(at(272)).toEqual([['device:0', 'device:1'], ['device:2', 'device:3'], ['unmeasured']]);
    const g = layoutSankey(rooms, 272, words);
    expect(g.labels.find((l) => l.key === 'device:2')).toMatchObject({ x: 76, end: true });
    // at 125 % Boiler and North room cannot share a tier: North room must start by 68 (8 before its bar's end at 78.7,
    // on the grid) and after Boiler by 72 (56 and 16); North room and Studio neither (Studio by 96, after North room by
    // 104): four tiers, the fewest the rule allows
    expect(at(200)).toEqual([['device:0'], ['device:1'], ['device:2', 'device:3'], ['unmeasured']]);
    // at 150 % no two neighbours fit 152 side by side, 16 apart (56 + 16 + 86, 88 + 16 + 55, 56 + 16 + 86, 88 + 16 + 100)
    expect(at(152)).toEqual([
      ['device:0'],
      ['device:1'],
      ['device:2'],
      ['device:3'],
      ['unmeasured'],
    ]);
  });

  it('125 % (200) and 150 % (152) take the fewest tiers that keep each word over its bar', () => {
    const at200 = layoutSankey(model, 200, measure);
    inOrder(at200);
    // Battery stands over its own bar, a tier above Grid's, where it stood at the column's end over the sun's
    expect(tiers(at200, at200.top)).toEqual([['battery', 'solar'], ['grid']]);
    expect(tiers(at200, at200.mid)).toEqual([['house', 'charged'], ['exported']]);
    expect(tiers(at200, at200.kids)).toEqual([
      ['device:0', 'device:1'],
      ['device:2'],
      ['unmeasured'],
    ]);
    const at152 = layoutSankey(model, 152, measure);
    inOrder(at152);
    expect(tiers(at152, at152.kids)).toEqual([
      ['device:0', 'device:1'],
      ['device:2'],
      ['unmeasured'],
    ]);
    // half a column: two columns of words, the start and the end
    for (const l of at152.labels) expect(l.x === 0 || l.x + l.w === 152, l.key).toBe(true);
  });

  it('keeps every column’s words in order, inside it, on the 4 grid, 16 apart, each over its bar', () => {
    for (let width = 120; width <= 480; width += 4) {
      const g = layoutSankey(model, width, measure);
      inOrder(g);
      for (const row of [g.top, g.mid, g.kids]) {
        const own = g.labels.filter((l) => row.some((n) => n.key === l.key));
        for (const l of own) {
          expect(l.x % 4, `${width} ${l.key}`).toBe(0);
          expect(l.x >= 0 && l.x + l.w <= width, `${width} ${l.key}`).toBe(true);
          const mates = own.filter((m) => m.y === l.y);
          const next = mates.find((m) => m.x > l.x);
          if (next) expect(next.x - (l.x + l.w), `${width} ${l.key}`).toBeGreaterThanOrEqual(APART);
          // from half a section up, a word that shares its tier stands over its own bar
          const bar = row.find((n) => n.key === l.key) as LaidNode;
          if (width >= 200 && mates.length > 1)
            expect(
              Math.min(l.x + l.w, bar.x + bar.w) - Math.max(l.x, bar.x),
              `${width} ${l.key}`,
            ).toBeGreaterThanOrEqual(Math.min(8, bar.w / 2) - 3);
        }
      }
    }
  });

  it('a desktop column that reads in one tier keeps it, word for word', () => {
    // the sources at 320: Grid and Battery at their bars' starts, Solar at its end, as 1.20 drew them
    const g = layoutSankey(model, 320, measure);
    expect(g.labels.filter((l) => l.tier === 0 && g.top.some((n) => n.key === l.key))).toEqual([
      { key: 'grid', x: 0, w: 55, tier: 0, end: false, y: 0 },
      { key: 'battery', x: 76, w: 59, tier: 0, end: false, y: 0 },
      { key: 'solar', x: 252, w: 68, tier: 0, end: true, y: 0 },
    ]);
  });

  it('a long word (Russian “Другие устройства”) takes a tier of its own at the column’s end, uncut', () => {
    const five = sankeyModel(
      day.totals,
      day.allocation,
      [...DEVICES, { index: 4, id: 'washer', value: 0.9 }, { index: 5, id: 'fridge', value: 0.4 }],
      3,
    );
    const ru = (key: string): number =>
      ({ other: 140, unmeasured: 92, charged: 76, exported: 56 })[key] ?? measure(key);
    const g = layoutSankey(five, 200, ru);
    inOrder(g);
    expect(tiers(g, g.kids)).toEqual([
      ['device:0', 'device:1'],
      ['device:2'],
      ['other'],
      ['unmeasured'],
    ]);
    const other = g.labels.find((l) => l.key === 'other');
    expect(other).toMatchObject({ x: 60, w: 140, end: true });
  });
});

describe('a device away from the house (A7, the owner’s rule)', () => {
  const house = (states: Record<string, unknown>, entities: Record<string, unknown> = {}) =>
    ({ states, entities }) as unknown as HomeAssistant;
  const meter = (name: string) => ({
    entity_id: 'sensor.sk_heat_pump_energy',
    state: '5.1',
    attributes: { friendly_name: name, unit_of_measurement: 'kWh' },
  });

  it('keeps the room of the name it had: the friendly name this page read, or the registry’s', () => {
    // read while it was there, then gone from the house: its name is still its own, measured as it was (the labels
    // keep their tiers: 692 at 211, not 656 with "Heat p…" and the words packed a tier shorter)
    resolveEntity(
      house({ 'sensor.sk_heat_pump_energy': meter('Heat pump energy') }),
      'sensor.sk_heat_pump_energy',
    );
    const away = house({});
    expect(idNamed(away, resolveEntity(away, 'sensor.sk_heat_pump_energy'), undefined)).toBe(false);
    const registered = house({}, { 'sensor.sk_dryer_energy': { name: 'Dryer' } });
    expect(
      idNamed(registered, resolveEntity(registered, 'sensor.sk_dryer_energy'), undefined),
    ).toBe(false);
  });

  it('takes only its figure’s room where its name is only its id’s, and never with a name of its own', () => {
    const away = house({});
    expect(idNamed(away, resolveEntity(away, 'sensor.sk_never_seen_energy'), undefined)).toBe(true);
    expect(idNamed(away, resolveEntity(away, 'sensor.sk_never_seen_energy'), 'Sauna')).toBe(false);
    const here = house({ 'sensor.sk_oven_energy': meter('Oven') });
    expect(idNamed(here, resolveEntity(here, 'sensor.sk_oven_energy'), undefined)).toBe(false);
  });
});
