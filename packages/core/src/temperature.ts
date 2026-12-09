import type { HomeAssistant } from './ha/types.js';

/*
 * Temperatures in the unit a person or a card chose (1.28, #316). A card's `hass` is then a view of Home Assistant's
 * own with every temperature in that unit (`temperatures/view.ts`, a chunk fetched the first time one is chosen): its
 * states, its house's unit and what the recorder answers it. What reaches a card besides (a forecast, a history
 * streamed, a figure its config writes) and what it sends back is converted through the view's `Shown`.
 */

/** The units a person or a card may read temperatures in. */
export type TemperatureUnit = '°C' | '°F';

/**
 * A temperature from one unit to another (°C, °F or K; any other read as Celsius), through Celsius — an offset as well
 * as a factor — with nothing binary fractions add: 20.5 °C is 68.9 °F, never 68.89999999999999.
 */
export function convertTemperature(value: number, from: string, to: string): number {
  if (from === to) return value;
  const celsius = from === '°F' ? ((value - 32) * 5) / 9 : from === 'K' ? value - 273.15 : value;
  const shown = to === '°F' ? (celsius * 9) / 5 + 32 : to === 'K' ? celsius + 273.15 : celsius;
  return Math.round(shown * 1e9) / 1e9;
}

/** What a view of `hass` says of the temperatures it shows. */
export interface Shown {
  /** The unit every temperature is shown in. */
  readonly unit: TemperatureUnit;
  /** The house's own unit (Home Assistant's): what a figure it does not convert is in. */
  readonly house: string;
  /** Whether it is another than the house's: a bare degree then says it ("21°F"). */
  readonly other: boolean;
  /**
   * A figure of `entityId`'s written in its own unit (a threshold of a card's config, a target an automation holds),
   * in the shown unit — rounded to the decimals it is shown with, for a thing set on a step (a thermostat, a number);
   * any other figure as it is.
   */
  shown(entityId: string | undefined, value: number): number;
  /** A figure shown of `entityId` back in its own unit, on its own step and in its own range: what is sent to it. */
  own(entityId: string | undefined, value: number): number;
  /**
   * How a stepper of `entityId` walks where its setpoints are shown in another unit than its own: from a value shown
   * to the device's next setpoint on its own grid whose figure shown is another (two shown alike are one step), inside
   * its range (the value itself past an end); none where they are shown in its own, or it is set on no step.
   */
  walk(entityId: string): ((value: number, direction: 1 | -1) => number) | undefined;
  /** A call's data with the temperatures it sets (a target, a number's value) in the unit of the entity it sets. */
  call(
    domain: string,
    service: string,
    data: Record<string, unknown>,
    entityId: string | undefined,
  ): Record<string, unknown>;
  /** A weather's forecast with its temperatures in the shown unit. */
  forecast<T extends object>(entityId: string, entries: readonly T[]): T[];
  /** The recorder's states of entities by id (`history/stream`'s), their temperatures in the shown unit. */
  history<T extends object>(
    states: Readonly<Record<string, readonly T[]>>,
  ): Record<string, readonly T[]>;
}

/** Each view as it is built (`temperatures/view.ts`), and what it shows. */
export const shownViews = new WeakMap<HomeAssistant, Shown>();

/** What `hass` shows its temperatures in: none for Home Assistant's own. */
export const shownIn = (hass: HomeAssistant | undefined): Shown | undefined =>
  hass && shownViews.get(hass);

/**
 * The degree a figure is written with: bare in the house's unit, its unit where the view shows another ("21°F") and
 * the figure is a temperature's (`unit`, where it may be another's: a bearing's degree, a rate's °C/h, stays bare).
 */
export const degree = (hass: HomeAssistant | undefined, unit = '°C'): string => {
  const shown = shownIn(hass);
  return shown?.other && /^°[CF]$/.test(unit) ? shown.unit : '°';
};

/** How a stepper of `entityId` walks where `hass` shows its setpoints in another unit (`Shown.walk`); none else. */
export const walkOf = (
  hass: HomeAssistant | undefined,
  entityId: string,
): ((value: number, direction: 1 | -1) => number) | undefined => shownIn(hass)?.walk(entityId);

/** What a reading kept for every card is kept by besides: the unit `hass` shows, none in the house's own. */
export const unitKey = (hass: HomeAssistant | undefined): string => shownIn(hass)?.unit ?? '';
