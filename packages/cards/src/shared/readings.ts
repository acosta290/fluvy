import {
  addEnglish,
  formatNumber,
  isEntityId,
  localize,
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
import { currentTone, iconOf } from './domain.js';
import { spanText, withUnit } from './duration.js';
import type { TextRuler } from './fit.js';
import { holds, type ShowWhen } from './lists.js';
import { pretty } from './mode-words.js';
import { readoutName } from './readouts.js';
import { NAME_MIN } from './row-end.js';
import { changedAt } from './since.js';
import { asText, isTemplate, type TemplateTexts } from './templates.js';
import { thresholdsOf, type ThresholdItem } from './thresholds.js';

/*
 * Readings beside what a card already says (1.28), in a chunk of their own, fetched by the first card whose config
 * asks for one: a list row's values after its own (#302, #340: an Entities row's radiator, its humidity, a solar
 * figure). One reading is one rule wherever it is drawn: an entity's state or one of its attributes, a template's
 * answer or words of the person's own; said in words, as an icon, or both; in the colour its state, its thresholds or
 * its config give it; shown while its condition holds. A card that asks for none never pays for it, and draws as it
 * always did.
 */

// the words the readings say, in this chunk: a card that asks for one waits for it before its first frame
addEnglish(words);

/** How a reading is said: by itself (`auto`: the icon its state names, else its words), in words, as an icon, or both. */
export type ReadingDisplay = 'auto' | 'text' | 'icon' | 'both';

/** A reading as a config writes it: a row's value. */
export interface ReadingConfig {
  /** Whose reading it is: the row's own entity, else the one named. */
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

/** The card a reading is drawn on: its house, its root (which wears the readings' sheet), its config. */
interface ReadingsCard {
  readonly hass?: HomeAssistant | undefined;
  readonly renderRoot: Node;
  readonly config?: Readonly<Record<string, unknown>> | undefined;
}

/** What a reading is read with: its card, the card's helpers, its templates' answers. */
interface Reader {
  readonly card: ReadingsCard;
  readonly host: RowsHost;
  readonly texts: TemplateTexts;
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

/** A config's readings, in order: a list of entries, or one alone. */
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
 * A reading as it is now, from its entity (`entity`: the row's where it names none) — none while its
 * condition does not hold. An entity it reads, and the one its condition reads, are followed: a change draws the card
 * again. `title` is what the reading stands beside (its row's name), which its sensor's name is said beyond.
 */
function read(
  r: Reader,
  spec: ReadingConfig,
  entity: string | undefined,
  title: string,
): Reading | undefined {
  const { card, host, texts } = r;
  const { hass } = card;
  const id = spec.entity || entity;
  const when = spec.show_when;
  if (typeof when === 'object' && when !== null) {
    if (typeof when.entity === 'string' && when.entity) host.follow(when.entity);
    if (!holds(hass, id ?? '', when)) return undefined;
  }
  const said = spec.value === undefined || spec.value === null ? undefined : String(spec.value);
  // what it is read from: its entity, or the entity its value names (an id the house holds, never words that look like one)
  const from =
    said === undefined || said === DURATION
      ? id
      : isEntityId(said) && hass?.states[said]
        ? said
        : undefined;
  const view = from ? host.entity(from) : undefined;
  if (from) host.follow(from);
  const digits = decimalsOf(spec.decimals);
  const figure = digits === undefined ? {} : { digits, minDigits: digits };
  let text: string;
  let state = '';
  let reading: number | null = null;
  if (!view) {
    // words of the person's own, or a template's answer (a blank until Home Assistant gives one)
    state = said !== undefined && isTemplate(said) ? (texts.answer(said, id) ?? '') : (said ?? '');
    text = state && spec.unit ? withUnit(state, spec.unit) : state;
  } else if (view.status !== 'ok') text = DASH;
  else if (said === DURATION) {
    const at = changedAt(hass, view);
    text = localize(hass, 'readings.for', {
      time: spanText(hass, at ? (Date.now() - at.getTime()) / 1000 : null),
    });
  } else if (spec.attribute) {
    const value = view.attr<unknown>(spec.attribute);
    state = asText(value);
    reading = typeof value === 'number' && Number.isFinite(value) ? value : null;
    text =
      state === ''
        ? DASH
        : reading !== null && (digits !== undefined || spec.unit !== undefined)
          ? withUnit(formatNumber(hass, reading, figure), spec.unit ?? '')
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
          : withUnit(formatNumber(hass, reading, figure), spec.unit);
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
        }).band(reading)
      : undefined;
  // its icon: its state's, its band's, its own, its entity's; said with one where it asks (`auto`: where its state
  // names one), never in a dash's place
  const shown =
    dash || display === 'text' || (display === 'auto' && !named)
      ? undefined
      : (named ?? band?.icon ?? spec.icon ?? (view ? iconOf(view) : undefined));
  const colour = isTemplate(spec.color) ? texts.answer(spec.color, id) : spec.color;
  const asked = byState(spec.state_colors, state) ?? colour;
  // its colour: its state's or its own; else, said as the icon of an entity's state, a status word's tone or its
  // entity's while active — at rest the quiet ink
  const ink =
    dash || asked === 'none'
      ? undefined
      : asked && asked !== 'state'
        ? inkOf(host.accents, asked)
        : shown && view && !spec.attribute && said === undefined
          ? toneInk(host, STATUS_TONES[state] ?? currentTone(view))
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
    press: ACTIONS.some((action) => spec[action]) ? host.press(spec, id ?? '') : undefined,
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
 * they would leave the name under its room, the row a line taller. An icon without a colour of its own is in the quiet ink; a button of a reading's own has its 44 round it.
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
