import { FluvyExpanderCard } from '../../../../packages/cards/src/expander/expander-card.js';
import { FluvyMediaCard } from '../../../../packages/cards/src/media/media-card.js';
import { FluvyRoundsCard } from '../../../../packages/cards/src/rounds/rounds-card.js';
import { FluvySliderCard } from '../../../../packages/cards/src/slider/slider-card.js';
import { FluvyTemplateCard } from '../../../../packages/cards/src/template/template-card.js';
import { FluvyThermostatsCard } from '../../../../packages/cards/src/thermostats/thermostats-card.js';
import type { StateSeed } from '../hass.js';
import { defineCardWrapper } from '../hui-card.js';
import type { SheetSpec } from '../scenes.js';

// their chunks land after the page has drawn: the sheet defines the cards from their modules, as the rounds sheet
// does; the cards the Expander holds are Home Assistant's to build, whose wrapper the playground's stands in for
for (const [tag, card] of [
  ['fluvy-expander-card', FluvyExpanderCard],
  ['fluvy-media-card', FluvyMediaCard],
  ['fluvy-rounds-card', FluvyRoundsCard],
  ['fluvy-slider-card', FluvySliderCard],
  ['fluvy-template-card', FluvyTemplateCard],
  ['fluvy-thermostats-card', FluvyThermostatsCard],
] as const)
  if (!customElements.get(tag)) customElements.define(tag, card);
defineCardWrapper();

/*
 * On, and at rest (1.28). One meaning of "on" for every count, badge and head (#308, #317): a thermostat by what it is
 * doing, never a value, so the Thermostats card's head says "5 thermostats" over five idle rows, not "5 of 5 on"; a
 * head's circle in its tone only while something it counts is on, as its badge says (the Entities card's devices all
 * off, a desk lamp lit; readings alone keep their colour), and the Rounds, Helpers and Expander heads by the same rule.
 * A Room card's rows by what is on (#318): the reporter's bathroom at rest, a living room lit, heating and playing, a
 * landing whose thermostat and speaker are out of reach. The Media mini's circle lit while its player is on (#320): a
 * television on its input, a Google TV idle at its home screen, a speaker idle, a television in standby. A tile's icon
 * at rest in the accent, as ever, or grey (#321, `rest_icon: neutral`): a group of compact tiles, minis and large ones,
 * a tile of the group keeping its colour, and the Template and Slider cards' tiles. Light and dark are the page's
 * (`&mode=dark`), a phone's column `&width=360`, the evening's clock `&at=2026-09-17T19:50:00Z`.
 */

const ENTITIES = 'custom:fluvy-entities-card';
const TILES = 'custom:fluvy-tiles-card';
const ROOM = 'custom:fluvy-room-card';

/** A minute, for how long ago a state began. */
const MINUTES = 60;
/** A radiator valve: half a degree a step, heat and its own off. */
const VALVE = {
  min_temp: 5,
  max_temp: 30,
  target_temp_step: 0.5,
  hvac_modes: ['off', 'heat'],
  supported_features: 17,
};
/** A player's volume, its power and its sources. */
const TV = 4 | 8 | 128 | 256 | 2048 | 16384;
const SPEAKER = 1 | 4 | 8 | 16 | 32 | 128 | 256 | 4096 | 16384;

/** A valve in its room, heating or idle at its target, with the room's reading. */
const valve = (
  id: string,
  name: string,
  action: string,
  current: number,
  more: Record<string, unknown> = {},
): StateSeed => [
  `climate.ct_${id}`,
  'heat',
  {
    friendly_name: name,
    ...VALVE,
    temperature: 15,
    current_temperature: current,
    hvac_action: action,
    ...more,
  },
];

/** The house's five valves, every one idle in heat at 15° (the reporter's evening, #308). */
const QUIET_VALVES: readonly StateSeed[] = [
  valve('living', 'Living room', 'idle', 17.9),
  valve('office', 'Office', 'idle', 15.6),
  valve('bedroom', 'Bedroom', 'idle', 16.5),
  valve('utility', 'Utility room', 'idle', 15.3),
  valve('bathroom', 'Bathroom', 'idle', 15.9),
];
const VALVES = QUIET_VALVES.map(([id]) => id);

/** The same five on a cold morning: two heating, the bedroom's window open, the rest idle. */
const MORNING: readonly StateSeed[] = [
  valve('am_living', 'Living room', 'heating', 18.4),
  valve('am_office', 'Office', 'idle', 19.2),
  valve('am_bedroom', 'Bedroom', 'idle', 16.1, { window_open: true }),
  valve('am_utility', 'Utility room', 'idle', 17.0),
  valve('am_bathroom', 'Bathroom', 'heating', 19.6),
];

/** A switch, on or off, with its own icon. */
const switched = (id: string, name: string, on: boolean, icon: string): StateSeed => [
  `switch.ct_${id}`,
  on ? 'on' : 'off',
  { friendly_name: name, icon },
  40 * MINUTES,
];
/** A lamp that only switches. */
const lamp = (id: string, name: string, on: boolean): StateSeed => [
  `light.ct_${id}`,
  on ? 'on' : 'off',
  { friendly_name: name, supported_color_modes: ['onoff'], ...(on ? { color_mode: 'onoff' } : {}) },
  25 * MINUTES,
];
/** A reading in its class and unit. */
const reading = (
  id: string,
  name: string,
  value: string,
  unit: string,
  kind: string,
): StateSeed => [
  `sensor.ct_${id}`,
  value,
  {
    friendly_name: name,
    unit_of_measurement: unit,
    device_class: kind,
    state_class: 'measurement',
  },
];

/** The rooms a Room card is drawn for: the reporter's bathroom, a living room, a landing out of reach. */
const AREAS = [
  { area_id: 'ct_bathroom', name: 'Bathroom', icon: 'mdi:shower' },
  { area_id: 'ct_living', name: 'Living room', icon: 'mdi:sofa' },
  { area_id: 'ct_landing', name: 'Landing', icon: 'mdi:stairs' },
];
const IN_ROOMS: Readonly<Record<string, readonly string[]>> = {
  ct_bathroom: [
    'light.ct_bath_mirror',
    'light.ct_bath_ceiling',
    'light.ct_bath_shower',
    'climate.ct_bath',
    'media_player.ct_bath_speaker',
    'sensor.ct_bath_temperature',
    'sensor.ct_bath_humidity',
  ],
  ct_living: [
    'light.ct_living_floor',
    'light.ct_living_ceiling',
    'light.ct_living_shelf',
    'climate.ct_living_room',
    'media_player.ct_living_tv',
    'switch.ct_living_tv_plug',
    'sensor.ct_living_temperature',
  ],
  ct_landing: ['light.ct_landing', 'climate.ct_landing', 'media_player.ct_landing_speaker'],
};

/** A tile group's entities: a kettle and a heater on plugs, the hall's motion, the front door, the porch's light, the TV. */
const AT_REST = [
  'switch.ct_kettle',
  'switch.ct_heater',
  'binary_sensor.ct_hall_motion',
  'lock.ct_front_door',
  'light.ct_porch',
  'media_player.ct_den_tv',
];

export const sheet: SheetSpec = {
  states: [
    ...QUIET_VALVES,
    ...MORNING,
    // the office's devices, all off, and its desk lamp lit (#317)
    switched('monitor', 'Monitor', false, 'mdi:monitor'),
    switched('charger', 'Charger', false, 'mdi:power-plug-battery'),
    switched('panel', 'Panel heater', false, 'mdi:heat-wave'),
    switched('desk', 'Desk lamp', true, 'mdi:desk-lamp'),
    switched('printer', 'Printer', false, 'mdi:printer'),
    reading('office_temperature', 'Office temperature', '20.4', '°C', 'temperature'),
    reading('office_humidity', 'Office humidity', '46', '%', 'humidity'),
    reading('office_co2', 'Office CO₂', '780', 'ppm', 'carbon_dioxide'),
    // the house's helpers: guests over, the laundry's timer, the heating's comfort and its mode
    ['input_boolean.ct_guests', 'off', { friendly_name: 'Guest mode', icon: 'mdi:account-group' }],
    ['timer.ct_laundry', 'idle', { friendly_name: 'Laundry timer', duration: '0:45:00' }],
    [
      'input_number.ct_comfort',
      '21',
      {
        friendly_name: 'Comfort',
        min: 16,
        max: 24,
        step: 0.5,
        mode: 'slider',
        unit_of_measurement: '°C',
      },
    ],
    [
      'input_select.ct_mode',
      'Home',
      { friendly_name: 'House mode', options: ['Home', 'Away', 'Night'] },
    ],
    // the rooms (#318): the bathroom at rest, the living room lit, heating and playing, the landing out of reach
    lamp('bath_mirror', 'Mirror light', false),
    lamp('bath_ceiling', 'Ceiling light', false),
    lamp('bath_shower', 'Shower light', false),
    [
      'climate.ct_bath',
      'heat',
      {
        friendly_name: 'Bathroom radiator',
        ...VALVE,
        temperature: 15,
        current_temperature: 15.6,
        hvac_action: 'idle',
      },
    ],
    [
      'media_player.ct_bath_speaker',
      'idle',
      { friendly_name: 'Bathroom speaker', supported_features: SPEAKER, volume_level: 0.2 },
      3 * 3600,
    ],
    reading('bath_temperature', 'Bathroom temperature', '15.6', '°C', 'temperature'),
    reading('bath_humidity', 'Bathroom humidity', '71', '%', 'humidity'),
    lamp('living_floor', 'Floor lamp', true),
    lamp('living_ceiling', 'Ceiling light', false),
    lamp('living_shelf', 'Shelf lights', true),
    [
      'climate.ct_living_room',
      'heat',
      {
        friendly_name: 'Living room radiator',
        ...VALVE,
        temperature: 21,
        current_temperature: 20.2,
        hvac_action: 'heating',
      },
    ],
    [
      'media_player.ct_living_tv',
      'playing',
      {
        friendly_name: 'Living room TV',
        device_class: 'tv',
        supported_features: TV,
        media_title: 'Planet Earth',
        app_name: 'BBC iPlayer',
      },
      20 * MINUTES,
    ],
    switched('living_tv_plug', 'TV plug', true, 'mdi:power-socket-uk'),
    reading('living_temperature', 'Living room temperature', '20.2', '°C', 'temperature'),
    ['light.ct_landing', 'unavailable', { friendly_name: 'Landing light' }],
    ['climate.ct_landing', 'unavailable', { friendly_name: 'Landing radiator', ...VALVE }],
    ['media_player.ct_landing_speaker', 'unavailable', { friendly_name: 'Landing speaker' }],
    // the televisions and a speaker (#320)
    [
      'media_player.ct_samsung',
      'on',
      {
        friendly_name: 'Samsung QN93B 55"',
        device_class: 'tv',
        supported_features: TV,
        source: 'HDMI 1',
        source_list: ['TV', 'HDMI 1', 'HDMI 2'],
      },
      35 * MINUTES,
    ],
    [
      'media_player.ct_google_tv',
      'idle',
      {
        friendly_name: 'Google TV',
        device_class: 'tv',
        supported_features: TV,
        app_name: 'com.google.android.apps.tv.launcherx',
      },
      12 * MINUTES,
    ],
    [
      'media_player.ct_kitchen_speaker',
      'idle',
      { friendly_name: 'Kitchen speaker', supported_features: SPEAKER, volume_level: 0.35 },
      2 * 3600,
    ],
    [
      'media_player.ct_bedroom_tv',
      'standby',
      { friendly_name: 'Bedroom TV', device_class: 'tv', supported_features: TV },
      9 * 3600,
    ],
    // a group of tiles at rest (#321): the kettle off, the heater on, the hall clear, the door locked, the porch dark
    switched('kettle', 'Kettle', false, 'mdi:kettle'),
    switched('heater', 'Heater', true, 'mdi:radiator'),
    [
      'binary_sensor.ct_hall_motion',
      'off',
      { friendly_name: 'Hall', device_class: 'motion' },
      6 * MINUTES,
    ],
    ['lock.ct_front_door', 'locked', { friendly_name: 'Door' }, 2 * 3600],
    lamp('porch', 'Porch', false),
    [
      'media_player.ct_den_tv',
      'off',
      { friendly_name: 'Den TV', device_class: 'tv', supported_features: TV, volume_level: 0.3 },
      5 * 3600,
    ],
  ],
  registry: {
    entities: Object.fromEntries(
      Object.entries(IN_ROOMS).flatMap(([area_id, ids]) =>
        ids.map((entity_id) => [entity_id, { entity_id, area_id }] as const),
      ),
    ),
    areas: Object.fromEntries(AREAS.map((area) => [area.area_id, { ...area, picture: null }])),
  },
  frames: [
    // #308: five valves idle in heat, as every row says: no longer "5 of 5 on"
    {
      title: 'Thermostats · five idle in their mode, none counted on (#308)',
      cards: [
        {
          type: 'custom:fluvy-thermostats-card',
          title: 'Thermostats',
          show_count: true,
          show_average: true,
          thermostats: VALVES,
        },
      ],
    },
    {
      title: 'Thermostats · two heating, a window open (#308)',
      cards: [
        {
          type: 'custom:fluvy-thermostats-card',
          title: 'Thermostats',
          show_count: true,
          show_average: true,
          thermostats: MORNING.map(([id]) => id),
        },
      ],
    },
    // #317: the head's circle says what its badge says
    {
      title: 'Entities · everything off, then the desk lamp on (#317)',
      cards: [
        {
          type: ENTITIES,
          title: 'Devices',
          subtitle: 'Office',
          icon: 'mdi:devices',
          show_count: true,
          rows: ['switch.ct_monitor', 'switch.ct_charger', 'switch.ct_panel'],
        },
        {
          type: ENTITIES,
          title: 'Devices',
          subtitle: 'Study',
          icon: 'mdi:devices',
          show_count: true,
          rows: ['switch.ct_desk', 'switch.ct_printer', 'switch.ct_charger'],
        },
      ],
    },
    {
      title: 'Entities · readings alone keep their colour (#317)',
      cards: [
        {
          type: ENTITIES,
          title: 'Office air',
          icon: 'mdi:air-filter',
          rows: [
            'sensor.ct_office_temperature',
            'sensor.ct_office_humidity',
            'sensor.ct_office_co2',
          ],
        },
      ],
    },
    {
      title: 'Heads · Rounds, Helpers and Expander quiet while nothing is on (#317)',
      cards: [
        {
          type: 'custom:fluvy-rounds-card',
          title: 'Office',
          items: ['switch.ct_monitor', 'switch.ct_charger', 'switch.ct_panel', 'switch.ct_printer'],
        },
        {
          type: 'custom:fluvy-helpers-card',
          title: 'House',
          rows: ['input_boolean.ct_guests', 'timer.ct_laundry', 'input_select.ct_mode'],
        },
        {
          type: 'custom:fluvy-expander-card',
          title: 'Office',
          icon: 'mdi:desk',
          entities: ['switch.ct_monitor', 'switch.ct_charger', 'switch.ct_panel'],
          remember: 'off',
          cards: [
            { type: TILES, size: 'compact', tiles: ['switch.ct_monitor', 'switch.ct_charger'] },
          ],
        },
      ],
    },
    // #318: each row in its tone only while it is on
    {
      title: 'Room · the bathroom at rest (#318)',
      cards: [{ type: ROOM, area: 'ct_bathroom', variant: 'tile', show_action: true }],
    },
    {
      title: 'Room · lit, heating and playing; a landing out of reach (#318)',
      cards: [
        { type: ROOM, area: 'ct_living', variant: 'tile', show_action: true },
        { type: ROOM, area: 'ct_landing', variant: 'tile', show_action: true },
      ],
    },
    // #320: a television on, or idle at its home screen, is lit
    {
      title: 'Media · televisions on, a speaker idle, a television in standby (#320)',
      cards: [
        'media_player.ct_samsung',
        'media_player.ct_google_tv',
        'media_player.ct_kitchen_speaker',
        'media_player.ct_bedroom_tv',
      ].map((entity) => ({
        type: 'custom:fluvy-media-card',
        entity,
        variant: 'mini',
        controls: ['volume'],
      })),
    },
    // #321: a tile's icon at rest, the accent as ever, then grey
    {
      title: 'Tiles · icons at rest in the accent, as ever (#321)',
      cards: [{ type: TILES, size: 'compact', tiles: AT_REST }],
    },
    {
      title: 'Tiles · icons at rest grey (#321)',
      cards: [{ type: TILES, size: 'compact', rest_icon: 'neutral', tiles: AT_REST }],
    },
    {
      title: 'Tiles · grey at rest, the front door kept in its colour (#321)',
      cards: [
        {
          type: TILES,
          size: 'mini',
          rest_icon: 'neutral',
          tiles: AT_REST.map((entity) =>
            entity === 'lock.ct_front_door' ? { entity, rest_icon: 'accent' } : entity,
          ),
        },
      ],
    },
    {
      title: 'Tiles · large, accent and grey at rest (#321)',
      cards: [
        { type: 'custom:fluvy-tile-card', entity: 'switch.ct_kettle', cols: 6 },
        {
          type: 'custom:fluvy-tile-card',
          entity: 'switch.ct_kettle',
          rest_icon: 'neutral',
          cols: 6,
        },
      ],
    },
    {
      title: 'Template and Slider · their tiles grey at rest (#321)',
      cards: [
        {
          type: 'custom:fluvy-template-card',
          entity: 'switch.ct_kettle',
          secondary: 'Boiled at 07:10',
          rest_icon: 'neutral',
        },
        {
          type: 'custom:fluvy-template-card',
          entity: 'switch.ct_heater',
          secondary: 'On until 22:00',
          rest_icon: 'neutral',
        },
        {
          type: 'custom:fluvy-slider-card',
          entity: 'media_player.ct_den_tv',
          variant: 'tile',
          rest_icon: 'neutral',
        },
      ],
    },
  ],
};
