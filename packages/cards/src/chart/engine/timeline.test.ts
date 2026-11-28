// @vitest-environment happy-dom
import { CHART_DEFAULTS, type HomeAssistant, type PointEvery } from '@fluvy/core';
import { render } from 'lit';
import { describe, expect, it } from 'vitest';

import { drawChart } from './draw.js';
import { resolveStyle } from './presets.js';
import {
  everyWord,
  grainOf,
  layBuckets,
  layLine,
  leastGap,
  midnightOf,
  readBucket,
  readLine,
  stepOf,
  strokeFor,
  timeLine,
  windowWord,
  type Timed,
} from './timeline.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** The house's clock: Madrid, as the server keeps it (the page's own zone does not matter). */
const hass = {
  language: 'en',
  config: { time_zone: 'Europe/Madrid' },
  locale: { language: 'en', time_zone: 'server' },
} as unknown as HomeAssistant;
/** 17 September 2026 at midnight in Madrid (UTC+2). */
const MIDNIGHT = Date.UTC(2026, 8, 16, 22);
const at = (h: number, m = 0): number => MIDNIGHT + h * HOUR + m * MINUTE;

/** A cloudy day's five-minute means (kW), each at its bucket's start: 2.61 at 12:00 between two dips. */
const CLOUDY: Timed[] = Array.from({ length: 288 }, (_unused, i) => ({
  t: MIDNIGHT + i * 5 * MINUTE,
  v:
    i === 144
      ? 2.61
      : i === 143 || i === 145
        ? 0.9
        : Math.max(0, Math.sin(((i - 84) / 120) * Math.PI)) * 2,
}));

const style = (line: number, every: PointEvery = 'auto', glow: 'none' | 'blur' = 'none') => ({
  line,
  every,
  glow: { kind: glow, offset: 5, opacity: 0.35 },
});

describe('how far apart a line’s points stand', () => {
  it('automatic: the finest round step that keeps them apart by what the stroke needs', () => {
    expect(leastGap(1.5)).toBe(4);
    expect(leastGap(2.5)).toBe(5);
    expect(leastGap(2.5, true)).toBe(6);
    const step = (hours: number, width: number): number =>
      stepOf('auto', hours * HOUR, width, leastGap(2.5)) / MINUTE;
    expect(step(4, 320)).toBe(5);
    expect(step(12, 320)).toBe(15);
    expect(step(24, 320)).toBe(30);
    expect(step(48, 320)).toBe(60);
    expect(step(168, 320)).toBe(180);
    expect(step(12, 112)).toBe(60);
    expect(step(12, 1360)).toBe(5);
  });

  it('asked: as asked down to a pixel apart, then the next round one that holds, a whole number of it', () => {
    const step = (every: PointEvery, hours: number, width: number, finest?: number): number =>
      stepOf(every, hours * HOUR, width, leastGap(2.5), finest) / MINUTE;
    expect(step('30m', 24, 320)).toBe(30);
    expect(step('5m', 24, 320)).toBe(5);
    expect(step('1h', 4, 1360)).toBe(60);
    // a week of five minutes is six to a pixel: the hour holds, and is twelve of them
    expect(step('5m', 168, 320)).toBe(60);
    expect(step('15m', 168, 1360)).toBe(15);
    expect(step('15m', 168, 320)).toBe(60);
    // never finer than the readings: an hour's statistics are drawn by the hour
    expect(step('5m', 24, 1360, HOUR)).toBe(60);
    expect(step('auto', 4, 1360, 5 * MINUTE)).toBe(5);
  });

  it('draws a line asked closer than its stroke reads thinner, down to a hairline', () => {
    expect(strokeFor(2.5, 6.67)).toBe(2.5);
    expect(strokeFor(2.5, 4.44)).toBeCloseTo(1.94);
    expect(strokeFor(2.5, 1.11)).toBe(1);
    expect(strokeFor(1.5, 20)).toBe(1.5);
  });

  it('never crowds a line: at every width, window and stroke, its points stand at least what its stroke needs apart', () => {
    for (const width of [112, 171, 280, 1360])
      for (const hours of [4, 12, 24, 48, 168])
        for (const [line, glow] of [
          [1.5, 'none'],
          [2.5, 'none'],
          [3, 'none'],
          [2.5, 'blur'],
        ] as const) {
          const end = at(18);
          const laid = timeLine({
            readings: CLOUDY.map((r) => ({ t: r.t - 7 * 24 * HOUR, v: r.v })).concat(CLOUDY),
            start: end - hours * HOUR,
            end,
            width,
            style: style(line, 'auto', glow),
            hass,
          });
          const xs = laid.at.map((f) => f * width);
          // the points between the window's two ends: no two closer than the stroke needs, none more than a width holds
          const inner = xs.slice(1, -1);
          const gaps = inner.slice(1).map((x, i) => x - (inner[i] as number));
          const label = `${width} px, ${hours} h, ${line} px ${glow}`;
          expect(Math.min(...gaps), label).toBeGreaterThanOrEqual(
            leastGap(line, glow === 'blur') - 1e-9,
          );
          expect(inner.length, label).toBeLessThanOrEqual(
            width / leastGap(line, glow === 'blur') + 1,
          );
          expect(laid.style.line, label).toBe(line);
        }
  });
});

describe('a line through a window', () => {
  it('stands its points on the house’s round times, and one on each of the window’s ends', () => {
    const laid = layLine(
      CLOUDY,
      { start: at(9, 47), end: at(21, 47) },
      30 * MINUTE,
      MIDNIGHT,
      'mean',
    );
    const times = laid.at.map((f) => at(9, 47) + f * 12 * HOUR);
    expect(times[0]).toBe(at(9, 47));
    expect(times[1]).toBe(at(10));
    expect(times[2]).toBe(at(10, 30));
    expect(times.at(-2)).toBe(at(21, 30));
    expect(times.at(-1)).toBe(at(21, 47));
    expect(laid.values).toHaveLength(26);
  });

  it('automatic: each point the mean of the readings within half a step of its time', () => {
    const readings = [
      { t: at(11), v: 0 },
      { t: at(12), v: 10 },
      { t: at(13), v: 0 },
    ];
    const laid = layLine(readings, { start: at(11), end: at(13) }, 30 * MINUTE, MIDNIGHT, 'mean');
    // 11:45 → 12:15: a quarter of nothing, a quarter of ten
    expect(laid.values[laid.at.findIndex((f) => f === 0.5)]).toBe(5);
    expect(laid.values[laid.at.findIndex((f) => f === 0.75)]).toBe(10);
  });

  it('asked: each point Home Assistant’s reading at its time — 12:00 is the bucket from 12:00', () => {
    const laid = layLine(CLOUDY, { start: at(0), end: at(23, 55) }, 30 * MINUTE, MIDNIGHT, 'last');
    const noon = laid.at.findIndex((f) => Math.abs(f * (at(23, 55) - at(0)) - 12 * HOUR) < 1);
    expect(laid.values[noon]).toBe(2.61);
    expect(laid.values).toHaveLength(49);
  });

  it('starts where its readings do: nothing is drawn before the first', () => {
    const laid = layLine(
      [{ t: at(12), v: 4 }],
      { start: at(10), end: at(14) },
      HOUR,
      MIDNIGHT,
      'mean',
    );
    expect(laid.values).toEqual([null, null, 4, 4, 4]);
  });
});

describe('a gap in the recorder', () => {
  // five-minute means with nothing between 11:15 and 11:45, then 11:45 and 11:50
  const buckets = [
    ...Array.from({ length: 16 }, (_unused, i) => ({ t: at(10) + i * 5 * MINUTE, v: 2 })),
    { t: at(11, 45), v: 4 },
    { t: at(11, 50), v: 4 },
  ];
  const window = { start: at(10), end: at(12, 10) };

  it('breaks the line, as Home Assistant’s does, drawn automatically or every step', () => {
    for (const rule of ['mean', 'last'] as const) {
      const laid = layLine(buckets, window, 5 * MINUTE, MIDNIGHT, rule, 5 * MINUTE);
      const value = (minutes: number): number | null | undefined =>
        laid.values[laid.at.findIndex((a) => Math.abs(a - minutes / 130) < 1e-9)];
      expect(value(70), rule).toBe(2); // 11:10, the last before the gap
      expect(value(95), rule).toBeNull(); // 11:35: nothing recorded
      expect(value(105), rule).toBe(4); // 11:45, back
    }
  });

  it('keeps the stretch after the last reading: those buckets are not compiled yet', () => {
    const laid = layLine(buckets, window, 5 * MINUTE, MIDNIGHT, 'last', 5 * MINUTE);
    expect(laid.values[laid.values.length - 1]).toBe(4); // 12:10
  });

  it('says nothing where it is pointed at inside the gap, and joins readings without a bucket', () => {
    expect(readLine(buckets, window, 95 / 130, 5 * MINUTE, MIDNIGHT, 5 * MINUTE)).toBeNull();
    expect(readLine(buckets, window, 105 / 130, 5 * MINUTE, MIDNIGHT, 5 * MINUTE)?.v).toBe(4);
    // a sensor's own history has no buckets: its reading holds until the next
    const held = layLine(buckets, window, 5 * MINUTE, MIDNIGHT, 'last');
    expect(held.values.every((v) => v !== null)).toBe(true);
  });
});

describe('a sensor that was unavailable (#228)', () => {
  // 20 from 10:00, unavailable from 11:00 (its reading's end), 22 from 12:00, unavailable again from 13:00 on
  const readings: Timed[] = [
    { t: at(10), v: 20, end: at(11) },
    { t: at(12), v: 22, end: at(13) },
  ];
  const window = { start: at(10), end: at(14) };
  const value = (laid: { values: (number | null)[]; at: number[] }, hours: number) =>
    laid.values[laid.at.findIndex((f) => Math.abs(f * 4 * HOUR - hours * HOUR) < 1)];

  it('breaks its line where it said no number, never carrying the last one across', () => {
    for (const rule of ['mean', 'last'] as const) {
      const laid = layLine(readings, window, 30 * MINUTE, MIDNIGHT, rule);
      expect(value(laid, 0.5), rule).toBe(20); // 10:30
      expect(value(laid, 1.5), rule).toBeNull(); // 11:30, unavailable
      expect(value(laid, 2.5), rule).toBe(22); // 12:30
      expect(value(laid, 3.5), rule).toBeNull(); // 13:30, unavailable to now
    }
    expect(readLine(readings, window, 1.5 / 4, MINUTE, MIDNIGHT)).toBeNull();
    expect(readLine(readings, window, 2.5 / 4, MINUTE, MIDNIGHT)?.v).toBe(22);
  });

  it('averages a point on the edge of the gap over what it held alone', () => {
    // 10:45 → 11:15 by the hour's half: a quarter of 20 and a quarter of nothing reads 20, never 10
    const laid = layLine(readings, window, HOUR, MIDNIGHT, 'mean');
    expect(value(laid, 1)).toBeNull(); // 11:00 itself is in the gap
    const edge = layLine(readings, { start: at(10), end: at(11, 15) }, HOUR, MIDNIGHT, 'mean');
    expect(edge.values.at(-1)).toBeNull();
    expect(edge.values[0]).toBe(20);
  });
});

describe('a line’s points by the series’ stat (#228)', () => {
  // a switch charted as 0 and 100: on 10:00–10:10, off, on 10:40–11:00, then off
  const switched: Timed[] = [
    { t: at(10), v: 100 },
    { t: at(10, 10), v: 0 },
    { t: at(10, 40), v: 100 },
    { t: at(11), v: 0 },
  ];
  const window = { start: at(9, 30), end: at(11, 30) };
  const laid = (rule: 'mean' | 'min' | 'max' | 'last') =>
    layLine(switched, window, 30 * MINUTE, MIDNIGHT, rule).values;

  it('the mean reads between: 10:00 is on for 10 of the 15 minutes known around it, 67', () => {
    expect(laid('mean')[1]).toBeCloseTo(200 / 3, 6);
    expect(laid('mean').some((v) => v !== null && v > 0 && v < 100)).toBe(true);
  });

  it('the highest, the lowest and the last read only what it said: 0 or 100', () => {
    for (const rule of ['min', 'max', 'last'] as const)
      expect(
        laid(rule).every((v) => v === null || v === 0 || v === 100),
        rule,
      ).toBe(true);
    // 9:30 (nothing yet), 10:00, 10:30, 11:00, 11:30
    expect(laid('max')).toEqual([null, 100, 100, 100, 0]);
    expect(laid('min')).toEqual([null, 0, 0, 0, 0]);
    expect(laid('last')).toEqual([null, 100, 0, 0, 0]);
  });

  it('a line through time takes the series’ rule over the style’s mean', () => {
    const line = timeLine({
      readings: switched,
      start: window.start,
      end: window.end,
      width: 24,
      style: style(2.5),
      hass,
      rule: 'max',
    });
    expect(line.values.every((v) => v === null || v === 0 || v === 100)).toBe(true);
  });
});

describe('what a line’s readings reached around each point (#264)', () => {
  // a supply's voltage, five minutes a reading at 245, and ten seconds at 254 and at 236 inside two of them
  const supply: Timed[] = Array.from({ length: 36 }, (_unused, i) => ({
    t: at(18, i * 5),
    v: 245,
  }));
  supply.splice(13, 0, { t: at(19, 7), v: 254 }, { t: at(19, 7) + 10_000, v: 245 });
  supply.splice(30, 0, { t: at(20, 22), v: 236 }, { t: at(20, 22) + 10_000, v: 245 });
  const line = (extremes: boolean, finest?: number, readings = supply) =>
    timeLine({
      readings,
      start: at(18),
      end: at(21),
      width: 320,
      style: style(2.5),
      hass,
      extremes,
      ...(finest ? { finest } : {}),
    });

  it('reads the lowest and the highest around each point where asked, which its mean averages away', () => {
    const marked = line(true);
    const plain = line(false);
    expect(plain).not.toHaveProperty('low');
    expect(marked.values).toEqual(plain.values);
    expect(marked.at).toEqual(plain.at);
    const peak = marked.high?.indexOf(254) ?? -1;
    const dip = marked.low?.indexOf(236) ?? -1;
    // each in the one point whose half steps hold it, the line itself near 245 there
    expect(marked.high?.filter((v) => v === 254)).toHaveLength(1);
    expect(marked.low?.filter((v) => v === 236)).toHaveLength(1);
    expect(Math.abs(at(19, 7) - (at(18) + (marked.at[peak] ?? 0) * 3 * HOUR))).toBeLessThan(
      5 * MINUTE,
    );
    expect(Math.abs(at(20, 22) - (at(18) + (marked.at[dip] ?? 0) * 3 * HOUR))).toBeLessThan(
      5 * MINUTE,
    );
    expect(Math.max(...(marked.values as number[]))).toBeLessThan(250);
    expect(Math.min(...(marked.values as number[]))).toBeGreaterThan(240);
  });

  it('reads a statistic’s buckets by their own lowest and highest', () => {
    const hours: Timed[] = [18, 19, 20].map((h) => ({ t: at(h), v: 245, low: 238, high: 251 }));
    const marked = line(true, HOUR, hours);
    expect(marked.values.every((v) => v === 245)).toBe(true);
    expect(new Set(marked.low)).toEqual(new Set([238]));
    expect(new Set(marked.high)).toEqual(new Set([251]));
  });
});

describe('a line read where it is pointed at', () => {
  it('reads a statistic’s bucket under the pointer, from its start, as Home Assistant’s 12:00 is the bucket from 12:00: never a mean, never the next (#273)', () => {
    const day = { start: at(0), end: at(24) };
    const grain = grainOf(24 * HOUR, 320, 5 * MINUTE);
    expect(grain).toBe(5 * MINUTE);
    const pointed = (minutes: number) =>
      readLine(
        CLOUDY,
        day,
        (12 * HOUR + minutes * MINUTE) / (24 * HOUR),
        grain,
        MIDNIGHT,
        5 * MINUTE,
      );
    // pointed at 12:02, it reads 12:00 and the bucket from 12:00 to 12:05
    expect(pointed(2)).toEqual({ t: at(12), v: 2.61, fraction: 0.5 });
    // pointed at 12:03 and 12:04, still over that bucket: still it
    expect(pointed(3)?.v).toBe(2.61);
    expect(pointed(4.9)?.t).toBe(at(12));
    // from 12:05, the next
    expect(pointed(5)?.v).toBe(0.9);
  });

  it('snaps a sensor’s history to what a pixel holds, the round time nearest the pointer, on the house’s clock, inside the window', () => {
    expect(grainOf(12 * HOUR, 280)).toBe(5 * MINUTE);
    expect(grainOf(4 * HOUR, 1360)).toBe(MINUTE);
    expect(grainOf(168 * HOUR, 280)).toBe(HOUR);
    const window = { start: at(9, 47), end: at(21, 47) };
    expect(readLine(CLOUDY, window, 0, 5 * MINUTE, MIDNIGHT)?.t).toBe(at(9, 50));
    expect(readLine(CLOUDY, window, 1, 5 * MINUTE, MIDNIGHT)?.t).toBe(at(21, 45));
    // pointed at 12:03, 12:05: a state holds from its own moment, the round time nearest is where it is read
    const noon = (2 * HOUR + 16 * MINUTE) / (12 * HOUR);
    expect(readLine(CLOUDY, window, noon, 5 * MINUTE, MIDNIGHT)?.t).toBe(at(12, 5));
  });

  it('reads the same at 12:00 whatever the line draws there, automatic or a point every 30 minutes', () => {
    for (const every of ['auto', '30m', '5m'] as const) {
      const line = timeLine({
        readings: CLOUDY,
        start: at(0),
        end: at(23, 55),
        width: 320,
        style: style(2.5, every),
        hass,
        finest: 5 * MINUTE,
      });
      expect(line.read((12 * HOUR) / (at(23, 55) - at(0)))?.v, every).toBe(2.61);
    }
  });
});

describe('a statistic whose step is its bucket (#273, reported by alcohol)', () => {
  const DAY = 24 * HOUR;
  /** A day's midnight in Madrid in the autumn of 2026: summer time until Sunday 25 October, 25 hours long. */
  const midnight = (month: number, day: number): number =>
    Date.UTC(2026, month, day) - (month < 9 || (month === 9 && day <= 25) ? 2 : 1) * HOUR;
  /** A month of a gas meter's daily `change` (m³), each at its day's start and to its end, as the recorder sends it. */
  const GAS_BY_DAY: ReadonlyArray<readonly [number, number, number]> = [
    [9, 27, 6.21],
    [9, 28, 4.604],
    [9, 29, 5.402],
    [9, 30, 5.811],
    [9, 31, 9.15],
    [10, 1, 9.469],
    [10, 2, 7.98],
    [10, 3, 11.2],
    [10, 4, 13.12],
    [10, 5, 16.54],
    ...[6, 7, 8, 9, 10, 11, 12, 13, 14].map((day) => [10, day, 12 + ((day * 7) % 9)] as const),
    [10, 15, 19.76],
    [10, 16, 13.696],
    [10, 17, 16.132],
    [10, 18, 14.3],
    [10, 19, 12.9],
    [10, 20, 11.8],
    [10, 21, 10.37],
    [10, 22, 19.65],
    [10, 23, 22.41],
    [10, 24, 27.732],
    [10, 25, 28.045],
    // today, so far
    [10, 26, 13.296],
  ];
  const GAS: Timed[] = GAS_BY_DAY.map(([month, day, v]) => ({
    t: midnight(month, day),
    v,
    end: midnight(month, day + 1),
  }));
  /** Thursday 26 November at 15:00. */
  const NOW = midnight(10, 26) + 15 * HOUR;
  const month = timeLine({
    readings: GAS,
    start: midnight(9, 27),
    end: NOW,
    width: 1376,
    style: style(2.5),
    hass,
    finest: DAY,
  });
  const moment = (fraction: number): number => midnight(9, 27) + fraction * (NOW - midnight(9, 27));
  const middle = (reading: Timed): number => (reading.t + (reading.end as number)) / 2;

  it('draws each day’s own figure in its middle, where its column stands: never two days’ mean on their boundary', () => {
    // a point a day, today's too (its noon has passed), and one on each of the window's ends: the day in force there
    expect(month.at.slice(1, -1).map(moment)).toEqual(GAS.map(middle));
    expect(month.values).toEqual([6.21, ...GAS.map((r) => r.v), 13.296]);
    // where 31 October's point stood on its midnight at 7.48, the mean of the 30th and the 31st
    expect(month.values[month.at.findIndex((f) => moment(f) === middle(GAS[4] as Timed))]).toBe(
      9.15,
    );
    expect(month.mean).toBe(false);
  });

  it('reads the day under the pointer, from its midnight, its mark in the day’s middle: its left quarter, its middle, its right quarter alike', () => {
    for (const reading of [GAS[1], GAS[5], GAS[20], GAS[28]] as Timed[])
      for (const quarter of [0.25, 0.5, 0.75]) {
        const pointed = reading.t + quarter * DAY;
        const read = month.read((pointed - midnight(9, 27)) / (NOW - midnight(9, 27)));
        expect(read?.v, `${new Date(reading.t).toISOString()} ${quarter}`).toBe(reading.v);
        expect(read?.t).toBe(reading.t);
        expect(moment(read?.fraction ?? 0)).toBeCloseTo(middle(reading), -1);
      }
    // today reads what it has so far, its mark on its noon
    expect(month.read(1)).toMatchObject({ t: midnight(10, 26), v: 13.296 });
  });

  it('keeps a day as long as it is: the night the clocks go back, its middle is twelve and a half hours in', () => {
    const autumn: Timed[] = [24, 25, 26].map((day, k) => ({
      t: midnight(9, day),
      v: 3 + k,
      end: midnight(9, day + 1),
    }));
    expect(midnight(9, 26) - midnight(9, 25)).toBe(25 * HOUR);
    const laid = timeLine({
      readings: autumn,
      start: midnight(9, 24),
      end: midnight(9, 27),
      width: 320,
      style: style(2.5),
      hass,
      finest: DAY,
    });
    const span = midnight(9, 27) - midnight(9, 24);
    expect(laid.at.map((f) => midnight(9, 24) + f * span)).toEqual([
      midnight(9, 24),
      midnight(9, 24) + 12 * HOUR,
      midnight(9, 25) + 12.5 * HOUR,
      midnight(9, 26) + 12 * HOUR,
      midnight(9, 27),
    ]);
    expect(laid.values).toEqual([3, 3, 4, 5, 5]);
  });

  it('breaks where the recorder kept no day, from the end of the one before it', () => {
    const missing = GAS.filter((_r, i) => i !== 10);
    const window = { start: midnight(9, 27), end: NOW };
    const laid = layBuckets(missing, window, 'mean', DAY);
    const gap = laid.values.indexOf(null);
    expect(moment(laid.at[gap] ?? 0)).toBe(midnight(10, 6));
    expect(laid.values.filter((v) => v === null)).toHaveLength(1);
    expect(readBucket(missing, window, laid.at[gap] ?? 0, DAY)).toBeNull();
  });

  it('draws a week’s or a month’s one point a bucket, a month as long as it is: no break on the 31st', () => {
    expect(stepOf('auto', 112 * DAY, 320, leastGap(2.5), 7 * DAY)).toBe(7 * DAY);
    expect(stepOf('auto', 330 * DAY, 320, leastGap(2.5), 30 * DAY)).toBe(30 * DAY);
    // January to November, each month to the next one's first: 28, 30 and 31 days
    const months: Timed[] = Array.from({ length: 11 }, (_unused, m) => ({
      t: Date.UTC(2026, m, 1),
      v: 60 - 4 * Math.abs(m - 5),
      end: Date.UTC(2026, m + 1, 1),
    }));
    const year = timeLine({
      readings: months,
      start: Date.UTC(2026, 0, 1),
      end: Date.UTC(2026, 10, 26),
      width: 320,
      style: style(2.5),
      hass,
      finest: 30 * DAY,
    });
    expect(year.values.every((v) => v !== null)).toBe(true);
    // the eleven months' middles, November's (the 16th) inside the window, and its two ends
    expect(year.values).toHaveLength(13);
    expect(year.values.slice(1, -1)).toEqual(months.map((m) => m.v));
    expect(year.read(0.08)?.t).toBe(Date.UTC(2026, 0, 1));
    expect(year.read(0.99)?.t).toBe(Date.UTC(2026, 10, 1));
  });
});

describe('the house’s clock and the words', () => {
  it('counts the round times from the house’s midnight', () => {
    expect(midnightOf(hass, at(15, 12))).toBe(MIDNIGHT);
  });

  it('says a step and a window as the language writes a figure and its unit', () => {
    expect(everyWord(hass, 'auto')).toBe('Automatic');
    expect(everyWord(hass, '5m')).toBe('5 min');
    expect(everyWord(hass, '1h')).toBe('1 h');
    expect(windowWord(hass, 12)).toBe('12 h');
    expect(windowWord(hass, 48)).toBe('48 h');
    expect(windowWord(hass, 168)).toBe('7 d');
    expect(everyWord({ language: 'ja' }, '30m')).toBe('30分');
  });
});

describe('a series at its own times', () => {
  it('is drawn where each reading stands, not evenly', () => {
    const element = document.createElement('div');
    render(
      drawChart({
        frame: { width: 100, height: 60, headroom: 10 },
        series: [{ values: [1, 2, 3], at: [0, 0.1, 1] }],
        style: resolveStyle('classic', {}, {}, CHART_DEFAULTS),
        id: 'c',
      }),
      element,
    );
    const d = element.querySelector('.curve-line')?.getAttribute('d') ?? '';
    expect(d.startsWith('M0.00,')).toBe(true);
    expect(d).toMatch(/ 10\.00,[\d.]+ C/);
    expect(d).toMatch(/ 100\.00,[\d.]+$/);
  });
});
