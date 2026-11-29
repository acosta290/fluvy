import {
  selfHide,
  strings,
  textName,
  VISIBILITY_EVENT,
  type EntityName,
  type FluvyCardConfig,
  type HomeAssistant,
  type LovelaceCardConfig,
  type LovelaceGridOptions,
} from '@fluvy/core';
import { glyph, icon, optionGrid, reducedMotion, sheetStyles, type IconRef } from '@fluvy/ui';
import {
  css,
  html,
  nothing,
  type CSSResultGroup,
  type PropertyValues,
  type TemplateResult,
} from 'lit';
import { heldStyles, hold, type Held } from '../expander/held.js';
import { Card, type CardEditor } from '../shared/base.js';
import type { AliasSpec } from '../shared/config.js';
import { iconOf } from '../shared/domain.js';
import { TextRuler } from '../shared/fit.js';
import { isTemplate } from '../shared/templates.js';
import {
  swipeCards,
  swipeColumns,
  swipeGap,
  swipeHeight,
  swipeHeld,
  swipeMarks,
  swipeStops,
} from '../swipe-family.js';
import { keep, recall, REMEMBER, swipeKey, type Remember } from './memory.js';
import { theirs } from './theirs.js';

const s = strings('swipe');

/** `card` (the default): one surface holds the pages and their marks. `plain`: no surface, each card keeps its own. */
export type SwipeStyle = 'card' | 'plain';

/**
 * What a page mark is (#286): `dots` (the default), a bar a stop; `icons`, each page's icon; `labels`, its icon with
 * its name under it.
 */
export type SwipeIndicators = 'dots' | 'icons' | 'labels';

/**
 * A page's own words (#286), under `page` on its card in `cards`: the swipe card's own key, taken off before the card
 * is held, so no card ever reads it.
 */
export interface SwipePage {
  /** The name a card asks for the page by (#291: `fluvy_swipe: { page }`), compared as words. */
  id?: string;
  /** What the page is called on its mark; left out, its card's title or name, else its entity's or its area's. */
  name?: string;
  /** Its icon there; left out, its card's, else its entity's or its area's. */
  icon?: string;
}

/**
 * What stands over its pages, or under them (#291): a line of chips (`chips`) or of rounds (`rounds`), an item a page
 * that turns to it, the item of the page in view marked; or a card of the person's, any card, whose taps ask for a
 * page (`fluvy_swipe`).
 */
export type SwipeHeader = 'chips' | 'rounds';
export type SwipeHeaderPosition = 'top' | 'bottom';

export interface SwipeCardConfig extends FluvyCardConfig {
  /** The cards, one a page, as a stack's: any card, Fluvy's or not; each may say its page's words (`page`). */
  cards?: ReadonlyArray<LovelaceCardConfig & { page?: SwipePage }>;
  /** Its header (#291): none (the default), its pages as chips or rounds, or a card. */
  header?: SwipeHeader | 'none' | LovelaceCardConfig;
  /** Where its header stands: over the pages (the default) or under them. */
  header_position?: SwipeHeaderPosition;
  /** Its chips' and rounds' names beside or under their icons; false (the default), their icons alone. */
  header_names?: boolean;
  style?: SwipeStyle;
  /** Its cards in view at once, side by side, 1 (the default) to 4: as many of them as the width holds. */
  columns?: number;
  /** The room between its cards, in px: 40 on its surface (the default), 16 without one; 40 at most. */
  gap?: number;
  /** The page marks under the cards (true), each a button to its page; false draws none. */
  show_indicators?: boolean;
  /** What a mark is: a bar (`dots`, the default), its page's icon, or its icon with its name (#286). */
  indicators?: SwipeIndicators;
  /**
   * As tall as the page in view (#286), following it as the page turns and as it grows; false (the default), as tall
   * as its tallest page, so nothing under it ever moves.
   */
  auto_height?: boolean;
  /** From the last page on to the first, and back: the row goes round. */
  loop?: boolean;
  /** The page it opens on, from 1 (the default): never written by a swipe, which is remembered instead. */
  start?: number;
  /** Where the page a person left it on is kept: this tab, while it is open (the default), or nowhere. */
  remember?: Remember;
  /**
   * Seconds between the turns it makes by itself (3 at least; none, the default: it waits for a person), held while a
   * finger, the pointer or the focus is on it and while it is out of sight; never with reduced motion.
   */
  autoplay?: number;
}

export const STYLES: readonly SwipeStyle[] = ['card', 'plain'];
export const INDICATORS: readonly SwipeIndicators[] = ['dots', 'icons', 'labels'];
export const HEADERS: readonly SwipeHeader[] = ['chips', 'rounds'];
export const POSITIONS: readonly SwipeHeaderPosition[] = ['top', 'bottom'];

/** A card's padding, which one held by the surface turns out: its pages reach the surface's edges by it. */
const PADDING = 20;
/** A mark's target, square: what each page mark, and each turn of the counter, takes of the row. */
const TARGET = 44;
/** A mark that says its page's name: the least it takes of the row, and the most (the rounds' cells, § Rounds). */
const NAMED = 64;
const NAMED_MOST = 96;
/** A header's chip: its words as drawn, and what stands beside them (the pill's 8 a side, the icon's 20 and its 6). */
const CHIP_WORDS = 'fv-chips fv-chips--fill > fv-chip > fv-chip__pill';
const CHIP_SIDES = 42;
/** The row's height easing to the page in view (`auto_height`), in ms: the Expander's fold. */
const HEIGHT_MOTION = 240;
/**
 * How far the marks' row reaches into the surface's padding on each side: a target at its end keeps its glyph (20 in
 * the target's 44) on the column's edge, so half a section holds a mark more, and the counter with its two turns.
 */
const REACH = (TARGET - 20) / 2;
/** How much of a page the row must show for it to be the one it is on, and for the row to have come to rest there. */
const SHOWN = 0.5;
const AT_REST = 0.99;
/** A turn further than the next page: the row fades out, stands at the page, and fades in (ms each way). */
const FADE_OUT = 120;
const FADE_IN = 180;
/** Longer than any glide the browser draws to the next page: a turn it never ends lets the row say where it is. */
const GLIDE = 1000;
/** How often a slide come nearly to rest looks again whether its glide has ended, in ms. */
const SETTLE = 60;
/** The fewest seconds a page stands before the card turns it by itself: time to read it. */
const AUTOPLAY_FLOOR = 3;

type Turn = 'back' | 'on' | 'first' | 'last';
/** What a key asks of the row: one page back or on (the arrows), the first or the last (Home, End: on its marks). */
const KEYS: Readonly<Record<string, Turn>> = {
  ArrowLeft: 'back',
  ArrowRight: 'on',
  Home: 'first',
  End: 'last',
};

/** What a person holds its clock by (`autoplay`): the pointer over it, the focus in it. */
const HOLDS = ['pointerenter', 'pointerleave', 'focusin', 'focusout'] as const;

/** What keeps the arrow keys for itself inside a page: a field, a slider, a set of choices. */
const KEEPS_KEYS =
  'input, textarea, select, [contenteditable], [role="slider"], [role="listbox"], [role="radiogroup"], [role="tablist"], [role="menu"]';

/** Words a config holds as they stand: none for nothing, nor for a template, which only its own card renders. */
const words = (value: unknown): string | undefined =>
  isTemplate(value) || typeof value !== 'string' ? undefined : value.trim() || undefined;

/** A page as its mark says it: its name and its icon, each where one can be read. */
interface PageWords {
  readonly name: string | undefined;
  readonly glyph: IconRef | string | undefined;
}

/** A card of `cards` without the page's own words, as it is held; and those words, none where it says none. */
function apart(listed: LovelaceCardConfig): readonly [LovelaceCardConfig, SwipePage] {
  const { page, ...card } = listed;
  return [card as LovelaceCardConfig, typeof page === 'object' && page ? (page as SwipePage) : {}];
}

/** What its marks are: its config's, a word it does not know read as the bars. */
const marksOf = (config: SwipeCardConfig): SwipeIndicators =>
  INDICATORS.find((kind) => kind === config.indicators) ?? 'dots';

/** The header it draws of its pages' words, if any (a card of the person's is held instead: `headOf`). */
const drawnHead = (config: SwipeCardConfig): SwipeHeader | undefined =>
  HEADERS.find((kind) => kind === config.header);

/** The card its config holds as its header, if any: one with a type. */
function headOf(config: SwipeCardConfig): LovelaceCardConfig | undefined {
  const head = config.header as LovelaceCardConfig | null | undefined;
  return typeof head?.type === 'string' ? head : undefined;
}

const record = (value: unknown): Readonly<Record<string, unknown>> | undefined =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : undefined;

/** The event Home Assistant's `fire-dom-event` action sends, from any card: its detail is the action. */
const ASK_EVENT = 'll-custom';

/**
 * The Swipe card (#206): any cards, one a page, side by side in a row that a finger or a trackpad turns. The row is
 * the browser's own scroll, snapped page by page (CSS scroll snap: no frame of it is drawn by script), and the page it
 * is on is read where one crosses half the row and where it comes to rest (an intersection observer, never a scroll
 * listener). Only the cards in view and the next one on each side are in the page: the others are built the first
 * time they come near and leave again as the row goes on, told nothing of the house meanwhile. A drag that sets off on
 * a ruler, a dial, a slider, a map or a row that scrolls sideways is theirs (`theirs.ts`).
 *
 * Under the cards its page marks (`show_indicators`): a bar each, the page it is on lit, each a target of 44 that
 * turns to its page — or, where the width holds fewer marks than it has pages, the counter ("3 / 12") between a turn
 * back and a turn on. The keys turn it too (the arrows, and Home and End on the marks), and a reader hears each page as
 * a group, "Page 2 of 4", and where a turn came to. `loop` goes round from the last page to the first: the pages are
 * laid out round the one it is on (CSS `order`), so the next one is always beside it, never a rewind. It opens on
 * `start`, and where a person left it is remembered in this tab (`remember`), never written into the config. On one
 * surface (`style: card`, the default) the cards draw none of their own, held as the Expander holds them (`held.ts`);
 * `plain` leaves each its own. It declares its tallest card's height, and stands as tall as its tallest page at its
 * width from the first — every page stands in the row there for a moment as it is first drawn, its height read with
 * each of them — so turning never moves what is under it; or, asked (`auto_height`, #286), as tall as the page in
 * view, easing to each.
 *
 * Its pages may say who they are (`page: { id, name, icon }` beside a card, else what the card itself says): its marks
 * are then their icons, with their names where asked (`indicators`, #286), and a header over the pages or under them
 * (#291) turns them — a line of chips or of rounds, an item a page, the one in view marked — or a card of the
 * person's, whose taps, like those of any card it holds, ask for a page by its id (`fluvy_swipe`). On such a card a
 * turn further than the next page slides as a swipe does, the page laid beside the one in view (`bridge_`).
 */
export class FluvySwipeCard extends Card<SwipeCardConfig> {
  /** The card's height at a 360 column, for the automatic dashboard's columns: its tallest card, its marks, its header. */
  static override layoutHeight(config: LovelaceCardConfig): number {
    return swipeHeight(config);
  }

  static override aliases: AliasSpec = { keys: [{ from: 'slides_per_view', to: 'columns' }] };

  static override styles: CSSResultGroup = [
    ...(Card.styles as CSSResultGroup[]),
    // the rounds of its header are the room lights' (rooms.css)
    sheetStyles.rooms,
    css`
      /* the page's inks as the card found them, for marks that stand on the page */
      :host {
        --fv-page-text: var(--fluvy-text);
        --fv-page-text-secondary: var(--fluvy-text-secondary);
      }
      .sw-plain {
        position: relative;
        animation: fv-enter 420ms var(--fv-ease-out) both;
        animation-delay: var(--fv-enter-delay, 0ms);
      }
      /* the row: the browser's scroll, a page at a time, never past its ends into the page or the browser's history;
         half the room between its cards stands outside each of them, so the first and the last reach its edges; as
         tall as its tallest page has stood at this width (--sw-tallest), so a shorter one never moves the page */
      .sw-track {
        position: relative;
        display: flex;
        box-sizing: border-box;
        min-height: var(--sw-tallest, 0);
        margin-inline: calc(var(--sw-gap) / -2);
        overflow-x: auto;
        overflow-y: hidden;
        overscroll-behavior-x: contain;
        scroll-snap-type: x mandatory;
        scrollbar-width: none;
      }
      .sw-track::-webkit-scrollbar {
        display: none;
      }
      /* a finger on what is theirs: the row holds still under it until the finger lifts */
      .sw-track.is-held {
        overflow-x: hidden;
      }
      /* as tall as the page in view (auto_height): each page stands at its own height and the row's eases to that of
         the one it shows (--sw-page, and the row's own padding), at once with reduced motion; none read yet, the row
         is as tall as what it holds */
      .sw-track.is-auto {
        align-items: flex-start;
        height: calc(var(--sw-page) + 8px);
        transition: height ${HEIGHT_MOTION}ms var(--fv-ease);
      }
      .sw-card > .sw-track.is-auto {
        height: calc(var(--sw-page) + ${2 * PADDING}px);
      }
      :host([reduced-motion]) .sw-track {
        transition: none;
      }
      .sw-page {
        flex: 0 0 calc(100% / var(--sw-columns));
        box-sizing: border-box;
        min-width: 0;
        padding-inline: calc(var(--sw-gap) / 2);
        scroll-snap-align: start;
        scroll-snap-stop: always;
      }
      /* the keys brought the focus with the page: its ring inside the row, which would cut one outside it */
      .sw-page:focus-visible {
        outline-offset: -2px;
        border-radius: var(--fluvy-radius-card);
      }
      /* on the page, a card's focus ring and its edge are not cut by the row */
      .sw-plain > .sw-track {
        margin-block: -4px;
        padding-block: 4px;
      }
      /* on the surface the row reaches its edges, its top and, without marks, its foot: a card held there turns its
         padding out into the surface's, so its column is the card's; the 20 under it is the marks' where they are */
      .sw-card:not(.is-empty) {
        padding-bottom: 0;
      }
      .sw-card > .sw-track {
        margin-top: -${PADDING}px;
        padding-block: ${PADDING}px;
      }
      .sw-empty {
        line-height: 20px;
      }
      /* the marks: a row of targets of 44, centred under the cards; on the surface its 44 take the 20 under the
         cards', so a mark stands 20 under them and 20 over the surface's edge, and the row reaches 12 into the
         surface's padding at each side (REACH); on the page, 44 under them */
      .sw-marks {
        display: flex;
        justify-content: center;
        align-items: center;
        height: ${TARGET}px;
        pointer-events: none;
      }
      .sw-card > .sw-marks {
        position: relative;
        margin: -${PADDING}px -${REACH}px 0;
      }
      .sw-mark,
      .sw-turn {
        display: grid;
        place-items: center;
        flex: 0 0 auto;
        width: ${TARGET}px;
        height: ${TARGET}px;
        border-radius: var(--fluvy-radius-control);
        color: var(--fluvy-text-secondary);
        pointer-events: auto;
      }
      /* a mark is a bar: 16 by 4 at rest in the strong hairline's ink, the page it is on 28 and lit in the card's
         colour (the palette's accent by default), the bar growing in its place */
      .sw-mark::before {
        content: '';
        width: 16px;
        height: 4px;
        border-radius: 2px;
        background: var(--fluvy-border-strong);
        transition:
          width var(--fv-base) var(--fv-ease),
          background-color var(--fv-base) var(--fv-ease);
      }
      .sw-mark.is-on::before {
        width: 28px;
        background: var(--fluvy-accent);
      }
      /* on the page, in the ink its background asks for */
      .sw-plain .sw-mark::before {
        background: color-mix(
          in oklab,
          var(--fluvy-page-ink-2, var(--fv-page-text-secondary)) 45%,
          transparent
        );
      }
      .sw-plain .sw-mark.is-on::before {
        background: var(--fluvy-page-ink, var(--fluvy-accent));
      }
      /* a mark that is its page's icon (indicators: icons, #286): 20 in its target in the secondary ink, a page in
         view lit in the card's colour; a page with no icon to read keeps its bar */
      .sw-mark svg {
        width: 20px;
        height: 20px;
      }
      .sw-mark--icon::before {
        content: none;
      }
      .sw-mark--icon.is-on {
        color: var(--fluvy-accent);
      }
      .sw-plain .sw-mark--icon.is-on {
        color: var(--fluvy-page-ink, var(--fluvy-accent));
      }
      /* …with its name under it (labels): 12/500 on its 16 line, 4 under the icon (a bar in the icon's 20), to its
         ellipsis in its share of the column, 96 at most; the row is 20 taller, and stays in the column, so no name
         comes near the surface's edge; the name of a page in view in the text's ink */
      .sw-marks--labels {
        height: ${TARGET + 20}px;
      }
      .sw-card > .sw-marks--labels {
        margin-inline: 0;
      }
      .sw-marks--labels > .sw-mark {
        flex: 0 1 ${NAMED_MOST}px;
        grid-auto-rows: min-content;
        align-content: center;
        row-gap: 4px;
        min-width: 0;
        height: ${TARGET + 20}px;
        padding-inline: 4px;
      }
      .sw-marks--labels > .sw-mark:not(.sw-mark--icon)::before {
        margin-block: 8px;
      }
      .sw-mark__name {
        max-width: 100%;
        overflow: hidden;
        font-size: 12px;
        font-weight: 500;
        line-height: 16px;
        white-space: nowrap;
        text-overflow: ellipsis;
      }
      .sw-mark.is-on > .sw-mark__name {
        color: var(--fluvy-text);
      }
      .sw-plain .sw-mark.is-on > .sw-mark__name {
        color: var(--fluvy-page-ink, var(--fv-page-text));
      }
      @media (hover: hover) {
        .sw-mark:not(.is-on):hover::before {
          background: var(--fluvy-text-secondary);
        }
        .sw-turn:not(:disabled):hover,
        .sw-mark:not(.is-on):hover {
          color: var(--fluvy-text);
        }
        .sw-plain .sw-mark:not(.is-on):hover {
          color: var(--fluvy-page-ink, var(--fv-page-text));
        }
      }
      /* more pages than the width holds marks for: the counter between a turn back and a turn on, chevrons in the
         secondary ink with no round of their own, so they stand in the marks' room */
      .sw-turn svg {
        width: 20px;
        height: 20px;
      }
      .sw-turn:disabled {
        opacity: 0.4;
      }
      :host(:dir(rtl)) .sw-turn svg {
        transform: scaleX(-1);
      }
      .sw-count {
        color: var(--fluvy-text-secondary);
        font-size: 13px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        line-height: 20px;
        text-align: center;
      }
      .sw-plain :is(.sw-mark, .sw-turn, .sw-count) {
        color: var(--fluvy-page-ink-2, var(--fv-page-text-secondary));
      }
      /* the header (#291): on the surface in its padding, 20 from the pages' own edge (a photo that reaches a card's
         top stands 20 under it, a card's words 40, as two cards on one surface), the row no longer reaching into the
         padding the header stands in; under them, right under their marks, which keep their 20, and the surface's 20
         under it; on the page 16 from the cards. A card held there turns its padding out in its own box, as a page */
      .sw-head--card {
        display: flow-root;
      }
      .sw-card > .sw-head--top {
        margin-bottom: ${PADDING}px;
      }
      .sw-card > .sw-head--top + .sw-track {
        margin-top: 0;
      }
      .sw-card > .sw-track + .sw-head--bottom {
        margin-top: ${PADDING}px;
      }
      .sw-card:has(> .sw-head--bottom) {
        padding-bottom: ${PADDING}px;
      }
      .sw-plain > .sw-head--top {
        margin-bottom: 16px;
      }
      .sw-plain > .sw-track + .sw-head--bottom {
        margin-top: 16px;
      }
      /* its chips fill their lines, as a row of modes does, a line 44 */
      .sw-chips {
        margin: 0;
      }
      /* on the page, a pill at rest is the card's fill inside the surfaces' edge, as a tab's (home.css) */
      .sw-plain .sw-chips .fv-chip:not(.is-active) .fv-chip__pill {
        background: var(--fluvy-card);
        box-shadow: inset 0 0 0 1px var(--fluvy-edge, var(--fluvy-border));
      }
      /* the page in view: the Chips card's tab pill (the ink), its colour's fill where the card names one */
      .sw-chips.is-ink .fv-chip.is-active .fv-chip__pill {
        background: var(--fluvy-selected, var(--fluvy-text));
        color: var(--fluvy-on-selected, var(--fluvy-page));
        box-shadow: none;
      }
      /* its rounds from edge to edge, every line in the same columns, 8 apart (#291's mockup); with their names under
         them each in the middle of its share of the line, the lines 16 apart (§ Rounds) */
      .sw-rounds {
        display: grid;
        justify-content: space-between;
        row-gap: 8px;
      }
      .sw-rounds.is-named {
        justify-content: stretch;
        row-gap: 16px;
      }
      .sw-round {
        display: grid;
        justify-items: center;
        row-gap: 4px;
        min-width: 0;
        padding: 0;
        border: 0;
        border-radius: var(--fluvy-radius-control);
        background: none;
        color: inherit;
        font: inherit;
        cursor: pointer;
      }
      .sw-round:focus-visible {
        outline: none;
      }
      .sw-round:focus-visible > .lt-bulb {
        outline: 2px solid var(--fluvy-accent);
        outline-offset: 2px;
      }
      /* the page in view lit in the card's colour with its ring all the way round, 3 to 5 inside its edge, as a lit
         round's (rooms.css) */
      .sw-round > .lt-bulb.is-on {
        box-shadow:
          inset 0 0 0 3px var(--tone-fill),
          inset 0 0 0 5px currentColor;
      }
      .sw-round__n {
        font-size: 15px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        line-height: 20px;
      }
      .sw-round__name {
        max-width: 100%;
        overflow: hidden;
        color: var(--fluvy-text-secondary);
        font-size: 12px;
        font-weight: 500;
        line-height: 16px;
        white-space: nowrap;
        text-overflow: ellipsis;
      }
      .sw-round.is-on > .sw-round__name {
        color: var(--fluvy-text);
      }
      /* on the page a round is a small surface, as the greeting's quick actions are: the card's fill and the surfaces'
         edge at rest, its tone's fill and hairline lit; its name in the page's inks */
      .sw-plain .sw-round > .lt-bulb:not(.is-on) {
        background: var(--fluvy-card);
        box-shadow: inset 0 0 0 1px var(--fluvy-edge, var(--fluvy-border));
      }
      .sw-plain .sw-round__name {
        color: var(--fluvy-page-ink-2, var(--fv-page-text-secondary));
      }
      .sw-plain .sw-round.is-on > .sw-round__name {
        color: var(--fluvy-page-ink, var(--fv-page-text));
      }
    `,
    // the cards on the surface draw none of their own, as the Expander's do: its pages and a header of the person's
    // own card (the selector kept on one line, where a formatter would read it as a declaration and break it)
    // prettier-ignore
    heldStyles(css`.sw-card :is(.sw-page, .sw-head--card)`),
  ];

  static override properties = {
    ...Card.properties,
    at_: { state: true },
    anchor_: { state: true },
    hidden_: { state: true },
    said_: { state: true },
    bridge_: { state: true },
  };
  /** The page it is on: its card's place in `cards`, the first of those in view. */
  declare at_: number;
  /** With `loop`, the page the row is laid out round, in its middle: the page it is on, once it has come to rest. */
  declare anchor_: number;
  /** The pages whose card hides itself (its `visibility`, or by itself): left out of the row and its marks. */
  declare hidden_: ReadonlySet<number>;
  /** What a reader hears where a turn came to rest: "Page 2 of 4". */
  declare said_: string;
  /**
   * A turn further than the next page that slides (`slides`): the page it goes `to` laid beside the one it left
   * (`from`), on the side it stands on, until the row comes to rest there.
   */
  declare bridge_: { readonly from: number; readonly to: number } | undefined;

  static override editor(): Promise<CardEditor> {
    return import('./swipe-editor.js');
  }

  /** The base's editor with its cards in Home Assistant's own stack editor, as the Expander's (`swipe-editor.ts`). */
  static override async getConfigElement(): Promise<HTMLElement> {
    const [element, { withPages }] = await Promise.all([
      super.getConfigElement(),
      import('./swipe-editor.js'),
    ]);
    return withPages(element);
  }

  static getStubConfig(
    _hass: HomeAssistant | undefined,
    entities: readonly string[],
  ): SwipeCardConfig {
    const picked = entities.filter((id) => /^(light|switch|fan|cover)\./.test(id)).slice(0, 3);
    return {
      type: 'custom:fluvy-swipe-card',
      cards: picked.map((entity) => ({ type: 'custom:fluvy-tile-card', entity })),
    };
  }

  /**
   * The cards as its config lists them, one a page, without their pages' own words (`page`), which stand beside them;
   * and those built, by their place (none until it first comes near).
   */
  private cards: readonly LovelaceCardConfig[] = [];
  private pages: readonly SwipePage[] = [];
  private held: (Held | undefined)[] = [];
  /** The card it holds as its header (#291), as its config says it, and that card built, with the card. */
  private header: LovelaceCardConfig | undefined;
  private headed: Held | undefined;
  /** What measures its header's chips' names. */
  private readonly ruler = new TextRuler(() => this.renderRoot);
  /** What it is remembered by, and how its config last said it starts (its page, and whether that is kept). */
  private key = '';
  private stated = '';
  /** The row has been brought to the page it opens on: what it reads of where it is counts from then. */
  private placed = false;
  /** The page it last came to rest on (none since it was placed): a turn is said, and kept, where it comes to another. */
  private rested: number | undefined;
  /** How much of each page the row shows, as the observer last said (`SHOWN`, `AT_REST`). */
  private readonly ratios = new Map<number, number>();
  private observer: IntersectionObserver | undefined;
  /** A finger is on the row: it is not laid out again under it. */
  private touching = false;
  /** A turn further than the next page is fading: what the row passes on the way says nothing. */
  private jumping = false;
  /**
   * The page a turn glides to, already the one it is on: what the row passes on the way says nothing until it shows
   * whole, a finger takes the row, or the glide's time is over (`GLIDE`).
   */
  private heading: number | undefined;
  private gliding: number | undefined;
  /** Laid out round another page with `loop`: how far the row stood from the page it is on, to stand so again. */
  private offset: number | undefined;
  /** How tall the row has stood at this width: it stays so as its cards leave the page (`--sw-tallest`). */
  private tallest = 0;
  /**
   * At a width whose height it has not read, every page stands in the row, built, until their cards have drawn what
   * they measure (`measure`): its height is read with each of them then, so it holds the pages far off too.
   */
  private measuring = false;
  /** With `auto_height`, what reads the pages in view as they grow, and which pages it reads. */
  private gauge: ResizeObserver | undefined;
  private gauged = '';
  /**
   * Turning by itself (`autoplay`): its clock, what holds it (the pointer over it, the focus in it, out of sight), and
   * whether the last turn was the clock's, which is neither said nor remembered.
   */
  private clock: number | undefined;
  private over = false;
  private within = false;
  private inSight = true;
  private sightline: IntersectionObserver | undefined;
  private ticked = false;
  /** A slide's look again at whether its glide has ended (`rest`). */
  private settling: number | undefined;

  constructor() {
    super();
    this.at_ = 0;
    this.anchor_ = 0;
    this.hidden_ = new Set();
    this.said_ = '';
  }

  /* ---------- the house ---------- */

  override get hass(): HomeAssistant | undefined {
    return super.hass;
  }

  /** The house, handed on to the cards in the page: every change, not only what the card itself watches. */
  override set hass(value: HomeAssistant | undefined) {
    super.hass = value;
    for (const card of [...this.held, this.headed])
      if (card?.element.parentElement === this) card.hass(value);
  }

  /* ---------- the config ---------- */

  protected override prepare(config: SwipeCardConfig): SwipeCardConfig {
    if (config.cards !== undefined && !Array.isArray(config.cards))
      throw new Error('fluvy-swipe-card: "cards" must be a list of cards');
    const listed = swipeCards(config).map(apart);
    const cards = listed.map(([card]) => card);
    this.pages = listed.map(([, page]) => page);
    // other cards: those built leave, and the row builds the new ones as they come near
    if (JSON.stringify(cards) !== JSON.stringify(this.cards)) {
      for (const card of this.held) card?.element.remove();
      this.held = [];
      this.cards = cards;
      this.hidden_ = new Set();
      this.placed = false;
    }
    // another card for a header: the one built leaves, and the new one is built with the row
    const header = headOf(config);
    if (JSON.stringify(header) !== JSON.stringify(this.header)) {
      this.headed?.element.remove();
      this.headed = undefined;
      this.header = header;
    }
    this.key = swipeKey(cards, location.pathname);
    // where it starts: said anew by a config that starts it elsewhere; any other change leaves it where it stands
    const stated = JSON.stringify([config.start, this.scope(config), cards.length]);
    if (stated !== this.stated) {
      this.stated = stated;
      const kept = this.scope(config) === 'session' ? recall(this.key) : undefined;
      this.at_ = Math.max(0, Math.min(cards.length - 1, kept ?? this.startOf(config)));
      this.anchor_ = this.at_;
      this.placed = false;
    }
    // a wash is a surface's: with none, the cards it holds would wear it on theirs
    return config.style === 'plain'
      ? (Object.fromEntries(
          Object.entries(config).filter(([key]) => key !== 'card_color'),
        ) as SwipeCardConfig)
      : config;
  }

  private scope(config: SwipeCardConfig | undefined = this.config): Remember {
    const scope = config?.remember;
    return scope && REMEMBER.includes(scope) ? scope : 'session';
  }

  /** The page its config opens it on: `start`, counted from 1, as a card's place in `cards`. */
  private startOf(config: SwipeCardConfig | undefined = this.config): number {
    const start = Math.round(Number(config?.start));
    return Math.max(0, Math.min(this.cards.length - 1, Number.isFinite(start) ? start - 1 : 0));
  }

  private get plain(): boolean {
    return this.config?.style === 'plain';
  }

  /** Without a surface there is nothing to see through. */
  protected override get surface(): boolean {
    return !this.plain;
  }

  /* ---------- the row ---------- */

  /** The pages that show, in their order: a card hidden by its conditions, or by itself, is no page. */
  private get ring(): number[] {
    return this.cards.flatMap((_, page) => (this.hidden_.has(page) ? [] : [page]));
  }

  /** Its cards in view at once: as many as asked for while each keeps its width, and no more than it has pages. */
  private get columns(): number {
    const config = this.config;
    return config ? Math.max(1, Math.min(this.ring.length, swipeColumns(config, this.width))) : 1;
  }

  /** It goes round: asked to, with more pages than it shows at once. */
  private get loops(): boolean {
    return this.config?.loop === true && this.ring.length > this.columns;
  }

  /** Where its row can stand (`swipeStops`): what its marks count. */
  private get stops(): number {
    return this.config ? swipeStops(this.config, this.ring.length, this.columns) : 1;
  }

  /** The stop it is on: the place of its page among those that show, never past the last stop. */
  private get stop(): number {
    return Math.max(0, Math.min(this.stops - 1, this.ring.indexOf(this.at_)));
  }

  /**
   * Where a page stands in the row, from its start: in order; with `loop`, round the page it is laid out round
   * (`anchor_`), which stands in the row's middle, so there are pages on both sides of it.
   */
  private laidAt(page: number): number {
    const ring = this.ring;
    const at = ring.indexOf(page);
    if (!this.loops) return at;
    const middle = Math.floor((ring.length - this.columns) / 2);
    return (at - Math.max(0, ring.indexOf(this.anchor_)) + middle + ring.length) % ring.length;
  }

  /**
   * Where a page stands now: where it is laid (`laidAt`), but while a turn slides further than the next page
   * (`bridge_`), the page it goes to stands beside the one it left, on its side, and the pages between them one place
   * further on — the one it left never moves, so the row stands where it stood.
   */
  private placeOf(page: number): number {
    const place = this.laidAt(page);
    const bridge = this.bridge_;
    if (!bridge) return place;
    const from = this.laidAt(bridge.from);
    const to = this.laidAt(bridge.to);
    const way = Math.sign(to - from);
    if (page === bridge.to) return from + way;
    return (place - from) * (place - to) < 0 ? place + way : place;
  }

  /** The pages `from` steps from the one it is on `to` steps from it (round the row with `loop`; none past an end). */
  private around(from: number, to: number): number[] {
    const ring = this.ring;
    const at = ring.indexOf(this.at_);
    const pages: number[] = [];
    for (let step = from; step <= to; step++) {
      const page = ring[this.loops ? (at + step + ring.length) % ring.length : at + step];
      if (page !== undefined && !pages.includes(page)) pages.push(page);
    }
    return pages;
  }

  private get track(): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>('.sw-track');
  }

  private pageOf(page: number): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>(`.sw-page[data-page="${page}"]`);
  }

  /** Where the row stands with `page` first in view: the page's start on the row's (its end, right to left). */
  private leftOf(page: number): number | undefined {
    const track = this.track;
    const box = this.pageOf(page);
    if (!track || !box) return undefined;
    return getComputedStyle(track).direction === 'rtl'
      ? box.offsetLeft + box.offsetWidth - track.clientWidth
      : box.offsetLeft;
  }

  /** The row brought to `page`: gliding, or at once. */
  private toPage(page: number, behavior: ScrollBehavior): void {
    const left = this.leftOf(page);
    if (left !== undefined) this.track?.scrollTo({ left, behavior });
  }

  /**
   * A person turns it to `page`, which is the page it is on from then (its mark lit, its neighbours built, the focus
   * free to go to it): the next page glides in (at once with reduced motion) once the cards round it stand in the
   * row, since WebKit drops a glide begun in the frame its pages change and the row stayed where it was, its marks on
   * the next page, the page it left emptied a turn later (#235). One further fades the row out, stands it there with
   * that page and its neighbours in the page, and fades it in — never a long slide past pages that are not there; or,
   * where it slides (`slides`, and `slide` for this turn), the page is laid beside the one it leaves (`bridge_`) and
   * glides in as the next one does, the row laid out in order again once it comes to rest (`rest`).
   */
  private go(page: number, slide = true): void {
    if (page === this.at_ || !this.track || this.jumping) return;
    if (Math.abs(this.placeOf(page) - this.placeOf(this.at_)) !== 1) {
      // a slide under way is not laid out anew under itself
      if (!slide || !this.slides || this.bridge_) {
        void this.jump(page);
        return;
      }
      this.bridge_ = { from: this.at_, to: page };
    }
    this.at_ = page;
    this.head(page);
    void this.updateComplete.then(() => this.toPage(page, reducedMotion() ? 'instant' : 'smooth'));
  }

  /** The row glides to `page` (none: it is the person's again), and says nothing on the way. */
  private head(page: number | undefined): void {
    window.clearTimeout(this.gliding);
    this.heading = page;
    this.gliding =
      page === undefined ? undefined : window.setTimeout(() => this.head(undefined), GLIDE);
  }

  private async jump(page: number): Promise<void> {
    const track = this.track;
    if (!track) return;
    const fades = !reducedMotion() && typeof track.animate === 'function';
    this.jumping = true;
    if (fades)
      await track
        .animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_OUT, easing: 'ease-in' })
        .finished.catch(() => undefined);
    this.at_ = page;
    if (this.loops) this.anchor_ = page;
    await this.updateComplete;
    this.toPage(page, 'instant');
    this.jumping = false;
    if (fades)
      track.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_IN, easing: 'ease-out' });
  }

  /**
   * One stop on or back (round with `loop`, else no further than an end), or the first or the last: the stop. `slide`:
   * a turn further than the next page may slide (`go`).
   */
  private turn(to: Turn, slide = true): number {
    const stops = this.stops;
    const next =
      to === 'first' ? 0 : to === 'last' ? stops - 1 : this.stop + (to === 'on' ? 1 : -1);
    const stop = this.loops ? (next + stops) % stops : Math.max(0, Math.min(stops - 1, next));
    const page = this.ring[stop];
    if (page !== undefined) this.go(page, slide);
    return stop;
  }

  /**
   * A turn further than the next page slides where the card turns by its header or by its pages' icons (#291), one
   * card in view: those turn to a page by what it is, and its words say where it lies. A card with neither fades as
   * it did.
   */
  private get slides(): boolean {
    const config = this.config;
    return (
      config !== undefined &&
      this.columns === 1 &&
      (this.header !== undefined || drawnHead(config) !== undefined || marksOf(config) !== 'dots')
    );
  }

  /**
   * The page a card asks for (#291), as its `fire-dom-event` action says it (`fluvy_swipe: { page }`, or the page
   * alone): by its id (`page.id`), else `next` and `previous` (a stop on or back), else its place in `cards` counted
   * from 1. None where it names no page of this card's: the ask goes on to the card round it.
   */
  private asked(detail: unknown): number | Turn | undefined {
    const own = record(detail)?.['fluvy_swipe'];
    const value = record(own)?.['page'] ?? own;
    const word = typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
    if (!word) return undefined;
    const page = this.pages.findIndex((said) => String(said.id ?? '').trim() === word);
    if (page >= 0) return page;
    if (word === 'next' || word === 'previous') return word === 'next' ? 'on' : 'back';
    const place = Number(word);
    return Number.isInteger(place) && place >= 1 && place <= this.cards.length
      ? place - 1
      : undefined;
  }

  /**
   * A card it holds, in a page or as its header, asks for a page (`asked`): the row turns to it, as a mark would.
   * Heard here and no further; an ask for a page it does not have goes on, to a Swipe card round this one.
   */
  private readonly onAsk = (event: Event): void => {
    const page = this.asked((event as CustomEvent<unknown>).detail);
    if (page === undefined) return;
    event.stopPropagation();
    if (typeof page === 'number') this.show(page);
    else this.turn(page);
  };

  /** A person asks for `page` by what it is: the row turns to the stop that shows it first, its last where that is none. */
  private show(page: number): void {
    const target = this.ring[Math.min(this.ring.indexOf(page), this.stops - 1)];
    if (target !== undefined) this.go(target);
  }

  /**
   * What a page is called and its icon, for its mark: its own words (`page`), else what its card says where that can
   * be read (its title or its name, its icon), else its entity's, watched while it is read, else its area's.
   */
  private wordsOf(page: number): PageWords {
    const own = this.pages[page];
    const card = this.cards[page];
    const id: unknown = card?.['entity'];
    const view = typeof id === 'string' ? this.entity(id) : undefined;
    this.follows(view?.id);
    const entity = view?.stateObj ? view : undefined;
    const area = this.hass?.areas?.[String(card?.['area'])];
    return {
      name:
        words(own?.name) ??
        words(card?.['title']) ??
        words(textName(card?.['name'] as EntityName | undefined)) ??
        (entity && this.nameFor(entity, undefined)) ??
        words(area?.name),
      glyph:
        words(own?.icon) ??
        words(card?.['icon']) ??
        (entity && iconOf(entity)) ??
        words(area?.icon),
    };
  }

  /* ---------- where it is ---------- */

  /**
   * What the observer says of each page: the first in the row that shows half of itself is the page it is on; where
   * that one shows whole, the row has come to rest.
   */
  private readonly onSight = (entries: IntersectionObserverEntry[]): void => {
    for (const { target, intersectionRatio } of entries)
      this.ratios.set(Number((target as HTMLElement).dataset['page']), intersectionRatio);
    if (this.jumping) return;
    if (this.heading !== undefined) {
      if ((this.ratios.get(this.heading) ?? 0) < AT_REST) return;
      this.head(undefined);
    }
    const first = this.ring
      .filter((page) => (this.ratios.get(page) ?? 0) >= SHOWN)
      .sort((a, b) => this.placeOf(a) - this.placeOf(b))[0];
    if (first !== undefined && first !== this.at_) this.at_ = first;
    this.rest();
  };

  /**
   * Come to rest on a page, no finger on the row: with `loop` it is laid out round that page again, and a page laid
   * beside the one a slide left (`bridge_`) goes back to its place — the row standing where it stood against the page
   * it is on, so nothing moves; on another page than the last it rested on, the page is said, and remembered
   * (forgotten where it is the one it starts on). Where it was placed says nothing.
   */
  private rest(): void {
    if (this.touching || (this.ratios.get(this.at_) ?? 0) < AT_REST) return;
    window.clearTimeout(this.settling);
    if (this.bridge_ || (this.loops && this.anchor_ !== this.at_)) {
      const track = this.track;
      const left = this.leftOf(this.at_);
      // a slide's glide ends first: laid out anew under its last pixels, the row would stop short and jump to its page
      if (this.bridge_ && track && left !== undefined && Math.abs(track.scrollLeft - left) > 1) {
        this.settling = window.setTimeout(() => this.rest(), SETTLE);
        return;
      }
      if (track && left !== undefined) this.offset = track.scrollLeft - left;
      if (this.loops) this.anchor_ = this.at_;
      this.bridge_ = undefined;
    }
    if (this.at_ === this.rested) return;
    const placed = this.rested === undefined;
    const ticked = this.ticked;
    this.rested = this.at_;
    this.ticked = false;
    this.wind();
    if (placed || ticked) return;
    this.said_ = s(this.hass, 'page', { n: this.stop + 1, count: this.stops });
    if (this.scope() === 'session' && !this.preview)
      keep(this.key, this.at_ === this.startOf() ? undefined : this.at_);
  }

  /**
   * Its clock (`autoplay`), wound anew where the row comes to rest, so a page a person turned to stands its time too:
   * none in the editor's preview, with reduced motion, or with one stop.
   */
  private wind(): void {
    window.clearTimeout(this.clock);
    this.clock = undefined;
    const seconds = Number(this.config?.autoplay);
    if (!(seconds > 0) || !this.isConnected || this.preview || reducedMotion() || this.stops < 2)
      return;
    if (!this.sightline && typeof IntersectionObserver === 'function') {
      this.sightline = new IntersectionObserver(([entry]) => {
        this.inSight = entry?.isIntersecting ?? true;
      });
      this.sightline.observe(this);
    }
    this.clock = window.setTimeout(this.tick, Math.max(AUTOPLAY_FLOOR, seconds) * 1000);
  }

  /**
   * The clock's turn: on (from the last back to the first, a fade: never a slide back past its pages), unless a
   * person or the page holds it; then it waits on.
   */
  private readonly tick = (): void => {
    const held =
      this.touching ||
      this.over ||
      this.within ||
      !this.inSight ||
      document.hidden ||
      this.jumping ||
      this.heading !== undefined;
    if (!held) {
      this.ticked = true;
      const last = !this.loops && this.stop === this.stops - 1;
      this.turn(last ? 'first' : 'on', !last);
    }
    this.wind();
  };

  /** What holds its clock: the pointer over it (a mouse's: a finger is `touching`), the focus in it. */
  private readonly onHold = (event: Event): void => {
    if (event.type === 'focusin' || event.type === 'focusout')
      this.within = event.type === 'focusin';
    else if ((event as PointerEvent).pointerType === 'mouse')
      this.over = event.type === 'pointerenter';
  };

  /** The row's pages watched, from where it stands: anew as other pages are drawn. */
  private watch(): void {
    this.observer?.disconnect();
    this.ratios.clear();
    const track = this.track;
    if (!track || typeof IntersectionObserver !== 'function') return;
    this.observer = new IntersectionObserver(this.onSight, {
      root: track,
      // as tall as the page in view, a taller page counts whole: how much of it shows is its width's alone
      ...(this.config?.auto_height ? { rootMargin: '0px 0px 100000px' } : {}),
      threshold: [SHOWN, AT_REST],
    });
    for (const page of track.querySelectorAll('.sw-page')) this.observer.observe(page);
  }

  /**
   * With `auto_height`, the pages in view are read as they come into it and as they grow, and the row is as tall as
   * the tallest of them (`--sw-page`). A page whose card has drawn nothing yet says nothing: the row waits where it
   * stands, and moves once.
   */
  private read(): void {
    const pages = this.config?.auto_height ? this.around(0, this.columns - 1) : [];
    const gauged = pages.join();
    if (gauged === this.gauged || typeof ResizeObserver !== 'function') return;
    this.gauged = gauged;
    this.gauge?.disconnect();
    const boxes = pages.flatMap((page) => this.pageOf(page) ?? []);
    this.gauge = new ResizeObserver(() => {
      const tall = Math.max(...boxes.map((box) => box.offsetHeight));
      if (tall > 0) this.style.setProperty('--sw-page', `${tall}px`);
    });
    for (const box of boxes) this.gauge.observe(box);
  }

  /** A finger or a pen on the row: on what is theirs, the row holds still until it lifts (`theirs.ts`). */
  private readonly onPress = (event: PointerEvent): void => {
    const track = event.currentTarget as HTMLElement;
    if (event.pointerType === 'mouse' || !theirs(event.composedPath(), track)) return;
    track.classList.add('is-held');
    const free = (): void => {
      track.classList.remove('is-held');
      window.removeEventListener('pointerup', free);
      window.removeEventListener('pointercancel', free);
    };
    window.addEventListener('pointerup', free);
    window.addEventListener('pointercancel', free);
  };

  /**
   * Whether a finger is on the row, heard without holding up its scroll: it takes the row from a turn's glide, and
   * lifted, the row may have come to rest.
   */
  private readonly touches = {
    handleEvent: (event: TouchEvent): void => {
      this.touching = event.touches.length > 0;
      if (this.touching) this.head(undefined);
      else this.rest();
    },
    passive: true,
  };

  /**
   * A key on its marks or its header's items, or from a page whose control keeps no arrows: the row turns, and the
   * focus goes with it — to the item of the page it came to, or to that page itself, where it would stay behind in one
   * leaving view.
   */
  private readonly onKey = (event: KeyboardEvent): void => {
    const asked = KEYS[event.key];
    if (!asked || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    const group = event.currentTarget as HTMLElement;
    const items = group.matches('.sw-marks, .sw-head');
    if (!items) {
      const path = event.composedPath();
      const own = path.slice(0, path.indexOf(group));
      if (asked === 'first' || asked === 'last') return;
      if (own.some((target) => target instanceof Element && target.matches(KEEPS_KEYS))) return;
    }
    event.preventDefault();
    const rtl = getComputedStyle(this).direction === 'rtl';
    const stop = this.turn(rtl && asked === 'back' ? 'on' : rtl && asked === 'on' ? 'back' : asked);
    void this.updateComplete.then(() =>
      (items
        ? group.querySelector<HTMLElement>(`[data-page="${this.ring[stop]}"]`)
        : this.pageOf(this.at_)
      )?.focus({ preventScroll: true }),
    );
  };

  /* ---------- its cards ---------- */

  /**
   * Its cards into the page: those in view and the next one on each side (round the row with `loop`), and every one
   * while the row reads its height at a width (`measuring`), each built the first time it comes near and told the
   * house as it is now; the rest leave it, the row keeping the height it stood at with them. A card with conditions of
   * its own (`visibility`) is in the page from the first frame, so the row knows whether it is one of its pages; one
   * that hides itself stays, in its page that is no page, to show itself again. The page a slide leaves stays until
   * the row comes to rest (`bridge_`); its header's card stands with them.
   */
  private stand(): void {
    const near = new Set([
      ...(this.measuring ? this.cards.keys() : this.around(-1, this.columns)),
      ...this.cards.flatMap((card, page) => (card['visibility'] ? [page] : [])),
      ...(this.bridge_ ? [this.bridge_.from] : []),
    ]);
    const leaving = this.held.filter(
      (card, page) =>
        card?.element.parentElement === this && !near.has(page) && !card.element.hidden,
    );
    if (leaving.length) this.standTall();
    for (const card of leaving) card?.element.remove();
    const standing = this.cards.flatMap((config, page) =>
      near.has(page) || this.held[page]?.element.hidden
        ? [(this.held[page] ??= this.build(config, `p${page}`))]
        : [],
    );
    if (this.header && this.cards.length)
      standing.push((this.headed ??= this.build(this.header, 'head')));
    for (const built of standing)
      if (built.element.parentElement !== this) {
        built.hass(this.rawHass);
        this.append(built.element);
      }
  }

  /**
   * The row keeps the height it stands at now, its tallest at this width: its pages to come stand in it. Read as it is
   * laid out, not as it is drawn, which the card's entrance scales. Not where it is as tall as the page in view
   * (`auto_height`).
   */
  private standTall(): void {
    const track = this.track;
    if (this.config?.auto_height || !track) return;
    const height = Math.ceil(parseFloat(getComputedStyle(track).height));
    if (!(height > this.tallest)) return;
    this.tallest = height;
    this.style.setProperty('--sw-tallest', `${height}px`);
  }

  /**
   * Every page into the row, built, and its height read with each of them once their cards have drawn what they
   * measure on the faces they draw with (`FontsSettled`: a frame after the faces are ready, and the frame they draw
   * again in); then those far off leave it, the row keeping that height.
   */
  private measure(): void {
    this.measuring = true;
    this.stand();
    const read = (): void => {
      this.measuring = false;
      this.standTall();
      this.stand();
    };
    void Promise.resolve(document.fonts?.ready).then(() =>
      requestAnimationFrame(() => requestAnimationFrame(read)),
    );
  }

  private build(config: LovelaceCardConfig, slot: string): Held {
    const card = hold(config, this.rawHass, this.preview);
    card.element.slot = slot;
    return card;
  }

  /**
   * A card it holds hid or showed itself: heard here and said no further (the card says its own). Its page leaves the
   * row or comes back, the row going on to the next page where its own left; every card hidden, it hides too, as a
   * stack does. Its header's card takes its room with it.
   */
  private readonly onVisibility = (event: Event): void => {
    if (event.target === this) return;
    event.stopPropagation();
    if (!this.sight()) this.requestUpdate();
  };

  /**
   * Which of its cards are hidden, as they say of themselves (as they were built, too: Home Assistant's wrapper reads
   * its conditions before it is in the page, and says nothing of them then): true where that changed.
   */
  private sight(): boolean {
    const hidden = this.cards.flatMap((_, page) => (this.held[page]?.element.hidden ? [page] : []));
    if (hidden.join() === [...this.hidden_].join()) return false;
    this.hidden_ = new Set(hidden);
    selfHide(this, this.cards.length > 0 && hidden.length === this.cards.length);
    const ring = this.ring;
    if (this.hidden_.has(this.at_))
      this.at_ = ring.find((page) => page > this.at_) ?? ring.at(-1) ?? this.at_;
    return true;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener(VISIBILITY_EVENT, this.onVisibility);
    this.addEventListener(ASK_EVENT, this.onAsk);
    for (const type of HOLDS) this.addEventListener(type, this.onHold);
    // back in the page: placed again where it was, and watched from there
    this.placed = false;
    if (this.hasUpdated) this.requestUpdate();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener(VISIBILITY_EVENT, this.onVisibility);
    this.removeEventListener(ASK_EVENT, this.onAsk);
    for (const type of HOLDS) this.removeEventListener(type, this.onHold);
    this.observer?.disconnect();
    this.observer = undefined;
    this.sightline?.disconnect();
    this.sightline = undefined;
    this.gauge?.disconnect();
    this.gauged = '';
    window.clearTimeout(this.clock);
    this.clock = undefined;
    window.clearTimeout(this.settling);
    this.touching = false;
    this.jumping = false;
    this.head(undefined);
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    // another width lays its cards out anew: the row's height is theirs again, read anew where it follows the page
    if (changed.has('width') || changed.has('config')) {
      this.tallest = 0;
      this.style.removeProperty('--sw-tallest');
      this.style.removeProperty('--sw-page');
      this.gauge?.disconnect();
      this.gauged = '';
    }
    // its cards into the page, and again where those just built hide themselves: another page is then the next
    this.stand();
    if (this.sight()) this.stand();
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (changed.has('preview'))
      for (const card of [...this.held, this.headed]) card?.preview(this.preview);
    if (changed.has('config') || changed.has('preview')) this.wind();
    const track = this.track;
    // at a width whose height it has not read, every page stands in the row until it is read with them
    if (!this.tallest && !this.measuring && !this.config?.auto_height && track?.clientWidth)
      this.measure();
    // brought to the page it opens on once the row has a width, and watched from there
    if (!this.placed && track && track.clientWidth > 0) {
      this.placed = true;
      this.rested = undefined;
      this.toPage(this.at_, 'instant');
      this.watch();
    } else if (changed.has('config') || changed.has('hidden_')) this.watch();
    // laid out round another page: the row stands where it stood against the page it is on
    if (this.offset !== undefined && track) {
      const left = this.leftOf(this.at_);
      if (left !== undefined) track.scrollTo({ left: left + this.offset, behavior: 'instant' });
      this.offset = undefined;
    }
    this.read();
  }

  /* ---------- sizes ---------- */

  /** A masonry view's rows: its height, in rows of 50. */
  override getCardSize(): number {
    return this.config ? Math.max(1, Math.ceil(swipeHeight(this.config) / 50)) : 1;
  }

  override getGridOptions(): LovelaceGridOptions {
    return { columns: 12, rows: 'auto', min_columns: 6 };
  }

  /* ---------- render ---------- */

  /**
   * The page marks: a bar a stop, the one it is on lit; or (`indicators`) each page's icon, its name under it where
   * asked, lit while the page is in view, its name what a reader hears and what stands under the pointer. Where the
   * width holds fewer of them than there are — a target each, a name's least share — the counter stands in.
   */
  private renderMarks(): TemplateResult | typeof nothing {
    const config = this.config as SwipeCardConfig;
    const stops = this.stops;
    if (!swipeMarks(config, stops)) return nothing;
    const hass = this.hass;
    const stop = this.stop;
    const label = s(hass, 'pages');
    const kind = marksOf(config);
    const labels = kind === 'labels';
    const ring = this.ring;
    const count = kind === 'dots' ? stops : ring.length;
    // the row: the column's width (a name stays in it), and on the surface what a target reaches into its padding
    const room = this.plain ? this.width : this.contentWidth + (labels ? 0 : 2 * REACH);
    if (count * (labels ? NAMED : TARGET) <= room) {
      const inView = this.around(0, this.columns - 1);
      return html`<div
        class="sw-marks ${labels ? 'sw-marks--labels' : ''}"
        role="group"
        aria-label=${label}
        @keydown=${this.onKey}
      >
        ${Array.from({ length: count }, (_, place) => {
          const page = ring[place] ?? this.at_;
          const said = kind === 'dots' ? undefined : this.wordsOf(page);
          const on = said ? inView.includes(page) : place === stop;
          return html`<button
            class="sw-mark ${on ? 'is-on' : ''} ${said?.glyph ? 'sw-mark--icon' : ''}"
            ?data-control=${!labels}
            ?data-target=${labels}
            data-page=${page}
            tabindex=${page === ring[stop] ? 0 : -1}
            aria-label=${said?.name ?? s(hass, 'page', { n: place + 1, count })}
            title=${said?.name ?? nothing}
            aria-current=${on ? 'true' : nothing}
            @click=${() => this.show(page)}
          >
            ${said?.glyph ? icon(said.glyph) : nothing}${
              labels
                ? html`<span class="sw-mark__name" data-name>${said?.name ?? place + 1}</span>`
                : nothing
            }
          </button>`;
        })}
      </div>`;
    }
    const loops = this.loops;
    return html`<div
      class="sw-marks ${labels ? 'sw-marks--labels' : ''}"
      role="group"
      aria-label=${label}
      @keydown=${this.onKey}
    >
      <button
        class="sw-turn"
        data-control
        aria-label=${s(hass, 'previous')}
        ?disabled=${!loops && stop === 0}
        @click=${() => this.turn('back')}
      >
        ${glyph('chevronLeft')}
      </button>
      <span class="sw-count" aria-hidden="true"
        >${s(hass, 'counter', { n: stop + 1, count: stops })}</span
      >
      <button
        class="sw-turn"
        data-control
        aria-label=${s(hass, 'next')}
        ?disabled=${!loops && stop === stops - 1}
        @click=${() => this.turn('on')}
      >
        ${glyph('chevron')}
      </button>
    </div>`;
  }

  /**
   * Its header where it stands (`position`, #291): the card of the person's it holds there (none while that card hides
   * itself), or its pages that show, a chip or a round each — its icon alone, or with its name (`header_names`): beside
   * it in a chip, under it in a round; a page with no icon its name, or its number in its round — each a button to its
   * page, those in view marked (the chip the Chips card's tab pill, the round lit with its ring), only the item of the
   * page it is on a stop of the Tab key (the arrows go along them). As many a line as hold (`swipeHeld`), the lines
   * balanced: the chips fill theirs, the rounds stand from edge to edge.
   */
  private renderHead(
    config: SwipeCardConfig,
    position: SwipeHeaderPosition,
  ): TemplateResult | typeof nothing {
    const where = `sw-head sw-head--${position}`;
    if ((config.header_position === 'bottom' ? 'bottom' : 'top') !== position) return nothing;
    const headed = this.headed;
    if (this.header)
      return headed && !headed.element.hidden
        ? html`<div class="${where} sw-head--card"><slot name="head"></slot></div>`
        : nothing;
    const kind = drawnHead(config);
    const ring = this.ring;
    if (!kind || ring.length < 2) return nothing;
    const hass = this.hass;
    const named = config.header_names === true;
    const inView = this.around(0, this.columns - 1);
    const current = ring[this.stop];
    const lines = Math.ceil(
      ring.length / swipeHeld(config, this.plain ? this.width : this.contentWidth),
    );
    const per = Math.ceil(ring.length / lines);
    const items = ring.map((page, place) => {
      const said = this.wordsOf(page);
      return {
        page,
        name: said.name ?? s(hass, 'page', { n: place + 1, count: ring.length }),
        glyph: said.glyph,
        number: place + 1,
        on: inView.includes(page),
      };
    });
    const press = (page: number) => () => this.show(page);
    if (kind === 'chips') {
      const grid = optionGrid(items.length, per);
      // with their names: where the widest does not stand beside its icon in a chip, the icons give way (`chipRow`)
      const cell = ((this.plain ? this.width : this.contentWidth) - (per - 1) * 8) / per;
      const icons =
        !named ||
        items.every(
          ({ name, glyph: shown }) =>
            !shown || this.ruler.width(CHIP_WORDS, name) + CHIP_SIDES <= cell,
        );
      return html`<div
        class="${where} fv-chips fv-chips--fill sw-chips ${config.color ? '' : 'is-ink'}"
        role="group"
        aria-label=${s(hass, 'pages')}
        style="grid-template-columns:repeat(${grid.tracks}, minmax(0, 1fr))"
        @keydown=${this.onKey}
      >
        ${items.map(({ page, name, glyph: shown, on }, index) => {
          const said = named || !shown;
          return html`<button
            class="fv-chip ${on ? 'is-active' : ''}"
            data-target
            data-page=${page}
            style=${grid.spans[index] === 1 ? nothing : `grid-column:span ${grid.spans[index]}`}
            tabindex=${page === current ? 0 : -1}
            aria-current=${on ? 'true' : nothing}
            aria-label=${said ? nothing : name}
            title=${said ? nothing : name}
            @click=${press(page)}
          >
            <span class="fv-chip__pill" data-control
              >${shown && icons ? icon(shown) : nothing}${
                said ? html`<span class="fv-chip__name" data-name>${name}</span>` : nothing
              }</span
            >
          </button>`;
        })}
      </div>`;
    }
    return html`<div
      class="${where} sw-rounds ${named ? 'is-named' : ''}"
      role="group"
      aria-label=${s(hass, 'pages')}
      style="grid-template-columns:repeat(${per}, ${named ? 'minmax(0, 1fr)' : `${TARGET}px`})"
      @keydown=${this.onKey}
    >
      ${items.map(
        ({ page, name, glyph: shown, number, on }) =>
          html`<button
            class="sw-round ${on ? 'is-on' : ''}"
            data-target
            data-page=${page}
            tabindex=${page === current ? 0 : -1}
            aria-current=${on ? 'true' : nothing}
            aria-label=${name}
            title=${name}
            @click=${press(page)}
          >
            <span class="lt-bulb fv-ico fv-ico--${on ? 'accent' : 'neutral'} ${on ? 'is-on' : ''}"
              >${shown ? icon(shown) : html`<span class="sw-round__n">${number}</span>`}</span
            >${
              named
                ? html`<span class="sw-round__name" data-name aria-hidden="true">${name}</span>`
                : nothing
            }
          </button>`,
      )}
    </div>`;
  }

  /**
   * The row of pages, each a group a reader hears ("Page 2 of 4"), in its place (`placeOf`), those out of view inert;
   * the marks under it, its header over it or under the marks, and what a reader hears where a turn came to.
   */
  private renderRow(config: SwipeCardConfig): TemplateResult {
    const hass = this.hass;
    const ring = this.ring;
    const inView = new Set(this.around(0, this.columns - 1));
    return html`${this.renderHead(config, 'top')}
      <div
        class="sw-track ${config.auto_height ? 'is-auto' : ''}"
        data-scroll-row
        data-grow
        style="--sw-columns:${this.columns};--sw-gap:${swipeGap(config)}px"
        @pointerdown=${this.onPress}
        @touchstart=${this.touches}
        @touchend=${this.touches}
        @touchcancel=${this.touches}
        @keydown=${this.onKey}
      >
        ${this.cards.map((_, page) => {
          const place = ring.indexOf(page);
          return html`<div
            class="sw-page"
            data-page=${page}
            role="group"
            tabindex="-1"
            aria-label=${s(hass, 'page', { n: place + 1, count: ring.length })}
            style="order:${place < 0 ? 0 : this.placeOf(page)}"
            ?hidden=${place < 0}
            ?inert=${!inView.has(page)}
          >
            <slot name="p${page}"></slot>
          </div>`;
        })}
      </div>
      ${this.renderMarks()}${this.renderHead(config, 'bottom')}
      <p class="fv-sr" aria-live="polite">${this.said_}</p>`;
  }

  protected renderCard(): TemplateResult | typeof nothing {
    const config = this.config;
    if (!config) return nothing;
    const empty = !this.cards.length;
    const body = empty
      ? html`<p class="fv-empty sw-empty">${s(this.hass, 'empty')}</p>`
      : this.renderRow(config);
    return this.plain
      ? html`<div class="sw-plain" data-card>${body}</div>`
      : html`<article class="fv-card sw-card ${empty ? 'is-empty' : ''}" data-card>
          ${body}
        </article>`;
  }
}
