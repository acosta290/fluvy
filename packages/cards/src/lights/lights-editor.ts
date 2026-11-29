import {
  areaEntities,
  entriesOf,
  idsOf,
  type HaFormSchemaItem,
  type HomeAssistant,
  type LovelaceConfigForm,
  type MessageKey,
} from '@fluvy/core';
import { ACTIONS_BASE, ICON_ACTIONS_BASE, type BaseKey } from '../shared/base.js';
import { configKeys } from '../shared/config.js';
import {
  accentField,
  actionFields,
  appearanceSection,
  areaField,
  boolField,
  choiceField,
  colourFields,
  emptyFields,
  entityField,
  fieldRow,
  formLabels,
  headSection,
  holdsDevice,
  iconField,
  lightColourFields,
  nameIconFields,
  nameLinesField,
  namesField,
  numberField,
  listed,
  onlyWhen,
  showIconField,
  showsSection,
  sliderFields,
  switchStyleField,
  textField,
  tintField,
} from '../shared/form.js';
import { COLOURED } from '../shared/light.js';
import { EMPTY_KEYS } from '../shared/lists.js';
import type { EditorDefaults, RowsListSpec } from '../shared/rows-editor.js';
import { swatchList } from '../light/light-editor.js';
import { defaultSwatches } from '../light/swatches.js';
import type { LightItem, LightsCardConfig, LightsVariant } from './lights-card.js';

/** The lights card's editor: fetched by its `editor()` the first time the card is edited, never by a dashboard. */

type When = NonNullable<HaFormSchemaItem['when']>;

export const base: readonly BaseKey[] = [
  'name',
  'names',
  'icon',
  'tone',
  'color',
  'card_color',
  'card_opacity',
  'card_border',
  'card_blur',
  'stretch',
  'exact_colors',
  'unavailable',
  ...ACTIONS_BASE,
  'show_icon',
  // its tiles' names, not its head's (#100)
  'name_lines',
  ...ICON_ACTIONS_BASE,
  'slider_style',
  'slider_words',
];

export const keys = configKeys<LightsCardConfig>()([
  'area',
  'lamp_switches',
  'lights',
  'variant',
  'control',
  'switch_style',
  'show_count',
  'show_level',
  'show_brightness',
  'show_mixed',
  'show_color',
  'color_action',
  'color_control',
  'colors',
  'light_colors',
  'light_whites',
  'tint',
  'max_rows',
  ...EMPTY_KEYS,
]);

/** The lights the card draws, as the editor sees them: the list's, else the area's as the house has it. */
const lightsOf = (config: Readonly<Record<string, unknown>>, hass?: HomeAssistant): string[] => {
  const raw = config['lights'] ?? config['entities'];
  const listed = idsOf(entriesOf<LightItem>(Array.isArray(raw) ? raw : undefined));
  if (listed.length || !hass?.states || typeof config['area'] !== 'string') return listed;
  return areaEntities(hass, config['area'], { domains: ['light'] });
};

/** A light's colour modes as the house reports them; none where it has not described the light. */
const modesOf = (hass: HomeAssistant | undefined, id: string): readonly string[] => {
  const modes: unknown = hass?.states[id]?.attributes['supported_color_modes'];
  return Array.isArray(modes) ? modes.filter((m): m is string => typeof m === 'string') : [];
};

/**
 * Whether the colour round can act (#137): a light of the room takes a colour; one the house has not described does,
 * as a bulb it has not, and so does a card with no lights yet.
 */
const roomColours: When = (config, hass) => {
  const ids = lightsOf(config, hass);
  return (
    !ids.length ||
    ids.some((id) => {
      const modes = modesOf(hass, id);
      return !modes.length || modes.some((mode) => COLOURED.has(mode));
    })
  );
};

/** The room's head as chips, tiles and rows have it: what ends it is theirs to say (the rounds stand in its place). */
const headed = ({ variant }: Readonly<Record<string, unknown>>): boolean =>
  variant === 'chips' || variant === 'tiles' || variant === 'rows';

/** The head ends in the room's switch: asked for, or by itself over chips and tiles. */
const switched = (form: Readonly<Record<string, unknown>>): boolean =>
  headed(form) &&
  (form['control'] === 'switch' ||
    (form['variant'] !== 'rows' && (form['control'] ?? 'auto') === 'auto'));

/** The styles by their words: the default (`row`) is the rounds, so "Row" never stands beside "Rows". */
const VARIANTS: ReadonlyArray<readonly [LightsVariant, MessageKey]> = [
  ['row', 'cards.rounds'],
  ['chips', 'option.chips'],
  ['tiles', 'option.tiles'],
  ['rows', 'option.rows'],
];

/** The round is asked for. */
const colourOn = (config: Readonly<Record<string, unknown>>): boolean =>
  config['show_color'] === true;

/** The round opens the sheet (its control and its quick colours act): asked for, and not the details. */
const sheetOpens: When = (config, hass) =>
  colourOn(config) && config['color_action'] !== 'more-info' && roomColours(config, hass);

export const lists: readonly RowsListSpec[] = [
  {
    key: 'lights',
    title: 'lights.editor_lights',
    domains: ['light'],
    // how the lights that say no name are named stands over them
    fields: ['names'],
    keys: ['entity', 'name', 'icon', 'color'],
    schema: [entityField(['light']), nameIconFields(), accentField('color', { item: 'bulb' })],
  },
  // the sheet's quick colours, the light card's list, edited while the sheet is what the round opens
  swatchList(sheetOpens),
];

export const defaults: EditorDefaults = (config, hass) => ({
  lamp_switches: false,
  variant: 'row',
  control: 'auto',
  name_lines: '1',
  switch_style: 'toggle',
  show_count: true,
  show_level: true,
  show_brightness: false,
  show_mixed: false,
  show_color: false,
  color_action: 'sheet',
  color_control: 'ruler',
  colors: defaultSwatches(lightsOf(config, hass).flatMap((id) => modesOf(hass, id))),
  light_colors: true,
  light_whites: 'temperature',
  tint: 'on',
});

export function getConfigForm(): LovelaceConfigForm {
  return {
    schema: [
      areaField(),
      fieldRow(textField('name'), iconField()),
      choiceField('variant', VARIANTS),
      headSection(
        // what ends the head (#261): the rounds stand at its end themselves
        fieldRow(
          showIconField(),
          onlyWhen(headed, {
            ...choiceField('control', [
              ['auto', 'option.auto'],
              ['switch', 'option.switch'],
              ['badge', 'editor.badge'],
              ['none', 'option.none'],
            ]),
            helper: 'editor.head_end_helper',
          }),
        ),
        fieldRow(boolField('show_count'), boolField('show_level')),
        // the room's switch says when only some are on, where the head ends in it
        onlyWhen(switched, boolField('show_mixed')),
      ),
      showsSection(
        // the area's lamps on plugs among its lights, where the card finds them there (#219)
        onlyWhen((form) => Boolean(form['area']) && !listed(form, 'lights', 'entities').length, {
          ...boolField('lamp_switches'),
          helper: 'editor.lamp_switches_help',
        }),
        // the lights' names, the list's or the area's: the room's own name is the card's
        onlyWhen(holdsDevice('lights', 'entities', 'light'), namesField()),
        // the room's one brightness; the lights before the rest folds away, where each is a row (#290)
        fieldRow(
          boolField('show_brightness'),
          onlyWhen(({ variant }) => variant === 'rows', numberField('max_rows', 1)),
        ),
        // the colour round (#137), where a light of the room takes a colour; while it is on, what it opens — the
        // details only where the card is one light (a group counts as one) — and the sheet's control
        onlyWhen(
          roomColours,
          fieldRow(
            boolField('show_color'),
            onlyWhen(
              (config, hass) => colourOn(config) && lightsOf(config, hass).length === 1,
              choiceField('color_action', [
                ['sheet', 'editor.color_sheet'],
                ['more-info', 'editor.color_details'],
              ]),
            ),
          ),
        ),
        onlyWhen(
          sheetOpens,
          choiceField('color_control', [
            ['ruler', 'option.ruler'],
            ['wheel', 'editor.color_wheel'],
          ]),
        ),
        // the list is edited row by row (the rows editor takes the field out of the form)
        { name: 'colors', selector: { object: {} } },
        // the tiles' names' lines, and their switches as wall rockers, each at its tile's end
        onlyWhen(
          ({ variant }) => variant === 'tiles',
          fieldRow(nameLinesField(), switchStyleField()),
        ),
        emptyFields(),
      ),
      appearanceSection(
        ...colourFields(),
        lightColourFields(),
        // the room's brightness in a style, where the card draws it (its tiles are compact: no slider of theirs)
        ...sliderFields().map((row) =>
          onlyWhen(({ show_brightness }) => show_brightness === true, row),
        ),
        // the tiles' colour at rest: the row and the chips have no surface to wash, no tile
        onlyWhen(({ variant }) => variant === 'tiles', tintField()),
      ),
      // the room on or off where it names no tap of its own
      actionFields({ icon: true, many: true, tap: null }),
    ],
    ...formLabels({
      show_level: 'lights.editor_show_level',
      show_brightness: 'lights.editor_show_brightness',
      show_mixed: 'editor.show_mixed',
      control: 'editor.head_end',
      lamp_switches: 'editor.lamp_switches',
      show_color: 'editor.color_round',
      color_action: 'editor.color_action',
      color_control: 'editor.color_control',
      colors: 'editor.colors',
      tint: 'lights.editor_tint',
    }),
  };
}
