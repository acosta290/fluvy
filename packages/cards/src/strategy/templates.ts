import { parseBackground, type AreaRegistryEntry, type KeyOf } from '@fluvy/core';
import { capsOf } from './caps.js';
import { roomsOf } from './rooms.js';
import type {
  FluvyStrategyConfig,
  StrategyContext,
  StrategyType,
  TemplateId,
  ViewSpec,
} from './types.js';
import { ENERGY_VIEWS } from './views/energy.js';
import { climateView, HOME_VIEWS, lightsView } from './views/home.js';
import { byRoomViews, roomTab, roomsViews } from './views/rooms.js';
import { SECURITY_VIEWS } from './views/security.js';
import { WALL_VIEWS, wallRooms } from './views/wall.js';

/*
 * The dashboards Fluvy builds by itself: a template each, a strategy (`custom:fluvy-<id>`) with its views, its
 * frame (the greeting and the tabs, or none), its columns, the rooms it opens as subviews and the options its raw
 * configuration honours (the panel's Dashboards tab edits them, and the settings file carries them).
 */

/** A key a template's configuration honours, the panel edits and the settings file carries. */
export type OptionKey = Exclude<keyof FluvyStrategyConfig, 'type' | 'weather' | 'language'>;

/** One value of a choice: its word, given `count` when the value is a number ("{count} s"). */
export interface OptionValue {
  readonly value: string | number;
  readonly label: KeyOf<'panel'>;
}

export type TemplateOption =
  /** Which of the template's views stay (`hide`: every view but the first). */
  | { readonly key: 'hide'; readonly kind: 'views'; readonly label: KeyOf<'panel'> }
  /** Which rooms the dashboard shows (`areas`). */
  | { readonly key: 'areas'; readonly kind: 'areas'; readonly label: KeyOf<'panel'> }
  /** How many of a long list a view shows (`caps`): the house's caps, up to a number (#231), or every list whole. */
  | { readonly key: 'caps'; readonly kind: 'caps'; readonly label: KeyOf<'panel'> }
  /** What no view shows nor counts (`exclude`, #141): the house's own entities, which a settings file never carries. */
  | { readonly key: 'exclude'; readonly kind: 'entities'; readonly label: KeyOf<'panel'> }
  /** What lies behind its cards (`background`, #155): the house's (the key left out), or its own. */
  | { readonly key: 'background'; readonly kind: 'background'; readonly label: KeyOf<'panel'> }
  /** One of a few values; the first is the default and is never written. */
  | {
      readonly key: Exclude<OptionKey, 'hide' | 'areas' | 'caps' | 'exclude' | 'background'>;
      readonly kind: 'choice';
      readonly label: KeyOf<'panel'>;
      readonly values: readonly OptionValue[];
      /** Where it can act, by the dashboard's other options (a photo's own while the rooms may be photos): offered there alone. */
      readonly when?: (strategy: Readonly<Record<string, unknown>>) => boolean;
      /**
       * The panel's alone: never one of the few Home Assistant's pencil form offers (the first of the template's that
       * can act), so an option that comes later moves none of them out of that form.
       */
      readonly panelOnly?: boolean;
    };

/** A room a dashboard opens as a subview, and where its way back leads. */
export interface RoomLink {
  readonly area: AreaRegistryEntry;
  readonly back: { readonly path: string; readonly title: string };
}

export interface Template {
  readonly id: TemplateId;
  readonly type: StrategyType;
  /** The dashboard's url path when the panel creates it. */
  readonly url: string;
  readonly icon: string;
  readonly title: KeyOf<'panel'>;
  readonly description: KeyOf<'panel'>;
  /** The columns of every view (a wall is two). */
  readonly columns: 2 | 3;
  /** Whether every view opens with the greeting and the tabs. */
  readonly header: 'hello' | 'none';
  /** The views in tab order: fixed, or read from the house (a tab a floor, a tab a room). */
  readonly views: readonly ViewSpec[] | ((ctx: StrategyContext) => readonly ViewSpec[]);
  /** The rooms the dashboard opens as subviews, given the paths of the views it built (a room that is a tab is none). */
  readonly rooms?: (ctx: StrategyContext, paths: readonly string[]) => RoomLink[];
  /** Whether it opens every appliance as a subview: Home's bands lead there ("All appliances"). */
  readonly appliances?: boolean;
  readonly options: readonly TemplateOption[];
}

const choice = (
  key: Exclude<OptionKey, 'hide' | 'areas' | 'caps' | 'exclude' | 'background'>,
  label: KeyOf<'panel'>,
  values: readonly OptionValue[],
  when?: (strategy: Readonly<Record<string, unknown>>) => boolean,
  panelOnly = false,
): TemplateOption => ({
  key,
  kind: 'choice',
  label,
  values,
  ...(when ? { when } : {}),
  ...(panelOnly ? { panelOnly } : {}),
});
/** A choice of the panel's alone (`panelOnly`): 1.26's, which leave the pencil's form as it was. */
const panelChoice = (
  key: Parameters<typeof choice>[0],
  label: KeyOf<'panel'>,
  values: readonly OptionValue[],
): TemplateOption => choice(key, label, values, undefined, true);
const words = (values: readonly string[], prefix = 'dashboard'): OptionValue[] =>
  values.map((value) => ({ value, label: `${prefix}.${value}` as KeyOf<'panel'> }));
const counts = (values: readonly number[], label: KeyOf<'panel'>): OptionValue[] =>
  values.map((value) => ({ value, label }));

const HIDE: TemplateOption = { key: 'hide', kind: 'views', label: 'dashboard.views' };
const THERMOSTAT = choice(
  'thermostat_variant',
  'dashboard.thermostat',
  words(['dial', 'compact', 'ruler']),
);
/**
 * What the thermostats say of what they are doing (#185): as each card does by itself, or with the valve, the window
 * and the battery found for each, the rooms' climate rows saying what their thermostats are doing.
 */
const THERMOSTAT_STATE = choice(
  'thermostat_state',
  'dashboard.thermostat_state',
  words(['brief', 'detailed']),
);
const TILES = choice('tile_size', 'dashboard.tiles', [
  { value: 'large', label: 'dashboard.large' },
  { value: 'compact', label: 'dashboard.rows' },
]);
/**
 * The large tiles' switches: beside their circles, hidden (each circle switches its tile), the level's figure there,
 * or wall rockers.
 */
const SWITCHES = choice('tile_switch', 'dashboard.tile_switch', [
  { value: 'show', label: 'dashboard.switch_show' },
  { value: 'hide', label: 'dashboard.switch_hide' },
  { value: 'value', label: 'dashboard.switch_value' },
  { value: 'rocker', label: 'dashboard.switch_rocker' },
]);
/**
 * The Room lights cards (#261): their rounds beside the room's name, as they always were, or chips, tiles, or a list's
 * rows.
 */
const LIGHTS = panelChoice('lights_variant', 'dashboard.lights_variant', [
  { value: 'row', label: 'dashboard.rounds' },
  { value: 'chips', label: 'dashboard.scene_chips' },
  { value: 'tiles', label: 'dashboard.scene_tiles' },
  { value: 'rows', label: 'dashboard.rows' },
]);
/**
 * A room's lights on its page (#281): its tiles under the Lights heading, as they always were, or a Room lights card in
 * their place — a row, a chip or a round a light.
 */
const ROOM_LIGHTS = panelChoice('room_lights', 'dashboard.room_lights', [
  { value: 'tiles', label: 'dashboard.scene_tiles' },
  { value: 'rows', label: 'dashboard.rows' },
  { value: 'chips', label: 'dashboard.scene_chips' },
  { value: 'rounds', label: 'dashboard.rounds' },
]);
/** Which room a light or a scene belongs to (#189): each list as it stands, or by room under quiet labels. */
const GROUPS = choice('group_by', 'dashboard.group_by', [
  { value: 'none', label: 'dashboard.together' },
  { value: 'room', label: 'dashboard.by_room' },
]);
/** The scenes (#189): a tile each, or pills that fill their rows on one card. */
const SCENES = choice('scenes_style', 'dashboard.scenes_style', [
  { value: 'tiles', label: 'dashboard.scene_tiles' },
  { value: 'chips', label: 'dashboard.scene_chips' },
]);
const FLOW = choice('flow_style', 'dashboard.flow', words(['stream', 'legs', 'rail']));
/**
 * How the dashboard names what it names by entity (#200): as it always has, each by its entity's own name, or by its
 * friendly name everywhere.
 */
const NAMES = choice('names', 'dashboard.names', [
  { value: 'auto', label: 'dashboard.names_auto' },
  { value: 'entity', label: 'dashboard.names_entity' },
  { value: 'full', label: 'dashboard.names_full' },
]);
const ROOM = choice('room_variant', 'dashboard.rooms', words(['photo', 'tile', 'row']));
/** What is a room's photo's alone acts while the rooms may be photos (the default where an area has a picture). */
const photos = (strategy: Readonly<Record<string, unknown>>): boolean =>
  strategy['room_variant'] !== 'tile' && strategy['room_variant'] !== 'row';
/** The rooms' cards: their style, then the photo's own (#159) — where its name stands, its readouts' row and labels. */
const ROOMS: readonly TemplateOption[] = [
  ROOM,
  choice('room_name_position', 'dashboard.room_name', words(['bottom', 'top']), photos),
  choice(
    'room_readout_style',
    'dashboard.room_readouts',
    [
      { value: 'row', label: 'dashboard.one_row' },
      { value: 'wrap', label: 'dashboard.several_rows' },
    ],
    photos,
  ),
  choice(
    'room_readout_labels',
    'dashboard.room_labels',
    words(['auto', 'words', 'icons', 'none']),
    photos,
  ),
];
/** The names of the cards named after the house's entities: one line, or two where one would cut them (#191). */
const NAME_LINES = choice('name_lines', 'dashboard.name_lines', [
  { value: 1, label: 'dashboard.one_line' },
  { value: 2, label: 'dashboard.two_lines' },
]);
/** The long lists: at the house's caps, each with its "N more" row, up to a number of the person's, or whole. */
const CAPS: TemplateOption = { key: 'caps', kind: 'caps', label: 'dashboard.caps' };
/** What every view leaves out, as if the house had none of it. */
const EXCLUDE: TemplateOption = { key: 'exclude', kind: 'entities', label: 'dashboard.exclude' };
/** The views as chips under the greeting, besides the header's tabs. */
const GREETING_TABS = choice('greeting_tabs', 'dashboard.greeting_tabs', [
  { value: 'hide', label: 'dashboard.header_only' },
  { value: 'show', label: 'dashboard.under_greeting' },
]);
/** Where the greeting stands (discussion #208): on every view, on the first of the tabs alone, on none. */
const GREETING = panelChoice('greeting', 'dashboard.greeting', [
  { value: 'show', label: 'dashboard.every_view' },
  { value: 'first', label: 'dashboard.first_view' },
  { value: 'hide', label: 'dashboard.greeting_hidden' },
]);
/** The greeting's avatar (#260): a wall's greeting has one too. */
const GREETING_AVATAR = panelChoice('greeting_avatar', 'dashboard.greeting_avatar', [
  { value: 'show', label: 'dashboard.avatar_shown' },
  { value: 'hide', label: 'dashboard.avatar_hidden' },
]);
/** What a dashboard that opens its views with the greeting says of it: where it stands, its avatar, the tabs under it. */
const GREETINGS: readonly TemplateOption[] = [GREETING, GREETING_AVATAR, GREETING_TABS];
/** What lies behind the cards: the house's, or the dashboard's own (a wall's shows on a wall that lets it through). */
const BACKGROUND: TemplateOption = {
  key: 'background',
  kind: 'background',
  label: 'wall.background',
};

/**
 * How the Rooms dashboard opens a room (1.22, #202): a page behind its card, or a tab of its own after "All rooms",
 * in the house's order of its rooms.
 */
const ROOMS_AS = choice('rooms_as', 'dashboard.rooms_as', [
  { value: 'pages', label: 'dashboard.room_pages' },
  { value: 'tabs', label: 'dashboard.room_tabs' },
]);

/** Every room with something in it, each going back to the tab that holds it. */
const everyRoom = (ctx: StrategyContext, tab: (area: AreaRegistryEntry) => string): RoomLink[] =>
  roomsOf(ctx.home).map((area) => ({
    area,
    back: { path: `${ctx.base}/${tab(area)}`, title: ctx.t('strategy.all_rooms') },
  }));

export const TEMPLATES: readonly Template[] = [
  {
    id: 'home',
    type: 'custom:fluvy-home',
    url: 'fluvy-auto',
    icon: 'fluvy:sun',
    title: 'template.home',
    description: 'template.home_sub',
    columns: 3,
    header: 'hello',
    views: HOME_VIEWS,
    // the rooms open from the Rooms view: none without it
    rooms: (ctx, paths) => (paths.includes('rooms') ? everyRoom(ctx, () => 'rooms') : []),
    appliances: true,
    options: [
      HIDE,
      THERMOSTAT,
      THERMOSTAT_STATE,
      TILES,
      SWITCHES,
      LIGHTS,
      ROOM_LIGHTS,
      GROUPS,
      SCENES,
      FLOW,
      ...ROOMS,
      NAMES,
      NAME_LINES,
      ...GREETINGS,
      BACKGROUND,
      CAPS,
      EXCLUDE,
    ],
  },
  {
    id: 'rooms',
    type: 'custom:fluvy-rooms',
    url: 'fluvy-rooms',
    icon: 'fluvy:rooms',
    title: 'template.rooms',
    description: 'template.rooms_sub',
    columns: 3,
    header: 'hello',
    views: roomsViews,
    // a room that is a tab is no page; one hidden among the tabs stays a page, as every room is without them
    rooms: (ctx, paths) =>
      everyRoom(ctx, (area) => roomTab(ctx, area)).filter(
        ({ area }) => !paths.includes(`room-${area.area_id}`),
      ),
    options: [
      ...ROOMS,
      THERMOSTAT,
      THERMOSTAT_STATE,
      TILES,
      SWITCHES,
      LIGHTS,
      ROOM_LIGHTS,
      SCENES,
      NAMES,
      NAME_LINES,
      ROOMS_AS,
      ...GREETINGS,
      BACKGROUND,
      CAPS,
      EXCLUDE,
    ],
  },
  {
    id: 'energy',
    type: 'custom:fluvy-energy',
    url: 'fluvy-energy',
    icon: 'fluvy:bolt',
    title: 'template.energy',
    description: 'template.energy_sub',
    columns: 3,
    header: 'hello',
    views: ENERGY_VIEWS,
    options: [HIDE, FLOW, NAME_LINES, ...GREETINGS, BACKGROUND, CAPS, EXCLUDE],
  },
  {
    id: 'security',
    type: 'custom:fluvy-security',
    url: 'fluvy-security',
    icon: 'fluvy:shield',
    title: 'template.security',
    description: 'template.security_sub',
    columns: 3,
    header: 'hello',
    views: SECURITY_VIEWS,
    options: [
      HIDE,
      choice('camera_refresh', 'dashboard.refresh', counts([5, 10, 30], 'dashboard.seconds')),
      NAMES,
      NAME_LINES,
      ...GREETINGS,
      BACKGROUND,
      CAPS,
      EXCLUDE,
    ],
  },
  {
    id: 'wall',
    type: 'custom:fluvy-wall',
    url: 'fluvy-wall',
    icon: 'fluvy:frame',
    title: 'template.wall',
    description: 'template.wall_sub',
    columns: 2,
    header: 'none',
    views: WALL_VIEWS,
    rooms: (ctx) =>
      wallRooms(ctx).map((area) => ({
        area,
        back: { path: `${ctx.base}/wall`, title: ctx.t('strategy.home') },
      })),
    options: [
      { key: 'areas', kind: 'areas', label: 'dashboard.areas' },
      THERMOSTAT,
      THERMOSTAT_STATE,
      choice('scenes_max', 'dashboard.scenes', counts([4, 6, 8], 'dashboard.count')),
      NAMES,
      NAME_LINES,
      GREETING_AVATAR,
      BACKGROUND,
      CAPS,
      EXCLUDE,
    ],
  },
  {
    id: 'lights',
    type: 'custom:fluvy-lights',
    url: 'fluvy-lights',
    icon: 'fluvy:bulb',
    title: 'template.lights',
    description: 'template.lights_sub',
    columns: 3,
    header: 'hello',
    views: byRoomViews(
      { key: 'lights', icon: 'fluvy:bulb', title: 'strategy.all_lights', build: lightsView },
      ['scenes', 'lights'],
    ),
    options: [
      TILES,
      SWITCHES,
      LIGHTS,
      ROOM_LIGHTS,
      SCENES,
      ...GREETINGS,
      NAMES,
      NAME_LINES,
      BACKGROUND,
      CAPS,
      EXCLUDE,
    ],
  },
  {
    id: 'climate',
    type: 'custom:fluvy-climate',
    url: 'fluvy-climate',
    icon: 'fluvy:thermo',
    title: 'template.climate',
    description: 'template.climate_sub',
    columns: 3,
    header: 'hello',
    views: byRoomViews(
      { key: 'climate', icon: 'fluvy:thermo', title: 'strategy.whole_home', build: climateView },
      ['thermostats', 'fans', 'readings'],
    ),
    options: [
      THERMOSTAT,
      THERMOSTAT_STATE,
      ...GREETINGS,
      NAMES,
      NAME_LINES,
      BACKGROUND,
      CAPS,
      EXCLUDE,
    ],
  },
];

export const HOME_TEMPLATE = TEMPLATES[0] as Template;

/** The template a strategy type names (`custom:fluvy-energy`), if it is one of ours. */
export const templateOf = (type: unknown): Template | undefined =>
  TEMPLATES.find((template) => template.type === type);

export const templateById = (id: TemplateId): Template =>
  TEMPLATES.find((template) => template.id === id) as Template;

/** A template's views for this house (a tab a floor is read from it). */
export const viewsOf = (template: Template, ctx: StrategyContext): readonly ViewSpec[] =>
  typeof template.views === 'function' ? template.views(ctx) : template.views;

/** The views `hide` may name: every fixed view but the first (a house's own tabs are not a setting). */
export const optionalViews = (template: Template): readonly ViewSpec[] =>
  typeof template.views === 'function' ? [] : template.views.slice(1);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * A dashboard's options from a settings file or a raw configuration: only the keys its template knows, each well
 * formed (a house's own entities, such as its weather or what it leaves out, do not travel).
 */
export function strategyOptions(raw: unknown, template: Template): Record<string, unknown> {
  if (!isRecord(raw)) return {};
  const options: Record<string, unknown> = {};
  for (const option of template.options) {
    const value = raw[option.key];
    if (option.kind === 'choice') {
      if (option.values.some((known) => known.value === value)) options[option.key] = value;
    } else if (option.kind === 'caps') {
      const caps = capsOf(value);
      if (typeof caps !== 'object' || Object.keys(caps).length) options[option.key] = caps;
    } else if (option.kind === 'background') {
      if (isRecord(value)) options[option.key] = parseBackground(value);
    } else if (option.kind !== 'entities' && Array.isArray(value)) {
      const known =
        option.kind === 'views' ? optionalViews(template).map((view) => view.key) : undefined;
      const kept = value.filter(
        (item): item is string =>
          typeof item === 'string' && item.length > 0 && (!known || known.includes(item)),
      );
      if (kept.length) options[option.key] = [...new Set(kept)];
    }
  }
  return options;
}
