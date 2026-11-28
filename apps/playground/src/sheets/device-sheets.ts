// its chunk lands the first time a sheet opens: the playground defines the sheets from their module
import '../../../../packages/cards/src/details/open.js';
import type { StateSeed } from '../hass.js';
import type { FrameSpec, SheetSpec } from '../scenes.js';

/**
 * A light group's sheet listing its five lamps (1.27, #280), docked in its frame as a phone draws it, without its dial
 * and as a wide screen's dialog; a lamp's own sheet opened from it, its circle the way back; and the tile that opens it
 * (`?sheets=fluvy`), its action asking for the lamps.
 */

const HOUR = 3_600_000;

/** A day of states as the recorder keeps them: each state from so many hours before the window's end, oldest first. */
const states =
  (...stretches: ReadonlyArray<readonly [ago: number, state: string]>) =>
  (end: number): { s: string; lu: number }[] =>
    stretches.map(([ago, state]) => ({ s: state, lu: (end - ago * HOUR) / 1000 }));

/** What the recorder has of each sheet's entity. */
const HISTORY: Readonly<Record<string, (end: number) => unknown[]>> = {
  'light.dv_downstairs': states([24, 'off'], [16, 'on'], [14.5, 'off'], [5, 'on']),
  'light.dv_sofa': states([24, 'off'], [5, 'on']),
};

/** The light group's five lamps: three glowing, one off, one out of reach. */
const LAMPS = [
  'light.dv_sofa',
  'light.dv_floor_lamp',
  'light.dv_pendant',
  'light.dv_shelf',
  'light.dv_reading',
];

const STATES: readonly StateSeed[] = [
  [
    'light.dv_downstairs',
    'on',
    {
      friendly_name: 'Downstairs',
      entity_id: LAMPS,
      supported_color_modes: ['hs', 'color_temp'],
      color_mode: 'hs',
      brightness: 168,
      hs_color: [30, 58],
      rgb_color: [255, 176, 107],
      min_color_temp_kelvin: 2000,
      max_color_temp_kelvin: 6500,
    },
  ],
  [
    'light.dv_sofa',
    'on',
    {
      friendly_name: 'Sofa lamp',
      supported_color_modes: ['hs', 'color_temp'],
      color_mode: 'hs',
      brightness: 204,
      hs_color: [28, 66],
      rgb_color: [255, 166, 87],
    },
  ],
  [
    'light.dv_floor_lamp',
    'on',
    {
      friendly_name: 'Floor lamp',
      supported_color_modes: ['color_temp'],
      color_mode: 'color_temp',
      brightness: 115,
      color_temp_kelvin: 2700,
      rgb_color: [255, 167, 87],
    },
  ],
  [
    'light.dv_pendant',
    'on',
    {
      friendly_name: 'Dining pendant',
      supported_color_modes: ['hs'],
      color_mode: 'hs',
      brightness: 178,
      hs_color: [214, 52],
      rgb_color: [122, 170, 255],
    },
  ],
  [
    'light.dv_shelf',
    'off',
    { friendly_name: 'Bookshelf strip', supported_color_modes: ['hs', 'color_temp'] },
  ],
  [
    'light.dv_reading',
    'unavailable',
    { friendly_name: 'Reading lamp', supported_color_modes: ['onoff'] },
  ],
];

const AREAS: Readonly<Record<string, string>> = {
  'light.dv_downstairs': 'dv_living',
  'light.dv_sofa': 'dv_living',
  'light.dv_floor_lamp': 'dv_living',
  'light.dv_pendant': 'dv_dining',
  'light.dv_shelf': 'dv_living',
  'light.dv_reading': 'dv_living',
};

/** A light group's sheet (#280), docked. */
const group = (title: string, entity: string, more: Record<string, unknown> = {}): FrameSpec => ({
  title: `${title} (#280)`,
  cards: [
    {
      type: 'custom:fluvy-details-light',
      entity,
      show_members: true,
      _docked: true,
      ...more,
    },
  ],
});

export const sheet: SheetSpec = {
  states: STATES,
  registry: {
    entities: Object.fromEntries(
      Object.entries(AREAS).map(([entity_id, area_id]) => [entity_id, { entity_id, area_id }]),
    ),
    areas: {
      dv_living: { area_id: 'dv_living', name: 'Living room' },
      dv_dining: { area_id: 'dv_dining', name: 'Dining room' },
    },
  },
  ws: {
    // each entity's day as the recorder keeps it
    'history/history_during_period': (message) => {
      const ids = (message['entity_ids'] as readonly string[]).filter((id) => HISTORY[id]);
      if (!ids.length) return undefined;
      const end = Date.parse(String(message['end_time']));
      return Object.fromEntries(ids.map((id) => [id, HISTORY[id]?.(end) ?? []]));
    },
  },
  frames: [
    group('Light group · its five lamps', 'light.dv_downstairs'),
    group('Light group · its lamps without its dial', 'light.dv_downstairs', { show_dial: false }),
    group('Light group · a lamp opened from it, the way back', 'light.dv_sofa', {
      _back: 'Downstairs',
    }),
    {
      title: 'Light group · its five lamps, a wide screen (#280)',
      width: 392,
      cards: [
        {
          type: 'custom:fluvy-details-light',
          entity: 'light.dv_downstairs',
          show_members: true,
          _docked: 'wide',
        },
      ],
    },
    {
      title: 'Tiles that open them',
      cards: [
        {
          type: 'custom:fluvy-tiles-card',
          columns: 2,
          tiles: [
            {
              entity: 'light.dv_downstairs',
              tap_action: { action: 'more-info', members: true },
            },
          ],
        },
      ],
    },
  ],
};
