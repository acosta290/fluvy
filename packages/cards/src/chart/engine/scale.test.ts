import { describe, expect, it } from 'vitest';

import { airScale, niceStep, niceTicks, tightScale, yOf } from './scale.js';

describe('a nice step', () => {
  it('is 1, 2, 2.5 or 5 times a power of ten, the smallest that spans the range in four steps or fewer', () => {
    expect(niceStep(35.4)).toEqual({ step: 10, decimals: 0 });
    expect(niceStep(28.7)).toEqual({ step: 10, decimals: 0 });
    expect(niceStep(16.8)).toEqual({ step: 5, decimals: 0 });
    expect(niceStep(203)).toEqual({ step: 100, decimals: 0 });
    expect(niceStep(11)).toEqual({ step: 5, decimals: 0 });
    expect(niceStep(9)).toEqual({ step: 2.5, decimals: 1 });
    expect(niceStep(2.9)).toEqual({ step: 1, decimals: 0 });
    expect(niceStep(0.45)).toEqual({ step: 0.2, decimals: 1 });
    expect(niceStep(1200)).toEqual({ step: 500, decimals: 0 });
  });

  it('takes the intervals asked for, and answers 1 for nothing', () => {
    expect(niceStep(35.4, 4)).toEqual({ step: 10, decimals: 0 });
    expect(niceStep(35.4, 8)).toEqual({ step: 5, decimals: 0 });
    expect(niceStep(0)).toEqual({ step: 1, decimals: 0 });
    expect(niceStep(Number.NaN)).toEqual({ step: 1, decimals: 0 });
  });
});

describe('nice ticks', () => {
  it('run from zero to a tick above the highest bar', () => {
    expect(niceTicks(0, 35.4).ticks).toEqual([0, 10, 20, 30, 40]);
    expect(niceTicks(0, 16.8).ticks).toEqual([0, 5, 10, 15, 20]);
    expect(niceTicks(0, 28.7).ticks).toEqual([0, 10, 20, 30]);
    expect(niceTicks(0, 0.45)).toEqual({
      min: 0,
      max: 0.6,
      step: 0.2,
      ticks: [0, 0.2, 0.4, 0.6],
      decimals: 1,
    });
  });

  it('always hold zero: a scale of positive readings starts there, a signed one crosses it on a tick', () => {
    expect(niceTicks(12, 24).ticks).toEqual([0, 10, 20, 30]);
    expect(niceTicks(-3.2, 8.1).ticks).toEqual([-5, 0, 5, 10]);
    expect(niceTicks(-40, 0).ticks).toEqual([-40, -30, -20, -10, 0]);
  });

  it('never run to more than four intervals: a signed scale widened to whole ticks takes the next step', () => {
    // by 2.5 these widen to five intervals (the flow sheet's hybrid inverter read −7.5 … 5.0)
    expect(niceTicks(-5.05, 2.55).ticks).toEqual([-10, -5, 0, 5]);
    expect(niceTicks(-2.55, 5.05).ticks).toEqual([-5, 0, 5, 10]);
    expect(niceTicks(-0.01, 7.56).ticks).toEqual([-5, 0, 5, 10]);
    expect(niceTicks(-7.56, 0.01).ticks).toEqual([-10, -5, 0, 5]);
    expect(niceTicks(-0.01, 0.77)).toMatchObject({ ticks: [-0.5, 0, 0.5, 1], decimals: 1 });
    // a scale that holds four by its first step keeps it
    expect(niceTicks(-3.2, 8.1, 3).ticks).toEqual([-5, 0, 5, 10]);
  });

  it('hold both ends and zero in the intervals asked for, over any extent either side of zero', () => {
    const wrong: string[] = [];
    for (let lo = 0; lo >= -30; lo -= 0.11)
      for (let hi = 0; hi <= 30; hi += 0.13)
        for (const intervals of [3, 4]) {
          const { ticks, min, max } = niceTicks(lo, hi, intervals);
          if (
            ticks.length - 1 > intervals ||
            min > lo + 1e-9 ||
            max < hi - 1e-9 ||
            !ticks.includes(0)
          )
            wrong.push(`${lo.toFixed(2)} … ${hi.toFixed(2)} in ${intervals}: ${ticks.join(' ')}`);
        }
    expect(wrong).toEqual([]);
  });

  it('is the one tick, zero, for a set with nothing in it', () => {
    expect(niceTicks(0, 0)).toEqual({ min: 0, max: 0, step: 0, ticks: [0], decimals: 0 });
    expect(niceTicks(Number.NaN, Number.NaN).ticks).toEqual([0]);
  });
});

describe('nice ticks for a measurement', () => {
  it('keep to its own range when it never reaches zero: a day at 17 … 23 °C reads on 16 · 18 · 20 · 22 · 24', () => {
    expect(niceTicks(17, 23, 4, false).ticks).toEqual([16, 18, 20, 22, 24]);
    expect(niceTicks(1003.2, 1021.7, 4, false).ticks).toEqual([1000, 1010, 1020, 1030]);
    expect(niceTicks(-12.4, -3.1, 4, false).ticks).toEqual([-15, -10, -5, 0]);
  });

  it('keep to whole steps where one fits, and write whole ticks whole', () => {
    // a band's 15.8 … 25.5 °C: 2.5 would write 15.0 · 17.5 · 20.0, a 5 holds it in three
    expect(niceTicks(15.8, 25.5, 4, false)).toMatchObject({ ticks: [15, 20, 25, 30], decimals: 0 });
    // below the units a 0.5 is preferred to a 0.25 the same way; a scale anchored at zero keeps 1.10's steps
    expect(niceTicks(0.31, 1.24, 4, false).ticks).toEqual([0, 0.5, 1, 1.5]);
    expect(niceTicks(0, 9).ticks).toEqual([0, 2.5, 5, 7.5, 10]);
  });

  it('take zero in when the readings reach or cross it, and stand a flat one in a range around it', () => {
    expect(niceTicks(-3, 8, 4, false).ticks).toEqual([-5, 0, 5, 10]);
    expect(niceTicks(0, 7.6, 4, false).ticks).toEqual([0, 2, 4, 6, 8]);
    expect(niceTicks(21, 21, 4, false).ticks).toEqual([20, 20.5, 21, 21.5, 22]);
    expect(niceTicks(0, 0, 4, false).ticks).toEqual([0]);
  });
});

describe('a lone series’ own ends', () => {
  it('are its lowest and highest readings; a flat series says so', () => {
    expect(tightScale([3, 9, 1, 7])).toEqual({ min: 1, max: 9, flat: false });
    expect(tightScale([5, 5])).toEqual({ min: 5, max: 5, flat: true });
    expect(tightScale([])).toEqual({ min: 0, max: 1, flat: true });
  });
});

describe('a shared scale with air', () => {
  it('gives the ends a tenth of the range, centres a flat series and can keep the floor at zero', () => {
    expect(airScale([[0, 10]])).toEqual({ min: -1, max: 11 });
    expect(airScale([[5, 5]])).toEqual({ min: 4, max: 6 });
    expect(airScale([[2, 10]], true)).toEqual({ min: 0, max: 10.8 });
    expect(airScale([[]])).toEqual({ min: 0, max: 1 });
  });

  it('reads past the gaps of several series', () => {
    expect(
      airScale([
        [0, null, 10],
        [null, 5],
      ]),
    ).toEqual({ min: -1, max: 11 });
  });
});

describe('a scale held to the ends a card gives it (#298)', () => {
  it('runs a lone curve from one end to the other, either alone, a reading past one stretching it', () => {
    expect(tightScale([54, 61, 58], { min: 30, max: 100 })).toEqual({
      min: 30,
      max: 100,
      flat: false,
    });
    expect(tightScale([54, 61, 58], { min: 30 })).toEqual({ min: 30, max: 61, flat: false });
    expect(tightScale([54, 61, 58], { max: 100 })).toEqual({ min: 54, max: 100, flat: false });
    // a shower's 87 past a top of 80: the scale reaches it, nothing is cut
    expect(tightScale([54, 87], { min: 30, max: 80 })).toEqual({ min: 30, max: 87, flat: false });
    // a flat reading between them stands at its height, no longer through the middle
    expect(tightScale([56, 56], { min: 30, max: 100 }).flat).toBe(false);
  });

  it('stands a shared scale on its ends without air, the other end’s air a tenth of the range they make', () => {
    expect(
      airScale(
        [
          [54, 61],
          [56, 58],
        ],
        false,
        { min: 30, max: 100 },
      ),
    ).toEqual({ min: 30, max: 100 });
    expect(airScale([[54, 60]], false, { min: 30 })).toEqual({ min: 30, max: 63 });
    expect(airScale([[54, 60]], false, { max: 100 })).toEqual({ min: 49.4, max: 100 });
    // a reading under the floor takes its place, with the air of the range it makes
    expect(airScale([[20, 60]], false, { min: 30, max: 100 })).toEqual({ min: 12, max: 100 });
  });

  it('lifts a quantity that starts at zero off it where a floor is given, and keeps it there where none is', () => {
    expect(airScale([[200, 900]], true, { min: 100 })).toEqual({ min: 100, max: 980 });
    expect(airScale([[200, 900]], true, { max: 2000 })).toEqual({ min: 0, max: 2000 });
  });

  it('lands nice ticks on the ends where a step that fits lands on both', () => {
    // 25 … 75 by 25, never 20 … 80 by 20 (the smallest step that fits)
    expect(niceTicks(52, 61, 4, false, { min: 25, max: 75 }).ticks).toEqual([25, 50, 75]);
    expect(niceTicks(52, 61, 4, false, { min: 0, max: 100 }).ticks).toEqual([0, 25, 50, 75, 100]);
    expect(niceTicks(52, 61, 4, false, { min: 40, max: 100 }).ticks).toEqual([40, 60, 80, 100]);
    expect(niceTicks(52, 61, 4, false, { min: 50, max: 100 }).ticks).toEqual([50, 75, 100]);
    // a whole 5 where a 2.5 would land too
    expect(niceTicks(19, 23, 4, false, { min: 15, max: 30 })).toMatchObject({
      ticks: [15, 20, 25, 30],
      decimals: 0,
    });
    expect(niceTicks(0.4, 0.6, 4, false, { min: 0.2, max: 1 }).ticks).toEqual([
      0.2, 0.4, 0.6, 0.8, 1,
    ]);
  });

  it('rounds out past ends no step that fits lands on: 30 … 100 reads 20 … 100, never by 10 in seven', () => {
    expect(niceTicks(54, 87, 4, false, { min: 30, max: 100 }).ticks).toEqual([20, 40, 60, 80, 100]);
  });

  it('keeps one end alone, the other the readings’', () => {
    expect(niceTicks(54, 87, 4, false, { min: 40 }).ticks).toEqual([40, 60, 80, 100]);
    expect(niceTicks(54, 87, 4, false, { max: 100 }).ticks).toEqual([40, 60, 80, 100]);
    expect(niceTicks(17, 23, 4, false, { max: 30 }).ticks).toEqual([15, 20, 25, 30]);
  });

  it('stretches past an end a reading passes, on its own step: nothing is cut', () => {
    // a top of 80 and a shower's 91: the scale reaches it, its floor still the one given
    expect(niceTicks(54, 91, 4, false, { min: 40, max: 80 }).ticks).toEqual([40, 60, 80, 100]);
    // a floor of 40 and a reading of 12
    expect(niceTicks(12, 70, 4, false, { min: 40, max: 80 }).ticks).toEqual([0, 20, 40, 60, 80]);
  });

  it('holds zero where the scale must (bars stand on it) whatever the floor', () => {
    expect(niceTicks(54, 87, 4, true, { min: 30, max: 100 }).ticks).toEqual([0, 25, 50, 75, 100]);
  });

  it('reaches the ends and the readings on a nice step in four intervals or fewer, over any of them', () => {
    const wrong: string[] = [];
    const nice = (step: number): boolean => {
      const fraction = step / 10 ** Math.floor(Math.log10(step) + 1e-9);
      return [1, 2, 2.5, 5].some((f) => Math.abs(fraction - f) < 1e-9);
    };
    for (let lo = -20; lo <= 90; lo += 7.3)
      for (const span of [0.4, 3, 11, 37])
        for (const [min, max] of [
          [0, 100],
          [30, 100],
          [15, 30],
          [-10, 40],
          [undefined, 50],
          [20, undefined],
        ] as const) {
          const bounds = {
            ...(min === undefined ? {} : { min }),
            ...(max === undefined ? {} : { max }),
          };
          const hi = lo + span;
          const t = niceTicks(lo, hi, 4, false, bounds);
          if (
            t.ticks.length - 1 > 4 ||
            !nice(t.step) ||
            t.min > Math.min(lo, min ?? lo) + 1e-9 ||
            t.max < Math.max(hi, max ?? hi) - 1e-9
          )
            wrong.push(`${lo} … ${hi} held to ${min} … ${max}: ${t.ticks.join(' ')}`);
        }
    expect(wrong).toEqual([]);
  });
});

describe('where a value sits', () => {
  const box = { top: 0, bottom: 50 };
  it('puts the scale’s top on the plot’s top and its floor on the plot’s floor', () => {
    expect(yOf(10, { min: 0, max: 10 }, box)).toBe(0);
    expect(yOf(0, { min: 0, max: 10 }, box)).toBe(50);
    expect(yOf(5, { min: 0, max: 10 }, box)).toBe(25);
  });

  it('keeps a reading past the scale on its edge, never outside the plot, and a flat scale in the middle', () => {
    expect(yOf(99, { min: 0, max: 10 }, box)).toBe(0);
    expect(yOf(-4, { min: 0, max: 10 }, { top: 44, bottom: 112 })).toBe(112);
    expect(yOf(5, { min: 5, max: 5 }, { top: 44, bottom: 112 })).toBe(78);
  });
});
