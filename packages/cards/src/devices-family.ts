import type { LovelaceCardConfig } from '@fluvy/core';
import type { FamilyEntry } from './energy-family.js';
import { columnsOf } from './shared/config.js';
import { COLUMN, EMPTY, HEAD, optionBlock, ROW, rowsOf, rowsUnder } from './shared/heights.js';
import { deviceHeights, deviceParts, partsHeight, partsOf } from './shared/parts.js';

/**
 * The security and devices family (the lock, the alarm and its keypad, the camera, the cameras, the 3D printer), announced at start and defined
 * when its chunk lands (`devices-cards.ts`), as the energy and media families are: what the card picker lists and how
 * tall each card is at a 360 column, without the cards themselves.
 */

/**
 * The Lock card's parts (#284), as `sections` names them, in the order it draws them where a config names none: its
 * head, its slide (`controls`), the latch's Open door (`open`, where the lock has one), the person's own keys, its extra
 * rows, the quick actions.
 */
export const LOCK_SECTIONS = [
  'head',
  'controls',
  'open',
  'buttons',
  'rows',
  'quick_actions',
] as const;
export type LockSection = (typeof LOCK_SECTIONS)[number];

/**
 * The parts a lock's config draws, in its order (#284): the ones `sections` names, each once, else its head, its slide,
 * the latch, the keys under them, its rows and the quick actions; the compact card has no latch and no rows.
 */
export function lockSections(config: LovelaceCardConfig): LockSection[] {
  const full = config['variant'] !== 'compact';
  return partsOf(config, LOCK_SECTIONS, {
    ...deviceParts(config, full),
    controls: true,
    open: full,
  });
}

/**
 * The lock: its parts (`lockSections`), 16 apart, in any order (#284): the head and its slide (44 each), the latch's
 * row (44) where the lock has one (`latch`: `lock.open`, as the house describes it — `house-heights.ts`; none where it
 * is not there to say), its rows, the keys, the quick actions; a head left with nothing in it goes, with the 16 under
 * it (#259).
 */
export const lockHeight = (config: LovelaceCardConfig, latch = false): number =>
  partsHeight(lockSections(config), {
    ...deviceHeights(config),
    controls: 44,
    open: latch ? 44 : null,
  });

/** A panel's arm modes by their `supported_features` bits; disarm every panel has. */
const ARM_BITS: Readonly<Record<string, number>> = {
  arm_home: 1,
  arm_away: 2,
  arm_night: 4,
  arm_custom_bypass: 16,
  arm_vacation: 32,
};
/** A panel that reports no features still arms home and away (the card's own default). */
const DEFAULT_ARMS = 1 | 2;

/**
 * The modes the alarm card draws: the config's, those the panel supports; else every mode the panel has (home and
 * away where it writes no features, or the house is not there to say). Their count decides the rows: no mode's word
 * is wider than a cell.
 */
const alarmModes = (config: LovelaceCardConfig, features: number): number => {
  const arms = features || DEFAULT_ARMS;
  const asked = Array.isArray(config['modes'])
    ? (config['modes'] as unknown[]).filter((m): m is string => typeof m === 'string')
    : ['disarm', ...Object.keys(ARM_BITS)];
  return asked.filter((mode) => mode === 'disarm' || (arms & (ARM_BITS[mode] ?? 0)) !== 0).length;
};

/**
 * The Alarm card's parts (#284), as `sections` names them, in the order it draws them where a config names none: its
 * head, its modes (`modes`: the tiles under their label, the compact card's chips), the person's own keys, its extra
 * rows, the quick actions.
 */
export const ALARM_SECTIONS = ['head', 'modes', 'buttons', 'rows', 'quick_actions'] as const;
export type AlarmSection = (typeof ALARM_SECTIONS)[number];

/**
 * The parts an alarm's config draws, in its order (#284): the ones `sections` names, each once, else its head, its
 * modes, the keys under them, its rows and the quick actions; the compact card has no rows.
 */
export function alarmSections(config: LovelaceCardConfig): AlarmSection[] {
  return partsOf(config, ALARM_SECTIONS, {
    ...deviceParts(config, config['variant'] !== 'compact'),
    modes: true,
  });
}

/**
 * The alarm: its parts (`alarmSections`), 16 apart, in any order (#284): the head; the modes as option tiles under
 * their label (a row of three; two rows for a panel that arms four ways or more), the compact card's one row of chips;
 * its rows, the keys, the quick actions. The panel's `features` are the house's (`house-heights.ts`). A head left with
 * nothing in it goes, with the 16 under it (#259).
 */
export const alarmHeight = (config: LovelaceCardConfig, features = 0): number =>
  partsHeight(alarmSections(config), {
    ...deviceHeights(config),
    modes:
      config['variant'] === 'compact'
        ? 44
        : optionBlock(rowsOf(Math.max(1, alarmModes(config, features)), 3)) - 16,
  });

/** The shapes a camera's picture can take (`aspect_ratio`): width over height; `native` is the camera's own. */
export const CAMERA_RATIOS = ['16:9', '4:3', '3:2', '1:1', '2:1', '21:9', 'native'] as const;
export type CameraRatio = (typeof CAMERA_RATIOS)[number];

/**
 * A camera's picture as width over height: one of the named shapes, `w:h` or `w/h` or a height in % of the width
 * (Home Assistant's `aspect_ratio` forms), else 16:9. `native` (the camera's own) is 16:9 until a frame says otherwise.
 */
export function cameraRatio(value: unknown, native?: number): number {
  if (value === 'native') return native && native > 0 ? native : 16 / 9;
  if (typeof value === 'string') {
    const pair = /^\s*(\d+(?:\.\d+)?)\s*[:/x]\s*(\d+(?:\.\d+)?)\s*$/.exec(value);
    if (pair && Number(pair[2]) > 0) return Number(pair[1]) / Number(pair[2]);
    const percent = /^\s*(\d+(?:\.\d+)?)\s*%\s*$/.exec(value);
    if (percent && Number(percent[1]) > 0) return 100 / Number(percent[1]);
  }
  return 16 / 9;
}

/** The lowest a picture goes, whatever its shape: its two rounds (44) with 12 above and below. */
export const PLATE_FLOOR = 68;
/** Under this a picture holds its rounds and the live pill, not the clock beside them (they would share a column). */
export const CLOCK_PLATE = 108;
/** Under this a picture's rounds share the rows of "Live" (12 + 24 + 8 + 44 + 12). */
export const ROUNDS_PLATE = 100;

/** A camera's picture in a column: its height for the ratio, on the 4 px grid. */
export const plateHeight = (width: number, ratio: number): number =>
  Math.max(PLATE_FLOOR, Math.round(width / ratio / 4) * 4);

/** The camera: the head and its picture across a 320 column (180 at 16:9), then its rows. */
export const cameraHeight = (config: LovelaceCardConfig): number =>
  100 + plateHeight(320, cameraRatio(config['aspect_ratio'])) + rowsUnder(config);

/**
 * The Cameras card at a 360 column: its cameras (those it lists, else its area's — `inArea`, as the house counts them in
 * `house-heights.ts`; two where it is not there to say), a row of 60 each in `list`; else rows of tiles across its 320,
 * as many a row as the card lays there (`cameraColumns`: two, three of the pictures alone, never more than it has),
 * each its picture in the card's shape and the 16 + 44 under it (16 apart), or a picture's caption (8 + 20, 8 apart)
 * in `compact`. None: the empty panel.
 */
export function camerasHeight(config: LovelaceCardConfig, inArea = 2): number {
  const list = [config['cameras'], config['entities']].find(
    (value): value is readonly unknown[] => Array.isArray(value) && value.length > 0,
  );
  const n = list?.length ?? (config['area'] ? inArea : 0);
  if (!n) return HEAD + EMPTY;
  if (config['variant'] === 'list') return HEAD + ROW * n;
  const compact = config['variant'] === 'compact';
  const gap = compact ? 8 : 16;
  const asked = columnsOf(config['columns'], 'auto');
  const auto = asked === 'auto';
  const columns = Math.min(auto ? n : asked, compact ? (auto ? 3 : 4) : 2);
  const width = (COLUMN - gap * (columns - 1)) / columns;
  const rows = Math.ceil(n / columns);
  const height = plateHeight(width, cameraRatio(config['aspect_ratio'])) + (compact ? 28 : 60);
  return HEAD + rows * height + (rows - 1) * gap;
}

/** The readouts a printer draws where the config names none: its nozzle, its bed and its layer, one row of three. */
const PRINTER_READOUTS = 3;

/**
 * The 3D printer at a 360 column, printing (what the dashboard reserves; at rest, failed or finished it draws less):
 * the row (76); the compact card — the head, the bar (12 + 8) and its line (8 + 20), then the readouts 16 under it
 * in rows of three (44, 12 apart: the ones named with the sensors added, else the three every printer has); the full
 * one — the picture in its shape (16:9 by default) across a 320 column 16 under the head, the progress with its time
 * left (16 + 64) over the bar and its line, the readouts, the buttons (16 + 44). A printer's filament trays, which
 * only some have, are not counted.
 */
export const printerHeight = (config: LovelaceCardConfig): number => {
  if (config['variant'] === 'row') return 76;
  const named = Array.isArray(config['readouts']) ? config['readouts'].length : PRINTER_READOUTS;
  const sensors = Array.isArray(config['sensors']) ? config['sensors'].length : 0;
  const rows = Math.ceil(Math.max(1, named + sensors) / 3);
  const readouts = 16 + rows * 44 + (rows - 1) * 12;
  if (config['variant'] === 'compact') return 64 + 12 + 8 + 8 + 20 + readouts + 20;
  const ratio = cameraRatio(
    typeof config['aspect_ratio'] === 'string' ? config['aspect_ratio'] : undefined,
  );
  const picture = config['show_image'] === false ? 0 : 16 + Math.min(360, plateHeight(320, ratio));
  const controls = config['show_controls'] === false ? 0 : 16 + 44;
  return 64 + picture + 16 + 64 + 12 + 8 + 8 + 20 + readouts + controls + 20;
};

export const DEVICES_FAMILY: readonly FamilyEntry[] = [
  ['fluvy-lock-card', lockHeight],
  ['fluvy-alarm-card', alarmHeight],
  ['fluvy-camera-card', cameraHeight],
  ['fluvy-cameras-card', camerasHeight],
  ['fluvy-printer-card', printerHeight],
];
