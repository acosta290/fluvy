import { noChange, type ReactiveController, type ReactiveControllerHost } from 'lit';
import { Directive, directive, PartType, type ElementPart, type PartInfo } from 'lit/directive.js';

/**
 * Where the pointer is along the element that received the event, 0..1 — past its first `inset` px (a scale's column
 * before the plot: over it, the plot's start) — a mouse scrubs by hovering, a finger only while pressing (a resting
 * finger is about to scroll). `null` = not scrubbing.
 */
export function scrubFraction(event: PointerEvent, inset = 0): number | null {
  if (event.pointerType !== 'mouse' && event.buttons === 0 && event.type !== 'pointerdown')
    return null;
  const target = event.currentTarget as HTMLElement;
  if (event.type === 'pointerdown' && event.pointerType !== 'mouse')
    target.setPointerCapture?.(event.pointerId);
  const rect = target.getBoundingClientRect();
  const width = rect.width - inset;
  if (!(width > 0)) return null;
  return Math.min(1, Math.max(0, (event.clientX - rect.left - inset) / width));
}

/**
 * Reading a chart by pointing at it: a mouse over it, or a finger held on it, reads the value under it; the reading
 * ends when the pointer leaves (a finger lifts; a mouse keeps hovering after a click). One owner for every chart that
 * scrubs (energy, sensor, production, the history page), in the chart engine's chunk: the host keeps a controller,
 * the chart element takes `scrub(controller)`, and the render reads `controller.value` (a core card makes its
 * controller as the engine lands, `ChartLoader`'s `landed`).
 *
 *   private readonly scrubber = new ScrubController(this);
 *   html`<div class="chart" ${scrub(this.scrubber)}>…${this.scrubber.value ?? 'now'}</div>`
 *
 * `value` is the pointer's place as a fraction of the element's width (0–1) — of its plot, where the element names the
 * scale's column before it (`scrub(controller, left)`, #273) — or what `snap` makes of it (an hour's index); null while
 * nothing is scrubbed.
 */
export class ScrubController implements ReactiveController {
  value: number | null = null;

  constructor(
    private readonly host: ReactiveControllerHost,
    private readonly snap?: (fraction: number) => number,
  ) {
    host.addController(this);
  }

  hostDisconnected(): void {
    this.value = null;
  }

  /** Puts the reading at a place of the chart (0–1), or lets it go with null. What a keyboard moves. */
  set(value: number | null): void {
    const next =
      value === null ? null : Math.min(1, Math.max(0, this.snap ? this.snap(value) : value));
    if (next === this.value) return;
    this.value = next;
    this.host.requestUpdate();
  }

  /**
   * The keys that read a chart without a pointer: ← → a step (Shift, five) from where it is read, else from where the
   * chart rests (`rest`: the end of what has happened, the chart's end where it ends at now), Home and End its ends,
   * Escape lets go. Returns whether the key was taken, so a host can leave the rest alone.
   */
  readonly key = (event: KeyboardEvent, step = 0.02, rest = 1): boolean => {
    const from = this.value ?? rest;
    const far = event.shiftKey ? step * 5 : step;
    switch (event.key) {
      case 'ArrowLeft':
        this.set(from - far);
        break;
      case 'ArrowRight':
        this.set(from + far);
        break;
      case 'Home':
        this.set(0);
        break;
      case 'End':
        this.set(1);
        break;
      case 'Escape':
        if (this.value === null) return false;
        this.set(null);
        break;
      default:
        return false;
    }
    event.preventDefault();
    event.stopPropagation();
    return true;
  };

  /** Reads the chart where the pointer is: along the element, past its first `inset` px (a scale's column). */
  readonly move = (event: PointerEvent, inset = 0): void => {
    const fraction = scrubFraction(event, inset);
    if (fraction === null) return;
    const value = this.snap ? this.snap(fraction) : fraction;
    if (value === this.value) return;
    this.value = value;
    this.host.requestUpdate();
  };

  readonly end = (event: PointerEvent): void => {
    if (event.type === 'pointerup' && event.pointerType === 'mouse') return;
    if (this.value === null) return;
    this.value = null;
    this.host.requestUpdate();
  };
}

class ScrubDirective extends Directive {
  private element: Element | undefined;
  private controller: ScrubController | undefined;
  private inset = 0;

  constructor(part: PartInfo) {
    super(part);
    if (part.type !== PartType.ELEMENT) throw new Error('scrub() belongs on an element');
  }

  /** Nothing to draw: the listeners are wired in `update`. */
  render(controller: ScrubController, inset?: number): typeof noChange {
    void controller;
    void inset;
    return noChange;
  }

  override update(
    part: ElementPart,
    [controller, inset = 0]: [ScrubController, number?],
  ): typeof noChange {
    this.controller = controller;
    this.inset = inset;
    if (this.element !== part.element) {
      this.element = part.element;
      // a finger that slides along the surface reads it: the page takes only a swipe up or down (the engine's sheet)
      part.element.setAttribute('data-scrub', '');
      const move = (event: Event): void => this.controller?.move(event as PointerEvent, this.inset);
      const end = (event: Event): void => this.controller?.end(event as PointerEvent);
      for (const type of ['pointerdown', 'pointermove']) part.element.addEventListener(type, move);
      for (const type of ['pointerup', 'pointercancel', 'pointerleave'])
        part.element.addEventListener(type, end);
    }
    // a surface once read says so: from then on the marks a read brings and takes away come in the short fade, not
    // the first paint's wait after the line (the engine's sheet)
    if (controller.value !== null) part.element.setAttribute('data-read', '');
    return noChange;
  }
}

/**
 * Makes an element a chart's scrubbing surface for `controller` (see `ScrubController`): read along its plot, after
 * the `inset` px of a scale's column where it draws one, and marked `data-scrub`, so that a finger sliding along it
 * keeps reading it whatever the card's own rules say (the engine's sheet).
 */
export const scrub = directive(ScrubDirective);
