import { resolveEntity, strings, type LovelaceConfigForm, type MessageKey } from '@fluvy/core';
import { BADGE_BASE } from '../shared/base.js';
import { configKeys } from '../shared/config.js';
import {
  actionFields,
  colourFields,
  editorWord,
  entityField,
  fieldRow,
  formLabels,
  headFields,
  nameIconFields,
  orderedField,
  ownTextField,
  rowsFields,
  rowsList,
  selectField,
  stateLabels,
  stateTintFields,
} from '../shared/form.js';
import {
  PART_WORDS,
  PARTS_LABELS,
  buttonsList,
  partsEditor,
  quickFields,
  quickList,
} from '../shared/parts-editor.js';
import type { EditorChoices, EditorDefaults, RowsListSpec } from '../shared/rows-editor.js';
import { STATE_TINT_KEYS } from '../shared/state-tint.js';
import { ALARM_SECTIONS, alarmSections } from '../devices-family.js';
import { MODES, panelModes, type AlarmCardConfig } from './alarm-card.js';

/** The Alarm card's editor: fetched by its `editor()` the first time the card is edited, never by a dashboard. */

const s = strings('alarm');

/** A panel's states, as Home Assistant writes them: what the editor offers a colour for. */
const STATES = [...MODES.map((mode) => mode.state), 'arming', 'pending', 'triggered'];
/** Every layout orders its parts and draws the keys and the quick actions. */
const always = (): boolean => true;

/** The card's parts in an order of its own (#284), each by its word. */
const parts = partsEditor(ALARM_SECTIONS, alarmSections, {
  head: PART_WORDS.head,
  modes: 'alarm.mode',
  rows: PART_WORDS.rows,
  buttons: PART_WORDS.buttons,
  quick_actions: PART_WORDS.quick_actions,
});

export const base = BADGE_BASE;

export const keys = configKeys<AlarmCardConfig>()([
  'rows',
  'show_rows',
  'max_rows',
  'subtitle',
  'modes',
  'variant',
  'sections',
  'buttons',
  'quick_actions',
  'show_quick_states',
  'quick_state_position',
  ...STATE_TINT_KEYS,
]);

/** Its rows, its keys and its quick actions, edited item by item. */
export const lists: readonly RowsListSpec[] = [rowsList(), buttonsList(always), quickList(always)];

/** What the editor shows where the config says nothing: what the card does then (every mode the panel has). */
export const defaults: EditorDefaults = (config, hass) => {
  const entity = config['entity'];
  const view = resolveEntity(hass, typeof entity === 'string' ? entity : undefined);
  return {
    variant: 'tiles',
    show_rows: true,
    sections: parts.standing(config),
    show_quick_states: false,
    quick_state_position: 'under',
    ...(view.stateObj ? { modes: panelModes(view).map((mode) => mode.key) } : {}),
  };
};

/** The modes the editor offers are the panel's own; the list of parts, the ones the card can draw. */
export const choices: EditorChoices = (config, hass) => {
  const entity = config['entity'];
  const view = resolveEntity(hass, typeof entity === 'string' ? entity : undefined);
  return {
    sections: parts.choices(config),
    ...(view.stateObj
      ? {
          modes: panelModes(view).map((mode) => ({
            value: mode.key,
            label: s(hass, mode.tile),
          })),
        }
      : {}),
  };
};

export function getConfigForm(): LovelaceConfigForm {
  return {
    schema: [
      entityField(['alarm_control_panel']),
      nameIconFields(),
      headFields({ badge: true }),
      fieldRow(ownTextField('subtitle'), selectField('variant', ['tiles', 'compact'])),
      // the card's parts in an order of its own (#284): the ones it can draw, dragged into order, the rest left out
      parts.field,
      // every mode until the panel is known, then its own (`choices`), dragged into the order they show in
      orderedField(
        'modes',
        MODES.map((mode) => ({
          value: mode.key,
          label: editorWord(`alarm.${mode.tile}` as MessageKey),
        })),
      ),
      ...rowsFields(undefined, parts.partSwitch('show_rows')),
      ...quickFields(always),
      ...colourFields(),
      ...stateTintFields(STATES),
      actionFields({ icon: true }),
    ],
    ...stateLabels(formLabels(PARTS_LABELS), STATES, 'alarm_control_panel'),
  };
}
