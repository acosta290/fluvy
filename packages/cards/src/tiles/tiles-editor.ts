import {
  addEnglish,
  idsOf,
  lightDefaults,
  resolveEntity,
  restIcon,
  type HaFormSchemaItem,
  type HomeAssistant,
  type LovelaceConfigForm,
} from '@fluvy/core';
import words from '@fluvy/core/locales/en/room-editor.json';
import {
  accentField,
  actionField,
  actionFields,
  acts,
  appearanceSection,
  boolField,
  choiceField,
  colourFields,
  drawsSwitch,
  emptyFields,
  endsReadouts,
  entitiesField,
  entityField,
  entityPictureField,
  fieldRow,
  formLabels,
  holdsActing,
  groupFields,
  holdsDevice,
  holdsLight,
  holdsAsking,
  holdsSwitch,
  iconField,
  itemToggleField,
  joinsReadouts,
  lightColourFields,
  lineReadoutsField,
  listed,
  mostReadouts,
  nameIconFields,
  nameLinesField,
  namesField,
  onlyWhen,
  pictures,
  readoutsField,
  readoutsLayoutField,
  sectionField,
  selectField,
  showActionField,
  showsSection,
  showSwitchField,
  sinceChoices,
  sinceField,
  sliderFields,
  steps,
  switches,
  asksFirst,
  switchStyleField,
  TEMPERATURE_BASE,
  textField,
  thresholdsField,
  tintField,
  toneField,
  unavailableField,
} from '../shared/form.js';
import type { BaseKey } from '../shared/base.js';
import { configKeys } from '../shared/config.js';
import {
  entryOf,
  itemOf,
  type EditorChoices,
  type EditorDefaults,
  type RowsListSpec,
} from '../shared/rows-editor.js';
import { EMPTY_KEYS, GROUP_KEYS } from '../shared/lists.js';
import { ruled } from '../tile/tile-card.js';
import { SIZES, type TilesCardConfig } from './tiles-card.js';

// a tile's rounds are named in the room editor's words ("Acts on", "Show its state"): their English, in this chunk
addEnglish(words);

/** The tiles card's editor: fetched by its `editor()` the first time the card is edited, never by a dashboard. */

const COLUMNS = ['1', '2', '3', '4', 'auto'] as const;

/** The group has no entity of its own: its tone and colour are its tiles' default. */
export const base: readonly BaseKey[] = [
  'entities',
  'names',
  'tone',
  'color',
  'card_color',
  'card_opacity',
  'card_border',
  'card_blur',
  'stretch',
  'exact_colors',
  'unavailable',
  ...TEMPERATURE_BASE,
  'slider_style',
  'slider_words',
  'name_lines',
  'show_entity_picture',
];

export const keys = configKeys<TilesCardConfig>()([
  'size',
  'show_switch',
  'switch_style',
  'show_action',
  'slider',
  'show_stepper',
  'confirm',
  'line_readouts',
  'readouts_layout',
  'tiles',
  'columns',
  'tint',
  'rest_icon',
  'light_colors',
  'light_whites',
  ...GROUP_KEYS,
  ...EMPTY_KEYS,
]);

type When = NonNullable<HaFormSchemaItem['when']>;

/**
 * A tile's head, in every editor of tiles (1.27: the tile's, the template card's, the tiles card's): a large one's
 * switch, which may give way to its circle, where it has one (`switches`), beside the switch's style, where it draws one
 * (`styled`); a small one's name in one line or two, beside a compact one's switch's style, at its row's end. A row
 * stands whole where its two fields show.
 */
export const tileHeadFields = (large: When, switches: When, styled: When): HaFormSchemaItem[] => [
  onlyWhen(
    large,
    fieldRow(onlyWhen(switches, showSwitchField()), onlyWhen(styled, switchStyleField())),
  ),
  onlyWhen(
    (data, hass) => !large(data, hass),
    fieldRow(nameLinesField(), onlyWhen(styled, switchStyleField())),
  ),
];

/**
 * A tile's icon at rest (`rest_icon`, 1.28, #321), in every editor of tiles: the accent or grey, in the tones' own
 * words; the house's, shown and never written, until one is chosen. A group's tile (`item`) left empty is its card's.
 */
export const restIconField = ({ item = false } = {}): HaFormSchemaItem => ({
  ...choiceField('rest_icon', [
    ['accent', 'tone.accent'],
    ['neutral', 'tone.neutral'],
  ]),
  helper: item ? 'editor.item_rest_icon_helper' : 'editor.rest_icon_helper',
});

/** Whether an entity is one a compact tile slides (`ruled`): what its `slider` acts on. */
const slides = (entity: unknown, hass: HomeAssistant | undefined): boolean =>
  typeof entity === 'string' && ruled(resolveEntity(hass, entity));

/** The word for a tile's own entity's controls among its rounds. */
const CONTROLS = 'controls';

/**
 * A tile's rounds inside its form (1.27, Discussion #262): Home Assistant's list of objects, each an entity's round or,
 * where it names none, its own entity's controls (`group`), with its own name, icon, colour, state and actions, as a
 * room's rounds have them in the Rooms card (a gauge is YAML's here). The word alone is read and written back as
 * itself (the list's `read` and `write`).
 */
const roundsField = (): HaFormSchemaItem => {
  const { computeLabel } = formLabels({
    group: 'room-editor.group',
    show_state: 'room-editor.show_state',
  });
  return {
    name: 'quick_actions',
    selector: {
      object: {
        multiple: true,
        fields: Object.fromEntries(
          [
            entityField(undefined, 'entity', false),
            choiceField('group', [[CONTROLS, 'editor.controls']]),
            textField('name'),
            iconField(),
            toneField(),
            accentField('color', { item: 'bulb' }),
            boolField('show_state'),
            actionField('tap_action'),
            actionField('hold_action'),
            actionField('double_tap_action', 'none'),
          ].map((field) => [
            field.name,
            {
              selector: field.selector,
              required: field.required ?? false,
              label: computeLabel(field, (key) => key),
            },
          ]),
        ),
      },
    },
  };
};

/** A tile's fields: every one a tile may show; what an item shows of them is its entity's and its group's to say. */
const TILE_FIELDS = [
  entityField(),
  nameIconFields(),
  // its entity's picture in its circle, where it has one (#341)
  itemToggleField('show_entity_picture'),
  fieldRow(toneField(), accentField('color', { item: 'bulb' })),
  readoutsField(),
  // lit in a band's colour past one of its thresholds (1.22, #204)
  thresholdsField(),
  sinceField(),
  unavailableField({ item: true }),
  // its icon at rest (#321): a tile kept coloured among grey ones, or grey among coloured
  restIconField({ item: true }),
  showSwitchField({ item: true }),
  switchStyleField({ item: true }),
  showActionField({ item: true }),
  // a compact tile its own slider, and rounds at its end (1.27, Discussion #262)
  itemToggleField('slider'),
  // a number's − and + (#297)
  itemToggleField('show_stepper'),
  roundsField(),
  // whatever switches it asks first (D#342)
  itemToggleField('confirm'),
  // a small tile's tap toggles what toggles, a large one's opens; its circle may be its switch
  actionFields({ icon: true, tap: null, iconTap: null }),
];
/** The fields without those named: one form a set of names, so an item's form is the same one while it stays its kind. */
const FORMS = new Map<string, readonly HaFormSchemaItem[]>();
const without = (names: readonly string[]): readonly HaFormSchemaItem[] => {
  const key = names.join();
  let form = FORMS.get(key);
  if (!form) FORMS.set(key, (form = TILE_FIELDS.filter((field) => !names.includes(field.name))));
  return form;
};

/** The tiles, each a form of its own. */
const TILES: RowsListSpec = {
  key: 'tiles',
  alias: 'entities',
  title: 'editor.tiles',
  // a label among the tiles opens a group of them (#189)
  sections: 'labels',
  // how the tiles that say no name are named stands over them
  fields: ['names'],
  keys: [
    'entity',
    'name',
    'icon',
    'show_entity_picture',
    'tone',
    'color',
    'readouts',
    'thresholds',
    'since',
    'unavailable',
    'rest_icon',
    'show_switch',
    'switch_style',
    'show_action',
    'slider',
    'show_stepper',
    'quick_actions',
    'confirm',
    'tap_action',
    'hold_action',
    'double_tap_action',
    'icon_tap_action',
    'icon_hold_action',
    'icon_double_tap_action',
  ],
  schema: TILE_FIELDS,
  // a tile's own switch where it has one, of an entity that switches: a large tile's, with its style while it
  // shows; a compact tile's style, its rocker at its row's end; what it is doing, a climate's or a humidifier's; a
  // compact tile's rounds, and its slider where its entity is set to a level and it has no rocker; its − and +, a
  // number's; and whether its circle is its entity's picture, where it has one (#341)
  schemaOf: (item, card, hass) => {
    const size = card?.['size'];
    const entity = item['entity'];
    const compact = (size ?? 'compact') === 'compact';
    const rocker =
      switches(entity) && (item['switch_style'] ?? card?.['switch_style']) === 'rocker';
    return without([
      ...(asksFirst(entity) ? [] : ['confirm']),
      ...(!card || size === 'mini' || !switches(entity)
        ? ['show_switch', 'switch_style']
        : size !== 'large'
          ? ['show_switch']
          : drawsSwitch(size, item['show_switch'] ?? card['show_switch'])
            ? []
            : ['switch_style']),
      ...(acts(entity) ? [] : ['show_action']),
      ...(compact && !rocker && slides(entity, hass) ? [] : ['slider']),
      ...(steps(entity) ? [] : ['show_stepper']),
      ...(compact ? [] : ['quick_actions']),
      ...(item['show_entity_picture'] !== undefined || pictures(entity, hass)
        ? []
        : ['show_entity_picture']),
    ]);
  },
};

/** A tile's rounds as its form's entries: its controls' word as the round of them, an entry alone as a list. */
const roundsRead = (raw: unknown): unknown => {
  const rounds = (raw as { quick_actions?: unknown } | null)?.quick_actions;
  return rounds === undefined
    ? raw
    : {
        ...(raw as object),
        quick_actions: [rounds]
          .flat()
          .map((round) => (round === CONTROLS ? { group: CONTROLS } : round)),
      };
};

/** Whether a round stands for its tile's controls and says nothing of its own. */
const controlsAlone = (round: unknown): boolean =>
  typeof round === 'object' &&
  round !== null &&
  (round as { group?: unknown }).group === CONTROLS &&
  Object.keys(round).length === 1;

/** …and back: the round of its controls with nothing of its own as their word. */
const roundsWritten = (entry: ReturnType<typeof entryOf>): ReturnType<typeof entryOf> => {
  const rounds = (entry as { quick_actions?: unknown } | null)?.quick_actions;
  return Array.isArray(rounds)
    ? {
        ...(entry as object),
        quick_actions: rounds.map((round) => (controlsAlone(round) ? CONTROLS : round)),
      }
    : entry;
};

export const lists: readonly RowsListSpec[] = [
  {
    ...TILES,
    read: (raw) => itemOf(roundsRead(raw), TILES),
    write: (item) => roundsWritten(entryOf(item, TILES)),
  },
];

/** Whether a group's tiles name an entity a compact tile slides: what its `slider` acts on. */
const holdsLevel = (data: Readonly<Record<string, unknown>>, hass?: HomeAssistant): boolean =>
  idsOf(listed(data, 'tiles', 'entities')).some((id) => slides(id, hass));

/** Whether a group's tiles name a number: what its `show_stepper` acts on. */
const holdsNumber = (data: Readonly<Record<string, unknown>>): boolean =>
  idsOf(listed(data, 'tiles', 'entities')).some(steps);

/** A tile's `since` offers the house's timestamp sensors. */
export const choices: EditorChoices = sinceChoices;

// the columns a group takes when it names none: three minis a row, else two
export const defaults: EditorDefaults = (config) => ({
  size: 'compact',
  name_lines: '1',
  columns: config['size'] === 'mini' ? '3' : '2',
  show_switch: true,
  switch_style: 'toggle',
  show_action: false,
  slider: false,
  show_stepper: false,
  confirm: false,
  line_readouts: 'first',
  readouts_layout: 'line',
  tint: 'on',
  rest_icon: restIcon(),
  show_entity_picture: false,
  light_colors: lightDefaults().colors,
  light_whites: 'temperature',
  group_by: 'none',
  group_order: 'auto',
  short_names: true,
});

export function getConfigForm(): LovelaceConfigForm {
  return {
    schema: [
      entitiesField('entities', undefined, true),
      fieldRow(selectField('size', SIZES), selectField('columns', COLUMNS)),
      showsSection(
        ...groupFields('tiles', 'entities'),
        onlyWhen(holdsDevice('tiles', 'entities'), namesField()),
        // their heads, as a tile's: their switches where a tile has one, in a style where they draw them
        ...tileHeadFields(
          ({ size }) => size === 'large',
          holdsSwitch('tiles', 'entities'),
          (data) =>
            drawsSwitch(data['size'], data['show_switch']) &&
            holdsSwitch('tiles', 'entities')(data),
        ),
        // its thermostats say what they are doing and what they are set to, where they said their mode; its compact
        // tiles are their own sliders, where one is set to a level (1.27, Discussion #262); its numbers have their −
        // and + (#297)
        fieldRow(
          onlyWhen(holdsActing('tiles', 'entities'), showActionField()),
          onlyWhen(
            (data, hass) => data['size'] === 'compact' && holdsLevel(data, hass),
            boolField('slider'),
          ),
          onlyWhen(holdsNumber, boolField('show_stepper')),
        ),
        // its tiles' readouts: at a compact tile's end, and on a small one's line the first, or every one, where a
        // tile has two or more
        fieldRow(
          onlyWhen(
            (data) => endsReadouts(data['size'], mostReadouts(data, 'tiles', 'entities')),
            readoutsLayoutField(),
          ),
          onlyWhen(
            (data) =>
              joinsReadouts(
                data['size'],
                mostReadouts(data, 'tiles', 'entities'),
                data['readouts_layout'],
              ),
            lineReadoutsField(),
          ),
        ),
        emptyFields(),
      ),
      // its tiles' pictures in their circles where one has one (#341); a light's colours where the group holds a
      // light; its large tiles' sliders in a style (the fill is theirs)
      appearanceSection(
        entityPictureField('tiles', 'entities'),
        ...colourFields({ degrees: 'named' }),
        fieldRow(tintField(), restIconField()),
        onlyWhen(holdsLight('tiles', 'entities'), lightColourFields()),
        ...sliderFields(true).map((row) => onlyWhen(({ size }) => size === 'large', row)),
      ),
      // whatever switches its tiles asks first, where a tile switches (D#342): each tile's own say first
      sectionField('editor.interactions', [
        onlyWhen(holdsAsking('tiles', 'entities'), boolField('confirm')),
      ]),
    ],
    ...formLabels({ slider: 'cards.slider', quick_actions: 'room-editor.quick_actions' }),
  };
}
