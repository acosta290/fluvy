import {
  addEnglish,
  formatNumber,
  isUsable,
  localize,
  resolveEntity,
  stateText,
  type EntityView,
  type HomeAssistant,
} from '@fluvy/core';
import words from '@fluvy/core/locales/en/room-rows.json';
import { countedForms, isWorking, setTone } from '../shared/counted.js';
import { toneFor } from '../shared/domain.js';
import { membersOf, SETS, type RoundsRoom } from '../shared/rounds.js';
import {
  roomLights,
  type RoomCardConfig,
  type RoomRow,
  type RoomRowDrawn,
  type RoomRowSpec,
} from './room-card.js';

/*
 * The Room card's rows of the person's choosing (#319), in a chunk of their own: the rows it lists, in its order — its
 * lights, its climate, its blinds, its fans, its media, every device — each with its own name, icon, tap and hold, its
 * blinds' and its fans' drawn here. Fetched by the first room that lists its rows, which draws its first frame once it
 * is here; a room that lists none draws its four as ever and never pays for it.
 */

// the rows' words, in their chunk: said once it has landed, which a room that lists its rows waits for
addEnglish(words);

/** The rows a room may list, each one of its sets or every device (`all`). */
export const ROOM_ROWS: readonly RoomRow[] = [
  'lights',
  'climate',
  'covers',
  'fans',
  'media',
  'all',
];

/** The rows a room draws where it lists none: its lights, its climate, its media and every device. */
export const DEFAULT_ROWS: readonly RoomRow[] = ['lights', 'climate', 'media', 'all'];

/** A row a room lists: its word, and the entry that says more of it (its name, icon, tap, hold), where it is one. */
interface Listed {
  readonly row: RoomRow;
  readonly own?: RoomRowSpec;
}

/**
 * The rows a room's config lists, each once, in its order: a word of its own alone, or an entry naming one (`row`);
 * what names none it knows is left out.
 */
export function listedRows(config: RoomCardConfig | undefined): Listed[] {
  const seen = new Set<string>();
  return (Array.isArray(config?.rows) ? config.rows : []).flatMap((entry: unknown): Listed[] => {
    const own = typeof entry === 'object' && entry !== null ? (entry as RoomRowSpec) : undefined;
    const row = own ? own.row : entry;
    if (!ROOM_ROWS.includes(row as RoomRow) || seen.has(row as RoomRow)) return [];
    seen.add(row as RoomRow);
    return [own ? { row: row as RoomRow, own } : { row: row as RoomRow }];
  });
}

/** The rows a room asks for: those it lists, else its four (an empty list, or one of words it does not know, as none). */
const askedRows = (config: RoomCardConfig | undefined): readonly RoomRow[] => {
  const listed = listedRows(config).map(({ row }) => row);
  return listed.length ? listed : DEFAULT_ROWS;
};

/**
 * The rows a room draws of those it asks for (`asked`), each where the room holds what it stands for — its lights (a
 * lamp on a plug among them where the card lists one), its thermostat, its blinds (never a door or a gate), its fans,
 * its players, any device for every device. What its height counts (`house-heights.ts`) and its editor shows.
 */
export function heldRows(
  hass: HomeAssistant | undefined,
  config: RoomCardConfig | undefined,
  devices: readonly string[],
  asked = askedRows(config),
): RoomRow[] {
  const room: RoundsRoom = { hass, devices, lights: roomLights(config, devices) };
  return asked.filter((row) =>
    row === 'all' ? devices.length > 0 : membersOf(room, row).length > 0,
  );
}

/** What the rows read of their room: its house, its config and its devices as the card counts them. */
export interface RowsHost {
  readonly hass: HomeAssistant | undefined;
  readonly config: RoomCardConfig | undefined;
  readonly devices: readonly string[];
}

/** States a blind moves in. */
const MOVING: ReadonlySet<string> = new Set(['opening', 'closing']);

/**
 * What a room's blinds say (#319): one moving by Home Assistant's word for it ("Opening"); one alone its state, and
 * how far it is open where it stands between ("Open · 40 %"); several, how many are open ("2 of 5 open", "2/5" where
 * those words would not hold), else Home Assistant's word for them closed.
 */
function blindsLine(hass: HomeAssistant | undefined, views: readonly EntityView[]): string[] {
  const usable = views.filter(isUsable);
  const moving = usable.find((view) => MOVING.has(view.state));
  if (moving) return [stateText(hass, moving)];
  const [first = views[0]!] = usable;
  const position = first.attr<number>('current_position');
  const open = usable.filter((view) => view.state === 'open').length;
  return views.length === 1
    ? [
        typeof position === 'number' && position > 0 && position < 100
          ? `${stateText(hass, first)} · ${formatNumber(hass, position, { digits: 0 })} %`
          : stateText(hass, first),
      ]
    : open
      ? [
          localize(hass, 'room-rows.open_of', { on: open, count: views.length }),
          `${open}/${views.length}`,
        ]
      : [stateText(hass, first)];
}

/**
 * A row of the room's sets that only a listed row draws: its blinds, in their tone while one is open; its fans, in
 * theirs while one turns, saying how many do as its lights' row does — neutral at rest, as every row (#318). None
 * where the room has none.
 */
function setRow({ hass, devices }: RowsHost, row: 'covers' | 'fans'): RoomRowDrawn | undefined {
  const ids = membersOf({ hass, devices }, row);
  if (!ids.length) return undefined;
  const views = ids.map((id) => resolveEntity(hass, id));
  const [word, glyph] = SETS[row];
  return [
    glyph,
    localize(hass, word),
    row === 'covers'
      ? blindsLine(hass, views)
      : countedForms(hass, ids, (id) => resolveEntity(hass, id)),
    setTone(views.some(isWorking), toneFor(views[0]!)),
    row,
  ];
}

/**
 * The rows a room lists, in its order (`listedRows`): the card's own as it drew them (`drawn`: its lights, climate,
 * media and every device, each where it has them), its blinds' and its fans' drawn here; each with its own icon and
 * name, the entry that says them handed on for its tap and hold. A list of none the card's four, as ever.
 */
export function listed(host: RowsHost, drawn: readonly RoomRowDrawn[]): readonly RoomRowDrawn[] {
  const rows = listedRows(host.config);
  if (!rows.length) return drawn;
  return rows.flatMap(({ row, own }): RoomRowDrawn[] => {
    const found =
      drawn.find((each) => each[4] === row) ??
      (row === 'covers' || row === 'fans' ? setRow(host, row) : undefined);
    if (!found) return [];
    const [glyph, title, sub, tone] = found;
    return own ? [[own.icon ?? glyph, own.name || title, sub, tone, row, own]] : [found];
  });
}
