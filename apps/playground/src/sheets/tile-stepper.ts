import type { CustomPalette } from '@fluvy/tokens/runtime';
import type { StateSeed } from '../hass.js';
import type { FrameSpec, SheetSpec } from '../scenes.js';

/*
 * A number's − and + on its tile (1.27, #297, `show_stepper`): the bedroom's heating presets as `input_number`
 * helpers, one a row as a phone holds them, each figure between its − and + as on the Entities card; the electricity
 * thresholds of the issue, two half a row (no room for a control beside a name: the tiles as they were) and one a row;
 * large tiles, the pill where a light's switch stands, over the ruler they keep; mini tiles, the pill in the circle's
 * place; figures of different lengths in one column of equal pills; a tile's own say beside its group's; out of reach
 * and quiet; a tile its own slider too, with a round at its end; a name in two lines; past a threshold; long names (the
 * German ones read with `&lang=de`); half a section and a narrow column; and the same pills read by their edges
 * (E-ink) and on a solid fill. Light and dark are the page's (`&mode=dark`), a phone's column `&width=360`.
 */

const TILE = 'custom:fluvy-tile-card';
const TILES = 'custom:fluvy-tiles-card';
const WIDTHS = [152, 172, 211, 266];

/** The E-ink palette (`palettes/community/e-ink.fluvy-palette.json`). */
const LINE: CustomPalette = {
  character: 'soft',
  base: 'neutral',
  accent: '#1f1f1f',
  surface: 'line',
};

/** A preset of the heating, 5 to 30 °C in steps of 0.5. */
const preset = (id: string, name: string, value: string): StateSeed => [
  `input_number.ts_${id}`,
  value,
  { friendly_name: name, min: 5, max: 30, step: 0.5, mode: 'slider', unit_of_measurement: '°C' },
];

const COMFORT = { entity: 'input_number.ts_comfort', name: 'Comfort', icon: 'fluvy:sun' };
const ECO = { entity: 'input_number.ts_eco', name: 'Eco', icon: 'fluvy:leaf' };
const AWAY = { entity: 'input_number.ts_away', name: 'Away', icon: 'fluvy:away' };
const FROST = { entity: 'input_number.ts_frost', name: 'Frost', icon: 'fluvy:snow' };
const PRESETS = [COMFORT, ECO, AWAY, FROST];

const STATES: readonly StateSeed[] = [
  preset('comfort', 'Heating comfort', '21.5'),
  preset('eco', 'Heating eco', '18'),
  preset('away', 'Heating away', '15'),
  preset('frost', 'Heating frost', '7'),
  [
    'number.ts_voltage_low',
    '200',
    {
      friendly_name: 'Electricity: voltage threshold (lower)',
      min: 180,
      max: 230,
      step: 1,
      mode: 'box',
      unit_of_measurement: 'V',
      device_class: 'voltage',
    },
  ],
  [
    'number.ts_voltage_high',
    '250',
    {
      friendly_name: 'Electricity: voltage threshold (upper)',
      min: 230,
      max: 260,
      step: 1,
      mode: 'box',
      unit_of_measurement: 'V',
      device_class: 'voltage',
    },
  ],
  [
    'number.ts_dishwasher_delay',
    '3',
    {
      friendly_name: 'Dishwasher start delay',
      min: 0,
      max: 24,
      step: 1,
      mode: 'box',
      unit_of_measurement: 'h',
    },
  ],
  [
    'number.ts_charge_limit',
    '80',
    { friendly_name: 'Car charge limit', min: 50, max: 100, step: 5, unit_of_measurement: '%' },
  ],
  [
    'number.ts_subwoofer',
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
  [
    'input_number.ts_humidity',
    '55',
    {
      friendly_name: 'Bathroom humidity target',
      min: 30,
      max: 80,
      step: 5,
      unit_of_measurement: '%',
    },
  ],
  ['input_number.ts_boiler', 'unavailable', { friendly_name: 'Boiler setpoint' }],
  [
    'input_number.ts_de_komfort',
    '21.5',
    {
      friendly_name: 'Schlafzimmer Komforttemperatur',
      min: 5,
      max: 30,
      step: 0.5,
      unit_of_measurement: '°C',
    },
  ],
  [
    'number.ts_de_verzoegerung',
    '3',
    {
      friendly_name: 'Geschirrspüler Startverzögerung',
      min: 0,
      max: 24,
      step: 1,
      unit_of_measurement: 'h',
    },
  ],
  [
    'light.ts_bedside',
    'on',
    {
      friendly_name: 'Bedside lamp',
      brightness: 115,
      supported_color_modes: ['brightness'],
      color_mode: 'brightness',
    },
  ],
  ['scene.ts_night', '2026-09-16T21:30:00+00:00', { friendly_name: 'Night' }],
];

/** Where each stands: the presets and the lamp in the bedroom, the thresholds in the hall, the rest by its name. */
const AREAS: Readonly<Record<string, string>> = {
  ts_bedroom: 'Bedroom',
  ts_hall: 'Hall',
  ts_kitchen: 'Kitchen',
  ts_garage: 'Garage',
  ts_living: 'Living room',
  ts_bathroom: 'Bathroom',
  ts_loft: 'Loft',
};
const areaOf = (id: string): string =>
  id.includes('voltage')
    ? 'ts_hall'
    : /dishwasher|verzoegerung/.test(id)
      ? 'ts_kitchen'
      : id.includes('charge')
        ? 'ts_garage'
        : id.includes('subwoofer')
          ? 'ts_living'
          : id.includes('humidity')
            ? 'ts_bathroom'
            : id.includes('boiler')
              ? 'ts_loft'
              : 'ts_bedroom';

/** A group of tiles, each number with its − and +, one a row. */
const stepped = (tiles: readonly unknown[], more: Record<string, unknown> = {}) => ({
  type: TILES,
  columns: 1,
  show_stepper: true,
  tiles,
  ...more,
});
/** A frame measured at a tile's and a column's widths. */
const frame = (title: string, cards: FrameSpec['cards'], more: Partial<FrameSpec> = {}) => ({
  title,
  heights: WIDTHS,
  cards,
  ...more,
});
/** A tile of its own, half a section. */
const half = (entity: string, more: Record<string, unknown> = {}) => ({
  type: TILE,
  entity,
  show_stepper: true,
  cols: 6,
  ...more,
});

export const sheet: SheetSpec = {
  states: STATES,
  registry: {
    entities: Object.fromEntries(
      STATES.map(([id]) => [id, { entity_id: id, area_id: areaOf(id) }]),
    ),
    areas: Object.fromEntries(
      Object.entries(AREAS).map(([id, name]) => [id, { area_id: id, name, picture: null }]),
    ),
  },
  frames: [
    // the reply's picture: the heating presets one a row, each figure between its − and +
    frame('Numbers you can step · one a row', [stepped(PRESETS)]),
    // the issue's tiles: two half a row, which hold no control beside their names and stay as they were, and one a
    // row with its − and +
    frame('The thresholds of the issue', [
      stepped(['number.ts_voltage_low', 'number.ts_voltage_high'], { columns: 2 }),
      stepped(['number.ts_voltage_low']),
    ]),
    // large tiles: the pill where a light's switch stands, the ruler kept; two a row the halves alone and the figure
    // on its line, one a row the figure between them
    frame('Large tiles', [
      half('input_number.ts_comfort', { name: 'Comfort', icon: 'fluvy:sun' }),
      half('input_number.ts_eco', { name: 'Eco', icon: 'fluvy:leaf' }),
      { type: TILE, ...COMFORT, show_stepper: true },
    ]),
    // mini tiles: the pill in the circle's place from 104 wide, the figure on its line; three a row on a phone of 360
    // are 98 each and stay as they were
    frame('Mini tiles', [stepped([COMFORT, ECO, AWAY], { size: 'mini', columns: 3 })]),
    // figures of different lengths: one room for every figure of the group, so the pills stand in one column
    frame('One column of pills', [
      stepped([
        COMFORT,
        { entity: 'number.ts_dishwasher_delay', name: 'Dishwasher delay' },
        { entity: 'number.ts_charge_limit', name: 'Charge limit' },
        { entity: 'number.ts_subwoofer' },
      ]),
    ]),
    // a tile's own say beside its group's: a number left as it was, a lamp among them untouched
    frame('Each tile its own say', [
      stepped([COMFORT, { ...ECO, show_stepper: false }, 'light.ts_bedside']),
    ]),
    // out of reach: the pill in its place, its halves disabled, a dash for its figure; and quiet, as it rests
    frame('Out of reach, quiet', [
      stepped([
        { entity: 'input_number.ts_boiler', name: 'Boiler' },
        { entity: 'input_number.ts_boiler', name: 'Boiler', unavailable: 'quiet' },
      ]),
      half('input_number.ts_boiler', { name: 'Boiler' }),
      half('input_number.ts_boiler', { name: 'Boiler', size: 'mini' }),
    ]),
    // a tile its own slider too (1.27's line): a drag for the long way, the keys for the last step; a round at its end
    // stands before them where the row holds both
    frame('Its own slider too', [
      stepped(
        [
          COMFORT,
          { entity: 'number.ts_subwoofer' },
          {
            entity: 'number.ts_dishwasher_delay',
            name: 'Delay',
            quick_actions: ['scene.ts_night'],
          },
        ],
        { slider: true },
      ),
    ]),
    // a name in two lines: the tile a line taller, as any
    frame('A name in two lines', [
      stepped(['number.ts_voltage_low', 'input_number.ts_humidity'], { name_lines: '2' }),
    ]),
    // past a threshold the tile is lit in the band's colour, its pill a plain disc on it
    frame('Past a threshold', [
      stepped([
        {
          entity: 'input_number.ts_humidity',
          name: 'Humidity target',
          thresholds: [{ value: 50, tone: 'warning', label: 'High' }],
        },
      ]),
    ]),
    // long names (German ones: `&lang=de`): the name ends in its ellipsis, the pill keeps its place
    frame('Long names', [
      stepped(['input_number.ts_de_komfort', 'number.ts_de_verzoegerung', 'number.ts_voltage_low']),
    ]),
    // half a section each (a tile's 152 and 172, a column's 211 and 266): a compact tile, a large one and a mini one
    frame('Half a section', [
      half('input_number.ts_comfort', { name: 'Comfort', size: 'compact' }),
      half('number.ts_dishwasher_delay', { name: 'Delay', size: 'compact' }),
      half('input_number.ts_away', { name: 'Away' }),
      half('number.ts_charge_limit', { name: 'Charge limit' }),
      half('input_number.ts_frost', { name: 'Frost', size: 'mini' }),
      half('number.ts_subwoofer', { size: 'mini' }),
    ]),
    // a large tile its own slider (`slider_style: fill`): the pill over the level
    frame('A large tile, the fill', [
      half('input_number.ts_comfort', { name: 'Comfort', slider_style: 'fill' }),
      half('number.ts_subwoofer', { slider_style: 'fill' }),
    ]),
    // the pills read by their edges, and on a solid fill
    frame('E-ink', [stepped(PRESETS)], { palette: LINE }),
    frame('Volt · a solid fill', [stepped(PRESETS)], { palette: 'volt' }),
  ],
};
