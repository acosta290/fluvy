import {
  addEnglish,
  formatNumber,
  isEntityId,
  localize,
  relativeTime,
  shownIn,
  stateText,
  valueParts,
  type ActionConfig,
  type EntityView,
  type HomeAssistant,
} from '@fluvy/core';
import { clickOwn, holdKey, icon, preventMenu, pressOwn, type IconRef, type Tone } from '@fluvy/ui';
import { css, html, nothing, type TemplateResult } from 'lit';
import words from '@fluvy/core/locales/en/readings.json';
import {
  STATUS_TONES,
  valuesOf,
  type EntityRowConfig,
  type Pasted,
} from '../entities/entities-card.js';
import type { Press, RowsHost } from './base.js';
import { inkOf } from './colour-word.js';
import { byState } from './config.js';
import { isWorking, switchable } from './counted.js';
import { iconOf, toneFor } from './domain.js';
import { spanText, withUnit } from './duration.js';
import type { TextRuler } from './fit.js';
import { holds, type ShowWhen } from './lists.js';
import { pretty } from './mode-words.js';
import { readoutName } from './readouts.js';
import { NAME_MIN } from './row-end.js';
import { changedAt } from './since.js';
import { asText, iconRefOf, isTemplate, type TemplateTexts } from './templates.js';
import { thresholdsOf, type ThresholdItem } from './thresholds.js';
import { Ticker, type TickerHost } from './ticker.js';

/*
 * Readings beside what a card already says (1.28), in a chunk of their own, fetched by the first card whose config
 * asks for one: a list row's values after its own (#302, #340: an Entities row's radiator, its humidity, a solar
 * figure), a heading's badges (#314: each entity's icon and state), a person's line under their state (#303: how long
 * they have been home, the drive home). One reading is one rule wherever it is drawn: an entity's state or one of its
 * attributes, a template's answer or words of the person's own; said in words, as an icon, or both; in the colour its
 * state, its thresholds or its config give it; shown while its condition holds. A card that asks for none never pays
 * for it, and draws as it always did.
 */

// the words the readings say, in this chunk: a card that asks for one waits for it before its first frame
addEnglish(words);

/** How a reading is said: by itself (`auto`: the icon its state names, else its words), in words, as an icon, or both. */
export type ReadingDisplay = 'auto' | 'text' | 'icon' | 'both';

/** A reading as a config writes it: a row's value, a heading's badge, an entry of a person's line. */
export interface ReadingConfig {
  /** Whose reading it is: the row's own entity (a badge's), else the one named. */
  readonly entity?: string;
  /** One of the entity's attributes in place of its state (`hvac_action`, `battery_level`). */
  readonly attribute?: string;
  /**
   * Words of the person's own, an entity whose state it says, a template (`template` reads as one), or `duration`:
   * how long its entity has been as it is.
   */
  readonly value?: string | number;
  /** What it is called: over it where names show, and to a reader. Its measure's word, else its sensor's name. */
  readonly name?: string;
  /** Its icon: an id (`mdi:water`), a Fluvy glyph, or a template whose answer names one (#346). */
  readonly icon?: string;
  /** Its figure's unit, in place of the entity's (as written: never converted). */
  readonly unit?: string;
  /** Its figure's decimals (multiple-entity-row's `format: precisionN` reads as them); the entity's own else. */
  readonly decimals?: number | string;
  readonly state_display?: ReadingDisplay;
  /** A state's icon, by the state (or the attribute's value) as Home Assistant writes it. */
  readonly state_icons?: Readonly<Record<string, string>>;
  /** A state's colour: a tone's name, a colour, or `none`. */
  readonly state_colors?: Readonly<Record<string, string>>;
  /** Its colour: a tone's name, a colour or a template whose answer is one; `none` for none. */
  readonly color?: string;
  readonly thresholds?: readonly ThresholdItem[];
  /** Shown while it holds, read on its entity's state unless it names another. */
  readonly show_when?: ShowWhen;
  readonly tap_action?: ActionConfig;
  readonly hold_action?: ActionConfig;
  readonly double_tap_action?: ActionConfig;
}

/** A heading's badge (#314): a reading, with the keys Home Assistant's own heading gives its entities. */
export interface BadgeConfig extends ReadingConfig {
  readonly entity: string;
  /** Its state's words beside its icon (the default), or its icon alone, where `state_display` says nothing. */
  readonly show_state?: boolean;
  /** Its icon before its words (the default), or its words alone, where `state_display` says nothing. */
  readonly show_icon?: boolean;
  /** What its words say: its state (the default), `last_changed`, `last_updated`, `name`, an attribute, or several. */
  readonly state_content?: string | readonly string[];
}

/** The card a reading is drawn on: its house, its root (which wears the readings' sheet), its config, its width. */
interface ReadingsCard {
  readonly hass?: HomeAssistant | undefined;
  readonly renderRoot: Node;
  readonly config?: Readonly<Record<string, unknown>> | undefined;
  readonly width: number;
}

/** What a reading is read with: its card, the card's helpers, its templates' answers, the clock it says a span by. */
interface Reader {
  readonly card: ReadingsCard;
  readonly host: RowsHost;
  readonly texts: TemplateTexts;
  readonly now?: Date;
}

/** A reading read: what it says, how, in what colour, what it is called and what it answers. */
interface Reading {
  /** Its words: its figure and unit, its state as Home Assistant says it, the person's own; "—" where it cannot be read. */
  readonly text: string;
  /** The icon it is said with, where it is said with one. */
  readonly icon?: IconRef | string | undefined;
  /** Its words show (beside its icon, or alone). */
  readonly words: boolean;
  /** The colour it is said in (`data-ink`): its icon's where it has one, else its words'. */
  readonly ink?: string | undefined;
  /** Its figure's colour where a threshold gives it one: its words' and its icon's. */
  readonly band?: string | undefined;
  readonly name: string;
  /** Its words are the person's own (a template's answer, words): they may end in an ellipsis, as a name may. */
  readonly own: boolean;
  /** A shorter form of its words, for a line too narrow for them (a span without its "For"). */
  readonly short?: string;
  /** What it answers of its own; none where it is part of what holds it. */
  readonly press?: Press | undefined;
}

const DASH = '—';
/** The value that says how long its entity has been as it is. */
const DURATION = 'duration';
const ACTIONS = ['tap_action', 'hold_action', 'double_tap_action'] as const;

/** A count of decimals a config writes (`2`, `'2'`); none for `auto`, or anything else. */
const decimalsOf = (raw: unknown): number | undefined => {
  const n = typeof raw === 'string' && raw.trim() ? Number(raw) : raw;
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 9 ? n : undefined;
};

/**
 * An entry as a reading: an id or words alone (`bare` says which), else its keys, as a pasted multiple-entity-row
 * writes them too (`template` is its value, `format: precisionN` its decimals); none for an empty one.
 */
function specOf(entry: unknown, bare: 'entity' | 'value'): ReadingConfig | undefined {
  if (typeof entry === 'string' || typeof entry === 'number')
    return entry === '' ? undefined : { [bare]: String(entry) };
  if (typeof entry !== 'object' || entry === null) return undefined;
  const { template, format, name, ...own } = entry as ReadingConfig & {
    readonly template?: string;
    readonly format?: unknown;
    readonly name?: unknown;
  };
  const precision = typeof format === 'string' ? /^precision(\d)$/.exec(format)?.[1] : undefined;
  return {
    ...own,
    // a name of its own, or none (multiple-entity-row's `name: false`)
    ...(typeof name === 'string' ? { name } : name === false ? { name: '' } : {}),
    ...(own.value === undefined && template !== undefined ? { value: template } : {}),
    ...(own.decimals === undefined && precision ? { decimals: precision } : {}),
  };
}

/** A config's readings, in order: a list of entries, or one alone (a person's `line: duration`). */
const specsOf = (list: unknown, bare: 'entity' | 'value'): ReadingConfig[] =>
  (Array.isArray(list) ? list : list === undefined || list === null ? [] : [list]).flatMap(
    (entry: unknown) => specOf(entry, bare) ?? [],
  );

/** A tone as a figure's ink: none for the neutral, or out of reach. */
const toneInk = (host: RowsHost, tone: Tone): string | undefined =>
  tone === 'neutral' || tone === 'off' ? undefined : host.accents.ink(tone);

/** An attribute's value as Home Assistant writes it (its unit, its translation), or as it is. */
function attributeText(
  hass: HomeAssistant | undefined,
  view: EntityView,
  name: string,
  value: unknown,
): string {
  try {
    const said = view.stateObj && hass?.formatEntityAttributeValue?.(view.stateObj, name, value);
    if (said) return said;
  } catch {
    /* as it is, below */
  }
  return asText(value);
}

/**
 * A unit of the reading's own as it is said beside a temperature shown in another unit than the house's (#316: a
 * sensor's, or a thermostat's, a water heater's or a weather's temperature attribute): a degree it writes ("°", "°C")
 * says the unit shown; any other as written (an angle's degree too).
 */
function ownUnit(
  hass: HomeAssistant | undefined,
  view: EntityView,
  unit: string,
  attribute?: string,
): string {
  const shown = shownIn(hass);
  const degrees = attribute
    ? /^(climate|water_heater|weather)$/.test(view.domain) && /temp|dew_point/.test(attribute)
    : /^°[CF]$/.test(view.unit);
  return shown?.other && degrees && /^°[CF]?$/.test(unit.trim()) ? shown.unit : unit;
}

/**
 * A reading as it is now, from its entity (`entity`: the row's, the person's, where it names none) — none while its
 * condition does not hold. An entity it reads, and the one its condition reads, are followed, shown or not: a change
 * draws the card again. `title` is what the reading stands beside (its row's name), which its sensor's name is said
 * beyond. Its entity is on as every count of the house says it (`isWorking`: a thermostat by what it is doing); a
 * badge's colour of its own shows while it is, as Home Assistant's heading draws it.
 */
function read(
  r: Reader,
  spec: ReadingConfig,
  entity: string | undefined,
  title: string,
  badge = false,
): Reading | undefined {
  const { card, host, texts } = r;
  const { hass } = card;
  const id = spec.entity || entity;
  // its entity, and the one its condition reads, are followed whether it shows or not: a change may show it
  if (isEntityId(id)) host.follow(id);
  const when = spec.show_when;
  if (typeof when === 'object' && when !== null) {
    if (typeof when.entity === 'string' && when.entity) host.follow(when.entity);
    if (!holds(hass, id ?? '', when)) return undefined;
  }
  const said = spec.value === undefined || spec.value === null ? undefined : String(spec.value);
  // what it is read from: its entity, or the entity its value names ("—" where the house holds none)
  const from = said === undefined || said === DURATION ? id : isEntityId(said) ? said : undefined;
  const view = from ? host.entity(from) : undefined;
  if (from) host.follow(from);
  const digits = decimalsOf(spec.decimals);
  const figure = digits === undefined ? {} : { digits, minDigits: digits };
  let text: string;
  let state = '';
  let reading: number | null = null;
  let short: string | undefined;
  if (!view) {
    // words of the person's own, or a template's answer (a blank until Home Assistant gives one)
    state = said !== undefined && isTemplate(said) ? (texts.answer(said, id) ?? '') : (said ?? '');
    text = state && spec.unit ? withUnit(state, spec.unit) : state;
  } else if (view.status !== 'ok') text = DASH;
  else if (said === DURATION) {
    const at = changedAt(hass, view);
    short = spanText(hass, at ? ((r.now ?? new Date()).getTime() - at.getTime()) / 1000 : null);
    text = localize(hass, 'readings.for', { time: short });
  } else if (spec.attribute) {
    const value = view.attr<unknown>(spec.attribute);
    state = asText(value);
    reading = typeof value === 'number' && Number.isFinite(value) ? value : null;
    text =
      state === ''
        ? DASH
        : reading !== null && (digits !== undefined || spec.unit !== undefined)
          ? withUnit(
              formatNumber(hass, reading, figure),
              ownUnit(hass, view, spec.unit ?? '', spec.attribute),
            )
          : attributeText(hass, view, spec.attribute, value);
  } else {
    state = view.state;
    reading = view.number;
    const parts = valueParts(hass, view, figure);
    // a unit of its own is said as written: the figure is never scaled under it
    text =
      reading === null
        ? stateText(hass, view)
        : spec.unit === undefined
          ? withUnit(parts.value, parts.unit)
          : withUnit(formatNumber(hass, reading, figure), ownUnit(hass, view, spec.unit));
  }
  const dash = text === DASH;
  const display = spec.state_display ?? 'auto';
  const named = byState(spec.state_icons, state);
  // the band its figure is in, by its thresholds in its entity's unit (a template among them asked with its entity, an
  // entity among them followed): read here, with the readings, so the first frame has its colour
  const band =
    reading !== null && view && spec.thresholds?.length
      ? thresholdsOf(spec.thresholds, view.unit, {
          accents: host.accents,
          entity: (other) => {
            host.follow(other);
            return host.entity(other);
          },
          template: (text) => texts.answer(text, id),
          // a figure written in its entity's own unit, in the one it is shown in (#316)
          figure: (value) => shownIn(hass)?.shown(view.id, value) ?? value,
        }).band(reading)
      : undefined;
  // its own icon, or the one its template names, kept live (#346): its entity's until Home Assistant answers
  const own = isTemplate(spec.icon) ? iconRefOf(texts.answer(spec.icon, id) ?? '') : spec.icon;
  // its icon: its state's, its band's, its own, its entity's; said with one where it asks (`auto`: where its state
  // names one), never in a dash's place
  const shown =
    dash || display === 'text' || (display === 'auto' && !named)
      ? undefined
      : (named ?? band?.icon ?? own ?? (view ? iconOf(view) : undefined));
  // on as every count and head of the house says it (`isWorking`): a thermostat by what it is doing, a player while it
  // plays, a value never
  const on = !view || isWorking(view);
  const colour = isTemplate(spec.color) ? texts.answer(spec.color, id) : spec.color;
  // its colour: its state's, else its own; a badge's while it is active as Home Assistant's heading says it: a device
  // while on, a reading (a sensor, a value: nothing to switch) whenever it reads (#346); else, said as the icon of an
  // entity's state, a status word's tone or its entity's while on — at rest the quiet ink
  const lit = !view || isWorking(view) || !switchable(view);
  const asked = byState(spec.state_colors, state) ?? (badge && !lit ? undefined : colour);
  const ink =
    dash || asked === 'none'
      ? undefined
      : asked && asked !== 'state'
        ? inkOf(host.accents, asked)
        : shown && view && !spec.attribute && said === undefined
          ? toneInk(host, STATUS_TONES[state] ?? (on ? toneFor(view) : 'neutral'))
          : undefined;
  return {
    text,
    icon: shown,
    words: !shown || display === 'both',
    ink,
    band: dash ? undefined : band?.ink,
    name:
      spec.name ??
      (!view
        ? ''
        : spec.attribute
          ? pretty(spec.attribute)
          : pretty(readoutName(hass, view, '', host.name(view, undefined), title).label)),
    own: !view,
    ...(short ? { short } : {}),
    press: badge || ACTIONS.some((action) => spec[action]) ? host.press(spec, id ?? '') : undefined,
  };
}

/** What a reader hears of a reading: its name and its words. */
const heard = (reading: Reading): string => [reading.name, reading.text].filter(Boolean).join(' ');

/** A reading's icon in its box. */
const glyphOf = (reading: Reading, cls: string, ink: string | undefined): TemplateResult =>
  html`<span class=${cls} data-ink=${ink ?? nothing}>${icon(reading.icon)}</span>`;

/**
 * A reading drawn in `body`: a button of its own over what holds it where it answers of its own (a 44 target round it,
 * as a circle with actions of its own is, #179), else part of it.
 */
const slot = (reading: Reading, cls: string, body: unknown): TemplateResult => {
  const press = reading.press;
  return press
    ? html`<button
        class="${cls} fv-val--tap"
        aria-label=${heard(reading)}
        .fvTap=${press.onTap}
        .fvHold=${press.onHold}
        @pointerdown=${pressOwn}
        @click=${clickOwn}
        @contextmenu=${press.onHold ? preventMenu : nothing}
        @keydown=${holdKey(press.onHold)}
      >
        ${body}
      </button>`
    : html`<span class=${cls}>${body}</span>`;
};

/**
 * The readings' sheet, worn on a card's root as its first reading is drawn. A row's values stand 12 apart before what
 * ends the row (its switch, its chevron), each its figure in the row value's face or its 20 icon — its 16 one before
 * its figure where it says both — its name 12/16 over it where names show; under the row's words across the row where
 * they would leave the name under its room, the row a line taller. A heading's badges stand 12 apart after its title,
 * each a 16 glyph and the meta's words. A person's line is a third line under their state, a 16 glyph before its
 * words. An icon without a colour of its own is in the quiet ink; a button of a reading's own has its 44 round it.
 */
const SHEET = css`
  .fv-vals {
    display: flex;
    flex: none;
    align-items: center;
    gap: 12px;
  }
  .fv-val {
    display: flex;
    flex: none;
    flex-direction: column;
    align-items: center;
    text-align: center;
  }
  .fv-vals .fv-row__value {
    top: 0;
  }
  .fv-row--compact > .fv-vals .fv-row__value {
    top: -1px;
  }
  .fv-val__name {
    min-height: 16px;
    font-size: 12px;
    font-weight: 500;
    line-height: 16px;
    color: var(--fluvy-text-secondary);
    white-space: nowrap;
  }
  .fv-row__state--quiet,
  .fv-val__glyph {
    color: var(--fluvy-text-secondary);
  }
  .fv-val__glyph {
    display: inline-flex;
    flex: none;
    width: 16px;
    height: 16px;
  }
  .fv-val__glyph > :not(.fv-haicon) {
    width: 16px;
    height: 16px;
  }
  .fv-val__glyph > .fv-haicon {
    --fv-haicon-box: 16px;
  }
  .fv-row__state > .fv-haicon {
    --fv-haicon-box: 20px;
  }
  .fv-val__glyph[data-ink] {
    color: var(--fv-ink);
  }
  /* under the row's words, across the row: the row grows by their line */
  .fv-row:has(> .fv-vals--under) {
    flex-wrap: wrap;
    row-gap: 4px;
    height: auto;
    min-height: 60px;
    padding: 8px 0;
  }
  .fv-row--compact:has(> .fv-vals--under) {
    min-height: 48px;
  }
  .fv-vals--under {
    order: 1;
    flex-basis: 100%;
  }
  .fv-row:has(> .fv-vals--under) > .fv-row__text {
    flex-basis: 0;
  }
  /* a reading with an action of its own: a button over its row or its heading, the finger's 44 round it */
  .fv-val--tap {
    position: relative;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  .fv-val--tap::before {
    content: '';
    position: absolute;
    top: 50%;
    left: 50%;
    width: max(44px, 100% + 12px);
    height: 44px;
    transform: translate(-50%, -50%);
  }
  .fv-val--tap:active {
    opacity: 0.6;
  }
  .fv-val--tap:focus-visible {
    outline-offset: 4px;
    border-radius: 4px;
  }
  /* a heading's badges, after its title, before its chevron */
  .hm-badges {
    display: flex;
    flex: none;
    align-items: center;
    gap: 12px;
    margin-inline-start: auto;
  }
  .hm-badge {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 24px;
    font-size: 14px;
    font-weight: 500;
    line-height: 24px;
    color: var(--fluvy-text-secondary);
    white-space: nowrap;
  }
  .hm-badge[data-ink] {
    color: var(--fv-ink);
  }
  .hm-badge > .fv-val__glyph[data-ink] {
    color: var(--fv-ink);
  }
  .hm-section--title .hm-badge {
    height: 32px;
    font-size: 16px;
    line-height: 32px;
  }
  .hm-section--title .hm-badge > .fv-val__glyph,
  .hm-section--title .hm-badge > .fv-val__glyph > :not(.fv-haicon) {
    width: 20px;
    height: 20px;
  }
  .hm-section--title .hm-badge > .fv-val__glyph > .fv-haicon {
    --fv-haicon-box: 20px;
  }
  @media (hover: hover) {
    button.hm-badge:hover {
      color: var(--fluvy-text);
    }
  }
  /* a person's line: under their state, its glyph before its words; a reading live in the words' ink */
  .am-person__line,
  .am-line {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    max-width: 100%;
    color: var(--fluvy-text-secondary);
  }
  .am-person__line {
    height: 20px;
    margin-top: 4px;
    font-size: 13px;
    font-weight: 500;
    line-height: 20px;
    font-variant-numeric: tabular-nums;
  }
  .am-line {
    vertical-align: top;
  }
  .am-person__line.is-live,
  .am-line.is-live {
    color: var(--fluvy-text);
  }
  .am-person__line[data-ink],
  .am-line[data-ink] {
    color: var(--fv-ink);
  }
  .am-line__words {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

/** The readings' sheet on a card's root, after its own, once. */
function wear(root: Node): void {
  const sheet = SHEET.styleSheet;
  if (!(root instanceof ShadowRoot) || !sheet || root.adoptedStyleSheets.includes(sheet)) return;
  root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
}

/* ---------- a list row's values (#302, #340) ---------- */

/** A row's values as the Entities card fits them and draws them. */
export interface RowValues {
  /** Their width beside the row's words, what ends the row after them: the row's end where they stand there. */
  readonly end: number;
  /**
   * Where they stand in a row whose words have `base` beside nothing (its circle and its gap taken): beside the words
   * while the name keeps its room (96, or itself), else under them across the row. The room the words keep.
   */
  place(base: number): number;
  /** Drawn where they stand, the row's own reading first in `ink` (`warn`: a warning's words). */
  draw(ink: string | undefined, warn: boolean): TemplateResult | typeof nothing;
}

/** A row's own reading, where it ends in its value and asks for it: its words, and the icon it is said as (#234). */
export type OwnReading = readonly [value: string, glyph: string | undefined];

/**
 * A row's values (`values`, #302 #340, or a pasted multiple-entity-row's `entities`): the row's own reading first
 * (`ownReading`: where it ends in its value and says it), then each of its values whose condition holds, in their
 * order, 12 apart before what ends the row (`ends`: its switch's, its chevron's, its control's width; 0 for none).
 * Each is measured whole (its name with it where names show: the row's say, else the card's; a pasted row's, as it
 * drew them), so what they take is known before the row is drawn. Where they would leave the name under its room even
 * without the circle (`place`), they go under the row's words across the row (`width`), the last giving way first;
 * what does not show is read, as each one's name is where names do not show.
 */
export function rowValues(
  card: ReadingsCard,
  host: RowsHost,
  ruler: TextRuler,
  texts: TemplateTexts,
  row: EntityRowConfig,
  view: EntityView,
  title: string,
  ownReading: OwnReading | null,
  ends: number,
  width: number,
  compact: boolean,
): RowValues {
  wear(card.renderRoot);
  const r: Reader = { card, host, texts };
  // a multiple-entity-row pasted in draws its values under their names, as it did
  const named =
    !compact &&
    (row.show_names ??
      ((row as Pasted).type === 'custom:multiple-entity-row' || card.config?.['show_names'])) ===
      true;
  const readings = specsOf(valuesOf(row), 'entity').flatMap(
    (spec) => read(r, spec, view.id, title) ?? [],
  );
  const [value, glyph] = ownReading ?? ['', undefined];
  // the row's own reading is called by what it measures beyond the row's name, or nothing where that is all it is
  const label = readoutName(card.hass, view, '', host.name(view, undefined), title).label;
  const own = ownReading && {
    text: value,
    icon: glyph,
    words: !glyph,
    name: label === title ? '' : pretty(label),
    own: false,
  };
  const all = own ? [own, ...readings] : readings;
  // a reading's width: its figure in the row value's face, its 20 icon, or its 16 one 4 before its figure; its name
  // over it where names show
  const widths = all.map((reading) => {
    const said = reading.words ? ruler.width('fv-row__value', reading.text) : 0;
    const body = reading.icon ? (reading.words ? 20 + said : 20) : said;
    return named ? Math.max(body, ruler.width('fv-val__name', reading.name)) : body;
  });
  const span = (count: number): number =>
    widths.slice(0, count).reduce((sum, width) => sum + width, 0) + 12 * Math.max(0, count - 1);
  const cluster = span(all.length);
  const end = cluster + (ends && cluster ? 12 : 0) + ends;
  let under = false;
  const drawn = (ink: string | undefined, warn: boolean) => (reading: Reading) => {
    const self = reading === own;
    const tone = reading.band ?? (self ? ink : reading.ink);
    // its name over it where names show; else, beside its words, read
    const body =
      reading.icon && !reading.words
        ? html`<span
            class="fv-row__state ${self || tone ? '' : 'fv-row__state--quiet'}"
            role="img"
            aria-label=${self ? reading.text : heard(reading)}
            data-ink=${tone ?? nothing}
            >${icon(reading.icon)}</span
          >`
        : html`<span
            class="fv-row__value ${reading.icon ? 'fv-row__value--glyph' : ''} ${self && warn ? 'fv-row__value--warning' : ''}"
            data-ink=${(reading.icon ? reading.band : tone) ?? nothing}
            >${reading.icon ? glyphOf(reading, 'fv-val__glyph', tone) : nothing}${
              !named && reading.name && !self
                ? html`<span class="fv-sr">${reading.name} </span>`
                : nothing
            }${reading.text}</span
          >`;
    return slot(
      reading,
      'fv-val',
      named ? html`<span class="fv-val__name">${reading.name}</span>${body}` : body,
    );
  };
  return {
    end,
    place(base) {
      under =
        all.length > 0 && base - end < Math.min(NAME_MIN, ruler.width('fv-row__title', title));
      return base - (under ? ends : end);
    },
    draw(ink, warn) {
      if (!all.length) return nothing;
      // under the words, as many as the row holds, the last giving way first; the rest read
      let shown = all.length;
      while (under && shown > 1 && span(shown) > width) shown -= 1;
      const rest = all.slice(shown);
      return html`<span class="fv-vals ${under ? 'fv-vals--under' : ''}"
        >${all.slice(0, shown).map(drawn(ink, warn))}${
          rest.length ? html`<span class="fv-sr">${rest.map(heard).join(', ')}</span>` : nothing
        }</span
      >`;
    },
  };
}

/* ---------- a heading's badges (#314) ---------- */

/** What a badge's words say of `part` (`state_content`): its state, when it changed, its name, or an attribute. */
function contentOf(
  hass: HomeAssistant | undefined,
  view: EntityView,
  reading: Reading,
  part: string,
  now: Date,
): string {
  if (part === 'state') return reading.text;
  if (part === 'name') return reading.name;
  if (view.status !== 'ok' || !view.stateObj) return DASH;
  if (part === 'last_changed' || part === 'last_updated') {
    const at = new Date(view.stateObj[part]);
    return Number.isFinite(at.getTime()) ? relativeTime(hass, at, now) : DASH;
  }
  const value = view.attr<unknown>(part);
  return value === undefined || value === null ? DASH : attributeText(hass, view, part, value);
}

/**
 * A heading's badges (`variant: badges`, #314): each entity it lists whose condition holds, its icon (in its tone while
 * on, else the quiet ink) and its state's words, as Home Assistant's heading says them (`show_state`, `show_icon`,
 * `state_content`, `color`), 12 apart after the title, each a button that opens its details unless it answers
 * otherwise. Told the title's size (`big`), whether its glyph (`lead`) and its chevron show; its config and its width
 * are the card's. Never on two lines: where they would not stand beside the whole title the last ones' words give way
 * first, one by one (each icon stays, its words read), then the last badges; and only where one would not stand even
 * so does the title end in its ellipsis, keeping the smaller of its own width and 96.
 */
export function badges(
  card: ReadingsCard,
  host: RowsHost,
  ruler: TextRuler,
  texts: TemplateTexts,
  big: boolean,
  lead: unknown,
  chevron: boolean,
): TemplateResult | typeof nothing {
  wear(card.renderRoot);
  const r: Reader = { card, host, texts };
  const now = new Date();
  // a page's section title (`heading_style: title`): its badges in its link's 16/500, their glyphs 20; at its own size
  // (`big`: 27/600, a 32 glyph, where it has not stepped down to the subtitle's)
  const titled = card.config?.['heading_style'] === 'title';
  const list = specsOf(card.config?.['entities'], 'entity').flatMap((own) => {
    const spec = own as Partial<BadgeConfig>;
    if (!spec.entity) return [];
    const reading = read(
      r,
      {
        ...spec,
        state_display:
          spec.state_display ??
          (spec.show_icon === false ? 'text' : spec.show_state === false ? 'icon' : 'both'),
      },
      undefined,
      '',
      true,
    );
    if (!reading) return [];
    const view = host.entity(spec.entity);
    // a badge is called by its entity's name (its own where it names one), and says what it is asked to
    const named = { ...reading, name: spec.name ?? host.name(view, undefined) };
    const parts = spec.state_content ?? 'state';
    const text = (Array.isArray(parts) ? parts : [parts])
      .map((part: unknown) => contentOf(card.hass, view, named, String(part), now))
      .join(' · ');
    // one with nothing to say (a template empty, failed or not yet answered, and no icon) is left out, the rest stay (#345)
    return named.icon || text ? [{ ...named, text }] : [];
  });
  if (!list.length) return nothing;
  const cls = titled ? 'hm-section hm-section--title > hm-badge' : 'hm-section > hm-badge';
  const glyph = titled ? 20 : 16;
  const widthOf = (reading: Reading, words: boolean): number =>
    reading.icon
      ? glyph + (words && reading.words ? 4 + ruler.width(cls, reading.text) : 0)
      : ruler.width(cls, reading.text);
  // the first `count` badges, the first `worded` of them with their words
  const span = (count: number, worded: number): number =>
    list
      .slice(0, count)
      .reduce((sum, reading, index) => sum + widthOf(reading, index < worded), 0) +
    12 * (count - 1);
  const title = ruler.width(
    `hm-section${big ? ' hm-section--big' : ''} > hm-section__title`,
    String(card.config?.['title'] ?? ''),
  );
  // the row less the title's glyph and its gap, the gap before the badges, and the chevron with its gap (its ink
  // ends on the column's edge: its box overhangs it)
  const rest = card.width - (lead ? (big ? 48 : 32) : 0) - 16 - (chevron ? (titled ? 32 : 27) : 0);
  // whole beside the whole title; else the last ones' words give way one by one, each icon staying; else the last
  // badges; else as many as stand beside the title at the least it keeps
  let worded = list.length;
  while (worded > 0 && span(list.length, worded) > rest - title) worded -= 1;
  let count = list.length;
  while (count > 1 && span(count, worded) > rest - title) count -= 1;
  while (count > 0 && span(count, worded) > rest - Math.min(title, NAME_MIN)) count -= 1;
  if (!count) return nothing;
  return html`<div class="hm-badges">
    ${list.slice(0, count).map((reading, index) => {
      const ink = reading.band ?? reading.ink;
      const said = index < worded || !reading.icon;
      const body = html`${reading.icon ? glyphOf(reading, 'fv-val__glyph', ink) : nothing}${
        said && reading.words ? reading.text : nothing
      }`;
      return reading.press
        ? html`<button
            class="hm-badge fv-val--tap"
            data-ink=${(reading.icon ? reading.band : ink) ?? nothing}
            aria-label=${`${reading.name} · ${reading.text}`}
            .fvTap=${reading.press.onTap}
            .fvHold=${reading.press.onHold}
            @pointerdown=${pressOwn}
            @click=${clickOwn}
            @contextmenu=${reading.press.onHold ? preventMenu : nothing}
            @keydown=${holdKey(reading.press.onHold)}
          >
            ${body}
          </button>`
        : html`<span class="hm-badge">${body}</span>`;
    })}
  </div>`;
}

/* ---------- a person's line (#303) ---------- */

/** The cards whose lines say how long: each keeps a minute's clock of its own, so the span keeps up. */
const ticking = new WeakSet<object>();

/**
 * A person's line as the People card draws it — none in a row where no entry holds or its words are left out, so the
 * row's own detail stands there — and what a reader hears of it.
 */
export interface PersonLine {
  readonly drawn: TemplateResult | undefined;
  readonly said: string;
}

/**
 * A person's line (`line`, #303): their own (`person`), else the card's for everyone — one entry, or a list of them,
 * the first whose condition holds drawn (on the person's own state, unless it names another entity): how long they
 * have been as they are (`duration`, by `now`), an entity's reading, a template's answer, or words, with its icon and
 * its colour. In the grid (`room`: its column) a line every face keeps, blank where none holds, so the card keeps its
 * height; in a row (`row`), its words in the line under the name. Where it would not hold its room its icon gives way
 * first; a reading then says its shorter form, else it is left out and read; the person's own words end in their
 * ellipsis, as a name may.
 */
export function personLine(
  card: ReadingsCard & TickerHost,
  host: RowsHost,
  ruler: TextRuler,
  texts: TemplateTexts,
  person: { readonly entity: string; readonly line?: unknown },
  now: Date,
  room: number,
  row: boolean,
): PersonLine {
  wear(card.renderRoot);
  const r: Reader = { card, host, texts, now };
  const specs = specsOf(person.line ?? card.config?.['line'], 'value');
  if (!ticking.has(card) && specs.some((spec) => spec.value === DURATION)) {
    ticking.add(card);
    new Ticker(card, () => true);
  }
  // an entry with an icon says it before its words
  let line: Reading | undefined;
  let live = false;
  for (const spec of specs) {
    line = read(
      r,
      { ...spec, state_display: spec.state_display ?? (spec.icon ? 'both' : 'text') },
      person.entity,
      '',
    );
    // a reading or a template's answer is what the line is for: in the words' ink, how long and words in the quiet one
    live = spec.value !== DURATION && (!line?.own || isTemplate(spec.value));
    if (line) break;
  }
  const cls = row ? 'am-line' : 'am-person__line';
  if (!line?.text) return { drawn: row ? undefined : html`<span class=${cls}></span>`, said: '' };
  const measure = (text: string): number =>
    ruler.width(row ? 'fv-row__sub' : 'am-person__line', text);
  const whole = measure(line.text);
  // its icon while it and the words hold; its words, else their shorter form, else (a reading) nothing
  const glyph = line.icon && 20 + whole <= room;
  const text =
    whole <= room || line.own
      ? line.text
      : line.short && measure(line.short) <= room
        ? line.short
        : '';
  const ink = line.band ?? line.ink;
  return {
    drawn:
      text || !row
        ? html`<span class="${cls} ${live ? 'is-live' : ''}" data-ink=${ink ?? nothing}
            >${glyph ? glyphOf(line, 'fv-val__glyph', ink) : nothing}<span
              class="am-line__words"
              data-name=${line.own ? '' : nothing}
              >${text}</span
            ></span
          >`
        : undefined,
    said: line.text,
  };
}
