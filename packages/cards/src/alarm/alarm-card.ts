import {
  haptic,
  isUsable,
  resolveEntity,
  stateText,
  strings,
  type EntityView,
  type HassEntity,
  type HomeAssistant,
  type LovelaceGridOptions,
} from '@fluvy/core';

import {
  head,
  label,
  options,
  sheetStyles,
  type GlyphName,
  type ChipItem,
  type OptionItem,
} from '@fluvy/ui';

import {
  css,
  html,
  nothing,
  type CSSResultGroup,
  type PropertyValues,
  type TemplateResult,
} from 'lit';

import { changedLine, changedShort, RowsCard, type RowsCardConfig } from '../lock/rows.js';

import { Card, type CardEditor } from '../shared/base.js';
import {
  buttonsPart,
  orderedStyles,
  partsEntities,
  quickPart,
  roundsHost,
  type PartsConfig,
} from '../shared/buttons.js';

import { iconOf } from '../shared/domain.js';

import './keypad.js';
import type { FluvyKeypad, KeypadAction } from './keypad.js';
import { muted } from '../shared/head-lines.js';
import { ITEM_ALIASES, type AliasSpec } from '../shared/config.js';
import { ordersParts } from '../shared/parts.js';
import { chipRow, fitsOneRow } from '../shared/chips.js';
import { optionCell, optionColumnsFor, optionsHold, valuesHold } from '../shared/options.js';
import { TextRuler } from '../shared/fit.js';
import { FontsSettled } from '../shared/fonts.js';
import { rowEndStyles } from '../shared/row-end.js';
import { stateLook, tintOf, type StateTintConfig } from '../shared/state-tint.js';
import { alarmHeight, alarmSections, type AlarmSection } from '../devices-family.js';

const s = strings('alarm');

export interface AlarmCardConfig extends RowsCardConfig, StateTintConfig, PartsConfig {
  subtitle?: string;
  /** The modes to offer, in this order (`['disarm', 'arm_home', 'arm_away']`). Default: every mode the panel has. */
  modes?: readonly string[];
  /**
   * The modes in the owner's words (`disarm: Off`, `arm_away: Armed`), on their tiles and chips and on the badge while
   * one is in force, before Fluvy's.
   */
  mode_names?: Readonly<Partial<Record<string, string>>>;
  /** What each mode covers in the owner's words (`arm_home: Ground floor`), under its name on its tile, before Fluvy's. */
  mode_descriptions?: Readonly<Partial<Record<string, string>>>;
  /** The line under each mode's name, what it covers (default `true`); `false`, every tile with its name alone. */
  show_mode_descriptions?: boolean;
  /** `tiles` (default): the modes as option tiles, then the rows. `compact`: the head and the modes as chips. */
  variant?: 'tiles' | 'compact';
  /**
   * The card's parts in an order of its own (#284): its head, its modes, its rows, the person's own keys and the quick
   * actions; those named are drawn, in that order, the rest are not.
   */
  sections?: readonly AlarmSection[];
}

type SKey = Parameters<typeof s>[1];
export type ModeKey =
  'disarm' | 'arm_home' | 'arm_away' | 'arm_night' | 'arm_vacation' | 'arm_custom_bypass';

export interface Mode {
  readonly key: ModeKey;
  /** The state the panel reports once this mode is in force. */
  readonly state: string;
  readonly service: string;
  /** `supported_features` bit; 0 for disarm, which every panel can do. */
  readonly bit: number;
  readonly glyph: GlyphName;
  readonly tile: SKey;
  readonly value: SKey;
}

const DISARM: Mode = {
  key: 'disarm',
  state: 'disarmed',
  service: 'alarm_disarm',
  bit: 0,
  glyph: 'unlock',
  tile: 'disarmed',
  value: 'v_off',
};
export const MODES: readonly Mode[] = [
  DISARM,
  {
    key: 'arm_home',
    state: 'armed_home',
    service: 'alarm_arm_home',
    bit: 1,
    glyph: 'home',
    tile: 'home',
    value: 'v_perimeter',
  },
  {
    key: 'arm_away',
    state: 'armed_away',
    service: 'alarm_arm_away',
    bit: 2,
    glyph: 'away',
    tile: 'away',
    value: 'v_all',
  },
  {
    key: 'arm_night',
    state: 'armed_night',
    service: 'alarm_arm_night',
    bit: 4,
    glyph: 'moon',
    tile: 'night',
    value: 'v_night',
  },
  {
    key: 'arm_vacation',
    state: 'armed_vacation',
    service: 'alarm_arm_vacation',
    bit: 32,
    glyph: 'map',
    tile: 'vacation',
    value: 'v_extended',
  },
  {
    key: 'arm_custom_bypass',
    state: 'armed_custom_bypass',
    service: 'alarm_arm_custom_bypass',
    bit: 16,
    glyph: 'shield',
    tile: 'custom',
    value: 'v_bypass',
  },
];

/** A mode's text of the owner's own among `texts` (`mode_names`, `mode_descriptions`): words, trimmed, or none. */
export const ownWords = (
  texts: Readonly<Partial<Record<string, string>>> | undefined,
  mode: Mode,
): string | undefined => {
  const own: unknown = texts?.[mode.key];
  return typeof own === 'string' && own.trim() ? own.trim() : undefined;
};

/** A mode's word on its tile and its chip: the config's own (`mode_names`), else Fluvy's. */
export function modeName(
  hass: Pick<HomeAssistant, 'language'> | undefined,
  config: Pick<AlarmCardConfig, 'mode_names'> | undefined,
  mode: Mode,
): string {
  return ownWords(config?.mode_names, mode) ?? s(hass, mode.tile);
}

/**
 * The modes' lines as #337 first hid them, by an empty one (`mode_descriptions: { disarm: "" }`): the lines switched
 * off (`show_mode_descriptions: false`), the empty ones gone.
 */
const unlined = (config: Readonly<Record<string, unknown>>): Readonly<Record<string, unknown>> => {
  const lines = config['mode_descriptions'];
  if (!lines || typeof lines !== 'object') return config;
  const written = Object.entries(lines);
  const kept = written.filter(([, line]) => typeof line !== 'string' || line.trim());
  if (kept.length === written.length) return config;
  const { mode_descriptions: _lines, ...rest } = config;
  void _lines;
  return {
    ...rest,
    ...(kept.length ? { mode_descriptions: Object.fromEntries(kept) } : {}),
    show_mode_descriptions: false,
  };
};

/** A panel that reports no features at all still arms home and away — the two every integration has. */
const DEFAULT_FEATURES = 1 | 2;

/**
 * The modes a panel has, in the card's order: what it draws by default and what its editor offers. Read from its
 * features, which Home Assistant writes whatever the state (a panel gone missing: as this page last read them).
 */
export const panelModes = (view: EntityView): Mode[] => {
  const features = Number(view.attr('supported_features')) || DEFAULT_FEATURES;
  return MODES.filter((mode) => mode.bit === 0 || (features & mode.bit) !== 0);
};
/** How long the chosen tile stays lit while the panel has not answered yet. */
const PENDING_MS = 4000;

/**
 * The card picker shows a live preview built from `getStubConfig`. A home without an alarm panel would
 * get no preview at all (only the description), so the stub names this placeholder, which the card draws
 * as a disarmed panel arming home, away and night until an entity is chosen.
 */
const PREVIEW_ENTITY = 'alarm_control_panel.fluvy_preview';

function previewState(hass: HomeAssistant): HassEntity {
  const now = new Date().toISOString();
  return {
    entity_id: PREVIEW_ENTITY,
    state: 'disarmed',
    last_changed: now,
    last_updated: now,
    attributes: {
      friendly_name: s(hass, 'preview'),
      supported_features: 1 | 2 | 4,
      code_format: null,
    },
  };
}

/**
 * The alarm panel: state in the head, the modes the panel really supports as option tiles, sensors
 * as rows. Arming without a code is one tap. Disarming never is: it goes through the sheet — the
 * keypad when the panel wants a code, a confirmation when it does not. The card never pretends:
 * the badge shows what the panel reports, only the chosen tile lights up while it answers.
 */
export class FluvyAlarmCard extends RowsCard<AlarmCardConfig> {
  /** The card's height at a 360 column, for the automatic dashboard's columns. */
  static override layoutHeight(config: AlarmCardConfig): number {
    return alarmHeight(config);
  }

  /** Widths laid out by the browser in the row's own classes: the compact card's chips are measured with it. */
  private readonly ruler = new TextRuler(() => this.renderRoot as ParentNode | undefined);

  static override styles: CSSResultGroup = [
    ...(Card.styles as CSSResultGroup[]),
    sheetStyles.devices,
    rowEndStyles,
    orderedStyles,
    css`
      .dv-card {
        width: auto;
      }
      .fv-options {
        row-gap: 4px;
      }
      /* a tile too narrow for "Perimeter" keeps the glyph and the mode, and gives the empty line back */
      .is-compact .fv-option__value {
        display: none;
      }
      /* the compact card's one row: the modes as chips, 44 under the head's 16 (more where even the words wrap) */
      .dv-alarm__row {
        display: flex;
        align-items: center;
        min-height: 44px;
        margin-top: 16px;
      }
      .dv-alarm__row > .fv-chips {
        flex: 1;
        margin-top: 0;
      }
    `,
  ];

  static override properties = { ...Card.properties, pending_: { state: true } };

  /** The mode the user just chose, lit until the panel's state moves (or a few seconds pass). */
  declare pending_: ModeKey | '';

  private pendingTimer = 0;

  constructor() {
    super();
    this.pending_ = '';
    // the mode tiles' columns and the chips are measured: a web font arriving changes every width
    new FontsSettled(this, () => {
      this.ruler.clear();
      this.requestUpdate();
    });
  }

  static override aliases: AliasSpec = { items: { rows: ITEM_ALIASES }, upgrade: unlined };

  /** The card's editor (its parts', its keys' and its rounds' lists among it): fetched with the visual editor. */
  static override editor(): Promise<CardEditor> {
    return import('./alarm-editor.js');
  }

  static getStubConfig(_hass: unknown, entities: readonly string[]): AlarmCardConfig {
    return {
      type: 'custom:fluvy-alarm-card',
      entity: entities.find((id) => id.startsWith('alarm_control_panel.')) ?? PREVIEW_ENTITY,
    };
  }

  protected override entity(id: string | undefined = this.config?.entity): EntityView {
    const hass = this.hass;
    if (id !== PREVIEW_ENTITY || !hass || hass.states[id]) return super.entity(id);
    return resolveEntity({ ...hass, states: { ...hass.states, [id]: previewState(hass) } }, id);
  }

  /** The card's entity, its rows', and its keys' and its quick actions' (#284). */
  protected override watched(): readonly string[] {
    return [...super.watched(), ...(this.config ? partsEntities(this.config) : [])];
  }

  protected override prepare(config: AlarmCardConfig): AlarmCardConfig {
    if (!config.entity) throw new Error('fluvy-alarm-card: "entity" is required');
    return super.prepare(config);
  }

  private get compact(): boolean {
    return this.config?.variant === 'compact';
  }

  override getCardSize(): number {
    return this.compact ? 3 : 4 + this.rowCount;
  }
  /** The full card takes a section, the compact one half of it: three chips need the whole half. */
  override getGridOptions(): LovelaceGridOptions {
    return this.compact
      ? { columns: 6, rows: 'auto', min_columns: 6 }
      : { columns: 12, rows: 'auto', min_columns: 6 };
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.clearPending();
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    const previous = changed.get('hass') as HomeAssistant | undefined;
    const id = this.config?.entity ?? '';
    if (this.pending_ && previous && previous.states[id]?.state !== this.hass?.states[id]?.state)
      this.clearPending(); // the panel answered
  }

  /* ---------- model ---------- */

  /**
   * The compact card's chips, one row whatever the width: the modes with their glyphs while those stand on one
   * line, the words alone when they do not, the glyphs alone (each named for a reader) when even the words wrap.
   */
  private chips(tiles: readonly OptionItem[]): ChipItem[] {
    const fit = { ruler: this.ruler, width: this.contentWidth };
    const words = tiles.map((tile) => ({
      key: tile.key,
      label: tile.label,
      active: tile.active ?? false,
      unavailable: tile.unavailable ?? false,
    }));
    const glyphed: ChipItem[] = words.map((chip, i) => {
      const glyph = tiles[i]?.glyph;
      return glyph ? { ...chip, glyph } : chip;
    });
    if (fitsOneRow(glyphed, fit)) return glyphed;
    if (fitsOneRow(words, fit)) return words;
    return glyphed.map((chip) => (chip.glyph ? { ...chip, short: true } : chip));
  }

  /** The modes the panel has, in the order the card was given them (all of them, in ours, when it was given none). */
  private modes(view: EntityView): Mode[] {
    const has = panelModes(view);
    const asked = this.config?.modes;
    if (!asked?.length) return has;
    return asked
      .map((key) => has.find((mode) => mode.key === key))
      .filter((mode): mode is Mode => mode !== undefined);
  }

  /** Disarming always carries the code when the panel has one; arming only when the panel says so. */
  private needsCode(view: EntityView, key: ModeKey): boolean {
    if (!view.attr<string | null>('code_format')) return false;
    return key === 'disarm' || view.attr<boolean | null>('code_arm_required') !== false;
  }

  private actionLabel(key: ModeKey): string {
    switch (key) {
      case 'disarm':
        return this.t('alarm.disarm');
      case 'arm_home':
        return this.t('alarm.arm_home');
      case 'arm_away':
        return this.t('alarm.arm_away');
      case 'arm_night':
        return this.t('alarm.arm_night');
      case 'arm_vacation':
        return s(this.hass, 'arm_vacation');
      case 'arm_custom_bypass':
        return s(this.hass, 'arm_custom');
    }
  }

  /** The tile to light: the user's choice while it is pending, else the mode in force, else the one the panel is heading to or came from. */
  private activeState(view: EntityView): string {
    const state = view.state;
    if (state === 'arming') return view.attr<string | null>('next_state') ?? '';
    if (state === 'pending' || state === 'triggered')
      return view.attr<string | null>('previous_state') ?? '';
    return state;
  }

  /** The quiet button beside the sheet's main action: the other thing one does with a code in hand. */
  private alternative(view: EntityView, chosen: Mode, modes: readonly Mode[]): Mode | undefined {
    const arms = modes.filter(
      (mode) => mode.bit !== 0 && mode.key !== chosen.key && mode.state !== view.state,
    );
    if (chosen.key !== 'disarm' && view.state !== 'disarmed') return DISARM;
    return arms.find((mode) => mode.key === 'arm_away') ?? arms[0];
  }

  /* ---------- actions ---------- */

  private clearPending(): void {
    clearTimeout(this.pendingTimer);
    this.pendingTimer = 0;
    if (this.pending_) this.pending_ = '';
  }

  private choose(view: EntityView, key: string): void {
    const modes = this.modes(view);
    const mode = modes.find((m) => m.key === key);
    if (!mode || view.status !== 'ok' || view.state === mode.state) return;
    const coded = this.needsCode(view, mode.key);
    if (coded && view.attr<string | null>('code_format') !== 'number') {
      this.tap(view.id, { action: 'more-info' });
      return;
    } // letters belong in Home Assistant's own dialog, which has a text field
    if (!coded && mode.key !== 'disarm') {
      haptic(this, 'light');
      void this.send(mode).then((done) => haptic(this, done ? 'success' : 'failure'));
      return;
    }
    const action = (m: Mode): KeypadAction => ({
      key: m.key,
      label: this.actionLabel(m.key),
      code: this.needsCode(view, m.key),
    });
    const other = coded ? this.alternative(view, mode, modes) : undefined;
    this.keypad?.open({
      title: this.actionLabel(mode.key),
      sub: `${this.nameFor(view, this.config?.name)} · ${stateText(this.hass, view).toLocaleLowerCase(this.hass?.language)}`,
      primary: action(mode),
      secondary: other ? action(other) : undefined,
      run: (chosen, code) => this.send(modes.find((m) => m.key === chosen) ?? mode, code),
    });
  }

  /** No optimistic state here: a wrong code must never read "Disarmed", not even for a second. */
  private async send(mode: Mode, code?: string): Promise<boolean> {
    const id = this.config?.entity;
    if (!this.hass || !id) return false;
    this.clearPending();
    this.pending_ = mode.key;
    this.pendingTimer = window.setTimeout(() => this.clearPending(), PENDING_MS);
    try {
      await this.hass.callService('alarm_control_panel', mode.service, code ? { code } : {}, {
        entity_id: id,
      });
      return true;
    } catch {
      this.clearPending(); // Home Assistant says why in its own toast
      return false;
    }
  }

  private get keypad(): FluvyKeypad | null {
    return this.renderRoot.querySelector('fluvy-keypad');
  }

  /* ---------- render ---------- */

  /** The gap that leaves every option tile a whole multiple of 4 px wide in this column. */
  private tileGap(width: number, columns: number): number {
    for (const gap of [4, 8, 12, 16])
      if ((width - (columns - 1) * gap) % (4 * columns) === 0) return gap;
    return 4;
  }

  protected override get quiet(): boolean {
    return muted(this.config);
  }

  protected renderCard(): TemplateResult {
    const view = this.entity();
    const name = this.nameFor(view, this.config?.name);
    // out of reach (unavailable, missing) it keeps its anatomy and its size, its controls disabled: only the colours
    // change (1.9)
    const unusable = !isUsable(view);
    const compact = this.compact;
    const state = view.state;
    const alerting = state === 'triggered' || state === 'arming' || state === 'pending';
    const armed = state.startsWith('armed_');
    // its state's tone: the card's own (the accent while armed, a warning while it alerts), or the config's for the
    // state; beyond the circle and the badge where the card is tinted by it
    const colour = stateLook(
      this.accents,
      this.config,
      state,
      unusable ? 'off' : alerting ? 'warning' : armed ? 'accent' : 'neutral',
    );
    const { tone } = colour;
    const tinted = tintOf(this.accents, this.config, colour, alerting || armed);
    const modes = this.modes(view);
    const lit = this.pending_
      ? MODES.find((mode) => mode.key === this.pending_)?.state
      : this.activeState(view);

    // the columns, their gap and tiles or chips are chosen by Fluvy's words for the modes, whatever the owner names
    // them (#336): the card is as tall as it declares, and an owner's name too long for its tile ends in its ellipsis
    const words = modes.map((mode) => s(this.hass, mode.tile));
    const names = modes.map((mode) => ownWords(this.config?.mode_names, mode));
    const columns = optionColumnsFor(
      words,
      this.contentWidth,
      (n) => this.tileGap(this.contentWidth, n),
      (text) => this.ruler.width('fv-option__label', text),
    );
    const gap = this.tileGap(this.contentWidth, columns);
    const narrow = (this.contentWidth - (columns - 1) * gap) / columns < 104;
    // tiles only while every mode's word holds its cell (fr's "Personnalisé" in a 211 column does not): else the
    // compact layout's chips, which give way in their order and never cut a word
    const tiled = optionsHold(
      words,
      this.contentWidth,
      (n) => this.tileGap(this.contentWidth, n),
      (text) => this.ruler.width('fv-option__label', text),
    );
    // the modes' meanings under their names: every tile's or none — not where the card is asked for none, in a narrow
    // cell, where a word of one would be cut (nl's "Overbrugging" in a 266 column), nor where a line of the owner's
    // would take a second (#336: the tile keeps the height the card declares)
    const own = modes.map((mode) => ownWords(this.config?.mode_descriptions, mode));
    const values = modes.map((mode, i) => own[i] ?? s(this.hass, mode.value));
    const cell = optionCell(this.contentWidth, gap, columns);
    const measure = (text: string): number => this.ruler.width('fv-option__value', text);
    const described =
      this.config?.show_mode_descriptions !== false &&
      !narrow &&
      valuesHold(values, cell, measure) &&
      own.every((line) => line === undefined || measure(line) <= cell);
    const tiles: OptionItem[] = modes.map((mode, i) => ({
      key: mode.key,
      label: names[i] ?? words[i] ?? '',
      name: names[i] !== undefined,
      value: described ? (values[i] ?? '') : '',
      glyph: mode.glyph,
      // the lit tile wears the state's tone (the mode in force, a warning while the panel alerts); the one just
      // chosen, until the panel answers, the accent
      tone: this.pending_ || unusable ? (mode.bit === 0 ? 'neutral' : 'accent') : tone,
      active: !unusable && lit === mode.state,
      // out of reach, every mode keeps its tile, at rest: the dashed tile takes no tap
      unavailable: unusable,
    }));

    // the head gives way in its order: the badge first, its word then leading the line (a lit mode says which one is
    // in force, never that the panel is triggered), then the rest of the line, then the circle; the mode in force says
    // the owner's name for it where they gave one (#336), arming, pending and triggered Home Assistant's words
    const inForce = MODES.find((mode) => mode.state === state);
    const named = inForce && ownWords(this.config?.mode_names, inForce);
    const fitted = this.headFit.fit({
      width: this.contentWidth,
      title: name,
      ...this.subtitle(changedLine(this.hass, view), changedShort(this.hass, view)),
      badge: {
        text: named || (armed ? s(this.hass, 'armed') : stateText(this.hass, view)),
        tone,
        lead: true,
      },
    });
    // the modes as chips that give way in their order and never cut a word: the compact card's, and the full card's
    // where a mode's word would not hold its tile
    const chips = (): TemplateResult =>
      html`<div class="dv-alarm__row">
        ${chipRow(
          this.chips(tiles),
          (key) => {
            if (!unusable) this.choose(view, key);
          },
          'full',
          { ruler: this.ruler, width: this.contentWidth },
        )}
      </div>`;
    const host = {
      ...roundsHost(this, this.controlHost, this.headFit.ruler),
      width: this.contentWidth,
    };
    // what each part draws (#284)
    const parts: Readonly<Record<AlarmSection, () => TemplateResult | typeof nothing>> = {
      head: () =>
        head({
          icon: fitted.icon ? iconOf(view, this.config?.icon) : null,
          tone,
          title: name,
          name: true,
          sub: fitted.line,
          trailing: fitted.badge,
          cut: fitted.cut,
          ...this.headActions(view.id),
        }),
      modes: () =>
        compact
          ? chips()
          : html`${label(s(this.hass, 'mode'))}
            ${tiled ? options(tiles, (key) => this.choose(view, key), gap, narrow ? 64 : 84, columns) : chips()}`,
      rows: () => (compact ? nothing : this.renderRows()),
      buttons: () => (this.config ? buttonsPart(host, this.config) : nothing),
      quick_actions: () => (this.config ? quickPart(host, this.config) : nothing),
    };
    const ordered = this.config !== undefined && ordersParts(this.config);
    return html`<article
        class="fv-card dv-card ${unusable ? 'is-unavailable is-off' : ''} ${narrow ? 'is-compact' : ''} ${ordered ? 'is-ordered' : ''} ${tinted.cls}"
        data-card
        data-accent=${colour.accent ?? nothing}
        data-surface=${tinted.surface}
        data-edge=${tinted.edge}
      >
        ${this.config ? alarmSections(this.config).map((key) => parts[key]()) : nothing}
      </article>
      <fluvy-keypad
        ?dark=${this.dark}
        ?no-theme=${this.noTheme}
        .hass=${this.hass}
      ></fluvy-keypad>`;
  }
}
