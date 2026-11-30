import { resolveEntity, type HaFormSchemaItem, type LovelaceConfigForm } from '@fluvy/core';
import { HEAD_BASE, SLIDER_BASE } from '../shared/base.js';
import {
  actionFields,
  appearanceSection,
  boolField,
  colourFields,
  entityField,
  fieldRow,
  formLabels,
  headFields,
  headSection,
  nameIconFields,
  notCompact,
  ownTextField,
  rowsFields,
  rowsList,
  selectField,
  sheetDialDefault,
  showsSection,
  sliderFields,
  stateLabels,
  stateTintFields,
  whenOffField,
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
import { STATE_TINT_KEYS } from '../shared/state-tint.js';
import type { EditorChoices, EditorDefaults, RowsListSpec } from '../shared/rows-editor.js';
import { FAN_SECTIONS, fanSections, type FanCardConfig } from './fan-card.js';

/** The fan card's editor: fetched by its `editor()` the first time the card is edited, never by a dashboard. */

export const base = [...HEAD_BASE, ...SLIDER_BASE];

/** A fan's states, as Home Assistant writes them: what the editor offers a colour for. */
const STATES = ['on', 'off'];

/** The card's parts in an order of its own (#284), each by its word. */
const parts = partsEditor(FAN_SECTIONS, fanSections, {
  head: PART_WORDS.head,
  speed: 'fan.speed',
  oscillation: 'fan.oscillate',
  direction: 'fan.direction',
  presets: 'editor.device_presets',
  rows: PART_WORDS.rows,
  buttons: PART_WORDS.buttons,
  quick_actions: PART_WORDS.quick_actions,
});

export const keys = configKeys<FanCardConfig>()([
  'subtitle',
  'variant',
  'show_stepper',
  'show_presets',
  'preset_style',
  'show_oscillation',
  'show_direction',
  'when_off',
  'sheet_dial',
  ...STATE_TINT_KEYS,
  'rows',
  'show_rows',
  'max_rows',
  'sections',
  'buttons',
  'quick_actions',
  'show_quick_states',
  'quick_state_position',
]);

/**
 * The rows it lists under its presets (#262), on every card but the compact one; the keys and the quick actions
 * (#284) on every card.
 */
export const lists: readonly RowsListSpec[] = [rowsList(notCompact), buttonsList(), quickList()];

/* fan supported_features: its speed can be set */
const SET_SPEED = 1;

/** A fan with speeds, as the house describes it (one it has not described has them): what its sheet's dial sets. */
const sets: NonNullable<HaFormSchemaItem['when']> = (data, hass) => {
  const view = resolveEntity(hass, String(data['entity']));
  return !view.stateObj || view.supports(SET_SPEED);
};

/** What the editor shows where the config says nothing: what the card does then. */
export const defaults: EditorDefaults = (config) => ({
  variant: 'full',
  show_stepper: true,
  preset_style: 'full',
  show_presets: true,
  show_oscillation: true,
  show_direction: true,
  when_off: 'all',
  show_rows: true,
  sheet_dial: sheetDialDefault('fan'),
  sections: parts.standing(config),
  show_quick_states: false,
  quick_state_position: 'under',
});

/** The list of parts holds the ones the card can draw for its config. */
export const choices: EditorChoices = (config) => ({ sections: parts.choices(config) });

export function getConfigForm(): LovelaceConfigForm {
  return {
    schema: [
      entityField(['fan']),
      nameIconFields(),
      selectField('variant', ['full', 'compact']),
      headSection(headFields(), ownTextField('subtitle')),
      showsSection(
        // the card's parts in an order of its own (#284): the ones it can draw, dragged into order, the rest left out
        parts.field,
        fieldRow(boolField('show_stepper'), whenOffField()),
        fieldRow(parts.partSwitch('show_oscillation'), parts.partSwitch('show_direction')),
        fieldRow(parts.partSwitch('show_presets'), selectField('preset_style', ['full', 'chips'])),
        ...rowsFields(notCompact, parts.partSwitch('show_rows')),
        // what the quick actions say of their state, and where (#284, as a room's)
        ...quickFields(),
      ),
      appearanceSection(...colourFields(), ...stateTintFields(STATES), ...sliderFields()),
      actionFields({ icon: true, dial: sets }),
    ],
    ...stateLabels(formLabels(PARTS_LABELS), STATES, 'fan'),
  };
}
