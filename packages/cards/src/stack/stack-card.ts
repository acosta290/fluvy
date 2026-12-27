import {
  areaOf,
  cardBorder,
  localize,
  selfHide,
  strings,
  VISIBILITY_EVENT,
  type FluvyCardConfig,
  type HomeAssistant,
  type LovelaceCardConfig,
  type LovelaceGridOptions,
} from '@fluvy/core';
import { head } from '@fluvy/ui';
import {
  css,
  html,
  nothing,
  type CSSResultGroup,
  type PropertyValues,
  type TemplateResult,
} from 'lit';
import { HeadFit } from '../energy/head.js';
import { onSurface } from '../expander-family.js';
import { heldStyles, hold, ours, skinStyles, type Held } from '../expander/held.js';
import { Card, type CardEditor } from '../shared/base.js';
import { toneOf } from '../shared/colour.js';
import {
  stackCards,
  stackGap,
  stackHeaded,
  stackHeight,
  stackKept,
  stackRow,
  stackWeights,
} from '../stack-family.js';

// "No cards yet" is the Expander's: its chunk lands with `held.ts`
const s = strings('expander');

/** `column` (the default): its cards one under another. `row`: side by side, while the width holds them. */
export type StackDirection = 'column' | 'row';

export interface StackCardConfig extends FluvyCardConfig {
  /** A head over its cards; none, they stand alone. */
  title?: string;
  /** The line under the title: words, an entity (its state) or a template. */
  subtitle?: string;
  /** The cards it holds, as a stack's: any card, Fluvy's or not. */
  cards?: readonly LovelaceCardConfig[];
  direction?: StackDirection;
  /** In a row, each card's share of the width, in their order (`[2, 1]`, or "2 1"); equal where left out. */
  weights?: readonly number[] | string;
  /** The least width a card keeps in a row, in px (148: half a phone's section); narrower, the row is a column. */
  wrap?: number;
  /** A hairline between its cards, in the middle of the room between them. */
  divider?: boolean;
  /** Each card keeps its own surface, joined to the next: the stack draws none. */
  keep_cards?: boolean;
  /** The room between its cards, in px: 16 on its surface, 40 with a hairline in its middle (`divider`). */
  gap?: number;
}

export const DIRECTIONS: readonly StackDirection[] = ['column', 'row'];

/** The mark of the first of its cards that shows: no hairline stands before it. */
const FIRST = 'st-first';

/**
 * The Stack card (#275): any cards as one block, with no gap of the page between them — one under another, or side
 * by side by their shares of the width (`weights`) while each keeps its least (`wrap`: narrower, the row is a column).
 * On its one surface (the default) the cards draw none of their own, held as the Expander holds them (`held.ts`: Home
 * Assistant's own wrapper, so any card works, with its `visibility`): they stand in its column and follow one another
 * by a card's own rhythm, or with a hairline between them (`divider`). With `keep_cards` each keeps its surface and
 * the stack draws none: it joins them, square where they meet, one hairline between two and one round them all, the
 * block's corners the card's. A title gives it a head, as the Rounds card's; every card hidden, it hides too, as a
 * stack does. It declares what its cards declare: their sum, or the tallest of a row.
 */
export class FluvyStackCard extends Card<StackCardConfig> {
  /** The card's height at a 360 column, for the automatic dashboard's columns (`stackHeight`). */
  static override layoutHeight(config: LovelaceCardConfig): number {
    return stackHeight(config);
  }

  static override styles: CSSResultGroup = [
    ...(Card.styles as CSSResultGroup[]),
    css`
      /* the page's inks as the card found them, for a head that stands on the page (as onPageStyles keeps them) */
      :host {
        --fv-page-text: var(--fluvy-text);
        --fv-page-text-secondary: var(--fluvy-text-secondary);
      }
      /* a card given more height than its cards take (a section's row) gives it to them, joined (on its surface and as
         tall as its row, they stand in the middle of it: below) */
      .st-card,
      .st-plain {
        display: flex;
        flex-direction: column;
      }
      .st-cards {
        position: relative;
        display: grid;
        flex: 1 1 auto;
        grid-template-columns: var(--st-columns);
        gap: var(--st-gap);
      }
      .fv-card__head + :is(.st-cards, .st-empty) {
        margin-top: var(--st-under);
      }
      /* on its surface and as tall as its row (\`stretch\`, interaction.css): its cards are what it holds under its head,
         one group in the middle of the room, as any card's parts are */
      :host([stretch]) .st-card {
        justify-content: center;
      }
      :host([stretch]) .st-card > .st-cards {
        flex-grow: 0;
      }
      .st-cards ::slotted(*) {
        position: relative;
      }
      .st-empty {
        line-height: 20px;
      }
      /* a hairline before each card but the first that shows, in the middle of the room before it: across the column
         over a card, down the row's height beside one; and under the head, across the column */
      .is-divided ::slotted(:not(.st-first))::before,
      .fv-card__head + .is-divided::before {
        content: '';
        position: absolute;
        top: calc(var(--st-gap) / -2);
        inset-inline: 0;
        height: 1px;
        background: var(--fluvy-border);
      }
      .is-divided.is-row ::slotted(:not(.st-first))::before {
        top: 0;
        bottom: 0;
        inset-inline: calc(var(--st-gap) / -2) auto;
        width: 1px;
        height: auto;
      }
      /* before a card that is not Fluvy's, which is turned out by its own padding, the hairline stays where it was */
      .is-divided ::slotted(.ex-other:not(.st-first))::before {
        top: calc(var(--ex-y) - var(--st-gap) / 2);
        inset-inline: var(--ex-x);
      }
      .is-divided.is-row ::slotted(.ex-other:not(.st-first))::before {
        top: var(--ex-y);
        bottom: var(--ex-y);
        inset-inline: calc(var(--ex-x) - var(--st-gap) / 2) auto;
      }
      /* no surface: its cards keep theirs, and its head stands on the page, in the ink the page's background asks
         for */
      .st-plain {
        position: relative;
        animation: fv-enter 420ms var(--fv-ease-out) both;
        animation-delay: var(--fv-enter-delay, 0ms);
      }
      .st-plain > .fv-card__head {
        --fluvy-text: var(--fluvy-page-ink, var(--fv-page-text));
        --fluvy-text-secondary: var(--fluvy-page-ink-2, var(--fv-page-text-secondary));
        color: var(--fluvy-text);
      }
      /* joined: one block with the card's corners, each card square in it and without a hairline of its own (a card
         of Fluvy's by its config, in stand()), as tall as its place (its wrapper a grid that stretches it, the card
         filling it: fill()) */
      .st-joined {
        overflow: hidden;
        border-radius: var(--fluvy-radius-card);
      }
      .st-joined ::slotted(*) {
        display: grid;
        --fluvy-radius-card: 0px;
        --ha-card-border-radius: 0px;
        --ha-card-border-width: 0px;
        --ha-card-box-shadow: none;
      }
      /* the block's own hairline, over its cards: round them all, and on the first pixels of each card but the first
         that shows — where two meet; none on a stack without its border */
      :host(:not([borderless])) .st-joined::after,
      :host(:not([borderless])) .st-joined ::slotted(:not(.st-first))::after {
        content: '';
        position: absolute;
        inset: 0;
        pointer-events: none;
      }
      :host(:not([borderless])) .st-joined::after {
        border-radius: inherit;
        box-shadow: inset 0 0 0 1px var(--fluvy-edge, var(--fluvy-border));
      }
      :host(:not([borderless])) .st-joined ::slotted(:not(.st-first))::after {
        bottom: auto;
        height: 1px;
        background: var(--fluvy-border);
      }
      :host(:not([borderless])) .st-joined.is-row ::slotted(:not(.st-first))::after {
        bottom: 0;
        inset-inline-end: auto;
        width: 1px;
        height: auto;
      }
    `,
    heldStyles(css`.st-held`),
    skinStyles(css`.st-held`, css`var(--st-gap)`, css`.st-held.is-row`),
  ];

  static override properties = {
    ...Card.properties,
    shown_: { state: true },
  };
  /** The cards that show, by their places in `cards`, as a word: one hidden (its `visibility`, itself) has no place. */
  declare shown_: string;

  static override editor(): Promise<CardEditor> {
    return import('./stack-editor.js');
  }

  /** The base's editor with its cards in Home Assistant's own stack editor, as the Expander's (`stack-editor.ts`). */
  static override async getConfigElement(): Promise<HTMLElement> {
    const [element, { withStack }] = await Promise.all([
      super.getConfigElement(),
      import('./stack-editor.js'),
    ]);
    return withStack(element);
  }

  /** The house's first two lights and switches side by side, a tile each, under the first one's room (or its name). */
  static getStubConfig(
    hass: HomeAssistant | undefined,
    entities: readonly string[],
  ): StackCardConfig {
    const picked = entities.filter((id) => /^(light|switch|fan|cover)\./.test(id)).slice(0, 2);
    const room = hass?.areas?.[areaOf(hass, picked[0] ?? '') ?? '']?.name;
    return {
      type: 'custom:fluvy-stack-card',
      title: room || localize(hass, 'cards.stack'),
      direction: 'row',
      cards: picked.map((entity) => ({ type: 'custom:fluvy-tile-card', entity })),
    };
  }

  private readonly head = new HeadFit(this);
  /** The cards as its config lists them, and those built of them; and how they were built (`joined`). */
  private cards: readonly LovelaceCardConfig[] = [];
  private held: Held[] | undefined;
  private joined = false;
  /** What Home Assistant puts in the wrappers of joined cards: each card as it lands there, built late or anew. */
  private readonly landing = new MutationObserver(() => this.fill());

  constructor() {
    super();
    this.shown_ = '';
  }

  /* ---------- the house ---------- */

  override get hass(): HomeAssistant | undefined {
    return super.hass;
  }

  /** The house, handed on to its cards: every change, not only what the card itself watches. */
  override set hass(value: HomeAssistant | undefined) {
    super.hass = value;
    for (const card of this.held ?? []) card.hass(value);
  }

  /* ---------- the config ---------- */

  protected override prepare(config: StackCardConfig): StackCardConfig {
    if (config.cards !== undefined && !Array.isArray(config.cards))
      throw new Error('fluvy-stack-card: "cards" must be a list of cards');
    const cards = stackCards(config);
    const joined = stackKept(config);
    // other cards, or held another way: those built leave, and the next frame builds the new ones
    if (joined !== this.joined || JSON.stringify(cards) !== JSON.stringify(this.cards)) {
      for (const { element } of this.held ?? []) element.remove();
      this.landing.disconnect();
      this.held = undefined;
      this.cards = cards;
      this.joined = joined;
    }
    // a wash is a surface's: with none, the cards it holds would wear it on theirs
    return joined
      ? (Object.fromEntries(
          Object.entries(config).filter(([key]) => key !== 'card_color'),
        ) as StackCardConfig)
      : config;
  }

  /** Without a surface there is nothing to see through. */
  protected override get surface(): boolean {
    return !this.joined;
  }

  /** Joined, the hairline round its cards and between them is the stack's own: it follows its border too. */
  override wearSurface(): void {
    super.wearSurface();
    if (this.joined) this.toggleAttribute('borderless', !cardBorder(this.config));
  }

  /* ---------- its cards ---------- */

  /**
   * Its cards into the page, each built once and told the house as it is now. Joined, a card of Fluvy's that draws a
   * surface is built without its border: the hairlines of the block are the stack's; and each card is watched into its
   * wrapper, to fill its place (`fill`).
   */
  private stand(): void {
    this.held ??= this.cards.map((config) =>
      hold(
        this.joined && ours(config) && onSurface(config) < 40
          ? { ...config, card_border: false }
          : config,
        this.rawHass,
        this.preview,
      ),
    );
    for (const card of this.held)
      if (card.element.parentElement !== this) {
        card.hass(this.rawHass);
        this.append(card.element);
      }
    if (this.joined)
      for (const { element } of this.held) this.landing.observe(element, { childList: true });
    this.fill();
    this.gauge();
  }

  /**
   * Joined, each card of Fluvy's fills the height of its place (`fill`, the base's way of a card that fills its box):
   * side by side the row is as tall as its tallest card, and a shorter one's surface reaches the block's foot, so the
   * block has no hole; one under another, a card is its own height.
   */
  private fill(): void {
    if (!this.joined) return;
    for (const { element } of this.held ?? [])
      for (const card of element.children)
        if (card.localName.startsWith('fluvy-')) card.setAttribute('fill', '');
  }

  /**
   * What follows from which cards show: the first of them is marked (no hairline stands before it), a row shares its
   * width among them alone, and with every one hidden (by its conditions, or by itself) the card hides too, as a
   * stack does.
   */
  private gauge(): void {
    const held = this.held ?? [];
    const shown = held.flatMap(({ element }, at) => (element.hidden ? [] : [at]));
    held.forEach(({ element }, at) => element.classList.toggle(FIRST, at === shown[0]));
    this.shown_ = shown.join();
    selfHide(this, held.length > 0 && !shown.length);
  }

  /** A card it holds hid or showed itself: heard here, and said no further (the card says its own). */
  private readonly onVisibility = (event: Event): void => {
    if (event.target === this) return;
    event.stopPropagation();
    this.gauge();
  };

  override connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener(VISIBILITY_EVENT, this.onVisibility);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener(VISIBILITY_EVENT, this.onVisibility);
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (changed.has('preview')) for (const card of this.held ?? []) card.preview(this.preview);
    // its cards are in the page before it is drawn: which of them show is what it is drawn by
    if (!this.held) this.stand();
  }

  /* ---------- sizes ---------- */

  /** A masonry view's rows: its height, in rows of 50. */
  override getCardSize(): number {
    return this.config ? Math.max(1, Math.ceil(stackHeight(this.config) / 50)) : 1;
  }

  override getGridOptions(): LovelaceGridOptions {
    return { columns: 12, rows: 'auto', min_columns: 6 };
  }

  /* ---------- render ---------- */

  /**
   * Its head, where it has a title: the card's circle, its title and the line under it, the card's own button where
   * its config gives it something to run. One left with nothing in it (#259) is read aloud alone.
   */
  private renderHead(config: StackCardConfig, width: number): TemplateResult | typeof nothing {
    const title = config.title;
    if (!title) return nothing;
    const fitted = this.head.fit({ width, title, ...this.subtitle('') });
    return head({
      icon: fitted.icon ? (config.icon ?? 'grid') : null,
      small: fitted.small,
      tone: toneOf(config),
      title,
      sub: fitted.sub,
      name: true,
      cut: fitted.cut,
      // a card of many: its head answers only what its config says
      ...this.headActions(undefined),
      hidden: !stackHeaded(config),
    });
  }

  protected renderCard(): TemplateResult | typeof nothing {
    const config = this.config;
    if (!config) return nothing;
    const joined = this.joined;
    const gap = stackGap(config);
    const weights = stackWeights(config, this.cards.length);
    const shares = this.shown_
      .split(',')
      .filter(Boolean)
      .map((at) => weights[Number(at)] ?? 1);
    const row = stackRow(config, this.width, shares);
    // written whatever it lays them out as: a stack it holds would otherwise take its row's
    const columns = row ? shares.map((share) => `minmax(0,${share}fr)`).join(' ') : 'minmax(0,1fr)';
    const body = this.cards.length
      ? html`<div
          class="st-cards ${joined ? 'st-joined' : 'st-held'} ${row ? 'is-row' : ''} ${config.divider === true && !joined ? 'is-divided' : ''}"
          style="--st-gap:${gap}px;--st-columns:${columns}"
        >
          <slot></slot>
        </div>`
      : html`<p class="fv-empty st-empty">${s(this.hass, 'empty')}</p>`;
    return joined
      ? html`<div class="st-plain" style="--st-under:16px" data-card>
          ${this.renderHead(config, this.width)}${body}
        </div>`
      : html`<article class="fv-card st-card" style="--st-under:${gap}px" data-card>
          ${this.renderHead(config, this.contentWidth)}${body}
        </article>`;
  }
}
