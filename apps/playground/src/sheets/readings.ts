import type { LovelaceCardConfig } from '@fluvy/core';
import type { StateSeed } from '../hass.js';
import type { SheetSpec } from '../scenes.js';

/*
 * Readings beside what a card already says (1.28). An Entities row's values after its own (#302, @ramuwe's house
 * overview drawn as his mock-up asks, in English: each room's status as its icon, then its radiator red while it heats
 * and quiet while it idles, the cellar's airing advice, the garden's solar figure; the ground floor's row that only
 * opens its page says nothing at its end), several values under their names on one row (#340: a bedroom's climate, a
 * printer's job), in half a section and as compact rows, and a multiple-entity-row pasted in as it is. A heading's
 * entities as badges (#314). A person's line under their state (#303: how long Michael has been home, Robin's drive
 * home by car), in the grid and in rows. Light and dark, at a phone's column and in half a section.
 */

const ENTITIES = 'custom:fluvy-entities-card';
const HEADING = 'custom:fluvy-heading-card';
const PEOPLE = 'custom:fluvy-people-card';

const FACE =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='88' height='88'>" +
  "<rect width='88' height='88' fill='%235a7a8a'/><circle cx='44' cy='33' r='15' fill='%23ece4d6'/>" +
  "<path d='M13 88a31 31 0 0 1 62 0z' fill='%23ece4d6'/></svg>";

/** A room's climate: its temperature, humidity and absolute humidity, each a sensor of its own. */
const climate = (room: string, name: string, t: number, rh: number, ah: number): StateSeed[] => [
  [
    `sensor.rd_${room}_temperature`,
    String(t),
    {
      friendly_name: `${name} temperature`,
      unit_of_measurement: '°C',
      device_class: 'temperature',
    },
  ],
  [
    `sensor.rd_${room}_humidity`,
    String(rh),
    { friendly_name: `${name} humidity`, unit_of_measurement: '%', device_class: 'humidity' },
  ],
  [
    `sensor.rd_${room}_absolute`,
    String(ah),
    { friendly_name: `${name} absolute humidity`, unit_of_measurement: 'g/m³' },
  ],
];

/** A room's status, as the reporter's template sensors say it: ok, warning or critical. */
const status = (room: string, name: string, state: string): StateSeed => [
  `sensor.rd_${room}_status`,
  state,
  { friendly_name: `${name} status` },
];

/** A room's radiator thermostat, heating or idle. */
const radiator = (room: string, name: string, action: 'heating' | 'idle'): StateSeed => [
  `climate.rd_${room}`,
  'heat',
  {
    friendly_name: `${name} radiator`,
    hvac_modes: ['off', 'heat'],
    hvac_action: action,
    temperature: 20,
    current_temperature: 19.5,
    supported_features: 1,
  },
];

const STATES: readonly StateSeed[] = [
  ...climate('nursery', 'Nursery', 18, 45.7, 7),
  ...climate('study', 'Study', 22.7, 38.5, 7.8),
  ...climate('bedroom', 'Bedroom', 18.2, 44, 6.8),
  ...climate('living', 'Living room', 21.4, 40, 7.5),
  ...climate('cellar', 'Cellar', 12.5, 51.8, 5.7),
  ...climate('garden', 'Garden', 3.9, 99.3, 6.3),
  status('overview', 'House', 'ok'),
  status('nursery', 'Nursery', 'ok'),
  status('study', 'Study', 'warning'),
  status('bedroom', 'Bedroom', 'ok'),
  status('living', 'Living room', 'ok'),
  status('ground', 'Ground floor', 'ok'),
  radiator('nursery', 'Nursery', 'heating'),
  radiator('study', 'Study', 'idle'),
  radiator('bedroom', 'Bedroom', 'idle'),
  radiator('living', 'Living room', 'heating'),
  ['binary_sensor.rd_cellar_airing', 'off', { friendly_name: 'Cellar airing advice' }],
  [
    'sensor.rd_garden_solar',
    '21',
    { friendly_name: 'Garden solar', unit_of_measurement: 'W', device_class: 'power' },
  ],
  [
    'sensor.rd_bedroom_co2',
    '812',
    { friendly_name: 'Bedroom CO₂', unit_of_measurement: 'ppm', device_class: 'carbon_dioxide' },
  ],
  [
    'sensor.rd_bedroom_climate_battery',
    '64',
    { friendly_name: 'Bedroom sensor battery', unit_of_measurement: '%', device_class: 'battery' },
  ],
  ['sensor.rd_printer_status', 'printing', { friendly_name: 'Printer' }],
  [
    'sensor.rd_printer_remaining',
    '47',
    { friendly_name: 'Printer time left', unit_of_measurement: 'min', device_class: 'duration' },
  ],
  [
    'sensor.rd_printer_progress',
    '62',
    { friendly_name: 'Printer progress', unit_of_measurement: '%' },
  ],
  ['switch.rd_dehumidifier', 'on', { friendly_name: 'Cellar dehumidifier' }],
  [
    'sensor.rd_dehumidifier_power',
    '186',
    { friendly_name: 'Dehumidifier power', unit_of_measurement: 'W', device_class: 'power' },
  ],
  ['light.rd_living', 'on', { friendly_name: 'Living room lights', brightness: 180 }],
  ['binary_sensor.rd_living_window', 'on', { friendly_name: 'Bay window', device_class: 'window' }],
  ['media_player.rd_living_tv', 'off', { friendly_name: 'Living room TV' }],
  // the people: Michael home since the afternoon, Robin on the road
  [
    'person.rd_michael',
    'home',
    { friendly_name: 'Michael', entity_picture: FACE },
    4 * 3600 + 26 * 60,
  ],
  ['person.rd_robin', 'not_home', { friendly_name: 'Robin' }, 2 * 3600 + 17 * 60],
  ['person.rd_kim', 'School', { friendly_name: 'Kim' }, 5 * 3600],
  [
    'sensor.rd_robin_drive_home',
    '18',
    {
      friendly_name: 'Robin drive home',
      unit_of_measurement: 'min',
      device_class: 'duration',
      icon: 'mdi:car',
    },
  ],
];

/** Each room's climate under its name, as the reporter's template line writes it. */
const climateLine = (room: string): string =>
  `{{ states('sensor.rd_${room}_temperature') }} °C · {{ states('sensor.rd_${room}_humidity') }} % · {{ states('sensor.rd_${room}_absolute') }} g/m³`;

/** A status said as its icon, in its tone. */
const STATUS = {
  state_display: 'icon',
  state_icons: { ok: 'mdi:check-circle-outline', warning: 'mdi:alert-outline' },
  state_colors: { ok: 'success' },
} as const;

/** A room's radiator after its status: red while it heats, quiet while it idles. */
const heating = (room: string) => ({
  entity: `climate.rd_${room}`,
  attribute: 'hvac_action',
  icon: 'mdi:radiator',
  state_display: 'icon',
  state_colors: { heating: 'danger' },
});

/** The reporter's house overview (#302): each row its status, then its values. */
const OVERVIEW: LovelaceCardConfig = {
  type: ENTITIES,
  title: 'House overview',
  subtitle: '7 areas',
  icon: 'grid',
  ...STATUS,
  rows: [
    {
      entity: 'sensor.rd_nursery_status',
      name: 'Nursery',
      icon: 'mdi:teddy-bear',
      secondary: climateLine('nursery'),
      values: [heating('nursery')],
    },
    {
      entity: 'sensor.rd_study_status',
      name: 'Study',
      icon: 'mdi:briefcase',
      secondary: climateLine('study'),
      values: [heating('study')],
    },
    {
      entity: 'sensor.rd_bedroom_status',
      name: 'Bedroom',
      icon: 'mdi:bed',
      secondary: climateLine('bedroom'),
      values: [heating('bedroom')],
    },
    {
      entity: 'sensor.rd_living_status',
      name: 'Living room',
      icon: 'mdi:sofa',
      secondary: climateLine('living'),
      values: [heating('living')],
    },
    {
      entity: 'sensor.rd_ground_status',
      name: 'Ground floor',
      icon: 'mdi:stairs',
      secondary: "{{ 'Hall · Cloakroom · Kitchen' }}",
      state_display: 'none',
      tap_action: { action: 'navigate', navigation_path: '/fluvy-home/ground-floor' },
    },
    {
      entity: 'binary_sensor.rd_cellar_airing',
      name: 'Cellar',
      icon: 'mdi:home-outline',
      secondary: climateLine('cellar'),
      state_display: 'none',
      values: [
        {
          entity: 'binary_sensor.rd_cellar_airing',
          name: 'Airing',
          icon: 'fluvy:wind',
          state_display: 'icon',
          state_colors: { on: 'accent' },
        },
      ],
    },
    {
      entity: 'sensor.rd_garden_solar',
      name: 'Garden',
      icon: 'mdi:flower',
      secondary: climateLine('garden'),
      state_display: 'none',
      values: [
        {
          entity: 'sensor.rd_garden_solar',
          icon: 'fluvy:sun',
          state_display: 'both',
          color: 'amber',
          decimals: 0,
        },
      ],
    },
  ],
};

/** Several values under their names on one row (#340): a bedroom's climate, a printer's job, a switch's power. */
const SEVERAL: LovelaceCardConfig = {
  type: ENTITIES,
  title: 'Readings',
  icon: 'mdi:home-outline',
  show_names: true,
  rows: [
    {
      entity: 'sensor.rd_bedroom_temperature',
      name: 'Bedroom',
      values: [
        { entity: 'sensor.rd_bedroom_humidity', name: 'Humidity' },
        {
          entity: 'sensor.rd_bedroom_co2',
          name: 'CO₂',
          thresholds: [{ value: 800, tone: 'warning' }],
        },
      ],
    },
    {
      entity: 'sensor.rd_printer_status',
      name: 'Printer',
      values: [
        { entity: 'sensor.rd_printer_remaining', name: 'Left' },
        { entity: 'sensor.rd_printer_progress', name: 'Done', decimals: 0 },
      ],
    },
    {
      entity: 'switch.rd_dehumidifier',
      name: 'Dehumidifier',
      show_names: false,
      values: [
        { entity: 'sensor.rd_dehumidifier_power', icon: 'fluvy:bolt', state_display: 'both' },
      ],
    },
  ],
};

/** A multiple-entity-row as it was written for Home Assistant's own card, pasted in. */
const PASTED: LovelaceCardConfig = {
  type: ENTITIES,
  title: 'Pasted in',
  entities: [
    {
      entity: 'sensor.rd_bedroom_temperature',
      type: 'custom:multiple-entity-row',
      name: 'Bedroom',
      show_state: false,
      entities: [
        { entity: 'sensor.rd_bedroom_humidity', name: 'Humidity', format: 'precision0' },
        { entity: 'sensor.rd_bedroom_climate_battery', name: 'Battery' },
        { template: "{{ states('sensor.rd_bedroom_co2') | int // 10 * 10 }}", unit: 'ppm' },
      ],
    },
  ],
};

/** A living room's heading, its entities as badges (#314). */
const badges = (more: Record<string, unknown> = {}): LovelaceCardConfig => ({
  type: HEADING,
  title: 'Living room',
  icon: 'mdi:sofa',
  variant: 'badges',
  entities: [
    'sensor.rd_living_temperature',
    'sensor.rd_living_humidity',
    { entity: 'light.rd_living', show_state: false },
    { entity: 'binary_sensor.rd_living_window', show_when: { state: 'on' } },
    'media_player.rd_living_tv',
  ],
  ...more,
});

/** Who is home, each with a line under their state (#303). */
const people = (more: Record<string, unknown> = {}): LovelaceCardConfig => ({
  type: PEOPLE,
  title: 'Presence',
  people: [
    'person.rd_michael',
    {
      entity: 'person.rd_robin',
      line: [
        {
          value: "{{ states('sensor.rd_robin_drive_home') }} min home",
          icon: 'fluvy:car',
          show_when: { state_not: 'home' },
        },
        { value: 'duration' },
      ],
    },
  ],
  line: { value: 'duration', show_when: { state: 'home' } },
  ...more,
});

export const sheet: SheetSpec = {
  states: STATES,
  frames: [
    { title: 'Entities · a row’s values after its own (#302)', cards: [OVERVIEW] },
    { title: 'Entities · several values under their names (#340)', cards: [SEVERAL] },
    {
      title: 'Entities · values in half a section, and compact',
      cards: [
        { ...OVERVIEW, cols: 6 },
        { ...SEVERAL, cols: 6, variant: 'compact' },
      ],
    },
    { title: 'Entities · a multiple-entity-row pasted in (#340)', cards: [PASTED] },
    {
      title: 'Heading · its entities as badges (#314)',
      cards: [
        badges(),
        badges({ title: 'Living room and kitchen', path: '/fluvy-home/living' }),
        badges({ heading_style: 'title' }),
      ],
    },
    {
      // a reading's colour of its own whenever it reads, its icon and colour a template's, live (#346)
      title: 'Heading · badges in a template’s colour and icon (#346)',
      cards: [
        {
          type: HEADING,
          title: 'Climate',
          icon: 'fluvy:home',
          variant: 'badges',
          entities: [
            {
              entity: 'sensor.rd_study_temperature',
              icon: 'fluvy:thermo',
              color:
                "{{ 'danger' if states(entity) | float(0) > 24 else 'warning' if states(entity) | float(0) > 22 }}",
            },
            {
              entity: 'sensor.rd_cellar_humidity',
              icon: "{{ 'fluvy:humid' if states(entity) | float(0) > 50 else 'fluvy:drop' }}",
              color: "{{ 'water' if states(entity) | float(0) > 50 }}",
            },
            { entity: 'sensor.rd_garden_temperature', icon: 'fluvy:snow', color: 'cool' },
          ],
        },
      ],
    },
    {
      title: 'Heading · badges in half a section',
      cards: [
        { ...badges(), cols: 6 },
        { ...badges({ path: '/fluvy-home/living' }), cols: 6 },
      ],
    },
    { title: 'People · a line under each (#303)', cards: [people()] },
    {
      title: 'People · lines in rows, and in half a section',
      cards: [
        people({ variant: 'rows', people: [...(people().people as unknown[]), 'person.rd_kim'] }),
        { ...people(), cols: 6 },
        { ...people({ variant: 'rows' }), cols: 6 },
      ],
    },
  ],
};
