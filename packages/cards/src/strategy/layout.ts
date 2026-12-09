import { plain } from '@fluvy/core';
import { shortNames } from '../shared/groups.js';
import { listed, part, TAKES } from './edit.js';
import { OUTDOOR, type HomeRegistry } from './home-registry.js';
import type {
  Card,
  CardStyle,
  EnergyRoles,
  Section,
  SourcePower,
  StrategyContext,
  View,
} from './types.js';
// the house's reading is a chunk of its own, fetched with this one: the columns are cut with what the house draws
import { houseHeightOf } from '../house-heights.js';

/*
 * The cards the strategy places and how a view's columns are cut so they end on one line: the small builders the
 * views share, the header every view opens with, and the heights (measured at a 360 column) the cutting reads.
 */

/* ---------- cards ---------- */

export const tile = (entity: string, extra: Record<string, unknown> = {}): Card => ({
  type: 'custom:fluvy-tile-card',
  entity,
  ...extra,
  grid_options: { columns: 6 },
});
export const full = (type: string, extra: Record<string, unknown> = {}): Card => ({
  type: `custom:fluvy-${type}-card`,
  ...extra,
  grid_options: { columns: 12 },
});
export const heading = (
  title: string,
  icon: string,
  entities: readonly string[],
  path?: string,
): Card => ({
  type: 'custom:fluvy-heading-card',
  title,
  icon,
  ...(entities.length ? { entities: [...entities] } : {}),
  ...(path ? { path } : {}),
});
/** A quiet label over a part of a group: a room's name over its lights (#189). */
export const label = (title: string): Card => ({
  type: 'custom:fluvy-heading-card',
  title,
  heading_style: 'label',
});
export const section = (...cards: Card[]): Section => ({ type: 'grid', cards });
/** `...when(value, (v) => [cards])`: the cards only when the house has the thing. */
export const when = <V, T = Card>(
  value: V | undefined | null | false | 0 | '',
  build: (value: V) => T[],
): T[] => (value ? build(value) : []);

/**
 * What each of `ids` shown together is called (its display name, or as the dashboard asks: `entityLabel`) where that
 * improves on its card's own (`named`), two alike told apart (`apart`, #170).
 */
export const namesOf = (
  home: HomeRegistry,
  ids: readonly string[],
): ((id: string) => Record<string, string>) => {
  const name = home.apart(ids, (id) => home.entityLabel(id));
  return (id) => home.named(id, name(id));
};

/**
 * What each of the cards built together, a card an entity (a lock, a fan, a gate), is called: each by itself, as they
 * always were (`named`) — and where the dashboard asks for names (`names`, #200), two alike told apart as a card's
 * rows are (`namesOf`).
 */
export const cardNames = (
  home: HomeRegistry,
  ids: readonly string[],
): ((id: string) => Record<string, string>) =>
  home.names ? namesOf(home, ids) : (id) => home.named(id);

/** An entity as a list takes it: its id, or with the name the dashboard gives it. */
const entry = (id: string, said: Record<string, string>): string | Record<string, string> =>
  said['name'] ? { entity: id, ...said } : id;

/**
 * The entities of a card that names them itself, as Home Assistant does (a Sensors card's), as the dashboard asks
 * (`names`, #200): the ids as they are — or, asked for the entities' own names, each with its name where that is not
 * what its card would say, two alike told apart.
 */
export const namedEntries = (
  home: HomeRegistry,
  ids: readonly string[],
): (string | Record<string, string>)[] => {
  if (home.names !== 'entity') return [...ids];
  const named = namesOf(home, ids);
  return ids.map((id) => entry(id, named(id)));
};

/** Rows of entities, each by its display name, two alike told apart. */
export const entityRows = (home: HomeRegistry, ids: readonly string[]) => {
  const named = namesOf(home, ids);
  return ids.map((entity) => ({ entity, ...named(entity) }));
};
/**
 * The items of a card that lists them (a Room lights card's lights), each by the name its tile would take: its display
 * name where that is not what the card would say, two alike told apart.
 */
export const namedItems = (
  home: HomeRegistry,
  ids: readonly string[],
): (string | Record<string, string>)[] => {
  const named = namesOf(home, ids);
  return ids.map((id) => entry(id, named(id)));
};
/** Rows of a device's reading (a battery, a phone), each by its device, two alike told apart. */
export const deviceRows = (home: HomeRegistry, ids: readonly string[]) => {
  const name = home.apart(ids, (id) => home.deviceLabel(id));
  return ids.map((entity) => ({ entity, name: name(entity) }));
};
/**
 * A tile's switch as the dashboard asks (`tile_switch`), in its card's own words: hidden or its level's figure in its
 * place (`show_switch`), a wall rocker (`switch_style`), or nothing said where it shows.
 */
export const tileSwitch = (
  asked: unknown,
): { show_switch?: false | 'value'; switch_style?: 'rocker' } =>
  asked === 'hide'
    ? { show_switch: false }
    : asked === 'value'
      ? { show_switch: 'value' }
      : asked === 'rocker'
        ? { switch_style: 'rocker' }
        : {};
/**
 * Appliances' plugs shown together, each a large tile, its readings at its foot, its switch as the dashboard asks; two
 * alike told apart.
 */
export const applianceTiles = (
  home: HomeRegistry,
  ids: readonly string[],
  style: CardStyle,
): Card[] => {
  const named = namesOf(home, ids);
  return ids.map((id) => {
    const readouts = home.readoutsOf(id);
    return tile(id, {
      ...named(id),
      ...(readouts.length ? { readouts: [...readouts] } : {}),
      ...tileSwitch(style.switches),
    });
  });
};
/** Blinds, curtains, awnings: a row of compact tiles, two a row, two alike told apart. */
export const coverTiles = (home: HomeRegistry, ids: readonly string[]): Card => {
  const named = namesOf(home, ids);
  return full('tiles', {
    size: 'compact',
    columns: 2,
    tiles: ids.map((id) => ({ entity: id, ...named(id) })),
  });
};
/** A source's power in the energy cards' words: its sensor, its own sign, a battery's own charge. */
const powerKeys = (p: SourcePower): Record<string, unknown> => ({
  power: p.id,
  ...(p.inverted ? { invert: true } : {}),
  ...(p.level ? { level: p.level } : {}),
});

/**
 * The house's sources in the energy cards' own words, every array and battery — or none when the energy dashboard
 * carries their power sensors: then the cards read it themselves (every grid connection, array and battery, with their
 * signs).
 */
export function energySources(e: EnergyRoles): Record<string, unknown>[] {
  if (e.prefsPower) return [];
  const grid = e.gridPhases.length
    ? [{ type: 'grid', phases: [...e.gridPhases] }]
    : e.gridImport && e.gridExport
      ? [{ type: 'grid', import: e.gridImport, export: e.gridExport }]
      : e.gridPower
        ? [{ type: 'grid', power: e.gridPower, ...(e.gridInvert ? { invert: true } : {}) }]
        : [];
  return [
    ...e.solarPowers.map((p) => ({ type: 'solar', ...powerKeys(p) })),
    ...grid,
    ...e.batteryPowers.map((p) => ({ type: 'battery', ...powerKeys(p) })),
  ];
}

/** Whether the house has sources for the flow and the balance to draw. */
export const hasSources = (e: EnergyRoles): boolean =>
  e.prefsPower ||
  Boolean(e.solarPowers.length || e.gridPower || e.gridPhases.length || e.batteryPowers.length);

/** What the sun makes now: a gauge an array, never one array for them all. */
export const solarGauges = (e: EnergyRoles): Card[] =>
  e.solarPowers.map((p) => full('gauge', { entity: p.id }));

/**
 * What the sun made today and its last days, Production and History bars: its meter's, or with several arrays in the
 * energy dashboard all of theirs together under the sun's word, each array named as the house calls it, by its device
 * where two read alike (as the flow names them, #170), where the first alone was read (#183); and where the Energy
 * dashboard links a forecast to an array, what it is expected to make tomorrow, the same card a day on, under today's
 * in its column (one block); where every such forecast holds a week, the next seven days under the last days, a part
 * that starts hidden. Each is a part of its view (#170): `production`, `tomorrow`, `history`, `ahead`.
 */
export function productionCards(ctx: StrategyContext): Loose[] {
  const { energy, home, t } = ctx;
  const { solarToday: entity, solarMeters: meters } = energy;
  let today: Record<string, unknown> = { entity };
  let bars: Record<string, unknown> = { entity, color: 'amber' };
  if (meters.length > 1) {
    const names = meters.map((id) => home.displayName(id));
    const arrays = meters.map((id, i) => {
      const name = names[i] as string;
      const alike = names.filter((other) => other === name).length > 1;
      return { entity: id, ...home.named(id, (alike && home.deviceName(id)) || name) };
    });
    const name = t('energy.solar');
    today = { entity, name, arrays };
    bars = { entity, name, entities: [...meters], color: 'amber' };
  }
  const block = [
    ...part(
      ctx,
      'production',
      when(entity, () => [full('production', today)]),
    ),
    ...part(
      ctx,
      'tomorrow',
      when(entity && energy.solarForecast, () => [
        full('production', { ...today, day: 'tomorrow' }),
      ]),
    ),
  ];
  const days = [
    ...part(
      ctx,
      'history',
      when(entity, () => [full('history-bars', bars)]),
    ),
    // the week ahead beside the last days, where every forecast the arrays have holds one (1.21, #190): off until a
    // person shows it in Customise
    ...part(
      ctx,
      'ahead',
      when(entity && energy.solarWeek, () => [
        full('production', { ...today, day: 'ahead', days: 7 }),
      ]),
      true,
    ),
  ];
  return [
    // today's and tomorrow's in one column, whichever of them a person keeps; the last days and the next in another
    ...when(block.length, () => [block]),
    ...(days.length > 1 ? [days] : days),
  ];
}

/**
 * What the sun made today: its array's curve, named as `named` says, or with several arrays a curve each, named by its
 * own sensor.
 */
export const solarCurves = (e: EnergyRoles, named: Record<string, string>): Card[] =>
  e.solarPowers.map((p) =>
    full('energy', { entity: p.id, ...(e.solarPowers.length === 1 ? named : {}) }),
  );

const sourcesOf = (e: EnergyRoles): Record<string, unknown> => {
  const sources = energySources(e);
  return sources.length ? { sources } : {};
};

/** The flow in the dashboard's style (and a period, for a day's totals). */
export const energyFlow = (
  e: EnergyRoles,
  style: CardStyle,
  extra: Record<string, unknown> = {},
): Card =>
  full('energy-flow', {
    ...(style.flow ? { flow_style: style.flow } : {}),
    ...sourcesOf(e),
    ...(e.homePower && !extra['period'] ? { home: e.homePower } : {}),
    ...extra,
  });

/** What comes in against what goes out. */
export const energyBalance = (e: EnergyRoles, extra: Record<string, unknown> = {}): Card =>
  full('energy-balance', { ...sourcesOf(e), ...extra });

/** The grid: by phase, by two sensors, or its one meter; the energy dashboard's first connection otherwise. */
export const gridCard = (e: EnergyRoles): Card =>
  full(
    'grid',
    e.prefsPower
      ? {}
      : e.gridPhases.length
        ? { phases: [...e.gridPhases] }
        : e.gridImport && e.gridExport
          ? { import: e.gridImport, export: e.gridExport }
          : { power: e.gridPower, ...(e.gridInvert ? { invert: true } : {}) },
  );

/** The house's batteries: the energy dashboard's, or every one found with its charge. */
export const batteriesCard = (e: EnergyRoles): Card =>
  full(
    'batteries',
    e.prefsPower || !e.batteryPowers.length ? {} : { batteries: e.batteryPowers.map(powerKeys) },
  );

/** Whether the house has a battery the batteries card can read (the energy dashboard's gives its power too). */
export const hasBattery = (e: EnergyRoles): boolean => e.batteryPowers.length > 0;

/** Items in runs of `size` (the readings' three, the stat tiles' four), in their order. */
export const runsOf = <T>(items: readonly T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) =>
    items.slice(i * size, i * size + size),
  );

/**
 * Readings side by side, each named by its place (`label`, else where it is), two alike told apart (`apart`): four on
 * one card (two by two), else a card a run of three — a readouts card draws four at most.
 */
export const readoutsCards = (
  home: HomeRegistry,
  ids: readonly string[],
  extra: Record<string, unknown> = {},
  label: (id: string) => string = (id) => home.placeName(id),
): Card[] => {
  const name = home.apart(ids, label);
  return (ids.length > 4 ? runsOf(ids, 3) : ids.length ? [ids] : []).map((run) => ({
    type: 'custom:fluvy-readouts-card',
    ...extra,
    rows: run.map((id) => ({ entity: id, name: name(id) })),
  }));
};

/** The cap of a list of scenes as the dashboard draws them: twelve as chips, a row's worth each; else the house's. */
export const scenesCap = ({ sceneChips }: CardStyle): { readonly cap?: number } =>
  sceneChips ? { cap: 12 } : {};

/** Whether the scenes of a view of the whole house stand by room: where the dashboard groups by room, or draws chips. */
const scenesByRoom = ({ byRoom, sceneChips }: CardStyle): boolean => Boolean(byRoom || sceneChips);

/** Scenes by the room they are in, what is in none under "Whole home", in the house's order of its rooms. */
const sceneRooms = (
  { home, t }: Pick<StrategyContext, 'home' | 't'>,
  ids: readonly string[],
): (readonly [name: string, ids: string[]])[] => home.byRoom(ids, () => t('strategy.whole_home'));

/**
 * The scenes of a view of the whole house in the order its card stands in: room by room where it stands by room, so
 * its cap falls after the first rooms'; else as the house lists them.
 */
export const houseScenes = (
  ctx: Pick<StrategyContext, 'home' | 't' | 'style'>,
  ids: readonly string[],
): readonly string[] =>
  scenesByRoom(ctx.style) ? sceneRooms(ctx, ids).flatMap(([, group]) => group) : ids;

/**
 * Scenes (and what runs like one) on one Scenes card under a title, the last run marked: each as Home Assistant names
 * it, two alike told apart (#170). As the dashboard asks (#189), they are chips (`scenes_style`), and on a view of the
 * whole house (`house`) that groups by room, or draws chips, each room's stand under its name in the house's order of
 * its rooms, what is in none under "Whole home": the card reads their names short there. On a room's own page
 * (`room`: its name) the chips say theirs without it. Names the dashboard asks for (`names`, #200) are its own to
 * say: the scenes' own, short under a room's name here, or their friendly ones, whole — the card then shortens none.
 */
export const scenesCard = (
  ctx: Pick<StrategyContext, 'home' | 't' | 'style'>,
  title: string,
  ids: readonly string[],
  { house = false, room }: { readonly house?: boolean; readonly room?: string } = {},
): Card => {
  const { home, style } = ctx;
  /**
   * A group's scenes as its card takes them: an id, or with the name that tells it apart, or says it short (`under`:
   * the room's name it is said without).
   */
  const entries = (
    group: readonly string[],
    under?: string,
  ): (string | Record<string, string>)[] => {
    const names = group.map(
      home.apart(group, (id) => home.entityLabel(id, (one) => home.name(one))),
    );
    const short = under && home.names !== 'full' ? shortNames(under, names) : names;
    return group.map((id, at) => entry(id, home.named(id, short[at])));
  };
  const rooms = house && scenesByRoom(style);
  return full('scenes', {
    title,
    ...(style.sceneChips ? { variant: 'chips' } : {}),
    ...(rooms && home.names ? { short_names: false } : {}),
    scenes: rooms
      ? sceneRooms(ctx, ids).flatMap(([name, group]) => [
          { section: name },
          // a room's own name, never the word over the scenes of no room
          ...entries(
            group,
            home.names && home.areaName(home.areaOf(group[0] ?? '')) === name ? name : undefined,
          ),
        ])
      : entries(ids, style.sceneChips ? room : undefined),
  });
};

/**
 * A thermostat in the dashboard's variant; where the dashboard asks (`thermostat_state: detailed`, #185), saying how
 * far its valve is open, an open window and a low battery, each found by the card where there is one.
 */
export const thermostat = (id: string, style: CardStyle): Card =>
  full('thermostat', {
    entity: id,
    ...(style.thermostat ? { variant: style.thermostat } : {}),
    ...(style.doing ? { show_valve: true, show_window: true, show_battery: true } : {}),
  });
/**
 * A tile in the dashboard's size (a compact odd one out still spans the column: `tileRows`), its switch as the
 * dashboard asks: a compact tile draws none but a wall rocker's, and keeps the word for the day it is made large.
 */
const sizedTile = (id: string, extra: Record<string, unknown>, style: CardStyle): Card =>
  tile(id, {
    ...extra,
    ...(style.tiles === 'compact' ? { size: 'compact' } : {}),
    ...tileSwitch(style.switches),
  });
/** Lights shown together, each a tile in the dashboard's size (`sizedTile`), two alike told apart. */
export const lightTiles = (
  home: HomeRegistry,
  ids: readonly string[],
  style: CardStyle,
): Card[] => {
  const named = namesOf(home, ids);
  return ids.map((id) => sizedTile(id, named(id), style));
};

/** Lights by the room they are in, indoor and outdoor where they have none, in the house's order of its rooms. */
export const lightRooms = (
  { home, t }: Pick<StrategyContext, 'home' | 't'>,
  ids: readonly string[],
): (readonly [name: string, ids: string[]])[] =>
  home.byRoom(ids, (id) => (home.outdoor(id) ? t('strategy.outdoor') : t('strategy.indoor')));

/**
 * Lights shown together as rows of tiles (`tileRows`); where the dashboard groups by room (#189), each room's under
 * its quiet label as one block, so a room is never shared out over two columns with half of it under no label, their
 * names short under it (`shortNames`: two alike in a room told apart first) — but the friendly names a dashboard asks
 * for (`names: full`, #200), whole there too.
 */
export function lightRows(
  ctx: Pick<StrategyContext, 'home' | 't' | 'style'>,
  ids: readonly string[],
): Card[][] {
  const { home, style } = ctx;
  if (!style.byRoom) return tileRows(lightTiles(home, ids, style));
  return lightRooms(ctx, ids).map(([name, group]) => {
    const said = group.map(home.apart(group, (id) => home.entityLabel(id)));
    const short = home.names === 'full' ? said : shortNames(name, said);
    const rows = tileRows(group.map((id, at) => sizedTile(id, home.named(id, short[at]), style)));
    return [label(name), ...rows.flat()];
  });
}

/** The header every view opens with (the greeting and the tabs), so it reads as fixed while the content changes. */
/**
 * The greeting: whoever looks at the dashboard (it names no person, so a saved copy still greets each viewer), without
 * its avatar where the dashboard asks (`greeting_avatar: hide`, #260).
 */
export const helloCard = ({
  weather,
  style,
}: Pick<StrategyContext, 'weather' | 'style'>): Card => ({
  type: 'custom:fluvy-hello-card',
  ...(weather ? { weather } : {}),
  ...(style.bareGreeting ? { show_avatar: false } : {}),
});
export const tabsCard = (base: string, views: readonly View[]): Card => ({
  type: 'custom:fluvy-chips-card',
  // a subview (a room) is reached from its rooms, never from the tabs
  chips: views
    .filter((view) => !view.subview)
    .map((view) => ({
      label: view.title,
      icon: view.icon,
      path: `${base}/${view.path}`,
    })),
});

/** The greeting above the first column (60 + 16), and the tabs under it when the dashboard shows them (44 + 16). */
export const HELLO_HEIGHT = 76;
export const TABS_HEIGHT = 60;
const GAP = 16;
const listLength = (card: Card): number => {
  for (const key of ['rows', 'entities', 'scenes', 'tiles'] as const) {
    const value = card[key];
    if (Array.isArray(value)) return value.length;
  }
  return 0;
};
/**
 * What the columns are cut with: the header's height over the first column, the house the cards count with, and — for
 * a view's own columns — the view being built, which keeps what they were cut from (`Flow`).
 */
export type LayoutContext = Pick<StrategyContext, 'header' | 'hass'> &
  Partial<Pick<StrategyContext, 'more'>>;
export /** A card's height: what it draws in this house (`houseHeightOf`), else a head and 64 a row. */
const heightOf = (card: Card, { hass }: LayoutContext): number =>
  houseHeightOf(card, 100 + 64 * listLength(card), hass);
const halfColumn = (card: Card): boolean => card.grid_options?.columns === 6;
/**
 * Each card's height, counted once in this house however many ways its columns are cut (every cut counted them all
 * again: a view of thirty blocks is cut some four hundred ways).
 */
const measured = (ctx: LayoutContext): ((card: Card) => number) => {
  const known = new Map<Card, number>();
  return (card) => {
    let height = known.get(card);
    if (height === undefined) known.set(card, (height = heightOf(card, ctx)));
    return height;
  };
};
/** A run of cards stacked in one column; half-column cards side by side, two a row. */
function heightOfAll(cards: readonly Card[], height: (card: Card) => number): number {
  let total = 0;
  let pending: number | undefined;
  for (const card of cards) {
    const own = height(card) + GAP;
    if (!halfColumn(card)) total += own;
    else if (pending === undefined) pending = own;
    else {
      total += Math.max(pending, own);
      pending = undefined;
    }
  }
  return total + (pending ?? 0);
}

/** Every way to cut `count` blocks into `parts` non-empty runs, as the indices where the runs after the first begin. */
function* cutsOf(count: number, parts: number, from = 1): Generator<number[]> {
  if (parts <= 1) {
    yield [];
    return;
  }
  for (let cut = from; cut <= count - parts + 1; cut++)
    for (const rest of cutsOf(count, parts - 1, cut + 1)) yield [cut, ...rest];
}

/** A card placed where the columns are shortest, or cards kept together there (a list's last and its "N more" row). */
export type Loose = Card | readonly Card[];

/**
 * A view's columns, level at the foot. The blocks are laid down column after column in reading order (a
 * block — a heading with its first row, a pair of tiles — never splits); then each loose card (or run of cards kept
 * together) goes to the foot of the column that is shortest by then. Of every way to cut the blocks into the columns,
 * the one whose columns end closest to one line once the loose cards are in (the first column carries the header).
 */
export function flowed(
  ctx: LayoutContext,
  blocks: readonly (readonly Card[])[],
  loose: readonly Loose[] = [],
  columns = 3,
): Section[] {
  const runs = blocks.filter((block) => block.length > 0);
  // the header, and over it what the view alone opens with (the greeting on the first view only)
  const header = ctx.header + (ctx.more?.lead ?? 0);
  const height = measured(ctx);
  let best: { columns: Card[][]; spread: number } | undefined;
  for (const cuts of cutsOf(runs.length, Math.min(columns, runs.length))) {
    const bounds = [0, ...cuts, runs.length];
    const laid = Array.from({ length: columns }, (_, i) => {
      const cards = runs.slice(bounds[i] ?? runs.length, bounds[i + 1] ?? runs.length).flat();
      return { cards, height: (i === 0 ? header : 0) + heightOfAll(cards, height) };
    });
    for (const item of loose) {
      const cards: readonly Card[] = Array.isArray(item) ? item : [item as Card];
      const shortest = laid.reduce((low, next) => (next.height < low.height ? next : low));
      shortest.cards.push(...cards);
      shortest.height += heightOfAll(cards, height);
    }
    const heights = laid.map((column) => column.height);
    const spread = Math.max(...heights) - Math.min(...heights);
    if (!best || spread < best.spread)
      best = { columns: laid.map((column) => column.cards), spread };
  }
  const sections = (best?.columns ?? []).map((cards) => section(...cards));
  // what the view's columns were cut from: a person's order (`arranged`) cuts them again
  if (ctx.more)
    ctx.more.flow = {
      blocks: runs,
      loose,
      sections,
      lay: (again, feet) => flowed({ header, hass: ctx.hass }, again, feet, columns),
    };
  return sections;
}

/** Cards shared out over the columns: the lead under the header, every other one where the columns are shortest. */
export const balanced = (ctx: LayoutContext, [lead, ...rest]: readonly Loose[]): Section[] =>
  flowed(ctx, lead ? [Array.isArray(lead) ? lead : [lead as Card]] : [], rest);

/** Tiles two a row; an odd one out closes the run as a compact tile across the column, so no row is half empty. */
export function tileRows(tiles: readonly Card[]): Card[][] {
  const rows = Array.from({ length: Math.ceil(tiles.length / 2) }, (_, i) =>
    tiles.slice(i * 2, i * 2 + 2),
  );
  const [odd, pair] = rows.at(-1) ?? [];
  if (odd && !pair)
    rows[rows.length - 1] = [{ ...odd, size: 'compact', grid_options: { columns: 12 } }];
  return rows;
}

/** A heading and its rows as blocks: the heading rides with the first row, never alone at a column's foot. */
export function headed(head: Card, rows: readonly Card[][]): Card[][] {
  const [first = [], ...rest] = rows;
  return [[head, ...first], ...rest];
}

/**
 * Lights by area (indoor and outdoor where they have none), in the house's order of its rooms (`lightRooms`: the
 * biggest group first where it names none): a room of two lights or more starts with all of them on one card (the
 * room in one tap, a round a light); a dimmable light is a full card (a row of its own); the switches after it are
 * tiles, two a row. On the lights' own view each group is a part (`parts`, #170: `lights:<area id>`, a list of its
 * own); in a subview of every light they are cards alone.
 */
export function lightGroups(
  ctx: Pick<StrategyContext, 'home' | 't' | 'style'> & Partial<Pick<StrategyContext, 'more'>>,
  ids: readonly string[],
  parts = false,
): Card[][] {
  const { home } = ctx;
  const blocks = (name: string, group: readonly string[]): Card[][] => {
    // a group's cards and tiles stand together under its heading: two alike are told apart
    const named = namesOf(home, group);
    return headed(heading(name, OUTDOOR.test(plain(name)) ? 'fluvy:moon' : 'fluvy:bulb', group), [
      ...(group.length > 1
        ? [
            [
              full('lights', {
                lights: group,
                ...(ctx.style.lights ? { variant: ctx.style.lights } : {}),
              }),
            ],
          ]
        : []),
      ...group
        .filter((id) => home.dimmable(id))
        .map((id) => [full('light', { entity: id, ...named(id) })]),
      ...tileRows(
        group.filter((id) => !home.dimmable(id)).map((id) => sizedTile(id, named(id), ctx.style)),
      ),
    ]);
  };
  return lightRooms(ctx, ids).flatMap(([name, group]) => {
    if (!parts) return blocks(name, group);
    const [first = ''] = group;
    const id = `lights:${home.areaOf(first) ?? (home.outdoor(first) ? 'outdoor' : 'indoor')}`;
    const own = listed(ctx, id, group, {
      takes: TAKES['lights'] as readonly string[],
      title: name,
    });
    return part(ctx, id, own.length ? blocks(name, own) : []);
  });
}
