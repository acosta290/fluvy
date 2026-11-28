import {
  strings,
  type HaFormSchemaItem,
  type LovelaceCardConfig,
  type LovelaceConfigForm,
  type MessageKey,
} from '@fluvy/core';
import { css, html, nothing, type TemplateResult } from 'lit';
import {
  FluvyExpanderEditor,
  withCards,
  without,
  type ListKey,
} from '../expander/expander-editor.js';
import type { BaseKey } from '../shared/base.js';
import { configKeys } from '../shared/config.js';
import {
  accentField,
  boolField,
  cardSurfaceFields,
  choiceField,
  editorLabels,
  fieldRow,
  formLabels,
  iconField,
  listed,
  numberField,
  onlyWhen,
  selectField,
  textField,
} from '../shared/form.js';
import type { EditorDefaults } from '../shared/rows-editor.js';
import { REMEMBER, type Remember } from './memory.js';
import {
  INDICATORS,
  STYLES,
  type SwipeCardConfig,
  type SwipeIndicators,
  type SwipeStyle,
} from './swipe-card.js';

/**
 * The Swipe card's editor: fetched by its `editor()` the first time the card is edited, never by a dashboard, with the
 * Expander's, whose stack editor it shares. Its form is Fluvy's, as every card's; its cards are edited in Home
 * Assistant's own stack editor under the form, one tab a page, and in a code field where that editor is not to be had.
 * Over the stack editor each page's own words (its name and its icon, `page` on its card), where its marks draw them.
 */

const s = strings('swipe');

/** A swipe card has no entity and no head: its colour (the lit mark's) and its surface. */
export const base: readonly BaseKey[] = [
  'color',
  'card_color',
  'card_opacity',
  'card_border',
  'card_blur',
  'stretch',
  'exact_colors',
];

export const keys = configKeys<SwipeCardConfig>()([
  'cards',
  'style',
  'columns',
  'gap',
  'show_indicators',
  'indicators',
  'auto_height',
  'loop',
  'start',
  'remember',
  'autoplay',
]);

/** Each choice's word: the editor's own, or the options' where they have it. */
const STYLE_WORDS: Readonly<Record<SwipeStyle, MessageKey>> = {
  card: 'swipe.editor.o_card',
  plain: 'option.plain',
};
const REMEMBER_WORDS: Readonly<Record<Remember, MessageKey>> = {
  session: 'swipe.editor.o_session',
  off: 'option.off',
};
const INDICATOR_WORDS: Readonly<Record<SwipeIndicators, MessageKey>> = {
  dots: 'option.bar',
  icons: 'option.icons',
  labels: 'editor.names',
};
/** A select of the card's own values, each with its word. */
const choices = <T extends string>(
  name: string,
  values: readonly T[],
  words: Readonly<Record<T, MessageKey>>,
): HaFormSchemaItem =>
  choiceField(
    name,
    values.map((value) => [value, words[value]] as const),
  );

type Data = Readonly<Record<string, unknown>>;
const onSurface = (data: Data): boolean => data['style'] !== 'plain';
/** What turns it acts only with a page to turn to: two cards at least. */
const pages = (data: Data): boolean => listed(data, 'cards').length > 1;
/** What its marks are is asked only where it draws them. */
const marked = (data: Data): boolean => pages(data) && data['show_indicators'] !== false;
/** A page's own words are drawn by the marks that are icons, with or without their names. */
const worded = (data: Data): boolean =>
  marked(data) && /^(icons|labels)$/.test(String(data['indicators']));

/** What the editor shows where the config says nothing: what the card does then. */
export const defaults: EditorDefaults = (config) => ({
  style: 'card',
  columns: '1',
  gap: config['style'] === 'plain' ? 16 : 40,
  show_indicators: true,
  indicators: 'dots',
  auto_height: false,
  loop: false,
  start: 1,
  remember: 'session',
  autoplay: 0,
});

export function getConfigForm(): LovelaceConfigForm {
  return {
    schema: [
      fieldRow(
        choices('style', STYLES, STYLE_WORDS),
        onlyWhen(pages, selectField('columns', ['1', '2', '3', '4'])),
      ),
      onlyWhen(pages, fieldRow(numberField('gap', 0, 40, 4), numberField('start', 1))),
      onlyWhen(pages, fieldRow(boolField('show_indicators'), boolField('loop'))),
      onlyWhen(
        pages,
        fieldRow(
          onlyWhen(marked, choices('indicators', INDICATORS, INDICATOR_WORDS)),
          boolField('auto_height'),
        ),
      ),
      onlyWhen(
        pages,
        fieldRow(choices('remember', REMEMBER, REMEMBER_WORDS), {
          ...numberField('autoplay', 0, 3600),
          helper: 'swipe.editor.autoplay_helper',
        }),
      ),
      // its colour is the lit mark's and that of Fluvy's cards it holds that name none
      fieldRow(
        accentField('color'),
        onlyWhen(onSurface, accentField('card_color', { none: true })),
      ),
      // an opacity, a border and a blur are a surface's: without one there is nothing to wear them
      ...cardSurfaceFields().map((field) => onlyWhen(onSurface, field)),
      // the code view of its cards: what edits them where Home Assistant's stack editor is not to be had
      { name: 'cards', selector: { object: {} } },
    ],
    ...editorLabels(s, {
      cards: 'editor.cards',
      style: 'editor.style',
      columns: 'editor.columns',
      gap: 'editor.gap',
      start: 'editor.start',
      show_indicators: 'editor.show_indicators',
      indicators: 'editor.indicators',
      auto_height: 'editor.auto_height',
      loop: 'editor.loop',
      remember: 'editor.remember',
      autoplay: 'editor.autoplay',
    }),
  };
}

/** A page's own words, a row a card: its name and its icon, in the editors' words. */
const PAGE: readonly HaFormSchemaItem[] = [fieldRow(textField('name'), iconField())];
const PAGE_LABELS = formLabels();

/**
 * The Expander's editor, its one list the pages: called "Cards", the line under it saying they are one a page. Each
 * card's `page` is the swipe card's and never its card's: kept from the stack editor (`ownKey`), and edited over it, a
 * row a card under its number, where the marks draw what it says.
 */
class FluvySwipeEditor extends FluvyExpanderEditor {
  static override cardLists: readonly ListKey[] = ['cards'];
  static override ownKey = 'page';

  static override styles = css`
    ${FluvyExpanderEditor.styles}
    /* a page's row: its number where a list's row has its handle, in the list's own circle */
    .page {
      padding-left: 12px;
    }
    .page > .item__icon {
      margin-right: 8px;
      font-size: 14px;
      font-weight: 500;
    }
  `;

  protected override listWords(): readonly [title: string, helper?: string] {
    return [s(this.hass, 'editor.cards'), s(this.hass, 'editor.cards_helper')];
  }

  /** A page's words as its row's form says them: its card's `page`, which leaves the card with its last word. */
  private onPage(
    at: number,
    event: CustomEvent<{ value: Readonly<Record<string, unknown>> }>,
  ): void {
    event.stopPropagation();
    const config = this.config;
    const cards = [...listed(config ?? {}, 'cards')];
    const card = without((cards[at] as object | null) ?? {}, 'page');
    const page = Object.fromEntries(
      Object.entries(event.detail.value).filter(([, word]) => typeof word === 'string' && word),
    );
    if (!config || typeof card.type !== 'string') return;
    cards[at] = Object.keys(page).length ? { ...card, page } : card;
    this.commit({ ...config, cards });
  }

  protected override listOwn(): TemplateResult | typeof nothing {
    const config = this.config;
    if (!config || !worded({ ...defaults(config, this.hass), ...config })) return nothing;
    return html`${listed(config, 'cards').map(
      (card, at) =>
        html`<div class="item page">
          <span class="item__icon">${at + 1}</span>
          <ha-form
            .hass=${this.hass}
            .data=${(card as LovelaceCardConfig | null)?.['page'] ?? {}}
            .schema=${PAGE}
            .computeLabel=${PAGE_LABELS.computeLabel}
            @value-changed=${(event: CustomEvent<{ value: Readonly<Record<string, unknown>> }>) =>
              this.onPage(at, event)}
          ></ha-form>
        </div>`,
    )}`;
  }
}

if (!customElements.get('fluvy-swipe-editor'))
  customElements.define('fluvy-swipe-editor', FluvySwipeEditor);

/** The base's editor of the swipe card as its own, which holds its cards in Home Assistant's stack editor too. */
export const withPages = (element: HTMLElement): Promise<HTMLElement> =>
  withCards(element, 'fluvy-swipe-editor');
