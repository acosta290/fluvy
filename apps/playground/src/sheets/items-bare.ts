import type { SheetSpec } from '../scenes.js';
import { sheet as items } from './items.js';

/*
 * The Items card without its items' circles (#311, `show_item_icon: false`): the issue's flights in rows, compact rows
 * and tiles, the head keeping its own circle; a departures board mapped by hand, its rows' names in the circles' room;
 * out of reach, its resting rows bare too; and half a section, where the names had the least room. On the Items sheet's
 * house.
 */

const FLIGHTS = {
  type: 'custom:fluvy-items-card',
  entity: 'sensor.it_flights',
  show_item_icon: false,
};

/** Reading's departures, as the issue's departures board: each row the destination, its operator, when it leaves. */
const TRAINS = {
  type: 'custom:fluvy-items-card',
  entity: 'sensor.it_trains',
  title: 'Reading departures',
  icon: 'mdi:train',
  attribute: 'departures',
  preset: 'none',
  item_name: 'destination',
  item_secondary: 'operator',
  item_value: 'due',
  max_rows: 4,
  show_item_icon: false,
};

export const sheet: SheetSpec = {
  on: [items],
  states: [],
  frames: [
    { title: 'Bare items · flights', cards: [FLIGHTS, TRAINS] },
    {
      title: 'Bare items · compact and tiles',
      cards: [
        { ...FLIGHTS, variant: 'compact' },
        { ...FLIGHTS, variant: 'tiles', max_rows: 4 },
      ],
    },
    {
      title: 'Bare items · half a section',
      heights: [152, 172, 211, 266],
      cards: [
        { ...FLIGHTS, max_rows: 3, cols: 6 },
        { ...TRAINS, max_rows: 3, cols: 6 },
      ],
    },
    {
      title: 'Bare items · out of reach',
      cards: [{ ...FLIGHTS, entity: 'sensor.it_gone', max_rows: 3 }],
    },
  ],
};
