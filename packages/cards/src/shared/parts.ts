import { isEntityId, type LovelaceCardConfig } from '@fluvy/core';
import { statesUnder } from '../room/room-card.js';
import { headless, muted } from './head-lines.js';
import { foldedRows, listedRows, ROW } from './heights.js';

/*
 * A card's parts in an order of the person's own, keys of their own under its commands and small rounds across it
 * (#266 on the Vehicle card, #284 on every card of one device): what every page carries of them, the parts a config
 * draws and what they add to its height, from the config alone. What draws the keys and the rounds is a chunk of its
 * own (`buttons.ts`, with the rounds), fetched by the first card that names them; their editor's fields are the forms'
 * (`parts-editor.ts`).
 */

/** Whether a config names its parts itself (`sections`): a list with something in it. */
export const ordersParts = (config: LovelaceCardConfig): boolean => {
  const listed: unknown = config['sections'];
  return Array.isArray(listed) && listed.length > 0;
};

/**
 * The parts a config draws, in its order: the ones `sections` names, each once, of those the card has (`all`), else —
 * none named, or an empty list — the card's own order (`standing`, every part by default); each where `shows` says it
 * has something to draw.
 */
export function partsOf<P extends string>(
  config: LovelaceCardConfig,
  all: readonly P[],
  shows: Readonly<Record<P, unknown>>,
  standing: readonly P[] = all,
): P[] {
  const listed = ordersParts(config)
    ? [...new Set<unknown>(config['sections'] as unknown[])]
    : standing;
  return listed.filter(
    (key): key is P => (all as readonly unknown[]).includes(key) && Boolean(shows[key as P]),
  );
}

/**
 * A card of parts at a 360 column: its padding (20 above and below) and each part it draws 16 under the one before, in
 * any order; a part with nothing to draw (`null`) adds nothing, nor the 16 over it.
 */
export const partsHeight = <P extends string>(
  parts: readonly P[],
  heights: Readonly<Record<P, number | null>>,
): number =>
  parts.reduce((sum, key) => {
    const height = heights[key];
    return height === null ? sum : sum + 16 + height;
  }, 24);

/**
 * What a card's head adds as one of its parts: its 44; a head left with nothing in it (#259, its line and its badge
 * its config's) is not drawn, the 16 under it gone with it.
 */
export const headPart = (config: LovelaceCardConfig): number =>
  headless(config, muted(config)) ? -16 : 44;

/**
 * The parts every card of one device has (#284): its head, the person's own keys under its commands, the quick actions;
 * and its extra rows (#262) where its layout draws them (`rows`) — each where its config gives it something to draw.
 */
export const deviceParts = (config: LovelaceCardConfig, rows: boolean) =>
  ({
    head: true,
    rows: rows && listedRows(config) > 0,
    buttons: buttonsListed(config).length > 0,
    quick_actions: quickHeight(config) > 0,
  }) as const;

/** …and what each of them adds to its card's height (`partsHeight`). */
export const deviceHeights = (config: LovelaceCardConfig) =>
  ({
    head: headPart(config),
    rows: ROW * foldedRows(listedRows(config), config['max_rows']),
    buttons: buttonsHeight(config),
    quick_actions: quickHeight(config),
  }) as const;

/**
 * The quick actions' line where the config lists any (#251, #284): one line of rounds, 44 tall, 64 where their states
 * stand under their glyphs (`statesUnder`, as a room's).
 */
export const quickHeight = (config: LovelaceCardConfig): number => {
  const listed = config['quick_actions'];
  if (!Array.isArray(listed) || !listed.length) return 0;
  return statesUnder(config as Parameters<typeof statesUnder>[0]) ? 64 : 44;
};

/** The keys a config lists of its own (`buttons`): an entity's (its id, or an entry naming it), or an action's. */
export const buttonsListed = (config: LovelaceCardConfig): readonly unknown[] => {
  const listed = config['buttons'];
  return Array.isArray(listed)
    ? listed.filter((entry: unknown) => {
        const own = entry as { readonly entity?: unknown; readonly tap_action?: unknown } | null;
        return typeof entry === 'string'
          ? isEntityId(entry)
          : isEntityId(own?.entity) ||
              (typeof own?.tap_action === 'object' && own.tap_action !== null);
      })
    : [];
};

/** The keys a 360 column lays in a row: cells of 56 at least across its 320 (a name never widens a cell). */
export const KEYS_A_ROW = 5;

/** Those keys at a 360 column: rows of five, a round and its word (64), 12 between. */
export const buttonsHeight = (config: LovelaceCardConfig): number => {
  const rows = Math.ceil(buttonsListed(config).length / KEYS_A_ROW);
  return rows ? 64 * rows + 12 * (rows - 1) : 0;
};
