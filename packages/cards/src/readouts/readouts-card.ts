import {
  degree,
  fetchHistory,
  stateText,
  strings,
  type ActionConfig,
  type EntityName,
  type EntityView,
  type FluvyCardConfig,
  type HomeAssistant,
  type LovelaceGridOptions,
} from '@fluvy/core';
import {
  activateKey,
  banded,
  clickPress,
  glyph,
  preventMenu,
  sheetStyles,
  startPress,
  unitSpan,
} from '@fluvy/ui';
import {
  css,
  html,
  nothing,
  type CSSResultGroup,
  type PropertyValues,
  type TemplateResult,
} from 'lit';
import { Card, type CardEditor } from '../shared/base.js';
import { TextRuler } from '../shared/fit.js';
import { FontsSettled } from '../shared/fonts.js';
import {
  figureWidth,
  giving,
  roomsOf,
  type GivingFigure,
  type StatSize,
} from '../shared/readouts.js';
import { askedParts, type NumberKeys } from '../shared/units.js';
import { ITEM_ALIASES, type AliasSpec } from '../shared/config.js';
import { EMPTY, entryCount, rowsOf } from '../shared/heights.js';
import type { ThresholdsConfig } from '../shared/thresholds.js';
import { emptyPanel, itemsOf, listOf, type EmptyList } from '../shared/lists.js';

const s = strings('readouts');

/** One readout: its sensor, its name, its figures, its actions, and the colours its reading takes past a threshold. */
export interface ReadoutConfig extends NumberKeys, ThresholdsConfig {
  entity: string;
  name?: EntityName;
  /** What the readout answers: its entity's details where none is said; a double tap none (#179). */
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
}

export interface ReadoutsCardConfig extends FluvyCardConfig, EmptyList, NumberKeys {
  /** The object form, for a per-readout `name` (same shape as the `rows` of `fluvy-entities-card`). Wins over `entities`. */
  rows?: ReadonlyArray<string | ReadoutConfig>;
  /** Window the trend is read from. Default 6 h. */
  hours?: number;
  /** `grid` (default): two columns where four readouts are. `row`: as many across as fit. */
  variant?: 'grid' | 'row';
}

/** What the recorder said about the window: the mean of its first quarter, and how far the value travelled. */
interface Baseline {
  readonly base: number;
  readonly range: number;
}

/** A readout as its row lays it out: its config and entity, its name, its figure (with its short form), its arrow. */
interface Cell extends GivingFigure {
  readonly item: ReadoutConfig;
  readonly view: EntityView;
  readonly label: string;
  readonly trend: 'up' | 'down' | null;
}

/** A figure as its row gives way: its size, its arrow, its unit's short form ("21.4°"). */
interface Step {
  readonly size: StatSize | 'm';
  readonly arrow: boolean;
  readonly short: boolean;
}

/** The row as laid out: its columns, its names untracked or not, and its figures' step. */
interface Laid {
  readonly columns: number;
  readonly untracked: boolean;
  readonly step: Step;
}

const MAX = 4;
const GAP = 16;
/**
 * The most a readout's name asks of its column, what every column was given before the row was measured (1.27, #294):
 * a longer name ends in its ellipsis there, as a name may, and costs the row no column it held before.
 */
const NAME = 88;
const LABEL = 'fv-readout__label';
const UNTRACKED = `${LABEL} ${LABEL}--untracked`;
/** What a figure gives way through, in order: its size, its arrow (the sizes again without it), then its unit. */
const STEPS: readonly Step[] = [
  ...[true, false].flatMap((arrow) =>
    (['m', 's', 'xs'] as const).map((size) => ({ size, arrow, short: false })),
  ),
  { size: 'xs', arrow: false, short: true },
];
/** The arrow and the space before it at each size, as the sheet draws them: 20 after 6, 16 after 6, 12 after 4. */
const ARROW = { m: 26, s: 22, xs: 16 } as const;
const POINTS = 48;
const REFRESH = 5 * 60_000; // `fetchHistory` caches for five minutes; asking sooner is a map lookup

function baselineOf(values: readonly number[], min: number, max: number): Baseline | null {
  if (values.length < 4) return null;
  const quarter = values.slice(0, Math.max(1, Math.round(values.length / 4)));
  return {
    base: quarter.reduce((sum, value) => sum + value, 0) / quarter.length,
    range: max - min,
  };
}

/**
 * The stats strip: one card, up to four readouts — label, tabular value, unit and a trend arrow.
 * The arrow is earned: it compares the value now with the mean of the first quarter of the last
 * `hours`, a move under 1 % of the window's range is no move, and a sensor without recorded history
 * gets no arrow at all.
 *
 * Three readouts are the design (3 × 96 in a 320 column); one and two share the column, four make a
 * 2 × 2 (`row`: as many across as hold), and the row is laid out from what it measures (`laid`): three
 * hold one row in a phone's 288 (#294) and wrap to 2 + 1 only where a name or a figure would not hold a
 * third, even after giving way. A value is never clipped.
 */
export class FluvyReadoutsCard extends Card<ReadoutsCardConfig> {
  /** The card's height at a 360 column, for the automatic dashboard's columns. */
  static override layoutHeight(config: ReadoutsCardConfig): number {
    const n = entryCount(config, ['rows', 'entities']);
    // none: the empty panel alone in the card (20 + 120 + 20)
    if (!n) return 40 + EMPTY;
    // rows of 48 readouts in the card's 20, 16 between rows: as many a row as hold any name (88) 16 apart in a 320
    // column (three), four as two by two in the grid
    const fit = Math.floor((320 + GAP) / (NAME + GAP));
    const columns = Math.max(1, Math.min(n === 4 && config.variant !== 'row' ? 2 : n, fit));
    return 40 + rowsOf(n, columns) * 64 - 16;
  }

  static override styles: CSSResultGroup = [
    ...(Card.styles as CSSResultGroup[]),
    sheetStyles.home,
    css`
      .hm-stats .is-orphan {
        grid-column: 1 / -1;
      }
    `,
    css`
      .hm-stat {
        min-width: 0;
        border-radius: 8px;
        cursor: pointer;
        transform-origin: 0 50%;
        transition: transform var(--fv-fast) var(--fv-ease);
        -webkit-user-select: none;
        user-select: none;
      }
      .hm-stat:active {
        transform: scale(0.97);
      }
      .fv-readout__label {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        transition: color var(--fv-base) var(--fv-ease);
      }
      .fv-readout__value {
        white-space: nowrap;
      }
      /* a state that is a word, not a number, may ellipsize in one column; a number never gets here (see laid) */
      .fv-readout__value > :first-child {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .is-off .fv-readout__value {
        color: var(--fluvy-unavailable);
      }
      /* the arrow follows its value down the sizes and stays on the grid: 20 in 28, 16 in 24, 12 in 20 */
      .fv-readout--s .fv-trend svg {
        width: 16px;
        height: 16px;
      }
      /* every size a figure gives way to keeps the m size's 28 line, its figure in the middle of it (16 + 4 + 28 = 48,
         a button's 44 and more): what the sensors read this minute, a dash or a long figure, never moves the card off
         the height it declares */
      .hm-stat.fv-readout .fv-readout__value {
        height: 28px;
        line-height: 28px;
      }
      .fv-readout--xs .fv-trend {
        margin-left: 4px;
      }
      .fv-readout--xs .fv-trend svg {
        width: 12px;
        height: 12px;
        stroke-width: 2.5;
      }
      @media (hover: hover) {
        .hm-stat:hover .fv-readout__label {
          color: var(--fluvy-text);
        }
      }
    `,
  ];

  private readonly ruler = new TextRuler(() => this.renderRoot as ParentNode | undefined);

  constructor() {
    super();
    // the row is laid out from measured text: it is measured again once a web font is in use
    new FontsSettled(this, () => {
      this.ruler.clear();
      this.requestUpdate();
    });
  }

  static override editor(): Promise<CardEditor> {
    return import('./readouts-editor.js');
  }
  static override aliases: AliasSpec = { items: { rows: ITEM_ALIASES } };

  static getStubConfig(
    hass: HomeAssistant | undefined,
    entities: readonly string[],
  ): ReadoutsCardConfig {
    const numeric = entities.filter(
      (id) => id.startsWith('sensor.') && Number.isFinite(Number(hass?.states[id]?.state)),
    );
    return { type: 'custom:fluvy-readouts-card', entities: numeric.slice(0, 3) };
  }

  /**
   * Both spellings end up in `rows`, and `entities` keeps the ids: `- sensor.x` and `- entity: sensor.x` are the same
   * thing; four at most.
   */
  protected override prepare(config: ReadoutsCardConfig): ReadoutsCardConfig {
    const rows = itemsOf<ReadoutConfig>(listOf(config, 'rows', ['entities'])).slice(0, MAX);
    const hours = typeof config.hours === 'number' && config.hours > 0 ? config.hours : 6;
    return { ...config, rows, entities: rows.map((row) => row.entity), hours };
  }

  override getCardSize(): number {
    return this.items().length > 3 ? 3 : 2;
  }
  override getGridOptions(): LovelaceGridOptions {
    return { columns: 12, rows: 'auto', min_columns: 6 };
  }

  private items(): readonly ReadoutConfig[] {
    return (this.config?.rows ?? []).filter((row): row is ReadoutConfig => typeof row !== 'string');
  }

  /* ---------- trend ---------- */

  private readonly baselines = new Map<string, { at: number; baseline: Baseline | null }>();
  private readonly loading = new Set<string>();

  private async loadBaseline(hass: HomeAssistant, entityId: string, hours: number): Promise<void> {
    const key = `${entityId}|${hours}`;
    const known = this.baselines.get(key);
    if (this.loading.has(key) || (known && Date.now() - known.at < REFRESH)) return;
    this.loading.add(key);
    const series = await fetchHistory(hass, entityId, hours, POINTS); // resolves to null on any failure
    this.loading.delete(key);
    const baseline = series ? baselineOf(series.values, series.min, series.max) : null;
    this.baselines.set(key, { at: Date.now(), baseline });
    const moved =
      baseline?.base !== known?.baseline?.base || baseline?.range !== known?.baseline?.range;
    if (moved && this.isConnected) this.requestUpdate();
  }

  private trend(entityId: string, value: number | null): 'up' | 'down' | null {
    const baseline = this.baselines.get(`${entityId}|${this.config?.hours ?? 6}`)?.baseline;
    if (!baseline || value === null || baseline.range <= 0) return null;
    const delta = value - baseline.base;
    if (Math.abs(delta) < baseline.range / 100) return null;
    return delta > 0 ? 'up' : 'down';
  }

  /* ---------- layout ---------- */

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (!this.hass) return;
    for (const { entity } of this.items()) {
      if (this.entity(entity).number !== null)
        void this.loadBaseline(this.hass, entity, this.config?.hours ?? 6);
    }
  }

  /**
   * The row laid out from what it measures in the card's own classes (1.27, #294: 88 a column, fixed, laid three as two
   * and one in a phone's 288): a column for each readout (four two by two in the grid), and what does not hold its
   * column gives way in order — the names' tracking (the row's, where one would be cut), the figures' size (m → s →
   * xs), their arrows (the sizes again without them), then their unit ("21.4°") — before a column goes, a shorter
   * last row's one readout taking the whole row. A name asks for `NAME` at most; one column holds whatever is left, a
   * state that is a word ending in its ellipsis.
   */
  private laid(cells: readonly Cell[]): Laid {
    const most = cells.length === MAX && this.config?.variant !== 'row' ? 2 : cells.length;
    for (let columns = Math.max(1, most); ; columns -= 1) {
      const room = roomsOf(this.contentWidth, cells.length, columns);
      const holds = (wide: (cell: Cell) => number): boolean =>
        cells.every((cell, index) => wide(cell) <= room(index));
      const named = (cls: string, most = Infinity): boolean =>
        holds(({ label }) => Math.min(most, this.ruler.width(cls, label)));
      const untracked = !named(LABEL);
      const step = STEPS.find(({ size, arrow, short }) =>
        holds(
          (cell) =>
            figureWidth(this.ruler, cell, size, short) + (arrow && cell.trend ? ARROW[size] : 0),
        ),
      );
      if ((step && named(untracked ? UNTRACKED : LABEL, NAME)) || columns < 2)
        return { columns, untracked, step: step ?? STEPS[STEPS.length - 1]! };
    }
  }

  /* ---------- render ---------- */

  protected renderCard(): TemplateResult {
    const cells = this.items().map((item): Cell => {
      const view = this.entity(item.entity);
      return {
        item,
        view,
        label: this.nameFor(view, item.name),
        ...giving(askedParts(this.hass, view, { ...this.config, ...item }), degree(this.hass)),
        trend: view.status === 'ok' ? this.trend(item.entity, view.number) : null,
      };
    });
    const panel = emptyPanel(this, !cells.length, 'chart', 'common.no_readings');
    // the panel takes the strip's one column
    const { columns, untracked, step } = this.laid(cells);
    // three readouts in two columns: the third is centred under the pair, not left under one of them
    const orphan = cells.length % columns ? cells[cells.length - 1] : null;

    // equal cells: the readouts are centred in them, so the row reads as one evenly distributed set at any width
    return html`<article
      class="fv-card hm-stats"
      data-card
      style="grid-template-columns:repeat(${columns}, minmax(0, 1fr))"
    >
      ${panel}
      ${cells.map((cell) => {
        const { item, view, label, trend } = cell;
        const { value, unit, tight } = (step.short && cell.short) || cell;
        // a reading past a threshold (1.22, #204): its figure in the band's colour, its icon and words beside its name
        const band = this.band(item, view);
        const said = [
          view.status === 'ok'
            ? `${cell.value}${cell.unit ? ` ${cell.unit}` : ''}`
            : stateText(this.hass, view),
          band?.label,
          trend && s(this.hass, trend === 'up' ? 'rising' : 'falling'),
        ]
          .filter(Boolean)
          .join(', ');
        const { onTap, onHold } = this.pressOf(item, item.entity);
        return html`<div
          class="fv-readout hm-stat fv-readout--${step.size} ${view.status === 'ok' ? '' : 'is-off'} ${orphan === cell ? 'is-orphan' : ''}"
          role="button"
          tabindex="0"
          data-target
          data-ink=${band?.ink ?? nothing}
          data-accent=${band?.accent ?? nothing}
          aria-label=${`${label}: ${said}`}
          .fvTap=${onTap}
          .fvHold=${onHold}
          @pointerdown=${startPress}
          @click=${clickPress}
          @contextmenu=${onHold ? preventMenu : nothing}
          @keydown=${activateKey(onTap, onHold)}
        >
          <p class=${untracked ? UNTRACKED : LABEL}>${banded(label, band)}</p>
          <p class="fv-readout__value">
            <span>${value}</span>${unit ? unitSpan(unit, tight) : nothing}${
              trend && step.arrow
                ? html`<span class="fv-trend ${trend === 'down' ? 'fv-trend--down' : ''}"
                    >${glyph(trend === 'down' ? 'trendDown' : 'trendUp')}</span
                  >`
                : nothing
            }
          </p>
        </div>`;
      })}
    </article>`;
  }
}
