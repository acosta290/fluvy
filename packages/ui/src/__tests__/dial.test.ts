// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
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

describe('a gauge taken out mid-fill', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('goes on to its fill when it is put back, from where it stood (a Swipe card’s far page, set aside)', async () => {
    // the frames run by hand: a few, then the dial is set aside, then put back
    const frames = new Map<number, FrameRequestCallback>();
    let id = 0;
    let now = performance.now();
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      frames.set(++id, callback);
      return id;
    });
    vi.stubGlobal('cancelAnimationFrame', (handle: number) => frames.delete(handle));
    const run = (count: number): void => {
      for (let i = 0; i < count; i += 1) {
        const due = [...frames.values()];
        frames.clear();
        now += 16;
        due.forEach((callback) => callback(now));
      }
    };
    const dial = document.createElement('fluvy-dial') as FluvyDial;
    Object.assign(dial, { gauge: true, min: 0, max: 100, value: 80, fill: 0.8, stepper: false });
    document.body.append(dial);
    await dial.updateComplete;
    const shown = (): number => (dial as unknown as { gaugeShown: number }).gaugeShown;
    run(4);
    const stood = shown();
    expect(stood).toBeGreaterThan(0);
    expect(stood).toBeLessThan(0.8);
    dial.remove();
    run(60);
    expect(shown()).toBe(stood);
    document.body.append(dial);
    run(120);
    expect(shown()).toBeCloseTo(0.8, 3);
  });
});
