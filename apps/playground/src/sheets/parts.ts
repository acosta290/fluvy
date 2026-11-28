import type { HomeAssistant } from '@fluvy/core';
import { FluvyAlarmCard } from '../../../../packages/cards/src/alarm/alarm-card.js';
import { FluvyLockCard } from '../../../../packages/cards/src/lock/lock-card.js';
import { FluvyVacuumCard } from '../../../../packages/cards/src/vacuum/vacuum-card.js';
import type { FrameSpec, SheetSpec } from '../scenes.js';

/**
 * A card's parts in an order of the person's own, keys of their own under its commands and small rounds across it
 * (#284, by @SentinelXS): the robot vacuum in the order the issue writes, its pad a part of its own; its keys (empty
 * the bin, wash the mop, do not disturb, a script) under its commands and its rounds (its filter, its brush, its bin,
 * the dock's water) at its foot, driven with its keys stepping under the pad; its head under its readouts; the
 * compact robot with its keys; the front door's lock and the house's alarm with theirs, in orders of their own; each
 * out of reach at its size, and at the narrow columns (266, 211, 172, 152).
 */

// their chunks land after the page has drawn: the sheet defines the cards from their modules
const define = (tag: string, ctor: CustomElementConstructor): void => {
  if (!customElements.get(tag)) customElements.define(tag, ctor);
};
define('fluvy-vacuum-card', FluvyVacuumCard);
define('fluvy-lock-card', FluvyLockCard);
define('fluvy-alarm-card', FluvyAlarmCard);

const VACUUM = 'custom:fluvy-vacuum-card';
const LOCK = 'custom:fluvy-lock-card';
const ALARM = 'custom:fluvy-alarm-card';

/* vacuum: PAUSE 4 · STOP 8 · RETURN_HOME 16 · FAN_SPEED 32 · BATTERY 64 · SEND_COMMAND 256 · LOCATE 512 ·
   START 8192 */
const ROBOT = 4 + 8 + 16 + 32 + 64 + 256 + 512 + 8192;

const robot = (name: string, state: Record<string, unknown> = {}) => ({
  friendly_name: name,
  supported_features: ROBOT,
  battery_level: 78,
  fan_speed: 'balanced',
  fan_speed_list: ['quiet', 'balanced', 'turbo', 'max'],
  ...state,
});

/** The robot's keys: the dock's two buttons, its quiet hours and the kitchen's clean (a script). */
const ROBOT_KEYS = [
  { entity: 'button.pt_robot_empty_bin', name: 'Empty bin', icon: 'fluvy:trash' },
  { entity: 'button.pt_robot_wash_mop', name: 'Wash mop', icon: 'fluvy:drop' },
  { entity: 'switch.pt_robot_dnd', name: 'Quiet', icon: 'fluvy:moon' },
  { entity: 'script.pt_clean_kitchen', name: 'Kitchen', icon: 'fluvy:sparkle' },
];
/** Its rounds: what wears out and what fills, at a glance. */
const ROBOT_ROUNDS = [
  { entity: 'sensor.pt_robot_filter', icon: 'fluvy:wind' },
  { entity: 'sensor.pt_robot_main_brush', icon: 'fluvy:wrench' },
  { entity: 'binary_sensor.pt_robot_bin_full', icon: 'fluvy:trash' },
  { entity: 'sensor.pt_robot_water', icon: 'fluvy:drop' },
  { entity: 'switch.pt_robot_child_lock', icon: 'fluvy:lock' },
];

/** The house with the actions its integrations offer: a Roborock on Xiaomi Miio is driven by hand. */
const SERVICES: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  vacuum: { start: {}, pause: {}, stop: {}, return_to_base: {}, locate: {}, send_command: {} },
  xiaomi_miio: {
    vacuum_remote_control_start: {},
    vacuum_remote_control_move: {},
    vacuum_remote_control_move_step: {},
    vacuum_remote_control_stop: {},
  },
};
const withServices = (hass: HomeAssistant): HomeAssistant => ({ ...hass, services: SERVICES });

/** A frame of one card, its house the robot's. */
const frame = (title: string, card: Record<string, unknown>, width?: number): FrameSpec => ({
  title,
  ...(width ? { width } : {}),
  hass: withServices,
  cards: [card as FrameSpec['cards'][number]],
});

/** The robot as the issue writes its parts (#284): its battery first, its suction over its commands, its pad last. */
const ISSUE = {
  type: VACUUM,
  entity: 'vacuum.pt_robot',
  area_entity: 'sensor.pt_robot_area',
  duration_entity: 'sensor.pt_robot_time',
  sections: ['head', 'battery', 'readouts', 'suction', 'controls', 'drive'],
};
/** The robot with its keys and its rounds, in its own order. */
const KEYED = {
  type: VACUUM,
  entity: 'vacuum.pt_robot',
  buttons: ROBOT_KEYS,
  quick_actions: ROBOT_ROUNDS,
};

/** The front door's keys: the porch light, the intercom's door release, the hall light on a script. */
const DOOR_KEYS = [
  { entity: 'light.pt_porch', name: 'Porch', icon: 'fluvy:bulb' },
  { entity: 'button.pt_intercom_open', name: 'Intercom', icon: 'fluvy:bell', confirm: true },
  { entity: 'script.pt_welcome_home', name: 'Welcome', icon: 'fluvy:home' },
];
/** Its rounds: the door itself, the lock's battery, the porch's motion. */
const DOOR_ROUNDS = [
  'binary_sensor.pt_front_door',
  { entity: 'sensor.pt_lock_battery', icon: 'fluvy:battery' },
  'binary_sensor.pt_porch_motion',
];
/** The alarm's keys: the house locked up and its lights out, a script each. */
const ALARM_KEYS = [
  { entity: 'script.pt_lock_up', name: 'Lock up', icon: 'fluvy:lock' },
  { entity: 'script.pt_lights_out', name: 'Lights out', icon: 'fluvy:moon' },
  { entity: 'switch.pt_siren', name: 'Siren', icon: 'fluvy:bell' },
];
/** Its rounds: the ways in and the hallway's motion. */
const ALARM_ROUNDS = [
  'binary_sensor.pt_front_door',
  'binary_sensor.pt_back_door',
  'binary_sensor.pt_garage_door',
  'binary_sensor.pt_kitchen_window',
  'binary_sensor.pt_hall_motion',
];

const frames: FrameSpec[] = [
  frame('Vacuum · the issue’s order, its pad a part of its own', ISSUE),
  frame('Vacuum · its keys under its commands, its rounds at its foot', KEYED),
  frame('Vacuum · driven, its keys under the pad', { ...KEYED, show_drive: true, _drive: true }),
  frame('Vacuum · its head under its readouts, the rounds saying their states', {
    ...KEYED,
    area_entity: 'sensor.pt_robot_area',
    duration_entity: 'sensor.pt_robot_time',
    show_quick_states: true,
    sections: ['readouts', 'head', 'controls', 'buttons', 'quick_actions', 'battery'],
  }),
  {
    title: 'Vacuum · compact, its keys and its rounds',
    width: 392,
    hass: withServices,
    cards: [
      {
        type: VACUUM,
        entity: 'vacuum.pt_robot',
        variant: 'compact',
        buttons: ROBOT_KEYS.slice(0, 2),
        cols: 6,
      },
      {
        type: VACUUM,
        entity: 'vacuum.pt_robot',
        variant: 'compact',
        quick_actions: ROBOT_ROUNDS.slice(0, 3),
        sections: ['quick_actions', 'head', 'controls'],
        cols: 6,
      },
    ],
  },
  // a head left with nothing in it (#259) over the battery: the battery's label at the card's 20, as declared
  frame('Vacuum · no head, its battery first', {
    type: VACUUM,
    entity: 'vacuum.pt_robot',
    show_icon: 'never',
    name_lines: 0,
    subtitle: '',
    show_badge: false,
  }),
  frame('Vacuum · out of reach, at its size', {
    ...ISSUE,
    entity: 'vacuum.pt_gone',
    buttons: ROBOT_KEYS,
    quick_actions: ROBOT_ROUNDS,
    sections: [...ISSUE.sections, 'buttons', 'quick_actions'],
  }),
  {
    title: 'Lock · its keys and its rounds over its slide, the latch last',
    cards: [
      {
        type: LOCK,
        entity: 'lock.pt_front_door',
        buttons: DOOR_KEYS,
        quick_actions: DOOR_ROUNDS,
        show_quick_states: true,
        sections: ['head', 'quick_actions', 'controls', 'buttons', 'open'],
      },
    ],
  },
  {
    title: 'Lock · its keys under the slide, its rounds at its foot',
    cards: [
      {
        type: LOCK,
        entity: 'lock.pt_front_door',
        buttons: DOOR_KEYS,
        quick_actions: DOOR_ROUNDS,
        rows: ['sensor.pt_lock_battery'],
      },
    ],
  },
  {
    title: 'Lock · compact, the slide first',
    width: 392,
    cards: [
      {
        type: LOCK,
        entity: 'lock.pt_front_door',
        variant: 'compact',
        quick_actions: DOOR_ROUNDS,
        sections: ['controls', 'head', 'quick_actions'],
        cols: 6,
      },
      {
        type: LOCK,
        entity: 'lock.pt_back_door',
        variant: 'compact',
        buttons: DOOR_KEYS.slice(0, 2),
        cols: 6,
      },
    ],
  },
  {
    title: 'Alarm · its rounds over its modes, its keys under them',
    cards: [
      {
        type: ALARM,
        entity: 'alarm_control_panel.pt_house',
        buttons: ALARM_KEYS,
        quick_actions: ALARM_ROUNDS,
        sections: ['head', 'quick_actions', 'modes', 'buttons'],
      },
    ],
  },
  {
    title: 'Alarm · compact, its rounds at its foot, no head',
    width: 392,
    cards: [
      {
        type: ALARM,
        entity: 'alarm_control_panel.pt_house',
        variant: 'compact',
        quick_actions: ALARM_ROUNDS,
        sections: ['modes', 'quick_actions'],
      },
    ],
  },
  {
    title: 'Lock and alarm · out of reach, at their sizes',
    cards: [
      {
        type: LOCK,
        entity: 'lock.pt_gone',
        buttons: DOOR_KEYS,
        quick_actions: DOOR_ROUNDS,
        sections: ['head', 'quick_actions', 'controls', 'buttons', 'open'],
      },
      {
        type: ALARM,
        entity: 'alarm_control_panel.pt_gone',
        buttons: ALARM_KEYS,
        quick_actions: ALARM_ROUNDS,
        sections: ['head', 'quick_actions', 'modes', 'buttons'],
      },
    ],
  },
  // half a section each, as a phone lays two cards side by side: the locks' heights hold there, as declared
  {
    title: 'Locks · half a section each',
    width: 360,
    heights: [152, 172],
    cards: [
      {
        type: LOCK,
        entity: 'lock.pt_front_door',
        buttons: DOOR_KEYS.slice(0, 2),
        quick_actions: DOOR_ROUNDS,
        sections: ['head', 'quick_actions', 'controls', 'buttons', 'open'],
        cols: 6,
      },
      {
        type: LOCK,
        entity: 'lock.pt_back_door',
        buttons: DOOR_KEYS.slice(1),
        sections: ['controls', 'buttons', 'head'],
        cols: 6,
      },
    ],
  },
  {
    title: 'Alarm · half a section, its modes as chips',
    width: 360,
    cards: [
      {
        type: ALARM,
        entity: 'alarm_control_panel.pt_house',
        buttons: ALARM_KEYS.slice(0, 2),
        quick_actions: ALARM_ROUNDS,
        sections: ['head', 'quick_actions', 'modes', 'buttons'],
        cols: 6,
      },
      {
        type: ALARM,
        entity: 'alarm_control_panel.pt_house',
        variant: 'compact',
        buttons: ALARM_KEYS.slice(0, 2),
        cols: 6,
      },
    ],
  },
  frame(
    'Vacuum · its keys and its rounds in a 266 column',
    { ...ISSUE, ...KEYED, sections: [...ISSUE.sections, 'buttons', 'quick_actions'] },
    266,
  ),
];

export const sheet: SheetSpec = {
  states: [
    ['vacuum.pt_robot', 'docked', robot('Robot vacuum')],
    [
      'vacuum.pt_gone',
      'unavailable',
      { friendly_name: 'Upstairs robot', supported_features: ROBOT },
    ],
    ['sensor.pt_robot_area', '42', { friendly_name: 'Cleaned area', unit_of_measurement: 'm²' }],
    ['sensor.pt_robot_time', '38', { friendly_name: 'Cleaning time', unit_of_measurement: 'min' }],
    ['button.pt_robot_empty_bin', 'unknown', { friendly_name: 'Robot vacuum Empty bin' }],
    ['button.pt_robot_wash_mop', 'unknown', { friendly_name: 'Robot vacuum Wash mop' }],
    ['switch.pt_robot_dnd', 'on', { friendly_name: 'Robot vacuum Do not disturb' }],
    ['script.pt_clean_kitchen', 'off', { friendly_name: 'Clean the kitchen' }],
    [
      'sensor.pt_robot_filter',
      '64',
      { friendly_name: 'Filter left', unit_of_measurement: '%', state_class: 'measurement' },
    ],
    [
      'sensor.pt_robot_main_brush',
      '81',
      { friendly_name: 'Main brush left', unit_of_measurement: '%', state_class: 'measurement' },
    ],
    [
      'binary_sensor.pt_robot_bin_full',
      'off',
      { friendly_name: 'Bin full', device_class: 'problem' },
    ],
    [
      'sensor.pt_robot_water',
      '45',
      { friendly_name: 'Clean water', unit_of_measurement: '%', state_class: 'measurement' },
    ],
    ['switch.pt_robot_child_lock', 'off', { friendly_name: 'Child lock' }],
    // the front door: a latch to pull back (`lock.open`), its porch and its intercom
    [
      'lock.pt_front_door',
      'locked',
      { friendly_name: 'Front door', supported_features: 1, changed_by: 'Emma' },
    ],
    ['lock.pt_back_door', 'unlocked', { friendly_name: 'Back door' }],
    ['lock.pt_gone', 'unavailable', { friendly_name: 'Garden gate', supported_features: 1 }],
    ['light.pt_porch', 'on', { friendly_name: 'Porch light', supported_color_modes: ['onoff'] }],
    ['button.pt_intercom_open', 'unknown', { friendly_name: 'Intercom Open the door' }],
    ['script.pt_welcome_home', 'off', { friendly_name: 'Welcome home' }],
    ['binary_sensor.pt_front_door', 'off', { friendly_name: 'Front door', device_class: 'door' }],
    [
      'sensor.pt_lock_battery',
      '86',
      {
        friendly_name: 'Front door lock battery',
        device_class: 'battery',
        unit_of_measurement: '%',
        state_class: 'measurement',
      },
    ],
    [
      'binary_sensor.pt_porch_motion',
      'on',
      { friendly_name: 'Porch motion', device_class: 'motion' },
    ],
    // the house's alarm, armed for the night, and its ways in
    [
      'alarm_control_panel.pt_house',
      'armed_night',
      {
        friendly_name: 'House alarm',
        supported_features: 1 | 2 | 4,
        code_format: 'number',
        changed_by: 'Oliver',
      },
    ],
    [
      'alarm_control_panel.pt_gone',
      'unavailable',
      { friendly_name: 'Garage alarm', supported_features: 1 | 2 | 4 },
    ],
    ['script.pt_lock_up', 'off', { friendly_name: 'Lock up' }],
    ['script.pt_lights_out', 'off', { friendly_name: 'Lights out' }],
    ['switch.pt_siren', 'off', { friendly_name: 'Siren' }],
    ['binary_sensor.pt_back_door', 'off', { friendly_name: 'Back door', device_class: 'door' }],
    [
      'binary_sensor.pt_garage_door',
      'on',
      { friendly_name: 'Garage door', device_class: 'garage_door' },
    ],
    [
      'binary_sensor.pt_kitchen_window',
      'off',
      { friendly_name: 'Kitchen window', device_class: 'window' },
    ],
    [
      'binary_sensor.pt_hall_motion',
      'off',
      { friendly_name: 'Hall motion', device_class: 'motion' },
    ],
  ],
  registry: {
    areas: { pt_living: { area_id: 'pt_living', name: 'Living room' } },
    entities: {
      'vacuum.pt_robot': {
        entity_id: 'vacuum.pt_robot',
        area_id: 'pt_living',
        platform: 'xiaomi_miio',
      },
      'vacuum.pt_gone': {
        entity_id: 'vacuum.pt_gone',
        area_id: 'pt_living',
        platform: 'xiaomi_miio',
      },
    },
  },
  frames,
};
