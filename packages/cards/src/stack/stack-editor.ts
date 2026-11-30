import { strings, type HaFormSchemaItem, type LovelaceConfigForm } from '@fluvy/core';
import { EXPANDER_COLUMN } from '../expander-family.js';
import { FluvyExpanderEditor, withCards, type ListKey } from '../expander/expander-editor.js';
import { ACTIONS_BASE, ICON_ACTIONS_BASE, type BaseKey } from '../shared/base.js';
import { configKeys } from '../shared/config.js';
import {
  actionFields,
  appearanceSection,
  boolField,
  choiceField,
  colourFields,
  editorLabels,
  fieldRow,
  headFields,
  headSection,
  iconField,
  listed,
  numberField,
  onlyWhen,
  ownTextField,
  showsSection,
  textField,
} from '../shared/form.js';
import type { EditorDefaults } from '../shared/rows-editor.js';
import { DIRECTIONS, type StackCardConfig } from './stack-card.js';

/**
 * The Stack card's editor: fetched by its `editor()` the first time the card is edited, never by a dashboard, with the
 * Expander's, whose stack editor it shares. Its form is Fluvy's, as every card's; its cards are edited in Home
 * Assistant's own stack editor under the form, a tab a card, and in a code field where that editor is not to be had.
 */

const s = strings('stack');

/** A stack has no entity: its head's icon and circle, its colours, its surface and what its head answers. */
export const base: readonly BaseKey[] = [
  'icon',
  'show_icon',
  'name_lines',
  'tone',
  'color',
  'card_color',
  'card_opacity',
  'card_border',
  'card_blur',
  'stretch',
  'exact_colors',
  ...ACTIONS_BASE,
  ...ICON_ACTIONS_BASE,
];

export const keys = configKeys<StackCardConfig>()([
  'title',
  'subtitle',
  'cards',
  'direction',
  'weights',
  'wrap',
  'divider',
  'keep_cards',
  'gap',
]);

type Data = Readonly<Record<string, unknown>>;
/** The card draws a head: it has a title. */
const titled = (data: Data): boolean => Boolean(data['title']);
/** Its cards stand on its one surface: what is a surface's, and the room between them, act. */
const onSurface = (data: Data): boolean => data['keep_cards'] !== true;
/** Cards asked to stand side by side: their shares of the width and their least width act with two at least. */
const inRow = (data: Data): boolean =>
  data['direction'] === 'row' && listed(data, 'cards').length > 1;
/** What a stack without a surface still wears: its hairline, and its own colour as it is named. */
const OF_ITS_OWN: ReadonlySet<string> = new Set(['card_border', 'exact_colors']);
/** A field of its surface, or each of a row of them: shown while its cards stand on it, but what it wears of its own. */
const ofSurface = (field: HaFormSchemaItem): HaFormSchemaItem =>
  field.schema
    ? { ...field, schema: field.schema.map(ofSurface) }
    : OF_ITS_OWN.has(field.name)
      ? field
      : onlyWhen(onSurface, field);

/** What the editor shows where the config says nothing: what the card does then. */
export const defaults: EditorDefaults = (config) => ({
  direction: 'column',
  wrap: EXPANDER_COLUMN,
  divider: false,
  keep_cards: false,
  gap: config['divider'] === true ? 40 : 16,
});

export function getConfigForm(): LovelaceConfigForm {
  const [colours, ...surface] = colourFields({ unavailable: false });
  return {
    schema: [
      fieldRow(textField('title'), onlyWhen(titled, iconField())),
      fieldRow(
        choiceField(
          'direction',
          DIRECTIONS.map((direction) => [direction, `stack.editor.o_${direction}`] as const),
        ),
        boolField('keep_cards'),
      ),
      onlyWhen(titled, headSection(headFields(), ownTextField('subtitle'))),
      // how its cards stand
      showsSection(
        onlyWhen(
          inRow,
          fieldRow(
            { ...textField('weights'), helper: 'stack.editor.weights_helper' },
            { ...numberField('wrap', 0, 1000), helper: 'stack.editor.wrap_helper' },
          ),
        ),
        // a hairline and more room are between cards on one surface: joined, their own edges meet
        onlyWhen(onSurface, fieldRow(boolField('divider'), numberField('gap', 0, 64, 4))),
      ),
      // its colour is its circle's and that of Fluvy's cards it holds that name none; a tone is the circle's alone
      appearanceSection(
        ...(colours
          ? [
              {
                ...colours,
                schema: (colours.schema ?? []).map((field) =>
                  field.name === 'tone' ? onlyWhen(titled, field) : field,
                ),
              },
            ]
          : []),
        // a wash, an opacity and a blur are a surface's: joined, the hairline is all the stack draws of its own
        ...surface.map(ofSurface),
      ),
      onlyWhen(titled, actionFields({ icon: true, many: true })),
      // the code view of its cards: what edits them where Home Assistant's stack editor is not to be had
      { name: 'cards', selector: { object: {} } },
    ],
    ...editorLabels(
      s,
      {
        direction: 'editor.direction',
        weights: 'editor.weights',
        wrap: 'editor.wrap',
        keep_cards: 'editor.keep_cards',
      },
      { cards: 'expander.editor.cards', gap: 'expander.editor.gap' },
    ),
  };
}

/** The Expander's editor, its one list the stack's cards: called "Cards", as the Expander's own are. */
class FluvyStackEditor extends FluvyExpanderEditor {
  static override cardLists: readonly ListKey[] = ['cards'];
}

if (!customElements.get('fluvy-stack-editor'))
  customElements.define('fluvy-stack-editor', FluvyStackEditor);

/** The base's editor of the stack card as its own, which holds its cards in Home Assistant's stack editor too. */
export const withStack = (element: HTMLElement): Promise<HTMLElement> =>
  withCards(element, 'fluvy-stack-editor');
