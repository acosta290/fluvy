// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { nativeCards, wearNative } from '../look/glass.js';
import { startLook } from '../look/start.js';
import { HOUSE_DEFAULTS, type CardSurface } from '../settings/index.js';

/*
 * Home Assistant's own cards on the dashboards as the house's (#333, Appearance › Cards › Home Assistant's cards too):
 * Home Assistant's card variables, which `ha-card` and the cards built on it read, written on every dashboard's panel
 * (`ha-panel-lovelace`, a Lit class whose `elementStyles` the shell extends), never on Settings.
 */
const asked = (patch: Partial<CardSurface>): CardSurface => ({
  ...HOUSE_DEFAULTS.cards,
  native: true,
  ...patch,
});

class Panel extends HTMLElement {
  static elementStyles: CSSStyleSheet[] = [];
}

/** Home Assistant's elements the cards take their insides from, as Lit classes (each its own styles). */
const INSIDE = ['ha-card', 'ha-sankey-chart', 'ha-full-calendar', 'hui-heading-card'] as const;
const inside = Object.fromEntries(
  INSIDE.map((tag) => [
    tag,
    class extends HTMLElement {
      static elementStyles: CSSStyleSheet[] = [];
    },
  ]),
);
const sheetText = (sheet: CSSStyleSheet | undefined): string =>
  [...(sheet?.cssRules ?? [])].map((rule) => rule.cssText).join('');

describe('Home Assistant’s cards as the house’s', () => {
  it('writes nothing where the house does not ask, or where nothing would change', () => {
    expect(nativeCards({ ...HOUSE_DEFAULTS.cards, opacity: 60, border: false })).toBe('');
    expect(nativeCards(asked({}))).toBe('');
  });

  it('takes the look’s card colour at the cards’ opacity, blurred as ours, and says how quiet its words stay', () => {
    // nothing of Home Assistant's own inks on the dashboard: the cards alone take them (#333, the judge's review)
    expect(nativeCards(asked({ opacity: 60 }))).toBe(
      '--ha-card-background:color-mix(in srgb, var(--fluvy-card) 60%, transparent);' +
        '--ha-card-backdrop-filter:blur(16px);' +
        '--fv-native-quiet:20%;',
    );
    // from half see-through down, its quiet words are its main ink, as a see-through card's are
    expect(nativeCards(asked({ opacity: 30 }))).toContain('--fv-native-quiet:0%;');
    // nothing blurred where the house blurs nothing (a device in Lite wears it so)
    expect(nativeCards(asked({ opacity: 60, blur: false }))).toContain(
      '--ha-card-backdrop-filter:none;',
    );
    // solid without a border: the hairline alone goes
    expect(nativeCards(asked({ border: false }))).toBe('--ha-card-border-width:0px;');
  });

  it('wears it on the dashboards from the house’s settings, and follows the scope and the switch', async () => {
    localStorage.setItem(
      'fluvy:settings',
      JSON.stringify({ house: { cards: { opacity: 60, native: true } }, personal: {} }),
    );
    customElements.define('ha-panel-lovelace', Panel);
    for (const tag of INSIDE) customElements.define(tag, inside[tag]!);
    const panel = document.body.appendChild(new Panel());
    panel.attachShadow({ mode: 'open' });
    const handle = startLook()!;
    // the chunk fetched as the look starts: one sheet on every dashboard's panel, the open one's too, after the look's
    // own (whose card colour it takes over)
    await vi.waitFor(() => expect(Panel.elementStyles).toHaveLength(2));
    const [look, sheet] = Panel.elementStyles as [CSSStyleSheet, CSSStyleSheet];
    expect(panel.shadowRoot!.adoptedStyleSheets).toEqual([look, sheet]);
    const text = (): string => [...sheet.cssRules].map((rule) => rule.cssText).join('');
    // the look on the dashboards alone: those that wear it
    expect(text()).toMatch(/^:host\(\[fluvy-look\]\) ?\{ ?--ha-card-background/);
    // the look on the whole app: every dashboard (Settings has no dashboard's panel)
    wearNative(asked({ opacity: 60 }), 'everywhere');
    expect(text()).toMatch(/^:host ?\{ ?--ha-card-background/);
    // the switch off: Home Assistant's cards as the look draws them
    wearNative({ ...HOUSE_DEFAULTS.cards, opacity: 60 }, 'everywhere');
    expect(text()).toBe('');
    expect(Panel.elementStyles).toHaveLength(2);
    // inside the cards, under a dashboard that says it: their quiet words towards the main ink, the sankey's and the
    // calendar's own surfaces clear, a heading's words in the page's inks
    await vi.waitFor(() => expect(inside['hui-heading-card']!.elementStyles).toHaveLength(1));
    const [card, sankey, calendar, heading] = INSIDE.map((tag) =>
      sheetText(inside[tag]!.elementStyles[0]),
    );
    expect(card).toMatch(/^@container style\(--fv-native-quiet\)/);
    expect(card).toContain(
      '--secondary-text-color: color-mix(in srgb, var(--fluvy-text-secondary) var(--fv-native-quiet), var(--fluvy-text));',
    );
    expect(card).toContain('--ha-tile-info-secondary-color: var(--secondary-text-color);');
    expect(sankey).toMatch(/style\(--fv-native-quiet\).*:host \{ ?background: transparent;/s);
    expect(calendar).toMatch(
      /style\(--fv-native-quiet\).*#calendar \{ ?background-color: transparent;/s,
    );
    expect(heading).toMatch(/^:host \{ ?--fv-native-quiet: initial;/);
    handle.stop();
    localStorage.removeItem('fluvy:settings');
  });
});
