import {
  formatDate,
  formatTime,
  localize,
  plural,
  relativeTime,
  strings,
  type ActionConfig,
  type HomeAssistant,
} from '@fluvy/core';
import {
  baseStyles,
  emptyState,
  fitPills,
  icon,
  label,
  pressCover,
  round,
  sheetStyles,
  type Tone,
} from '@fluvy/ui';
import {
  LitElement,
  css,
  html,
  nothing,
  type CSSResultGroup,
  type PropertyValues,
  type TemplateResult,
} from 'lit';
import { chipRow } from '../../shared/chips.js';
import { fitLine, TextRuler } from '../../shared/fit.js';
import { FontsSettled } from '../../shared/fonts.js';
import { LaidWidth } from '../../shared/laid.js';
import { openSheet, sheetDialog, sheetInsets } from '../../shared/sheet-insets.js';
import { bindAction, namesRow, offered } from '../actions.js';
import type { AlertResult, AlertsState } from '../engine.js';
import {
  countWords,
  culpritText,
  culprits,
  groupsOf,
  lasted,
  messageOf,
  rowArea,
  rowGlyph,
  rowName,
  rowState,
  type LookContext,
  type RowGroup,
} from '../look.js';
import {
  snoozeAlert,
  SNOOZE_CHOICES,
  SNOOZE_WORDS,
  type AlertMemory,
  type SnoozeChoice,
} from '../memory.js';
import type { AlertAction, AlertButton } from '../model.js';
import { plain, type NotificationItem } from '../notifications.js';
import { SEVERITY_TONE } from '../severity.js';
import type { CulpritWords } from '../words.js';

const s = strings('alerts');

/** What the sheet asks of the card that opened it. */
export interface SheetHost {
  /** The overview's title (the card's). */
  title(): string;
  /** An alert as the card draws it: its name, glyph, tone and own colour. */
  look(result: AlertResult): {
    readonly name: string;
    readonly glyph: string;
    readonly tone: Tone;
    readonly accent: string | undefined;
  };
  context(): LookContext;
  memory(): AlertMemory;
  /** Runs an action as the card would (Home Assistant's own, its confirmation handed to it). */
  run(action: ActionConfig, entity?: string): void;
  /** A tap that waits for a second where a double tap is set (the card's `tapper`, #179). */
  tapper(of: unknown, at: string, tap: () => void, double: (() => void) | undefined): () => void;
  /** The card's colours, adopted into the sheet's own root. */
  adopt(root: ShadowRoot): void;
  /** The sheet is closed: the card may step aside now if all is clear. */
  closed(): void;
}

/** A tap must clear the scrim's own opening tap; how long the sheet takes to leave; how long a button stays armed. */
const GUARD_MS = 350;
const LEAVE_MS = 200;
const ARMED_MS = 4000;
const MINUTE = 60_000;
/** A row's circle and the gap after it; a button's sides (as `fitPills()` gives them). */
const CIRCLE = 56;
const BUTTON_SIDES = 28;
/** The least a row's name keeps beside its end before every row gives its circle to its name. */
const NAME_MIN = 96;
/** Two lines of a row's words, less what wrapping by words loses. */
const TWO_LINES = 1.8;

/** The widest word of a text, as `width` measures it: what a line that wraps between words must hold. */
const widestWord = (text: string, width: (text: string) => number): number =>
  Math.max(0, ...text.split(/\s+/).map(width));

/** One row of an alert, read before it is drawn (the rows give their circles together). */
interface RowView {
  readonly group: RowGroup;
  readonly name: string;
  readonly state: string;
  /** What the alert says of the row's entity, or of its source's item, whole under its name (#184, #344). */
  readonly message: string;
  readonly button: AlertButton | undefined;
  readonly id: string;
  readonly armed: boolean;
  readonly words: string;
  /** The button as its glyph alone: its words gave way to the state beside it. */
  readonly glyph: boolean;
  /** The state said first under the name: at the row's end it would leave the count there no room. */
  readonly under: boolean;
  readonly value: string;
  readonly end: number;
}

/**
 * What the dialog keeps to itself, sitting in a popup (Bubble Card's) that closes on a window's Escape and slides closed
 * from a touch on itself: Escape closes the sheet alone, and a touch that starts in the sheet is the sheet's.
 */
const keepEscape = (event: KeyboardEvent): void => {
  if (event.key === 'Escape') event.stopPropagation();
};
const keepTouch = { handleEvent: (event: Event): void => event.stopPropagation(), passive: true };

/** What Home Assistant answers in a dialog of its own: the sheet steps aside before it opens. */
const opensDialog = (action: ActionConfig): boolean =>
  ['more-info', 'navigate', 'url', 'assist', 'fire-dom-event'].includes(action.action) ||
  Boolean(action.confirmation);

/** How long Home Assistant's Markdown may take to be defined once its card is asked for: past it, a message says its words. */
const MARKDOWN_WAIT = 4000;

/**
 * Home Assistant's `ha-markdown`, which it defines with its Markdown card (#344): asked for once a page through the card
 * helpers (making a Markdown card loads it), true once defined. False where there are no helpers, or when it is not
 * defined within `MARKDOWN_WAIT`; then the next ask tries again.
 */
let markdownDefined: Promise<boolean> | undefined;
function haMarkdown(): Promise<boolean> {
  if (customElements.get('ha-markdown')) return Promise.resolve(true);
  if (typeof window.loadCardHelpers !== 'function') return Promise.resolve(false);
  markdownDefined ??= (async () => {
    const helpers = (await window.loadCardHelpers?.().catch(() => undefined)) as
      { createCardElement?: (config: Record<string, unknown>) => unknown } | undefined;
    helpers?.createCardElement?.({ type: 'markdown', content: '' });
    const defined = await Promise.race([
      customElements.whenDefined('ha-markdown').then(() => true),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), MARKDOWN_WAIT)),
    ]);
    if (!defined) markdownDefined = undefined;
    return defined;
  })();
  return markdownDefined;
}

/** Whether this person must be asked before the action runs: it asks, and they are not exempted. */
function asks(action: AlertAction, hass: HomeAssistant | undefined): boolean {
  const confirmation = action['confirmation'];
  if (!confirmation) return false;
  if (typeof confirmation !== 'object') return true;
  const exempt = (confirmation as { exemptions?: readonly { user?: string }[] }).exemptions;
  return !exempt?.some((entry) => entry.user === hass?.user?.id);
}

/** The text an action's own confirmation says, when it says one. */
const confirmText = (action: AlertAction): string => {
  const confirmation = action['confirmation'];
  return typeof confirmation === 'object' &&
    confirmation &&
    typeof (confirmation as { text?: unknown }).text === 'string'
    ? (confirmation as { text: string }).text
    : '';
};

/**
 * The alerts' sheet, a modal bottom sheet (as the schedule sheet is), fetched the first time an alert is opened:
 *
 * - an alert: its rows — what matched, by device when it counts devices — each with its state, where it is and how
 *   long ("Kitchen · for 2 h"), its row's button (Lock, Close, Install, Dock, Acknowledge), the row's tap and hold;
 *   then the alert's own buttons ("Lock all", asked first in the sheet itself) and Snooze — an hour, eight, until
 *   tomorrow morning, until it changes. A button that clears the last match leaves the sheet saying "All clear" (the
 *   card steps aside once it closes);
 * - the overview (the card's hold): every alert, those that need a look, the snoozed ones (Wake) and the clear ones;
 * - a notification's message whole (#344), opened from its row (a split alert's tile opens it at once), with its row's
 *   button beside Close.
 *
 * Escape, the scrim and the close round close it, the focus going back where it came from; while it is open, the
 * times it says move on with the minute. `docked` draws it in the flow (the playground).
 */
export class FluvyAlertsSheet extends LitElement {
  static override styles: CSSResultGroup = [
    ...baseStyles,
    sheetStyles.devices,
    sheetDialog,
    css`
      :host(:not([docked])) {
        display: contents;
      }
      .fv-sheet__head {
        height: auto;
        min-height: 44px;
      }
      .fv-sheet__head > .fv-card__titles {
        flex: 1 1 auto;
        min-width: 0;
      }
      /* what the head and a row say under a name is never cut: it takes a second line (a row's 60 holds two) */
      .fv-sheet__head .fv-card__sub,
      .as-rows .fv-row__sub:not([data-name]) {
        white-space: normal;
      }
      /* why an alert could not be read (#327) may quote a pattern longer than the line */
      .fv-sheet__head .fv-card__sub {
        overflow-wrap: anywhere;
      }
      /* an entity's message (#184) is said whole, in the text's ink over where and how long: its row grows with it */
      .as-rows .fv-row:has(> .fv-row__text > .as-message) {
        height: auto;
        min-height: 60px;
        padding-block: 10px;
      }
      .as-message {
        color: var(--fluvy-text);
        overflow-wrap: anywhere;
      }
      .fv-sheet__title {
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
      }
      .as-rows,
      .as-empty {
        margin-top: 16px;
      }
      /* a row's button is raised over its press, beside it: a 36 pill in a 44 hit */
      .as-hit {
        all: unset;
        position: relative;
        z-index: 1;
        display: inline-flex;
        flex: 0 0 auto;
        align-items: center;
        height: 44px;
        cursor: pointer;
      }
      .as-hit > .fv-btn {
        height: 36px;
        font-size: 14px;
      }
      .as-hit:focus-visible {
        outline: none;
      }
      .as-hit:focus-visible > .fv-btn {
        outline: 2px solid var(--fluvy-accent);
        outline-offset: 2px;
      }
      .as-value {
        color: var(--tone-ink);
      }
      .as-snooze {
        margin-top: 24px;
      }
      .as-snooze > .fv-label {
        margin: 0 0 8px;
      }
      .as-snooze > .fv-chips {
        margin-top: 0;
      }
      /* a notification's message whole (#344), in the text's ink: Home Assistant's Markdown, or its words line by line */
      .as-message-text {
        display: block;
        margin: 16px 0 0;
        font-size: 15px;
        line-height: 24px;
        color: var(--fluvy-text);
        white-space: pre-line;
        overflow-wrap: anywhere;
        user-select: text;
        --markdown-link-color: var(--fluvy-accent-text);
      }
      ha-markdown.as-message-text {
        white-space: normal;
      }
      .as-note {
        margin: 16px 0 0;
        font-size: 13px;
        font-weight: 500;
        line-height: 20px;
        text-align: center;
        color: var(--fluvy-text-secondary);
      }
      /* the footer: buttons sharing one width, two a row (one a row where a label would not hold half, on two lines
         where it would not hold the whole: fv-btn--wraps) */
      .as-actions {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 16px;
        margin-top: 24px;
      }
      .as-actions--one {
        grid-template-columns: minmax(0, 1fr);
      }
      .as-actions .fv-btn {
        width: 100%;
        min-width: 0;
        padding-inline: 8px;
      }
      .as-actions > .as-wide {
        grid-column: 1 / -1;
      }
    `,
    sheetInsets,
  ];

  static override properties = {
    hass: { attribute: false },
    state: { attribute: false },
    words: { attribute: false },
    card: { attribute: false },
    docked: { type: Boolean, reflect: true },
    key_: { state: true },
    from_: { state: true },
    snoozing_: { state: true },
    armed_: { state: true },
    leaving_: { state: true },
    error_: { state: true },
    tick_: { state: true },
    note_: { state: true },
    markdown_: { state: true },
  };

  declare hass?: HomeAssistant;
  /** Every alert as the card has it now. */
  declare state: AlertsState | undefined;
  /** What the alerts say of their entities (#184), as the card read them for its last render. */
  declare words: CulpritWords | undefined;
  declare card: SheetHost | undefined;
  /** Draws the sheet in the flow instead of in a modal dialog (the playground). */
  declare docked: boolean;
  /** The alert shown, by key; '' the overview; null closed. */
  declare key_: string | null;
  /** Opened from the overview: the head goes back to it. */
  declare from_: boolean;
  declare snoozing_: boolean;
  /** The button tapped once that asks to be tapped again, by its place. */
  declare armed_: string;
  declare leaving_: boolean;
  declare error_: string;
  /** The minute, while the sheet is open: what says how long moves on. */
  declare tick_: number;
  /** The notification whose message is shown in its alert's sheet, by its id (#344); '' none. */
  declare note_: string;
  /** Home Assistant's Markdown is defined on the page: a message is drawn as its drawer draws it. */
  declare markdown_: boolean;

  /** Widths laid out by the browser in the sheet's own classes. */
  private readonly ruler = new TextRuler(() => this.renderRoot as ParentNode | undefined);
  private openedBy: HTMLElement | undefined;
  private openedAt = 0;
  private leaveTimer = 0;
  private armTimer = 0;
  private clock = 0;
  /** The notification whose message was shown last: Home Assistant's Markdown is asked for as one opens. */
  private noted = '';

  constructor() {
    super();
    this.docked = false;
    this.key_ = null;
    this.from_ = false;
    this.snoozing_ = false;
    this.armed_ = '';
    this.leaving_ = false;
    this.error_ = '';
    this.tick_ = 0;
    this.note_ = '';
    this.markdown_ = false;
    new FontsSettled(this, () => {
      this.ruler.clear();
      fitPills(this.renderRoot, true);
      this.requestUpdate();
    });
    // drawn for the design's 360 before it is laid out (and, on a slow device, still when its fonts settle): drawn
    // again for the width it was given, so its rows give their circles and shorten their lines in a narrow column
    new LaidWidth(
      this,
      () => this.renderRoot.querySelector('.fv-sheet'),
      () => this.room,
    );
  }

  get isOpen(): boolean {
    return this.key_ !== null && !this.leaving_;
  }

  /** Opens the sheet on an alert (its key), or on the overview (none); `openedBy` gets the focus back. */
  open(key: string | undefined, openedBy?: HTMLElement): void {
    clearTimeout(this.leaveTimer);
    this.leaveTimer = 0;
    this.openedBy = openedBy;
    this.key_ = key ?? '';
    this.from_ = false;
    this.snoozing_ = false;
    this.note_ = '';
    this.error_ = '';
    this.disarm();
    this.leaving_ = false;
    this.openedAt = performance.now();
    clearInterval(this.clock);
    this.clock = window.setInterval(() => {
      this.tick_ += 1;
    }, MINUTE);
  }

  /** Leaves; safe to call at any time. */
  close(): void {
    this.disarm();
    if (this.key_ === null || this.leaving_) return;
    if (this.docked) {
      this.snoozing_ = false;
      return;
    }
    this.leaving_ = true;
    this.leaveTimer = window.setTimeout(() => this.finishClose(), LEAVE_MS);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.renderRoot instanceof ShadowRoot) this.card?.adopt(this.renderRoot);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.finishClose();
  }

  /** The end of every way out: no alert, no dialog, no clock, the focus back where it came from. */
  private finishClose(): void {
    clearTimeout(this.leaveTimer);
    this.leaveTimer = 0;
    clearInterval(this.clock);
    this.clock = 0;
    this.disarm();
    const wasOpen = this.key_ !== null;
    const opener = this.openedBy;
    this.openedBy = undefined;
    this.leaving_ = false;
    this.snoozing_ = false;
    this.note_ = '';
    this.key_ = null;
    const dialog = this.renderRoot.querySelector('dialog');
    if (dialog?.open) dialog.close();
    if (wasOpen) {
      this.card?.closed();
      if (opener?.isConnected) opener.focus();
    }
  }

  protected override willUpdate(changed: PropertyValues): void {
    if (changed.has('card') && this.renderRoot instanceof ShadowRoot)
      this.card?.adopt(this.renderRoot);
    // a notification dismissed, here or elsewhere, takes its message with it (#344)
    const alert = this.state?.alerts.find((one) => one.key === this.key_);
    if (this.note_ && !alert?.rows.some((row) => row.id === this.note_)) this.note_ = '';
    // Home Assistant's Markdown, asked for as a message opens
    const note = alert ? this.noteOf(alert)?.id : undefined;
    if (note && note !== this.noted && !this.markdown_)
      void haMarkdown().then((defined) => {
        this.markdown_ = defined;
      });
    this.noted = note ?? '';
  }

  protected override updated(changed: PropertyValues): void {
    const dialog = this.renderRoot.querySelector('dialog');
    if (dialog && !dialog.open && this.key_ !== null && !this.leaving_) openSheet(this, dialog);
    if (changed.has('key_') && this.key_ !== null && !this.docked)
      requestAnimationFrame(() =>
        this.renderRoot.querySelector<HTMLElement>('.fv-sheet__head button')?.focus(),
      );
    fitPills(this.renderRoot);
  }

  private onDialogClick(event: MouseEvent): void {
    if (event.target !== event.currentTarget) return; // only the scrim closes
    if (performance.now() - this.openedAt >= GUARD_MS) this.close();
  }

  private disarm(): void {
    clearTimeout(this.armTimer);
    this.armTimer = 0;
    this.armed_ = '';
  }

  /** The sheet's content width (its 16 sides off), the design's 360 before it is laid out. */
  private get room(): number {
    const sheet = this.renderRoot.querySelector<HTMLElement>('.fv-sheet');
    const laid = sheet?.clientWidth ?? 0;
    return laid > 0 ? laid - 32 : 360;
  }

  private context(): LookContext {
    const context = this.card?.context();
    return {
      hass: this.hass,
      sources: context?.sources,
      now: context?.now ?? Date.now(),
      words: this.words,
    };
  }

  /* ---------- what a tap does ---------- */

  /** A notification an alert lists, by its id (#344). */
  private notification(result: AlertResult, id: string): NotificationItem | undefined {
    return result.definition.source === 'notifications' && result.rows.some((row) => row.id === id)
      ? this.context().sources?.notifications?.item(id)
      : undefined;
  }

  /**
   * The notification whose message an alert's sheet shows: the one opened from its row, else a split alert's own (its
   * tile opens it at once, unless the alert's row tap is its own).
   */
  private noteOf(result: AlertResult): NotificationItem | undefined {
    const id = this.note_ || (result.definition.rowAction ? '' : (result.entity ?? ''));
    return id ? this.notification(result, id) : undefined;
  }

  /** Runs an action as the card would; one Home Assistant answers in a dialog of its own closes the sheet first. */
  private run(action: ActionConfig, entity?: string): void {
    if (opensDialog(action)) this.close();
    this.card?.run(action, entity);
  }

  /**
   * A button of the alert's: tapped once, one that asks first arms (it says to tap again, and the action's own words
   * where it has them); tapped again, or one that never asks, it runs on what the alert matches now — `row` being the
   * row's own; the alert's own button that names the row, once for each of its rows (Dismiss all, #344).
   */
  private press(id: string, button: AlertButton, result: AlertResult, row?: string): void {
    const action = button.tap_action;
    if (asks(action, this.hass) && this.armed_ !== id) {
      this.disarm();
      this.armed_ = id;
      this.armTimer = window.setTimeout(() => this.disarm(), ARMED_MS);
      return;
    }
    this.disarm();
    const ids = result.rows.map((one) => one.id);
    const matched = ids.filter((one) => one in (this.hass?.states ?? {}));
    const states = result.definition.source === 'states';
    for (const one of row === undefined && namesRow(action) ? ids : [row]) {
      const bound = bindAction(action, { matched, ...(one ? { row: one } : {}) });
      // asked here already: Home Assistant does not ask again
      if (bound)
        this.run({ ...bound, confirmation: false }, states ? (one ?? matched[0]) : undefined);
    }
  }

  /**
   * A row's tap and hold: its alert's row actions (`own`: its double tap), else a notification's message on a tap
   * (#344); else — for an administrator — the device's page on a hold, or on a tap where the row is a device of several
   * entities; else the entity's details.
   */
  private rowTap(
    result: AlertResult,
    group: RowGroup,
    hold: boolean,
    own = hold ? result.definition.rowHoldAction : result.definition.rowAction,
  ): void {
    if (!own && !hold && this.notification(result, group.lead.id)) {
      this.disarm();
      this.note_ = group.lead.id;
      return;
    }
    const page: AlertAction | undefined =
      this.hass?.user?.is_admin === true && group.device && (hold || group.rows.length > 1)
        ? { action: 'navigate', navigation_path: `/config/devices/device/${group.device}` }
        : undefined;
    const action: AlertAction | undefined =
      own ?? page ?? (group.lead.state ? { action: 'more-info' } : undefined);
    if (!action) return;
    const bound = bindAction(action, {
      matched: group.rows.map((row) => row.id),
      row: group.lead.id,
    });
    if (bound) this.run(bound, group.lead.state ? group.lead.id : undefined);
  }

  /** A row's tap, waiting for a second where its alert sets a row's double tap (#179). */
  private tapped(result: AlertResult, group: RowGroup): (() => void) | undefined {
    const double = result.definition.rowDoubleTapAction;
    const tap = (): void => this.rowTap(result, group, false);
    return this.card?.tapper(
      double,
      `row_${group.lead.id}`,
      tap,
      double && (() => this.rowTap(result, group, false, double)),
    );
  }

  private async snooze(result: AlertResult, choice: SnoozeChoice): Promise<void> {
    const memory = this.card?.memory();
    if (!memory || !this.hass) return;
    try {
      await snoozeAlert(memory, this.hass, result, choice);
      this.close();
    } catch (error) {
      this.error_ =
        (error as { message?: string } | undefined)?.message ?? s(this.hass, 'not_saved');
    }
  }

  private async wake(key: string): Promise<void> {
    try {
      await this.card?.memory().wake(key);
    } catch (error) {
      this.error_ =
        (error as { message?: string } | undefined)?.message ?? s(this.hass, 'not_saved');
    }
  }

  /* ---------- render ---------- */

  /** A 36 pill in a 44 hit at a row's end: its own tap, raised over the row's. */
  private rowButton(text: string, onTap: () => void, armed = false): TemplateResult {
    return html`<button class="as-hit" data-target aria-label=${text} @click=${onTap}>
      <span class="fv-btn ${armed ? 'fv-btn--armed' : 'fv-btn--quiet'}" data-control data-fit="28"
        >${text}</span
      >
    </button>`;
  }

  /** A circle: a glyph in a tone, or in the alert's own colour. */
  private circle(glyph: string, tone: Tone, accent?: string): TemplateResult {
    return html`<span
      class="fv-ico fv-ico--${accent ? 'accent' : tone}"
      data-icon
      data-accent=${accent ?? nothing}
      >${icon(glyph)}</span
    >`;
  }

  private head(title: string, sub: string, lead: TemplateResult | typeof nothing): TemplateResult {
    const hass = this.hass;
    return html`<div class="fv-sheet__head">
      ${lead}
      <div class="fv-card__titles">
        <h2 class="fv-sheet__title" id="as-title" data-name>${title}</h2>
        ${sub ? html`<p class="fv-card__sub">${sub}</p>` : nothing}
      </div>
      ${round('close', 'quiet', localize(hass, 'keypad.close'), () => this.close())}
    </div>`;
  }

  /**
   * One row of an alert: its circle (the entity's glyph in the alert's tone, the dashed ring when it cannot be read),
   * its name over where it is and how long, its state in the tone's ink — or its button, the state then said first
   * under the name.
   */
  /**
   * An alert's rows, their circles kept while every name keeps its least beside its row's end (96, or the name itself
   * when shorter), else given to the names together, as every list does.
   */
  private renderRows(
    result: AlertResult,
    groups: readonly RowGroup[],
    tone: Tone,
  ): TemplateResult[] {
    const views = groups.map((group) => this.rowView(result, group));
    // the circles stay while every name keeps its least and what a row must say under it holds beside one
    const keep = views.every(
      ({ group, name, state, button, under, end }) =>
        this.room - CIRCLE - end >= Math.min(NAME_MIN, this.ruler.width('fv-row__title', name)) &&
        this.room - CIRCLE - end >=
          this.ruler.width(
            'fv-row__sub',
            (button || under) && state
              ? state
              : group.rows.length > 1
                ? plural(this.hass, 'alerts.entities', group.rows.length)
                : '',
          ),
    );
    return views.map((view) => this.renderRow(result, view, tone, keep));
  }

  /** What one row of an alert says and holds: its name, its state, its button, and the room its end takes. */
  private rowView(result: AlertResult, group: RowGroup): RowView {
    const context = this.context();
    const hass = this.hass;
    const lead = group.lead;
    const state = rowState(context, lead);
    // a row's button acts on one entity: a device of several has none
    const own = result.definition.rowButton;
    const button =
      own && hass && group.rows.length === 1 && offered(own, hass, lead.id) ? own : undefined;
    const id = `row:${group.id}`;
    const armed = this.armed_ === id;
    const words = !button
      ? ''
      : armed
        ? s(hass, 'confirm')
        : (button.name ?? (button.words ? localize(hass, button.words) : ''));
    const count = group.rows.length > 1 ? plural(hass, 'alerts.entities', group.rows.length) : '';
    // a state at the row's end that would leave the count under the name no room is said first under it instead
    const under = Boolean(
      !button &&
      state &&
      count &&
      this.ruler.width('fv-row__sub', count) >
        this.room - 12 - this.ruler.width('fv-row__value', state),
    );
    const value = button || under ? '' : state;
    const pill = button ? 12 + this.ruler.pill('fv-btn', words, BUTTON_SIDES) : 0;
    // a device of several has no one message
    const message = messageOf(context, result, group.rows.length > 1 ? undefined : lead.id);
    // the state under the name is never cut, nor a word of the message: where either would not hold beside the
    // button's words, they give way to the button's glyph (a 44 round, its words its label)
    const sub = (text: string): number => this.ruler.width('fv-row__sub', text);
    const glyph = Boolean(
      button?.icon && Math.max(sub(state), widestWord(message, sub)) > this.room - pill,
    );
    return {
      group,
      name: rowName(context, result, group),
      state,
      message,
      button,
      id,
      armed,
      words,
      glyph,
      under,
      value,
      end: (glyph ? 56 : pill) + (value ? 12 + this.ruler.width('fv-row__value', value) : 0),
    };
  }

  private renderRow(result: AlertResult, view: RowView, tone: Tone, keep: boolean): TemplateResult {
    const context = this.context();
    const hass = this.hass;
    const { group, name, state, message, button, id, armed, words, glyph, under, value, end } =
      view;
    const lead = group.lead;
    const dead = lead.state?.state === 'unavailable' || lead.state?.state === 'unknown';
    const area = rowArea(context, lead);
    const time = lasted(context, lead.since);
    // a row's own severity — a repair's, an entity's attribute's — is said in that severity's ink ("Warning" beside a
    // critical repair), one that went well in the ok tone's; an entity's (#184) draws its circle too, but under a tone
    // asked for by name
    const own = lead.ok ? 'ok' : lead.severity ? SEVERITY_TONE[lead.severity] : undefined;
    const valueTone = own ?? tone;
    const named = result.definition.tone !== undefined || tone !== result.tone;
    const circleTone = dead ? 'off' : lead.state && own && !named ? own : tone;
    // under the name: the state where a button stands in its place, how many entities a device has, where, how long
    const sub = fitLine(
      [
        ...((button || under) && state ? [{ text: state }] : []),
        ...(group.rows.length > 1
          ? [{ text: plural(hass, 'alerts.entities', group.rows.length) }]
          : []),
        ...(area ? [{ text: area, optional: true }] : []),
        ...(time ? [{ text: s(hass, 'for', { time }), optional: true }] : []),
      ],
      this.room - (keep ? CIRCLE : 0) - end,
      (text) => this.ruler.width('fv-row__sub', text),
    );
    return html`<div class="fv-row fv-row--tap ${keep ? '' : 'fv-row--bare'}">
      ${keep ? this.circle(rowGlyph(context, result, lead), circleTone) : nothing}
      <span class="fv-row__text"
        ><span class="fv-row__title" data-name>${name}</span>${
          message ? html`<span class="fv-row__sub as-message">${message}</span>` : nothing
        }${sub ? html`<span class="fv-row__sub">${sub}</span>` : nothing}</span
      >
      ${value ? html`<span class="fv-row__value as-value fv-tone--${valueTone}">${value}</span>` : nothing}
      ${pressCover(
        [name, message, sub || state].filter(Boolean).join(' · '),
        this.tapped(result, group),
        () => this.rowTap(result, group, true),
      )}
      ${
        button && glyph
          ? html`<span class="as-hit"
              >${round(button.icon ?? 'dots', armed ? 'accent' : 'quiet', words, () =>
                this.press(id, button, result, lead.id),
              )}</span
            >`
          : button
            ? this.rowButton(words, () => this.press(id, button, result, lead.id), armed)
            : nothing
      }
    </div>`;
  }

  /** The alert's own buttons and Snooze: one width shared, two a row where every label holds half. */
  private renderFooter(result: AlertResult | undefined): TemplateResult {
    const hass = this.hass;
    const close = localize(hass, 'keypad.close');
    if (!result || !result.rows.length)
      return html`<div class="as-actions as-actions--one">
        <button
          class="fv-btn fv-btn--quiet fv-btn--wraps"
          data-control
          data-target
          @click=${() => this.close()}
        >
          ${close}
        </button>
      </div>`;
    const memory = this.card?.memory();
    const snoozable = Boolean(memory?.writable && result.definition.snooze);
    const actions = result.definition.actions.filter((button) => hass && offered(button, hass));
    // Snooze first, then the alert's own (the first of them the accent): "Snooze · Lock all"; alone, beside Close
    const ordered: Array<{ text: string; accent: boolean; armed: boolean; tap: () => void }> = [
      ...(snoozable
        ? [
            {
              text: s(hass, 'snooze'),
              accent: false,
              armed: false,
              tap: () => {
                this.snoozing_ = true;
              },
            },
          ]
        : []),
      ...actions.map((button, i) => {
        const id = `action:${i}`;
        const armed = this.armed_ === id;
        return {
          text: armed
            ? s(hass, 'confirm')
            : (button.name ?? (button.words ? localize(hass, button.words) : '')),
          accent: i === 0,
          armed,
          tap: () => this.press(id, button, result),
        };
      }),
    ];
    if (ordered.length < 2)
      ordered.push({ text: close, accent: false, armed: false, tap: () => this.close() });
    // decided on every label the footer can say — an action's armed words too — so the first tap moves nothing
    const half = (this.room - 16) / 2 - 16;
    const labels = [
      ...ordered.map(({ text }) => text),
      ...(actions.some((button) => asks(button.tap_action, hass)) ? [s(hass, 'confirm')] : []),
    ];
    const one = labels.some((text) => this.ruler.width('fv-btn', text) > half);
    const armedNote = actions
      .map((button, i) => (this.armed_ === `action:${i}` ? confirmText(button.tap_action) : ''))
      .find(Boolean);
    return html`${armedNote ? html`<p class="as-note" role="status">${armedNote}</p>` : nothing}
      <div class="as-actions ${one ? 'as-actions--one' : ''}">
        ${ordered.map(
          ({ text, accent, armed, tap }, i) =>
            html`<button
              class="fv-btn fv-btn--wraps ${armed ? 'fv-btn--armed' : accent ? 'fv-btn--accent' : 'fv-btn--quiet'} ${
                !one && i === ordered.length - 1 && ordered.length % 2 ? 'as-wide' : ''
              }"
              data-control
              data-target
              aria-live=${armed ? 'polite' : nothing}
              @click=${tap}
            >
              ${text}
            </button>`,
        )}
      </div>`;
  }

  /** How long a snooze lasts, the person's choice, as a filled row of chips. */
  private renderSnooze(result: AlertResult): TemplateResult {
    const hass = this.hass;
    // "until it changes" acknowledges each entity as it is: a source's items (a repair) have no state to wait on
    const choices = SNOOZE_CHOICES.filter(
      (choice) => choice !== 'changes' || result.rows.some((row) => row.state),
    );
    return html`<div class="as-snooze">
      ${label(s(hass, 'snooze_for'))}
      ${chipRow(
        choices.map((choice) => {
          const [key, values] = SNOOZE_WORDS[choice];
          return { key: choice, label: localize(hass, key, values) };
        }),
        (choice) => void this.snooze(result, choice as SnoozeChoice),
        'full',
        { ruler: this.ruler, width: this.room },
      )}
      <div class="as-actions as-actions--one">
        <button
          class="fv-btn fv-btn--quiet fv-btn--wraps"
          data-control
          data-target
          @click=${() => {
            this.snoozing_ = false;
          }}
        >
          ${localize(hass, 'keypad.cancel')}
        </button>
      </div>
    </div>`;
  }

  /** The round back to the overview, in the head of an alert opened from it. */
  private toOverview(): TemplateResult {
    return round('chevronLeft', 'quiet', s(this.hass, 'all_alerts'), () => {
      this.key_ = '';
      this.from_ = false;
      this.snoozing_ = false;
      this.note_ = '';
      this.disarm();
    });
  }

  private renderAlert(key: string): TemplateResult {
    const hass = this.hass;
    const context = this.context();
    const result = this.state?.alerts.find((alert) => alert.key === key);
    const note = result && this.noteOf(result);
    if (result && note) return this.renderNote(result, note);
    const look = result ? this.card?.look(result) : undefined;
    // an alert that could not be read (#327) has no rows: its head says why, whole, over its Close
    const problem = result?.definition.problem;
    const clear = !result || (!result.rows.length && problem === undefined);
    const groups = result && !clear ? groupsOf(result) : [];
    const tone: Tone = look?.tone ?? 'neutral';
    const oldest = result?.oldest === undefined ? '' : lasted(context, result.oldest);
    const count = clear ? '' : countWords(context, result);
    // the alert's circle gives way where its count would not hold beside it, or a word of why it could not be read (the
    // round back to the overview never)
    const subWidth = (text: string): number => this.ruler.width('fv-card__sub', text);
    const bare =
      !this.from_ &&
      (problem === undefined ? subWidth(count) : widestWord(problem, subWidth)) >
        this.room - CIRCLE - CIRCLE;
    const room = this.room - CIRCLE - (bare ? 0 : CIRCLE);
    // a count whose word would not hold even on a line of its own ("5 Benachrichtigungen" in a narrow column) says its
    // figure alone, under the name of what it counts
    const counted =
      result && problem === undefined && widestWord(count, subWidth) > room
        ? String(result.count)
        : count;
    const sub = clear
      ? s(hass, 'all_clear')
      : fitLine(
          [
            { text: counted },
            ...(oldest
              ? [
                  {
                    text: s(hass, groups.length > 1 ? 'oldest' : 'for', { time: oldest }),
                    optional: true,
                  },
                ]
              : []),
          ],
          room,
          subWidth,
        );
    // opened from the overview, the head goes back to it; else it opens with the alert's circle
    const back = this.from_
      ? this.toOverview()
      : clear
        ? this.circle('check', 'neutral')
        : bare
          ? nothing
          : this.circle(look?.glyph ?? 'bell', tone, look?.accent);
    return html`${this.head(look?.name ?? s(hass, 'all_clear'), sub, back)}
    ${
      clear
        ? html`<div class="as-empty">
            ${emptyState('check', s(hass, 'all_clear'), s(hass, 'nothing'))}
          </div>`
        : groups.length
          ? html`<div class="as-rows">${this.renderRows(result, groups, tone)}</div>`
          : nothing
    }
    ${result && !clear && this.snoozing_ ? this.renderSnooze(result) : nothing}
    ${this.error_ ? html`<p class="as-note" role="alert">${this.error_}</p>` : nothing}
    ${this.snoozing_ ? nothing : this.renderFooter(result)}`;
  }

  /**
   * A notification's message whole (#344): its title over when it came, its Markdown as Home Assistant's drawer draws
   * it (its words, where the page has no Markdown of Home Assistant's), then its row's button for it beside Close. The
   * head goes back to the alert's rows, or to the overview it was opened from; a split alert is this one notification,
   * its circle in the head.
   */
  private renderNote(result: AlertResult, item: NotificationItem): TemplateResult {
    const hass = this.hass;
    const look = this.card?.look(result);
    const lead = this.from_
      ? this.toOverview()
      : result.entity
        ? this.circle(look?.glyph ?? 'bell', look?.tone ?? 'neutral', look?.accent)
        : round('chevronLeft', 'quiet', look?.name ?? '', () => {
            this.note_ = '';
            this.disarm();
          });
    const sub = fitLine(
      [
        { text: this.moment(item.since) },
        {
          text: relativeTime(hass, new Date(item.since), new Date(this.context().now)),
          optional: true,
        },
      ],
      this.room - CIRCLE - CIRCLE,
      (text) => this.ruler.width('fv-card__sub', text),
    );
    const button = result.definition.rowButton;
    const offers = button && hass && offered(button, hass, item.id) ? button : undefined;
    const armed = this.armed_ === 'note';
    const words = offers?.name ?? (offers?.words ? localize(hass, offers.words) : '');
    const close = localize(hass, 'keypad.close');
    // one width shared, two a row where every label it can say holds half (its armed words too), as the footer's
    const half = (this.room - 16) / 2 - 16;
    const one =
      !offers ||
      [words, close, ...(asks(offers.tap_action, hass) ? [s(hass, 'confirm')] : [])].some(
        (text) => this.ruler.width('fv-btn', text) > half,
      );
    return html`${this.head(item.title, sub, lead)}
      ${
        this.markdown_
          ? html`<ha-markdown
              class="as-message-text"
              breaks
              .content=${item.message}
            ></ha-markdown>`
          : html`<p class="as-message-text">${item.message.split('\n').map(plain).join('\n')}</p>`
      }
      <div class="as-actions ${one ? 'as-actions--one' : ''}">
        ${
          offers
            ? html`<button
                class="fv-btn fv-btn--wraps ${armed ? 'fv-btn--armed' : 'fv-btn--accent'}"
                data-control
                data-target
                aria-live=${armed ? 'polite' : nothing}
                @click=${() => this.press('note', offers, result, item.id)}
              >
                ${armed ? s(hass, 'confirm') : words}
              </button>`
            : nothing
        }
        <button
          class="fv-btn fv-btn--quiet fv-btn--wraps"
          data-control
          data-target
          @click=${() => this.close()}
        >
          ${close}
        </button>
      </div>`;
  }

  /**
   * A moment near now, as a snooze's end or a notification's arrival says it: "18:00" today, "Fri 08:00" within the
   * week either side of it, else its date and time ("Fri 12 Nov 08:00").
   */
  private moment(at: number): string {
    const hass = this.hass;
    const date = new Date(at);
    const now = this.context().now;
    const day = (d: Date): string => formatDate(hass, d, 'short');
    if (day(date) === day(new Date(now))) return formatTime(hass, date);
    const near = Math.abs(at - now) < 6 * 86_400_000;
    return `${formatDate(hass, date, near ? 'weekday' : 'short')} ${formatTime(hass, date)}`;
  }

  /**
   * The overview: every alert of the card — what needs a look (its count, a tap to its own sheet), what is snoozed
   * (until when, or until it changes, and Wake), and what is clear.
   */
  private renderOverview(): TemplateResult {
    const hass = this.hass;
    const context = this.context();
    const alerts = (this.state?.alerts ?? []).filter((alert) => alert.applies);
    const rows = alerts.map((result) => {
      const waiting = result.snoozedUntil !== undefined;
      const kind: 'snoozed' | 'clear' | 'shown' =
        waiting || (!result.rows.length && result.acknowledged.length > 0)
          ? 'snoozed'
          : result.shown
            ? 'shown'
            : 'clear';
      // an alert that could not be read counts nothing (#327): its row says why instead
      const value =
        kind === 'clear'
          ? s(hass, 'clear')
          : kind === 'shown' && result.count
            ? String(result.count)
            : '';
      const line =
        kind !== 'snoozed'
          ? ''
          : result.snoozedUntil !== undefined
            ? s(hass, 'snoozed_until', { time: this.moment(result.snoozedUntil) })
            : s(hass, 'snoozed_changes');
      // a snoozed line that would take more than two lines beside Wake's words has them give way to its glyph
      const pill = 12 + this.ruler.pill('fv-btn', s(hass, 'wake'), BUTTON_SIDES);
      const glyph = this.ruler.width('fv-row__sub', line) > TWO_LINES * (this.room - pill);
      // the row's end: Wake (12 before its pill, or its round), its count and the chevron, or its quiet "Clear"
      const end =
        kind === 'snoozed'
          ? glyph
            ? 56
            : pill
          : (value ? 12 + this.ruler.width('fv-row__value', value) : 0) +
            (kind === 'shown' ? 12 + 44 : 0);
      return { result, look: this.card?.look(result), kind, value, line, glyph, end };
    });
    // the circles stay while every name keeps its least and every snoozed line holds beside one
    const keep = rows.every(
      ({ look, result, line, end }) =>
        this.room - CIRCLE - end >=
          Math.min(NAME_MIN, this.ruler.width('fv-row__title', look?.name ?? result.key)) &&
        this.room - CIRCLE - end >= this.ruler.width('fv-row__sub', line),
    );
    const shown = rows.filter(({ kind }) => kind === 'shown').length;
    const snoozed = rows.filter(({ kind }) => kind === 'snoozed').length;
    const sub = [
      shown ? plural(hass, 'alerts.need', shown) : s(hass, 'all_clear'),
      ...(snoozed ? [plural(hass, 'alerts.snoozed', snoozed)] : []),
    ].join(' · ');
    const bare = keep ? '' : 'fv-row--bare';
    return html`${this.head(this.card?.title() ?? s(hass, 'title'), sub, nothing)}
      <div class="as-rows">
        ${rows.map(({ result, look, kind, value, line: said, glyph, end }) => {
          const name = look?.name ?? result.key;
          const circle = (tone: Tone, accent?: string): TemplateResult | typeof nothing =>
            keep ? this.circle(look?.glyph ?? 'bell', tone, accent) : nothing;
          if (kind === 'snoozed')
            return html`<div class="fv-row ${bare}">
              ${circle('neutral')}
              <span class="fv-row__text"
                ><span class="fv-row__title" data-name>${name}</span
                ><span class="fv-row__sub">${said}</span></span
              >
              ${
                glyph
                  ? html`<span class="as-hit"
                      >${round('bell', 'quiet', s(hass, 'wake'), () => void this.wake(result.key))}</span
                    >`
                  : this.rowButton(s(hass, 'wake'), () => void this.wake(result.key))
              }
            </div>`;
          if (kind === 'clear')
            return html`<div class="fv-row ${bare}">
              ${circle('neutral')}
              <span class="fv-row__text"><span class="fv-row__title" data-name>${name}</span></span>
              <span class="fv-row__value fv-row__value--quiet">${value}</span>
            </div>`;
          // who is at fault: as many names as hold whole (the count is the row's value), else the first, ending in
          // its ellipsis (never one with its count, "Window ×4"); a split alert is its one entity, already its name
          const who = result.entity ? [] : culprits(context, result);
          const names = who.map((one) => culpritText(context, one));
          const [first] = who;
          const room = this.room - (keep ? CIRCLE : 0) - end;
          const line =
            result.definition.problem ??
            names
              .map((_, i) => names.slice(0, names.length - i).join(', '))
              .find((text) => this.ruler.width('fv-row__sub', text) <= room) ??
            (first?.n === 1 ? first.name : '');
          const open = (): void => {
            this.key_ = result.key;
            this.from_ = true;
          };
          const tone = look?.tone ?? 'neutral';
          return html`<div class="fv-row fv-row--tap ${bare}">
            ${circle(tone, look?.accent)}
            <span class="fv-row__text"
              ><span class="fv-row__title" data-name>${name}</span>${
                line ? html`<span class="fv-row__sub" data-name>${line}</span>` : nothing
              }</span
            >
            ${value ? html`<span class="fv-row__value as-value fv-tone--${tone}">${value}</span>` : nothing}
            <span class="fv-row__chevron">${icon('chevron')}</span>
            ${pressCover(`${name} · ${countWords(context, result)}`, open, undefined)}
          </div>`;
        })}
      </div>
      ${this.error_ ? html`<p class="as-note" role="alert">${this.error_}</p>` : nothing}
      <div class="as-actions as-actions--one">
        <button
          class="fv-btn fv-btn--quiet fv-btn--wraps"
          data-control
          data-target
          @click=${() => this.close()}
        >
          ${localize(hass, 'keypad.close')}
        </button>
      </div>`;
  }

  private renderSheet(key: string): TemplateResult {
    return html`<div class="fv-sheet as-sheet" data-card>
      <div class="fv-sheet__grabber"><span></span></div>
      ${key ? this.renderAlert(key) : this.renderOverview()}
    </div>`;
  }

  protected override render(): TemplateResult | typeof nothing {
    const key = this.key_;
    if (key === null) return nothing;
    if (this.docked) return this.renderSheet(key);
    return html`<dialog
      class=${this.leaving_ ? 'is-leaving' : ''}
      aria-labelledby="as-title"
      @cancel=${(event: Event) => {
        event.preventDefault();
        this.close();
      }}
      @close=${() => this.finishClose()}
      @click=${(event: MouseEvent) => this.onDialogClick(event)}
      @keydown=${keepEscape}
      @touchstart=${keepTouch}
    >
      ${this.renderSheet(key)}
    </dialog>`;
  }
}

if (!customElements.get('fluvy-alerts-sheet'))
  customElements.define('fluvy-alerts-sheet', FluvyAlertsSheet);

declare global {
  interface HTMLElementTagNameMap {
    'fluvy-alerts-sheet': FluvyAlertsSheet;
  }
}
