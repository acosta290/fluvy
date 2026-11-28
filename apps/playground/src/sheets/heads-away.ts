import { FluvyRoundsCard } from '../../../../packages/cards/src/rounds/rounds-card.js';
import type { LovelaceCardConfig } from '@fluvy/core';
import type { StateSeed } from '../hass.js';
import type { FrameSpec, SheetSpec } from '../scenes.js';
import { sheet as folds } from './folds.js';

// its chunk lands after the page has drawn: the sheet defines the card from its module, as the rounds sheet does
if (!customElements.get('fluvy-rounds-card'))
  customElements.define('fluvy-rounds-card', FluvyRoundsCard);

/**
 * A head taken away whole (#283, @zokmedov): the reporter's "Quick picks" with its head, and without it
 * (`show_head: false`), its four rounds alone — the bed's heating blanket and the desk chair's warmer on arcs, the
 * bathroom's humidity, the oil tank's flood; and the other cards of many whose head holds only its circle, its name and
 * its count, each without it: a kitchen's switches, the plants, the heating, the doors and windows, the updates. At a
 * phone's column, and side by side at half a section.
 */

const ROUNDS = 'custom:fluvy-rounds-card';

const states: StateSeed[] = [
  [
    'sensor.hw_heated_blanket',
    '35',
    { friendly_name: 'Heated blanket', unit_of_measurement: '%', icon: 'mdi:bed' },
  ],
  [
    'sensor.hw_bathroom_humidity',
    '58',
    {
      friendly_name: 'Bathroom humidity',
      unit_of_measurement: '%',
      device_class: 'humidity',
      icon: 'mdi:water-outline',
    },
  ],
  [
    'sensor.hw_chair_warmer',
    '20',
    { friendly_name: 'Desk chair warmer', unit_of_measurement: '%', icon: 'mdi:chair-rolling' },
  ],
  [
    'sensor.hw_oil_tank',
    '62',
    { friendly_name: 'Oil tank', unit_of_measurement: '%', icon: 'mdi:gas-station' },
  ],
  ['binary_sensor.hw_back_door', 'on', { friendly_name: 'Back door', device_class: 'door' }, 240],
  [
    'binary_sensor.hw_landing_window',
    'off',
    { friendly_name: 'Landing window', device_class: 'window' },
    5400,
  ],
  [
    'binary_sensor.hw_garage_door',
    'off',
    { friendly_name: 'Garage door', device_class: 'garage_door' },
    9000,
  ],
];

/** The reporter's four rounds: two levels on arcs, a humidity, a tank's flood in the ok tone. */
const QUICK_PICKS = [
  { entity: 'sensor.hw_heated_blanket', gauge: 'arc' },
  'sensor.hw_bathroom_humidity',
  { entity: 'sensor.hw_chair_warmer', gauge: 'arc' },
  { entity: 'sensor.hw_oil_tank', gauge: 'fill', tone: 'ok' },
];
const QUICK = {
  type: ROUNDS,
  title: 'Quick picks',
  items: QUICK_PICKS,
};

const KITCHEN = ['switch.fd_kettle', 'switch.fd_coffee_machine', 'switch.fd_dishwasher'];
const PLANTS = ['sensor.fd_monstera', 'sensor.fd_fiddle_leaf_fig', 'sensor.fd_calathea'];
const HEATING = ['climate.fd_living_room', 'climate.fd_bedroom', 'climate.fd_study'];
const OPENINGS = [
  'binary_sensor.hw_back_door',
  'binary_sensor.hw_landing_window',
  'binary_sensor.hw_garage_door',
];

const away = { show_head: false } as const;

/**
 * A card with its head and without it, side by side at half a section; where its rows keep their height there (`held`),
 * each holds what it declares (the rounds take more lines than a phone's column's).
 */
const halves = (title: string, card: LovelaceCardConfig, held = true): FrameSpec => ({
  title,
  ...(held ? { heights: [152, 172, 211, 266] } : {}),
  cards: [
    { ...card, cols: 6 },
    { ...card, ...away, cols: 6 },
  ],
});

export const sheet: SheetSpec = {
  on: [folds],
  states,
  frames: [
    // the issue's two pictures: the rounds with their head, and the same with none
    { title: 'Quick picks', cards: [QUICK] },
    { title: 'Quick picks · no head', cards: [{ ...QUICK, ...away }] },
    halves('Quick picks · halves', QUICK, false),
    {
      title: 'Entities · no head',
      cards: [
        {
          type: 'custom:fluvy-entities-card',
          title: 'Kitchen',
          show_count: true,
          ...away,
          entities: KITCHEN,
        },
      ],
    },
    {
      title: 'Bars · no head',
      cards: [{ type: 'custom:fluvy-bars-card', title: 'Plants', ...away, rows: PLANTS }],
    },
    {
      title: 'Thermostats · no head',
      cards: [
        {
          type: 'custom:fluvy-thermostats-card',
          title: 'Heating',
          show_count: true,
          ...away,
          thermostats: HEATING,
        },
      ],
    },
    {
      title: 'Openings · no head',
      cards: [{ type: 'custom:fluvy-openings-card', title: 'Doors', ...away, entities: OPENINGS }],
    },
    {
      title: 'Updates · no head',
      cards: [
        {
          type: 'custom:fluvy-updates-card',
          ...away,
          entities: ['update.fd_core', 'update.fd_zigbee2mqtt'],
        },
      ],
    },
    halves('Entities · halves', {
      type: 'custom:fluvy-entities-card',
      title: 'Kitchen',
      show_count: true,
      entities: KITCHEN,
    }),
  ],
};
