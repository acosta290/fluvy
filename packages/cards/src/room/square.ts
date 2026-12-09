import { strings } from '@fluvy/core';
import { addGlyphs, icon, unitSpan } from '@fluvy/ui';
import { ROOM_GLYPHS, ROOM_ICONS } from '@fluvy/ui/glyph-sets/rooms';
import { css, html, nothing, type TemplateResult } from 'lit';
import type { TextRuler } from '../shared/fit.js';
import { statesUnder } from '../shared/parts.js';
import { figureWidth, giving, type GivingStat } from '../shared/readouts.js';
import { quickLine, type QuickHost } from './quick-actions.js';
import { listedReadouts, roomReadings, USUAL, writtenReading, type Stat } from './room-card.js';
import { readoutOf, type StripHost } from './strip.js';

/*
 * The Room card's square (1.28, #343, after @zoic21's mockup), in a chunk of its own: a room for a grid of rooms, two a
 * row on a phone, four a row in a desktop's section — its name, its picture or its icon, its first readout, then its
 * quick actions on a line of their own under a hairline, in one of two looks (`square_style`): the reporter's, its
 * picture at the top's end and its reading large under its name (`picture`), or the house's own, the room's icon in its
 * circle and the card lit while anything of the room is on, as a tile (`icon`). Fetched by the first room asked for
 * it, which draws its first frame once it is here; a room that asks for none never pays for it.
 */

// the rooms' own glyphs (`fluvy:bedroom`), which the icon look draws an area's room by
addGlyphs(ROOM_GLYPHS);

const s = strings('room');

/** What the square reads of its room besides the strip's: its quick actions, its picture, its circle, its state. */
export interface SquareHost extends StripHost {
  readonly quick: () => QuickHost;
  /** Whether the room has a picture (its own, else its area's), and the picture, cross-faded in once decoded. */
  readonly pictured: boolean;
  readonly picture: () => TemplateResult | typeof nothing;
  /** Whether anything of the room is on (its count's rule). */
  readonly lit: () => boolean;
  /**
   * The room's icon (or `icon`) in its 44 circle (the head's smaller 40 where asked), lit while anything of it is on, a
   * button of its own where it answers of its own.
   */
  readonly circle: (icon?: string, small?: boolean) => TemplateResult;
  readonly empty: () => boolean;
}

/** The top: the name's 20, 12, and the reading's line, 44: as tall as the picture beside them both may be. */
const TOP = 76;
/** The least corner beside the name and the reading: the icon's circle, and a picture no smaller. */
const CORNER = 44;
/** The head's smaller circle, where its 44 would leave the reading no room. */
const SMALL = 40;
/** A picture beside the name alone, over the reading's line: the name's 20 and the 12 under it. */
const NAMED = 32;
/** Between the words and what stands at their end; what the icon look's reading may come to beside its circle. */
const GAP = 12;
const NEAR = 8;
/** What the second readout adds to its figure: the 12 before it, its glyph's 16 and the 4 after it. */
const SECOND = 32;

/**
 * What the reading gives way through, in order, as a row of readouts does: its size (40, then 24), then its unit, then
 * the smaller readouts' sizes (20, 16) in their short form; where not even the last holds, the reading leaves.
 */
const FIGURES = [
  { size: 'l', short: false },
  { size: 'm', short: false },
  { size: 'm', short: true },
  { size: 's', short: true },
  { size: 'xs', short: true },
] as const;
type Figure = (typeof FIGURES)[number];
/** Beside a circle the reading keeps to its own sizes (40, 24): the smaller ones are for a line it has alone. */
const BESIDE = FIGURES.slice(0, 3);

/** The square's sheet: its two tops, its reading, its corner, its hairline and its quick actions' line. */
const SHEET = css`
  /* the top: the name, the reading 12 under it, the corner at their end; as tall whatever it holds */
  .rm-square__top {
    position: relative;
    height: 76px;
  }
  /* the reading on its 44 line whatever its size; the second readout after it on its baseline, in the secondary ink,
     its glyph on its words' middle */
  .rm-square__reading {
    margin-top: 12px;
  }
  .rm-square__reading > .fv-readout__value {
    height: 44px;
    margin: 0;
    line-height: 44px;
    white-space: nowrap;
  }
  .rm-square__second {
    display: flex;
    align-items: baseline;
    margin-left: 12px;
    font-size: 16px;
    line-height: 20px;
    letter-spacing: -0.01em;
    color: var(--fluvy-text-secondary);
  }
  .rm-square__second > :is(svg, .fv-haicon) {
    flex: none;
    align-self: center;
    width: 16px;
    height: 16px;
    margin-right: 4px;
    --fv-haicon-box: 16px;
  }
  /* its figure set as an extra-small readout's, as it is measured (\`figureWidth\`) */
  .rm-square__second > .fv-unit {
    font-size: 12px;
  }
  .rm-square__second > .fv-unit:not(.fv-unit--tight) {
    margin-left: 3px;
  }
  /* a room with nothing in it says so where its reading would be, in the empty ink: on two lines where one would not
     hold the words, as tall */
  .rm-square__none {
    display: flex;
    align-items: center;
    height: 44px;
    margin: 12px 0 0;
    line-height: 20px;
    text-wrap: balance;
  }
  /* the corner, at the top's end: the picture shown whole on the card (an illustration), or filling a tile at a
     control's radius (a photo, \`picture_fit: cover\`); or the icon's circle */
  .rm-square__corner {
    position: absolute;
    top: 0;
    right: 0;
  }
  .rm-square__corner > .fv-plate__img {
    object-fit: contain;
  }
  /* the picture's cross-fade kept inside its corner, under the card's button: a press on it opens the room */
  .rm-square__corner:has(> .fv-plate__img) {
    isolation: isolate;
  }
  .rm-square__corner--cover {
    overflow: hidden;
    border-radius: var(--fluvy-radius-control);
    background: var(--fluvy-page-alt);
  }
  .rm-square__corner--cover > .fv-plate__img {
    object-fit: cover;
  }
  /* the icon look (\`square_style: icon\`): the room's circle at the start of its first line and its reading at the
     line's end, as a head's circle and what trails it, 8 apart at the nearest; its name 12 under them and its second
     readout at that line's end. Lit, the card is a lit tile (\`.fv-card.is-lit\`: its tone's fill, hairline and ink,
     its circle and its rounds discs of the card's fill), the hairline and the second readout in its ink */
  .rm-square__line {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    height: 44px;
  }
  .rm-square__line > :is(.rm-square__reading, .rm-square__none) {
    margin: 0;
  }
  .rm-square__line > .rm-square__none {
    text-align: end;
  }
  .rm-square__named {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    height: 20px;
    margin-top: 12px;
  }
  .rm-square__named > .fv-card__title {
    min-width: 0;
  }
  .rm-square.is-lit .rm-square__second {
    color: color-mix(in srgb, var(--tone-on) 80%, transparent);
  }
  .rm-square.is-lit .rm-square__quick--divider::before {
    background: var(--fluvy-edge, var(--tone-border));
  }
  /* the quick actions 16 under a hairline 16 under the top, at their line's top (64 with their states under their
     glyphs); a press on a round, or on the circle, is theirs, raised over the card's own button, and the card does
     not give under it */
  .rm-square__quick {
    position: relative;
    display: flex;
    align-items: flex-start;
    height: 44px;
    margin-top: 32px;
  }
  .rm-square__quick--under {
    height: 64px;
  }
  .rm-square__quick--divider::before {
    position: absolute;
    top: -16px;
    right: 0;
    left: 0;
    height: 1px;
    content: '';
    background: var(--fluvy-border);
  }
  .rm-square :is(.lt-bulb, .fv-ico--tap) {
    z-index: 1;
  }
  .rm-square .fv-ico--tap {
    position: relative;
  }
  .rm-square:has(:is(.lt-bulb, .fv-ico--tap):active) {
    scale: none;
  }
`;

/** The square's sheet on the card's root, after its own, once. */
function wear(root: Node): void {
  const sheet = SHEET.styleSheet;
  if (root instanceof ShadowRoot && sheet && !root.adoptedStyleSheets.includes(sheet))
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
}

/** A figure as a form writes it: whole, or in its short form where it has one. */
const written = (stat: GivingStat, short: boolean) => (short && stat.short) || stat;

/** A length on the 4 grid, the top's at the most. */
const onGrid = (room: number): number => Math.min(TOP, Math.floor(room / 4) * 4);

/**
 * What the square reads and how wide its reading's forms are: its first readout and its second (where asked); what
 * its kind usually reads, in a form (a dash, a single digit never move it; a room that reads nothing keeps a
 * temperature's room, as its neighbours read; a sensor of no usual figure, what it reads); what it reads now; and the
 * wider of the two.
 */
interface Reading {
  readonly first: Stat | undefined;
  readonly second: Stat | undefined;
  readonly usual: (form: Figure) => number;
  readonly now: (form: Figure) => number;
  readonly wide: (form: Figure) => number;
}

/**
 * The square (`variant: square`), in its look (`square_style`: `picture` where the room has a picture, else `icon`):
 * its top, then a hairline (`show_divider`) and its quick actions on a line of their own (`quick_align`). The card is
 * the room's button, its rounds and its circle buttons of their own. Its height is its config's, the same in either
 * look: the top is 76 whatever it holds, a room that reads nothing keeping its reading's place, "—" out of reach.
 * Its reading is the first of what its readouts say (`readouts`, else its temperature), its second the next. What does
 * not hold gives way in order, measured, never by a width, so every square of one width stands alike; the second
 * readout (`show_second_readout`) leaves before anything else gives way.
 */
export function drawn(host: SquareHost): TemplateResult {
  const { hass, config, ruler } = host;
  wear(host.root);
  // what the room gives of what its readouts say, in their order (a word it cannot give, as a temperature it reads
  // none of, is left out, as on a strip): the first large, the second small
  const [first, second] = (listedReadouts(config) ?? roomReadings(config))
    .flatMap((entry) => readoutOf(host, entry) ?? [])
    .slice(0, 2);
  const kind = first ? first.usual : giving(writtenReading(hass, 'temperature', USUAL), hass);
  const now = ({ size, short }: Figure): number =>
    first ? figureWidth(ruler, first, size, short) : 0;
  const usual = (form: Figure): number =>
    kind ? figureWidth(ruler, kind, form.size, form.short) : now(form);
  const read: Reading = {
    first,
    second: config?.show_second_readout ? second : undefined,
    usual,
    now,
    wide: (form) => Math.max(now(form), usual(form)),
  };
  const iconic = (config?.square_style ?? (host.pictured ? 'picture' : 'icon')) === 'icon';
  const lit = iconic && host.lit();
  const cover = host.cover();
  return html`<article
    class="fv-card am-card rm-square ${lit ? 'is-lit fv-tone--accent' : ''} ${
      cover === nothing ? '' : 'fv-tile--tap'
    }"
    data-card
  >
    ${iconic ? iconTop(host, read) : pictureTop(host, read)}
    ${config?.show_quick_actions === false ? nothing : quick(host)} ${cover}
  </article>`;
}

/**
 * The quick actions' line under its hairline (`show_divider`), in either look. A room with no round to draw (nothing
 * of what its list names, no lights, no blinds) keeps the line's room, so its neighbours in a grid stay level, and
 * draws no hairline over it: its top keeps its place too, its name and its reading on its neighbours' lines.
 */
function quick(host: SquareHost): TemplateResult {
  const { config } = host;
  const rounds = quickLine(host.quick(), host.width);
  const divided = rounds !== nothing && config?.show_divider !== false;
  return html`<div
    class="rm-square__quick ${statesUnder(config) ? 'rm-square__quick--under' : ''} ${
      divided ? 'rm-square__quick--divider' : ''
    }"
  >
    ${rounds}
  </div>`;
}

/**
 * The reporter's top (`square_style: picture`): the room's name at its start; its reading under it, large; at their
 * end its picture (shown whole, or filling its corner: `picture_fit`) or, without one, its icon's circle (`show_icon:
 * never`: nothing). The reading takes the largest form the card holds — 40, then 24, then its short unit ("21.4°"),
 * then 20 and 16, and where none holds it leaves (a quarter of a phone's section) — and never gives way to the
 * corner. The name is never squeezed either: the corner is as large as the name and the reading leave it beside them
 * both, up to the top's 76; where that is less than a circle, a picture stands beside the name alone, 32, over the
 * reading's line; where even that would squeeze the name, the corner leaves.
 */
function pictureTop(host: SquareHost, { first, second, wide }: Reading): TemplateResult {
  const { config, ruler, width, name } = host;
  const figure = FIGURES.find((form) => wide(form) <= width);
  const shows = config?.show_icon !== 'never';
  const picture = shows ? host.picture() : nothing;
  const pictured = picture !== nothing;
  // the corner beside the name and the reading, as large as they leave it (the circle its 44); else a picture beside
  // the name alone; else none
  const named = ruler.width('fv-card__title', name);
  const beside = onGrid(Math.min(width - (figure ? wide(figure) : 0), width - named) - GAP);
  const corner = !shows
    ? 0
    : beside >= CORNER
      ? pictured
        ? beside
        : CORNER
      : pictured && named + GAP + NAMED <= width
        ? NAMED
        : 0;
  // what the reading's line leaves it: the corner where it reaches into that line
  const room = width - (corner > NAMED ? corner + GAP : 0);
  const left = room - (first && figure ? figureWidth(ruler, first, figure.size, figure.short) : 0);
  return html`<div class="rm-square__top">
    <h3
      class="fv-card__title"
      data-name
      style=${corner ? `margin-inline-end:${corner + GAP}px` : nothing}
    >
      ${name}
    </h3>
    ${host.empty() ? none(host, room) : reading(figure, first, secondIn(ruler, second, left))}
    ${
      corner
        ? html`<div
            class="rm-square__corner ${
              pictured && config?.picture_fit === 'cover' ? 'rm-square__corner--cover' : ''
            }"
            style="width:${corner}px;height:${corner}px"
          >
            ${pictured ? picture : host.circle()}
          </div>`
        : nothing
    }
  </div>`;
}

/**
 * The house's top (`square_style: icon`), a room as its other cards draw one: the room's icon in its circle at the
 * start of its first line — Fluvy's drawing of that kind of room where its area's icon names one (`ROOM_ICONS`: a
 * sofa, a bed, a pot on the boil), its own `icon` first — lit while anything of it is on, and its reading at that
 * line's end, as what trails a head; its name under them, 12 lower, and its second readout at that line's end. The
 * reading takes the largest form that holds beside the circle — 40, then 24, then its short unit — then beside the
 * head's smaller circle (40), and where not even that holds the circle gives way and the reading has the line in the
 * largest form it holds, down to 16, as a head's circle does; where none holds, it leaves. It is laid out for what
 * its kind usually reads, 12 clear of the circle, what it reads now coming as near as 8 (Inter's figures differ by a
 * few pixels round their point), so every square of a width stands alike. The name has its whole line, its ellipsis
 * only where the card is narrower than it.
 */
function iconTop(host: SquareHost, { first, second, usual, now, wide }: Reading): TemplateResult {
  const { config, ruler, width, name, glyph } = host;
  const beside = (form: Figure, room: number): boolean =>
    usual(form) <= room - GAP && now(form) <= room - NEAR;
  let circle = 0;
  let figure: Figure | undefined;
  for (const size of config?.show_icon === 'never' ? [] : [CORNER, SMALL]) {
    figure = BESIDE.find((form) => beside(form, width - size));
    if (figure) {
      circle = size;
      break;
    }
  }
  figure ??= FIGURES.find((form) => wide(form) <= width);
  const room = width - (circle ? circle + GAP : 0);
  return html`<div class="rm-square__top">
    <div class="rm-square__line">
      ${circle ? host.circle(config?.icon ? glyph : (ROOM_ICONS[glyph] ?? glyph), circle === SMALL) : nothing}
      ${host.empty() ? none(host, room) : reading(figure, first)}
    </div>
    <div class="rm-square__named">
      <h3 class="fv-card__title" data-name>${name}</h3>
      ${secondIn(ruler, second, width - ruler.width('fv-card__title', name))}
    </div>
  </div>`;
}

/**
 * The reading in its form (none: its place kept, as tall), its words read out; what stands after it on its baseline.
 * Where no form holds, its place is kept and the reading is read out whole, never drawn past the card.
 */
function reading(
  figure: Figure | undefined,
  first: Stat | undefined,
  after: TemplateResult | typeof nothing = nothing,
): TemplateResult {
  const said = (words: string) => html`<span class="fv-sr">${words}</span>`;
  if (!figure)
    return html`<div class="fv-readout rm-square__reading">
      <p class="fv-readout__value">
        ${first ? said(`${first.label}, ${first.value} ${first.unit ?? ''}`) : nothing}
      </p>
    </div>`;
  const { value, unit = '', tight } = first ? written(first, figure.short) : { value: '' };
  const units = unit ? unitSpan(unit, tight) : nothing;
  return html`<div class="fv-readout fv-readout--${figure.size} rm-square__reading">
    <p class="fv-readout__value">
      ${first ? said(first.label) : nothing}<span>${value}</span>${units}${after}
    </p>
  </div>`;
}

/**
 * The second readout, small, in the `room` a line leaves it (its glyph, its 4 and the 12 before it counted): whole,
 * else in its short form, else none — it leaves before anything else gives way.
 */
function secondIn(
  ruler: TextRuler,
  second: Stat | undefined,
  room: number,
): TemplateResult | typeof nothing {
  const short =
    second && [false, true].find((form) => figureWidth(ruler, second, 'xs', form) <= room - SECOND);
  if (!second || short === undefined) return nothing;
  const said = written(second, short);
  return html`<span class="rm-square__second"
    >${icon(second.glyph)}<span class="fv-sr">${second.label}</span
    ><span>${said.value}</span>${said.unit ? unitSpan(said.unit, said.tight) : nothing}</span
  >`;
}

/**
 * A room with nothing in it says so where its reading would be, where the words hold in two lines of `room` (what
 * wrapping by words loses kept); else nothing.
 */
function none({ hass, ruler }: SquareHost, room: number): TemplateResult {
  const words = s(hass, 'nothing');
  return html`<p class="fv-empty rm-square__none">
    ${ruler.width('fv-empty rm-square__none', words) <= room * 1.8 ? words : nothing}
  </p>`;
}
