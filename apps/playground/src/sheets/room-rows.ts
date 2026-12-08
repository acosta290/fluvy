import { FluvyRoomCard } from '../../../../packages/cards/src/room/room-card.js';
import type { StateSeed } from '../hass.js';
import type { SheetSpec } from '../scenes.js';

if (!customElements.get('fluvy-room-card')) customElements.define('fluvy-room-card', FluvyRoomCard);

const ROOM = 'custom:fluvy-room-card';

/*
 * The Room card's rows of the person's choosing (#319, requested by @Gnomi2) and its robot among its quick actions
 * (#322): an English house at 21:47 — a study with its desk lamp on, its heating idle, three blinds of which the left
 * one stands 40 % open, a desk fan turning and the ceiling fan still, a speaker at rest; a living room whose five blinds
 * are two open; a bedroom whose blinds are closed; a conservatory whose blind is opening; the robot downstairs docked.
 */

type Area = 'rr_study' | 'rr_living' | 'rr_bedroom' | 'rr_conservatory';

/** A lamp, on or off. */
const lamp = (id: string, name: string, on: boolean): StateSeed => [
  `light.${id}`,
  on ? 'on' : 'off',
  {
    friendly_name: name,
    supported_color_modes: ['brightness'],
    ...(on ? { color_mode: 'brightness', brightness: 204 } : {}),
  },
];

/** A blind at a position (100 open, 0 closed), or moving. */
const blind = (id: string, name: string, position: number, moving?: 'opening'): StateSeed => [
  `cover.${id}`,
  moving ?? (position ? 'open' : 'closed'),
  {
    friendly_name: name,
    device_class: 'blind',
    current_position: position,
    supported_features: 15,
  },
];

/** A fan at a speed, or still. */
const fan = (id: string, name: string, percentage: number): StateSeed => [
  `fan.${id}`,
  percentage ? 'on' : 'off',
  { friendly_name: name, percentage, supported_features: 1 },
];

/** Every room's things, each in its area. */
const THINGS: readonly (readonly [Area | undefined, StateSeed])[] = [
  ['rr_study', lamp('rr_study_desk', 'Desk lamp', true)],
  ['rr_study', lamp('rr_study_ceiling', 'Ceiling light', false)],
  [
    'rr_study',
    [
      'climate.rr_study',
      'heat',
      {
        friendly_name: 'Study',
        hvac_modes: ['off', 'heat'],
        hvac_action: 'idle',
        current_temperature: 20.6,
        temperature: 20.5,
        supported_features: 385,
      },
    ],
  ],
  ['rr_study', blind('rr_study_left', 'Left blind', 40)],
  ['rr_study', blind('rr_study_right', 'Right blind', 0)],
  ['rr_study', blind('rr_study_skylight', 'Skylight blind', 0)],
  ['rr_study', fan('rr_study_desk_fan', 'Desk fan', 45)],
  ['rr_study', fan('rr_study_ceiling_fan', 'Ceiling fan', 0)],
  [
    'rr_study',
    [
      'media_player.rr_study',
      'idle',
      { friendly_name: 'Study speaker', supported_features: 21437 },
    ],
  ],
  [
    'rr_study',
    [
      'sensor.rr_study_temperature',
      '20.6',
      { device_class: 'temperature', unit_of_measurement: '°C', state_class: 'measurement' },
    ],
  ],
  ['rr_living', lamp('rr_living_floor', 'Floor lamp', true)],
  ['rr_living', blind('rr_living_bay_left', 'Bay window left', 100)],
  ['rr_living', blind('rr_living_bay_middle', 'Bay window middle', 60)],
  ['rr_living', blind('rr_living_bay_right', 'Bay window right', 0)],
  ['rr_living', blind('rr_living_side', 'Side window', 0)],
  ['rr_living', blind('rr_living_door', 'Garden door blind', 0)],
  ['rr_bedroom', lamp('rr_bedroom_bedside', 'Bedside lamp', false)],
  ['rr_bedroom', blind('rr_bedroom_blinds', 'Bedroom blinds', 0)],
  ['rr_bedroom', blind('rr_bedroom_curtain', 'Curtain', 0)],
  ['rr_conservatory', blind('rr_conservatory_roof', 'Roof blind', 30, 'opening')],
  ['rr_conservatory', fan('rr_conservatory_fan', 'Ceiling fan', 60)],
  // the robot downstairs, which cleans the house's areas (#322)
  [
    undefined,
    [
      'vacuum.rr_robot',
      'docked',
      { friendly_name: 'Robot', battery_level: 100, supported_features: 16384 | 8192 | 16 | 4 },
    ],
  ],
];

/** The issue's own: its rows in its order, its blinds among them. */
const STUDY = {
  type: ROOM,
  area: 'rr_study',
  variant: 'tile',
  rows: ['lights', 'climate', 'covers', 'media', 'all'],
};

/**
 * The Room card's rows of the person's choosing (#319): the issue's study, the rows it lists in its order with its
 * blinds among them; the blinds as they stand, one alone half open, two of five, none, one moving; rows of their own
 * name, icon and tap; under a photo; the robot and the thermostat among its quick actions (#322), in squares too
 * (#343); half a section. Shot at a phone's column and on a desktop, light and dark.
 */
export const sheet: SheetSpec = {
  states: THINGS.map(([, seed]) => seed),
  registry: {
    areas: {
      rr_study: { area_id: 'rr_study', name: 'Study', icon: 'mdi:desk' },
      rr_living: { area_id: 'rr_living', name: 'Living room', icon: 'mdi:sofa' },
      rr_bedroom: { area_id: 'rr_bedroom', name: 'Bedroom', icon: 'mdi:bed' },
      rr_conservatory: { area_id: 'rr_conservatory', name: 'Conservatory', icon: 'mdi:flower' },
    } as never,
    entities: Object.fromEntries(
      THINGS.flatMap(([area, [entity_id]]) =>
        area ? [[entity_id, { entity_id, area_id: area }] as const] : [],
      ),
    ),
  },
  frames: [
    // the issue's study: its blinds' row after its climate, lit while one stands open, every row opening the room
    { title: 'The study', cards: [STUDY] },
    // the blinds as they stand: two of five open, none, one moving by Home Assistant's word
    {
      title: 'Blinds as they stand',
      cards: [
        { type: ROOM, area: 'rr_living', variant: 'tile', rows: ['covers', 'lights'] },
        { type: ROOM, area: 'rr_bedroom', variant: 'tile', rows: ['covers', 'lights'] },
        { type: ROOM, area: 'rr_conservatory', variant: 'tile', rows: ['covers', 'fans'] },
      ],
    },
    // rows of their own: a name and an icon, the fans' details at a tap (no arrow then), the blinds first
    {
      title: 'Rows of their own',
      cards: [
        {
          type: ROOM,
          area: 'rr_study',
          variant: 'tile',
          rows: [
            { row: 'covers', name: 'Shutters', icon: 'mdi:blinds-horizontal' },
            {
              row: 'fans',
              name: 'Fans',
              tap_action: { action: 'more-info', entity: 'fan.rr_study_desk_fan' },
            },
            'lights',
            'all',
          ],
        },
      ],
    },
    // under the photo (the room's gradient where it has none), with its readouts
    {
      title: 'Under the photo',
      cards: [{ ...STUDY, variant: 'photo', rows: ['covers', 'fans', 'all'] }],
    },
    // its thermostat and its robot among its quick actions (#322): the robot cleans the study at a tap
    {
      title: 'Its thermostat and its robot',
      cards: [
        {
          ...STUDY,
          rows: ['lights', 'covers'],
          vacuum: 'vacuum.rr_robot',
          quick_actions: ['climate', 'vacuum'],
        },
      ],
    },
    // the square (#343) cleans its room from its line too
    {
      title: 'Its robot in squares',
      cards: [
        {
          type: ROOM,
          area: 'rr_study',
          variant: 'square',
          vacuum: 'vacuum.rr_robot',
          quick_actions: ['climate', 'vacuum'],
          cols: 6,
        },
        {
          type: ROOM,
          area: 'rr_living',
          variant: 'square',
          vacuum: 'vacuum.rr_robot',
          quick_actions: ['covers', 'vacuum'],
          cols: 6,
        },
      ],
    },
    // half a section: the rows' circles give way to their words, as tall as they declare
    {
      title: 'Halves',
      heights: [152, 172],
      cards: [
        { ...STUDY, cols: 6 },
        { type: ROOM, area: 'rr_living', variant: 'tile', rows: ['covers', 'lights'], cols: 6 },
      ],
    },
  ],
};
