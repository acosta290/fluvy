import type { LovelaceCardConfig } from '@fluvy/core';
import { cameraRatio, plateHeight } from './devices-family.js';
import type { FamilyEntry } from './energy-family.js';
import { CHIP_GLYPH, chipBlock, chipRows, COLUMN, readingSaves } from './shared/heights.js';
import { pretty } from './shared/mode-words.js';
import { deviceHeights, deviceParts, ordersParts, partsHeight, partsOf } from './shared/parts.js';

/**
 * The Vacuum card, announced at start and defined when its chunk lands (`vacuum-cards.ts`), as the Slider card is:
 * what the card picker lists and how tall the card is at a 360 column, without the card itself. Every page carries
 * this file: it stays tiny.
 */

export type Command = 'start' | 'pause' | 'stop' | 'dock' | 'locate';

/** What a robot does, each by its bit of `supported_features`; 0 where its kind has none. */
export type RobotBits = Readonly<Record<Command | 'suction' | 'battery', number>>;

export const VACUUM_BITS: RobotBits = {
  pause: 4,
  stop: 8,
  dock: 16,
  suction: 32,
  battery: 64,
  locate: 512,
  start: 8192,
};

/** A lawn mower is the same machine outdoors, with three features of its own. */
export const MOWER_BITS: RobotBits = {
  start: 1,
  pause: 2,
  dock: 4,
  stop: 0,
  locate: 0,
  suction: 0,
  battery: 0,
};

/**
 * What a robot draws where the house is not there to say (`layoutHeight`; one never read): Start, Stop and Dock, its
 * battery and its suction.
 */
export const usual = (bits: RobotBits): number =>
  bits.start | bits.stop | bits.dock | bits.battery | bits.suction;

/**
 * What the house says of a robot: what it does (`supported_features`; its kind's usual where the house has not read
 * it), whether it reports its own battery (`battery_level`), its suction's speeds.
 */
export interface RobotDoes {
  readonly features: number | undefined;
  readonly level: boolean;
  readonly speeds: readonly string[];
}

type Bag = Readonly<Record<string, unknown>>;
const isBag = (value: unknown): value is Bag =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The map a config asks for (`map`: a block of its own, #265), unless it hides it (`show_map`). */
export const mapOf = (config: LovelaceCardConfig): Bag | undefined =>
  config['show_map'] !== false && isBag(config['map']) ? config['map'] : undefined;

/**
 * A map's plate in a column: its shape (`aspect_ratio`: one of the camera's named ones or `w:h`, 4:3 where it says
 * none) across it, on the 4 grid; never the picture's own shape, which only its first frame would say.
 */
export function mapPlate(map: Bag, width = COLUMN): number {
  const asked = map['aspect_ratio'];
  return plateHeight(width, cameraRatio(asked === undefined || asked === 'native' ? '4:3' : asked));
}

/**
 * The rows the presets' chips take at `width` (`presets`, unless hidden by `show_presets`): laid out by their names
 * as the config writes them, and the glyph of each that has an icon; one row where they are the house's areas
 * (`presets: areas`), which only the house knows.
 */
export function presetRows(config: LovelaceCardConfig, width = COLUMN): number {
  const presets: unknown = config['presets'];
  if (config['show_presets'] === false) return 0;
  if (presets === 'areas') return 1;
  const named = Array.isArray(presets) ? presets.filter(isBag) : [];
  return chipRows(
    named.map((preset) => String(preset['name'] ?? '')),
    config['presets_style'] === 'chips' ? 'chips' : 'full',
    width,
    undefined,
    named.map((preset) => (preset['icon'] ? CHIP_GLYPH : 0)),
  );
}

/** The presets' chips under what precedes them: 16, then their rows of 44 (content-sized ones 8 apart). */
export const presetsBlock = (rows: number, style?: unknown): number =>
  rows ? 16 + rows * 44 + (style === 'chips' ? (rows - 1) * 8 : 0) : 0;

/**
 * The card's parts (#284), as `sections` names them, in the order it has always drawn them where a config names none
 * (`vacuumSections`: the rows under the map where there is one). The drive pad is a part only where it is named
 * (`drive`: the pad in a room of its own, its first press starting remote control), else the Drive command's
 * (`show_drive`), which takes the battery's and the suction's room while the robot is driven.
 */
export const VACUUM_SECTIONS = [
  'head',
  'map',
  'presets',
  'readouts',
  'battery',
  'controls',
  'buttons',
  'suction',
  'rows',
  'quick_actions',
  'drive',
] as const;
export type VacuumSection = (typeof VACUUM_SECTIONS)[number];

/** The drive pad's ring: the remote's 176, where its room holds it (as a part of the card, `drive`, its height). */
export const DRIVE_RING = 176;

/**
 * The parts a config draws, in its order (#284): the ones `sections` names, each once, else — none named — as the card
 * has always drawn them: the head, the map, the extra rows under it where there is one (#262), the presets, the
 * readouts, the battery, the commands, the person's own keys under them, the suction, the rows where no map stands
 * over them, the quick actions; each where the config gives it something to draw (the battery and the suction unless
 * hidden: what the robot has decides whether they show). The compact card has its head, its commands, the keys and the
 * quick actions alone.
 */
export function vacuumSections(config: LovelaceCardConfig): VacuumSection[] {
  const full = config['variant'] !== 'compact';
  const map = full && mapOf(config) !== undefined;
  return partsOf(
    config,
    VACUUM_SECTIONS,
    {
      ...deviceParts(config, full),
      map,
      presets: full && presetRows(config) > 0,
      readouts:
        full &&
        Boolean(config['area_entity'] || config['duration_entity'] || config['remaining_entity']),
      battery: full && config['show_battery'] !== false,
      controls: true,
      suction: full && config['show_suction'] !== false,
      drive: full && ordersParts(config),
    },
    map
      ? [
          'head',
          'map',
          'rows',
          'presets',
          'readouts',
          'battery',
          'controls',
          'buttons',
          'suction',
          'quick_actions',
        ]
      : VACUUM_SECTIONS,
  );
}

/**
 * The card's height at a 360 column, for the automatic dashboard's columns: its padding and each part it draws
 * (`vacuumSections`) 16 under the one before, in any order (#284). The head (44); the map's plate; the presets' rows
 * of chips; the readouts' row (44); the battery (a label, the gauge and its marks: 96, less what a reading of its own
 * style gives up: `readingSaves`, #271) where the robot has one; the
 * commands (44) it takes (the compact card's always); its suction as a row of chips under a label — what it does as
 * the house describes it (`house-heights.ts`); where the house is not there to say, every part, and two rows of suction
 * chips. The drive pad's ring where it is a part; the extra rows (60 each), the person's own keys, the quick actions'
 * line. A head left with nothing in it goes, with the 16 under it (#259).
 */
export function vacuumHeight(config: LovelaceCardConfig, does?: RobotDoes): number {
  const compact = config['variant'] === 'compact';
  const id = config['entity'];
  const bits = typeof id === 'string' && id.startsWith('lawn_mower.') ? MOWER_BITS : VACUUM_BITS;
  const features = does?.features ?? usual(bits);
  const has = (key: Command | 'suction' | 'battery'): boolean =>
    bits[key] !== 0 && (features & bits[key]) !== 0;
  const style = config['suction_style'] === 'chips' ? 'chips' : 'full';
  const map = mapOf(config);
  // each part's height, none where it draws nothing
  const heights: Readonly<Record<VacuumSection, number | null>> = {
    ...deviceHeights(config),
    map: map ? mapPlate(map) : null,
    presets: presetsBlock(presetRows(config), config['presets_style']) - 16,
    readouts: 44,
    battery:
      config['battery_entity'] || does?.level || has('battery') ? 96 - readingSaves(config) : null,
    controls:
      compact || has('start') || has('pause') || has('stop') || has('dock') || has('locate')
        ? 44
        : null,
    suction: has('suction')
      ? chipBlock(does ? chipRows(does.speeds.map(pretty), style) : 2, style) - 16
      : null,
    drive: DRIVE_RING,
  };
  return partsHeight(vacuumSections(config), heights);
}

export const VACUUM_FAMILY: readonly FamilyEntry[] = [['fluvy-vacuum-card', vacuumHeight]];
