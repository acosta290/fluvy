import { FluvyCard } from '@fluvy/core';

/**
 * The widths the cards of a tag measured, by tag: every card of a tag lays its classes out in the same sheets, so what
 * one measured ("On", a room's name, a unit) the next reads back without laying the page out again (#338). Kept apart
 * within a tag by the face the card's words inherit (`FluvyCard.family`: a view of a theme of its own may draw in
 * another) and by how many sheets its root wears (a lazy part's, adopted where the part is drawn: lazy sheets as many
 * are taken for the same ones, as none of them restyles a class a ruler measures). At most `SHARED` widths in all, as
 * `textWidth` keeps its own: the words of the cards on the page, never every word since it opened.
 */
const byTag = new Map<string, Map<string, number>>();
const SHARED = 2048;
/** How many widths `byTag` holds. */
let shared = 0;

/**
 * The card whose shadow `root` is, where its widths are its tag's: not one restyled on its own (card-mod's `card_mod`,
 * whose `<style>` in the card's root no other card of the tag wears), whose ruler keeps its widths to itself.
 */
const cardOf = (root: ParentNode | undefined): FluvyCard | undefined => {
  const host = (root as Partial<ShadowRoot> | undefined)?.host;
  return host instanceof FluvyCard && !host.config?.['card_mod'] ? host : undefined;
};

/** The frames rulers measure in now (`TextRuler.line`), each in the root of a render under way. */
const measuring = new Set<HTMLElement>();

/**
 * Takes every ruler's frame away: the render that measured is done (a card's `update`, else a microtask later), and
 * nothing it drew is read beside a probe in its classes.
 */
export function putRulersAway(): void {
  for (const frame of measuring) frame.remove();
  measuring.clear();
}

/**
 * Fitting text to a fluid column without guessing: the browser measures the candidate itself, in the
 * very class that will draw it, so tabular figures, tracking, the font features and the font that is
 * actually loaded all count. Results are cached per class and text — a clock measures a handful of
 * strings a day, never per frame — a card's with every card of its tag (`byTag`).
 */
export class TextRuler {
  private readonly own = new Map<string, number>();
  /**
   * The line a render's words are laid out in, taken away once the render is done (`putRulersAway`): in its box of the
   * parent class, in a frame as wide as what a probe in the root was laid out in and contained, so a word laid out lays
   * out nothing around it. The page is laid out once for a render's words, never once a word (#338).
   */
  private line: HTMLParagraphElement | undefined;

  constructor(private readonly root: () => ParentNode | undefined) {}

  /**
   * Laid-out width of `text` in the sheet class `cls` ("parent > child" when the rule is a descendant
   * one), plus an optional unit span (with its own margin) beside it. One pixel is added for the
   * rounding of layout metrics: a line that measures as fitting does fit.
   */
  width(cls: string, text: string, unitCls = '', unit = ''): number {
    const raw = this.measure(cls, text, unitCls, unit);
    return raw > 0 ? raw + 1 : 0;
  }

  /** A pill sized as `fitPills()` sizes it: the text plus its sides, up to the 4 px grid. */
  pill(cls: string, text: string, pad: number): number {
    const raw = this.measure(cls, text);
    return raw > 0 ? Math.ceil((raw + pad) / 4) * 4 : 0;
  }

  /** The layout metric itself, in whole pixels; 0 while the host is hidden (measured again next time). */
  private measure(cls: string, text: string, unitCls = '', unit = ''): number {
    const root = this.root();
    if (!root) return 0;
    const card = cardOf(root);
    let cache = this.own;
    let key = `${cls}|${text}|${unitCls}|${unit}`;
    if (card) {
      cache = byTag.get(card.localName) ?? new Map<string, number>();
      byTag.set(card.localName, cache);
      key = `${card.family}|${(root as ShadowRoot).adoptedStyleSheets.length}|${key}`;
    }
    const cached = cache.get(key);
    if (cached !== undefined) return cached;
    const path = cls.split(' > ');
    const line = this.lineIn(root);
    line.className = path.pop() ?? '';
    (line.parentElement as HTMLElement).className = path.join(' ');
    // the words written into the line's own text: nothing laid out again but the line
    (line.firstChild as Text).data = text;
    const span = unit ? line.appendChild(document.createElement('span')) : undefined;
    if (span) {
      span.className = unitCls;
      span.textContent = unit;
    }
    const width = line.offsetWidth; // layout metric: whole pixels, blind to a card that is still scaling in
    span?.remove();
    if (!(width > 0)) return width;
    // the widths of the page's cards all forgotten where they come to more than `SHARED`: measured again as asked
    if (card && ++shared > SHARED) {
      for (const widths of byTag.values()) widths.clear();
      shared = 1;
    }
    cache.set(key, width);
    return width;
  }

  /** The line in `root` (`line`): put there by a render's first word, gone once the render is done. */
  private lineIn(root: ParentNode): HTMLParagraphElement {
    const held = this.line;
    if (held?.parentElement?.parentElement?.parentNode === root) return held;
    const line = document.createElement('p');
    line.style.cssText = 'width:max-content;height:auto;margin:0;padding:0;white-space:nowrap';
    line.append('');
    const box = document.createElement('div');
    box.style.cssText = 'position:absolute;left:0;top:0';
    box.append(line);
    const frame = document.createElement('div');
    // its size and its layout contained, never its styles: a style containment is kept count of by the whole document,
    // and every word measured in one cost the page twice the styling
    frame.style.cssText =
      'position:absolute;left:0;top:0;width:100%;height:0;contain:size layout;visibility:hidden;pointer-events:none';
    frame.append(box);
    root.append(frame);
    this.line = line;
    if (!measuring.size) queueMicrotask(putRulersAway);
    measuring.add(frame);
    return line;
  }

  /** A web font arrived, or a minute passed: measure afresh, and every card of the tag with it. */
  clear(): void {
    this.own.clear();
    const widths = byTag.get(cardOf(this.root())?.localName ?? '');
    shared -= widths?.size ?? 0;
    widths?.clear();
  }
}

/** A caption segment: its text, a shorter form to fall back on, and whether the line may go without it. */
export interface Segment {
  readonly text: string;
  readonly short?: string;
  readonly optional?: boolean;
}

const join = (parts: readonly string[]): string => parts.filter(Boolean).join(' · ');

/** The line that fits: in full, then with the short forms, then losing optional segments from the end. */
export function fitLine(
  segments: readonly Segment[],
  available: number,
  width: (text: string) => number,
): string {
  const full = join(segments.map((segment) => segment.text));
  if (width(full) <= available) return full;
  const kept = segments.map((segment) => ({
    text: segment.short ?? segment.text,
    optional: segment.optional ?? false,
  }));
  let line = join(kept.map((segment) => segment.text));
  for (let i = kept.length - 1; i >= 0 && width(line) > available; i--) {
    if (!kept[i]?.optional) continue;
    kept.splice(i, 1);
    line = join(kept.map((segment) => segment.text));
  }
  return line;
}

/**
 * How many lines `text` takes broken between its words in `width`, as a line that wraps at words lays it out;
 * `Infinity` where one word alone is wider than the line, which only a break inside it would hold.
 */
export function lineCount(text: string, width: number, measure: (text: string) => number): number {
  let lines = 0;
  let line = '';
  for (const word of text.split(' ')) {
    const longer = line ? `${line} ${word}` : word;
    if (line && measure(longer) <= width) line = longer;
    else if (measure(word) > width) return Infinity;
    else {
      lines += 1;
      line = word;
    }
  }
  return lines;
}

/** The first candidate that fits, else the last (the shortest) one. */
export function firstFit<T>(
  candidates: readonly T[],
  fits: (candidate: T) => boolean,
): T | undefined {
  return candidates.find(fits) ?? candidates[candidates.length - 1];
}
