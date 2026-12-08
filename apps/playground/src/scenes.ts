import type { HomeAssistant, LovelaceCardConfig, PageBackground } from '@fluvy/core';
import type { PaletteChoice, StatusColours } from '@fluvy/tokens/runtime';
import type { MockHouse, MockOptions, StateSeed } from './hass.js';
import type { WsTable } from './ws.js';

/**
 * The playground's content. One module per design sheet in `./sheets/` — same house as the sheets
 * (Marta’s flat, Thursday 17 September 2026, 21:47), so a card can be held against its approved
 * design. Modules are picked up automatically; nothing else has to be edited to add one.
 */
export interface FrameSpec {
  readonly title: string;
  readonly width?: number;
  /** The gap between its cards: Fluvy's theme sets 16 (the default); Home Assistant's own is 8. */
  readonly gap?: number;
  /**
   * Its columns where they are not a section's 12: a page laid out as Home Assistant's grid card lays its cards out
   * (five small appliances a row). A card's `cols` are then of these, and only its own maximum holds it.
   */
  readonly columns?: number;
  /**
   * What the frame's cards stand on where it is not the page's colour: a view's background, as a see-through card shows
   * it (a CSS background: a gradient, a picture).
   */
  readonly backdrop?: string;
  /**
   * The page's background its cards stand on (1.19, #155): drawn by the layer's own rules (`@fluvy/core/background`), as
   * a dashboard's view draws it, in the page's look and mode.
   */
  readonly background?: PageBackground;
  /** false = a stress frame (deliberate overflow, scrolling rows): rendered for the eye, not audited by the measurer. */
  readonly measure?: boolean;
  /**
   * Its cards laid out as a section of Home Assistant's grid lays them out (`hui-grid-section`, 1.27, #276): each in a
   * cell of its columns through Home Assistant's card wrapper (`hui-card`), told it is in a grid (`layout`); a row as
   * tall as its tallest cell, a cell of a number of rows (`grid_options.rows`) as tall as they are.
   */
  readonly section?: boolean;
  /**
   * false = a picture of the sheet alone (two things side by side for the eye, each half of a wide frame): left out
   * of the dashboard a page draws of the sheet (`?dashboard=<sheet>`), where a phone's column would halve its halves
   * (a details sheet a third of a phone wide, which no screen ever shows).
   */
  readonly dashboard?: boolean;
  /**
   * Card widths at which its half cards (`cols: 6`) draw what they declare too — half a section (152, 172) or a narrow
   * column's (211, 266, half a wider one): `heights.mjs` draws the frame again at each, in every language, and holds
   * every card to its height there.
   */
  readonly heights?: readonly number[];
  /**
   * The cards, each with the columns it is given (`cols`, of 12: Home Assistant's `grid_options.columns`). As Home
   * Assistant does, a card is held to its own `getGridOptions()` minimum and maximum: a 4 asked of a card whose
   * minimum is 6 draws at 6.
   */
  readonly cards: ReadonlyArray<LovelaceCardConfig & { cols?: number }>;
  /**
   * The house as this frame's cards see it, when it is not the sheet's: another house's Energy dashboard, one with
   * none, statistics that cannot be read. Keep what the cards key their caches on (the connection) stable.
   */
  readonly hass?: (hass: HomeAssistant) => HomeAssistant;
  /**
   * The house's status colours on this frame alone (fluvy's settings → Appearance → Status colours): the page's look in
   * them, scoped to the frame, over the page's own (`&warning=` …).
   */
  readonly statuses?: StatusColours;
  /**
   * The palette this frame wears where it is not the page's (a surface read by its edges beside one that is not): the
   * page's look in it, scoped to the frame.
   */
  readonly palette?: PaletteChoice;
  /**
   * The house's see-through dialogs on this frame alone (1.27, #289): Fluvy's sheets in it as the look makes them where
   * the house's cards are at `opacity` (never under the floor), unblurred where the device draws `lite`.
   */
  readonly dialogs?: { readonly opacity: number; readonly lite?: boolean };
  /**
   * The house's cards' surface worn by Home Assistant's own cards on this frame alone (1.28, #333: `cards.native`), as
   * the look writes it on a dashboard: their opacity, the blur behind them (on unless said) and their border.
   */
  readonly native?: {
    readonly opacity: number;
    readonly blur?: boolean;
    readonly border?: boolean;
  };
}

export interface SheetSpec {
  readonly states: readonly StateSeed[];
  readonly frames: readonly FrameSpec[];
  /**
   * The house its frames stand on where it is none of the page's (rooms, floors and entities of its own): what an
   * automatic dashboard asked for it is built from, and drawn on (`?dashboard=auto&house=<sheet>`).
   */
  readonly house?: (hass: HomeAssistant) => HomeAssistant;
  /**
   * The sheets whose houses this one stands on, where its cards are drawn on other sheets' entities (the gallery: a
   * card of every kind): theirs come first, in this order, so a later one's seed of an id wins and the sheet's own
   * over them all. On a page that draws those sheets too, they stand where they are and nothing is added.
   */
  readonly on?: readonly SheetSpec[];
  /** Registries the sheet's cards read (areas, floors, devices, entity entries); merged with every other sheet's. */
  readonly registry?: MockOptions['registry'];
  /** entity id → series returned for `history/history_during_period`. */
  readonly history?: Record<string, readonly number[]>;
  /** statistic id → what the recorder keeps for it (see `StatisticSeed`); merged with every other sheet's. */
  readonly statistics?: MockOptions['statistics'];
  /** The repairs Home Assistant lists. */
  readonly issues?: MockOptions['issues'];
  /** Home Assistant's notifications. */
  readonly notifications?: MockOptions['notifications'];
  /** What is stored for the person and the house (`frontend/*_data`), by key. */
  readonly data?: MockOptions['data'];
  /**
   * WebSocket message type → the sheet's answer (also used for `subscribeMessage`), asked before the house's own:
   * `undefined` leaves the message to it (see `mergeWs`).
   */
  readonly ws?: WsTable;
  /**
   * REST answers, e.g. calendar events or a config written: (method, path, body, the house asked) → an answer, or
   * undefined to pass.
   */
  readonly api?: (method: string, path: string, body?: unknown, house?: MockHouse) => unknown;
  /** The house's units when this sheet stands alone (`?sheet=…`): imperial for a house in °F and miles. */
  readonly units?: 'imperial';
  /** The integrations' own words by key (a repair's title); merged with every other sheet's. */
  readonly translations?: MockOptions['translations'];
  /**
   * The Energy date pickers' collections on the mock's connection (`energy_…`), for the cards that follow one; one
   * with `after` lands that many ms later, as a picker's card loaded after ours would.
   */
  readonly collections?: MockOptions['collections'];
}

export { NOW } from './now.js';

export { mergeWs } from './ws.js';

const bySheet = (modules: Record<string, { sheet: SheetSpec }>): Record<string, SheetSpec> =>
  Object.fromEntries(
    Object.entries(modules).map(([path, module]) => [
      path.replace(/^.*\//, '').replace('.ts', ''),
      module.sheet,
    ]),
  );

export const SHEETS = bySheet(
  import.meta.glob<{ sheet: SheetSpec }>('./sheets/*.ts', { eager: true }),
);

const fixtures = import.meta.glob<{ sheet: SheetSpec }>('./fixtures/*.ts');

/**
 * A sheet that is not the playground's content: the measurer's own fixtures, wrong on purpose. Opened by name only
 * (`?sheet=measurer`) and loaded then; never in the page of every sheet, the sweeps or the demo.
 */
export const loadFixture = async (name: string): Promise<SheetSpec | undefined> =>
  (await fixtures[`./fixtures/${name}.ts`]?.())?.sheet;
