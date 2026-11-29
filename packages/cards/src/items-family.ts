import type { LovelaceCardConfig } from '@fluvy/core';
import type { FamilyEntry } from './energy-family.js';
import { headlessOf, noLine } from './shared/head-lines.js';
import { HEAD, ROW, ROW_COMPACT, rowsOf } from './shared/heights.js';

/**
 * The Items card, announced at start and defined when its chunk lands (`items-cards.ts`), as the template card is:
 * what the card picker lists and how tall the card is at a 360 column, without the card itself. Every page carries
 * this file: it stays tiny.
 */

/** A tile of the `tiles` variant and the gap between tiles; two a row from a 288 content column (a phone's card). */
export const TILE = 76;
export const TILE_GAP = 8;

/** How many rows the card declares (`max_rows`, 1 to 20; five by default): its height, never the list's length. */
export const maxRows = (config: LovelaceCardConfig): number => {
  const asked = Number(config['max_rows']);
  return Number.isFinite(asked) ? Math.min(20, Math.max(1, Math.round(asked))) : 5;
};

/** The columns' headings over the rows: a label's line. */
export const HEADINGS = 20;

/**
 * Whether the rows draw their columns' headings (`show_columns`, #272): where they end in values of the config's own,
 * never under the preset it asks for or names (`preset: flights`, an `attribute: flights` it finds one by), which draws
 * the rows itself.
 */
export const headed = (config: LovelaceCardConfig): boolean =>
  config['show_columns'] === true &&
  Array.isArray(config['item_values']) &&
  config['item_values'].length > 0 &&
  config['preset'] !== 'flights' &&
  !((config['preset'] ?? 'auto') === 'auto' && config['attribute'] === 'flights');

/**
 * The list's box under the head, from the config alone: `max_rows` rows of 60 (`rows`, a value that would not hold
 * beside its name going under it in the same 60; their columns' headings 20 over them where asked), of 48
 * (`compact`), or tiles of 76 `columns` a row, 8 apart (`tiles`: two in a column of 288 or more, one under it) —
 * whatever the list holds: fewer items, the empty panel and a sensor out of reach keep the size.
 */
export function itemsList(config: LovelaceCardConfig, columns = 2): number {
  const n = maxRows(config);
  const variant = config['variant'];
  if (variant === 'compact') return ROW_COMPACT * n;
  if (variant === 'tiles') {
    const rows = rowsOf(n, columns);
    return rows * TILE + (rows - 1) * TILE_GAP;
  }
  return ROW * n + (headed(config) ? HEADINGS : 0);
}

/** What leaves the head with nothing in it besides its circle and its name (#259): its line, the count's. */
export const itemsQuiet = (config: LovelaceCardConfig | undefined): boolean =>
  noLine(config, config?.['show_count'] === false);

/**
 * The Items card at a 360 column: the head and the list's box; a head left with nothing in it goes, with the 16 under
 * it (#259).
 */
export const itemsHeight = (config: LovelaceCardConfig): number =>
  HEAD - headlessOf(config, itemsQuiet(config), 16) + itemsList(config);

export const ITEMS_FAMILY: readonly FamilyEntry[] = [['fluvy-items-card', itemsHeight]];
