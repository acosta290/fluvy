import { convertTemperature } from '../temperature.js';

/*
 * Temperatures from one unit to another (1.28, #316: `convertTemperature`, an offset as well as a factor, unlike the
 * units a card's figures scale between, `shared/units.ts`), as readings and as the steps a thermostat is set in, so
 * that one step shown is one step of the device's.
 */

/** The units Home Assistant writes a temperature in (its `UnitOfTemperature`). */
const UNITS = ['°C', '°F', 'K'] as const;
export type Unit = (typeof UNITS)[number];

export const isTemperatureUnit = (unit: unknown): unit is Unit =>
  (UNITS as readonly unknown[]).includes(unit);

/** A degree's size in Celsius degrees. */
const size = (unit: Unit): number => (unit === '°F' ? 5 / 9 : 1);

/** A difference of temperatures (a step) in another unit: the factor alone. */
export const span = (value: number, from: Unit, to: Unit): number =>
  Math.round(((value * size(from)) / size(to)) * 1e9) / 1e9;

/** The decimals a step is written with (0.5: one, 1: none). */
export const decimals = (step: number): number => (String(step).split('.')[1] ?? '').length;

/** `value` on a step's grid from `base` (a number's minimum; a thermostat's grid starts at zero). */
export const onStep = (value: number, step: number, base = 0): number =>
  Number((base + Math.round((value - base) / step) * step).toFixed(decimals(step)));

/** The steps a thermostat is shown in. */
const LADDER = [0.1, 0.2, 0.5, 1, 2, 5, 10];

/**
 * The step a device's own is shown as in another unit: the finest of the ladder no finer than it, so the device's step
 * nearest any shown step is shown as that step, and one step shown is never none of the device's nor two (0.5 °C is
 * shown as 1 °F, 1 °F as 1 °C, 0.1 °C as 0.2 °F).
 */
export function stepIn(step: number, from: Unit, to: Unit): number {
  if (from === to) return step;
  const converted = span(step, from, to);
  return LADDER.find((shown) => shown >= converted - 1e-9) ?? Math.ceil(converted);
}

/** A reading in another unit, with the decimals it was read with, one at least (21 °C is 69.8 °F). */
export function reading(value: number, from: Unit, to: Unit): number {
  if (from === to) return value;
  const places = Math.min(3, Math.max(1, decimals(value)));
  return Number(convertTemperature(value, from, to).toFixed(places));
}
