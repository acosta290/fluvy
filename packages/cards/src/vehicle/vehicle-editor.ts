import {
  chartDefaults,
  isEntityId,
  strings,
  type HaFormSchemaItem,
  type LovelaceConfigForm,
  type MessageKey,
} from '@fluvy/core';
import { ACTIONS_BASE, ICON_ACTIONS_BASE, type BaseKey } from '../shared/base.js';
import { configKeys } from '../shared/config.js';
import {
  accentField,
  actionField,
  actionFields,
  appearanceSection,
  boolField,
  choiceField,
  colourFields,
  doubleTapField,
  editorLabels,
  editorWord,
  entityField,
  fieldRow,
  headFields,
  headSection,
  iconField,
  listed,
  nameIconFields,
  numberField,
  onlyWhen,
  orderedField,
  ownTextField,
  READING_BASE,
  readingStyleField,
  sectionField,
  selectField,
  showsSection,
  TEMPERATURE_BASE,
  textField,
  unitChoices,
} from '../shared/form.js';
import type { EditorChoices, EditorDefaults, RowsListSpec } from '../shared/rows-editor.js';
import {
  PART_WORDS,
  PARTS_LABELS,
  partsEditor,
  quickFields,
  quickList,
} from '../shared/parts-editor.js';
import {
  VEHICLE_SECTIONS,
  VEHICLE_VARIANTS,
  vehicleSections,
  type VehicleSection,
} from '../vehicle-family.js';
import { TYRE_WARNINGS, VEHICLE_PLATFORMS, VEHICLE_ROLES, type VehicleRole } from './roles.js';
import {
  controlWord,
  STALE_AFTER,
  VEHICLE_CONTROLS,
  VEHICLE_ROWS,
  type VehicleCardConfig,
} from './vehicle-card.js';

/** The Vehicle card's editor: fetched by its `editor()` the first time the card is edited, never by a dashboard. */

const s = strings('vehicle');

/** The picker's word for a control of the person's own: the item is then its entity's. */
const OWN = 'entity';

/** A unit a figure reads in: automatic (the sensor's own), or one of `units`. */
const unitField = (name: string, units: readonly string[]): HaFormSchemaItem => ({
  name,
  selector: { select: { mode: 'dropdown', options: unitChoices(units) } },
});

/** The editor's choices of a list's key, each by its word. */
const keyPicker = <K extends string>(
  name: string,
  keys: readonly K[],
  word: (key: K) => MessageKey,
): HaFormSchemaItem => ({
  name,
  selector: {
    select: {
      mode: 'dropdown',
      options: keys.map((value) => ({ value, label: editorWord(word(value)) })),
    },
  },
});
/** A control the list adds: one of the car's, by its word, or an entity of the person's own (#248). */
const controlPicker = (): HaFormSchemaItem =>
  keyPicker('control', [...VEHICLE_CONTROLS, OWN] as const, (key) =>
    key === OWN ? 'editor.entity' : controlWord(key),
  );
const rowPicker = (): HaFormSchemaItem =>
  keyPicker('row', VEHICLE_ROWS, (key): MessageKey => `vehicle.${key}`);
/** A role's word in the editor: its control's or its row's where it has one, else its own. */
const ROLE_WORDS: Readonly<Record<VehicleRole, MessageKey>> = {
  battery: 'vehicle.battery',
  range: 'vehicle.range',
  charging: 'vehicle.role.charging',
  plugged: 'vehicle.role.plugged',
  charge_power: 'vehicle.charge_power',
  charge_rate: 'vehicle.charge_rate',
  time_to_full: 'vehicle.time_to_full',
  charge_limit: 'vehicle.charge_limit',
  charge_switch: 'vehicle.role.charge_switch',
  charge_start: 'vehicle.role.charge_start',
  charge_stop: 'vehicle.role.charge_stop',
  charge_port: 'vehicle.charge_port',
  climate: 'vehicle.climate',
  climate_switch: 'vehicle.role.climate_switch',
  climate_start: 'vehicle.role.climate_start',
  climate_stop: 'vehicle.role.climate_stop',
  climate_running: 'vehicle.role.climate_running',
  inside: 'vehicle.inside',
  outside: 'vehicle.outside',
  lock: 'lock.lock',
  trunk: 'vehicle.trunk',
  frunk: 'vehicle.frunk',
  windows: 'vehicle.windows',
  engine: 'vehicle.engine',
  sentry: 'vehicle.sentry',
  odometer: 'vehicle.odometer',
  location: 'vehicle.location',
  address: 'vehicle.role.address',
  software: 'vehicle.software',
  state: 'vehicle.role.state',
  shift: 'vehicle.role.shift',
  speed: 'vehicle.speed',
  moving: 'vehicle.role.moving',
  updated: 'vehicle.role.updated',
  fuel: 'vehicle.fuel',
  fuel_range: 'vehicle.fuel_range',
  fuel_volume: 'vehicle.fuel_volume',
  fuel_low: 'vehicle.role.fuel_low',
  adblue: 'vehicle.adblue',
  oil: 'vehicle.oil',
  service: 'vehicle.service',
  service_time: 'vehicle.role.service_time',
  tyre_fl: 'vehicle.tyre_fl',
  tyre_fr: 'vehicle.tyre_fr',
  tyre_rl: 'vehicle.tyre_rl',
  tyre_rr: 'vehicle.tyre_rr',
};
/** The parts a person names, each by its word; a tyre's warnings (#288) by their wheel's: "Front left · Warning". */
const rolePicker = (): HaFormSchemaItem => {
  const warning = editorWord('tone.warning');
  return {
    name: 'role',
    selector: {
      select: {
        mode: 'dropdown',
        options: [
          ...VEHICLE_ROLES.map((value) => ({ value, label: editorWord(ROLE_WORDS[value]) })),
          ...TYRE_WARNINGS.map((value) => ({
            value,
            label: `${editorWord(ROLE_WORDS[value.replace('_warning', '') as VehicleRole])} · ${warning}`,
          })),
        ],
      },
    },
  };
};

/** A control's colour, whether its tap asks first, and its actions: the car's do what they do where they name no tap. */
const CONTROL_OWN: readonly HaFormSchemaItem[] = [
  fieldRow(accentField('color', { item: 'card' }), boolField('confirm')),
  actionFields({ tap: null }),
];
/** One of the car's controls: which, and its own name and icon. */
const CAR_CONTROL: readonly HaFormSchemaItem[] = [
  controlPicker(),
  fieldRow(textField('name'), iconField()),
  ...CONTROL_OWN,
];
/** An entity of the person's own among them: the entity, then its own name and icon (Home Assistant's by default). */
const OWN_CONTROL: readonly HaFormSchemaItem[] = [
  controlPicker(),
  entityField(undefined, 'entity', false),
  nameIconFields(),
  ...CONTROL_OWN,
];

/** A car has no entity of its own to show: its device does; `entity` names one of its entities instead. */
export const base: readonly BaseKey[] = [
  'entity',
  'name',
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
  ...TEMPERATURE_BASE,
  ...ACTIONS_BASE,
  'show_icon',
  'name_lines',
  'show_badge',
  ...ICON_ACTIONS_BASE,
  ...READING_BASE,
];

export const keys = configKeys<VehicleCardConfig>()([
  'device',
  'variant',
  'scan',
  'roles',
  'energy',
  'tank_size',
  'animate',
  'badge',
  'image',
  'image_position',
  'image_size',
  'map',
  'map_size',
  'map_zoom',
  'map_theme',
  'hours_to_show',
  'show_address',
  'map_interactive',
  'sections',
  'show_head',
  'show_hero',
  'show_range',
  'show_limit',
  'show_status',
  'show_controls',
  'controls',
  'show_rows',
  'rows',
  'show_tyres',
  'tyre_decimals',
  'tyre_low',
  'quick_actions',
  'show_quick_states',
  'quick_state_position',
  'low_range',
  'stale_after',
  'range_unit',
  'range_decimals',
  'power_unit',
  'power_decimals',
  'hero_tap_action',
  'hero_hold_action',
  'hero_double_tap_action',
]);

/** What the card draws but for its strip: its line, its controls and its quick actions (the form's data). */
const notMini = (data: Readonly<Record<string, unknown>>): boolean => data['variant'] !== 'mini';
/** The card's parts in an order of its own (#266), each by its word. */
const parts = partsEditor(VEHICLE_SECTIONS, vehicleSections, {
  head: PART_WORDS.head,
  image: 'editor.picture',
  hero: 'vehicle.battery',
  controls: 'editor.controls',
  rows: PART_WORDS.rows,
  tyres: 'vehicle.tyres',
  map: 'option.map',
  quick_actions: PART_WORDS.quick_actions,
});
/**
 * Whether the form's card draws a part: named in its `sections`, or shown where it names none (#266). The tyres'
 * switch is off where the config says nothing (`defaults`): a list that names them asks for them all the same.
 */
const draws =
  (part: VehicleSection) =>
  (data: Readonly<Record<string, unknown>>): boolean =>
    notMini(data) &&
    vehicleSections({
      type: '',
      ...data,
      ...(parts.ordered(data) ? { show_tyres: undefined } : {}),
    }).includes(part);
/** A part's switch (`show_head` …), stepping aside once the card orders its parts; the tyres' goes with the list. */
const partSwitch = (name: string): HaFormSchemaItem =>
  parts.partSwitch(name, name === 'show_tyres');

type When = NonNullable<HaFormSchemaItem['when']>;

/**
 * What the card answers, in its Interactions section (#179): its own taps where a part of it stands to take them
 * (`own`), and the battery's tap, hold and double tap (`hero_*`), added as a double tap is, where the battery is drawn
 * (`heroed`).
 */
const answers = (own: When, heroed: When): HaFormSchemaItem => {
  const section = actionFields({
    icon: true,
    parts: [
      onlyWhen(heroed, actionField('hero_tap_action')),
      onlyWhen(heroed, actionField('hero_hold_action')),
      onlyWhen(heroed, doubleTapField('hero_double_tap_action')),
    ],
  });
  const owned = (item: HaFormSchemaItem): HaFormSchemaItem =>
    item.type === 'optional_actions'
      ? { ...item, schema: (item.schema ?? []).map(owned) }
      : item.name.startsWith('hero_')
        ? item
        : onlyWhen(own, item);
  return { ...section, schema: (section.schema ?? []).map(owned) };
};

export const lists: readonly RowsListSpec[] = [
  {
    key: 'controls',
    idKey: 'control',
    also: ['entity'],
    title: 'editor.controls',
    keys: [
      'control',
      'entity',
      'name',
      'icon',
      'color',
      'confirm',
      'tap_action',
      'hold_action',
      'double_tap_action',
    ],
    computeLabel: (schema) =>
      schema.name === 'control'
        ? editorWord('vehicle.editor.control')
        : schema.name === 'confirm'
          ? editorWord('editor.confirm')
          : undefined,
    picker: controlPicker(),
    // an entity of the person's own is the picker's own word in the editor, and goes back as its entity (its id alone
    // in the config, a bare word or id read as one)
    read: (raw) => {
      const entry =
        typeof raw === 'string' ? (isEntityId(raw) ? { entity: raw } : { control: raw }) : raw;
      if (typeof entry !== 'object' || entry === null) return null;
      const item = entry as Readonly<Record<string, unknown>>;
      return item['control'] === undefined ? { control: OWN, ...item } : item;
    },
    write: ({ control, ...own }) => {
      const kept = Object.fromEntries(
        Object.entries(own).filter(([, value]) => value !== undefined && value !== ''),
      );
      if (control !== OWN) return { control, ...kept };
      return typeof kept['entity'] === 'string' ? kept : { control };
    },
    when: (data) => data['show_controls'] !== false && data['variant'] !== 'mini',
    schema: OWN_CONTROL,
    schemaOf: (item) => (item['control'] === OWN ? OWN_CONTROL : CAR_CONTROL),
  },
  {
    key: 'rows',
    idKey: 'row',
    also: ['entity'],
    title: 'editor.rows',
    keys: [
      'row',
      'entity',
      'name',
      'icon',
      'color',
      'tap_action',
      'hold_action',
      'double_tap_action',
    ],
    computeLabel: (schema) => (schema.name === 'row' ? editorWord('editor.row') : undefined),
    picker: rowPicker(),
    when: (data) => data['show_rows'] !== false && (data['variant'] ?? 'full') === 'full',
    schema: [
      rowPicker(),
      entityField(undefined, 'entity', false),
      nameIconFields(),
      accentField('color', { item: 'card' }),
      actionFields({ hold: 'none' }),
    ],
  },
  quickList(notMini),
  {
    key: 'roles',
    idKey: 'role',
    title: 'vehicle.editor.roles',
    keys: ['role', 'entity'],
    computeLabel: (schema) =>
      schema.name === 'role' ? editorWord('vehicle.editor.role') : undefined,
    picker: rolePicker(),
    schema: [rolePicker(), entityField(undefined, 'entity')],
    // whether the card searches its device for the rest, over the parts named by hand
    fields: ['scan'],
  },
];

/**
 * What the card's selects offer in its house and for its config (#266): the map's trackers are the car's own first,
 * then the house's trackers and people; and the list of parts holds the ones the card can draw.
 */
export const choices: EditorChoices = (config, hass) => ({
  map: [
    { value: 'auto', label: editorWord('vehicle.editor.map_auto') },
    ...Object.values(hass?.states ?? {})
      .filter((state) => /^(device_tracker|person)\./.test(state.entity_id))
      .map((state) => ({
        value: state.entity_id,
        label: String(state.attributes['friendly_name'] ?? state.entity_id),
      })),
  ],
  sections: parts.choices(config),
});

/** What the editor shows where the config says nothing: what the card does then. */
export const defaults: EditorDefaults = (config) => ({
  variant: 'full',
  scan: true,
  energy: 'auto',
  animate: chartDefaults().settings.animate,
  sections: parts.standing(config),
  map_theme: 'auto',
  hours_to_show: 0,
  show_address: true,
  map_interactive: true,
  image_position: 'hero',
  show_head: true,
  show_hero: true,
  show_range: true,
  show_limit: true,
  show_status: true,
  show_controls: true,
  show_rows: true,
  show_tyres: false,
  tyre_decimals: 'auto',
  show_quick_states: false,
  quick_state_position: 'under',
  stale_after: STALE_AFTER,
  range_unit: 'auto',
  range_decimals: 'auto',
  power_unit: 'auto',
  power_decimals: 'auto',
});

export function getConfigForm(): LovelaceConfigForm {
  const full = (data: Readonly<Record<string, unknown>>): boolean =>
    (data['variant'] ?? 'full') === 'full';
  const hasImage = (data: Readonly<Record<string, unknown>>): boolean =>
    typeof data['image'] === 'string' && data['image'].trim() !== '';
  // a tank's size where one may be drawn; a charge limit where a battery may be; a ring where one gauge is
  const tanked = (data: Readonly<Record<string, unknown>>): boolean =>
    data['energy'] !== 'electric';
  const charged = (data: Readonly<Record<string, unknown>>): boolean => data['energy'] !== 'fuel';
  const tyred = draws('tyres');
  // the picture over the battery; the battery (or the tank) shown; the map drawn
  const pictured = draws('image');
  const heroed = (data: Readonly<Record<string, unknown>>): boolean =>
    draws('hero')(data) && data['show_hero'] !== false;
  // the battery drawn as a liquid: beside it whether the liquid moves, beside any other look whether its scale is said
  const liquid = (data: Readonly<Record<string, unknown>>): boolean =>
    data['reading_style'] === 'liquid';
  const mapped = draws('map');
  const decimals = ['auto', '0', '1', '2'] as const;
  return {
    schema: [
      {
        name: 'device',
        selector: {
          device: { filter: VEHICLE_PLATFORMS.map((integration) => ({ integration })) },
        },
      },
      entityField(undefined, 'entity', false),
      nameIconFields(),
      fieldRow(
        choiceField('energy', [
          ['auto', 'option.auto'],
          ['electric', 'vehicle.editor.electric'],
          ['fuel', 'vehicle.fuel'],
          ['hybrid', 'vehicle.editor.hybrid'],
        ]),
        selectField('variant', VEHICLE_VARIANTS),
      ),
      headSection(
        headFields({ badge: true }),
        // the badge's words of its own, while it shows
        onlyWhen(({ show_badge }) => show_badge !== false, ownTextField('badge')),
        // its picture, over the battery or in the head, at a size of its own (#254)
        onlyWhen(notMini, textField('image')),
        fieldRow(
          onlyWhen(
            (data) => full(data) && hasImage(data),
            choiceField('image_position', [
              ['hero', 'vehicle.editor.image_hero'],
              ['head', 'vehicle.editor.image_head'],
            ]),
          ),
          onlyWhen(pictured, textField('image_size')),
        ),
      ),
      showsSection(
        // the card's parts in an order of its own (#266): the ones it can draw, dragged into order, the rest left out
        onlyWhen(notMini, parts.field),
        onlyWhen(notMini, fieldRow(partSwitch('show_head'), partSwitch('show_hero'))),
        onlyWhen(notMini, fieldRow(boolField('show_status'), partSwitch('show_controls'))),
        onlyWhen(full, fieldRow(partSwitch('show_rows'), partSwitch('show_tyres'))),
        // the tyres' decimals where they are drawn; a low tyre where the tyres or the line can say it
        fieldRow(
          onlyWhen(tyred, selectField('tyre_decimals', decimals)),
          onlyWhen(
            (data) => tyred(data) || (notMini(data) && data['show_status'] !== false),
            textField('tyre_low'),
          ),
        ),
        // what the quick actions say of their state, and where (#251, as a room's)
        fieldRow(...quickFields(notMini)),
        numberField('stale_after', 0, 1440),
      ),
      // the battery and the tank: the range where the battery or the compact card's head says it, the limit where a
      // battery marks it, a tank's size where one may be drawn, and their figures' units
      sectionField('vehicle.battery', [
        fieldRow(
          onlyWhen(
            (data) =>
              heroed(data) || (data['variant'] === 'compact' && data['show_head'] !== false),
            boolField('show_range'),
          ),
          onlyWhen((data) => heroed(data) && charged(data), boolField('show_limit')),
        ),
        fieldRow(
          numberField('low_range', 0, 1000),
          onlyWhen(tanked, numberField('tank_size', 0, 500)),
        ),
        fieldRow(unitField('range_unit', ['km', 'mi']), selectField('range_decimals', decimals)),
        fieldRow(unitField('power_unit', ['W', 'kW']), selectField('power_decimals', decimals)),
      ]),
      // a mini map (#266): of the car's own tracker or the ones chosen (a list that holds an entry of Home Assistant's
      // own map is YAML's: the picker holds ids alone); then its size and zoom, its colours and its trail, its pill and
      // whether a finger moves it
      sectionField('option.map', [
        onlyWhen(
          (data) => full(data) && listed(data, 'map').every((entry) => typeof entry === 'string'),
          { ...orderedField('map', [], { custom: true }), helper: 'vehicle.editor.map_helper' },
        ),
        onlyWhen(mapped, fieldRow(textField('map_size'), numberField('map_zoom', 1, 20))),
        onlyWhen(
          mapped,
          fieldRow(
            choiceField('map_theme', [
              ['auto', 'option.auto'],
              ['light', 'vehicle.editor.map_light'],
              ['dark', 'option.dark'],
            ]),
            numberField('hours_to_show', 0, 168),
          ),
        ),
        onlyWhen(mapped, fieldRow(boolField('show_address'), boolField('map_interactive'))),
      ]),
      // the battery's look, a hybrid's two alike, each in the ruler's room (#271): its needle or a bar with its scale
      // under it or not, a liquid that moves or rests on its first frame (#256), or a ring
      appearanceSection(
        ...colourFields({ degrees: 'named' }),
        onlyWhen(
          (data) => full(data) && heroed(data) && liquid(data),
          fieldRow(readingStyleField(['liquid', 'ring']), boolField('animate')),
        ),
        onlyWhen(
          (data) => full(data) && heroed(data) && !liquid(data),
          fieldRow(
            readingStyleField(['liquid', 'ring']),
            onlyWhen((data) => data['reading_style'] !== 'ring', boolField('reading_scale')),
          ),
        ),
      ),
      // the card's own: its head's, the strip's, or its picture's where the head is hidden; the battery's
      answers((data) => !notMini(data) || draws('head')(data) || pictured(data), heroed),
      // drawn in the roles' section
      boolField('scan'),
    ],
    ...editorLabels(
      s,
      {
        device: 'editor.device',
        scan: 'editor.scan',
        energy: 'editor.energy',
        tank_size: 'editor.tank_size',
        reading_style: 'editor.hero',
        image_position: 'editor.image_position',
        image_size: 'editor.image_size',
        map_size: 'editor.map_size',
        map_theme: 'editor.map_theme',
        show_address: 'editor.show_address',
        map_interactive: 'editor.map_interactive',
        show_head: 'editor.show_head',
        show_hero: 'editor.show_hero',
        show_range: 'editor.show_range',
        show_limit: 'editor.show_limit',
        show_status: 'editor.show_status',
        show_tyres: 'editor.show_tyres',
        tyre_decimals: 'editor.tyre_decimals',
        tyre_low: 'editor.tyre_low',
        low_range: 'editor.low_range',
        stale_after: 'editor.stale_after',
        range_unit: 'editor.range_unit',
        range_decimals: 'editor.range_decimals',
        power_unit: 'editor.power_unit',
        power_decimals: 'editor.power_decimals',
        hero_tap_action: 'editor.hero_tap_action',
        hero_hold_action: 'editor.hero_hold_action',
        hero_double_tap_action: 'editor.hero_double_tap_action',
      },
      {
        ...PARTS_LABELS,
        badge: 'gauge.badge',
        image: 'editor.picture',
        map: 'option.map',
        map_zoom: 'editor.default_zoom',
        hours_to_show: 'editor.hours',
        show_controls: 'editor.show_actions',
        show_rows: 'editor.show_rows',
      },
    ),
    computeHelper: (schema) =>
      schema.name === 'scan'
        ? s(undefined, 'editor.scan_helper')
        : schema.name === 'image'
          ? s(undefined, 'editor.image_helper')
          : schema.name === 'tank_size'
            ? s(undefined, 'editor.tank_size_helper')
            : schema.name === 'tyre_low'
              ? s(undefined, 'editor.tyre_low_helper')
              : schema.name === 'image_size' || schema.name === 'map_size'
                ? s(undefined, 'editor.image_size_helper')
                : undefined,
  };
}
