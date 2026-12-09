import { domainOf } from '../entity.js';
import type { HassEntity, HomeAssistant } from '../ha/types.js';
import {
  convertTemperature,
  shownViews,
  type Shown,
  type TemperatureUnit,
} from '../temperature.js';
import { isTemperatureUnit, onStep, placesIn, reading, toPlaces, type Unit } from './convert.js';

/*
 * Home Assistant's `hass` with every temperature in one unit (1.28, #316: a person's, or a card's own): its states, the
 * house's unit, the recorder's statistics (asked in the unit) and history (converted as it comes). Fetched the first
 * time a person or a card chooses a unit; nothing of it runs where none is chosen.
 */

/** A thermostat's and a water heater's targets: shown on the step they are shown in. */
const TARGETS = ['temperature', 'target_temp_low', 'target_temp_high'];
/** A weather's temperatures, now and in its forecast. */
const WEATHER = ['temperature', 'templow', 'apparent_temperature', 'dew_point'];
/** What a thermostat's, a water heater's or a weather's history holds of its temperatures. */
const HELD = [...new Set([...TARGETS, 'current_temperature', ...WEATHER])];

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/**
 * The unit an entity's own temperatures are in: a thermostat's and a water heater's the house's (Home Assistant gives
 * them in it), a weather's the one it says; a sensor's, a number's and a helper's their unit's where it is a
 * temperature's and their class says no other (a kelvin's must say it: a light's white in K is none).
 */
function unitOf(state: HassEntity | undefined, house: Unit): Unit | undefined {
  if (!state) return undefined;
  const domain = domainOf(state.entity_id);
  if (domain === 'climate' || domain === 'water_heater') return house;
  const { unit_of_measurement: unit, device_class: kind, temperature_unit: own } = state.attributes;
  if (domain === 'weather') return isTemperatureUnit(own) ? own : house;
  if (domain !== 'sensor' && domain !== 'number' && domain !== 'input_number') return undefined;
  return isTemperatureUnit(unit) && (kind === 'temperature' || (!kind && unit !== 'K'))
    ? unit
    : undefined;
}

/** Whether an entity's state is a figure it is set to (a number's, a helper's): shown on its step. */
const setsValue = (state: HassEntity): boolean => /^(input_)?number\./.test(state.entity_id);

/** Whether an entity is set on a step: a thermostat, a water heater, a number, a helper. */
const stepped = (state: HassEntity): boolean =>
  setsValue(state) || /^(climate|water_heater)\./.test(state.entity_id);

/**
 * The step an entity is set in, in its own unit: a thermostat's own, else Home Assistant's (a whole degree in
 * Fahrenheit, a half in Celsius), a water heater's a degree; a number's, a helper's own.
 */
function stepOf(state: HassEntity, from: Unit): number {
  const { target_temp_step: target, step } = state.attributes;
  if (setsValue(state)) return isNumber(step) && step > 0 ? step : 1;
  if (isNumber(target) && target > 0) return target;
  return state.entity_id.startsWith('water_heater.') || from === '°F' ? 1 : 0.5;
}

/** The ends of an entity's range, in its own unit. */
const rangeOf = (state: HassEntity): [unknown, unknown] =>
  setsValue(state)
    ? [state.attributes['min'], state.attributes['max']]
    : [state.attributes['min_temp'], state.attributes['max_temp']];

/** The decimals a setpoint of an entity set on a step is shown with in `to` (`placesIn`). */
const placesOf = (state: HassEntity, from: Unit, to: Unit): number =>
  placesIn(stepOf(state, from), from, to);

/** A setpoint of an entity set on a step, in `to`: rounded to the decimals it is shown with, never put on a grid. */
const targetIn = (state: HassEntity, from: Unit, to: Unit, value: number): number =>
  toPlaces(convertTemperature(value, from, to), placesOf(state, from, to));

/** An entity's state with its temperatures in `to`, from `from` (`unitOf`): the same object where none is. */
function stateIn(state: HassEntity, from: Unit, to: Unit): HassEntity {
  const domain = domainOf(state.entity_id);
  const attributes = { ...state.attributes };
  const shown = (key: string, as: (value: number) => number): void => {
    const value = attributes[key];
    if (isNumber(value)) attributes[key] = as(value);
  };
  const read = (value: number): number => reading(value, from, to);
  if (domain === 'weather') {
    for (const key of WEATHER) shown(key, read);
    attributes['temperature_unit'] = to;
    return { ...state, attributes };
  }
  // a dial moves by the figure shown (a whole °F, a tenth); a stepper walks the device's own setpoints (`Shown.next`)
  const places = placesOf(state, from, to);
  const step = toPlaces(10 ** -places, places);
  const target = (value: number): number => targetIn(state, from, to, value);
  const [low, high] = setsValue(state) ? ['min', 'max'] : ['min_temp', 'max_temp'];
  shown(low!, (value) => toPlaces(convertTemperature(value, from, to), places, Math.ceil));
  shown(high!, (value) => toPlaces(convertTemperature(value, from, to), places, Math.floor));
  if (domain === 'climate' || domain === 'water_heater') {
    for (const key of TARGETS) shown(key, target);
    shown('current_temperature', read);
    attributes['target_temp_step'] = step;
    return { ...state, attributes };
  }
  attributes['unit_of_measurement'] = to;
  if (setsValue(state)) attributes['step'] = step;
  const value = /\d/.test(state.state) ? Number(state.state) : NaN;
  const figure = isNumber(value) ? (setsValue(state) ? target(value) : read(value)) : undefined;
  return { ...state, state: figure === undefined ? state.state : String(figure), attributes };
}

/** Each state as shown in a pair of units (the house's and the one shown), once a state: what a card compares. */
const states = new Map<string, WeakMap<HassEntity, HassEntity>>();
/** Each view, by the `hass` it is of and its unit: every card of a unit shares one an update. */
const views = new WeakMap<HomeAssistant, Map<TemperatureUnit, HomeAssistant>>();
/** The `hass` each view is of. */
const sources = new WeakMap<HomeAssistant, HomeAssistant>();
/** The house's config with its temperatures' unit the one shown, one a config and a unit. */
const configs = new WeakMap<
  HomeAssistant['config'],
  Map<TemperatureUnit, HomeAssistant['config']>
>();

/** `hass` with every temperature in `unit`: the same view for every card asking in that unit until Home Assistant's next update. */
export function inUnit(hass: HomeAssistant, unit: TemperatureUnit): HomeAssistant {
  // a view handed on (a card's to one it holds) is shown from the house it is of
  const house = sources.get(hass) ?? hass;
  let byUnit = views.get(house);
  if (!byUnit) views.set(house, (byUnit = new Map()));
  let view = byUnit.get(unit);
  if (!view) {
    byUnit.set(unit, (view = viewOf(house, unit)));
    sources.set(view, house);
  }
  return view;
}

function viewOf(hass: HomeAssistant, unit: TemperatureUnit): HomeAssistant {
  const said = hass.config?.unit_system?.temperature;
  const house: Unit = isTemperatureUnit(said) ? said : '°C';
  const pair = `${house}${unit}`;
  let seen = states.get(pair);
  if (!seen) states.set(pair, (seen = new WeakMap()));
  const memo = seen;
  const stateOf = (id: string | undefined): HassEntity | undefined =>
    id === undefined ? undefined : hass.states[id];
  const shown: Shown = {
    unit,
    house,
    other: unit !== house,
    shown: (id, value) => {
      const state = stateOf(id);
      const from = unitOf(state, house);
      if (!state || !from || from === unit) return value;
      return stepped(state)
        ? targetIn(state, from, unit, value)
        : convertTemperature(value, from, unit);
    },
    own: (id, value) => {
      const state = stateOf(id);
      const from = unitOf(state, house);
      if (!state || !from || from === unit) return value;
      const back = convertTemperature(value, unit, from);
      if (domainOf(state.entity_id) === 'sensor' || domainOf(state.entity_id) === 'weather')
        return back;
      const [low, high] = rangeOf(state);
      const base = setsValue(state) && isNumber(low) ? low : 0;
      const on = onStep(back, stepOf(state, from), base);
      return Math.min(
        isNumber(high) ? high : Infinity,
        Math.max(isNumber(low) ? low : -Infinity, on),
      );
    },
    walk: (id) => {
      const state = stateOf(id);
      const from = unitOf(state, house);
      if (!state || !from || from === unit || !stepped(state)) return undefined;
      const step = stepOf(state, from);
      const places = placesIn(step, from, unit);
      const figure = (setpoint: number): number =>
        toPlaces(convertTemperature(setpoint, from, unit), places);
      const [low, high] = rangeOf(state);
      const base = setsValue(state) && isNumber(low) ? low : 0;
      const held = setsValue(state)
        ? [Number(state.state)]
        : TARGETS.map((key) => state.attributes[key]);
      return (value, direction) => {
        // where it stands: the setpoint `value` is exactly, else the one it holds that is shown so (of two shown alike,
        // its own), else the nearest
        const nearest = shown.own(id, value);
        const holds = held.find(
          (setpoint) => isNumber(setpoint) && figure(setpoint) === toPlaces(value, places),
        );
        let setpoint =
          convertTemperature(nearest, from, unit) === value || !isNumber(holds) ? nearest : holds;
        const at = figure(setpoint);
        // its next setpoint shown as another figure, inside its range: none past an end
        for (let walked = 0; walked < 100; walked += 1) {
          setpoint = onStep(setpoint + direction * step, step, base);
          if ((isNumber(high) && setpoint > high) || (isNumber(low) && setpoint < low)) break;
          if (figure(setpoint) !== at) return convertTemperature(setpoint, from, unit);
        }
        return value;
      };
    },
    call: (domain, service, data, entityId) => {
      const keys =
        (domain === 'climate' || domain === 'water_heater') && service === 'set_temperature'
          ? TARGETS
          : (domain === 'number' || domain === 'input_number') && service === 'set_value'
            ? ['value']
            : [];
      const target = data['entity_id'];
      const id = entityId || (Array.isArray(target) ? target[0] : target);
      const next = { ...data };
      for (const key of keys) {
        const value = data[key];
        if (isNumber(value)) next[key] = shown.own(typeof id === 'string' ? id : undefined, value);
      }
      return next;
    },
    forecast: (id, entries) => {
      const from = unitOf(stateOf(id), house);
      if (!from || from === unit) return [...entries];
      return entries.map((entry) => {
        const next: Record<string, unknown> = { ...(entry as Record<string, unknown>) };
        for (const key of WEATHER) {
          const value = next[key];
          if (isNumber(value)) next[key] = reading(value, from, unit);
        }
        return next as typeof entry;
      });
    },
    history: (rows) => {
      const next: Record<string, (typeof rows)[string]> = {};
      for (const [id, list] of Object.entries(rows)) {
        const state = stateOf(id);
        const from = unitOf(state, house);
        next[id] =
          !state || !from || from === unit
            ? list
            : list.map((row) => rowIn(row, domainOf(id), from, unit));
      }
      return next;
    },
  };
  const view: HomeAssistant = {
    ...hass,
    states: Object.fromEntries(
      Object.entries(hass.states).map(([id, state]) => {
        const from = unitOf(state, house);
        if (!from || from === unit) return [id, state];
        let converted = memo.get(state);
        if (!converted) memo.set(state, (converted = stateIn(state, from, unit)));
        return [id, converted];
      }),
    ),
    config: configIn(hass.config, unit),
    // Home Assistant writes a thermostat's and a water heater's temperatures with the house's unit after them
    ...(hass.formatEntityAttributeValue
      ? {
          formatEntityAttributeValue: (state: HassEntity, attribute: string, value?: unknown) => {
            const text = hass.formatEntityAttributeValue!(state, attribute, value);
            return unit !== house &&
              /^(climate|water_heater)\./.test(state.entity_id) &&
              HELD.includes(attribute) &&
              text.endsWith(house)
              ? `${text.slice(0, -house.length)}${unit}`
              : text;
          },
        }
      : {}),
    callWS: <T>(message: { type: string; [key: string]: unknown }): Promise<T> => {
      if (/^recorder\/statistics?_during_period$/.test(message.type)) {
        const asked = message['statistic_ids'] ?? message['statistic_id'];
        const ids = Array.isArray(asked) ? asked : [asked];
        return ids.some((id) => typeof id === 'string' && unitOf(stateOf(id), house))
          ? hass.callWS<T>({
              ...message,
              units: { ...(message['units'] as object | undefined), temperature: unit },
            })
          : hass.callWS<T>(message);
      }
      if (message.type === 'history/history_during_period')
        return hass
          .callWS<T>(message)
          .then((answer) =>
            answer && typeof answer === 'object'
              ? (shown.history(answer as Record<string, readonly object[]>) as T)
              : answer,
          );
      return hass.callWS<T>(message);
    },
  };
  shownViews.set(view, shown);
  return view;
}

function configIn(config: HomeAssistant['config'], unit: TemperatureUnit): HomeAssistant['config'] {
  if (!config) return config;
  let byUnit = configs.get(config);
  if (!byUnit) configs.set(config, (byUnit = new Map()));
  let shown = byUnit.get(unit);
  if (!shown)
    byUnit.set(
      unit,
      (shown = { ...config, unit_system: { ...config.unit_system, temperature: unit } }),
    );
  return shown;
}

/**
 * One state of the recorder's (`s` the state, `a` its attributes where it sends them) with its temperatures in `to`:
 * a sensor's, a number's or a helper's state and unit, a thermostat's, a water heater's or a weather's attributes.
 */
function rowIn<T extends object>(row: T, domain: string, from: Unit, to: Unit): T {
  const { s, a } = row as { s?: unknown; a?: Record<string, unknown> };
  const next: Record<string, unknown> = { ...(row as Record<string, unknown>) };
  const device = domain === 'climate' || domain === 'water_heater' || domain === 'weather';
  const value = !device && typeof s === 'string' && /\d/.test(s) ? Number(s) : NaN;
  if (isNumber(value)) next['s'] = String(reading(value, from, to));
  if (a) {
    const attributes: Record<string, unknown> = { ...a };
    for (const key of device ? HELD : []) {
      const held = attributes[key];
      if (isNumber(held)) attributes[key] = reading(held, from, to);
    }
    const said = domain === 'weather' ? 'temperature_unit' : 'unit_of_measurement';
    if (isTemperatureUnit(attributes[said])) attributes[said] = to;
    next['a'] = attributes;
  }
  return next as T;
}
