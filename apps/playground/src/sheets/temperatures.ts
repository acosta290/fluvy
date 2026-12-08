import '../editor-card.js';
import { NOW } from '../now.js';
import type { SheetSpec } from '../scenes.js';

/*
 * Temperatures in the unit each person reads them in (1.28, #316, @maxhayim): the same Celsius house drawn as it reads
 * itself and in Fahrenheit — the lounge's sensor and its day, the weather and its forecast, the lounge's thermostat
 * and a chart of the lounge against the garden and the forecast. The second frame's cards each say `temperature_unit:
 * f`, the same edge a person's own unit is drawn through (Fluvy's settings › Preferences). Then one card of its own in
 * Fahrenheit among the house's: the thermostat and the lounge's tile beside their Celsius twins; and the thermostat's
 * editor, its unit in its Appearance.
 */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW_ISO = NOW.toISOString();
const topOfHour = NOW.getTime() - (NOW.getTime() % HOUR);

/** A room's day, half-hourly: cool before dawn, warmest in the late afternoon. */
const day = (base: number, swing: number): number[] =>
  Array.from({ length: 48 }, (_unused, i) => {
    const hour = i / 2;
    return (
      Math.round(
        (base +
          swing * Math.exp(-((hour - 16) ** 2) / 12) -
          0.8 * Math.exp(-((hour - 5) ** 2) / 8)) *
          10,
      ) / 10
    );
  });

const temperature = (name: string) => ({
  friendly_name: name,
  unit_of_measurement: '°C',
  device_class: 'temperature',
  state_class: 'measurement',
});

/** The next hours, the evening cooling into the night, and the days ahead. */
const HOURS = Array.from({ length: 30 }, (_unused, h) => {
  const t = topOfHour + (h + 1) * HOUR;
  const hour = new Date(t).getHours();
  return {
    datetime: new Date(t).toISOString(),
    condition: hour > 7 && hour < 20 ? 'partlycloudy' : 'clear-night',
    temperature: Math.round((8.5 + 7 * Math.exp(-((hour - 15) ** 2) / 14)) * 10) / 10,
  };
});
const DAYS = [
  { condition: 'partlycloudy', temperature: 16.4, templow: 8.2 },
  { condition: 'rainy', temperature: 13.8, templow: 9.1 },
  { condition: 'cloudy', temperature: 14.6, templow: 7.4 },
  { condition: 'sunny', temperature: 18.2, templow: 6.9 },
  { condition: 'partlycloudy', temperature: 17, templow: 8.8 },
].map((forecast, index) => ({
  datetime: new Date(NOW.getTime() + index * DAY).toISOString(),
  ...forecast,
}));

const SENSOR = {
  type: 'custom:fluvy-sensor-card',
  entity: 'sensor.tp_lounge_temperature',
  _now: NOW_ISO,
};
const WEATHER = {
  type: 'custom:fluvy-weather-card',
  entity: 'weather.tp_home',
  forecast: 'daily',
  days: 4,
  _now: NOW_ISO,
};
const THERMOSTAT = { type: 'custom:fluvy-thermostat-card', entity: 'climate.tp_lounge' };
const CHART = {
  type: 'custom:fluvy-chart-card',
  title: 'Lounge and garden',
  series: [
    { entity: 'sensor.tp_lounge_temperature', name: 'Lounge' },
    { entity: 'sensor.tp_garden_temperature', name: 'Garden', color: 'graph-3' },
    { entity: 'weather.tp_home', name: 'Forecast', color: 'graph-4' },
  ],
  span: 'today+tomorrow',
  chart: 'soft',
  _now: NOW_ISO,
};

/** The house's cards, in Fahrenheit where `unit` says so. */
const house = (unit?: 'f') =>
  [SENSOR, WEATHER, THERMOSTAT, CHART].map((card) =>
    unit ? { ...card, temperature_unit: unit } : card,
  );

export const sheet: SheetSpec = {
  states: [
    ['sensor.tp_lounge_temperature', '21.4', temperature('Lounge temperature')],
    ['sensor.tp_garden_temperature', '11.6', temperature('Garden temperature')],
    [
      'climate.tp_lounge',
      'heat',
      {
        friendly_name: 'Lounge',
        hvac_modes: ['off', 'heat', 'auto'],
        hvac_action: 'heating',
        current_temperature: 20.6,
        temperature: 21.5,
        min_temp: 7,
        max_temp: 30,
        target_temp_step: 0.5,
        supported_features: 1,
      },
    ],
    [
      'weather.tp_home',
      'partlycloudy',
      {
        friendly_name: 'Home',
        temperature: 11.6,
        apparent_temperature: 9.8,
        dew_point: 6.1,
        humidity: 78,
        wind_speed: 14,
        wind_bearing: 220,
        temperature_unit: '°C',
        wind_speed_unit: 'km/h',
        supported_features: 3,
      },
    ],
  ],
  history: {
    'sensor.tp_lounge_temperature': day(20.2, 1.6),
    'sensor.tp_garden_temperature': day(9.4, 6.2),
  },
  ws: {
    'weather/subscribe_forecast': (message) =>
      message['entity_id'] === 'weather.tp_home'
        ? {
            type: message['forecast_type'],
            forecast: message['forecast_type'] === 'hourly' ? HOURS : DAYS,
          }
        : undefined,
  },
  frames: [
    { title: 'Temperatures · the house in °C, as it reads them', width: 360, cards: house() },
    {
      title: 'Temperatures · the same house in °F, a person’s or a card’s own unit',
      width: 360,
      cards: house('f'),
    },
    {
      title: 'Temperatures · one card in °F in a °C house',
      width: 360,
      cards: [
        { ...THERMOSTAT, variant: 'compact', cols: 6 },
        { ...THERMOSTAT, variant: 'compact', temperature_unit: 'f', cols: 6 },
        { type: 'custom:fluvy-tile-card', entity: 'sensor.tp_lounge_temperature', cols: 6 },
        {
          type: 'custom:fluvy-tile-card',
          entity: 'sensor.tp_lounge_temperature',
          temperature_unit: 'f',
          cols: 6,
        },
      ],
    },
    // the card's own unit in its editor's Appearance, beside how it looks out of reach
    {
      title: 'The editor · a thermostat’s own unit',
      // the "Edit card" dialog's width; Home Assistant's form, not a card of ours to measure
      width: 560,
      measure: false,
      cards: [{ type: 'custom:pg-editor-card', card: { ...THERMOSTAT, temperature_unit: 'f' } }],
    },
  ],
};
