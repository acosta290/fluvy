import {
  resolveEntity,
  type HaFormSchemaItem,
  type HomeAssistant,
  type LovelaceConfigForm,
  type MessageKey,
} from '@fluvy/core';
import { BADGE_BASE } from '../shared/base.js';
import { configKeys } from '../shared/config.js';
import {
  actionFields,
  appearanceSection,
  boolField,
  colourFields,
  editorWord,
  entityField,
  formLabels,
  type FormLabeler,
  headFields,
  headSection,
  nameIconFields,
  onlyWhen,
  orderedField,
  ownTextField,
  rowsFields,
  rowsList,
  sectionField,
  selectField,
  showsSection,
  textField,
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
import { MODES, modeName, panelModes, type AlarmCardConfig, type ModeKey } from './alarm-card.js';

/** The Alarm card's editor: fetched by its `editor()` the first time the card is edited, never by a dashboard. */

/** A mode's word, by its key: what its field under `mode_names` is labelled with. */
const MODE_WORDS: ReadonlyMap<string, MessageKey> = new Map(
  MODES.map((mode) => [mode.key, `alarm.${mode.tile}` as MessageKey]),
);

/** One of the Alarm card's words, in the editor's language. */
const alarmWord = (key: string): string => editorWord(`alarm.${key}` as MessageKey);

/**
 * Whether the card draws a mode: its panel has it (every mode while the panel is unknown) and its `modes`, the card's
 * or what it draws without them, keeps it.
 */
const draws =
  (key: ModeKey) =>
  (data: Readonly<Record<string, unknown>>, hass?: HomeAssistant): boolean => {
    const entity = data['entity'];
    const view = resolveEntity(hass, typeof entity === 'string' ? entity : undefined);
    const asked = data['modes'];
    return (
      (!view.stateObj || panelModes(view).some((mode) => mode.key === key)) &&
      (!Array.isArray(asked) || !asked.length || asked.includes(key))
    );
  };

/**
 * A text for each mode the card draws, held under `name`, empty while it keeps Fluvy's word (its `helper` says so in
 * the card's docs; the section says it in the editor). A name's field is named by its mode's word; a line's by the mode
 * and Fluvy's line it stands for, as the tile reads them ("Home · Perimeter"), so no two fields of the section read
 * alike.
 */
const modeTexts = (name: 'mode_names' | 'mode_descriptions'): HaFormSchemaItem => ({
  type: 'grid',
  name,
  helper: `editor.${name}_helper`,
  schema: MODES.map((mode) =>
    onlyWhen(draws(mode.key), {
      ...textField(mode.key),
      ...(name === 'mode_descriptions'
        ? { title: `${alarmWord(mode.tile)} · ${alarmWord(mode.value)}` }
        : {}),
    }),
  ),
});

/**
 * The modes in the owner's words (#336), in one section of their own: their names (`mode_names`), whether the tiles
 * say what each covers (`show_mode_descriptions`), and while they do, those lines (`mode_descriptions`).
 */
const modeWordsSection = (): HaFormSchemaItem => ({
  ...sectionField('editor.mode_names', [
    modeTexts('mode_names'),
    boolField('show_mode_descriptions'),
    onlyWhen(
      ({ show_mode_descriptions }) => show_mode_descriptions !== false,
      modeTexts('mode_descriptions'),
    ),
  ]),
  helper: 'editor.mode_names_helper',
});

/** A panel's states, as Home Assistant writes them: what the editor offers a colour for. */
const STATES = [...MODES.map((mode) => mode.state), 'arming', 'pending', 'triggered'];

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
  'mode_names',
  'mode_descriptions',
  'show_mode_descriptions',
  'variant',
  'sections',
  'buttons',
  'quick_actions',
  'show_quick_states',
  'quick_state_position',
  ...STATE_TINT_KEYS,
]);

/** Its rows, its keys and its quick actions, edited item by item. */
export const lists: readonly RowsListSpec[] = [rowsList(), buttonsList(), quickList()];

/** What the editor shows where the config says nothing: what the card does then (every mode the panel has). */
export const defaults: EditorDefaults = (config, hass) => {
  const entity = config['entity'];
  const view = resolveEntity(hass, typeof entity === 'string' ? entity : undefined);
  return {
    variant: 'tiles',
    show_mode_descriptions: true,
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
            label: modeName(hass, config as AlarmCardConfig, mode),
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
      selectField('variant', ['tiles', 'compact']),
      headSection(headFields({ badge: true }), ownTextField('subtitle')),
      showsSection(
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
        modeWordsSection(),
        ...rowsFields(undefined, parts.partSwitch('show_rows')),
        ...quickFields(),
      ),
      appearanceSection(...colourFields(), ...stateTintFields(STATES)),
      actionFields({ icon: true }),
    ],
    ...modeLabels(
      stateLabels(
        formLabels({ ...PARTS_LABELS, show_mode_descriptions: 'editor.mode_descriptions' }),
        STATES,
        'alarm_control_panel',
      ),
    ),
  };
}

/**
 * A form's labels with the modes' fields named by their modes' words (`mode_names`), and a line's by its own title
 * (`mode_descriptions`: the mode and Fluvy's line).
 */
const modeLabels = (labels: {
  readonly computeLabel: FormLabeler;
}): { readonly computeLabel: FormLabeler } => ({
  computeLabel: (schema, localize) => {
    if (schema.title && !schema.schema) return schema.title;
    const word = MODE_WORDS.get(schema.name);
    return word ? editorWord(word) : labels.computeLabel(schema, localize);
  },
});
