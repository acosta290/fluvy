// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { dialLabelRoom, FluvyDial, NAME_ROOM } from '../controls/dial.js';

if (!customElements.get('fluvy-dial')) customElements.define('fluvy-dial', FluvyDial);

afterEach(() => document.body.replaceChildren());

/**
 * A gauge dial of radius `R` reading 234 V under `label`, drawn: its word and its figure. Without a layout every text
 * is 8 a letter ("Incoming" 64, the figure 24 at any size).
 */
async function gauge(R: number, label: string) {
  const dial = document.createElement('fluvy-dial') as FluvyDial;
  Object.assign(dial, {
    gauge: true,
    radius: R,
    min: 180,
    max: 260,
    value: 234,
    fill: 0.675,
    unit: 'V',
    label,
    stepper: false,
  });
  document.body.append(dial);
  await dial.updateComplete;
  const root = dial.shadowRoot!;
  return {
    word: root.querySelector<HTMLElement>('.fv-dial__label-in')!,
    figure: root.querySelector<HTMLElement>('.fv-dial__value')!,
  };
}

describe('a gauge’s opening (1.27: the word and the figure clear of the ticks)', () => {
  it('holds the widest word over the figure at its smallest, 8 inside the ticks or 4 inside a read dial’s disc', () => {
    expect(dialLabelRoom(96)).toBeCloseTo(172.7, 1);
    expect(dialLabelRoom(52)).toBeCloseTo(81.2, 1);
    // the read dial's disc is 10 inside its ticks, on the 4 grid, and its words 4 inside its rim
    expect(dialLabelRoom(52, true)).toBeCloseTo(63.5, 1);
    // an opening too small for a line of capitals over a figure holds none
    expect(dialLabelRoom(24)).toBe(0);
  });

  it('keeps the dial’s figure where the opening is wide, its line 4 taller than its type', async () => {
    const { word, figure } = await gauge(96, 'Incoming');
    expect(figure.style.fontSize).toBe('48px');
    expect(figure.style.lineHeight).toBe('52px');
    expect(word.style.maxWidth).toBe('');
  });

  it('steps the figure down where the word over it would touch the ticks, the word coming down with its line', async () => {
    const { word, figure } = await gauge(52, 'Incoming');
    expect(figure.style.fontSize).toBe('24px');
    expect(figure.style.lineHeight).toBe('28px');
    expect(word.hasAttribute('data-name')).toBe(false);
  });

  it('cuts a person’s word that stands clear at no size where it stands, its first letters kept', async () => {
    const { word } = await gauge(52, 'Incoming supply at the meter');
    expect(word.hasAttribute('data-name')).toBe(true);
    expect(parseFloat(word.style.maxWidth)).toBeGreaterThanOrEqual(NAME_ROOM);
    expect(parseFloat(word.style.maxWidth)).toBeLessThan(28 * 8);
  });
});
