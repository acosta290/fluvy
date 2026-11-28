import { isEntityId, type LovelaceCardConfig } from '@fluvy/core';
import type { RoomCardConfig } from '../room/room-card.js';
import { headless, muted } from './head-lines.js';
import { foldedRows, listedRows, ROW } from './heights.js';
import type { RoundSpec } from './rounds.js';

/*
 * A card's parts in an order of the person's own, keys of their own under its commands and small rounds across it
 * (#266 on the Vehicle card, #284 on every card of one device): what every page carries of them, the parts a config
 * draws and what they add to its height, from the config alone. What draws the keys and the rounds is a chunk of its
 * own (`buttons.ts`, with the rounds), fetched by the first card that names them; their editor's fields are the forms'
 * (`parts-editor.ts`).
 */

/**
 * The parts of a card of one device that keeps its keys, its rows and its quick actions at its foot (#284), in the order
 * it draws them where a config names none: its head, its own (`own`), the person's own keys, its extra rows, the quick
 * actions.
 */
export const deviceSections = <P extends string>(...own: P[]) =>
  ['head', ...own, 'buttons', 'rows', 'quick_actions'] as const;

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
 * A card of parts at a 360 column: its padding (20 above and below) and each part it draws under the one before, in
 * any order — 16 under it, or the room a part keeps over itself where it is not 16 (`over`: a ruler's knob's past its
 * end, a seek line's) — the first at the card's 20; a part with nothing to draw (`null`) adds nothing, nor the room over
 * it. Rows of one list (`joins`: a fan's oscillation and its direction) that follow one another are drawn in one list,
 * as a card has always drawn them: none between them.
 */
export function partsHeight<P extends string>(
  parts: readonly P[],
  heights: Readonly<Record<P, number | null>>,
  over?: Readonly<Partial<Record<P, number>>>,
  joins: readonly P[] = [],
): number {
  let sum = 40;
  let drawn = false;
  let listed = false;
  for (const key of parts) {
    const height = heights[key];
    const joined = joins.includes(key);
    if (height !== null) sum += (!drawn || (joined && listed) ? 0 : (over?.[key] ?? 16)) + height;
    drawn ||= height !== null;
    listed = joined && (listed || height !== null);
  }
  return sum;
}

/**
 * The parts a card draws as one where they follow one another in its order (`joins`: the rows of one list, which
 * `partsHeight` counts so; a light's brightness and colours in one fold), from the first of them: what each draws
 * (`row`, none where it gives undefined); none from a part another of them leads.
 */
export function joinedRows<P extends string, R>(
  order: readonly P[],
  part: P,
  joins: readonly P[],
  row: (part: P) => R | undefined,
): R[] {
  const at = order.indexOf(part);
  const rows: R[] = [];
  if (at > 0 && joins.includes(order[at - 1] as P)) return rows;
  for (let next = at; next < order.length && joins.includes(order[next] as P); next++) {
    const drawn = row(order[next] as P);
    if (drawn !== undefined) rows.push(drawn);
  }
  return rows;
}

/**
 * What a card's head adds as one of its parts: its 44; a head left with nothing in it (#259, its line and its badge
 * its config's: `quiet`, the card's own answer) is not drawn, the 16 under it gone with it.
 */
export const headPart = (config: LovelaceCardConfig, quiet = muted(config)): number | null =>
  headless(config, quiet) ? null : 44;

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

/** …and what each of them adds to its card's height (`partsHeight`); its head left with nothing in it by `quiet`. */
export const deviceHeights = (config: LovelaceCardConfig, quiet?: boolean) =>
  ({
    head: headPart(config, quiet),
    rows: ROW * foldedRows(listedRows(config), config['max_rows']),
    buttons: buttonsHeight(config),
    quick_actions: quickHeight(config),
  }) as const;

/**
 * Whether the quick actions' states stand under their glyphs (#205): where one of them says its state (its own
 * `show_state`, else the card's `show_quick_states`) and `quick_state_position` does not ask for `beside`. The row and
 * the head are then 20 taller whatever the width draws (what the card declares and what it draws read it alike). A
 * room's rule (`room-card.ts`), and every card's that lists quick actions: here, so the engine imports no card.
 */
export function statesUnder(
  config:
    | Pick<
        RoomCardConfig,
        'show_quick_actions' | 'quick_actions' | 'show_quick_states' | 'quick_state_position'
      >
    | undefined,
): boolean {
  if (!config || config.show_quick_actions === false || config.quick_state_position === 'beside')
    return false;
  // no list asks for the room's own sets, each saying what the card says
  const entries: unknown[] =
    config.quick_actions === undefined ? [{}] : [config.quick_actions].flat();
  return entries.some(
    (entry) =>
      (entry as Partial<RoundSpec> | null)?.show_state ?? config.show_quick_states ?? false,
  );
}

/**
 * The quick actions' line where the config lists any (#251, #284): one line of rounds, 44 tall, 64 where their states
 * stand under their glyphs (`statesUnder`, as a room's).
 */
export const quickHeight = (config: LovelaceCardConfig): number => {
  const listed = config['quick_actions'];
  if (!Array.isArray(listed) || !listed.length) return 0;
  return statesUnder(config as Parameters<typeof statesUnder>[0]) ? 64 : 44;
};

/**
 * Whether a config names its parts, keys of its own or quick actions (#284): what a card of one device fetches what
 * draws them for, before its first frame.
 */
export const takesParts = (config: LovelaceCardConfig): boolean =>
  ordersParts(config) || buttonsListed(config).length > 0 || quickHeight(config) > 0;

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
