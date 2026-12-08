import type { SheetSpec } from '../scenes.js';

/*
 * Quick whites in kelvin (D#312): a sitting room's ceiling, a bulb of colours and whites lit at 2,700 K, whose quick
 * colours are its whites by their temperatures — a candle's 2,200, a warm white, a neutral 4,000, daylight — then two
 * colours and the picker, the warm white checked; the reporter's own list, a white in kelvin with the look and the name
 * they gave it ("Warmweiß"); whites past the bulb's range kept to it; and half a section, where the row holds what it
 * holds. Light and dark are the page's (`&mode=dark`).
 */

const LIGHT = 'custom:fluvy-light-card';

/** A white as Home Assistant reports one: its temperature and its colour for it. */
const WHITE_2700 = {
  color_mode: 'color_temp',
  color_temp_kelvin: 2700,
  hs_color: [28.4, 65.1],
  rgb_color: [255, 167, 89],
};
const BULB = {
  supported_color_modes: ['hs', 'color_temp'],
  min_color_temp_kelvin: 2200,
  max_color_temp_kelvin: 6500,
};

/** The whites a house names by their temperatures, then two colours and the picker. */
const WHITES = [
  { kelvin: 2200, name: 'Candle' },
  { kelvin: 2700, name: 'Warm white' },
  { kelvin: 4000, name: 'Neutral' },
  { kelvin: 6500, name: 'Daylight' },
  'red',
  'picker',
];

export const sheet: SheetSpec = {
  states: [
    [
      'light.lk_ceiling',
      'on',
      { friendly_name: 'Sitting room ceiling', brightness: 191, ...BULB, ...WHITE_2700 },
    ],
    [
      'light.lk_reading',
      'on',
      {
        friendly_name: 'Reading lamp',
        brightness: 140,
        ...BULB,
        min_color_temp_kelvin: 2700,
        max_color_temp_kelvin: 5000,
        ...WHITE_2700,
      },
    ],
  ],
  frames: [
    {
      title: 'Quick whites · kelvin',
      cards: [{ type: LIGHT, entity: 'light.lk_ceiling', colors: WHITES }],
    },
    // the reporter's list as written: whites in kelvin with the looks and names they gave them, a colour after them
    {
      title: 'Quick whites · as written',
      cards: [
        {
          type: LIGHT,
          entity: 'light.lk_ceiling',
          name: 'Wohnzimmer',
          colors: [
            { kelvin: 2700, color: '#ffd2a1', name: 'Warmweiß' },
            { kelvin: 4000, color: '#fff1e0', name: 'Neutralweiß' },
            { kelvin: 6500, color: '#e8f0ff', name: 'Tageslicht' },
            'blue',
          ],
        },
      ],
    },
    // a bulb that warms no further than 2,700 K and cools to 5,000: a candle is its warmest, daylight its coolest
    {
      title: 'Quick whites · the bulb’s range',
      cards: [{ type: LIGHT, entity: 'light.lk_reading', colors: WHITES }],
    },
    {
      title: 'Quick whites · half a section',
      heights: [152, 172, 211, 266],
      cards: [
        {
          type: LIGHT,
          entity: 'light.lk_ceiling',
          colors: WHITES,
          cols: 6,
          grid_options: { columns: 6 },
        },
        {
          type: LIGHT,
          entity: 'light.lk_reading',
          colors: WHITES,
          cols: 6,
          grid_options: { columns: 6 },
        },
      ],
    },
  ],
};
