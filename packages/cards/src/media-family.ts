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
 * The media family, announced at start and defined when its chunk lands (`media-cards.ts`), as the energy family
 * is: what the card picker lists, how tall each card is at a 360 column and the rounds a compact row names, without
 * the cards themselves — so the pages that show no player (Settings, the Activity page) never carry them.
 */

/** The rounds a compact row can carry (`controls`), in the order they are named. */
export const MEDIA_CONTROLS = ['power', 'previous', 'play', 'next', 'volume'] as const;
export type MediaControl = (typeof MEDIA_CONTROLS)[number];

/** The now-playing strip's rounds when `controls` is left out: today's strip. */
export const NOW_PLAYING_CONTROLS: readonly MediaControl[] = ['previous', 'play', 'next', 'volume'];

const isControl = (value: unknown): value is MediaControl =>
  typeof value === 'string' && (MEDIA_CONTROLS as readonly string[]).includes(value);

/**
 * The `controls` a card was given, as it draws them: in the order written, each once, only names it knows;
 * `fallback` when the key is left out (or is not a list). An empty list is an empty list.
 */
export function mediaControls(
  raw: unknown,
  fallback: readonly MediaControl[],
): readonly MediaControl[] {
  if (!Array.isArray(raw)) return fallback;
  return [...new Set(raw.filter(isControl))];
}

/** The sources a card lists at most (its own `MAX_SOURCES`). */
const MAX_SOURCES = 6;

/**
 * The Media card's parts (#284), as `sections` names them, in the order it draws them where a config names none: its
 * head (the artwork and what plays), its seek line, its transport, its volume, its sources, the person's own keys, its
 * extra rows, the quick actions. The mini row has none.
 */
export const MEDIA_SECTIONS = deviceSections('seek', 'transport', 'volume', 'sources');
export type MediaSection = (typeof MEDIA_SECTIONS)[number];

/**
 * The parts a player's config draws, in its order (#284): the ones `sections` names, each once, else its head, its
 * seek line, its transport, its volume and its sources unless hidden, the keys, its rows and the quick actions; the
 * hero keeps its volume's room whatever it shows. The mini row is its own.
 */
export const mediaSections = (config: LovelaceCardConfig): MediaSection[] =>
  partsOf(config, MEDIA_SECTIONS, {
    ...deviceParts(config, true),
    head: true,
    seek: true,
    transport: true,
    volume: config['variant'] === 'hero' || config['show_volume'] !== false,
    sources: config['show_source'] !== false,
  });

/**
 * The player at a 360 column: its parts (`mediaSections`) in their order (#284) — the artwork and its words (80), the
 * seek line (60, 20 under what it follows), the transport (48), the volume under its label (72), the sources as chips
 * under their label where the player has some (six at most, filled rows: the house lists them, `house-heights.ts`;
 * none where it is not there to say), the keys, the rows it lists (#262), the quick actions. The hero is its 200 art and
 * its words (316, the 24 over its art its own), its seek line, its transport (56, 24 under the seek line) and its
 * volume's room, whatever it shows: 600 with them; the mini row its own 76. A player that is off draws no transport
 * where the head's power round turns it on: the on height is the one reserved.
 */
export function mediaHeight(config: LovelaceCardConfig, sources: readonly string[] = []): number {
  if (config['variant'] === 'mini') return 76;
  const hero = config['variant'] === 'hero';
  const style = config['source_style'] === 'chips' ? 'chips' : 'full';
  const chips = chipBlock(chipRows(sources.slice(0, MAX_SOURCES), style), style);
  return partsHeight(
    mediaSections(config),
    {
      ...deviceHeights(config, false),
      head: hero ? 316 : 80,
      seek: 60,
      transport: hero ? 56 : 48,
      volume: 72,
      sources: chips && !hero ? chips - 16 : null,
    },
    hero ? { head: 0, transport: 24 } : { seek: 20 },
  );
}

/**
 * The strip: the artwork, its progress line (at rest while nothing has a length) and its rounds' row, none when
 * `controls` is empty.
 */
export const nowPlayingHeight = (config: LovelaceCardConfig): number =>
  mediaControls(config['controls'], NOW_PLAYING_CONTROLS).length ? 212 : 148;

export const MEDIA_FAMILY: readonly FamilyEntry[] = [
  ['fluvy-media-card', mediaHeight],
  ['fluvy-now-playing-card', nowPlayingHeight],
];
