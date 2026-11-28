import { FluvyCameraCard } from '../../../../packages/cards/src/camera/camera-card.js';
import { FluvyChartCard } from '../../../../packages/cards/src/chart/chart-card.js';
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
  ['driveway', 'Drive', 'mdi:car'],
  ['garden', 'Garden', 'mdi:flower'],
  ['terrace', 'Terrace', 'mdi:table-chair'],
  ['garage', 'Garage', 'mdi:garage'],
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

/** A view's background behind see-through cards: dusk over the garden. */
const DUSK = 'linear-gradient(160deg, #1f2f4f 0%, #6f5a86 52%, #e39a72 100%)';

/**
 * The Swipe card's pages in their own words (1.27): marks that are each page's icon (#286), its name under it, read from
 * the card it holds or said by the person (`page`); the counter where they would not fit; a row as tall as the page in
 * view (`auto_height`), on a short page.
 */
export const sheet: SheetSpec = {
  states: [...STATES, ...climate.states, ...rooms.states, ...cameras.states],
  history: { 'sensor.sp_living_temperature': DAY },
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
  ],
};
