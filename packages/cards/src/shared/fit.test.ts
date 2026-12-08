// @vitest-environment happy-dom
import { FluvyCard } from '@fluvy/core';
import { html, type TemplateResult } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TextRuler } from './fit.js';

/*
 * #338: a ruler's widths are its tag's. Every card of a tag lays its classes out in the same sheets, so a width one
 * card measured is read back by the next without laying the page out again; a card in another face (a view of a theme
 * of its own), or wearing another sheet, measures its own. A render's words are laid out in one probe, gone once the
 * render is done. happy-dom lays nothing out: a letter is 8 px here, and every read of a probe's width is counted.
 */
class RulerCard extends FluvyCard {
  readonly ruler = new TextRuler(() => this.renderRoot as ParentNode | undefined);
  protected renderCard(): TemplateResult {
    return html`<article></article>`;
  }
}
customElements.define('fluvy-ruler-test-card', RulerCard);
customElements.define('fluvy-ruler-test-other-card', class extends RulerCard {});

// the widths are the page's: each case measures words of its own
let reads = 0;
/** What each read laid out: the line's box's class, its own and what it held. */
let laid: string[][] = [];
beforeEach(() => {
  reads = 0;
  laid = [];
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    reads += 1;
    laid.push([this.parentElement?.className ?? '', this.className, this.textContent ?? '']);
    return (this.textContent?.length ?? 0) * 8;
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

async function card(
  tag = 'fluvy-ruler-test-card',
  more: Record<string, unknown> = {},
): Promise<RulerCard> {
  const made = document.createElement(tag) as RulerCard;
  made.setConfig({ type: `custom:${tag}`, ...more });
  document.body.append(made);
  await made.updateComplete;
  return made;
}

describe('a ruler in a card', () => {
  it('reads back what another card of its tag measured, in the same face', async () => {
    const [one, two] = [await card(), await card()];
    expect(one.ruler.width('fv-row__title', 'Kitchen')).toBe(57);
    expect(two.ruler.width('fv-row__title', 'Kitchen')).toBe(57);
    expect(reads).toBe(1);
  });

  it('measures afresh in a card of another tag, of another face or wearing another sheet', async () => {
    (await card()).ruler.width('fv-row__title', 'Pantry');
    (await card('fluvy-ruler-test-other-card')).ruler.width('fv-row__title', 'Pantry');
    expect(reads).toBe(2);
    const themed = await card();
    themed.family = 'Georgia, serif';
    themed.ruler.width('fv-row__title', 'Pantry');
    expect(reads).toBe(3);
    const worn = await card();
    const root = worn.shadowRoot!;
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, new CSSStyleSheet()];
    worn.ruler.width('fv-row__title', 'Pantry');
    expect(reads).toBe(4);
  });

  it('keeps the widths of a card restyled on its own (card-mod) to itself', async () => {
    (await card()).ruler.width('fv-row__title', 'Study');
    const styled = await card('fluvy-ruler-test-card', {
      card_mod: { style: '.fv-row__title { font-size: 20px }' },
    });
    styled.ruler.width('fv-row__title', 'Study');
    styled.ruler.width('fv-row__title', 'Study');
    expect(reads).toBe(2);
    // and what it measured is none of the others'
    (await card()).ruler.width('fv-row__title', 'Garage');
    styled.ruler.width('fv-row__title', 'Garage');
    expect(reads).toBe(4);
  });

  it('keeps no more than 2048 widths for the page’s cards, measuring again what it let go', async () => {
    const one = await card();
    one.ruler.width('fv-row__title', 'Word 0');
    for (let n = 1; n <= 2048; n++) one.ruler.width('fv-row__title', `Word ${n}`);
    expect(reads).toBe(2049);
    one.ruler.width('fv-row__title', 'Word 2048');
    expect(reads).toBe(2049);
    one.ruler.width('fv-row__title', 'Word 0');
    expect(reads).toBe(2050);
  });

  it('measures every card of its tag afresh once one of them is told a face landed', async () => {
    const [one, two] = [await card(), await card()];
    one.ruler.width('fv-row__title', 'Landing');
    two.ruler.clear();
    one.ruler.width('fv-row__title', 'Landing');
    expect(reads).toBe(2);
  });

  it('lays a render’s words out in one probe, in the classes and with the unit asked, gone once it is drawn', async () => {
    const one = await card();
    const root = one.shadowRoot!;
    const children = root.children.length;
    expect(one.ruler.width('fv-readout > fv-readout__value', '21.5', 'fv-unit', '°C')).toBe(49);
    expect(one.ruler.width('fv-row__title', 'Hall')).toBe(33);
    expect(laid).toEqual([
      ['fv-readout', 'fv-readout__value', '21.5°C'],
      ['', 'fv-row__title', 'Hall'],
    ]);
    // one frame for the render's words, in the card's root until the card is drawn
    expect(root.children.length).toBe(children + 1);
    one.requestUpdate();
    await one.updateComplete;
    expect(root.children.length).toBe(children);
  });
});
