// @vitest-environment happy-dom
import { html, type TemplateResult } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveEntity } from '../entity.js';
import { FluvyCard, inUnit, setTemperatureDefault } from '../card.js';
import type { HassEntity, HomeAssistant } from '../ha/types.js';
import { fetchHistory } from '../history/series.js';
import { convertTemperature as convert, degree, shownIn } from '../temperature.js';
import { onStep, placesIn, reading, toPlaces } from '../temperatures/convert.js';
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

  it('shows a setpoint as fine as the device’s step asks, rounded, never on a grid of the unit shown', () => {
    expect(placesIn(0.5, '°C', '°F')).toBe(0);
    expect(placesIn(1, '°C', '°F')).toBe(0);
    expect(placesIn(1, '°F', '°C')).toBe(0);
    expect(placesIn(0.1, '°C', '°F')).toBe(1);
    expect(placesIn(0.1, '°F', '°C')).toBe(1);
    expect(placesIn(0.5, '°C', '°C')).toBe(1);
    expect(toPlaces(77, 0)).toBe(77);
    expect(toPlaces(78.8, 0)).toBe(79);
    // a range's ends inside the device's: 7 °C is 44.6 °F, up to 45; 35 °C is 95 °F, not up to 96
    expect(toPlaces(44.6, 0, Math.ceil)).toBe(45);
    expect(toPlaces(95.00000000001, 0, Math.ceil)).toBe(95);
    expect(toPlaces(482, 0, Math.floor)).toBe(482);
    expect(onStep(20.56, 0.5)).toBe(20.5);
    expect(onStep(183, 5, 30)).toBe(185);
  });
});

/**
 * A device set in `device` units, by `step`, shown in `shown`: its target as shown at each of `count` presses of +
 * from `start`, each press walked by `Shown.next`, sent through `Shown.call` and read back as Home Assistant answers;
 * and what each press sent.
 */
function presses(
  entity: string,
  device: '°C' | '°F',
  attributes: Record<string, unknown>,
  shownUnit: '°C' | '°F',
  count: number,
): { shown: number[]; sent: number[] } {
  let raw = attributes['temperature'] as number;
  const shown: number[] = [];
  const sent: number[] = [];
  for (let press = 0; press <= count; press++) {
    const hass = house(device, {
      [entity]: state(entity, 'heat', { ...attributes, temperature: raw }),
    });
    const view = viewIn(hass, shownUnit);
    const now = view.states[entity]!.attributes['temperature'] as number;
    shown.push(now);
    if (press === count) break;
    const domain = entity.slice(0, entity.indexOf('.'));
    const to = shownIn(view)!.walk(entity)!(now, 1);
    raw = shownIn(view)!.call(domain, 'set_temperature', { temperature: to }, entity)[
      'temperature'
    ] as number;
    sent.push(raw);
  }
  return { shown, sent };
}

describe('a thermostat set in another unit', () => {
  const RANGE = { min_temp: 5, max_temp: 35 };

  it('shows a whole-degree Celsius device as each degree is, and steps it one degree a press (the judge’s case)', () => {
    const { shown, sent } = presses(
      'climate.ac',
      '°C',
      { ...RANGE, temperature: 21, target_temp_step: 1 },
      '°F',
      5,
    );
    expect(shown).toEqual([70, 72, 73, 75, 77, 79]);
    expect(sent).toEqual([22, 23, 24, 25, 26]);
    // and down again, every degree reached
    const view = viewIn(
      house('°C', {
        'climate.ac': state('climate.ac', 'heat', {
          ...RANGE,
          temperature: 25,
          target_temp_step: 1,
        }),
      }),
      '°F',
    );
    expect(view.states['climate.ac']!.attributes['temperature']).toBe(77);
    expect(shownIn(view)!.walk('climate.ac')!(77, -1)).toBe(75.2);
    expect(shownIn(view)!.walk('climate.ac')!(77, 1)).toBe(78.8);
  });

  it('steps a half-degree Celsius device a setpoint a press, one shown alike with the last passed', () => {
    const { shown, sent } = presses(
      'climate.lounge',
      '°C',
      { ...RANGE, temperature: 20, target_temp_step: 0.5 },
      '°F',
      6,
    );
    // 20 °C is 68 °F; 22.5 °C (72.5) and 23 °C (73.4) both read 73: a press from 22.5 goes on to 23.5
    expect(shown).toEqual([68, 69, 70, 71, 72, 73, 74]);
    expect(sent).toEqual([20.5, 21, 21.5, 22, 22.5, 23.5]);
  });

  it('steps a whole-degree Fahrenheit device shown in Celsius', () => {
    const { shown, sent } = presses(
      'climate.lounge',
      '°F',
      { min_temp: 45, max_temp: 95, temperature: 68, target_temp_step: 1 },
      '°C',
      4,
    );
    expect(shown).toEqual([20, 21, 22, 23, 24]);
    // 70 °F reads 21 as 69 does: the press from 69 passes it (a dial of whole °C reaches it)
    expect(sent).toEqual([69, 71, 73, 75]);
  });

  it('steps a tenth of a degree in tenths of the other unit', () => {
    const celsius = presses(
      'climate.lounge',
      '°C',
      { ...RANGE, temperature: 21.4, target_temp_step: 0.1 },
      '°F',
      3,
    );
    expect(celsius.shown).toEqual([70.5, 70.7, 70.9, 71.1]);
    expect(celsius.sent).toEqual([21.5, 21.6, 21.7]);
    const fahrenheit = presses(
      'climate.lounge',
      '°F',
      { min_temp: 45, max_temp: 95, temperature: 70, target_temp_step: 0.1 },
      '°C',
      2,
    );
    // 70.2 °F reads 21.2 °C as 70.1 does
    expect(fahrenheit.sent).toEqual([70.1, 70.3]);
  });

  it('steps a water heater a degree a press, shown as the degree it is (55 °C is 131 °F)', () => {
    const { shown, sent } = presses(
      'water_heater.tank',
      '°C',
      { min_temp: 40, max_temp: 60, temperature: 55 },
      '°F',
      2,
    );
    expect(shown).toEqual([131, 133, 135]);
    expect(sent).toEqual([56, 57]);
  });

  it('stays at an end of the device’s range', () => {
    const view = viewIn(
      house('°C', {
        'climate.ac': state('climate.ac', 'heat', {
          ...RANGE,
          temperature: 35,
          target_temp_step: 1,
        }),
      }),
      '°F',
    );
    expect(shownIn(view)!.walk('climate.ac')!(95, 1)).toBe(95);
    expect(shownIn(view)!.walk('climate.ac')!(95, -1)).toBe(93.2);
  });

  it('steps a number of whole degrees from its minimum, a fridge’s and an oven’s', () => {
    const view = viewIn(
      house('°C', {
        'number.fridge': state('number.fridge', '4', {
          device_class: 'temperature',
          unit_of_measurement: '°C',
          min: 1,
          max: 9,
          step: 1,
        }),
      }),
      '°F',
    );
    const shown = shownIn(view)!;
    expect(view.states['number.fridge']!.state).toBe('39');
    expect(shown.walk('number.fridge')!(39, 1)).toBe(41);
    expect(shown.walk('number.fridge')!(39, -1)).toBe(37.4);
    expect(shown.call('number', 'set_value', { value: 41 }, 'number.fridge')).toEqual({ value: 5 });
    expect(shown.walk('number.oven')!(356, 1)).toBe(365);
  });

  it('walks nothing whose setpoints are its own: a power, a thermostat in the unit shown', () => {
    expect(shownIn(viewIn(house(), '°F'))!.walk('sensor.power')).toBeUndefined();
    expect(shownIn(viewIn(house(), '°C'))!.walk('climate.lounge')).toBeUndefined();
    expect(shownIn(viewIn(house(), '°F'))!.walk('climate.gone')).toBeUndefined();
  });

  it('keeps what it sends inside the device’s range', () => {
    const view = viewIn(house(), '°F');
    const climate = view.states['climate.lounge']!.attributes;
    // 7 °C is 44.6 °F: the range shown starts at 45, ends at 95 (35 °C); a dial moves a whole °F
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
    // the oven's range as each end is, inside its own; its setpoint as it is
    expect(view.states['number.oven']!.attributes).toMatchObject({ min: 86, max: 482, step: 1 });
    expect(view.states['number.oven']!.state).toBe('356');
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
    // only after a temperature's: a bearing's degree and a rate's °C/h stay bare
    expect(degree(viewIn(hass, '°F'), '°C')).toBe('°F');
    expect(degree(viewIn(hass, '°F'), '°')).toBe('°');
    expect(degree(viewIn(hass, '°F'), '°C/h')).toBe('°');
    expect(shownIn(viewIn(hass, '°F'))!.house).toBe('°C');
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
    // however it is written
    expect(drawn(await mounted({ temperature_unit: 'F' }))).toBe('70.3°F');
    expect(drawn(await mounted({ temperature_unit: '°F' }))).toBe('70.3°F');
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
