// the card's own words first: here before it speaks, wherever its module is loaded
import './english.js';
import {
  clock12,
  isUsable,
  itemsOf,
  plural,
  type ActionConfig,
  type EntityName,
  type EntityView,
  type FluvyCardConfig,
  type HomeAssistant,
  type LovelaceGridOptions,
} from '@fluvy/core';
import { PALETTE_TOKEN } from '@fluvy/tokens/config';
import { head, ico, label, pressCover, sheetStyles, type Tone } from '@fluvy/ui';
import {
  css,
  html,
  nothing,
  type CSSResultGroup,
  type PropertyValues,
  type TemplateResult,
} from 'lit';
import { fetchEvents, stampOf, type CalEvent } from '../calendar/events.js';
import { dateLocale, dateText } from '../clock/time.js';
import { HeadFit, ROW_NAME_MIN } from '../energy/head.js';
import { Card, MORE_INFO, type CardEditor } from '../shared/base.js';
import { toneOf } from '../shared/colour.js';
import { colourOf } from '../shared/colour-word.js';
import type { AliasSpec } from '../shared/config.js';
import { stateWord } from '../shared/domain.js';
import { namesOf } from '../shared/names-list.js';
import { Ticker } from '../shared/ticker.js';
import {
  wasteHeight,
  wasteParts,
  wasteQuiet,
  wasteVariant,
  type WasteVariant,
} from '../waste-family.js';
import { kindOf } from './kinds.js';
import { calendarListed, coming, DAY, sensorDays, wallDay, wallZone } from './sources.js';
import { asTyped, TYPED, typedChunk, typedCss, typedWorn } from './typed.js';

/** What a row ends in: the days to go ("In 4 days", the default), or the date ("Mon 30 Nov"). */
export type WasteLabel = 'relative' | 'date';
export const WASTE_LABELS: readonly WasteLabel[] = ['relative', 'date'];
/** The rows' order: the soonest first (the default), or as the config writes them. */
export type WasteSort = 'date' | 'none';
export const WASTE_SORTS: readonly WasteSort[] = ['date', 'none'];

/** A type of waste: its entity, the words its calendar or its list says it by, its own name, icon, colour, actions. */
export interface WasteType {
  entity: string;
  /** Of a calendar's events or a sensor's list, those whose words say this (`Paper`, `GFT`); none, all of them. */
  match?: string;
  name?: EntityName;
  icon?: string;
  /** Any colour: `#rrggbb` or `rgb(…)` worn as typed, a Home Assistant colour's name or a tone of the palette (`water`)
   * in the palette's tone of it; its kind's where it names none. */
  color?: string;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
}

export interface WasteCardConfig extends FluvyCardConfig {
  /** The types, in their order: entity ids, or types with their own words, name, icon, colour and actions. */
  types?: readonly (string | WasteType)[];
  /** The head's name ("Collection days" where it names none). */
  title?: string;
  /** The line under it: the person's own words, a template; the house's name where it says none. */
  subtitle?: string;
  variant?: WasteVariant;
  show_next?: boolean;
  show_timeline?: boolean;
  show_rows?: boolean;
  /** The days the line ahead spans, 7 to 31 (14 where it says none). */
  days?: number;
  label?: WasteLabel;
  sort?: WasteSort;
  /** The evening before a collection, and on its day until `reminder_until`, the card says to put it out. */
  reminder?: boolean;
  /** When the evening begins ("18:00" where it says none). */
  reminder_from?: string;
  /** Until when on the day itself; none, the evening before alone. */
  reminder_until?: string;
  /** Test hook: the card's clock stands still at this instant (the playground). Undocumented. */
  _now?: string;
}

/** A type as the card draws it. */
interface Drawn {
  readonly item: WasteType;
  readonly view: EntityView;
  /** It can be read: its entity is there and says something, and a calendar's events have been read. */
  readonly usable: boolean;
  /** A calendar whose events are on their way: its row at rest, its figures dashes. */
  readonly reading: boolean;
  readonly name: string;
  readonly glyph: string;
  /** Its colour (`data-accent`), where it has one. */
  readonly accent: string | undefined;
  /** The days it is collected on from today, soonest first. */
  readonly days: readonly number[];
}

/**
 * What the card says to put out, and when: the evening before (`tonight`) or on the day until a time (`now`); its
 * word, and the short one a narrow panel's label takes ("Tonight", "Now").
 */
interface Reminder {
  readonly word: string;
  readonly short: string;
  readonly day: number;
  readonly types: readonly Drawn[];
}

/** How the rows share a column: their circles kept, and their ends at their ends (else said in their lines). */
interface RowsLayout {
  readonly circles: boolean;
  readonly ends: boolean;
}

/** The days the line ahead spans where the config says none, and the least and the most it may. */
const DAYS = 14;
const LEAST_DAYS = 7;
const MOST_DAYS = 31;
/** When the evening before a collection begins where the config says none: 18:00. */
const EVENING = 18 * 60;
/** How far a calendar's events are read: a year, so a type collected once a year (Christmas trees) has its day. */
const READ_AHEAD = 366;
/** A row: its circle 8 in from its start and 12 before its words (16 without it); its end 12 after them and from
 * its end. */
const ROW_CIRCLE = 8 + 44 + 12;
const ROW_BARE = 16;
const ROW_END = 12;
const ROW_GAP = 12;
/** The panel's sides (16 each), and the big type's sizes, largest first, as the ruler lays them out. */
const PANEL_SIDES = 32;
const BIG = ['ws-big', 'ws-big ws-big--m', 'ws-big ws-big--s'] as const;
/** A compact tile's sides (16 each), its circle and the gap after it, and its line's words as the ruler lays them
 * out. */
const TILE_SIDES = 32;
const TILE_CIRCLE = 56;
const TILE_STATE = 'fv-tile fv-tile--compact > fv-tile__state';
/** A marker on the line ahead: 16 wide, centred on its day, the line's ends half of it in; its words 8 apart. */
const MARK = 16;
const SCALE_GAP = 8;

/** "HH:MM" or "HH:MM:SS" as the minute of its day; none for anything else. */
function minuteOf(time: unknown): number | undefined {
  const found =
    typeof time === 'string' ? /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(time.trim()) : null;
  if (!found) return undefined;
  const [hours, minutes] = [Number(found[1]), Number(found[2])];
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : undefined;
}

/**
 * The days the bins go out (#282, requested by @Gnomi2, as his picture draws it): a head with the place under it, the
 * next collection in large type with its day and the days to go, the next two weeks as a line with a marker in each
 * type's colour on its day, and a row a type with its day and the days to go at its end, washed in its colour. Each
 * type is a sensor that says a date or counts days (Afvalwijzer, Waste Collection Schedule, Garbage Collection, a date
 * helper) or a calendar whose events say it; days are the house's calendar days. Where asked, the evening before a
 * collection it says to put it out. A compact card (its head and the next collection) and a tile beside it.
 */
export class FluvyWasteCard extends Card<WasteCardConfig> {
  /** The card's height at a 360 column from its config alone (`wasteHeight`). */
  static override layoutHeight(config: WasteCardConfig): number {
    return wasteHeight(config);
  }

  static override styles: CSSResultGroup = [
    ...(Card.styles as CSSResultGroup[]),
    sheetStyles.rooms,
    css`
      /* each part 16 under the one before it (a head left with nothing in it is a heading read aloud alone) */
      .ws-card > :not(.fv-sr) + * {
        margin-top: 16px;
      }
      /* the next collection: a well (16 in, the tile's radius), its label, the type in large type, its day 4 under it */
      .ws-next {
        padding: 16px;
        border-radius: var(--fluvy-radius-lg);
        background: var(--fluvy-inset, var(--fluvy-page));
      }
      .ws-next > .fv-label {
        margin-top: 0;
      }
      /* the reminder: the panel washed in the type's colour, its words in its ink */
      .ws-next.is-tinted {
        background: var(
          --fluvy-accent-rest-inner,
          color-mix(in srgb, var(--fluvy-accent-fill) 40%, var(--fluvy-inset, var(--fluvy-page)))
        );
        box-shadow: inset 0 0 0 1px var(--fluvy-accent-fill-border);
      }
      .ws-said,
      .ws-next.is-tinted > .fv-label {
        color: var(--fluvy-accent-text, var(--fluvy-accent));
      }
      .ws-said {
        font-weight: 600;
      }
      /* the type: 40/600 on its 44 line, 32 then 24 where its name would not hold, its ellipsis past that */
      .ws-big {
        overflow: hidden;
        font-size: 40px;
        font-weight: 600;
        line-height: 44px;
        letter-spacing: -0.02em;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .ws-big--m {
        font-size: 32px;
        letter-spacing: -0.015em;
      }
      .ws-big--s {
        font-size: 24px;
        letter-spacing: -0.01em;
      }
      .ws-when {
        margin-top: 4px;
        font-size: 13px;
        font-weight: 500;
        line-height: 20px;
        color: var(--fluvy-text-secondary);
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }
      /* the days ahead: its label, the line with a marker a day that has a collection, and its words under it */
      .ws-ahead {
        height: 20px;
        font-size: 13px;
        font-weight: 500;
        line-height: 20px;
        color: var(--fluvy-text-secondary);
        white-space: nowrap;
      }
      .ws-line {
        position: relative;
        height: 16px;
        margin-top: 8px;
      }
      .ws-line::before {
        content: '';
        position: absolute;
        left: 0;
        right: 0;
        top: 6px;
        height: 4px;
        border-radius: 2px;
        background: var(--fluvy-border);
      }
      /* a marker: the type's colour (several, side by side, on a day of several), set off the line and its neighbour
         by a ring of the card's fill, each colour edged halfway to its words' ink: no edge to see where the colour
         reads, one where a colour as typed would melt into the card (a cream on the light card, a black on the dark) */
      .ws-mark {
        position: absolute;
        top: 0;
        display: flex;
        width: ${MARK}px;
        height: ${MARK}px;
        overflow: hidden;
        border-radius: 6px;
        box-shadow: 0 0 0 2px var(--fluvy-card);
      }
      .ws-mark > span {
        flex: 1 1 0;
        background: var(--fluvy-accent);
        box-shadow: inset 0 0 0 1px
          color-mix(in srgb, var(--fluvy-accent-text) 50%, var(--fluvy-accent));
      }
      .ws-mark > :first-child {
        border-start-start-radius: inherit;
        border-end-start-radius: inherit;
      }
      .ws-mark > :last-child {
        border-start-end-radius: inherit;
        border-end-end-radius: inherit;
      }
      .ws-mark > .is-neutral {
        background: var(--fluvy-text-secondary);
        box-shadow: none;
      }
      .ws-scale {
        position: relative;
        height: 16px;
        margin-top: 4px;
        font-size: 12px;
        font-weight: 500;
        line-height: 16px;
        color: var(--fluvy-text-secondary);
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }
      .ws-scale > span {
        position: absolute;
        top: 0;
      }
      /* a row a type: an inner tile 60 tall, its circle 8 in, its end 16 from its end, 8 between two */
      .ws-rows {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .ws-row {
        position: relative;
        display: flex;
        align-items: center;
        gap: ${ROW_GAP}px;
        height: 60px;
        padding: 0 ${ROW_END}px 0 8px;
        border-radius: var(--fluvy-radius-lg);
        background: var(--fluvy-inset, var(--fluvy-page));
      }
      .ws-row--bare {
        padding-left: ${ROW_BARE}px;
      }
      /* at rest on the well, a circle of no colour wears the card's fill, as an inner tile's does */
      .ws-row > .fv-ico--neutral {
        background: var(--fluvy-card);
      }
      /* a type's glyph in a colour as typed (its accent marked so, TYPED) or as named reads as its words do: the colour
         where it reads, the step of it that does where it would not (a yellow on the light card, a black on the dark);
         the palette's tones read already */
      :host([exact-colors]) :is(.ws-row, .ws-tile) > .fv-ico--accent,
      :is(.ws-row, .ws-tile)[data-accent^='typed '] > .fv-ico--accent {
        --tone-ink: var(--fluvy-accent-text);
      }
      .ws-row.is-tinted {
        background: var(
          --fluvy-accent-rest-inner,
          color-mix(in srgb, var(--fluvy-accent-fill) 40%, var(--fluvy-inset, var(--fluvy-page)))
        );
        box-shadow: inset 0 0 0 1px var(--fluvy-accent-fill-border);
      }
      .ws-row.is-tinted > .fv-row__value {
        color: var(--fluvy-accent-text, var(--fluvy-accent));
      }
      /* out of reach: the page's fill in a dashed hairline, its words in the unavailable ink */
      .ws-row.is-unavailable {
        background: var(--fluvy-page);
        outline: 1px dashed var(--fluvy-unavailable-border);
        outline-offset: -1px;
      }
      .ws-row.is-unavailable .fv-row__title,
      .ws-row.is-unavailable .fv-row__sub,
      .ws-row.is-unavailable > .fv-row__value {
        color: var(--fluvy-unavailable);
      }
      .ws-row > .fv-tile__tap {
        border-radius: inherit;
      }
      /* the tile: a compact tile, the card itself */
      .ws-tile {
        display: flex;
        height: 76px;
      }
    `,
  ];

  private readonly head = new HeadFit(this);

  /** Each calendar's coming events as last read (`null`: its read failed), and what that read was asked for. */
  private events = new Map<string, readonly CalEvent[] | null>();
  private asked = '';
  /** The day and the reminder the card last drew: a minute that changes either draws it again. */
  private drawn = '';
  /** The palette it is drawn in (`readLook`): what its types' colours as typed are worn on. */
  private paletteKey = '';
  /** The hexes typed for its types this render, the sheet that wears them (`typedCss`) and what it last wrote it for. */
  private typed = new Set<string>();
  private readonly typedSheet = new CSSStyleSheet();
  private typedFor = '';

  constructor() {
    super();
    new Ticker(this, () => this.phase() !== this.drawn);
  }

  static override editor(): Promise<CardEditor> {
    return import('./waste-editor.js');
  }
  /** Home Assistant's own name for a card's list: a card pasted from another reads as its types. */
  static override aliases: AliasSpec = { keys: [{ from: 'entities', to: 'types' }] };

  static getStubConfig(hass: unknown): WasteCardConfig {
    // the house's sensors that count the days to a collection, as the integrations he names write them
    const states = (hass as HomeAssistant | undefined)?.states ?? {};
    const types = Object.values(states)
      .filter(({ entity_id, attributes }) => {
        const keys = Object.keys(attributes);
        return (
          entity_id.startsWith('sensor.') &&
          (keys.includes('days_until_collection_date') ||
            keys.includes('daysTo') ||
            (keys.includes('next_date') && keys.includes('days')))
        );
      })
      .slice(0, 4)
      .map(({ entity_id }) => entity_id);
    return { type: 'custom:fluvy-waste-card', types };
  }

  private get variant(): WasteVariant {
    return wasteVariant(this.config);
  }

  private items(): WasteType[] {
    return itemsOf<WasteType>(this.config?.types);
  }

  override getCardSize(): number {
    // its height in Home Assistant's rows of 50
    return Math.max(1, Math.ceil(wasteHeight(this.config ?? { type: '' }) / 50));
  }
  override getGridOptions(): LovelaceGridOptions {
    // the tile as a compact tile is: a third of a section at the least
    return this.variant === 'tile'
      ? { columns: 6, rows: 'auto', min_columns: 4 }
      : { columns: 12, rows: 'auto', min_columns: 6 };
  }

  /** Its head's line asked away, no reminder to say in its place (`wasteQuiet`): a head with nothing else is none. */
  protected override get quiet(): boolean {
    return wasteQuiet(this.config ?? { type: '' });
  }

  /* ---------- time ---------- */

  private now(): Date {
    const frozen = this.config?._now ? new Date(this.config._now) : null;
    return frozen && Number.isFinite(frozen.getTime()) ? frozen : new Date();
  }

  /** The day it is on the house's wall, and the minute of it. */
  private today(): { readonly day: number; readonly minute: number } {
    return wallDay(this.now(), wallZone(this.hass));
  }

  /** The day, and whether the evening or the morning of a reminder has begun: what the card draws differently by. */
  private phase(): string {
    const { day, minute } = this.today();
    const from = minuteOf(this.config?.reminder_from) ?? EVENING;
    const until = minuteOf(this.config?.reminder_until) ?? 0;
    return `${day}|${minute >= from}|${minute < until}`;
  }

  /* ---------- the calendars ---------- */

  /**
   * The calendars the types read, asked for their events from yesterday to a year on whenever the day changes or one
   * of them does (`stampOf`); the answers are the calendar card's, shared and kept five minutes.
   */
  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    const hass = this.hass;
    const ids = [
      ...new Set(
        this.items()
          .map(({ entity }) => entity)
          .filter((id) => id.startsWith('calendar.')),
      ),
    ];
    if (!hass || !ids.length) return;
    const now = this.now();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const key = `${start.getTime()}|${ids.map((id) => `${id}@${stampOf(hass, id)}`).join(',')}`;
    if (key === this.asked) return;
    this.asked = key;
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + READ_AHEAD);
    void fetchEvents(hass, ids, start, end).then(({ events, failed }) => {
      if (this.asked !== key) return;
      this.events = new Map(
        ids.map((id) => [
          id,
          failed.includes(id) ? null : events.filter((event) => event.calendar === id),
        ]),
      );
      this.requestUpdate();
    });
  }

  /** The palette it is drawn in, kept for its colours as typed. */
  protected override readLook(computed: CSSStyleDeclaration): void {
    this.paletteKey = computed.getPropertyValue(PALETTE_TOKEN).trim();
    super.readLook(computed);
  }

  /** A type in a colour as typed draws the first frame once what wears it is here, never in the palette's before. */
  protected override wearing(): Promise<void> | undefined {
    return (
      super.wearing() ??
      (this.items().some(({ color }) => asTyped(color)) && !typedChunk.settled
        ? typedChunk.fetch()
        : undefined)
    );
  }

  /** Its colours as typed, worn on the palette and in the mode it is drawn in once it has drawn them. */
  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    const hexes = [...this.typed];
    const mode = this.dark ? 'dark' : 'light';
    const key = `${this.paletteKey}|${mode}|${typedWorn()}|${hexes.join()}`;
    const root = this.renderRoot;
    if (key === this.typedFor || !(root instanceof ShadowRoot)) return;
    this.typedFor = key;
    this.typedSheet.replaceSync(typedCss(this.paletteKey, mode, hexes));
    // first: the sheet of the card's own colours stays its last
    if (!root.adoptedStyleSheets.includes(this.typedSheet))
      root.adoptedStyleSheets = [this.typedSheet, ...root.adoptedStyleSheets];
  }

  protected override watched(): readonly string[] {
    return this.items().map(({ entity }) => entity);
  }

  /* ---------- what it reads ---------- */

  /**
   * Each type as the card draws it: what it can read of its entity (`sensorDays`) or its calendar (its events from
   * today, those that say its `match`); its name — its own, else the words that told its next collection (a
   * calendar's), else its `match`, else its entity's; its glyph and colour its own, else its kind's (`kindOf`).
   */
  private drawnTypes(today: number): Drawn[] {
    const zone = wallZone(this.hass);
    this.typed = new Set();
    return this.items().map((item) => {
      const view = this.entity(item.entity);
      const calendar = view.domain === 'calendar';
      const events = calendar ? this.events.get(view.id) : undefined;
      const listed = events ? coming(calendarListed(events, zone), today, item.match) : [];
      const reading = calendar && isUsable(view) && events === undefined;
      const days = calendar
        ? [...new Set(listed.map(({ day }) => day))]
        : sensorDays(view, today, zone, item.match);
      const name =
        item.name !== undefined
          ? this.nameFor(view, item.name)
          : listed[0]?.words || item.match?.trim() || this.nameFor(view, undefined);
      const kind = kindOf(name, item.match ?? '', view.id);
      return {
        item,
        view,
        usable: isUsable(view) && (!calendar || events !== null),
        reading,
        name,
        glyph: item.icon ?? view.registryIcon ?? kind.glyph,
        accent: this.accentOf(item.color ?? kind.color),
        days,
      };
    });
  }

  /**
   * A type's colour as its `data-accent`: a hex or `rgb(…)` as typed (`TYPED`, its own family worn exactly; the
   * palette's tone of it until what wears it is here); a Home Assistant colour's name as the card's palette draws it, a
   * tone of the palette's (`heat`, `water`) by its ink (`colourOf`); none for the neutral or a word no colour answers to.
   */
  private accentOf(choice: unknown): string | undefined {
    if (asTyped(choice)) {
      const hex = this.accents.pick(choice);
      if (hex && typedWorn()) {
        this.typed.add(hex);
        return TYPED + hex;
      }
      // a colour typed once the card has drawn (in the editor): what wears it is fetched, the card drawn again
      if (!typedChunk.settled) void typedChunk.fetch().then(() => this.requestUpdate());
      return this.accents.item(hex);
    }
    if (typeof choice !== 'string') return undefined;
    const { tone, color } = colourOf(choice, (word) => this.accents.pick(word));
    return this.accents.item(
      tone && tone !== 'accent' ? this.accents.inkOf(tone) : (tone ?? color),
    );
  }

  /**
   * What the card says to put out where it is asked to (`reminder`): from the evening (`reminder_from`) the types
   * collected tomorrow, else on the day until `reminder_until` the types collected today; none at any other time.
   */
  private reminderOf(types: readonly Drawn[], today: number, minute: number): Reminder | undefined {
    if (this.config?.reminder !== true) return undefined;
    const on = (day: number): Drawn[] =>
      types.filter((type) => type.usable && type.days[0] === day);
    const from = minuteOf(this.config.reminder_from) ?? EVENING;
    const until = minuteOf(this.config.reminder_until);
    const tonight = minute >= from ? on(today + DAY) : [];
    if (tonight.length)
      return {
        word: this.t('waste.tonight'),
        short: this.t('waste.tonight_short'),
        day: today + DAY,
        types: tonight,
      };
    const now = until !== undefined && minute < until ? on(today) : [];
    return now.length
      ? { word: this.t('waste.now'), short: this.t('waste.now_short'), day: today, types: now }
      : undefined;
  }

  /* ---------- words ---------- */

  /**
   * The days to `day` from `today`: "Today", "Tomorrow", "In 4 days"; in lower case where they end a line ("in 4
   * days").
   */
  private relative(day: number, today: number, lower = false): string {
    const count = Math.round((day - today) / DAY);
    const language = this.hass?.language ?? 'en';
    const word =
      count === 0
        ? this.t('common.today')
        : count === 1
          ? this.t(lower ? 'time.tomorrow' : 'common.tomorrow')
          : plural(this.hass, 'time.in_days', count);
    return lower
      ? count === 0
        ? word.toLocaleLowerCase(language)
        : word
      : word.charAt(0).toLocaleUpperCase(language) + word.slice(1);
  }

  /**
   * A day as the clock and the calendar write it, longest first: "Monday 30 November", "Monday 30 Nov", "Mon 30 Nov",
   * "30 Nov" (in the order the house writes a date, a language's own month).
   */
  private dates(day: number): readonly string[] {
    const language = this.hass?.locale?.language ?? this.hass?.language ?? 'en';
    const format = { language, locale: dateLocale(this.hass, clock12(this.hass)), timeZone: 'UTC' };
    const date = new Date(day);
    return (['full', 'medium', 'short', 'tiny'] as const).map((style) => {
      const text = dateText(date, format, style);
      return text.charAt(0).toLocaleUpperCase(language) + text.slice(1);
    });
  }

  /** The first of `forms` that holds `room` in the words' class `cls`, else the last. */
  private fitted(cls: string, forms: readonly string[], room: number): string {
    return (
      forms.find((form) => this.head.ruler.width(cls, form) <= room) ??
      forms[forms.length - 1] ??
      ''
    );
  }

  /* ---------- drawing ---------- */

  protected override renderCard(): TemplateResult {
    const { day: today, minute } = this.today();
    this.drawn = this.phase();
    const types = this.drawnTypes(today);
    const reminder = this.reminderOf(types, today, minute);
    if (this.variant === 'tile') return this.renderTile(types, today, reminder);
    const config = this.config ?? { type: '' };
    const w = this.contentWidth;
    const parts = wasteParts(config);
    const usable = types.filter((type) => type.usable && type.days.length);
    const next = usable.length
      ? Math.min(...usable.map(({ days }) => days[0] as number))
      : undefined;
    const due = usable.filter((type) => type.days[0] === next);
    const shown =
      reminder ?? (next === undefined ? undefined : { word: '', short: '', day: next, types: due });
    return html`<article class="fv-card ws-card" data-card>
      ${this.renderHead(types, reminder, parts.next, w)}
      ${
        !types.length
          ? this.head.empty('trash', this.t('waste.empty'), this.t('waste.empty_hint'), w)
          : html`${parts.next ? this.renderNext(shown, reminder, today, w) : nothing}
            ${parts.timeline ? this.renderTimeline(types, today, w) : nothing}
            ${parts.rows ? this.renderRows(types, today, w) : nothing}`
      }
    </article>`;
  }

  /**
   * The head: the card's circle (the bin in its tone; quiet while no type can be read), its title, and under it the
   * person's own line or the house's name — where the next collection is not shown, the reminder in its place, in the
   * type's colour.
   */
  private renderHead(
    types: readonly Drawn[],
    reminder: Reminder | undefined,
    panel: boolean,
    w: number,
  ): TemplateResult {
    const title = this.config?.title ?? this.t('waste.title');
    const said =
      reminder && !panel
        ? `${reminder.word} · ${namesOf(
            this.hass,
            reminder.types.map(({ name }) => name),
          )}`
        : undefined;
    const place = this.hass?.config?.['location_name'];
    const own = this.subtitle(typeof place === 'string' ? place : '');
    const fitted = this.head.fit({
      width: w,
      title,
      sub: said ?? own.sub,
      shorter: said ? [] : own.shorter,
    });
    const word = reminder?.word ?? '';
    const sub =
      said && fitted.sub.startsWith(word)
        ? html`<span class="ws-said" data-accent=${reminder?.types[0]?.accent ?? nothing}
              >${word}</span
            >${fitted.sub.slice(word.length)}`
        : fitted.sub;
    const dead = types.length > 0 && types.every((type) => !type.usable && !type.reading);
    return head({
      icon: fitted.icon ? (this.config?.icon ?? 'trash') : null,
      small: fitted.small,
      tone: dead ? 'off' : toneOf(this.config),
      title,
      // the card's own title, or the person's: a name, which may end in its ellipsis in half a section
      name: true,
      sub,
      cut: fitted.cut,
      // a card of many: its head answers only what its config says
      ...this.headActions(undefined),
    });
  }

  /**
   * The next collection: its label ("Next collection", or the reminder's words in the type's colour on the type's
   * wash; tracked, else untracked, else its short word: "Next", "Tonight", else none), the types collected then in
   * large type (40, else 32 or 24 where their names would not hold, their names ending in an ellipsis past that), and
   * its day with the days to go ("Monday 30 November · in 4 days"), giving way from its date's long form to the days
   * alone.
   */
  private renderNext(
    shown: Reminder | undefined,
    reminder: Reminder | undefined,
    today: number,
    w: number,
  ): TemplateResult {
    const room = w - PANEL_SIDES;
    const ruler = this.head.ruler;
    const captions = reminder
      ? [reminder.word, reminder.short]
      : [this.t('waste.next'), this.t('waste.next_short')];
    const forms = captions.flatMap((words) => [
      { words, untracked: false },
      { words, untracked: true },
    ]);
    // a label that holds in none of its forms leaves its line empty, never two
    const caption = forms.find(
      ({ words, untracked }) =>
        ruler.width(untracked ? 'fv-label fv-label--untracked' : 'fv-label', words) <= room,
    );
    const names = shown
      ? namesOf(
          this.hass,
          shown.types.map(({ name }) => name),
        )
      : '—';
    const big = BIG.find((cls) => ruler.width(cls, names) <= room) ?? BIG[BIG.length - 1];
    const when = shown
      ? (() => {
          const rel = this.relative(shown.day, today, true);
          const dates = this.dates(shown.day);
          return this.fitted(
            'ws-when',
            [...dates.map((date) => `${date} · ${rel}`), rel, dates[dates.length - 1] ?? ''],
            room,
          );
        })()
      : '—';
    const accent = reminder?.types[0]?.accent;
    return html`<div
      class="ws-next ${reminder ? 'is-tinted' : ''}"
      data-accent=${accent ?? nothing}
    >
      ${label(caption?.words ?? '', caption?.untracked)}
      <p class=${big} data-name>${names}</p>
      <p class="ws-when">${when}</p>
    </div>`;
  }

  /**
   * The days ahead (`days`, 14 where it says none): its label, a line from today to the last of them with a marker on
   * each day that has a collection — in its type's colour, side by side on a day of several — and under it today, the
   * middle day and the last.
   */
  private renderTimeline(types: readonly Drawn[], today: number, w: number): TemplateResult {
    const asked = Math.round(Number(this.config?.days ?? DAYS));
    const span = Number.isFinite(asked) ? Math.min(MOST_DAYS, Math.max(LEAST_DAYS, asked)) : DAYS;
    const at = (offset: number): number => Math.round(MARK / 2 + (offset / span) * (w - MARK));
    const byDay = new Map<number, Drawn[]>();
    for (const type of types)
      if (type.usable)
        for (const day of type.days) {
          const offset = Math.round((day - today) / DAY);
          if (offset <= span) byDay.set(offset, [...(byDay.get(offset) ?? []), type]);
        }
    const marks = [...byDay].sort(([a], [b]) => a - b);
    const said = marks
      .flatMap(([offset, on]) =>
        on.map(({ name }) => `${name} · ${this.relative(today + offset * DAY, today, true)}`),
      )
      .join(', ');
    // its label where it holds the column (the scale says the span where it does not); its words under the line
    // where they hold beside each other, the middle day's first to go
    const ruler = this.head.ruler;
    const label =
      span === DAYS
        ? this.t('waste.two_weeks')
        : plural(this.hass, 'calendar.next_days', span, { count: span });
    const now = this.t('common.today').toLocaleLowerCase(this.hass?.language ?? 'en');
    const middle = Math.floor(span / 2);
    const [first, half, last] = [now, `+${middle}`, `+${span}`].map((words) =>
      ruler.width('ws-scale', words),
    ) as [number, number, number];
    const todaySaid = first + SCALE_GAP <= w - last;
    const centre = at(middle);
    const middleSaid =
      todaySaid &&
      first + SCALE_GAP <= centre - half / 2 &&
      centre + half / 2 + SCALE_GAP <= w - last;
    return html`<div>
      <p class="ws-ahead">${ruler.width('ws-ahead', label) <= w ? label : ''}</p>
      <div
        class="ws-line"
        role="img"
        aria-label=${said || this.t('waste.no_date')}
        data-measure="drawn"
      >
        ${marks.map(
          ([offset, on]) =>
            html`<span class="ws-mark" style="left:${at(offset) - MARK / 2}px"
              >${on.map(
                ({ accent }) =>
                  html`<span
                    class=${accent ? '' : 'is-neutral'}
                    data-accent=${accent ?? nothing}
                  ></span>`,
              )}</span
            >`,
        )}
      </div>
      <div class="ws-scale" aria-hidden="true" data-measure="drawn">
        ${todaySaid ? html`<span style="left:0">${now}</span>` : nothing}
        ${
          middleSaid
            ? html`<span style="left:${centre}px;transform:translateX(-50%)">+${middle}</span>`
            : nothing
        }
        <span style="right:0">+${span}</span>
      </div>
    </div>`;
  }

  /**
   * How the rows share the column: their circles and their ends where every name keeps 96 (or the whole of a shorter
   * one) and every line its shortest form; else without the circles; else their ends said at the start of their lines,
   * the circles back where that leaves the names and the ends their room; else neither, a line's day alone where not
   * even its end holds.
   */
  private rowsLayout(
    rows: readonly {
      readonly name: string;
      readonly end: string;
      readonly lines: readonly string[];
    }[],
    w: number,
  ): RowsLayout {
    const ruler = this.head.ruler;
    const holds = ({ circles, ends }: RowsLayout): boolean =>
      rows.every(({ name, end, lines }) => {
        const tail = ends && end ? ruler.width('fv-row__value', end) + ROW_GAP : 0;
        const room = w - (circles ? ROW_CIRCLE : ROW_BARE) - ROW_END - tail;
        // its line's shortest form: its day's, or its end's words where they join it (its day alone the last resort)
        const shortest = ends || end === '—' ? (lines.at(-1) ?? '') : end;
        return (
          room >= Math.min(ROW_NAME_MIN, ruler.width('fv-row__title', name)) &&
          ruler.width('fv-row__sub', shortest) <= room
        );
      });
    const layouts: readonly RowsLayout[] = [
      { circles: true, ends: true },
      { circles: false, ends: true },
      { circles: true, ends: false },
    ];
    return layouts.find(holds) ?? { circles: false, ends: false };
  }

  /**
   * A row a type, in the order asked (`sort`: the soonest first, a type with no day after those with one): its glyph
   * in its colour, its name, its day ("Monday 30 November", giving way to its short forms), and at its end the days to
   * go in its colour ("In 4 days"; its date where `label: date`, the days to go then in its line), the row washed in
   * its colour. A type that cannot be read says why in its line and a dash at its end; one out of reach is dashed.
   */
  private renderRows(types: readonly Drawn[], today: number, w: number): TemplateResult {
    const byDate = this.config?.sort !== 'none';
    const order = byDate
      ? [...types].sort(
          (a, b) =>
            (a.days[0] ?? Number.POSITIVE_INFINITY) - (b.days[0] ?? Number.POSITIVE_INFINITY),
        )
      : types;
    const dated = this.config?.label === 'date';
    const rows = order.map((type) => {
      const next = type.usable ? type.days[0] : undefined;
      if (next === undefined) {
        const why = type.reading
          ? '—'
          : type.usable
            ? this.t('waste.no_date')
            : type.view.domain === 'calendar' && isUsable(type.view)
              ? this.t('state.unavailable')
              : stateWord(this.hass, type.view);
        return { type, name: type.name, end: '—', lines: [why], tiny: why, said: why };
      }
      const [full = '', medium = '', short = '', tiny = ''] = this.dates(next);
      const rel = this.relative(next, today);
      // its day's shortest form (`tiny`) is what its line says last where its end joins it
      return dated
        ? { type, name: type.name, end: short, lines: [rel], tiny, said: `${rel} · ${full}` }
        : {
            type,
            name: type.name,
            end: rel,
            lines: [full, medium, short, tiny],
            tiny,
            said: `${rel} · ${full}`,
          };
    });
    const layout = this.rowsLayout(rows, w);
    const quiet = this.looksQuiet;
    const ruler = this.head.ruler;
    const placed = rows.map((row) => ({
      ...row,
      room:
        w -
        (layout.circles ? ROW_CIRCLE : ROW_BARE) -
        ROW_END -
        (layout.ends ? ruler.width('fv-row__value', row.end) + ROW_GAP : 0),
      forms:
        layout.ends || row.end === '—'
          ? row.lines
          : [...row.lines.map((line) => `${row.end} · ${line}`), row.end, row.tiny],
    }));
    // every row's day in one form: the longest every line holds ("Mon 30 Nov" in each where one would cut a Wednesday)
    const form = Math.max(
      0,
      ...placed.map(({ forms, room }) => {
        const at = forms.findIndex((one) => ruler.width('fv-row__sub', one) <= room);
        return at < 0 ? forms.length - 1 : at;
      }),
    );
    return html`<div class="ws-rows">
      ${placed.map(({ type, name, end, forms, said }, index) => {
        const line = forms[Math.min(form, forms.length - 1)] ?? '';
        const out = !type.usable && !type.reading;
        const dashed = out && !quiet;
        const tone: Tone = dashed ? 'off' : type.accent ? 'accent' : 'neutral';
        const glyph = dashed && type.view.status === 'missing' ? 'ban' : type.glyph;
        const { onTap, onHold } = this.pressOf(
          type.item,
          type.view.id,
          MORE_INFO,
          MORE_INFO,
          '',
          `:${index}`,
        );
        return html`<div
          class="ws-row ${layout.circles ? '' : 'ws-row--bare'} ${type.accent && !out ? 'is-tinted' : ''} ${
            dashed ? 'is-unavailable' : ''
          }"
          data-accent=${(!out && type.accent) || nothing}
        >
          ${layout.circles ? ico(glyph, tone) : nothing}
          <span class="fv-row__text"
            ><span class="fv-row__title" data-name>${name}</span
            ><span class="fv-row__sub">${line}</span></span
          >
          ${layout.ends ? html`<span class="fv-row__value">${end}</span>` : nothing}
          ${onTap || onHold ? pressCover(`${name} · ${said}`, onTap, onHold) : nothing}
        </div>`;
      })}
    </div>`;
  }

  /**
   * The tile (76): the next collection's glyph in its colour (the card's where it has none), the types collected then,
   * and the days to go with its day ("In 4 days · Mon 30 Nov", giving way from its end), or the reminder's words on the
   * type's wash. Its tap and hold are the card's, else the next type's details.
   */
  private renderTile(
    types: readonly Drawn[],
    today: number,
    reminder: Reminder | undefined,
  ): TemplateResult {
    const usable = types.filter((type) => type.usable && type.days.length);
    const next = usable.length
      ? Math.min(...usable.map(({ days }) => days[0] as number))
      : undefined;
    const due = reminder?.types ?? usable.filter((type) => type.days[0] === next);
    const first = due[0] ?? types[0];
    const dead = types.length > 0 && types.every((type) => !type.usable && !type.reading);
    const dashed = dead && !this.looksQuiet;
    const name = due.length
      ? namesOf(
          this.hass,
          due.map((type) => type.name),
        )
      : (this.config?.title ?? this.t('waste.title'));
    // its line's forms, longest first: the reminder and its short word, the days to go with the day (then the day
    // alone, a value never cut), or what it lacks
    const forms: readonly string[] = reminder
      ? [reminder.word, reminder.short]
      : next !== undefined
        ? (() => {
            const rel = this.relative(next, today);
            const [, , short = '', tiny = ''] = this.dates(next);
            return [`${rel} · ${short}`, `${rel} · ${tiny}`, rel, tiny];
          })()
        : [
            dead && first
              ? stateWord(this.hass, first.view)
              : types.length && types.every((type) => type.reading)
                ? '—'
                : this.t(types.length ? 'waste.no_date' : 'waste.empty'),
          ];
    // the circle gives its room to the words where their shortest form would not hold beside it
    const sides = Math.max(0, this.width - TILE_SIDES);
    const circle = this.head.ruler.width(TILE_STATE, forms.at(-1) ?? '') <= sides - TILE_CIRCLE;
    const line = this.fitted(TILE_STATE, forms, circle ? sides - TILE_CIRCLE : sides);
    const accent = dead ? undefined : (reminder?.types[0] ?? due[0])?.accent;
    const { onTap, onHold } = this.pressOf(this.config, first?.view.id);
    const glyph = dashed && first?.view.status === 'missing' ? 'ban' : (due[0]?.glyph ?? 'trash');
    return html`<article
      class="fv-tile fv-tile--compact ws-tile ${reminder ? 'is-tinted' : ''} ${
        dashed ? 'fv-tile--off is-unavailable' : ''
      }"
      data-card
      data-accent=${accent ?? nothing}
    >
      ${circle ? ico(this.config?.icon ?? glyph, dashed ? 'off' : toneOf(this.config)) : nothing}
      <div class="fv-tile__text">
        <h3 class="fv-tile__name" data-name>${name}</h3>
        <p class="fv-tile__state">${line}</p>
      </div>
      ${onTap || onHold ? pressCover(`${name} · ${line}`, onTap, onHold) : nothing}
    </article>`;
  }
}
