import type { LovelaceCardConfig } from '@fluvy/core';
import type { FamilyEntry } from './energy-family.js';
import { headless, noLine } from './shared/head-lines.js';
import { EMPTY, entryCount, ROW } from './shared/heights.js';

/*
 * The Waste collection card (#282), announced at start and defined when its chunk lands (`waste-cards.ts`), as the
 * Rounds card is: what the card picker lists, which of its parts a config draws and how tall the card is at a 360
 * column, without the card itself. Every page carries this file: it stays tiny.
 */

/**
 * `full` (default): its head, the next collection, the days ahead and a row a type. `compact`: its head and the next
 * collection. `tile`: a tile.
 */
export type WasteVariant = 'full' | 'compact' | 'tile';
export const WASTE_VARIANTS: readonly WasteVariant[] = ['full', 'compact', 'tile'];

/** The layout a config draws: its `variant`, the full card where it names none. */
export const wasteVariant = (config: LovelaceCardConfig | undefined): WasteVariant => {
  const asked = config?.['variant'] as WasteVariant | undefined;
  return asked && WASTE_VARIANTS.includes(asked) ? asked : 'full';
};

/** The parts a config draws under its head: each unless switched off; the compact card the next collection alone. */
export const wasteParts = (
  config: LovelaceCardConfig,
): { readonly next: boolean; readonly timeline: boolean; readonly rows: boolean } => {
  const full = wasteVariant(config) === 'full';
  return {
    next: !full || config['show_next'] !== false,
    timeline: full && config['show_timeline'] !== false,
    rows: full && config['show_rows'] !== false,
  };
};

/**
 * Whether its head's line is asked away (`subtitle: ''`) with nothing to say in its place: the reminder says itself
 * there where the next collection is hidden.
 */
export const wasteQuiet = (config: LovelaceCardConfig): boolean =>
  noLine(config) && !(config['reminder'] === true && !wasteParts(config).next);

/** Whether the card draws its head: unless it is left with nothing in it (#259), its circle and name asked away too. */
export const wasteHeaded = (config: LovelaceCardConfig): boolean =>
  !headless(config, wasteQuiet(config));

/**
 * The next collection's panel (16, its label's 20, the type's 44, 4, the day's 20, 16) and the days ahead (20, 8, 16,
 * 4, 16).
 */
const NEXT = 120;
const TIMELINE = 64;
/** A tile, and what stands between two rows and between two parts. */
const TILE = 76;
const ROW_GAP = 8;
const GAP = 16;

/**
 * The card at a 360 column, from its config alone: a tile's 76; else 20 above and below, its head (44) where it draws
 * one, the next collection's panel, the days ahead and a row of 60 a type, 8 apart, each part 16 under the one before
 * it; with no type, the empty panel and its hint under the head.
 */
export function wasteHeight(config: LovelaceCardConfig): number {
  if (wasteVariant(config) === 'tile') return TILE;
  const head = wasteHeaded(config) ? 44 : 0;
  const count = entryCount(config, ['types', 'entities']);
  if (!count) return 40 + (head ? head + GAP : 0) + EMPTY + 12;
  const parts = wasteParts(config);
  const blocks = [
    head,
    parts.next ? NEXT : 0,
    parts.timeline ? TIMELINE : 0,
    parts.rows ? count * ROW + (count - 1) * ROW_GAP : 0,
  ].filter(Boolean);
  return 40 + blocks.reduce((sum, block) => sum + block, 0) + GAP * Math.max(0, blocks.length - 1);
}

export const WASTE_FAMILY: readonly FamilyEntry[] = [['fluvy-waste-card', wasteHeight]];
