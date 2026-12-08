// @vitest-environment happy-dom
import { html, type TemplateResult } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveEntity } from '../entity.js';
import { FluvyCard, inUnit, setTemperatureDefault } from '../card.js';
import type { HassEntity, HomeAssistant } from '../ha/types.js';
import { fetchHistory } from '../history/series.js';
import { convertTemperature as convert, degree, shownIn } from '../temperature.js';
import { onStep, reading, stepIn } from '../temperatures/convert.js';
import { inUnit as viewIn } from '../temperatures/view.js';

/*
 * #316: each person reads temperatures in the unit they choose (and a card in its own), converted at one edge — the
 * `hass` a card is handed — never card by card.
 */

const state = (
  entity_id: string,
  value: string,
  attributes: Record<string, unknown> = {},
): HassEntity => ({
  entity_id,
  state: value,
  attributes,
  last_changed: '2026-12-08T10:00:00Z',
  last_updated: '2026-12-08T10:00:00Z',
});

/** A house in Celsius: a sensor, a thermostat stepped by halves, a weather, a number, and what is no temperature. */
function house(unit = '°C', more: Record<string, HassEntity> = {}): HomeAssistant {
  const states: Record<string, HassEntity> = {
    'sensor.lounge': state('sensor.lounge', '21.3', {
      device_class: 'temperature',
      unit_of_measurement: '°C',
    }),
    'sensor.loft': state('sensor.loft', '70', {
      device_class: 'temperature',
      unit_of_measurement: '°F',
    }),
    'sensor.power': state('sensor.power', '420', { unit_of_measurement: 'W' }),
    'sensor.white': state('sensor.white', '2700', { unit_of_measurement: 'K' }),
    'climate.lounge': state('climate.lounge', 'heat', {
      current_temperature: 20.6,
      temperature: 21.5,
      min_temp: 7,
      max_temp: 35,
      target_temp_step: 0.5,
    }),
    'weather.home': state('weather.home', 'sunny', {
      temperature: 18,
      apparent_temperature: 16.5,
      dew_point: 9.2,
      temperature_unit: '°C',
      wind_speed: 12,
    }),
    'number.oven': state('number.oven', '180', {
      device_class: 'temperature',
      unit_of_measurement: '°C',
      min: 30,
      max: 250,
      step: 5,
    }),
    ...more,
  };
  return {
    states,
    entities: {},
    devices: {},
    areas: {},
    language: 'en',
    locale: { language: 'en' },
    themes: { darkMode: false },
    config: { unit_system: { temperature: unit, length: 'km' } },
    callWS: vi.fn(async () => ({})),
    callService: vi.fn(async () => undefined),
  } as unknown as HomeAssistant;
}

describe('a temperature in another unit', () => {
  it('takes an offset as well as a factor, and nothing binary fractions add', () => {
    expect(convert(20, '°C', '°F')).toBe(68);
    expect(convert(20.5, '°C', '°F')).toBe(68.9);
    expect(convert(-40, '°F', '°C')).toBe(-40);
    expect(convert(212, '°F', '°C')).toBe(100);
    expect(convert(293.15, 'K', '°C')).toBe(20);
    expect(convert(0, '°C', 'K')).toBe(273.15);
    expect(convert(21.5, '°C', '°C')).toBe(21.5);
  });

  it('keeps a reading’s decimals, one at least', () => {
    expect(reading(21, '°C', '°F')).toBe(69.8);
    expect(reading(21.3, '°C', '°F')).toBe(70.3);
    expect(reading(21.25, '°C', '°F')).toBe(70.25);
    expect(reading(70, '°F', '°C')).toBe(21.1);
  });

  it('is stepped on a step no finer than the device’s own', () => {
    expect(stepIn(0.5, '°C', '°F')).toBe(1);
    expect(stepIn(1, '°F', '°C')).toBe(1);
    expect(stepIn(0.1, '°C', '°F')).toBe(0.2);
    expect(stepIn(0.1, '°F', '°C')).toBe(0.1);
    expect(stepIn(1, '°C', '°F')).toBe(2);
    expect(stepIn(0.5, '°C', '°C')).toBe(0.5);
    expect(onStep(20.56, 0.5)).toBe(20.5);
    expect(onStep(183, 5, 30)).toBe(185);
  });
});

/** Every target a thermostat can be set to, stepped up one shown step at a time, sent back and read again. */
function roundTrip(device: string, step: number, shownUnit: '°C' | '°F'): number[] {
  const houseUnit = device;
  let raw = 20;
  if (houseUnit === '°F') raw = 68;
  const shown: number[] = [];
  for (let i = 0; i < 12; i++) {
    const hass = house(houseUnit, {
      'climate.lounge': state('climate.lounge', 'heat', {
        temperature: raw,
        target_temp_step: step,
        min_temp: 0,
        max_temp: 400,
      }),
    });
    const view = viewIn(hass, shownUnit);
    const target = view.states['climate.lounge']!.attributes;
    const now = target['temperature'] as number;
    shown.push(now);
    const sent = shownIn(view)!.call(
      'climate',
      'set_temperature',
      {
        temperature: onStep(
          now + (target['target_temp_step'] as number),
          target['target_temp_step'] as number,
        ),
      },
      'climate.lounge',
    );
    raw = sent['temperature'] as number;
    // what is sent lands on the device's own step
    expect(onStep(raw, step)).toBe(raw);
  }
  return shown;
}

describe('a thermostat set in another unit', () => {
  const evenly = (values: number[], by: number): void => {
    for (let i = 1; i < values.length; i++)
      expect(Number((values[i]! - values[i - 1]!).toFixed(3))).toBe(by);
  };

  it('steps one shown degree a tap over a half-degree Celsius device, never between its steps nor two', () => {
    evenly(roundTrip('°C', 0.5, '°F'), 1);
  });

  it('steps one shown degree a tap over a whole-degree Fahrenheit device', () => {
    evenly(roundTrip('°F', 1, '°C'), 1);
  });

  it('steps by tenths shown as fifths of a degree (Celsius in tenths, shown in Fahrenheit)', () => {
    evenly(roundTrip('°C', 0.1, '°F'), 0.2);
    evenly(roundTrip('°F', 0.1, '°C'), 0.1);
  });

  it('keeps what it sends inside the device’s range', () => {
    const view = viewIn(house(), '°F');
    const climate = view.states['climate.lounge']!.attributes;
    // 7 °C is 44.6 °F: the range shown starts at 45, ends at 95
    expect([climate['min_temp'], climate['max_temp'], climate['target_temp_step']]).toEqual([
      45, 95, 1,
    ]);
    const shown = shownIn(view)!;
    expect(shown.call('climate', 'set_temperature', { temperature: 45 }, 'climate.lounge')).toEqual(
      { temperature: 7 },
    );
    expect(
      shown.call(
        'climate',
        'set_temperature',
        { target_temp_low: 64, target_temp_high: 75 },
        'climate.lounge',
      ),
    ).toEqual({ target_temp_low: 18, target_temp_high: 24 });
    // a number set in its own unit, on its own step from its minimum
    expect(shown.call('number', 'set_value', { value: 356 }, 'number.oven')).toEqual({
      value: 180,
    });
    // what is no temperature goes as it came
    expect(shown.call('light', 'turn_on', { brightness: 50 }, 'light.desk')).toEqual({
      brightness: 50,
    });
  });
});

describe('the house as a view in a unit', () => {
  it('converts every temperature it holds, and nothing else', () => {
    const hass = house();
    const view = viewIn(hass, '°F');
    const lounge = resolveEntity(view, 'sensor.lounge');
    expect([lounge.number, lounge.unit]).toEqual([70.3, '°F']);
    expect(resolveEntity(view, 'sensor.loft').number).toBe(70);
    expect(view.states['sensor.power']).toBe(hass.states['sensor.power']);
    // a kelvin that says no class is a light’s white, not a temperature
    expect(view.states['sensor.white']).toBe(hass.states['sensor.white']);
    expect(view.states['climate.lounge']!.attributes).toMatchObject({
      current_temperature: 69.1,
      temperature: 71,
    });
    expect(view.states['weather.home']!.attributes).toMatchObject({
      temperature: 64.4,
      apparent_temperature: 61.7,
      dew_point: 48.6,
      temperature_unit: '°F',
      wind_speed: 12,
    });
    expect(view.states['number.oven']!.attributes).toMatchObject({ min: 90, max: 480, step: 10 });
    expect(view.config.unit_system.temperature).toBe('°F');
    // a °F sensor in a °C house, seen in Celsius
    expect(resolveEntity(viewIn(hass, '°C'), 'sensor.loft').number).toBe(21.1);
  });

  it('is one view an update, its unchanged states the same objects', () => {
    const hass = house();
    const view = viewIn(hass, '°F');
    expect(viewIn(hass, '°F')).toBe(view);
    // a view handed on is shown from the house it is of: never converted twice, its unit still another than the house's
    expect(viewIn(view, '°F')).toBe(view);
    expect(degree(viewIn(viewIn(hass, '°C'), '°F'))).toBe('°F');
    const next = { ...hass, states: { ...hass.states } } as HomeAssistant;
    expect(viewIn(next, '°F').states['sensor.lounge']).toBe(view.states['sensor.lounge']);
    expect(viewIn(next, '°F').config).toBe(view.config);
  });

  it('says its unit beside a bare degree where it is not the house’s', () => {
    const hass = house();
    expect(degree(hass)).toBe('°');
    expect(degree(viewIn(hass, '°C'))).toBe('°');
    expect(degree(viewIn(hass, '°F'))).toBe('°F');
  });

  it('asks the recorder for statistics in its unit, and converts the history it answers', async () => {
    const hass = house();
    const asked = hass.callWS as ReturnType<typeof vi.fn>;
    const view = viewIn(hass, '°F');
    await view.callWS({
      type: 'recorder/statistics_during_period',
      statistic_ids: ['sensor.lounge'],
      units: { energy: 'kWh' },
    });
    expect(asked).toHaveBeenLastCalledWith(
      expect.objectContaining({ units: { energy: 'kWh', temperature: '°F' } }),
    );
    await view.callWS({
      type: 'recorder/statistics_during_period',
      statistic_ids: ['sensor.power'],
    });
    expect(asked.mock.lastCall![0]).not.toHaveProperty('units');
    asked.mockResolvedValueOnce({
      'sensor.lounge': [
        { s: '20', lu: 1 },
        { s: 'unavailable', lu: 2 },
      ],
      'sensor.power': [{ s: '400', lu: 1 }],
      'climate.lounge': [{ s: 'heat', lu: 1, a: { current_temperature: 20, temperature: 21 } }],
    });
    expect(await view.callWS({ type: 'history/history_during_period' })).toEqual({
      'sensor.lounge': [
        { s: '68', lu: 1 },
        { s: 'unavailable', lu: 2 },
      ],
      'sensor.power': [{ s: '400', lu: 1 }],
      'climate.lounge': [{ s: 'heat', lu: 1, a: { current_temperature: 68, temperature: 69.8 } }],
    });
  });

  it('turns a forecast and a figure of the entity’s own unit into its own', () => {
    const shown = shownIn(viewIn(house(), '°F'))!;
    expect(
      shown.forecast('weather.home', [{ datetime: 'x', temperature: 20, templow: 10.5 }]),
    ).toEqual([{ datetime: 'x', temperature: 68, templow: 50.9 }]);
    expect(shown.shown('sensor.lounge', 25)).toBe(77);
    expect(shown.shown('sensor.power', 25)).toBe(25);
    expect(shown.shown(undefined, 25)).toBe(25);
    // a thermostat's target an automation holds is shown on the step it is stepped in
    expect(shown.shown('climate.lounge', 21)).toBe(70);
    expect(shownIn(viewIn(house(), '°C'))!.shown('climate.lounge', 21.3)).toBe(21.3);
  });

  it('says a thermostat’s temperatures in Home Assistant’s words with the unit they are shown in', () => {
    const hass = {
      ...house(),
      formatEntityAttributeValue: (_state: HassEntity, attribute: string, value: unknown) =>
        attribute === 'hvac_action' ? 'Heating' : `${String(value)} °C`,
    } as HomeAssistant;
    const view = viewIn(hass, '°F');
    const climate = view.states['climate.lounge']!;
    expect(view.formatEntityAttributeValue!(climate, 'current_temperature', 69.1)).toBe('69.1 °F');
    expect(view.formatEntityAttributeValue!(climate, 'hvac_action', 'heating')).toBe('Heating');
    expect(viewIn(hass, '°C').formatEntityAttributeValue!(climate, 'temperature', 21)).toBe(
      '21 °C',
    );
  });

  it('keeps a curve read in one unit apart from the same curve read in another', async () => {
    const hass = house();
    const asked = hass.callWS as ReturnType<typeof vi.fn>;
    asked.mockResolvedValue({ 'sensor.lounge': [{ s: '20', lu: 1 }] });
    const at = '2026-12-08T12:00:00Z';
    const celsius = await fetchHistory(hass, 'sensor.lounge', 1, 4, false, at);
    const fahrenheit = await fetchHistory(viewIn(hass, '°F'), 'sensor.lounge', 1, 4, false, at);
    expect(celsius?.max).toBe(20);
    expect(fahrenheit?.max).toBe(68);
  });
});

class Reading extends FluvyCard {
  protected renderCard(): TemplateResult {
    const view = this.entity('sensor.lounge');
    return html`<p>${view.number}${view.unit}</p>`;
  }
}
customElements.define('fluvy-temperatures-test-card', Reading);

async function mounted(config: Record<string, unknown> = {}): Promise<Reading> {
  const card = document.createElement('fluvy-temperatures-test-card') as Reading;
  card.setConfig({ type: 'custom:fluvy-temperatures-test-card', ...config });
  card.hass = house();
  document.body.append(card);
  await card.updateComplete;
  return card;
}
const drawn = (card: Reading): string => card.shadowRoot!.querySelector('p')!.textContent!;

afterEach(() => {
  setTemperatureDefault('house');
  document.body.replaceChildren();
});

describe('a card’s temperatures', () => {
  it('are the house’s as they were where nobody chose a unit', async () => {
    const card = await mounted();
    expect(card.hass).toBe(card.rawHass);
    expect(drawn(card)).toBe('21.3°C');
    expect(inUnit(card.rawHass)).toBe(card.rawHass);
  });

  it('are the person’s where they chose one, from the card’s first frame', async () => {
    setTemperatureDefault('F');
    expect(drawn(await mounted())).toBe('70.3°F');
  });

  it('are the card’s own where it chose one, over the person’s', async () => {
    setTemperatureDefault('C');
    expect(drawn(await mounted({ temperature_unit: 'f' }))).toBe('70.3°F');
    setTemperatureDefault('F');
    const card = await mounted({ temperature_unit: 'c' });
    expect(drawn(card)).toBe('21.3°C');
    // the card's own taken away: the person's
    card.setConfig({ type: 'custom:fluvy-temperatures-test-card' });
    await card.updateComplete;
    expect(drawn(card)).toBe('70.3°F');
  });

  it('follow the person’s choice as it changes', async () => {
    const card = await mounted();
    setTemperatureDefault('F');
    await vi.waitFor(() => expect(drawn(card)).toBe('70.3°F'));
    setTemperatureDefault('house');
    await card.updateComplete;
    expect(drawn(card)).toBe('21.3°C');
  });

  it('are set in the entity’s own unit, on its own step', async () => {
    const card = await mounted({ temperature_unit: 'f' });
    (card as unknown as { call: FluvyCard['call'] }).call(
      'climate',
      'set_temperature',
      { temperature: 72 },
      'climate.lounge',
    );
    expect(card.rawHass!.callService).toHaveBeenLastCalledWith(
      'climate',
      'set_temperature',
      { temperature: 22 },
      { entity_id: 'climate.lounge' },
    );
  });
});
