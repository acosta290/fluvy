import { declarationsCss, type PaletteMode } from '@fluvy/tokens/runtime';
import { glassCss } from '@fluvy/ui/styles/glass';
import type { CardSurface, Scope } from '../settings/schema.js';
import { attachToElementClass } from '../shell/index.js';
import { colorsOf } from './accent.js';
import { PANEL_ATTRIBUTE } from './attributes.js';

/*
 * See-through cards (1.15, #121): what a card under 100 % wears, fetched by the first card that is one (`card.ts`), so
 * a dashboard of solid cards never pays for it — what writes its own sheet (`AccentSheet`): every fill in the card's
 * and the page's colours at the card's opacity (`--fv-glass`), its solid colour kept beside it (`--fv-solid-…`) for
 * what lies over the card and what a finger holds on it, then the rules of a see-through card (`ui/styles/glass.css`:
 * those solid ones, its blur). And Home Assistant's dialogs as see-through as the cards (1.27, #289), fetched by the
 * look where the house asks for them (`engine.ts`), and its cards on the dashboards as the house's (1.28, #333),
 * fetched by the look's start where the house asks for them (`start.ts`).
 */

/** A palette's own surfaces and quiet inks, per palette × mode, kept (the last 32). */
const kept = new Map<string, string>();

/**
 * A palette's own surfaces, for a see-through card to take at its opacity: the card's, the lifted card's, the page's
 * and the sunken page's colours, its inset where it has one of its own (a surface read by its edges), the ground a
 * resting circle washes into, and the plain card a lit wash keeps for its circle (slider.css). Then its quiet inks — the secondary and the disabled words (a line under a name, a ruler's or a
 * dial's figures) and the unavailable ink — towards its main ink as far as the card lets the background through
 * (`--fv-quiet`, ui/styles/glass.css), their solid colours kept beside them as the fills' are; and the main ink and the
 * strong hairline for a ruler's and a dial's resting ticks to take the same way.
 */
function surfacesCss(paletteKey: string, mode: PaletteMode): string {
  const key = `${paletteKey}|${mode}`;
  let css = kept.get(key);
  if (css === undefined) {
    const colors = colorsOf(paletteKey, mode);
    const { card, cardElevated, page, pageAlt, borderStrong } = colors.surface;
    const { primary, secondary, disabled } = colors.text;
    css = declarationsCss([
      ['--fluvy-card', card],
      ['--fluvy-card-elevated', cardElevated],
      ['--fluvy-page', page],
      ['--fluvy-page-alt', pageAlt],
      ...(colors.line ? ([['--fluvy-inset', colors.line.inset]] as const) : []),
      ['--fluvy-wash-base', colors.washBase],
      ['--fv-card-plain', card],
      ['--fv-glass-ink', primary],
      ['--fv-solid-border-strong', borderStrong],
    ]);
    for (const [name, hex] of [
      ['text-secondary', secondary],
      ['text-disabled', disabled],
      ['unavailable', colors.unavailable.ink],
    ])
      css += `--fv-solid-${name}:${hex};--fluvy-${name}:color-mix(in srgb,${hex} var(--fv-quiet),${primary});`;
    kept.set(key, css);
    if (kept.size > 32) kept.delete(kept.keys().next().value as string);
  }
  return css;
}

/** A surface's own shadow, kept beside the hairline: a dialog's (a bottom sheet has none of its own). */
const SHADOWS: Readonly<Record<string, string>> = {
  'wa-dialog::part(dialog)': ', var(--dialog-box-shadow, var(--wa-shadow-l))',
};

/**
 * Home Assistant's dialog or bottom sheet as see-through as the house's cards (1.27, #289), over the solid base the
 * shell paints under it (`shell/css/dialogs.ts`, #242): in a browser that blurs what lies behind and mixes colours, the
 * look's colour `hex` at the opacity `glass` (from the floor of 75 up), written as figures (no variable that could fail
 * to resolve), what shows through blurred by `blur` pixels (0: Lite), closed by the hairline of what opens from a card
 * beside the surface's own shadow (`SHADOWS`), and its secondary words taken towards the main ink as a see-through
 * card's quiet inks are; a browser that blurs nothing keeps the base, and so does a value that is not one.
 */
export function seeThroughSurface(part: string, hex: string, glass: string, blur: string): string {
  if (!/^(7[5-9]|[89]\d) \d\d?$/.test(`${glass} ${blur}`)) return '';
  const rgb = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).join(' ');
  const filter = blur === '0' ? 'none' : `blur(${blur}px)`;
  return `
@supports ((backdrop-filter: none) or (-webkit-backdrop-filter: none)) and (color: color-mix(in srgb, red, red)) {
${part} { background: rgb(${rgb} / ${glass}%); -webkit-backdrop-filter: ${filter}; backdrop-filter: ${filter}; box-shadow: 0 0 0 1px var(--fluvy-edge, var(--fluvy-border))${SHADOWS[part] ?? ''}; --secondary-text-color: color-mix(in srgb, var(--fluvy-text-secondary) ${Number(glass) * 2 - 100}%, var(--fluvy-text)); --ha-dialog-header-subtitle-color: var(--secondary-text-color); }
}`;
}

/**
 * Home Assistant's cards on a dashboard as the house's own (#333: `cards.native`), in Home Assistant's own variables,
 * which cards built on its `ha-card` read too, and its view badges: the look's card colour at the cards' opacity, what
 * shows through blurred as behind a see-through card (none where the house blurs nothing, or the device draws Lite:
 * `wornLite`), no hairline where the house draws none; and while they are see-through, how much of their own ink
 * their quiet words keep (`--fv-native-quiet`, as a see-through card's: all of it solid, none from half see-through),
 * which the cards alone take (`INSIDE`). Over the look's own variables, so it follows the mode: one that did not
 * resolve leaves Home Assistant's own colour (`ha-card` falls back to `--card-background-color`). Nothing where the
 * house does not ask, or where nothing would change (solid, with its hairline).
 */
export function nativeCards({ native, opacity, blur, border }: CardSurface): string {
  if (!native) return '';
  return declarationsCss([
    ...(opacity < 100
      ? ([
          [
            '--ha-card-background',
            `color-mix(in srgb, var(--fluvy-card) ${opacity}%, transparent)`,
          ],
          ['--ha-card-backdrop-filter', blur ? 'blur(16px)' : 'none'],
          ['--fv-native-quiet', `${Math.max(0, opacity * 2 - 100)}%`],
        ] as const)
      : []),
    ...(border ? [] : ([['--ha-card-border-width', '0px']] as const)),
  ]);
}

/**
 * Inside Home Assistant's cards while they are see-through (a style query on `--fv-native-quiet`, said on the
 * dashboard): a card's secondary words, a tile's line under its name with them, go towards the main ink; the Energy
 * sankey's surface and the calendar's, which paint the card's colour again over the card's own (a block twice as
 * dense), are clear; and a heading, a card with no surface whose words lie on the page, keeps the page's inks. Each on
 * its element of Home Assistant's; text on the page (a section's title, the edit bar) is never touched, and a browser
 * that answers no style query draws them as Home Assistant does.
 */
/** Inside a card of Home Assistant's while it is see-through: its quiet words towards the main ink (`INSIDE`). */
export const CARD_INSIDE =
  '@container style(--fv-native-quiet) { :host { --secondary-text-color: color-mix(in srgb, var(--fluvy-text-secondary) var(--fv-native-quiet), var(--fluvy-text)); --ha-tile-info-secondary-color: var(--secondary-text-color); } }';

const INSIDE: readonly (readonly [tag: string, css: string])[] = [
  ['ha-card', CARD_INSIDE],
  ['ha-sankey-chart', '@container style(--fv-native-quiet) { :host { background: transparent; } }'],
  [
    'ha-full-calendar',
    '@container style(--fv-native-quiet) { #calendar { background-color: transparent; } }',
  ],
  ['hui-heading-card', ':host { --fv-native-quiet: initial; }'],
];

/** What every dashboard's panel adopts of Home Assistant's cards as the house's: made the first time the house asks. */
let native: CSSStyleSheet | undefined;

/**
 * Home Assistant's cards on the dashboards as the house says now (`nativeCards`): on every dashboard while the look
 * covers the app, on those that wear it (`PANEL_ATTRIBUTE`) while it covers the dashboards alone; never on Settings.
 * The first time, what the cards take inside them (`INSIDE`) goes on their elements too, for good: it acts only under
 * a dashboard that says it.
 */
export function wearNative(cards: CardSurface, scope: Scope): void {
  if (!native) {
    native = new CSSStyleSheet();
    void attachToElementClass('ha-panel-lovelace', native);
    for (const [tag, css] of INSIDE) {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      void attachToElementClass(tag, sheet);
    }
  }
  const css = nativeCards(cards);
  native.replaceSync(
    css && `:host${scope === 'everywhere' ? '' : `([${PANEL_ATTRIBUTE}])`}{${css}}`,
  );
}

/** The fills a see-through card takes at its opacity, wherever its sheet writes one. */
const FILL =
  /(--(?:fluvy|fv)-(?:card(?:-elevated|-plain)?|page(?:-alt)?|wash-base|inset|accent-rest(?:-inner)?)):(#[0-9a-f]{6});/g;

/**
 * A see-through card's own sheet from its solid one (`css`): the palette's surfaces on its children first (its own
 * colours after them win), each fill at the card's opacity with its solid colour beside it, then the rules of a
 * see-through card.
 */
export const seeThrough = (paletteKey: string, mode: PaletteMode, css: string): string =>
  `:host > *{${surfacesCss(paletteKey, mode)}}${css}`.replace(
    FILL,
    (_, name: string, hex: string) =>
      `${name.replace(/^--(fluvy|fv)-/, '--fv-solid-')}:${hex};${name}:color-mix(in srgb,${hex} var(--fv-glass),transparent);`,
  ) + glassCss;
