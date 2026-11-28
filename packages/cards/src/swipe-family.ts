import { layoutHeightOf, type LovelaceCardConfig } from '@fluvy/core';
import type { FamilyEntry } from './energy-family.js';
import { expanderColumns, onSurface } from './expander-family.js';

/**
 * The Swipe card (#206), announced at start and defined when its chunk lands (`swipe-cards.ts`), as the Expander is:
 * what the card picker lists and how tall the card is at a 360 column, without the card itself — and the figures of
 * its layout that height is counted with, which the card lays its pages out by too. Every page carries this file: it
 * stays tiny.
 */

const plain = (config: LovelaceCardConfig): boolean => config['style'] === 'plain';

/**
 * The room between its cards, side by side and from one page to the next, in px: the config's on the 4 grid (40 at
 * most: half of it stands on each side of a card), else its style's — on the surface a card's own 20 and 20, without
 * one a section's 16.
 */
export function swipeGap(config: LovelaceCardConfig): number {
  const asked = Number(config['gap']);
  return config['gap'] !== undefined && Number.isFinite(asked)
    ? Math.min(40, Math.max(0, Math.round(asked / 4) * 4))
    : plain(config)
      ? 16
      : 40;
}

/**
 * Its cards in view at once, side by side in a width: as many as asked for (`columns`, 1 to 4; `slides_per_view`, as
 * other swipe cards call it) while each keeps the Expander's least width.
 */
export const swipeColumns = (config: LovelaceCardConfig, width: number): number =>
  expanderColumns(
    { ...config, columns: config['columns'] ?? config['slides_per_view'] },
    width,
    swipeGap(config),
  );

/** The cards its config lists: one a page. */
export const swipeCards = (config: LovelaceCardConfig): LovelaceCardConfig[] =>
  Array.isArray(config['cards'])
    ? (config['cards'] as unknown[]).filter(
        (card): card is LovelaceCardConfig =>
          typeof (card as LovelaceCardConfig | null)?.type === 'string',
      )
    : [];

/**
 * Where its row can stand, one card further each time: every card with `loop` (once there are more than it shows
 * at once), else from the first to the one that shows the last.
 */
export const swipeStops = (config: LovelaceCardConfig, cards: number, columns: number): number =>
  config['loop'] === true ? (cards > columns ? cards : 1) : Math.max(1, cards - columns + 1);

/**
 * The page marks' row: on the surface 44 that take the 20 under its cards (24 more), on the page 44 under them, and 20
 * more where each says its page's name under its icon (`indicators: labels`, #286); none where it has one stop, or
 * where `show_indicators: false`.
 */
export const swipeMarks = (config: LovelaceCardConfig, stops: number): number =>
  config['show_indicators'] === false || stops < 2
    ? 0
    : (plain(config) ? 44 : 24) + (config['indicators'] === 'labels' ? 20 : 0);

/** A card of another maker, which declares no height: counted as a head (the 44 in a card's 20 and 20). */
const OTHER = 84;
/** No card yet: one quiet line, in a card's 20 and 20 on the surface. */
const EMPTY = 20;

type HeightOf = (card: LovelaceCardConfig, fallback: number) => number;

/**
 * How many of the header's items a line holds in `width` (#291), 8 apart: a round or a chip of its icon alone 44 at
 * the least, a round with its name under it 64, a chip with its name 96.
 */
export const swipeHeld = (config: LovelaceCardConfig, width: number): number =>
  Math.max(
    1,
    Math.floor(
      (width + 8) /
        ((config['header_names'] === true ? (config['header'] === 'chips' ? 96 : 64) : 44) + 8),
    ),
  );

/**
 * The header over its pages, or under them (#291), from its config: a card of the person's (`header: { type }`) as
 * it declares itself, held as a page is; or a line of chips (44), of rounds (44, 8 apart) or of rounds with their names
 * under them (64, 16 apart) a page, in the lines its pages take at a 360 column, the surface's 20 round them past a
 * card's. 20 parts it from the pages on the surface and 16 on the page, and none under their marks (`marked`), which
 * keep their own under their bars. None for one page.
 */
function swipeHead(
  config: LovelaceCardConfig,
  pages: number,
  marked: boolean,
  heightOf: HeightOf,
): number {
  const head: unknown = config['header'];
  const bare = plain(config);
  const apart = config['header_position'] === 'bottom' && marked ? 0 : bare ? 16 : 20;
  const card = head as LovelaceCardConfig | null;
  if (typeof card?.type === 'string')
    return heightOf(card, OTHER) + (bare ? 0 : onSurface(card) - 20) + apart;
  if ((head !== 'chips' && head !== 'rounds') || pages < 2) return 0;
  const named = head === 'rounds' && config['header_names'] === true;
  const between = head === 'chips' ? 0 : named ? 16 : 8;
  const lines = Math.ceil(pages / swipeHeld(config, bare ? 360 : 320));
  return lines * ((named ? 64 : 44) + between) - between + apart + (bare ? 0 : 20);
}

/**
 * Its height at a 360 column, from its config alone: its tallest card as that card declares itself — held on the
 * surface, a card of Fluvy's keeps its height, its padding the surface's, and what stands on the page or a row has the
 * surface's padding round it past its own (`onSurface`) — the marks under them where its row has more than one stop,
 * and its header (`swipeHead`). With no card, its quiet line. `heightOf` is what counts a card: its declaration, or the
 * automatic dashboard's reading of it with the house (`house-heights.ts`).
 */
export function swipeHeight(
  config: LovelaceCardConfig,
  heightOf: HeightOf = layoutHeightOf,
): number {
  const cards = swipeCards(config);
  if (!cards.length) return plain(config) ? EMPTY : EMPTY + 40;
  const held = plain(config) ? () => 0 : onSurface;
  const marks = swipeMarks(config, swipeStops(config, cards.length, swipeColumns(config, 360)));
  return (
    Math.max(...cards.map((card) => heightOf(card, OTHER) + held(card))) +
    marks +
    swipeHead(config, cards.length, marks > 0, heightOf)
  );
}

export const SWIPE_FAMILY: readonly FamilyEntry[] = [['fluvy-swipe-card', swipeHeight]];
