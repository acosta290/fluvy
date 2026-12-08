// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fitPills, fitPillsSoon } from '../parts.js';

/*
 * A pill's width as `fitPills` gives it, in a layout of 8 px a letter where a glyph and the gap after it take 28: what a
 * range over the pill's content measures (happy-dom lays nothing out).
 */
const measure = Range.prototype.getBoundingClientRect;
let perLetter = 8;
beforeEach(() => {
  Range.prototype.getBoundingClientRect = function (this: Range) {
    const box = this.startContainer as Element;
    const width = (box.textContent?.length ?? 0) * perLetter + (box.querySelector('i') ? 28 : 0);
    return { width } as DOMRect;
  };
});
afterEach(() => {
  Range.prototype.getBoundingClientRect = measure;
  perLetter = 8;
  document.body.replaceChildren();
});

describe('a fitted pill', () => {
  it('is measured again when its glyph comes or goes beside the same words, and only then', () => {
    const pill = document.createElement('span');
    pill.dataset['fit'] = '28';
    pill.innerHTML = '<span class="fv-chip__name">Garten</span>';
    document.body.append(pill);
    fitPills(document.body);
    // "Garten" (48) and its 28, on the 4 grid
    expect(pill.style.width).toBe('76px');
    // the room gives the glyph room: the pill holds it, the name whole beside it
    pill.prepend(document.createElement('i'));
    fitPills(document.body);
    expect(pill.style.width).toBe('104px');
    pill.querySelector('i')!.remove();
    fitPills(document.body);
    expect(pill.style.width).toBe('76px');
    // the same words, nothing beside them that changed: kept as fitted (a web font's arrival forces it)
    perLetter = 9;
    fitPills(document.body);
    expect(pill.style.width).toBe('76px');
    fitPills(document.body, true);
    expect(pill.style.width).toBe('84px');
  });
});

describe('the pills of cards drawn together (#338)', () => {
  /** A card's root holding a pill of `words`, its sides 28. */
  const root = (words: string): HTMLElement => {
    const card = document.createElement('div');
    card.innerHTML = `<span data-fit="28"><span class="fv-chip__name">${words}</span></span>`;
    document.body.append(card);
    return card;
  };

  it('are fitted together once the task’s renders are done: every one set free before any is read', async () => {
    const cards = [root('Garten'), root('Kitchen'), root('Hall')];
    const pills = cards.map((card) => card.querySelector<HTMLElement>('[data-fit]')!);
    const free: boolean[] = [];
    const read = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function (this: Element) {
      free.push(pills.every((pill) => pill.style.width === 'max-content'));
      return read.call(this);
    };
    try {
      for (const card of cards) fitPillsSoon(card);
      // a card drawn in the same task asks again: fitted once, with the rest
      fitPillsSoon(cards[0]!);
      expect(pills.map((pill) => pill.style.width)).toEqual(['', '', '']);
      await Promise.resolve();
    } finally {
      Element.prototype.getBoundingClientRect = read;
    }
    expect(free).toEqual([true, true, true]);
    expect(pills.map((pill) => pill.style.width)).toEqual(['76px', '84px', '60px']);
  });

  it('are fitted again where a face landed, and only there', async () => {
    const [one, two] = [root('Garten'), root('Kitchen')];
    fitPills(document.body);
    perLetter = 9;
    fitPillsSoon(one, true);
    fitPillsSoon(two);
    await Promise.resolve();
    expect(
      [one, two].map((card) => card.querySelector<HTMLElement>('[data-fit]')!.style.width),
    ).toEqual(['84px', '84px']);
  });
});
