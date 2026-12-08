import { chips, sideScroll, type ChipItem } from '@fluvy/ui';
import { css, html, type LitElement, type ReactiveController, type TemplateResult } from 'lit';
import { chipRow, fitsOneRow, type ChipFit } from '../shared/chips.js';

/** A scrolling row's fades, at a side with more behind it. */
const FADE = 24;

/**
 * A period's chips (Day · Week · Month, the strip's Year), on one row at every width, so a card stands as tall in half
 * a section as it declares: equal chips that fill the row where they hold it, else each its own width on one line that
 * scrolls, as a tab row does, the chosen one brought into view as it changes, fading at a side with more behind it.
 * One per card (`new PeriodChips(this)`), its sheet `periodChipsStyles`.
 */
export class PeriodChips implements ReactiveController {
  private row: { readonly el: HTMLElement; readonly stop: () => void } | undefined;
  /** The chosen chip last brought into view, by its place in the row. */
  private shown = -1;

  constructor(private readonly host: LitElement) {
    host.addController(this);
  }

  render(
    items: readonly ChipItem[],
    onSelect: (key: string) => void,
    fit: ChipFit,
  ): TemplateResult {
    return fitsOneRow(items, fit)
      ? chipRow(items, onSelect, 'full', fit)
      : html`<div class="en-scroll" data-scroll-row @scroll=${() => this.settle()}>
          ${chips(items, onSelect)}
        </div>`;
  }

  hostUpdated(): void {
    this.settle(true);
  }

  hostDisconnected(): void {
    this.row?.stop();
    this.row = undefined;
    this.shown = -1;
  }

  /** The row bound to the mouse once, the chosen chip brought into view where it changed (`follow`), its fades. */
  private settle(follow = false): void {
    const el = this.host.renderRoot.querySelector<HTMLElement>('.en-scroll') ?? undefined;
    if (this.row?.el !== el) {
      this.row?.stop();
      this.row = el ? { el, stop: sideScroll(el) } : undefined;
      this.shown = -1;
    }
    if (!el) return;
    const row = [...el.querySelectorAll<HTMLElement>('.fv-chip')];
    const chosen = row.findIndex((chip) => chip.classList.contains('is-active'));
    const active = row[chosen];
    if (follow && active && chosen !== this.shown) {
      this.shown = chosen;
      el.scrollLeft = Math.max(0, active.offsetLeft - (el.clientWidth - active.offsetWidth) / 2);
    }
    const hidden = el.scrollWidth - el.clientWidth;
    el.style.setProperty('--fade-start', `${el.scrollLeft > 1 ? FADE : 0}px`);
    el.style.setProperty('--fade-end', `${hidden - el.scrollLeft > 1 ? FADE : 0}px`);
  }
}

/** The scrolling row: the 4 each side keep a chip's focus ring whole. */
export const periodChipsStyles = css`
  .en-scroll {
    position: relative;
    margin: 0 -4px;
    padding: 0 4px;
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
  .en-scroll > .fv-chips {
    flex-wrap: nowrap;
    width: max-content;
    margin-top: 0;
  }
  .en-scroll.is-dragging .fv-chip {
    pointer-events: none;
  }
`;
