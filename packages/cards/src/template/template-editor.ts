import { resolveEntity, strings, type LovelaceConfigForm } from '@fluvy/core';
import { roundsList } from '../room/room-editor.js';
import { ruled, tintsAtRest } from '../tile/tile-card.js';
import { READOUTS, TILE_ROUNDS } from '../tile/tile-editor.js';
import { ENTITY_BASE, ICON_ACTIONS_BASE, type BaseKey } from '../shared/base.js';
import { configKeys } from '../shared/config.js';
import {
  actionFields,
  boolField,
  colourFields,
  drawsSwitch,
  editorLabels,
  editorLanguage,
  editorWord,
  entitiesField,
  entityField,
  fieldRow,
  iconField,
  nameLinesField,
  onlyWhen,
  selectField,
  showSwitchField,
  sinceChoices,
  sinceField,
  switches,
  switchStyleField,
  textField,
  tintField,
} from '../shared/form.js';
import type { EditorChoices, EditorDefaults, RowsListSpec } from '../shared/rows-editor.js';
import { KEYWORDS, VARIANTS, type TemplateCardConfig } from './template-card.js';

/** The template card's editor: fetched by its `editor()` the first time the card is edited, never by a dashboard. */

const s = strings('template');

/** What the editor says under a field that takes a template. */
const HELPERS: Readonly<Record<string, () => string>> = {
  name: () => editorWord('editor.template_helper'),
  secondary: () => editorWord('editor.secondary_helper'),
  icon: () => s(editorLanguage(), 'editor.icon_helper'),
  active: () => s(editorLanguage(), 'editor.active_helper'),
  color: () => s(editorLanguage(), 'editor.color_helper'),
};

export const base: readonly BaseKey[] = [...ENTITY_BASE, 'name_lines', ...ICON_ACTIONS_BASE];

export const keys = configKeys<TemplateCardConfig>()([
  'secondary',
  'since',
  'active',
  'tint',
  'variant',
  'show_switch',
  'switch_style',
  'readouts',
  'slider',
  'quick_actions',
]);

export const defaults: EditorDefaults = (config) => ({
  variant: 'compact',
  name_lines: '1',
  show_switch: true,
  switch_style: 'toggle',
  slider: false,
  secondary: config['entity'] ? 'state' : 'none',
  since: '',
  active: 'auto',
  tint: 'on',
});

/** `since` offers the house's timestamp sensors, as the tile's does. */
export const choices: EditorChoices = sinceChoices;

/** Whether it draws the compact tile: its own variant, or the card look. */
const compact = (data: Readonly<Record<string, unknown>>): boolean =>
  data['variant'] === 'compact' || data['variant'] === 'card';

/**
 * Its readouts, item by item as the tile's are, where it draws them: a large tile's foot; and a compact tile's rounds
 * at its end, as the tile's (1.27, Discussion #262).
 */
export const lists: readonly RowsListSpec[] = [
  { ...READOUTS, when: (data) => data['variant'] === 'large' },
  roundsList('quick_actions', 'room-editor.quick_actions', compact, TILE_ROUNDS),
];

export function getConfigForm(): LovelaceConfigForm {
  return {
    schema: [
      entityField(undefined, 'entity', false),
      fieldRow(textField('name'), iconField()),
      selectField('secondary', KEYWORDS, { custom: true }),
      // where the last change is read from: an entity's
      onlyWhen((data) => Boolean(data['entity']), sinceField()),
      fieldRow(
        selectField('variant', VARIANTS),
        selectField('active', ['auto', 'always', 'never'], { custom: true }),
      ),
      // a compact or mini tile's name may take two lines; a large one's switch may give way to its circle, where
      // its entity is one that switches
      onlyWhen((data) => data['variant'] !== 'large', nameLinesField()),
      onlyWhen(
        (data) => data['variant'] === 'large' && switches(data['entity']),
        showSwitchField(),
      ),
      // its switch's style where it draws one: a large tile that shows it, a compact one's at its row's end
      onlyWhen(
        (data) => drawsSwitch(data['variant'], data['show_switch']) && switches(data['entity']),
        switchStyleField(),
      ),
      // a compact tile its own slider where its entity is set to a level and it has no rocker, and rounds at its end
      // (1.27, Discussion #262; the rows editor takes the list out of the form)
      onlyWhen(
        (data, hass) =>
          compact(data) &&
          !(switches(data['entity']) && data['switch_style'] === 'rocker') &&
          ruled(resolveEntity(hass, String(data['entity'] ?? ''))),
        boolField('slider'),
      ),
      { name: 'quick_actions', selector: { object: {} } },
      ...colourFields(),
      // a colour at rest needs a rest and something to show then (a colour, or a tone that washes); the readouts
      // are edited item by item (the rows editor takes the field out of the form)
      onlyWhen((data, hass) => data['active'] !== 'always' && tintsAtRest(data, hass), tintField()),
      entitiesField('readouts', ['sensor']),
      // a small tile's tap toggles what toggles, a large one's opens; its circle may be its switch
      actionFields({ icon: true, tap: null, iconTap: null }),
    ],
    ...editorLabels(
      s,
      { active: 'editor.active' },
      {
        readouts: 'editor.readouts',
        slider: 'cards.slider',
        quick_actions: 'room-editor.quick_actions',
      },
    ),
    computeHelper: (schema) => HELPERS[schema.name]?.(),
  };
}
