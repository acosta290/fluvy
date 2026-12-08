import { FluvyClockCard } from '../../../../packages/cards/src/clock/clock-card.js';
import { FluvyWeatherCard } from '../../../../packages/cards/src/weather/weather-card.js';
import type { SheetSpec } from '../scenes.js';
import { sheet as ambient } from './ambient.js';
import { sheet as extras } from './home-extras.js';

// their chunks land after the page has drawn: the sheet defines the cards from their modules, as the ambient sheet does
if (!customElements.get('fluvy-weather-card'))
  customElements.define('fluvy-weather-card', FluvyWeatherCard);
if (!customElements.get('fluvy-clock-card'))
  customElements.define('fluvy-clock-card', FluvyClockCard);

/*
 * The temperature outside from a sensor (#325, `temperature_entity`): the issue's boiler's outdoor probe at 16.4 °C in
 * the weather's place (its 18 °C) on the Weather card's hero and its compact head, the forecast still the weather's; a
 * clock's sky and the greeting's weather (#325's comment: the wall's head); and a probe out of reach, the weather's own
 * said meanwhile, in half a section. On the ambient and home sheets' houses, their evening's clock.
 */

const NOW = '2026-09-17T21:47:12';
const PROBE = 'sensor.os_boiler_outdoor';
const WEATHER = {
  type: 'custom:fluvy-weather-card',
  entity: 'weather.am_home',
  temperature_entity: PROBE,
  _now: new Date(2026, 8, 17, 21, 47, 12).toISOString(),
};
const temperature = (name: string) => ({
  friendly_name: name,
  unit_of_measurement: '°C',
  device_class: 'temperature',
  state_class: 'measurement',
});

export const sheet: SheetSpec = {
  on: [ambient, extras],
  states: [
    [PROBE, '16.4', temperature('Boiler outdoor temperature')],
    ['sensor.os_garden', 'unavailable', temperature('Garden thermometer')],
  ],
  registry: {
    entities: { [PROBE]: { entity_id: PROBE, display_precision: 1 } },
  },
  frames: [
    { title: 'Outside sensor · weather', cards: [{ ...WEATHER, forecast: 'both', days: 3 }] },
    {
      title: 'Outside sensor · compact',
      cards: [{ ...WEATHER, variant: 'compact', forecast: 'hourly' }],
    },
    // half a section: the probe's figure, and the garden's out of reach, the weather's own said meanwhile; the figure
    // takes the hero's row where it does not hold beside the circle, and a part of the line that does not hold whole
    // is left out
    {
      title: 'Outside sensor · half a section',
      heights: [152, 172, 211, 266],
      cards: [
        { ...WEATHER, show_forecast: false, cols: 6 },
        { ...WEATHER, temperature_entity: 'sensor.os_garden', show_forecast: false, cols: 6 },
      ],
    },
    {
      title: 'Outside sensor · clock and greeting',
      cards: [
        {
          type: 'custom:fluvy-hello-card',
          _now: NOW,
          person: 'person.marta',
          weather: 'weather.flat',
          temperature_entity: PROBE,
        },
        {
          type: 'custom:fluvy-clock-card',
          _now: NOW,
          variant: 'side',
          face: 'digital',
          weather: 'weather.am_home',
          temperature_entity: PROBE,
        },
      ],
    },
  ],
};
