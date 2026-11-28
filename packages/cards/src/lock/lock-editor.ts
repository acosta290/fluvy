import type { LovelaceConfigForm } from '@fluvy/core';
import { BADGE_BASE } from '../shared/base.js';
import { configKeys } from '../shared/config.js';
import {
  actionFields,
  colourFields,
  entitiesField,
  entityField,
  fieldRow,
  formLabels,
  headFields,
  nameIconFields,
  onlyWhen,
  ownTextField,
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
import { LOCK_SECTIONS, lockSections } from '../devices-family.js';
import type { LockCardConfig } from './lock-card.js';

/** The Lock card's editor: fetched by its `editor()` the first time the card is edited, never by a dashboard. */

/** A lock's states, as Home Assistant writes them: what the editor offers a colour for. */
const STATES = ['locked', 'unlocked', 'locking', 'unlocking', 'open', 'opening', 'jammed'];
/** Whether the card draws rows at all (the editor offers them only then): the compact card draws none. */
const drawsRows = ({ variant }: Readonly<Record<string, unknown>>): boolean =>
  variant !== 'compact';
/** Every layout orders its parts and draws the keys and the quick actions. */
const always = (): boolean => true;

/** The card's parts in an order of its own (#284), each by its word. */
const parts = partsEditor(LOCK_SECTIONS, lockSections, {
  head: PART_WORDS.head,
  controls: 'lock.lock',
  open: 'lock.open',
  rows: PART_WORDS.rows,
  buttons: PART_WORDS.buttons,
  quick_actions: PART_WORDS.quick_actions,
});

export const base = BADGE_BASE;

export const keys = configKeys<LockCardConfig>()([
  'rows',
  'show_rows',
  'subtitle',
  'variant',
  'sections',
  'buttons',
  'quick_actions',
  'show_quick_states',
  'quick_state_position',
  ...STATE_TINT_KEYS,
]);

/** Its rows, its keys and its quick actions, edited item by item. */
export const lists: readonly RowsListSpec[] = [
  rowsList(drawsRows),
  buttonsList(always),
  quickList(always),
];

/** What the editor shows where the config says nothing: what the card does then. */
export const defaults: EditorDefaults = (config) => ({
  variant: 'full',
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
      entityField(['lock']),
      nameIconFields(),
      headFields({ badge: true }),
      fieldRow(ownTextField('subtitle'), selectField('variant', ['full', 'compact'])),
      // the card's parts in an order of its own (#284): the ones it can draw, dragged into order, the rest left out
      parts.field,
      onlyWhen(drawsRows, parts.partSwitch('show_rows')),
      entitiesField('rows'),
      ...quickFields(always),
      ...colourFields(),
      ...stateTintFields(STATES),
      actionFields({ icon: true }),
    ],
    ...stateLabels(formLabels(PARTS_LABELS), STATES, 'lock'),
  };
}
