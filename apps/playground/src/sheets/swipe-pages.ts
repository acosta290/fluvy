import { FluvyCameraCard } from '../../../../packages/cards/src/camera/camera-card.js';
import { FluvyChartCard } from '../../../../packages/cards/src/chart/chart-card.js';
import { FluvyChipsCard } from '../../../../packages/cards/src/chips/chips-card.js';
import { FluvyCoverCard } from '../../../../packages/cards/src/cover/cover-card.js';
import { FluvyOpeningsCard } from '../../../../packages/cards/src/openings/openings-card.js';
import { FluvyRoomCard } from '../../../../packages/cards/src/room/room-card.js';
import { FluvySwipeCard } from '../../../../packages/cards/src/swipe/swipe-card.js';
import '../../../../packages/cards/src/swipe/english.js';
import { FluvyTileCard } from '../../../../packages/cards/src/tile/tile-card.js';
import type { StateSeed } from '../hass.js';
import { defineCardWrapper } from '../hui-card.js';
import type { SheetSpec } from '../scenes.js';
import { sheet as cameras } from './cameras.js';
import { sheet as climate } from './climate.js';
import { sheet as rooms } from './rooms.js';

// its chunk lands after the page has drawn: the sheet defines the card from its module, as the Swipe card's sheet does
const define = (tag: string, element: CustomElementConstructor): void => {
  if (!customElements.get(tag)) customElements.define(tag, element);
};
define('fluvy-swipe-card', FluvySwipeCard);
define('fluvy-room-card', FluvyRoomCard);
define('fluvy-camera-card', FluvyCameraCard);
define('fluvy-chart-card', FluvyChartCard);
define('fluvy-chips-card', FluvyChipsCard);
define('fluvy-cover-card', FluvyCoverCard);
define('fluvy-openings-card', FluvyOpeningsCard);
define('fluvy-tile-card', FluvyTileCard);
defineCardWrapper();

const SWIPE = 'custom:fluvy-swipe-card';
const NOW = '2026-09-17T21:47:12';

/** A swipe card of `cards`, nothing kept between two looks at the sheet. */
const swipe = (cards: readonly Record<string, unknown>[], extra: Record<string, unknown> = {}) => ({
  type: SWIPE,
  remember: 'off',
  cards,
  ...extra,
});

/** #286's reporter's carousel: the bedroom's humidifier, the living room's air conditioner and its radiator. */
const thermostat = (entity: string, extra: Record<string, unknown> = {}) => ({
  type: 'custom:fluvy-thermostat-card',
  entity,
  ...extra,
});
const CLIMATE = [
  thermostat('humidifier.bedroom'),
  thermostat('climate.living_ac', { name: 'Air conditioner' }),
  thermostat('climate.living', { name: 'Radiator' }),
];

/** The rooms of the flat, from the rooms sheet: each names its area, whose name and icon its mark says. */
const ROOMS = [
  { type: 'custom:fluvy-room-card', area: 'rm_living', path: '/fluvy-auto/room-rm_living' },
  { type: 'custom:fluvy-room-card', area: 'rm_kitchen' },
  { type: 'custom:fluvy-room-card', area: 'rm_bedroom' },
];

/** The four cameras round the house, each page in words of the person's own. */
const CAMERAS = [
  ['driveway', 'Drive', 'car'],
  ['garden', 'Garden', 'leaf'],
  ['terrace', 'Terrace', 'mdi:umbrella-outline'],
  ['garage', 'Garage', 'garage'],
].map(([name, words, icon]) => ({
  type: 'custom:fluvy-camera-card',
  entity: `camera.cm_${name}`,
  page: { name: words, icon },
}));

type Attributes = Record<string, unknown>;
const lamp = (name: string, level?: number): Attributes => ({
  friendly_name: name,
  supported_color_modes: ['brightness'],
  ...(level === undefined
    ? {}
    : { color_mode: 'brightness', brightness: Math.round((level / 100) * 255) }),
});

/** The evening's lamps and switches. */
const STATES: readonly StateSeed[] = [
  ['light.sp_sofa', 'on', lamp('Sofa lamp', 62)],
  ['light.sp_desk', 'off', lamp('Desk lamp')],
  ['light.sp_hall', 'on', lamp('Hall', 30)],
  ['light.sp_porch', 'off', lamp('Porch')],
  ['switch.sp_kettle', 'off', { friendly_name: 'Kettle' }],
  ['switch.sp_fan', 'on', { friendly_name: 'Bathroom fan' }],
  [
    'sensor.sp_living_temperature',
    '21.4',
    {
      friendly_name: 'Living room temperature',
      unit_of_measurement: '°C',
      device_class: 'temperature',
      state_class: 'measurement',
    },
  ],
  [
    'sensor.sp_grid_power',
    '-1120',
    {
      friendly_name: 'Grid power',
      unit_of_measurement: 'W',
      device_class: 'power',
      state_class: 'measurement',
    },
  ],
];

const sensor = (name: string, unit: string, deviceClass: string): Attributes => ({
  friendly_name: name,
  unit_of_measurement: unit,
  device_class: deviceClass,
  state_class: 'measurement',
});
const BLIND = { device_class: 'blind', supported_features: 15 };
const pane = (name: string): Attributes => ({ friendly_name: name, device_class: 'window' });

/** #291's photograph: the flat's climate, its blinds and its windows, an evening in September. */
const ROOM_STATES: readonly StateSeed[] = [
  ['sensor.sp_indoors', '22.8', sensor('Indoors', '°C', 'temperature')],
  ['sensor.sp_outdoors', '17.2', sensor('Outdoors', '°C', 'temperature')],
  [
    'cover.sp_living_blinds',
    'open',
    { friendly_name: 'Living room blinds', current_position: 60, ...BLIND },
  ],
  [
    'cover.sp_bedroom_blinds',
    'closed',
    { friendly_name: 'Bedroom blinds', current_position: 0, ...BLIND },
  ],
  [
    'cover.sp_study_blinds',
    'open',
    { friendly_name: 'Study blinds', current_position: 100, ...BLIND },
  ],
  ['binary_sensor.sp_kitchen_window', 'on', pane('Kitchen window')],
  ['binary_sensor.sp_living_window', 'off', pane('Living room window')],
  ['binary_sensor.sp_bedroom_window', 'off', pane('Bedroom window')],
];

/** Each of the house's switches as a compact tile of its own. */
const ONE_EACH = [
  'light.sp_sofa',
  'light.sp_desk',
  'light.sp_hall',
  'light.sp_porch',
  'switch.sp_kettle',
  'switch.sp_fan',
].map((entity) => ({ type: 'custom:fluvy-tile-card', entity, size: 'compact' }));

/** A day of the living room's temperature, half an hour a reading up to the evening. */
const DAY = Array.from({ length: 44 }, (_unused, i) => {
  const hour = i / 2;
  return Math.round((20.5 + 1.8 * Math.exp(-((hour - 16) ** 2) / 10)) * 10) / 10;
});

/** Pages of three heights: the radiator's dial, a compact tile, the day's chart. */
const HEIGHTS = [
  thermostat('climate.living', { name: 'Radiator' }),
  { type: 'custom:fluvy-tile-card', entity: 'light.sp_sofa', size: 'compact' },
  {
    type: 'custom:fluvy-chart-card',
    _now: NOW,
    title: 'Living room',
    icon: 'thermo',
    series: [{ entity: 'sensor.sp_living_temperature' }],
  },
];

/** A day indoors and out, half an hour a reading: the heating's morning, the afternoon's sun, the night's chill. */
const INDOORS = Array.from({ length: 44 }, (_unused, i) => {
  const hour = i / 2;
  return (
    Math.round(
      (21.2 + 1.6 * Math.exp(-((hour - 7) ** 2) / 3) + 0.9 * Math.exp(-((hour - 17) ** 2) / 8)) *
        10,
    ) / 10
  );
});
const OUTDOORS = Array.from({ length: 44 }, (_unused, i) => {
  const hour = i / 2;
  return Math.round((12.5 + 7.5 * Math.exp(-((hour - 15) ** 2) / 14)) * 10) / 10;
});

/**
 * #291's three pages, each with its id: the day's climate (the tallest, as in the photograph), the blinds, the
 * windows.
 */
const CLIMATE_PAGE = {
  type: 'custom:fluvy-chart-card',
  _now: NOW,
  title: 'Climate',
  icon: 'thermo',
  series: [
    { entity: 'sensor.sp_indoors', name: 'Indoors' },
    { entity: 'sensor.sp_outdoors', name: 'Outdoors' },
  ],
  page: { id: 'climate' },
};
const BLINDS_PAGE = {
  type: 'custom:fluvy-cover-card',
  entity: 'cover.sp_living_blinds',
  name: 'Blinds',
  page: { id: 'blinds' },
};
const WINDOWS_PAGE = {
  type: 'custom:fluvy-openings-card',
  title: 'Windows',
  icon: 'window',
  entities: [
    'binary_sensor.sp_kitchen_window',
    'binary_sensor.sp_living_window',
    'binary_sensor.sp_bedroom_window',
  ],
  page: { id: 'windows' },
};
const MOCKUP = [CLIMATE_PAGE, BLINDS_PAGE, WINDOWS_PAGE];

/** The Chips card as a header of the person's: each chip's tap asks for its page by its id. */
const asks = (page: string) => ({
  tap_action: { action: 'fire-dom-event', fluvy_swipe: { page } },
});
const OWN_HEADER = {
  type: 'custom:fluvy-chips-card',
  show_name: false,
  chips: [
    { name: 'Climate', icon: 'thermo', ...asks('climate') },
    { name: 'Blinds', icon: 'blinds', ...asks('blinds') },
    { name: 'Windows', icon: 'window', ...asks('windows') },
  ],
};

/** The flat's rooms and its climate, a wall's carousel. */
const WALL = [...ROOMS, CLIMATE_PAGE, BLINDS_PAGE, WINDOWS_PAGE];

/** The grid at the meter, in W: the panels on the roof sending the afternoon's sun out, a kettle's evening. */
const GRID_POWER = Array.from({ length: 44 }, (_unused, i) => {
  const hour = i / 2;
  return Math.round(
    420 - 2600 * Math.exp(-((hour - 14) ** 2) / 8) + 900 * Math.exp(-((hour - 19) ** 2) / 2),
  );
});

/**
 * A lamp, a thermometer and the grid's gauge, the gauge the tallest page and the furthest: as a real Home Assistant
 * showed the card growing the first time a chip turned to it, never built until then.
 */
const FAR_TALLEST = [
  { type: 'custom:fluvy-light-card', entity: 'light.sp_sofa' },
  { type: 'custom:fluvy-sensor-card', entity: 'sensor.sp_living_temperature', name: 'Living room' },
  {
    type: 'custom:fluvy-gauge-card',
    entity: 'sensor.sp_grid_power',
    name: 'Grid',
    min: -3000,
    max: 3000,
  },
];

/** A view's background behind see-through cards: dusk over the garden. */
const DUSK = 'linear-gradient(160deg, #1f2f4f 0%, #6f5a86 52%, #e39a72 100%)';

/**
 * The Swipe card's pages in their own words (1.27): marks that are each page's icon (#286), its name under it, read from
 * the card it holds or said by the person (`page`); the counter where they would not fit; a row as tall as the page in
 * view (`auto_height`), on a short page.
 */
export const sheet: SheetSpec = {
  states: [...STATES, ...ROOM_STATES, ...climate.states, ...rooms.states, ...cameras.states],
  history: {
    'sensor.sp_living_temperature': DAY,
    'sensor.sp_indoors': INDOORS,
    'sensor.sp_outdoors': OUTDOORS,
    'sensor.sp_grid_power': GRID_POWER,
  },
  registry: {
    entities: { ...rooms.registry?.entities, ...cameras.registry?.entities },
    devices: { ...rooms.registry?.devices, ...cameras.registry?.devices },
    areas: { ...rooms.registry?.areas, ...cameras.registry?.areas },
    ...(rooms.registry?.floors ? { floors: rooms.registry.floors } : {}),
  },
  frames: [
    // #286's reporter's carousel: a small icon a page, the one in view lit, each its entity's
    { title: 'Marks · icons', cards: [swipe(CLIMATE, { indicators: 'icons' })] },
    // each room's icon with its name under it, its area's
    { title: 'Marks · icons and names', cards: [swipe(ROOMS, { indicators: 'labels' })] },
    {
      title: 'Marks · icons and names · plain',
      cards: [swipe(ROOMS, { indicators: 'labels', style: 'plain' })],
    },
    // the cameras in the person's own words, going round
    {
      title: 'Marks · a page’s own words',
      cards: [swipe(CAMERAS, { indicators: 'labels', loop: true })],
    },
    // more pages than half a section holds icons for: the counter, as for the bars
    {
      title: 'Marks · the counter where they would not fit',
      heights: [152, 172],
      cards: [
        { ...swipe(ONE_EACH, { indicators: 'icons' }), cols: 6 },
        { ...swipe(ONE_EACH.slice(0, 3), { indicators: 'icons' }), cols: 6 },
      ],
    },
    // as tall as the page in view: the short tile's page, the dial's and the chart's
    {
      title: 'As tall as the page · a short one',
      cards: [swipe(HEIGHTS, { auto_height: true, indicators: 'icons', start: 2 })],
    },
    {
      title: 'As tall as the page · a tall one',
      cards: [swipe(HEIGHTS, { auto_height: true, indicators: 'icons' })],
    },
    {
      title: 'Marks · see-through',
      backdrop: DUSK,
      cards: [swipe(ROOMS, { indicators: 'labels', card_opacity: 60 })],
    },
    // #291's two mockups: a round a page across the card's top, the one in view lit with its ring; a chip a page
    // filling the row, the one in view filled; the bars under both
    { title: 'Header · rounds', cards: [swipe(MOCKUP, { header: 'rounds' })] },
    { title: 'Header · chips', cards: [swipe(MOCKUP, { header: 'chips' })] },
    {
      title: 'Header · the two mockups side by side',
      width: 1000,
      dashboard: false,
      cards: [
        { ...swipe(MOCKUP, { header: 'rounds' }), cols: 6 },
        { ...swipe(MOCKUP, { header: 'chips' }), cols: 6 },
      ],
    },
    // their names: beside a chip's icon, under a round's; under the pages, the bars left out
    {
      title: 'Header · chips and their names',
      cards: [swipe(MOCKUP, { header: 'chips', header_names: true, show_indicators: false })],
    },
    {
      title: 'Header · rounds and their names, under the pages',
      cards: [
        swipe(MOCKUP, {
          header: 'rounds',
          header_names: true,
          header_position: 'bottom',
          show_indicators: false,
        }),
      ],
    },
    // on the page, each card its own surface
    {
      title: 'Header · on the page',
      cards: [
        swipe(MOCKUP, { header: 'chips', style: 'plain', start: 2 }),
        swipe(MOCKUP, { header: 'rounds', style: 'plain', header_names: true, start: 3 }),
      ],
    },
    // a header of the person's: the Chips card, whose taps ask for a page by its id; the bars mark the page in view
    {
      title: 'Header · a card of your own',
      cards: [swipe(MOCKUP, { header: OWN_HEADER })],
    },
    {
      title: 'Header · see-through',
      backdrop: DUSK,
      cards: [swipe(MOCKUP, { header: 'chips', card_opacity: 60 })],
    },
    // as tall as the page in view, under the header
    {
      title: 'Header · as tall as the page',
      cards: [swipe(MOCKUP, { header: 'rounds', auto_height: true, start: 3 })],
    },
    // a wall's carousel: the rooms and the climate, a round each and its name
    {
      title: 'Header · a wall',
      width: 1400,
      cards: [swipe(WALL, { header: 'rounds', header_names: true, show_indicators: false })],
    },
    // more pages than a phone's line holds: two lines, balanced
    {
      title: 'Header · two lines of rounds',
      cards: [swipe([...WALL, ...ONE_EACH.slice(0, 2)], { header: 'rounds' })],
    },
    // its furthest page the tallest: as tall as that page from the first, so a chip's turn to it moves nothing under it
    {
      title: 'Header · the furthest page the tallest',
      cards: [swipe(FAR_TALLEST, { header: 'chips', indicators: 'icons' })],
    },
  ],
};
