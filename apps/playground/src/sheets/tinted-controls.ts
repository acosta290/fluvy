import type { LovelaceCardConfig } from '@fluvy/core';
import type { FrameSpec, SheetSpec } from '../scenes.js';
import { BLUE } from './glass.js';
import { LINE } from './line.js';

/**
 * What a card in its state's tone keeps at rest (#287, reported by @Gnomi2): the report's own card, a thermostat heating
 * with its tint on, its modes as tiles and its presets as chips, in a phone's column; beside it untinted and in a colour
 * of its own (`card_color`); then each card that can wear a wash with what it holds at rest (a water heater's and a
 * humidifier's modes, a fan's presets, a cover's commands and favourites, a robot's commands and suction, an alarm's
 * modes, a lock's latch, a light's soft wash), two in a colour of their own (`color`: their accent's wash), see-through
 * on a view's background and on a surface read by its edges. The resting chips, tiles and keys stand off the wash by
 * their inner fill and their hairline; the one chosen in the wash's own tone (Heat on a heating card) steps up with it.
 * A full robot, fan and cover take the section (their eight columns of twelve would draw on a fraction of a pixel).
 */

const THERMOSTAT = 'custom:fluvy-thermostat-card';
const FAN = 'custom:fluvy-fan-card';
const COVER = 'custom:fluvy-cover-card';
const VACUUM = 'custom:fluvy-vacuum-card';
const ALARM = 'custom:fluvy-alarm-card';
const LOCK = 'custom:fluvy-lock-card';
const LIGHT = 'custom:fluvy-light-card';

/** The report's radiator valve: heating, its modes Off and Heat, its integration's four presets. */
const VALVE = {
  min_temp: 5,
  max_temp: 30,
  target_temp_step: 0.5,
  hvac_modes: ['off', 'heat'],
  preset_modes: ['schedule', 'comfort', 'eco', 'manual'],
};
/* cover: OPEN 1 · CLOSE 2 · SET_POSITION 4 · STOP 8 */
const BLIND = 1 | 2 | 4 | 8;
/* vacuum: PAUSE 4 · STOP 8 · RETURN_HOME 16 · FAN_SPEED 32 · BATTERY 64 · LOCATE 512 · START 8192 */
const ROBOT = 4 | 8 | 16 | 32 | 64 | 512 | 8192;
/* fan: SET_SPEED 1 · OSCILLATE 2 · PRESET_MODE 8 · TURN_OFF 16 · TURN_ON 32 */
const FAN_PRESETS = 1 | 2 | 8 | 16 | 32;

/** A blind's two favourite positions: the morning's, which it stands at, and the night's. */
const FAVOURITES = [
  { name: 'Morning', position: 60 },
  { name: 'Night', position: 0 },
];

/** The report's card, as it stood in its room view. */
const REPORT: LovelaceCardConfig = {
  type: THERMOSTAT,
  entity: 'climate.tc_living',
  variant: 'compact',
  tint: 'on',
};

/** Two cards on a line, each half the section. */
const halves = (cards: readonly LovelaceCardConfig[]): FrameSpec['cards'] =>
  cards.map((card) => ({ ...card, cols: 6 }));

/** A wide screen's section: two half cards side by side. */
const WIDE = 760;

export const sheet: SheetSpec = {
  states: [
    [
      'climate.tc_living',
      'heat',
      {
        friendly_name: 'Living room',
        ...VALVE,
        temperature: 17.5,
        current_temperature: 17.6,
        current_humidity: 40,
        preset_mode: 'schedule',
        hvac_action: 'heating',
      },
    ],
    [
      'climate.tc_study',
      'cool',
      {
        friendly_name: 'Study',
        min_temp: 16,
        max_temp: 30,
        target_temp_step: 0.5,
        hvac_modes: ['off', 'cool', 'fan_only'],
        temperature: 23,
        current_temperature: 25.4,
        current_humidity: 52,
        hvac_action: 'cooling',
        fan_modes: ['auto', 'low', 'medium', 'high'],
        fan_mode: 'auto',
      },
    ],
    [
      'water_heater.tc_tank',
      'performance',
      {
        friendly_name: 'Hot water',
        min_temp: 40,
        max_temp: 65,
        temperature: 55,
        current_temperature: 47,
        operation_list: ['off', 'eco', 'performance'],
        operation_mode: 'performance',
      },
    ],
    [
      'humidifier.tc_nursery',
      'on',
      {
        friendly_name: 'Nursery humidifier',
        min_humidity: 30,
        max_humidity: 70,
        humidity: 50,
        current_humidity: 43,
        available_modes: ['normal', 'eco', 'sleep'],
        mode: 'normal',
        action: 'humidifying',
      },
    ],
    [
      'fan.tc_bedroom',
      'on',
      {
        friendly_name: 'Bedroom fan',
        supported_features: FAN_PRESETS,
        percentage: 50,
        percentage_step: 25,
        oscillating: true,
        preset_modes: ['auto', 'breeze', 'sleep'],
        preset_mode: 'breeze',
      },
    ],
    [
      'cover.tc_blind',
      'open',
      {
        friendly_name: 'Living room blind',
        device_class: 'blind',
        supported_features: BLIND,
        current_position: 60,
      },
    ],
    [
      'vacuum.tc_robot',
      'cleaning',
      {
        friendly_name: 'Robot vacuum',
        supported_features: ROBOT,
        battery_level: 76,
        fan_speed: 'standard',
        fan_speed_list: ['quiet', 'standard', 'turbo', 'max'],
      },
    ],
    [
      'alarm_control_panel.tc_house',
      'armed_away',
      {
        friendly_name: 'House alarm',
        supported_features: 1 | 2 | 4,
        code_format: null,
        code_arm_required: false,
      },
    ],
    [
      'lock.tc_front',
      'unlocked',
      { friendly_name: 'Front door', changed_by: 'Marta', supported_features: 1 },
    ],
    [
      'light.tc_reading',
      'on',
      {
        friendly_name: 'Reading lamp',
        brightness: 178,
        color_mode: 'color_temp',
        color_temp_kelvin: 2700,
        min_color_temp_kelvin: 2200,
        max_color_temp_kelvin: 6500,
        supported_color_modes: ['color_temp'],
      },
    ],
  ],
  frames: [
    // the report: a phone's column, its radiator heating with its tint on
    { title: 'Thermostat · heating, tinted (the report)', width: 412, cards: [REPORT] },
    {
      title: 'Thermostat · untinted, tinted, its own colour',
      width: WIDE,
      cards: [
        { ...REPORT, tint: 'off', cols: 6 },
        { ...REPORT, cols: 6 },
        { ...REPORT, tint: 'off', card_color: 'red', cols: 12 },
      ],
    },
    {
      title: 'Thermostat · cooling, its modes as chips; a water heater',
      width: WIDE,
      cards: halves([
        { type: THERMOSTAT, entity: 'climate.tc_study', variant: 'compact', tint: 'on' },
        { type: THERMOSTAT, entity: 'water_heater.tc_tank', variant: 'compact', tint: 'on' },
      ]),
    },
    {
      title: 'Thermostat · a humidifier; on its dial',
      width: WIDE,
      cards: [
        {
          type: THERMOSTAT,
          entity: 'humidifier.tc_nursery',
          variant: 'compact',
          tint: 'on',
          cols: 6,
        },
        { type: THERMOSTAT, entity: 'climate.tc_living', tint: 'on', cols: 12 },
      ],
    },
    {
      title: 'Fan and cover · tinted',
      width: WIDE,
      cards: [
        { type: FAN, entity: 'fan.tc_bedroom', tint: 'on' },
        { type: COVER, entity: 'cover.tc_blind', tint: 'on', favorites: FAVOURITES },
      ],
    },
    {
      title: 'Vacuum and alarm · tinted',
      width: WIDE,
      cards: [
        { type: VACUUM, entity: 'vacuum.tc_robot', tint: 'on' },
        { type: ALARM, entity: 'alarm_control_panel.tc_house', tint: 'on', cols: 6 },
      ],
    },
    {
      title: 'Lock and light · tinted',
      width: WIDE,
      cards: halves([
        { type: LOCK, entity: 'lock.tc_front', tint: 'on' },
        { type: LIGHT, entity: 'light.tc_reading', tint: 'on', tint_strength: 'soft' },
      ]),
    },
    // a card's own colour stands in for its accent: its wash is of it, and what is chosen in it steps off it
    {
      title: 'Vacuum and cover · in a colour of their own, tinted',
      width: WIDE,
      cards: [
        { type: VACUUM, entity: 'vacuum.tc_robot', tint: 'on', color: 'purple' },
        { type: COVER, entity: 'cover.tc_blind', tint: 'on', color: 'teal', favorites: FAVOURITES },
      ],
    },
    {
      title: 'See-through · tinted at 60 %',
      width: WIDE,
      backdrop: BLUE,
      cards: [
        { ...REPORT, card_opacity: 60, cols: 6 },
        { type: FAN, entity: 'fan.tc_bedroom', tint: 'on', card_opacity: 60 },
      ],
    },
    {
      title: 'E-ink · tinted',
      width: WIDE,
      palette: LINE,
      cards: [
        { ...REPORT, cols: 6 },
        { type: FAN, entity: 'fan.tc_bedroom', tint: 'on' },
      ],
    },
  ],
};
