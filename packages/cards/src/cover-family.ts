import type { LovelaceCardConfig } from '@fluvy/core';
import type { FamilyEntry } from './energy-family.js';
import { chipBlock, chipRows } from './shared/heights.js';
import {
  deviceHeights,
  deviceParts,
  deviceSections,
  partsHeight,
  partsOf,
} from './shared/parts.js';

/**
 * The Cover card, announced at start and defined when its chunk lands (`cover-cards.ts`), as the Vacuum card is: what
 * the card picker lists and how tall the card is at a 360 column, without the card itself. Every page carries this
 * file: it stays tiny.
 */

/* cover / valve supported_features */
export const OPEN = 1;
export const CLOSE = 2;
export const SET_POSITION = 4;
export const STOP = 8;
export const OPEN_TILT = 16;
export const CLOSE_TILT = 32;
export const SET_TILT_POSITION = 128;
/** What a cover draws where the house is not there to say (`layoutHeight`; one never read): position, commands. */
export const USUAL = OPEN | CLOSE | SET_POSITION | STOP;

/**
 * A cover's presets (`position_presets`, `tilt_presets`, #203): whole percents of the card's own figure, in the
 * config's order, each once; what is no number (the editor writes them as words) is left out.
 */
export function presetsOf(list: unknown): number[] {
  const presets: number[] = [];
  for (const item of Array.isArray(list) ? (list as unknown[]) : []) {
    const value = typeof item === 'string' && item.trim() ? Number(item) : item;
    if (typeof value !== 'number' || !Number.isFinite(value)) continue;
    const percent = Math.min(100, Math.max(0, Math.round(value)));
    if (!presets.includes(percent)) presets.push(percent);
  }
  return presets;
}

/** A favourite as a config writes it, as far as a height reads it: none that is not an object. */
const favoritesOf = (
  config: LovelaceCardConfig,
): { name?: unknown; position?: unknown; tilt?: unknown }[] =>
  Array.isArray(config['favorites'])
    ? (config['favorites'] as unknown[]).filter(
        (favorite): favorite is Record<string, unknown> =>
          favorite !== null && typeof favorite === 'object',
      )
    : [];

/**
 * What a cover the house is not there to say draws for its config: its usual parts, and its tilt where the config
 * asks for the tilt's slats or presets (#203), or a favourite sets it, so a card asked for them keeps their room
 * before its cover is read.
 */
export const usualFor = (config: LovelaceCardConfig): number =>
  config['tilt_style'] === 'slats' ||
  presetsOf(config['tilt_presets']).length ||
  favoritesOf(config).some((favorite) => typeof favorite.tilt === 'number')
    ? USUAL | SET_TILT_POSITION
    : USUAL;

/**
 * The rows a row of presets takes (#203): its chips' rows of 44, every chip counted as long as the longer of the ends'
 * words.
 */
const presetRows = (list: unknown): number => {
  const count = presetsOf(list).length;
  return count ? chipRows(Array<string>(count).fill('Closed')) : 0;
};

/**
 * The Cover card's parts (#284), as `sections` names them, in the order it draws them where a config names none: its
 * head, its position (the ruler, the tilt beside it where the column holds it), its commands (`controls`), the
 * position's presets, the tilt on a row of its own, the tilt's presets, its favourites, the person's own keys, its
 * extra rows, the quick actions. A cover with no position draws its tilt over its commands (`TILT_FIRST`).
 */
export const COVER_SECTIONS = deviceSections(
  'position',
  'controls',
  'position_presets',
  'tilt',
  'tilt_presets',
  'favorites',
);
export type CoverSection = (typeof COVER_SECTIONS)[number];

/** The order of a cover that takes no position, where its config names none: its tilt over its commands. */
const TILT_FIRST: readonly CoverSection[] = deviceSections(
  'tilt',
  'controls',
  'tilt_presets',
  'favorites',
);

/**
 * The parts a cover's config draws, in its order (#284): the ones `sections` names, each once, else the card's own
 * order — its tilt over its commands where it takes no position (`positioned`, as the house describes it); each unless
 * the config hides it or lists none of it. The compact card is its head and its commands, and what the person adds.
 */
export function coverSections(config: LovelaceCardConfig, positioned = true): CoverSection[] {
  const full = config['variant'] !== 'compact';
  const tilt = full && config['show_tilt'] !== false;
  return partsOf(
    config,
    COVER_SECTIONS,
    {
      ...deviceParts(config, full),
      position: full,
      controls: true,
      position_presets: full && presetRows(config['position_presets']) > 0,
      tilt,
      tilt_presets: tilt && presetRows(config['tilt_presets']) > 0,
      favorites: full && config['show_favorites'] !== false,
    },
    positioned ? COVER_SECTIONS : TILT_FIRST,
  );
}

/**
 * Whether the tilt's presets stand under their label (#203): unless they follow the tilt's own row (`row`, drawn
 * there), or the commands right under it — where the tilt stands beside the position, where it is not drawn, or where
 * a person's order (#284) puts them away from it, their label says what they set. `drawn`: the parts drawn, in order.
 */
export function tiltPresetsNamed(drawn: readonly CoverSection[], row: boolean): boolean {
  const at = drawn.indexOf('tilt_presets');
  const before = drawn[at - 1];
  return !row || !(before === 'tilt' || (before === 'controls' && drawn[at - 2] === 'tilt'));
}

/**
 * The favourites under their label (`show_favorites`), those the cover can go to: a position where it takes one, its
 * slats' angle where it sets them (the tilt shown or not). Their chips' rows are counted by what each says in English,
 * every chip as long as its longest words: its name, then where it goes ("closed", or "tilt 100 %").
 */
function favoritesBlock(config: LovelaceCardConfig, positioned: boolean, tilts: boolean): number {
  if (config['show_favorites'] === false) return 0;
  const labels = favoritesOf(config).flatMap(({ name, position, tilt }) => {
    const goes =
      positioned && typeof position === 'number'
        ? 'closed'
        : tilts && typeof tilt === 'number'
          ? 'tilt 100 %'
          : '';
    return !goes ? [] : [typeof name === 'string' && name ? `${name} · ${goes}` : goes];
  });
  const style = config['favorites_style'] === 'chips' ? 'chips' : 'full';
  return chipBlock(chipRows(labels, style), style);
}

/**
 * The card's height at a 360 column, for the automatic dashboard's columns, for what the cover does (`features`, as
 * the house describes it: `house-heights.ts`; the whole card where it is not there to say): its parts
 * (`coverSections`) in their order (#284) — the head; the position: the ruler with its side column (160, 24 under what
 * it follows for its knob, 8 under its end), 16 taller where the tilt is drawn beside it as its slats, or the
 * horizontal card's row (#244: the label's 16 line over the ruler's 44, 24 under what it follows); the commands (44);
 * each row of presets the cover can go to, 12 under what it follows, the tilt's under their label where they stand
 * away from it (16, the 20 label, 8, its rows); the tilt on a row of its own (its readout and stepper, 64, or its
 * slats and their ruler, 120), on a cover with no position and under the horizontal card's commands; the favourites
 * the cover can go to; the keys, the rows it lists (#262) and the quick actions. A head left with nothing in it goes,
 * with the gap under it: the 24 over a position's ruler, else 16 (#259).
 */
export function coverHeight(config: LovelaceCardConfig, features = usualFor(config)): number {
  const positioned = (features & SET_POSITION) !== 0;
  const parts = coverSections(config, positioned);
  const across = config['variant'] === 'horizontal';
  const sets = (features & SET_TILT_POSITION) !== 0;
  const tilt =
    parts.includes('tilt') && (features & (SET_TILT_POSITION | OPEN_TILT | CLOSE_TILT)) !== 0;
  const slats = tilt && sets && config['tilt_style'] === 'slats';
  // the tilt on a row of its own: where no position stands beside it, or across the horizontal card's commands
  const row = tilt && (!positioned || across);
  const position = presetRows(config['position_presets']);
  const tilts = presetRows(config['tilt_presets']);
  const favorites = favoritesBlock(config, positioned, sets);
  const heights: Record<CoverSection, number | null> = {
    ...deviceHeights(config),
    position: positioned ? (across ? 60 : slats ? 176 : 160) : null,
    controls: 44,
    position_presets: positioned && position ? 44 * position : null,
    tilt: row ? (slats ? 120 : 64) : null,
    tilt_presets: sets && tilts ? 44 * tilts : null,
    favorites: favorites ? favorites - 16 : null,
  };
  const named = tiltPresetsNamed(
    parts.filter((part) => heights[part] !== null),
    row,
  );
  if (named && heights.tilt_presets !== null) heights.tilt_presets += 28;
  return partsHeight(parts, heights, {
    position: 24,
    position_presets: 12,
    tilt_presets: named ? 16 : 12,
  });
}

export const COVER_FAMILY: readonly FamilyEntry[] = [['fluvy-cover-card', coverHeight]];
