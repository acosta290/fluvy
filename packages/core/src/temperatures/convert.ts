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

/**
 * The decimals a device's setpoint is shown with in another unit: as fine as its step there asks and no finer (0.5 °C
 * and 1 °C are shown in whole °F, 0.1 °C in tenths of °F, 1 °F in whole °C); in its own unit, its step's. A setpoint is
 * shown rounded to them, never put on a grid of the unit shown: 25 °C is 77 °F, 26 °C 79 °F (`Shown.next` steps).
 */
export function placesIn(step: number, from: Unit, to: Unit): number {
  if (from === to) return decimals(step);
  const converted = span(step, from, to);
  return converted >= 0.5 - 1e-9 ? 0 : converted >= 0.05 - 1e-9 ? 1 : 2;
}

/**
 * `value` to `places` decimals: rounded, or up (`Math.ceil`: a range's low end, never below the device's) or down
 * (`Math.floor`: its high end); what binary fractions add never moves a figure up or down.
 */
export function toPlaces(
  value: number,
  places: number,
  round: (n: number) => number = Math.round,
): number {
  const scale = 10 ** places;
  return Number((round(Number((value * scale).toFixed(6))) / scale).toFixed(places));
}

/** A reading in another unit, with the decimals it was read with, one at least (21 °C is 69.8 °F). */
export function reading(value: number, from: Unit, to: Unit): number {
  if (from === to) return value;
  const places = Math.min(3, Math.max(1, decimals(value)));
  return Number(convertTemperature(value, from, to).toFixed(places));
}
