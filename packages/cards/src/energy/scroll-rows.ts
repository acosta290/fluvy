import { chips, sideScroll, type ChipItem } from '@fluvy/ui';
import {
  css,
  html,
  nothing,
  type LitElement,
  type ReactiveController,
  type TemplateResult,
} from 'lit';
import { chipRow, fitsOneRow, type ChipFit } from '../shared/chips.js';

/** A scrolling row's fades, at a side with more behind it. */
const FADE = 24;

/**
 * The rows an energy card lays out once, at every width, so it stands as tall in half a section as it declares: where
 * a row's items do not hold it (a period's chips, a legend, a row of readouts or of rings), they stand each at its own
 * width on the rows the card declares, on a line that scrolls as a tab row does, fading at a side with more behind
 * it, the chosen chip brought into view as it changes. One per card (`new ScrollRows(this)`), its sheet
 * `scrollRowsStyles`.
 */
export class ScrollRows implements ReactiveController {
  /** Each row on the page, bound to the mouse once; the chosen chip last brought into view in it, by its place. */
  private readonly rows = new Map<HTMLElement, { readonly stop: () => void; shown: number }>();

  constructor(private readonly host: LitElement) {
    host.addController(this);
  }

  /** A period's chips (Day · Week · Month, the strip's Year): equal chips that fill their row where they hold it. */
  chips(items: readonly ChipItem[], onSelect: (key: string) => void, fit: ChipFit): TemplateResult {
    return fitsOneRow(items, fit)
      ? chipRow(items, onSelect, 'full', fit)
      : this.line(chips(items, onSelect));
  }

  /** `content` on a line that scrolls, its items in `rows` rows (each item in its own cell, in reading order down). */
  line(content: TemplateResult | typeof nothing, rows = 1): TemplateResult {
    return html`<div
      class="en-scroll ${rows > 1 ? 'en-scroll--rows' : ''}"
      style=${rows > 1 ? `--rows:${rows}` : nothing}
      data-scroll-row
      @scroll=${(event: Event) => this.fade(event.currentTarget as HTMLElement)}
    >
      ${content}
    </div>`;
  }

  hostUpdated(): void {
    const shown = new Set(this.host.renderRoot.querySelectorAll<HTMLElement>('.en-scroll'));
    for (const [el, row] of this.rows)
      if (!shown.has(el)) {
        row.stop();
        this.rows.delete(el);
      }
    for (const el of shown) {
      let row = this.rows.get(el);
      if (!row) this.rows.set(el, (row = { stop: sideScroll(el), shown: -1 }));
      const all = [...el.querySelectorAll<HTMLElement>('.fv-chip')];
      const chosen = all.findIndex((chip) => chip.classList.contains('is-active'));
      const active = all[chosen];
      if (active && chosen !== row.shown) {
        row.shown = chosen;
        el.scrollLeft = Math.max(0, active.offsetLeft - (el.clientWidth - active.offsetWidth) / 2);
      }
      this.fade(el);
    }
  }

  hostDisconnected(): void {
    for (const row of this.rows.values()) row.stop();
    this.rows.clear();
  }

  /** A row's fades: at a side with more behind it. */
  private fade(el: HTMLElement): void {
    const hidden = el.scrollWidth - el.clientWidth;
    el.style.setProperty('--fade-start', `${el.scrollLeft > 1 ? FADE : 0}px`);
    el.style.setProperty('--fade-end', `${hidden - el.scrollLeft > 1 ? FADE : 0}px`);
  }
}

/**
 * A scrolling row: the 4 each side and the 2 under it keep a focus ring whole (and a legend that answers the pointer,
 * which reaches 2 under its row); its own content at its own width, on one line.
 */
export const scrollRowsStyles = css`
  .en-scroll {
    position: relative;
    margin: 0 -4px -2px;
    padding: 0 4px 2px;
    overflow: auto hidden;
    overscroll-behavior-x: contain;
    scroll-padding: 0 ${FADE + 4}px;
    scrollbar-width: none;
    -webkit-mask-image: linear-gradient(
      to right,
      transparent,
      var(--fluvy-text) var(--fade-start, 0px),
      var(--fluvy-text) calc(100% - var(--fade-end, 0px)),
      transparent
    );
    mask-image: linear-gradient(
      to right,
      transparent,
      var(--fluvy-text) var(--fade-start, 0px),
      var(--fluvy-text) calc(100% - var(--fade-end, 0px)),
      transparent
    );
  }
  .en-scroll::-webkit-scrollbar {
    display: none;
  }
  .en-scroll > * {
    width: max-content;
  }
  /* chips on their line; a legend's and a row of readouts' items in columns of their own widths, 16 apart */
  .en-scroll > .fv-chips {
    flex-wrap: nowrap;
    margin-top: 0;
  }
  .en-scroll > .en-legend,
  .en-scroll > .fv-cols {
    grid-template-columns: none;
    grid-auto-flow: column;
    grid-auto-columns: max-content;
    column-gap: 16px;
  }
  /* in the rows the card declares, the next item under the one before, 12 apart as a legend's rows are */
  .en-scroll--rows > * {
    grid-template-rows: repeat(var(--rows), auto);
    row-gap: 12px;
  }
  /* a legend whose items answer the pointer: its rows 8 apart, a finger's 44 each */
  .en-scroll--rows > .en-legend--live {
    row-gap: 8px;
  }
  .en-scroll.is-dragging > * {
    pointer-events: none;
  }
`;
