import {
  formatNumber,
  localize,
  type CountKey,
  type HomeAssistant,
  type MessageKey,
} from '@fluvy/core';
import type { IconRef } from '@fluvy/ui';
import { isTemplate } from '../shared/templates.js';
import {
  formatValue,
  labelOf,
  parsePattern,
  resolveField,
  valueAt,
  type FieldFormat,
  type Item,
  type Pattern,
  type SortOrder,
} from './fields.js';

/*
 * How an item is shown: by the fields the config maps (`item_name`, `item_value` …), or by a preset that knows the
 * integration's shape — the flights of FlightRadar24 (#66), detected or asked for. A preset says what a row shows,
 * what the sheet lists, how the list is sorted and what the head says.
 */

/** A value of an item as a row shows it, in a column of its own where the row ends in several (#272). */
export interface ShownValue {
  /** The value with its unit ("12,500 ft"). */
  readonly value: string;
  /** The value without its unit ("12,500"), where it has one: a compact row too narrow for the unit says it bare. */
  readonly bare?: string;
  /** The colour it is said in, as written or as its field or template says it: a tone's name or a colour. */
  readonly colour?: string;
}

/** What a row (or a tile) shows of an item: its first value its own (`value`), the others in `values`. */
export interface Shown extends ShownValue {
  readonly name: string;
  readonly secondary: string;
  /** A 16 glyph before the value (climbing, descending). */
  readonly glyph?: IconRef;
  /** The value is a state in words, in the secondary ink. */
  readonly quiet?: boolean;
  readonly icon: IconRef;
  /** The picture's URL; '' for none. */
  readonly image: string;
  /** Where the item's link goes; '' for none. */
  readonly url: string;
  /** Every value in its column, the first being the row's own, where the config lists more than one (#272). */
  readonly values?: readonly ShownValue[];
}

/** A line of the sheet: a label and what it says. */
export interface SheetRow {
  readonly label: string;
  readonly value: string;
}

export type PresetName = 'auto' | 'none' | 'flights';

/** A preset: an integration's shape, known. */
export interface Preset {
  readonly id: Exclude<PresetName, 'auto' | 'none'>;
  readonly icon: IconRef;
  readonly title: MessageKey;
  /** The title's short form, for a head too narrow for the full one ("Flights nearby" → "Flights"). */
  readonly short: MessageKey;
  /** The head's count of the items, a plural. */
  readonly count: CountKey;
  readonly empty: MessageKey;
  /** What the sheet's link round says. */
  readonly link: MessageKey;
  readonly sort: string;
  readonly order: SortOrder;
  row(item: Item, hass: HomeAssistant | undefined): Shown;
  /**
   * The widest values a row can show, with their glyphs: the card lays every row out by them, so what the list holds
   * now never decides a row's anatomy.
   */
  widest(hass: HomeAssistant | undefined): readonly Shown[];
  sheet(item: Item, hass: HomeAssistant | undefined): SheetRow[];
}

/** A value a row ends in, as the config maps it (`item_values`, #272; `item_value` a list of one), parsed once. */
export interface MappedValue {
  readonly value: Pattern;
  readonly unit: Pattern;
  /** Its figures' digits, every one written (`decimals`); none: as a field's. */
  readonly format: FieldFormat;
  /** Its colour: words as written, a field of the item in braces, a template's answer. */
  readonly colour: Pattern;
  /** Its column's heading, and its label in the item's sheet; '' for none. */
  readonly name: string;
}

/** The fields a config maps an item's row by (`item_*`), parsed once. */
export interface Mapping {
  readonly name: Pattern;
  readonly secondary: Pattern;
  /** The values the row ends in, in their columns' order: one at least. */
  readonly values: readonly MappedValue[];
  readonly icon: Pattern;
  readonly image: Pattern;
  readonly url: Pattern;
}

/** A value of a list of the person's own (`item_values`, #272): a pattern of the item's fields, or the object. */
export interface ItemValue {
  /** A field of the item, or words with `{field}` in them (`"{power} W"`). */
  value: string;
  /** Its column's heading (`show_columns`), and its label in the item's sheet. */
  name?: string;
  /** Words (`kWh`), or a field of the item in braces (`{unit}`). */
  unit?: string;
  /** The digits its figures are written with, every one (0 to 3). */
  decimals?: number;
  /** A tone (`warning`), a colour (`red`, `#e5484d`), a field of the item in braces or a template. */
  color?: string;
}

/** The name an item goes by where the config says nothing: the usual keys, in turn. */
const USUAL_NAME = '{name|title|label|id}';

/** Words as written (`min`, `warning`), a field of the item only with braces (`{unit}`). */
const wordsOf = (text: string): Pattern =>
  text.includes('{') ? parsePattern(text) : text ? [text] : [];

/** The values a config lists (`item_values`): each a pattern or an object with one; those without are left out. */
export const listedValues = (config: Readonly<Record<string, unknown>>): ItemValue[] =>
  (Array.isArray(config['item_values']) ? (config['item_values'] as unknown[]) : []).flatMap(
    (entry): ItemValue[] =>
      typeof entry === 'string'
        ? entry.trim()
          ? [{ value: entry }]
          : []
        : typeof entry === 'object' &&
            entry !== null &&
            typeof (entry as ItemValue).value === 'string' &&
            (entry as ItemValue).value.trim()
          ? [entry as ItemValue]
          : [],
  );

/**
 * A config's `item_*` fields as patterns; a name left unmapped takes the usual keys. The values are `item_values`
 * where it lists any, else `item_value` and its `item_unit` (a list of one: `item_values` wins where a config has
 * both); a unit and a colour are the words written, a field of the item only with braces, and a colour that is a
 * template is what `answer` says it rendered to (nothing until Home Assistant answers).
 */
export function mappingOf(
  config: Readonly<Record<string, unknown>>,
  answer: (template: string) => string = () => '',
): Mapping {
  const text = (key: string): string => {
    const value = config[`item_${key}`];
    return typeof value === 'string' ? value.trim() : '';
  };
  const pattern = (key: string, fallback = ''): Pattern => parsePattern(text(key) || fallback);
  const said = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
  const listed = listedValues(config).map(({ value, name, unit, decimals, color }) => {
    const digits = Number(decimals);
    const colour = said(color);
    return {
      value: parsePattern(value),
      unit: wordsOf(said(unit)),
      format:
        decimals !== undefined && Number.isFinite(digits)
          ? { digits: Math.min(3, Math.max(0, Math.round(digits))), exact: true }
          : {},
      colour: isTemplate(colour) ? wordsOf(answer(colour).trim()) : wordsOf(colour),
      name: said(name),
    };
  });
  return {
    name: pattern('name', USUAL_NAME),
    secondary: pattern('secondary'),
    values: listed.length
      ? listed
      : [
          {
            value: pattern('value'),
            unit: wordsOf(text('unit')),
            format: {},
            colour: [],
            name: '',
          },
        ],
    icon: pattern('icon'),
    image: pattern('image'),
    url: pattern('url'),
  };
}

/** A value with its unit after it, where there is a value. */
const withUnit = (value: string, unit: string): string =>
  value && unit ? `${value}${unit.startsWith('°') ? '' : ' '}${unit}` : value;

/** A value of an item as the config maps it: its words in their digits, with its unit (and bare), in its colour. */
const valueOf = (item: Item, mapped: MappedValue, hass: HomeAssistant | undefined): ShownValue => {
  const value = resolveField(item, mapped.value, hass, mapped.format);
  const unit = resolveField(item, mapped.unit, hass);
  const colour = resolveField(item, mapped.colour, hass);
  return {
    value: withUnit(value, unit),
    ...(value && unit ? { bare: value } : {}),
    ...(colour ? { colour } : {}),
  };
};

/**
 * An item's row by the config's mapping: its icon the mapped one, else the card's; its first value its own, and
 * every one in its column where it ends in several.
 */
export function rowOf(
  item: Item,
  mapping: Mapping,
  hass: HomeAssistant | undefined,
  icon: IconRef,
): Shown {
  const mapped = resolveField(item, mapping.icon, hass);
  const values = mapping.values.map((one) => valueOf(item, one, hass));
  return {
    name: resolveField(item, mapping.name, hass),
    secondary: resolveField(item, mapping.secondary, hass),
    ...(values[0] ?? { value: '' }),
    ...(values.length > 1 ? { values } : {}),
    icon: mapped.includes(':') ? (mapped as IconRef) : icon,
    image: resolveField(item, mapping.image, hass),
    url: resolveField(item, mapping.url, hass),
  };
}

/** The top-level fields a pattern reads: what a value it says leaves out of the sheet's plain list. */
const fieldsOf = (pattern: Pattern): string[] =>
  pattern.flatMap((part) => (typeof part === 'string' ? [] : part));

/**
 * An item's sheet without a preset: the values that have a name first (#272), each under it as its row says it — its
 * digits, its unit — then every other field that is a line, labelled by its own name; a field that only says a
 * value's colour is no line to read.
 */
export function sheetOf(
  item: Item,
  hass: HomeAssistant | undefined,
  values: readonly MappedValue[] = [],
): SheetRow[] {
  const named = values.filter((one) => one.name);
  const told = new Set([
    ...named.flatMap((one) => [...fieldsOf(one.value), ...fieldsOf(one.unit)]),
    ...values.flatMap((one) => fieldsOf(one.colour)),
  ]);
  return [
    ...named.map((one) => ({ label: one.name, value: valueOf(item, one, hass).value })),
    ...Object.entries(item)
      .filter(([key]) => !told.has(key))
      .map(([key, value]) => ({ label: labelOf(key), value: formatValue(hass, value) })),
  ].filter((row) => row.value);
}

/* ---------- flights (FlightRadar24) ---------- */

/** A vertical speed from here, in ft/min, is a climb (or, below its negative, a descent). */
const CLIMB = 100;

/** The flight's name: its callsign, else its flight number. */
const FLIGHT_NAME = parsePattern('{callsign|flight_number}');
/** Its route by IATA codes, then its aircraft. */
const FLIGHT_LINE = parsePattern(
  '{airport_origin_code_iata} → {airport_destination_code_iata} · {aircraft_model}',
);
const FLIGHT_PHOTO = parsePattern('aircraft_photo_small');

/**
 * The sheet's lines in order: a label, a pattern, the unit after the value (as the integration measures: feet,
 * knots, feet a minute, degrees, kilometres) and the figure's digits; the times are Unix times, the first known of the
 * real, the estimated and the scheduled.
 */
const FLIGHT_SHEET: ReadonlyArray<
  readonly [label: MessageKey, pattern: Pattern, unit?: string, format?: FieldFormat]
> = [
  ['flights.airline', parsePattern('{airline|airline_short}')],
  ['flights.flight_number', parsePattern('flight_number')],
  ['flights.callsign', parsePattern('callsign')],
  [
    'flights.route',
    parsePattern(
      '{airport_origin_city|airport_origin_code_iata} → {airport_destination_city|airport_destination_code_iata}',
    ),
  ],
  ['flights.model', parsePattern('aircraft_model')],
  ['flights.registration', parsePattern('aircraft_registration')],
  ['flights.altitude', parsePattern('altitude'), 'ft', { digits: 0 }],
  ['flights.ground_speed', parsePattern('ground_speed'), 'kt', { digits: 0 }],
  ['flights.vertical_speed', parsePattern('vertical_speed'), 'ft/min', { digits: 0 }],
  ['flights.heading', parsePattern('heading'), '°', { digits: 0 }],
  ['flights.distance', parsePattern('distance'), 'km', { digits: 1 }],
  ['flights.position', parsePattern('{latitude}, {longitude}'), '', { digits: 4 }],
  [
    'flights.departure',
    parsePattern('{time_real_departure|time_estimated_departure|time_scheduled_departure}'),
    '',
    { epoch: true },
  ],
  [
    'flights.arrival',
    parsePattern('{time_real_arrival|time_estimated_arrival|time_scheduled_arrival}'),
    '',
    { epoch: true },
  ],
];

/** Whether the aircraft is on the ground, as the integration writes it (1, or true). */
const onGround = (item: Item): boolean => {
  const value = valueAt(item, 'on_ground');
  return value === true || value === 1 || value === '1';
};

/** Climbing or descending, from the vertical speed; neither in level flight or where it is not said. */
const trend = (item: Item): IconRef | undefined => {
  const speed = valueAt(item, 'vertical_speed');
  if (typeof speed !== 'number') return undefined;
  return speed >= CLIMB ? 'trendUp' : speed <= -CLIMB ? 'trendDown' : undefined;
};

/** The flight on flightradar24.com, by its callsign (else its flight number); nowhere without either. */
const flightLink = (item: Item): string => {
  const id = [valueAt(item, 'callsign'), valueAt(item, 'flight_number')].find(
    (value) => typeof value === 'string' && value.trim(),
  ) as string | undefined;
  return id ? `https://www.flightradar24.com/${encodeURIComponent(id.trim())}` : '';
};

/**
 * The flights preset (FlightRadar24's shape, the OpenSky integration's alike): the callsign over the route and the
 * aircraft, the altitude in feet with a climb or descent arrow — or "On ground" — the aircraft's photo, the nearest
 * first; the sheet lists the flight and links it on flightradar24.com.
 */
export const FLIGHTS: Preset = {
  id: 'flights',
  icon: 'mdi:airplane',
  title: 'flights.title',
  short: 'flights.title_short',
  count: 'flights.count',
  empty: 'flights.empty',
  link: 'flights.open',
  sort: 'distance',
  order: 'ascending',
  row: (item, hass) => {
    const altitude = valueAt(item, 'altitude');
    const grounded = onGround(item);
    const glyph = grounded ? undefined : trend(item);
    const feet = typeof altitude === 'number' ? formatNumber(hass, altitude, { digits: 0 }) : '';
    return {
      name: resolveField(item, FLIGHT_NAME, hass),
      secondary: resolveField(item, FLIGHT_LINE, hass),
      value: grounded ? localize(hass, 'flights.on_ground') : withUnit(feet, 'ft'),
      ...(grounded || !feet ? {} : { bare: feet }),
      ...(grounded ? { quiet: true } : {}),
      ...(glyph ? { glyph } : {}),
      icon: 'mdi:airplane',
      image: resolveField(item, FLIGHT_PHOTO, hass),
      url: flightLink(item),
    };
  },
  widest: (hass) => {
    // the figures are tabular: every five-figure altitude is as wide as this one, its arrow before it
    const feet = formatNumber(hass, 88_888, { digits: 0 });
    return [
      { value: localize(hass, 'flights.on_ground'), quiet: true },
      { value: withUnit(feet, 'ft'), bare: feet, glyph: 'trendUp' as const },
    ].map((shown) => ({
      name: '',
      secondary: '',
      icon: 'mdi:airplane',
      image: '',
      url: '',
      ...shown,
    }));
  },
  sheet: (item, hass) =>
    FLIGHT_SHEET.map(([label, pattern, unit = '', format]) => ({
      label: localize(hass, label),
      value: withUnit(resolveField(item, pattern, hass, format), unit),
    })).filter((row) => row.value),
};

/**
 * The preset a card draws by: the one asked for, none, or — `auto` — flights where the attribute is `flights` or the
 * items carry a callsign or a flight number.
 */
export function presetOf(
  config: Readonly<Record<string, unknown>>,
  attribute: string,
  items: readonly Item[],
): Preset | undefined {
  const asked = config['preset'] ?? 'auto';
  if (asked === 'flights') return FLIGHTS;
  if (asked !== 'auto') return undefined;
  return attribute === 'flights' ||
    items.some((item) => 'callsign' in item || 'flight_number' in item)
    ? FLIGHTS
    : undefined;
}
