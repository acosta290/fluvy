import { strings } from '@fluvy/core';
import { icon, unitSpan } from '@fluvy/ui';
import { css, html, nothing, type TemplateResult } from 'lit';
import { statesUnder } from '../shared/parts.js';
import { figureWidth, giving, type GivingStat } from '../shared/readouts.js';
import { quickLine, type QuickHost } from './quick-actions.js';
import { listedReadouts, roomReadings, USUAL, writtenReading, type Stat } from './room-card.js';
import { readoutOf, type StripHost } from './strip.js';

/*
 * The Room card's square (1.28, #343, after @zoic21's mockup), in a chunk of its own: the room's name at its top, its
 * picture or its icon's circle at its end, its first readout large under the name, then its quick actions on a line of
 * their own under a hairline: a grid of rooms, two a row on a phone, four a row in a desktop's section. Fetched by the
 * first room asked for it, which draws its first frame once it is here; a room that asks for none never pays for it.
 */

const s = strings('room');

/** What the square reads of its room besides the strip's: its quick actions, its picture, its circle, whether it is empty. */
export interface SquareHost extends StripHost {
  readonly quick: () => QuickHost;
  /** The room's picture, cross-faded in once decoded; nothing where it has none. */
  readonly picture: () => TemplateResult | typeof nothing;
  /** The room's icon in its 44 circle, lit while anything of it is on, a button of its own where it answers of its own. */
  readonly circle: () => TemplateResult;
  readonly empty: () => boolean;
}

/** The top: the name's 20, 12, and the reading's line, 44: as tall as the picture beside them both may be. */
const TOP = 76;
/** The least corner beside the name and the reading: the icon's circle, and a picture no smaller. */
const CORNER = 44;
/** A picture beside the name alone, over the reading's line: the name's 20 and the 12 under it. */
const NAMED = 32;
/** Between the words and what stands at their end. */
const GAP = 12;
/** What the second readout adds to its figure: the 12 before it, its glyph's 16 and the 4 after it. */
const SECOND = 32;

/** What the reading gives way through, in order, as a row of readouts does: its size (40, then 24), then its unit. */
const FIGURES = [
  { size: 'l', short: false },
  { size: 'm', short: false },
  { size: 'm', short: true },
] as const;
type Figure = (typeof FIGURES)[number];

/** The square's sheet: its top, its reading, its corner, its hairline and its quick actions' line. */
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
 * The square (`variant: square`): the room's name at its top; its first readout under it, large; at their end its
 * picture (shown whole, or filling its corner: `picture_fit`) or, without one, its icon's circle (`show_icon: never`:
 * nothing); then a hairline (`show_divider`) and its quick actions on a line of their own (`quick_align`). The card is
 * the room's button, its rounds and its circle buttons of their own. Its height is its config's: the top is 76 whatever
 * it holds, a room that reads nothing keeping its reading's place, "—" out of reach.
 *
 * Its reading is the first of what its readouts say (`readouts`, else its temperature), its second the next. What does
 * not hold gives way in order, measured, never by a width, so every square of one width stands alike. The reading takes
 * the largest form the card holds — 40, then 24, then its short unit ("21.4°") — laid out for what its kind usually
 * reads as much as for what it reads (a dash, a single digit never move it), and never gives way to the corner. The
 * name is never squeezed either: the corner is as large as the name and the reading leave it beside them both, up to
 * the top's 76; where that is less than a circle, a picture stands beside the name alone, 32, over the reading's line;
 * where even that would squeeze the name, the corner leaves. The second readout (`show_second_readout`) leaves before
 * anything else gives way.
 */
export function drawn(host: SquareHost): TemplateResult {
  const { hass, config, ruler, width, name } = host;
  wear(host.root);
  const [first, second] = (listedReadouts(config) ?? roomReadings(config))
    .slice(0, 2)
    .map((entry) => readoutOf(host, entry));
  // a room that reads nothing keeps a temperature's room, as its neighbours read
  const usual = first ? first.usual : giving(writtenReading(hass, 'temperature', USUAL));
  const wide = ({ size, short }: Figure): number =>
    Math.max(
      first ? figureWidth(ruler, first, size, short) : 0,
      usual ? figureWidth(ruler, usual, size, short) : 0,
    );
  const figure = FIGURES.find((form) => wide(form) <= width) ?? FIGURES[2];
  const shows = config?.show_icon !== 'never';
  const picture = shows ? host.picture() : nothing;
  const pictured = picture !== nothing;
  // the corner beside the name and the reading, as large as they leave it (the circle its 44); else a picture beside
  // the name alone; else none
  const named = ruler.width('fv-card__title', name);
  const beside = onGrid(Math.min(width - wide(figure), width - named) - GAP);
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
  const cover = host.cover();
  return html`<article
    class="fv-card am-card rm-square ${cover === nothing ? '' : 'fv-tile--tap'}"
    data-card
  >
    <div class="rm-square__top">
      <h3
        class="fv-card__title"
        data-name
        style=${corner ? `margin-inline-end:${corner + GAP}px` : nothing}
      >
        ${name}
      </h3>
      ${
        host.empty()
          ? none(host, room)
          : reading(host, figure, first, config?.show_second_readout ? second : undefined, room)
      }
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
    </div>
    ${
      config?.show_quick_actions === false
        ? nothing
        : html`<div
            class="rm-square__quick ${statesUnder(config) ? 'rm-square__quick--under' : ''} ${
              config?.show_divider === false ? '' : 'rm-square__quick--divider'
            }"
          >
            ${quickLine(host.quick(), width)}
          </div>`
    }
    ${cover}
  </article>`;
}

/**
 * The reading in its form (none: its place kept, as tall), its words read out; the second readout after it where
 * asked, whole or in its short form where that holds in the `room` the reading's line leaves — else it leaves.
 */
function reading(
  { ruler }: SquareHost,
  figure: Figure,
  first: Stat | undefined,
  second: Stat | undefined,
  room: number,
): TemplateResult {
  const { value, unit = '', tight } = first ? written(first, figure.short) : { value: '' };
  const left = room - (first ? figureWidth(ruler, first, figure.size, figure.short) : 0) - SECOND;
  const short =
    second && [false, true].find((form) => figureWidth(ruler, second, 'xs', form) <= left);
  const said = second && short !== undefined ? written(second, short) : undefined;
  return html`<div class="fv-readout fv-readout--${figure.size} rm-square__reading">
    <p class="fv-readout__value">
      ${first ? html`<span class="fv-sr">${first.label}</span>` : nothing}<span>${value}</span>${unit ? unitSpan(unit, tight) : nothing}${
        second && said
          ? html`<span class="rm-square__second"
              >${icon(second.glyph)}<span class="fv-sr">${second.label}</span
              ><span>${said.value}</span
              >${said.unit ? unitSpan(said.unit, said.tight) : nothing}</span
            >`
          : nothing
      }
    </p>
  </div>`;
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
