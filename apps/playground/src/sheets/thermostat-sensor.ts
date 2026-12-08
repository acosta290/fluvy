import { FluvyThermostatCard } from '../../../../packages/cards/src/thermostat/thermostat-card.js';
import { FluvyThermostatsCard } from '../../../../packages/cards/src/thermostats/thermostats-card.js';
import type { SheetSpec } from '../scenes.js';

// their chunks land after the page has drawn: the sheet defines the cards from their modules, as the climate sheet does
if (!customElements.get('fluvy-thermostat-card'))
  customElements.define('fluvy-thermostat-card', FluvyThermostatCard);
if (!customElements.get('fluvy-thermostats-card'))
  customElements.define('fluvy-thermostats-card', FluvyThermostatsCard);

/*
 * A thermostat's room read from another sensor (#306, `current_entity`): the issue's wood stove, whose own reading
 * says 23.5° beside its flue where the lounge is at 21.1°, its row between − and + beside the snug's and the study's,
 * which read their own; the Thermostat card's dial and line; the snug's sensor out of reach, its thermostat's own said
 * meanwhile. On a phone and half a section.
 */

const STOVE = 'climate.tz_stove';
const SNUG = 'climate.tz_snug';
const STUDY = 'climate.tz_study';

const HEATER = {
  min_temp: 7,
  max_temp: 30,
  target_temp_step: 0.5,
  hvac_modes: ['off', 'heat'],
  supported_features: 1,
};
const temperature = (name: string) => ({
  friendly_name: name,
  unit_of_measurement: '°C',
  device_class: 'temperature',
  state_class: 'measurement',
});

const ROWS = {
  type: 'custom:fluvy-thermostats-card',
  title: 'Heating',
  show_average: true,
  control: 'stepper',
  show_round: false,
  thermostats: [
    { entity: STOVE, name: 'Stove', current_entity: 'sensor.tz_lounge_temperature' },
    { entity: SNUG, name: 'Snug', current_entity: 'sensor.tz_snug_temperature' },
    { entity: STUDY, name: 'Study' },
  ],
};

export const sheet: SheetSpec = {
  states: [
    [
      STOVE,
      'heat',
      {
        friendly_name: 'Wood stove',
        ...HEATER,
        temperature: 21,
        current_temperature: 23.5,
        hvac_action: 'heating',
      },
    ],
    [
      SNUG,
      'heat',
      {
        friendly_name: 'Snug radiator',
        ...HEATER,
        temperature: 19.5,
        current_temperature: 19.2,
        hvac_action: 'idle',
      },
    ],
    [
      STUDY,
      'heat',
      {
        friendly_name: 'Study radiator',
        ...HEATER,
        temperature: 20,
        current_temperature: 20.4,
        hvac_action: 'idle',
      },
    ],
    ['sensor.tz_lounge_temperature', '21.1', temperature('Lounge temperature')],
    ['sensor.tz_snug_temperature', 'unavailable', temperature('Snug temperature')],
  ],
  frames: [
    // the issue's row: the stove's figure the lounge's sensor's, its target between − and +; the average theirs too
    { title: 'Room sensor · rows', cards: [ROWS] },
    {
      title: 'Room sensor · thermostat',
      cards: [
        {
          type: 'custom:fluvy-thermostat-card',
          entity: STOVE,
          name: 'Lounge',
          current_entity: 'sensor.tz_lounge_temperature',
          show_modes: false,
        },
      ],
    },
    {
      title: 'Room sensor · half a section',
      heights: [152, 172, 211, 266],
      cards: [
        {
          type: 'custom:fluvy-thermostat-card',
          entity: STOVE,
          name: 'Lounge',
          variant: 'compact',
          current_entity: 'sensor.tz_lounge_temperature',
          show_modes: false,
          cols: 6,
          grid_options: { columns: 6 },
        },
        {
          type: 'custom:fluvy-thermostat-card',
          entity: SNUG,
          name: 'Snug',
          variant: 'compact',
          current_entity: 'sensor.tz_snug_temperature',
          show_modes: false,
          cols: 6,
          grid_options: { columns: 6 },
        },
      ],
    },
  ],
};
