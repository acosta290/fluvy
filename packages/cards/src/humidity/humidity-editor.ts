import { chartDefaults, strings as words, type LovelaceConfigForm } from '@fluvy/core';
import { BADGE_BASE } from '../shared/base.js';
import {
  actionFields,
  appearanceSection,
  boolField,
  colourFields,
  editorLabels,
  entityField,
  fieldRow,
  headFields,
  headSection,
  nameIconFields,
  numberField,
  onlyWhen,
  ownTextField,
  READING_BASE,
  readingFields,
  rowsFields,
  rowsList,
  selectField,
  showsSection,
  TEMPERATURE_BASE,
} from '../shared/form.js';
import { configKeys } from '../shared/config.js';
import {
  PART_WORDS,
  PARTS_LABELS,
  buttonsList,
  partsEditor,
  quickFields,
  quickList,
} from '../shared/parts-editor.js';
import type { EditorChoices, EditorDefaults, RowsListSpec } from '../shared/rows-editor.js';
import {
  bandOf,
  HUMIDITY_SECTIONS,
  humiditySections,
  type HumidityCardConfig,
} from './humidity-card.js';

/** The humidity card's editor: fetched by its `editor()` the first time the card is edited, never by a dashboard. */

const strings = words('humidity');

/** The card's parts in an order of its own (#284), each by its word. */
const parts = partsEditor(HUMIDITY_SECTIONS, humiditySections, {
  head: PART_WORDS.head,
  value: 'humidity.relative_short',
  band: 'option.band',
  trend: 'humidity.trend',
  humidifier: 'humidity.humidifier_entity',
  rows: PART_WORDS.rows,
  buttons: PART_WORDS.buttons,
  quick_actions: PART_WORDS.quick_actions,
});

export const base = [...BADGE_BASE, ...READING_BASE, ...TEMPERATURE_BASE];

export const keys = configKeys<HumidityCardConfig>()([
  'subtitle',
  'low',
  'high',
  'temperature_entity',
  'hours',
  'show_trend',
  'humidifier_entity',
  'gauge',
  'animate',
  'rows',
  'show_rows',
  'max_rows',
  'sections',
  'buttons',
  'quick_actions',
  'show_quick_states',
  'quick_state_position',
]);

/** The rows it lists under its own (#262), the keys and the quick actions (#284). */
export const lists: readonly RowsListSpec[] = [rowsList(), buttonsList(), quickList()];

/** What the editor shows where the config says nothing: what the card does then. */
export const defaults: EditorDefaults = (config) => ({
  show_trend: true,
  gauge: bandOf(config),
  animate: chartDefaults().settings.animate,
  show_rows: true,
  sections: parts.standing(config),
  show_quick_states: false,
  quick_state_position: 'under',
});

/** The list of parts holds the ones the card can draw for its config. */
export const choices: EditorChoices = (config) => ({ sections: parts.choices(config) });

export function getConfigForm(): LovelaceConfigForm {
  return {
    schema: [
      entityField(['sensor', 'number', 'input_number']),
      nameIconFields(),
      headSection(headFields({ badge: true }), ownTextField('subtitle')),
      showsSection(
        // the card's parts in an order of its own (#284): the ones it can draw, dragged into order, the rest left out
        parts.field,
        // the comfort band, the room's temperature (the dew point is read with it), the humidifier, the trend
        fieldRow(numberField('low', 0, 100), numberField('high', 0, 100)),
        {
          name: 'temperature_entity',
          selector: { entity: { domain: ['sensor'], device_class: 'temperature' } },
        },
        {
          name: 'humidifier_entity',
          selector: { entity: { domain: ['humidifier', 'switch', 'fan', 'input_boolean'] } },
        },
        fieldRow(numberField('hours', 1, 48), parts.partSwitch('show_trend')),
        ...rowsFields(undefined, parts.partSwitch('show_rows')),
        // what the quick actions say of their state, and where (#284, as a room's)
        ...quickFields(),
      ),
      appearanceSection(
        ...colourFields({ degrees: 'named' }),
        // the band's two looks: the ruler with the reading's marker, or the liquid; the liquid moves, or rests on its
        // first frame; on the ruler the reading is its needle or a thin bar, its scale under it (#271)
        fieldRow(
          selectField('gauge', ['ticks', 'liquid'], { words: { ticks: 'ruler' } }),
          onlyWhen((data) => bandOf(data) === 'liquid', boolField('animate')),
        ),
        onlyWhen((data) => bandOf(data) !== 'liquid', readingFields()),
      ),
      actionFields({ icon: true }),
    ],
    ...editorLabels(
      strings,
      {
        low: 'low',
        high: 'high',
        temperature_entity: 'temperature_entity',
        humidifier_entity: 'humidifier_entity',
      },
      PARTS_LABELS,
    ),
  };
}
