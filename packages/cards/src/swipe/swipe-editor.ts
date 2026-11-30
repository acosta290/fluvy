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
  yamlWord,
  type ListKey,
} from '../expander/expander-editor.js';
import type { BaseKey } from '../shared/base.js';
import { configKeys } from '../shared/config.js';
import {
  accentField,
  appearanceSection,
  boolField,
  cardSurfaceFields,
  choiceField,
  editorLabels,
  editorLanguage,
  fieldRow,
  formLabels,
  iconField,
  listed,
  numberField,
  onlyWhen,
  sectionField,
  selectField,
  showsSection,
  textField,
} from '../shared/form.js';
import type { EditorDefaults } from '../shared/rows-editor.js';
import { REMEMBER, type Remember } from './memory.js';
import {
  HEADERS,
  INDICATORS,
  POSITIONS,
  STYLES,
  type SwipeCardConfig,
  type SwipeHeaderPosition,
  type SwipePage,
  type SwipeIndicators,
  type SwipeStyle,
} from './swipe-card.js';

/**
 * The Swipe card's editor: fetched by its `editor()` the first time the card is edited, never by a dashboard, with the
 * Expander's, whose stack editor it shares. Its form is Fluvy's, as every card's; its cards are edited in Home
 * Assistant's own stack editor under the form, one tab a page, and in a code field where that editor is not to be had.
 * Over the stack editor each page's own words (its name, its icon and its id, `page` on its card), where its marks or
 * its header draw them or a card asks for it.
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
  'header',
  'header_position',
  'header_names',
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
/** Its header's: none, its pages as chips or rounds; a card of the person's is written in its code field. */
const HEADS = ['none', ...HEADERS] as const;
const HEADER_WORDS: Readonly<Record<(typeof HEADS)[number], MessageKey>> = {
  none: 'option.none',
  chips: 'option.chips',
  rounds: 'cards.rounds',
};
const POSITION_WORDS: Readonly<Record<SwipeHeaderPosition, MessageKey>> = {
  top: 'swipe.editor.o_top',
  bottom: 'swipe.editor.o_bottom',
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
/** Its header is a card of the person's: its code field stands in the select's place. */
const carded = (data: Data): boolean =>
  typeof data['header'] === 'object' && data['header'] !== null;
/** It draws its pages as chips or rounds (#291). */
const drawn = (data: Data): boolean =>
  pages(data) && (HEADERS as readonly unknown[]).includes(data['header']);
/** It has a header, drawn or a card's. */
const headed = (data: Data): boolean => carded(data) || drawn(data);
/**
 * A page's own words are drawn by the marks that are icons, with or without their names, and by a header; its id is
 * what a card of the person's asks for it by.
 */
const worded = (data: Data): boolean =>
  headed(data) || (marked(data) && /^(icons|labels)$/.test(String(data['indicators'])));

/** What the editor shows where the config says nothing: what the card does then. */
export const defaults: EditorDefaults = (config) => ({
  style: 'card',
  columns: '1',
  gap: config['style'] === 'plain' ? 16 : 40,
  show_indicators: true,
  indicators: 'dots',
  auto_height: false,
  header: 'none',
  header_position: 'top',
  header_names: false,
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
      // its marks, and its header: its pages' words drawn over them or under them, or a card of the person's in its
      // code field
      showsSection(
        onlyWhen(
          pages,
          fieldRow(
            boolField('show_indicators'),
            onlyWhen(marked, choices('indicators', INDICATORS, INDICATOR_WORDS)),
          ),
        ),
        fieldRow(
          onlyWhen((data) => pages(data) && !carded(data), choices('header', HEADS, HEADER_WORDS)),
          onlyWhen(headed, choices('header_position', POSITIONS, POSITION_WORDS)),
        ),
        onlyWhen(carded, { name: 'header', selector: { object: {} } }),
        onlyWhen(drawn, boolField('header_names')),
      ),
      // how its pages turn
      onlyWhen(
        pages,
        sectionField('swipe.pages', [
          fieldRow(numberField('start', 1), boolField('loop')),
          fieldRow(numberField('gap', 0, 40, 4), boolField('auto_height')),
          fieldRow(choices('remember', REMEMBER, REMEMBER_WORDS), {
            ...numberField('autoplay', 0, 3600),
            helper: 'swipe.editor.autoplay_helper',
          }),
        ]),
      ),
      // its colour is the lit mark's and that of Fluvy's cards it holds that name none; an opacity, a border and a
      // blur are a surface's: without one there is nothing to wear them
      appearanceSection(
        fieldRow(
          accentField('color'),
          onlyWhen(onSurface, accentField('card_color', { none: true })),
        ),
        ...cardSurfaceFields().map((field) => onlyWhen(onSurface, field)),
      ),
      // the code view of its cards: what edits them where Home Assistant's stack editor is not to be had
      { name: 'cards', selector: { object: {} } },
    ],
    ...editorLabels(
      s,
      {
        cards: 'editor.cards',
        style: 'editor.style',
        columns: 'editor.columns',
        gap: 'editor.gap',
        start: 'editor.start',
        show_indicators: 'editor.show_indicators',
        indicators: 'editor.indicators',
        auto_height: 'editor.auto_height',
        header: 'editor.header',
        loop: 'editor.loop',
        remember: 'editor.remember',
        autoplay: 'editor.autoplay',
      },
      { header_position: 'editor.position', header_names: 'editor.show_name' },
    ),
  };
}

/** A page's own words, a row a card: its name and its icon, in the editors' words, and its id. */
const PAGE: readonly HaFormSchemaItem[] = [
  fieldRow(textField('name'), iconField()),
  textField('id'),
];
const PAGE_LABELS = formLabels({ id: 'expander.editor.id' });

/**
 * The Expander's editor, its one list the pages: called "Cards", the line under it saying they are one a page. Each
 * card's `page` is the swipe card's and never its card's: kept from the stack editor (`ownKey`), and edited over it, a
 * row a card under its number, where the marks or the header draw what it says; under its id, the action another card
 * turns to it with (its number until it has one).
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

  /** A header of none is no header: its key leaves the config, as it was before one was chosen. */
  protected override commit(next: LovelaceCardConfig): void {
    super.commit(next['header'] === 'none' ? without(next, 'header') : next);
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
    return html`${listed(config, 'cards').map((card, at) => {
      const page = ((card as LovelaceCardConfig | null)?.['page'] ?? {}) as SwipePage;
      // another card's tap that turns to it: by its id, by its number until it has one
      const action = `tap_action: {action: fire-dom-event, fluvy_swipe: {page: ${yamlWord(page.id, String(at + 1))}}}`;
      return html`<div class="item page">
        <span class="item__icon">${at + 1}</span>
        <ha-form
          .hass=${this.hass}
          .data=${page}
          .schema=${PAGE}
          .computeLabel=${PAGE_LABELS.computeLabel}
          .computeHelper=${(schema: HaFormSchemaItem) =>
            schema.name === 'id' ? s(editorLanguage(), 'editor.id_helper', { action }) : undefined}
          @value-changed=${(event: CustomEvent<{ value: Readonly<Record<string, unknown>> }>) =>
            this.onPage(at, event)}
        ></ha-form>
      </div>`;
    })}`;
  }
}

if (!customElements.get('fluvy-swipe-editor'))
  customElements.define('fluvy-swipe-editor', FluvySwipeEditor);

/** The base's editor of the swipe card as its own, which holds its cards in Home Assistant's stack editor too. */
export const withPages = (element: HTMLElement): Promise<HTMLElement> =>
  withCards(element, 'fluvy-swipe-editor');
