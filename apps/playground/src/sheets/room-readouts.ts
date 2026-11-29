import { FluvyRoomCard } from '../../../../packages/cards/src/room/room-card.js';
import '../editor-card.js';
import type { StateSeed } from '../hass.js';
import type { SheetSpec } from '../scenes.js';

if (!customElements.get('fluvy-room-card')) customElements.define('fluvy-room-card', FluvyRoomCard);

const room = (config: Record<string, unknown>) => ({ type: 'custom:fluvy-room-card', ...config });
const strip = (config: Record<string, unknown>) => room({ variant: 'readouts', ...config });

/*
 * The Room card's readouts alone (#292, requested by @Gnomi2): the strip of a room's readouts without its photo or its
 * name, for a phone, a wall tablet or a Nest Hub where the photo takes the room the figures want. The reporter's
 * Woonkamer as his screenshot shows it (18.2 °C, 43 %, five of its nine devices on), then an English house of four
 * rooms on an evening, each with its climate, its lights and its plugs, the living room's and the study's air and a
 * plug's power, a landing whose sensors ran out of battery and an attic with nothing in it yet.
 */

/** A room's reading: its sensor, in its class and unit. */
const reading = (id: string, value: string, kind: 'temperature' | 'humidity'): StateSeed => [
  `sensor.${id}`,
  value,
  {
    friendly_name: id.replace(/^rr_|_/g, ' ').trim(),
    device_class: kind,
    unit_of_measurement: kind === 'temperature' ? '°C' : '%',
    state_class: 'measurement',
  },
];
/** A lamp, on or off. */
const lamp = (id: string, name: string, on: boolean): StateSeed => [
  `light.${id}`,
  on ? 'on' : 'off',
  { friendly_name: name, supported_color_modes: ['onoff'] },
];
/** A plug, on or off. */
const plug = (id: string, name: string, on: boolean): StateSeed => [
  `switch.${id}`,
  on ? 'on' : 'off',
  { friendly_name: name, device_class: 'outlet' },
];
/** A sensor of its own class: the air's CO₂, a plug's power. */
const sensor = (id: string, name: string, value: string, unit: string, kind: string): StateSeed => [
  `sensor.${id}`,
  value,
  {
    friendly_name: name,
    device_class: kind,
    unit_of_measurement: unit,
    state_class: 'measurement',
  },
];

/** Each room's things, by its area. */
const THINGS: Readonly<Record<string, readonly StateSeed[]>> = {
  // the reporter's: four lights (three on), two plugs (the television's on), the television playing, a fan, blinds
  rr_woonkamer: [
    reading('rr_woonkamer_temperature', '18.2', 'temperature'),
    reading('rr_woonkamer_humidity', '43', 'humidity'),
    lamp('rr_wk_ceiling', 'Plafondlamp', true),
    lamp('rr_wk_floor', 'Staande lamp', true),
    lamp('rr_wk_reading', 'Leeslamp', false),
    lamp('rr_wk_cabinet', 'Vitrinekast', true),
    plug('rr_wk_tv_plug', 'Stekker tv', true),
    plug('rr_wk_heater', 'Kachel', false),
    ['media_player.rr_wk_tv', 'playing', { friendly_name: 'Tv', supported_features: 21437 }],
    ['fan.rr_wk_fan', 'off', { friendly_name: 'Ventilator', percentage: 0, supported_features: 1 }],
    [
      'cover.rr_wk_blinds',
      'closed',
      { friendly_name: 'Lamellen', current_position: 0, supported_features: 15 },
    ],
  ],
  rr_living: [
    reading('rr_living_temperature', '21.4', 'temperature'),
    reading('rr_living_humidity', '46', 'humidity'),
    lamp('rr_living_floor', 'Floor lamp', true),
    lamp('rr_living_ceiling', 'Ceiling light', false),
    lamp('rr_living_shelf', 'Shelf lights', true),
    plug('rr_living_tv_plug', 'TV plug', true),
    ['media_player.rr_living_tv', 'off', { friendly_name: 'TV', supported_features: 21437 }],
    sensor('rr_living_co2', 'Living room CO2', '640', 'ppm', 'carbon_dioxide'),
    sensor('rr_living_tv_power', 'TV plug power', '86.4', 'W', 'power'),
  ],
  rr_kitchen: [
    reading('rr_kitchen_temperature', '22.8', 'temperature'),
    reading('rr_kitchen_humidity', '52', 'humidity'),
    lamp('rr_kitchen_spots', 'Spots', true),
    lamp('rr_kitchen_island', 'Island pendant', false),
    plug('rr_kitchen_kettle', 'Kettle', false),
  ],
  rr_bedroom: [
    reading('rr_bedroom_temperature', '19.6', 'temperature'),
    reading('rr_bedroom_humidity', '48', 'humidity'),
    lamp('rr_bedroom_bedside', 'Bedside lamp', false),
    lamp('rr_bedroom_ceiling', 'Ceiling light', false),
    ['fan.rr_bedroom_fan', 'off', { friendly_name: 'Fan', percentage: 0, supported_features: 1 }],
  ],
  rr_study: [
    reading('rr_study_temperature', '20.5', 'temperature'),
    reading('rr_study_humidity', '44', 'humidity'),
    lamp('rr_study_desk', 'Desk lamp', true),
    plug('rr_study_monitor', 'Monitor plug', true),
    sensor('rr_study_co2', 'Study CO2', '812', 'ppm', 'carbon_dioxide'),
    sensor('rr_study_desk_power', 'Desk power', '64.2', 'W', 'power'),
  ],
  // out of reach: its sensors' batteries ran out, its lamp is unplugged
  rr_landing: [
    reading('rr_landing_temperature', 'unavailable', 'temperature'),
    reading('rr_landing_humidity', 'unavailable', 'humidity'),
    ['light.rr_landing_lamp', 'unavailable', { friendly_name: 'Landing lamp' }],
  ],
};

const AREAS = [
  { area_id: 'rr_woonkamer', name: 'Woonkamer', icon: 'mdi:sofa' },
  { area_id: 'rr_living', name: 'Living room', icon: 'mdi:sofa' },
  { area_id: 'rr_kitchen', name: 'Kitchen', icon: 'mdi:stove' },
  { area_id: 'rr_bedroom', name: 'Bedroom', icon: 'mdi:bed' },
  { area_id: 'rr_study', name: 'Study', icon: 'mdi:desk' },
  { area_id: 'rr_landing', name: 'Landing', icon: 'mdi:stairs' },
  { area_id: 'rr_attic', name: 'Attic', icon: 'mdi:home-outline' },
];

/** The four rooms of the house, each a strip with its name: half a section each, two a row. */
const FOUR = ['rr_living', 'rr_kitchen', 'rr_bedroom', 'rr_study'].map((area) =>
  strip({ area, show_name: true, path: `/fluvy-auto/room-${area}`, cols: 6 }),
);

/** The air and a plug's power beside the climate, each said by its own word and icon. */
const AIR = [
  'temperature',
  'humidity',
  { entity: 'sensor.rr_living_co2', name: 'CO₂', icon: 'mdi:molecule-co2' },
  'sensor.rr_living_tv_power',
];

export const sheet: SheetSpec = {
  states: Object.values(THINGS).flat(),
  registry: {
    entities: Object.fromEntries(
      Object.entries(THINGS).flatMap(([area_id, seeds]) =>
        seeds.map(([entity_id]) => [entity_id, { entity_id, area_id }] as const),
      ),
    ),
    areas: Object.fromEntries(AREAS.map((area) => [area.area_id, area])),
  },
  frames: [
    // #292 as asked, at a phone's column: the Woonkamer's readouts alone, then the card it was (its photo's gradient,
    // its name, the same three readouts under them)
    {
      title: 'Room · the readouts alone, as the reporter asked (#292)',
      cards: [
        strip({ area: 'rr_woonkamer' }),
        room({
          area: 'rr_woonkamer',
          variant: 'photo',
          controls: 'none',
          show_quick_actions: false,
        }),
      ],
    },
    // a grid of rooms: each strip with its room's name over it, two a row
    {
      title: 'Room · four rooms, each with its name (#292)',
      cards: FOUR,
    },
    // …on a wall tablet's wider column, where each holds its three readouts and their words
    {
      title: 'Room · four rooms on a wall tablet (#292)',
      width: 760,
      cards: FOUR,
    },
    // what the strip says, in an order of one's own: the air and the plug's power beside the climate; the lights on
    // of all the room's lights; and the same list under the photo
    {
      title: 'Room · the air and the power, the lights on (#292)',
      cards: [
        strip({ area: 'rr_living', show_name: true, readouts: AIR }),
        strip({
          area: 'rr_study',
          readouts: [
            'temperature',
            'sensor.rr_study_co2',
            { entity: 'sensor.rr_study_desk_power', decimals: 0 },
            'lights',
          ],
        }),
        room({
          area: 'rr_living',
          variant: 'photo',
          controls: 'none',
          readouts: ['temperature', 'lights', { entity: 'sensor.rr_living_co2', name: 'CO₂' }],
        }),
      ],
    },
    // its labels as asked: words (fewer readouts where they would not hold), icons, none (20 shorter)
    {
      title: 'Room · the readouts’ labels as words, icons, none (#292)',
      cards: [
        strip({ area: 'rr_living', show_name: true, readout_labels: 'words' }),
        strip({ area: 'rr_living', show_name: true, readout_labels: 'icons' }),
        strip({ area: 'rr_living', show_name: true, readout_labels: 'none' }),
      ],
    },
    // half a section and a narrow column: what does not hold gives way, the last readouts leaving past that
    {
      title: 'Room · the readouts alone in a narrow column (#292)',
      heights: [152, 172, 211, 266],
      cards: [
        strip({ area: 'rr_woonkamer', cols: 6 }),
        strip({ area: 'rr_woonkamer', show_name: true, cols: 6 }),
        strip({ area: 'rr_living', readouts: AIR, cols: 6 }),
        strip({ area: 'rr_living', show_name: true, readout_labels: 'none', cols: 6 }),
      ],
    },
    // out of reach: a dash where each figure would be, as tall; a room with nothing in it yet says so
    {
      title: 'Room · the readouts alone out of reach, and an empty room (#292)',
      cards: [
        strip({ area: 'rr_landing', show_name: true }),
        strip({ area: 'rr_landing', readouts: ['temperature', 'humidity', 'lights'] }),
        strip({ area: 'rr_attic', show_name: true }),
      ],
    },
    // the editor (1.27): how a sensor of a device the readouts list names, where it says no name of its own, over
    // them; the television's plug a device of its own in this frame
    {
      title: 'The editor · the readouts, a device’s sensor named as asked',
      // the "Edit card" dialog's width; Home Assistant's form, not a card of ours to measure
      width: 560,
      measure: false,
      hass: (house) => ({
        ...house,
        entities: {
          ...house.entities,
          'sensor.rr_living_tv_power': {
            entity_id: 'sensor.rr_living_tv_power',
            area_id: 'rr_living',
            device_id: 'rr_tv_plug',
          },
        },
        devices: {
          ...house.devices,
          rr_tv_plug: {
            id: 'rr_tv_plug',
            name: 'TV plug',
            name_by_user: null,
            area_id: 'rr_living',
          },
        },
      }),
      cards: [
        {
          type: 'custom:pg-editor-card',
          card: strip({ area: 'rr_living', show_name: true, readouts: AIR, names: 'entity' }),
        },
      ],
    },
  ],
};
