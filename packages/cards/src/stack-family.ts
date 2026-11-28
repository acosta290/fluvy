import { layoutHeightOf, type LovelaceCardConfig } from '@fluvy/core';
import type { FamilyEntry } from './energy-family.js';
import { EXPANDER_COLUMN, expanderGap, onSurface } from './expander-family.js';
import { headless, headLines } from './shared/head-lines.js';
import { swipeCards } from './swipe-family.js';

/**
 * The Stack card (#275), announced at start and defined when its chunk lands (`stack-cards.ts`), as the Expander is:
 * what the card picker lists and how tall the card is at a 360 column, without the card itself — and the figures of
 * its layout that height is counted with, which the card lays its cards out by too. Every page carries this file: it
 * stays tiny.
 */

/** A card's padding above and below, 20 and 20: what one held by the stack's surface turns out of its place. */
const PADS = 40;
/** A card of another maker, which declares no height: counted as a head (the 44 in a card's 20 and 20). */
const OTHER = 84;
/** No card yet: one quiet line. */
const EMPTY = 20;

/** Each card keeps its own surface (`keep_cards`): the stack draws none, and joins them. */
export const stackKept = (config: LovelaceCardConfig): boolean => config['keep_cards'] === true;

/** The cards its config lists, in their order: read as the Swipe card reads its own. */
export const stackCards = swipeCards;

/**
 * From one card's content to the next's, in px, as the Expander's (`expanderGap`): the config's on the 4 grid (64 at
 * most), else a card's own rhythm on its surface, 16, the Expander's without a surface — or, with a hairline between
 * them (`divider`), a card's 20 on each side of it, the Expander's on its surface; none between cards that keep their
 * surfaces, which are joined.
 */
export const stackGap = (config: LovelaceCardConfig): number =>
  stackKept(config)
    ? 0
    : expanderGap({ ...config, style: config['divider'] === true ? 'card' : 'plain' });

/**
 * Each of `count` cards' share of a row's width, in their order (`weights`: a list, or figures on a line as the
 * editor writes them, "2 1"): 1 where it says none, or nothing a width can be shared by.
 */
export function stackWeights(config: LovelaceCardConfig, count: number): number[] {
  const said: unknown = config['weights'];
  const list: readonly unknown[] = Array.isArray(said)
    ? said
    : String(said ?? '')
        .split(/[^\d.]+/)
        .filter(Boolean);
  return Array.from({ length: count }, (_, at) => {
    const weight = Number(list[at]);
    return weight > 0 && Number.isFinite(weight) ? weight : 1;
  });
}

/**
 * Whether its cards stand side by side in `width`, each by its share (`weights`: those of the cards that show): asked
 * to (`direction: row`), more than one, and the narrowest of them as wide as `wrap` at least (the Expander's least
 * column, half a phone's section, where it says none) — on its surface, its column and the padding it turns out.
 * Narrower, the row is a column: a phone never draws slivers.
 */
export function stackRow(
  config: LovelaceCardConfig,
  width: number,
  weights: readonly number[],
): boolean {
  if (config['direction'] !== 'row' || weights.length < 2) return false;
  const least = Number(config['wrap'] ?? EXPANDER_COLUMN);
  const out = stackKept(config) ? 0 : PADS;
  const room = width - out - (weights.length - 1) * stackGap(config);
  const whole = weights.reduce((sum, weight) => sum + weight, 0);
  return (room * Math.min(...weights)) / whole + out >= least;
}

/**
 * Whether it draws a head over its cards: it has a title, and its head holds more than that title hidden (#259): its
 * circle, or a line of its own. A head left with nothing in it is none, its title read aloud alone.
 */
export const stackHeaded = (config: LovelaceCardConfig | undefined): boolean =>
  Boolean(config?.['title']) && !headless(config, !config?.['subtitle']);

/** A card as it declares itself, its head a line taller where its name takes two. */
const declared = (card: LovelaceCardConfig, fallback: number): number =>
  layoutHeightOf(card, fallback) + headLines(card);

/**
 * Its height at a 360 column, from its config alone: its cards as each declares itself, one under another (their sum,
 * and the room between them) or, where a 360 column holds its row (`stackRow`), side by side (the tallest). Held on
 * its surface, a card of Fluvy's keeps its height, its padding the surface's; what stands on the page and a row have
 * the surface's padding round them past their own (`onSurface`). Each on its own surface (`keep_cards`), they stand
 * as tall as they declare, joined. Over them its head, where it has a title: its 44 and the room under it (16 on the
 * page). With no card, its quiet line. `heightOf` is what counts a card: its declaration, or the automatic dashboard's
 * reading of it with the house (`house-heights.ts`).
 */
export function stackHeight(
  config: LovelaceCardConfig,
  heightOf: (card: LovelaceCardConfig, fallback: number) => number = declared,
): number {
  const cards = stackCards(config);
  const kept = stackKept(config);
  const gap = stackGap(config);
  const pads = kept ? 0 : PADS;
  const head = stackHeaded(config) ? 44 + (kept ? 16 : gap) : 0;
  if (!cards.length) return pads + head + EMPTY;
  const heights = cards.map((card) => heightOf(card, OTHER) + (kept ? 0 : onSurface(card) - PADS));
  return (
    pads +
    head +
    (stackRow(config, 360, stackWeights(config, cards.length))
      ? Math.max(...heights)
      : heights.reduce((sum, own) => sum + own, (cards.length - 1) * gap))
  );
}

export const STACK_FAMILY: readonly FamilyEntry[] = [['fluvy-stack-card', stackHeight]];
