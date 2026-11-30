// their chunks land the first time a sheet opens: the playground defines the sheets from their modules
import '../../../../packages/cards/src/details/open.js';
import '../../../../packages/cards/src/details-devices/sheet.js';
import type { LovelaceCardConfig } from '@fluvy/core';
import type { StateSeed } from '../hass.js';
import { NOW as PAGE_NOW } from '../now.js';
import type { FrameSpec, SheetSpec } from '../scenes.js';
import { sheet as appliances, speaking } from './appliances.js';
import { sheet as security } from './devices-security.js';
import { sheet as printers } from './printer.js';
import { sheet as vehicles } from './vehicle.js';
import { MAP, PRESETS, sheet as maps, withServices } from './vacuum-map.js';

/**
 * A device's details sheet (1.27, #289), each docked in its frame as a phone draws it and, after them, as a wide
 * screen's dialog: a robot at work on its map, the front door locked, the alarm armed at home, the driveway's camera,
 * a 3D printer printing, a washing machine rinsing and a car charging at home — each the device's own card on the
 * sheet's surface under the sheet's head, its last 24 hours at the foot; a lock and a robot out of reach. Then a light
 * group's sheet listing its five lamps (#280), and a lamp's own sheet opened from it, its circle the way back; and
 * the tiles that open them (`?sheets=fluvy`), every kind of device asked for by its action. And the front door's sheet
 * with a button of its own under its card (1.27, #299), as an action that opens it may ask.
 */

/** The printer's, the car's and the appliances' clocks, as their own sheets pin them. */
const NOW = '2026-09-17T21:47:12';

const HOUR = 3_600_000;

/** A day of states as the recorder keeps them: each state from so many hours before the window's end, oldest first. */
const states =
  (...stretches: ReadonlyArray<readonly [ago: number, state: string]>) =>
  (end: number): { s: string; lu: number }[] =>
    stretches.map(([ago, state]) => ({ s: state, lu: (end - ago * HOUR) / 1000 }));

/** A day of a battery's charge, a reading every half hour: down through the day, plugged in at the evening. */
const charge = (end: number): { s: string; lu: number }[] =>
  Array.from({ length: 49 }, (_unused, i) => {
    const ago = 24 - i / 2;
    const level = ago > 3 ? 92 - (24 - ago) * 2.1 : 48 + (3 - ago) * 5.4;
    return { s: String(Math.round(level)), lu: (end - ago * HOUR) / 1000 };
  });

/** What the recorder has of each sheet's entity. */
const HISTORY: Readonly<Record<string, (end: number) => unknown[]>> = {
  'vacuum.mp_busy': states(
    [24, 'docked'],
    [14, 'cleaning'],
    [13.1, 'returning'],
    [13, 'docked'],
    [0.6, 'cleaning'],
  ),
  'vacuum.mp_robot': states([24, 'docked'], [9, 'cleaning'], [8.2, 'docked']),
  'lock.front_door': states(
    [24, 'locked'],
    [15.5, 'unlocked'],
    [15.2, 'locked'],
    [9, 'unlocked'],
    [8.6, 'locked'],
    [2.4, 'unlocked'],
    [1.9, 'locked'],
  ),
  'alarm_control_panel.house': states(
    [24, 'armed_night'],
    [16, 'disarmed'],
    [15.5, 'armed_away'],
    [6.5, 'disarmed'],
    [2, 'armed_home'],
  ),
  'sensor.p1s_print_status': states(
    [24, 'idle'],
    [18, 'running'],
    [11, 'finish'],
    [3.2, 'running'],
  ),
  'sensor.miele_waschmaschine_status': states(
    [24, 'off'],
    [20.5, 'in_use'],
    [18.6, 'program_ended'],
    [18, 'off'],
    [1.05, 'in_use'],
  ),
  'sensor.model_y_battery_level': charge,
  'light.dv_downstairs': states([24, 'off'], [16, 'on'], [14.5, 'off'], [5, 'on']),
  'light.dv_sofa': states([24, 'off'], [5, 'on']),
};

/** The light group's five lamps: three glowing, one off, one out of reach. */
const LAMPS = [
  'light.dv_sofa',
  'light.dv_floor_lamp',
  'light.dv_pendant',
  'light.dv_shelf',
  'light.dv_reading',
];

const STATES: readonly StateSeed[] = [
  [
    'light.dv_downstairs',
    'on',
    {
      friendly_name: 'Downstairs',
      entity_id: LAMPS,
      supported_color_modes: ['hs', 'color_temp'],
      color_mode: 'hs',
      brightness: 168,
      hs_color: [30, 58],
      rgb_color: [255, 176, 107],
      min_color_temp_kelvin: 2000,
      max_color_temp_kelvin: 6500,
    },
  ],
  [
    'light.dv_sofa',
    'on',
    {
      friendly_name: 'Sofa lamp',
      supported_color_modes: ['hs', 'color_temp'],
      color_mode: 'hs',
      brightness: 204,
      hs_color: [28, 66],
      rgb_color: [255, 166, 87],
    },
  ],
  [
    'light.dv_floor_lamp',
    'on',
    {
      friendly_name: 'Floor lamp',
      supported_color_modes: ['color_temp'],
      color_mode: 'color_temp',
      brightness: 115,
      color_temp_kelvin: 2700,
      rgb_color: [255, 167, 87],
    },
  ],
  [
    'light.dv_pendant',
    'on',
    {
      friendly_name: 'Dining pendant',
      supported_color_modes: ['hs'],
      color_mode: 'hs',
      brightness: 178,
      hs_color: [214, 52],
      rgb_color: [122, 170, 255],
    },
  ],
  [
    'light.dv_shelf',
    'off',
    { friendly_name: 'Bookshelf strip', supported_color_modes: ['hs', 'color_temp'] },
  ],
  [
    'light.dv_reading',
    'unavailable',
    { friendly_name: 'Reading lamp', supported_color_modes: ['onoff'] },
  ],
];

const AREAS: Readonly<Record<string, string>> = {
  'light.dv_downstairs': 'dv_living',
  'light.dv_sofa': 'dv_living',
  'light.dv_floor_lamp': 'dv_living',
  'light.dv_pendant': 'dv_dining',
  'light.dv_shelf': 'dv_living',
  'light.dv_reading': 'dv_living',
  'lock.front_door': 'dv_hall',
  'alarm_control_panel.house': 'dv_hall',
  'camera.driveway': 'dv_outside',
};

/** A device's card as a sheet holds it (`cardFor`): its head the sheet's, solid on the sheet's surface. */
const held = (type: string, about: Record<string, unknown>): LovelaceCardConfig => ({
  ...about,
  type: `custom:fluvy-${type}-card`,
  card_opacity: 100,
  unavailable: 'quiet',
  _held: true,
});

/** Each kind's sheet: the entity it opens for and the card it holds. */
const KINDS = {
  robot: {
    entity: 'vacuum.mp_busy',
    card: held('vacuum', {
      entity: 'vacuum.mp_busy',
      map: { ...MAP, image: 'camera.robot_map' },
      presets: PRESETS,
      area_entity: 'sensor.mp_area',
      duration_entity: 'sensor.mp_time',
    }),
  },
  lock: { entity: 'lock.front_door', card: held('lock', { entity: 'lock.front_door' }) },
  alarm: {
    entity: 'alarm_control_panel.house',
    card: held('alarm', { entity: 'alarm_control_panel.house' }),
  },
  camera: { entity: 'camera.driveway', card: held('camera', { entity: 'camera.driveway' }) },
  printer: {
    entity: 'sensor.p1s_print_status',
    card: held('printer', { device: 'd-p1s', _now: NOW }),
  },
  appliance: {
    entity: 'sensor.miele_waschmaschine_status',
    card: held('appliance', {
      device: 'miele-washer',
      name: 'Washing machine',
      _now: PAGE_NOW.toISOString(),
    }),
  },
  car: {
    entity: 'sensor.model_y_battery_level',
    card: held('vehicle', { device: 'd-model-y', _now: NOW }),
  },
} as const;

type Kind = keyof typeof KINDS;

/** The tiles' names where the entity they open by says less than its device (a printer's status, a car's battery). */
const TILE_NAMES: Partial<Record<Kind, string>> = {
  printer: 'P1S',
  appliance: 'Washing machine',
  car: 'Model Y',
};

/** A frame of one device's sheet: a phone's, or a wide screen's dialog (always 392: the dialog's own width). */
const device = (title: string, kind: Kind, wide = false): FrameSpec => ({
  title: `${title}${wide ? ' · a wide screen' : ''} (#289)`,
  ...(wide ? { width: 392 } : {}),
  ...(kind === 'robot' ? { hass: withServices } : kind === 'appliance' ? { hass: speaking } : {}),
  cards: [
    {
      type: 'custom:fluvy-details-device',
      ...KINDS[kind],
      _docked: wide ? 'wide' : true,
    },
  ],
});

const ORDER: ReadonlyArray<readonly [string, Kind]> = [
  ['Robot vacuum · at work on its map', 'robot'],
  ['Lock · the front door', 'lock'],
  ['Alarm · armed at home', 'alarm'],
  ['Camera · the driveway', 'camera'],
  ['3D printer · printing', 'printer'],
  ['Appliance · a washing machine rinsing', 'appliance'],
  ['Car · charging at home', 'car'],
];

/** A light group's sheet (#280), docked. */
const group = (title: string, entity: string, more: Record<string, unknown> = {}): FrameSpec => ({
  title: `${title} (#280)`,
  cards: [
    {
      type: 'custom:fluvy-details-light',
      entity,
      show_members: true,
      _docked: true,
      ...more,
    },
  ],
});

export const sheet: SheetSpec = {
  on: [maps, security, printers, appliances, vehicles],
  states: STATES,
  registry: {
    entities: Object.fromEntries(
      Object.entries(AREAS).map(([entity_id, area_id]) => [entity_id, { entity_id, area_id }]),
    ),
    areas: {
      dv_living: { area_id: 'dv_living', name: 'Living room' },
      dv_dining: { area_id: 'dv_dining', name: 'Dining room' },
      dv_hall: { area_id: 'dv_hall', name: 'Hall' },
      dv_outside: { area_id: 'dv_outside', name: 'Outside' },
    },
  },
  ws: {
    // each entity's day as the recorder keeps it
    'history/history_during_period': (message) => {
      const ids = (message['entity_ids'] as readonly string[]).filter((id) => HISTORY[id]);
      if (!ids.length) return undefined;
      const end = Date.parse(String(message['end_time']));
      return Object.fromEntries(ids.map((id) => [id, HISTORY[id]?.(end) ?? []]));
    },
  },
  frames: [
    ...ORDER.map(([title, kind]) => device(title, kind)),
    {
      title: 'Lock · out of reach (#289)',
      cards: [
        {
          type: 'custom:fluvy-details-device',
          entity: 'lock.garage',
          card: held('lock', { entity: 'lock.garage' }),
          _docked: true,
        },
      ],
    },
    {
      title: 'Robot vacuum · docked, no map (#289)',
      hass: withServices,
      cards: [{ type: 'custom:fluvy-details-device', entity: 'vacuum.mp_robot', _docked: true }],
    },
    ...ORDER.map(([title, kind]) => device(title, kind, true)),
    group('Light group · its five lamps', 'light.dv_downstairs'),
    group('Light group · its lamps without its dial', 'light.dv_downstairs', { show_dial: false }),
    group('Light group · a lamp opened from it, the way back', 'light.dv_sofa', {
      _back: 'Downstairs',
    }),
    {
      title: 'Light group · its five lamps, a wide screen (#280)',
      width: 392,
      cards: [
        {
          type: 'custom:fluvy-details-light',
          entity: 'light.dv_downstairs',
          show_members: true,
          _docked: 'wide',
        },
      ],
    },
    {
      title: 'Tiles that open them',
      hass: (house) => speaking(withServices(house)),
      cards: [
        {
          type: 'custom:fluvy-tiles-card',
          columns: 2,
          tiles: [
            ...(Object.keys(KINDS) as Kind[]).map((kind) => ({
              entity: KINDS[kind].entity,
              ...(TILE_NAMES[kind] ? { name: TILE_NAMES[kind] } : {}),
              tap_action: { action: 'more-info', details: 'fluvy' },
            })),
            {
              entity: 'light.dv_downstairs',
              tap_action: { action: 'more-info', members: true },
            },
          ],
        },
      ],
    },
    {
      title: 'Lock · a button of its own under its card (#299)',
      cards: [
        {
          type: 'custom:fluvy-details-device',
          ...KINDS.lock,
          _docked: true,
          buttons: [
            {
              name: 'Door camera',
              icon: 'fluvy:cctv',
              tap_action: { action: 'navigate', navigation_path: '/lovelace/security' },
            },
          ],
        },
      ],
    },
  ],
};
