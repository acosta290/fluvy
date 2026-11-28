import { FluvyActionsCard } from '../../../../packages/cards/src/actions/actions-card.js';
import { FluvyHelpersCard } from '../../../../packages/cards/src/helpers/helpers-card.js';
import { FluvyLockCard } from '../../../../packages/cards/src/lock/lock-card.js';
import { FluvyThermostatsCard } from '../../../../packages/cards/src/thermostats/thermostats-card.js';
import { FluvyUpdatesCard } from '../../../../packages/cards/src/updates/updates-card.js';
import type { LovelaceCardConfig } from '@fluvy/core';
import type { StateSeed } from '../hass.js';
import type { FrameSpec, SheetSpec } from '../scenes.js';

/**
 * A long list folded behind its "N more" row (#290, @Gnomi2): a kitchen's seven switches on the Entities card, three
 * shown and "4 more", and the same open ("Show less"); a list in sections, a compact one; a house's plants on the Bars
 * card, its updates, its routines one and two a line, its helpers, its thermostats as rows and as tiles, a room's
 * lights as rows, the rows under a lock. Each at a phone's column, and two folds side by side at half a section,
 * where "3 more" says "+3" and "Show less" its chevron alone wherever its words would not hold.
 */

// their chunks land after the page has drawn: the sheet defines the cards from their modules, as the inputs sheet does
const define = (tag: string, ctor: CustomElementConstructor): void => {
  if (!customElements.get(tag)) customElements.define(tag, ctor);
};
define('fluvy-helpers-card', FluvyHelpersCard);
define('fluvy-actions-card', FluvyActionsCard);
define('fluvy-updates-card', FluvyUpdatesCard);
define('fluvy-thermostats-card', FluvyThermostatsCard);
define('fluvy-lock-card', FluvyLockCard);

/** The kitchen's switches, the porch's kettle on. */
const KITCHEN = [
  ['switch.fd_kettle', 'on', 'Kettle'],
  ['switch.fd_coffee_machine', 'off', 'Coffee machine'],
  ['switch.fd_dishwasher', 'off', 'Dishwasher'],
  ['switch.fd_extractor_fan', 'off', 'Extractor fan'],
  ['switch.fd_cabinet_lights', 'on', 'Under-cabinet lights'],
  ['switch.fd_water_softener', 'on', 'Water softener'],
  ['switch.fd_wine_fridge', 'on', 'Wine fridge'],
] as const;

/** The plants' soil, two of them thirsty. */
const PLANTS = [
  ['sensor.fd_monstera', 42, 'Monstera'],
  ['sensor.fd_fiddle_leaf_fig', 18, 'Fiddle-leaf fig'],
  ['sensor.fd_calathea', 56, 'Calathea'],
  ['sensor.fd_pothos', 61, 'Pothos'],
  ['sensor.fd_snake_plant', 12, 'Snake plant'],
  ['sensor.fd_peace_lily', 47, 'Peace lily'],
] as const;

/** What waits to be installed. */
const UPDATES = [
  ['update.fd_core', 'Home Assistant Core', '2026.11.2', '2026.11.3'],
  ['update.fd_zigbee2mqtt', 'Zigbee2MQTT', '2.6.1', '2.7.0'],
  ['update.fd_esphome', 'ESPHome', '2026.10.3', '2026.11.0'],
  ['update.fd_mosquitto', 'Mosquitto broker', '6.5.1', '6.5.2'],
  ['update.fd_frigate', 'Frigate', '0.16.1', '0.16.2'],
] as const;

/** The house's routines, each last run at a moment of the evening. */
const ROUTINES = [
  ['scene.fd_good_morning', 'Good morning', 'Blinds & kitchen lights'],
  ['scene.fd_dinner', 'Dinner', 'Dining room'],
  ['script.fd_movie_night', 'Movie night', 'Living room'],
  ['script.fd_leaving_home', 'Leaving home', 'Lights, heating & lock'],
  ['scene.fd_bedtime', 'Bedtime', 'Every room'],
  ['script.fd_holiday', 'Holiday mode', 'Heating & cameras'],
] as const;

/** The house's switches of its own. */
const HELPERS = [
  ['input_boolean.fd_guest_mode', 'off', 'Guest mode'],
  ['input_boolean.fd_night_mode', 'on', 'Night mode'],
  ['input_boolean.fd_holiday', 'off', 'Holiday'],
  ['input_boolean.fd_school_run', 'on', 'School run'],
  ['input_boolean.fd_quiet_hours', 'off', 'Quiet hours'],
] as const;

/** A radiator valve in each room, three of them heating. */
const ROOMS = [
  ['climate.fd_living_room', 'Living room', 'heating', 21, 20.4],
  ['climate.fd_kitchen', 'Kitchen', 'idle', 19, 19.6],
  ['climate.fd_bedroom', 'Bedroom', 'heating', 18.5, 17.8],
  ['climate.fd_study', 'Study', 'heating', 20, 19.1],
  ['climate.fd_bathroom', 'Bathroom', 'idle', 22, 22.3],
  ['climate.fd_hallway', 'Hallway', 'idle', 17, 17.5],
] as const;

/** The dining room's lights, two of them on. */
const LIGHTS = [
  ['light.fd_pendant', 'on', 'Pendant', 180],
  ['light.fd_ceiling', 'off', 'Ceiling', 0],
  ['light.fd_wall_lights', 'off', 'Wall lights', 0],
  ['light.fd_cabinet', 'on', 'Display cabinet', 90],
  ['light.fd_floor_lamp', 'off', 'Floor lamp', 0],
] as const;

/** What stands by the front door, under its lock. */
const DOOR = [
  ['binary_sensor.fd_front_door', 'off', 'Front door', { device_class: 'door' }],
  ['binary_sensor.fd_porch_motion', 'on', 'Porch motion', { device_class: 'motion' }],
  [
    'sensor.fd_doorbell_battery',
    '78',
    'Doorbell battery',
    { unit_of_measurement: '%', device_class: 'battery' },
  ],
  ['switch.fd_porch_light', 'on', 'Porch light', {}],
  ['sensor.fd_parcel_box', 'Empty', 'Parcel box', {}],
] as const;

const states: StateSeed[] = [
  ...KITCHEN.map(([id, value, name]): StateSeed => [id, value, { friendly_name: name }, 3600]),
  ...PLANTS.map(([id, value, name]): StateSeed => [
    id,
    String(value),
    { friendly_name: name, unit_of_measurement: '%', device_class: 'moisture' },
  ]),
  ...UPDATES.map(([id, name, installed, latest]): StateSeed => [
    id,
    'on',
    {
      friendly_name: name,
      title: name,
      installed_version: installed,
      latest_version: latest,
      supported_features: 1,
      in_progress: false,
    },
    86400,
  ]),
  ...ROUTINES.map(([id, name], i): StateSeed => [
    id,
    '2026-09-17T18:30:00+00:00',
    {
      friendly_name: name,
      ...(id.startsWith('script.') ? { last_triggered: `2026-09-1${i}T07:15:00+00:00` } : {}),
    },
  ]),
  ...HELPERS.map(([id, value, name]): StateSeed => [id, value, { friendly_name: name }, 7200]),
  ...ROOMS.map(([id, name, action, target, current]): StateSeed => [
    id,
    'heat',
    {
      friendly_name: name,
      hvac_modes: ['off', 'heat'],
      hvac_action: action,
      temperature: target,
      current_temperature: current,
      min_temp: 5,
      max_temp: 30,
      target_temp_step: 0.5,
      supported_features: 1,
    },
  ]),
  ...LIGHTS.map(([id, value, name, brightness]): StateSeed => [
    id,
    value,
    {
      friendly_name: name,
      supported_color_modes: ['brightness'],
      color_mode: value === 'on' ? 'brightness' : null,
      brightness: value === 'on' ? brightness : null,
    },
  ]),
  ['lock.fd_front_door', 'locked', { friendly_name: 'Front door', supported_features: 0 }, 1800],
  ...DOOR.map(([id, value, name, more]): StateSeed => [
    id,
    value,
    { friendly_name: name, ...more },
    900,
  ]),
];

const kitchen = {
  type: 'custom:fluvy-entities-card',
  title: 'Kitchen',
  icon: 'fluvy:kitchen',
  show_count: true,
  max_rows: 3,
  entities: KITCHEN.map(([id]) => id),
};

/** A frame's own width for a fold drawn open: taller than its card declares, it is no sample of the card's height. */
const OPEN = 380;

/**
 * Two folds side by side at half a section and in the narrow columns, where each holds what it declares; and open, in
 * a frame of its own width.
 */
const halves = (
  title: string,
  left: LovelaceCardConfig,
  right: LovelaceCardConfig,
): FrameSpec[] => [
  {
    title,
    heights: [152, 172, 211, 266],
    cards: [left, right].map((card) => ({ ...card, cols: 6 })),
  },
  {
    title: `${title} · open`,
    width: OPEN,
    cards: [left, right].map((card) => ({ ...card, _unfolded: true, cols: 6 })),
  },
];

export const sheet: SheetSpec = {
  states,
  frames: [
    { title: 'Entities · folded', cards: [kitchen] },
    { title: 'Entities · open', width: OPEN, cards: [{ ...kitchen, _unfolded: true }] },
    ...halves('Entities · halves', kitchen, {
      ...kitchen,
      title: 'Utility room',
      icon: 'mdi:washing-machine',
      show_count: false,
      variant: 'compact',
      max_rows: 2,
    }),
    {
      title: 'Entities · sections',
      cards: [
        {
          type: 'custom:fluvy-entities-card',
          title: 'Kitchen',
          icon: 'fluvy:kitchen',
          max_rows: 4,
          rows: [
            { section: 'Appliances' },
            ...KITCHEN.slice(0, 4).map(([id]) => id),
            { section: 'Lights and water', line: true },
            ...KITCHEN.slice(4).map(([id]) => id),
          ],
        },
      ],
    },
    {
      title: 'Entities · compact',
      cards: [{ ...kitchen, variant: 'compact', show_count: false }],
    },
    {
      title: 'Bars · plants',
      cards: [
        {
          type: 'custom:fluvy-bars-card',
          title: 'Plants',
          icon: 'mdi:sprout',
          badge_warn: '{count} thirsty',
          max_rows: 3,
          rows: PLANTS.map(([id]) => id),
        },
      ],
    },
    ...halves(
      'Bars · halves',
      {
        type: 'custom:fluvy-bars-card',
        title: 'Plants',
        variant: 'compact',
        max_rows: 2,
        rows: PLANTS.map(([id]) => id),
      },
      {
        type: 'custom:fluvy-bars-card',
        title: 'Upstairs',
        max_rows: 2,
        rows: PLANTS.slice(2).map(([id]) => id),
      },
    ),
    {
      title: 'Updates',
      cards: [
        {
          type: 'custom:fluvy-updates-card',
          max_rows: 2,
          entities: UPDATES.map(([id]) => id),
        },
      ],
    },
    {
      title: 'Actions',
      cards: [
        {
          type: 'custom:fluvy-actions-card',
          title: 'Routines',
          max_rows: 3,
          rows: ROUTINES.map(([entity, , secondary]) => ({ entity, secondary })),
        },
      ],
    },
    {
      title: 'Actions · two a line',
      width: 720,
      cards: [
        {
          type: 'custom:fluvy-actions-card',
          title: 'Routines',
          columns: 2,
          max_rows: 4,
          rows: ROUTINES.map(([entity, , secondary]) => ({ entity, secondary })),
        },
      ],
    },
    {
      title: 'Helpers',
      cards: [
        {
          type: 'custom:fluvy-helpers-card',
          title: 'House modes',
          max_rows: 3,
          entities: HELPERS.map(([id]) => id),
        },
      ],
    },
    {
      title: 'Thermostats',
      cards: [
        {
          type: 'custom:fluvy-thermostats-card',
          title: 'Heating',
          show_count: true,
          max_rows: 3,
          thermostats: ROOMS.map(([id]) => id),
        },
      ],
    },
    {
      title: 'Thermostats · tiles',
      cards: [
        {
          type: 'custom:fluvy-thermostats-card',
          title: 'Heating',
          variant: 'tiles',
          max_rows: 4,
          thermostats: ROOMS.map(([id]) => id),
        },
      ],
    },
    {
      title: 'Room lights · rows',
      cards: [
        {
          type: 'custom:fluvy-lights-card',
          name: 'Dining room',
          icon: 'mdi:table-chair',
          variant: 'rows',
          max_rows: 3,
          lights: LIGHTS.map(([id]) => id),
        },
      ],
    },
    {
      title: 'Lock · rows',
      cards: [
        {
          type: 'custom:fluvy-lock-card',
          entity: 'lock.fd_front_door',
          max_rows: 2,
          rows: DOOR.map(([id]) => id),
        },
      ],
    },
  ],
};
