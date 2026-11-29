import type { CustomPalette } from '@fluvy/tokens/runtime';
import { FluvyRoomCard } from '../../../../packages/cards/src/room/room-card.js';
import { FluvyTemplateCard } from '../../../../packages/cards/src/template/template-card.js';
import type { FrameSpec, SheetSpec } from '../scenes.js';

// their chunks land after the page has drawn: the sheet defines the cards from their modules, as the rocker's does
if (!customElements.get('fluvy-template-card'))
  customElements.define('fluvy-template-card', FluvyTemplateCard);
if (!customElements.get('fluvy-room-card')) customElements.define('fluvy-room-card', FluvyRoomCard);

/*
 * A compact tile's line of its own (1.27, Discussion #262) on real cards: a living room on four lines as a phone holds
 * it — two lamps at their own levels, the blind with its open, stop and close, the speaker with its volume — each tile
 * its own slider (`slider`) with rounds at its end (`quick_actions`); the same two a row, where the rounds give way to
 * the words and the sliders stay; asleep, out of reach and quiet; every kind a tile slides (a fan, a number, a player
 * paused and off, a blind on its way) and every set of controls (a valve, a curtain that only opens and closes, a
 * shutter shut, a robot docked and cleaning); long names, the German ones read with `&lang=de`; a name in two lines;
 * beside a tile's readouts and its rocker; a tile alone; inside a room's card and on the template card; and the same
 * line read by its edges (E-ink) and on a solid fill. Light and dark are the page's (`&mode=dark`), a phone's column
 * `&width=360`.
 */

const TILE = 'custom:fluvy-tile-card';
const TILES = 'custom:fluvy-tiles-card';
const TEMPLATE = 'custom:fluvy-template-card';
const ROOM = 'custom:fluvy-room-card';
const CONTROLS = 'controls';
const WIDTHS = [152, 172, 211, 266];

/** The E-ink palette (`palettes/community/e-ink.fluvy-palette.json`). */
const LINE: CustomPalette = {
  character: 'soft',
  base: 'neutral',
  accent: '#1f1f1f',
  surface: 'line',
};

/** A bulb that dims, at `percent`. */
const dimmed = (percent: number) => ({
  brightness: Math.round(percent * 2.55),
  supported_color_modes: ['brightness'],
  color_mode: 'brightness',
});
/** A bulb that dims, asleep. */
const DIMS = { supported_color_modes: ['brightness'] };
/** A colour bulb at `percent`, lit in `rgb`. */
const coloured = (percent: number, rgb: readonly number[]) => ({
  brightness: Math.round(percent * 2.55),
  supported_color_modes: ['hs', 'color_temp'],
  color_mode: 'hs',
  rgb_color: rgb,
});
/** A white bulb at `percent`, warm (2700 K): its colour as Home Assistant reports it beside its temperature. */
const warm = (percent: number) => ({
  brightness: Math.round(percent * 2.55),
  supported_color_modes: ['color_temp'],
  color_mode: 'color_temp',
  color_temp_kelvin: 2700,
  rgb_color: [255, 167, 87],
});
/** A cover that opens, closes, stops and takes a position; one that only opens and closes. */
const TRAVELS = 15;
const OPENS = 3;
/** A valve that opens, closes and stops. */
const VALVE = 11;
/** A player that pauses, takes a volume and mutes, skips, turns on and off, plays. */
const PLAYER = 1 | 4 | 8 | 32 | 128 | 256 | 16384;
/** A robot that starts, pauses and goes back to its dock. */
const ROBOT = 4 | 16 | 8192;

/** The living room's four lines. */
const LIVING = [
  'light.tl_ceiling',
  { entity: 'light.tl_floor_lamp', quick_actions: ['scene.tl_reading'] },
  { entity: 'cover.tl_blind', quick_actions: CONTROLS },
  { entity: 'media_player.tl_speaker', quick_actions: CONTROLS },
];

/** A group of one-line tiles, each its own slider, one a row. */
const lines = (tiles: readonly unknown[], more: Record<string, unknown> = {}) => ({
  type: TILES,
  columns: 1,
  slider: true,
  tiles,
  ...more,
});
/** A frame of one-line tiles, measured at a tile's and a column's widths. */
const frame = (title: string, cards: FrameSpec['cards'], more: Partial<FrameSpec> = {}) => ({
  title,
  heights: WIDTHS,
  cards,
  ...more,
});

export const sheet: SheetSpec = {
  states: [
    ['light.tl_ceiling', 'on', { friendly_name: 'Ceiling', ...dimmed(80) }],
    ['light.tl_floor_lamp', 'on', { friendly_name: 'Floor lamp', ...dimmed(35) }],
    ['light.tl_shelf', 'off', { friendly_name: 'Shelf', ...DIMS }],
    ['light.tl_hall', 'unavailable', { friendly_name: 'Hall', ...DIMS }],
    ['scene.tl_reading', '2026-09-16T19:40:00+00:00', { friendly_name: 'Reading' }],
    ['scene.tl_movie', '2026-09-15T20:10:00+00:00', { friendly_name: 'Movie night' }],
    [
      'select.tl_strip_scene',
      'Sunset',
      { friendly_name: 'Sofa strip Scene', options: ['Sunset', 'Aurora', 'Ocean'] },
    ],
    ['light.tl_strip', 'on', { friendly_name: 'Sofa strip', ...dimmed(60) }],
    [
      'cover.tl_blind',
      'open',
      {
        friendly_name: 'Blind',
        device_class: 'blind',
        supported_features: TRAVELS,
        current_position: 60,
      },
    ],
    [
      'cover.tl_shutter',
      'closed',
      {
        friendly_name: 'Shutter',
        device_class: 'shutter',
        supported_features: TRAVELS,
        current_position: 0,
      },
    ],
    [
      'cover.tl_awning',
      'opening',
      {
        friendly_name: 'Awning',
        device_class: 'awning',
        supported_features: TRAVELS,
        current_position: 40,
      },
    ],
    [
      'cover.tl_curtain',
      'open',
      { friendly_name: 'Curtain', device_class: 'curtain', supported_features: OPENS },
    ],
    [
      'cover.tl_gone',
      'unavailable',
      { friendly_name: 'Bedroom blind', device_class: 'blind', supported_features: TRAVELS },
    ],
    [
      'valve.tl_garden',
      'open',
      { friendly_name: 'Garden water', device_class: 'water', supported_features: VALVE },
    ],
    [
      'media_player.tl_speaker',
      'playing',
      {
        friendly_name: 'Speaker',
        device_class: 'speaker',
        supported_features: PLAYER,
        volume_level: 0.3,
        is_volume_muted: false,
        media_title: 'Get Lucky',
      },
    ],
    [
      'media_player.tl_kitchen',
      'paused',
      {
        friendly_name: 'Kitchen radio',
        device_class: 'speaker',
        supported_features: PLAYER,
        volume_level: 0.45,
        is_volume_muted: false,
      },
    ],
    [
      'media_player.tl_tv',
      'off',
      { friendly_name: 'Television', device_class: 'tv', supported_features: PLAYER },
    ],
    ['fan.tl_fan', 'on', { friendly_name: 'Ceiling fan', percentage: 50, supported_features: 1 }],
    [
      'number.tl_subwoofer',
      '-3',
      {
        friendly_name: 'Subwoofer',
        min: -10,
        max: 10,
        step: 1,
        mode: 'slider',
        unit_of_measurement: 'dB',
      },
    ],
    ['vacuum.tl_robot', 'docked', { friendly_name: 'Robot', supported_features: ROBOT }],
    [
      'vacuum.tl_cleaning',
      'cleaning',
      { friendly_name: 'Upstairs robot', supported_features: ROBOT },
    ],
    ['switch.tl_plug', 'on', { friendly_name: 'Desk plug', device_class: 'outlet' }],
    [
      'sensor.tl_plug_power',
      '42',
      { friendly_name: 'Desk plug Power', unit_of_measurement: 'W', device_class: 'power' },
    ],
    ['light.tl_porch', 'on', { friendly_name: 'Porch', ...dimmed(100) }],
    ['light.tl_de_decke', 'on', { friendly_name: 'Wohnzimmer Deckenleuchte', ...dimmed(70) }],
    [
      'cover.tl_de_rollladen',
      'open',
      {
        friendly_name: 'Schlafzimmer Rollladen',
        device_class: 'shutter',
        supported_features: TRAVELS,
        current_position: 45,
      },
    ],
    [
      'media_player.tl_de_lautsprecher',
      'playing',
      {
        friendly_name: 'Küchenlautsprecher',
        device_class: 'speaker',
        supported_features: PLAYER,
        volume_level: 0.25,
        is_volume_muted: false,
      },
    ],
    [
      'media_player.tl_muted',
      'playing',
      {
        friendly_name: 'Bathroom speaker',
        device_class: 'speaker',
        supported_features: PLAYER,
        volume_level: 0.6,
        is_volume_muted: true,
      },
    ],
    [
      'light.tl_backlight',
      'on',
      { friendly_name: 'TV backlight', ...coloured(70, [124, 77, 255]) },
    ],
    ['light.tl_globe', 'on', { friendly_name: 'Garden globe', ...coloured(40, [0, 176, 255]) }],
    ['light.tl_bedside', 'on', { friendly_name: 'Bedside lamp', ...warm(25) }],
    ['light.tl_terrace', 'on', { friendly_name: 'Terrace', ...dimmed(55) }],
    ['light.tl_steps', 'off', { friendly_name: 'Steps', ...DIMS }],
    [
      'cover.tl_pergola',
      'open',
      { friendly_name: 'Pergola', supported_features: TRAVELS, current_position: 70 },
    ],
  ],
  registry: {
    entities: Object.fromEntries(
      ['light.tl_terrace', 'light.tl_steps', 'cover.tl_pergola'].map((id) => [
        id,
        { entity_id: id, area_id: 'tl_terrace' },
      ]),
    ),
    areas: { tl_terrace: { area_id: 'tl_terrace', name: 'Terrace', icon: 'mdi:table-chair' } },
  },
  frames: [
    // the reply's picture: a living room on four lines, each its own slider, a lamp's scene and its controls at its end
    frame('A living room on four lines', [lines(LIVING)]),
    // …and two a row (172 + 16 + 172): the sliders stay, the rounds give way to the words
    frame('Two a row', [lines(LIVING, { columns: 2 })]),
    // a lamp asleep (a drag wakes it at the level), one out of reach, a blind out of reach with its controls dashed in
    // their places, and the same lamp out of reach as it rests
    frame('Asleep, out of reach, quiet', [
      lines([
        'light.tl_shelf',
        { entity: 'light.tl_hall', quick_actions: ['scene.tl_reading'] },
        { entity: 'cover.tl_gone', quick_actions: CONTROLS },
        { entity: 'light.tl_hall', unavailable: 'quiet' },
      ]),
    ]),
    // every kind a tile slides: a fan's speed, a number from its zero, a paused player's volume and an off one's, a
    // blind on its way (its stop beside it), a player muted while it plays (its level quiet on its lit tile)
    frame('Every kind it slides', [
      lines([
        'fan.tl_fan',
        'number.tl_subwoofer',
        { entity: 'media_player.tl_kitchen', quick_actions: CONTROLS },
        { entity: 'media_player.tl_tv', quick_actions: CONTROLS },
        { entity: 'cover.tl_awning', quick_actions: CONTROLS },
        { entity: 'media_player.tl_muted', quick_actions: CONTROLS },
      ]),
    ]),
    // lamps in their own colours (`light_colors`): each tile's wash and level its bulb's, a warm white's too
    frame("In a lamp's own colour", [
      lines(
        [
          { entity: 'light.tl_backlight', quick_actions: ['scene.tl_movie'] },
          'light.tl_globe',
          'light.tl_bedside',
        ],
        { light_colors: true },
      ),
    ]),
    // every set of controls: a valve's, a curtain's that only opens and closes, a shutter shut (nothing to close), a
    // robot docked and one cleaning; a select stepping through a strip's scenes, a scene beside it
    frame('Every set of controls', [
      lines([
        { entity: 'valve.tl_garden', quick_actions: CONTROLS },
        { entity: 'cover.tl_curtain', quick_actions: CONTROLS },
        { entity: 'cover.tl_shutter', quick_actions: CONTROLS },
        { entity: 'vacuum.tl_robot', quick_actions: CONTROLS },
        { entity: 'vacuum.tl_cleaning', quick_actions: CONTROLS },
        { entity: 'light.tl_strip', quick_actions: ['select.tl_strip_scene', 'scene.tl_movie'] },
      ]),
    ]),
    // long names (German ones: `&lang=de`): the name ends in its ellipsis, the figure stays, the rounds keep their places
    frame('Long names', [
      lines([
        { entity: 'light.tl_de_decke', quick_actions: ['scene.tl_reading'] },
        { entity: 'cover.tl_de_rollladen', quick_actions: CONTROLS },
        { entity: 'media_player.tl_de_lautsprecher', quick_actions: CONTROLS },
      ]),
    ]),
    // a name in two lines: the band is the taller tile's
    frame('A name in two lines', [
      lines(
        [
          { entity: 'light.tl_de_decke', quick_actions: ['scene.tl_reading'] },
          { entity: 'cover.tl_de_rollladen', quick_actions: CONTROLS },
        ],
        { name_lines: '2' },
      ),
    ]),
    // beside what else ends a row: a plug's power as a column at its end, a lamp's rocker (no slider: it switches)
    frame('Beside readouts and a rocker', [
      lines(
        [
          {
            entity: 'switch.tl_plug',
            readouts: ['sensor.tl_plug_power'],
            quick_actions: ['scene.tl_movie'],
          },
          { entity: 'light.tl_porch', switch_style: 'rocker', quick_actions: ['scene.tl_reading'] },
        ],
        { readouts_layout: 'end' },
      ),
    ]),
    // a tile alone, a slider without rounds and rounds without a slider
    frame('A tile alone', [
      {
        type: TILE,
        entity: 'cover.tl_pergola',
        size: 'compact',
        slider: true,
        quick_actions: CONTROLS,
      },
      { type: TILE, entity: 'light.tl_terrace', size: 'compact', slider: true },
      { type: TILE, entity: 'light.tl_strip', size: 'compact', quick_actions: ['scene.tl_movie'] },
    ]),
    // half a section each (a tile's 152 and 172, a column's 211 and 266): the rounds give way to the words, the
    // sliders stay
    frame('Half a section', [
      {
        type: TILE,
        entity: 'light.tl_floor_lamp',
        size: 'compact',
        slider: true,
        quick_actions: ['scene.tl_reading'],
        cols: 6,
      },
      {
        type: TILE,
        entity: 'cover.tl_blind',
        size: 'compact',
        slider: true,
        quick_actions: CONTROLS,
        cols: 6,
      },
      lines(['media_player.tl_speaker', 'light.tl_shelf'], { cols: 6 }),
      lines([{ entity: 'cover.tl_gone', quick_actions: CONTROLS }, 'number.tl_subwoofer'], {
        cols: 6,
      }),
    ]),
    // a room's tiles as its own sliders
    frame('Room card', [
      { type: ROOM, area: 'tl_terrace', variant: 'tile', controls: 'tiles', slider: true },
    ]),
    // the template card's compact tile and its card look
    frame('Template card', [
      {
        type: TEMPLATE,
        entity: 'light.tl_floor_lamp',
        name: 'Reading corner',
        slider: true,
        quick_actions: ['scene.tl_reading'],
      },
      {
        type: TEMPLATE,
        entity: 'cover.tl_blind',
        variant: 'card',
        slider: true,
        quick_actions: CONTROLS,
      },
    ]),
    // the line read by its edges, and on a solid fill
    frame('E-ink', [lines(LIVING)], { palette: LINE }),
    frame('Volt · a solid fill', [lines(LIVING)], { palette: 'volt' }),
  ],
};
