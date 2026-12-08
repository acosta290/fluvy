import {
  lightDefaults,
  resolveEntity,
  restIcon,
  type HaFormSchemaItem,
  type LovelaceConfigForm,
} from '@fluvy/core';
import {
  actionFields,
  acts,
  appearanceSection,
  askedSliderStyle,
  boolField,
  choiceField,
  colourFields,
  drawsSwitch,
  endsReadouts,
  entitiesField,
  entityField,
  entityPictureField,
  fieldRow,
  formLabels,
  headSection,
  joinsReadouts,
  lightColourFields,
  lineReadoutsField,
  listed,
  nameField,
  nameIconFields,
  numberFields,
  onlyWhen,
  readoutsLayoutField,
  selectField,
  showActionField,
  showsSection,
  sinceChoices,
  sinceField,
  sliderFields,
  steps,
  switches,
  asksFirst,
  TEMPERATURE_BASE,
  thresholdsList,
  tintField,
  unitChoices,
} from '../shared/form.js';
import { roundsList, type RoundSets } from '../room/room-editor.js';
import { restIconField, tileHeadFields } from '../tiles/tiles-editor.js';
import { ENTITY_BASE, ICON_ACTIONS_BASE, SLIDER_BASE, type BaseKey } from '../shared/base.js';
import { configKeys } from '../shared/config.js';
import type { EditorChoices, EditorDefaults, RowsListSpec } from '../shared/rows-editor.js';
import { ladderOf } from '../shared/units.js';
import { ruled, TILE_SIZES, tintsAtRest, type TileCardConfig } from './tile-card.js';

/** The tile card's editor: fetched by its `editor()` the first time the card is edited, never by a dashboard. */

export const base: readonly BaseKey[] = [
  ...ENTITY_BASE,
  'show_entity_picture',
  'name_lines',
  ...SLIDER_BASE,
  ...ICON_ACTIONS_BASE,
  ...TEMPERATURE_BASE,
];

export const keys = configKeys<TileCardConfig>()([
  'size',
  'show_switch',
  'switch_style',
  'show_action',
  'slider',
  'show_stepper',
  'confirm',
  'quick_actions',
  'readouts',
  'line_readouts',
  'readouts_layout',
  'since',
  'thresholds',
  'tint',
  'rest_icon',
  'light_colors',
  'light_whites',
]);

export const defaults: EditorDefaults = () => ({
  size: 'large',
  show_entity_picture: false,
  name_lines: '1',
  show_switch: true,
  switch_style: 'toggle',
  show_action: false,
  slider: false,
  show_stepper: false,
  confirm: false,
  line_readouts: 'first',
  readouts_layout: 'line',
  since: '',
  tint: 'on',
  rest_icon: restIcon(),
  light_colors: lightDefaults().colors,
  light_whites: 'temperature',
});

/** `since` offers the house's timestamp sensors. */
export const choices: EditorChoices = sinceChoices;

/** Whether the tile is large: its size where its config names none. */
const large = (size: unknown): boolean => size === 'large' || size === undefined;

/** Whether the tile draws a switch that has a style: a large one that shows it, a compact one, of an entity that switches. */
const styled: NonNullable<HaFormSchemaItem['when']> = ({ size, entity, show_switch }) =>
  drawsSwitch(size, show_switch) && switches(entity);

/**
 * Whether the tile is large with a ruler at its foot (`ruled`): what the slider's style and its readouts hang on. A
 * wall rocker's tile has none: it switches and nothing more.
 */
const largeRuled: NonNullable<HaFormSchemaItem['when']> = (data, hass) =>
  large(data['size']) &&
  !(styled(data) && data['switch_style'] === 'rocker') &&
  ruled(resolveEntity(hass, String(data['entity'])));

/**
 * Whether a compact tile may be its own slider (`slider`, 1.27, Discussion #262): its entity is set to a level
 * (`ruled`), and the tile has no wall rocker, which switches and nothing more.
 */
const compactRuled: NonNullable<HaFormSchemaItem['when']> = (data, hass) =>
  data['size'] === 'compact' &&
  !(styled(data) && data['switch_style'] === 'rocker') &&
  ruled(resolveEntity(hass, String(data['entity'])));

/**
 * What a compact tile's rounds may stand for besides an entity (1.27, Discussion #262): its own entity's controls, by
 * their word, a round of them having nothing of its own to say.
 */
const CONTROLS_FIELD = choiceField('group', [
  ['controls', 'editor.controls'],
  ['entity', 'editor.entity'],
]);
export const TILE_ROUNDS: RoundSets = { picker: CONTROLS_FIELD, form: [CONTROLS_FIELD] };

/** A compact tile's rounds at its end, as a room's quick actions are edited, where it draws them. */
export const QUICK_ACTIONS = roundsList(
  'quick_actions',
  'room-editor.quick_actions',
  (data) => data['size'] === 'compact',
  TILE_ROUNDS,
);

/**
 * Whether the tile draws its readouts: a large one's foot is its ruler when it has one, unless the tile is its own
 * slider (the fill); a small one's line says them.
 */
const drawsReadouts: NonNullable<HaFormSchemaItem['when']> = (data, hass) =>
  !largeRuled(data, hass) || askedSliderStyle(data) === 'fill';

/**
 * A tile's readouts, item by item (#197): each a sensor, with a name of its own and the unit and the decimals its
 * figure reads in — the units its own class converts to. The template card's large tile draws the same.
 */
export const READOUTS: RowsListSpec = {
  key: 'readouts',
  title: 'editor.readouts',
  domains: ['sensor'],
  keys: ['entity', 'name', 'unit', 'decimals'],
  schema: [entityField(['sensor']), nameField(), numberFields()],
  choices: (item, hass) => {
    const state = hass?.states[String(item['entity'])];
    return state
      ? { unit: unitChoices(ladderOf(String(state.attributes['unit_of_measurement'] ?? ''))) }
      : {};
  },
};

/**
 * The readouts where the tile draws them, how they stand over them: at a compact tile's end, on a small one's line;
 * and its thresholds, the tile lit in a band's colour past one (1.22, #204).
 */
export const lists: readonly RowsListSpec[] = [
  { ...READOUTS, fields: ['readouts_layout', 'line_readouts'], when: drawsReadouts },
  thresholdsList(),
  QUICK_ACTIONS,
];

export function getConfigForm(): LovelaceConfigForm {
  return {
    schema: [
      entityField(),
      nameIconFields(),
      selectField('size', TILE_SIZES),
      headSection(
        ...tileHeadFields(
          ({ size }) => large(size),
          ({ entity }) => switches(entity),
          styled,
        ),
      ),
      showsSection(
        // a climate or a humidifier says what it is doing and what it is set to, where it said its mode; a compact
        // tile is its own slider, with rounds at its end (1.27, Discussion #262; the rows editor takes the list out
        // of the form); a number has its − and + (#297)
        fieldRow(
          onlyWhen(({ entity }) => acts(entity), showActionField()),
          onlyWhen(compactRuled, boolField('slider')),
          onlyWhen(({ entity }) => steps(entity), boolField('show_stepper')),
        ),
        sinceField(),
        { name: 'quick_actions', selector: { object: {} } },
        // the readouts are edited item by item, and how they stand over them (the rows editor takes the three out of
        // the form): at a compact tile's end, and on a small one's line the first, or every one, where it has two or
        // more
        entitiesField('readouts', ['sensor']),
        onlyWhen(
          (data) => endsReadouts(data['size'], listed(data, 'readouts').length),
          readoutsLayoutField(),
        ),
        onlyWhen(
          (data) =>
            joinsReadouts(data['size'], listed(data, 'readouts').length, data['readouts_layout']),
          lineReadoutsField(),
        ),
      ),
      // its entity's picture in its circle, where it has one (#341); its colour at rest and its icon's (#321); a
      // light's colours, for a light; the slider's style where a large tile's foot is one
      appearanceSection(
        entityPictureField(),
        ...colourFields({ degrees: 'named' }),
        fieldRow(onlyWhen(tintsAtRest, tintField()), restIconField()),
        onlyWhen(({ entity }) => String(entity).startsWith('light.'), lightColourFields()),
        ...sliderFields(true).map((row) => onlyWhen(largeRuled, row)),
      ),
      // a small tile's tap toggles what toggles, a large one's opens; its circle may be its switch; what switches it
      // may ask first (D#342)
      actionFields({
        icon: true,
        tap: null,
        iconTap: null,
        asks: ({ entity }) => asksFirst(entity),
      }),
    ],
    ...formLabels({
      readouts: 'editor.readouts',
      slider: 'cards.slider',
      quick_actions: 'room-editor.quick_actions',
    }),
  };
}
