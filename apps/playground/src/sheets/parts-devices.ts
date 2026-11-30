import { FluvyCoverCard } from '../../../../packages/cards/src/cover/cover-card.js';
import { FluvyMediaCard } from '../../../../packages/cards/src/media/media-card.js';
import { FluvyThermostatCard } from '../../../../packages/cards/src/thermostat/thermostat-card.js';
import type { FrameSpec, SheetSpec } from '../scenes.js';

/**
 * Six more cards of one device in parts of the person's own, with keys of their own and small rounds across them
 * (#284, by @SentinelXS: "the same three options to every device card"): the living room's thermostat, its modes over
 * its dial; the lounge's blind, its favourites first, and the patio's on one row, its tilt over its position; the
 * bedroom's fan, its direction over its speed; the kitchen's pendant, its quick colours under its head, and the
 * landing's brightness first, folded while it is off; the lounge's speaker, its sources over its transport, and its
 * hero; the bathroom's humidity, its trend first, and the bedroom's liquid over its reading — each with keys of the
 * house's own and the rounds that go with it; the same cards as they always stood, their keys and rounds added; the
 * compact ones in half a section and in a 211 column, every one out of reach at its size, and a 266 column; and four of
 * their editors in the house's sections (1.27).
 */

// their chunks land after the page has drawn: the sheet defines the cards from their modules
const define = (tag: string, ctor: CustomElementConstructor): void => {
  if (!customElements.get(tag)) customElements.define(tag, ctor);
};
define('fluvy-thermostat-card', FluvyThermostatCard);
define('fluvy-cover-card', FluvyCoverCard);
define('fluvy-media-card', FluvyMediaCard);

const THERMOSTAT = 'custom:fluvy-thermostat-card';
const COVER = 'custom:fluvy-cover-card';
const FAN = 'custom:fluvy-fan-card';
const LIGHT = 'custom:fluvy-light-card';
const MEDIA = 'custom:fluvy-media-card';
const HUMIDITY = 'custom:fluvy-humidity-card';

/* cover: OPEN 1 · CLOSE 2 · SET_POSITION 4 · STOP 8 · OPEN_TILT 16 · CLOSE_TILT 32 · STOP_TILT 64 · SET_TILT_POSITION 128 */
const BLIND = 255;
/* fan: SET_SPEED 1 · OSCILLATE 2 · DIRECTION 4 · PRESET_MODE 8 · TURN_OFF 16 · TURN_ON 32 */
const FAN_DOES = 1 + 2 + 4 + 8 + 16 + 32;
/* media_player: PAUSE · SEEK · VOLUME_SET · VOLUME_MUTE · PREVIOUS · NEXT · TURN_ON · TURN_OFF · SELECT_SOURCE ·
   STOP · PLAY · SHUFFLE · REPEAT */
const SPEAKER = 1 + 2 + 4 + 8 + 16 + 32 + 128 + 256 + 2048 + 4096 + 16384 + 32768 + 262144;

/** The thermostat's keys: an hour of boost, the house away, the radiators' schedule. */
const THERMOSTAT_KEYS = [
  { entity: 'script.pd_heating_boost', name: 'Boost', icon: 'fluvy:bolt' },
  { entity: 'input_boolean.pd_away', name: 'Away', icon: 'fluvy:away' },
  { entity: 'switch.pd_heating_schedule', name: 'Schedule', icon: 'fluvy:clock' },
];
/** Its rounds: the window, the radiator's valve, the room's humidity. */
const THERMOSTAT_ROUNDS = [
  'binary_sensor.pd_living_window',
  { entity: 'sensor.pd_living_valve', icon: 'fluvy:drop' },
  'sensor.pd_living_humidity',
];
/** The blind's keys: its scenes for the sun and the evening. */
const BLIND_KEYS = [
  { entity: 'script.pd_sun_shade', name: 'Sun shade', icon: 'fluvy:sun' },
  { entity: 'script.pd_privacy', name: 'Privacy', icon: 'fluvy:eye' },
  { entity: 'script.pd_evening', name: 'Evening', icon: 'fluvy:moon' },
];
/** Its rounds: the window behind it, the light outside, the wind. */
const BLIND_ROUNDS = [
  'binary_sensor.pd_lounge_window',
  { entity: 'sensor.pd_outdoor_light', icon: 'fluvy:sun' },
  { entity: 'sensor.pd_wind', icon: 'fluvy:wind' },
];
const BLIND_FAVOURITES = [
  { name: 'Morning', position: 70 },
  { name: 'Film', position: 0, tilt: 20 },
  { name: 'Night', position: 0 },
];
/** The fan's keys: its sleep timer and a breeze. */
const FAN_KEYS = [
  { entity: 'script.pd_fan_sleep_timer', name: 'Sleep timer', icon: 'fluvy:clock' },
  { entity: 'button.pd_fan_breeze', name: 'Breeze', icon: 'fluvy:wind' },
];
/** Its rounds: the bedroom's temperature, its humidity, the window. */
const FAN_ROUNDS = [
  'sensor.pd_bedroom_temperature',
  'sensor.pd_bedroom_humidity',
  'binary_sensor.pd_bedroom_window',
];
/** The pendant's keys: the kitchen's scenes. */
const LIGHT_KEYS = [
  { entity: 'scene.pd_kitchen_cooking', name: 'Cooking', icon: 'fluvy:bulb' },
  { entity: 'scene.pd_kitchen_dinner', name: 'Dinner', icon: 'fluvy:moon' },
  { entity: 'scene.pd_kitchen_morning', name: 'Morning', icon: 'fluvy:sun' },
];
/** Its rounds: the lights beside it and the kitchen's motion. */
const LIGHT_ROUNDS = [
  'light.pd_kitchen_cabinets',
  'light.pd_kitchen_island',
  'binary_sensor.pd_kitchen_motion',
];
/** The speaker's keys: the radio, a playlist, the house together. */
const MEDIA_KEYS = [
  { entity: 'script.pd_radio', name: 'Radio', icon: 'fluvy:note' },
  { entity: 'script.pd_morning_playlist', name: 'Morning', icon: 'fluvy:sun' },
  { entity: 'script.pd_group_all', name: 'Everywhere', icon: 'fluvy:home' },
];
/** Its rounds: the subwoofer, the night mode, the television. */
const MEDIA_ROUNDS = [
  { entity: 'switch.pd_subwoofer', icon: 'fluvy:note' },
  { entity: 'switch.pd_night_mode', icon: 'fluvy:moon' },
  { entity: 'media_player.pd_lounge_tv', icon: 'fluvy:tv' },
];
/** The bathroom's keys: the extractor's boost. */
const HUMIDITY_KEYS = [
  { entity: 'script.pd_extractor_boost', name: 'Boost', icon: 'fluvy:fan' },
  { entity: 'switch.pd_towel_rail', name: 'Towel rail', icon: 'fluvy:thermo' },
];
/** Its rounds: the window, the extractor, the shower's light. */
const HUMIDITY_ROUNDS = [
  'binary_sensor.pd_bathroom_window',
  { entity: 'fan.pd_bathroom_extractor', icon: 'fluvy:fan' },
  'light.pd_bathroom_mirror',
];

const THERMOSTAT_CARD = {
  type: THERMOSTAT,
  entity: 'climate.pd_living',
  buttons: THERMOSTAT_KEYS,
  quick_actions: THERMOSTAT_ROUNDS,
};
const BLIND_CARD = {
  type: COVER,
  entity: 'cover.pd_lounge_blind',
  favorites: BLIND_FAVOURITES,
  buttons: BLIND_KEYS,
  quick_actions: BLIND_ROUNDS,
};
const FAN_CARD = {
  type: FAN,
  entity: 'fan.pd_bedroom',
  buttons: FAN_KEYS,
  quick_actions: FAN_ROUNDS,
};
const LIGHT_CARD = {
  type: LIGHT,
  entity: 'light.pd_kitchen',
  buttons: LIGHT_KEYS,
  quick_actions: LIGHT_ROUNDS,
};
const MEDIA_CARD = {
  type: MEDIA,
  entity: 'media_player.pd_lounge',
  buttons: MEDIA_KEYS,
  quick_actions: MEDIA_ROUNDS,
};
const HUMIDITY_CARD = {
  type: HUMIDITY,
  entity: 'sensor.pd_bathroom_humidity',
  temperature_entity: 'sensor.pd_bathroom_temperature',
  humidifier_entity: 'fan.pd_bathroom_extractor',
  buttons: HUMIDITY_KEYS,
  quick_actions: HUMIDITY_ROUNDS,
};

/** A frame of one card. */
const frame = (title: string, card: Record<string, unknown>, width?: number): FrameSpec => ({
  title,
  ...(width ? { width } : {}),
  cards: [card as FrameSpec['cards'][number]],
});

/**
 * A card's editor, as Home Assistant's "Edit card" dialog holds it: its form at the dialog's width, every section open,
 * not a card to measure.
 */
const editor = (title: string, card: Record<string, unknown>): FrameSpec => ({
  title,
  width: 560,
  measure: false,
  cards: [{ type: 'custom:pg-editor-card', card } as FrameSpec['cards'][number]],
});

const frames: FrameSpec[] = [
  frame('Thermostat · its modes over its dial, its keys and its rounds under it', {
    ...THERMOSTAT_CARD,
    sections: ['head', 'modes', 'target', 'presets', 'buttons', 'quick_actions'],
  }),
  frame('Thermostat · on its ruler, its rounds saying their states over its keys', {
    ...THERMOSTAT_CARD,
    variant: 'ruler',
    show_quick_states: true,
    sections: ['head', 'quick_actions', 'target', 'buttons', 'modes'],
  }),
  frame('Cover · its favourites first, its keys under its commands, its rounds', {
    ...BLIND_CARD,
    sections: ['head', 'favorites', 'position', 'controls', 'buttons', 'quick_actions'],
  }),
  frame('Cover · on one row, its tilt over its position', {
    type: COVER,
    entity: 'cover.pd_patio_blind',
    variant: 'horizontal',
    tilt_presets: [0, 50, 100],
    quick_actions: BLIND_ROUNDS,
    buttons: BLIND_KEYS.slice(0, 2),
    sections: ['head', 'tilt', 'tilt_presets', 'position', 'controls', 'buttons', 'quick_actions'],
  }),
  frame('Fan · its direction over its speed, its keys and its rounds', {
    ...FAN_CARD,
    sections: ['head', 'direction', 'oscillation', 'speed', 'buttons', 'quick_actions', 'presets'],
  }),
  frame('Light · its quick colours under its head, its keys, its rounds', {
    ...LIGHT_CARD,
    sections: ['head', 'colors', 'brightness', 'color', 'buttons', 'quick_actions'],
  }),
  // the brightness shown while the light is on (#124), first in the person's order: folded away while it is off
  {
    title: 'Light · its brightness first, folded while it is off',
    cards: [
      {
        type: LIGHT,
        entity: 'light.pd_landing',
        show_brightness: 'when_on',
        buttons: LIGHT_KEYS.slice(0, 2),
        sections: ['brightness', 'color', 'head', 'buttons'],
      },
      {
        type: LIGHT,
        entity: 'light.pd_hall',
        show_brightness: 'when_on',
        buttons: LIGHT_KEYS.slice(0, 2),
        sections: ['brightness', 'color', 'head', 'buttons'],
      },
    ],
  },
  frame('Media · its sources over its transport, its keys and its rounds', {
    ...MEDIA_CARD,
    sections: ['head', 'seek', 'sources', 'transport', 'buttons', 'quick_actions', 'volume'],
  }),
  frame('Media · the hero, its rounds over its art', {
    ...MEDIA_CARD,
    variant: 'hero',
    sections: ['quick_actions', 'head', 'seek', 'transport', 'buttons'],
  }),
  frame('Humidity · its trend first, its keys and its rounds', {
    ...HUMIDITY_CARD,
    sections: ['head', 'trend', 'humidifier', 'value', 'band', 'buttons', 'quick_actions'],
  }),
  frame('Humidity · its liquid under its head, the reading under it', {
    type: HUMIDITY,
    entity: 'sensor.pd_bedroom_humidity',
    temperature_entity: 'sensor.pd_bedroom_temperature',
    gauge: 'liquid',
    quick_actions: ['binary_sensor.pd_bedroom_window', 'fan.pd_bedroom'],
    sections: ['head', 'band', 'value', 'trend', 'quick_actions'],
  }),
  // as each has always drawn, its keys under its controls and its rounds at its foot: no `sections`
  {
    title: 'Light, fan and humidity · their keys and their rounds where they stand',
    cards: [
      { ...LIGHT_CARD, entity: 'light.pd_hall', buttons: LIGHT_KEYS.slice(0, 2) },
      FAN_CARD,
      HUMIDITY_CARD,
    ],
  },
  // half a section each, as a phone lays two cards side by side: their heights hold there, as declared
  {
    title: 'Compact · half a section each',
    width: 360,
    heights: [152, 172],
    cards: [
      {
        type: LIGHT,
        entity: 'light.pd_kitchen',
        variant: 'compact',
        quick_actions: LIGHT_ROUNDS.slice(0, 2),
        cols: 6,
      },
      {
        type: FAN,
        entity: 'fan.pd_bedroom',
        variant: 'compact',
        buttons: [{ ...FAN_KEYS[0], name: 'Timer' }, FAN_KEYS[1]],
        sections: ['speed', 'head', 'buttons'],
        cols: 6,
      },
      {
        type: COVER,
        entity: 'cover.pd_lounge_blind',
        variant: 'compact',
        quick_actions: BLIND_ROUNDS.slice(0, 2),
        cols: 6,
      },
    ],
  },
  frame(
    'Thermostat · compact, its keys under its target',
    {
      type: THERMOSTAT,
      entity: 'climate.pd_living',
      variant: 'compact',
      buttons: THERMOSTAT_KEYS.slice(0, 2),
      sections: ['head', 'target', 'buttons'],
    },
    211,
  ),
  {
    title: 'Out of reach · each at its size',
    cards: [
      {
        ...THERMOSTAT_CARD,
        entity: 'climate.pd_gone',
        sections: ['head', 'modes', 'target', 'buttons', 'quick_actions'],
      },
      {
        ...BLIND_CARD,
        entity: 'cover.pd_gone',
        sections: ['head', 'favorites', 'position', 'controls', 'buttons', 'quick_actions'],
      },
      {
        ...FAN_CARD,
        entity: 'fan.pd_gone',
        sections: ['head', 'speed', 'buttons', 'quick_actions'],
      },
      { ...LIGHT_CARD, entity: 'light.pd_gone', sections: ['head', 'brightness', 'buttons'] },
      { ...MEDIA_CARD, entity: 'media_player.pd_gone' },
      { ...HUMIDITY_CARD, entity: 'sensor.pd_gone', sections: ['head', 'value', 'quick_actions'] },
    ],
  },
  frame(
    'Thermostat · its keys and its rounds in a 266 column',
    { ...THERMOSTAT_CARD, sections: ['head', 'target', 'buttons', 'modes', 'quick_actions'] },
    266,
  ),
  frame(
    'Cover · its keys and its rounds in a 266 column',
    { ...BLIND_CARD, sections: ['head', 'position', 'controls', 'buttons', 'quick_actions'] },
    266,
  ),
  // the editors (1.27): each in the house's sections, as Home Assistant's "Edit card" dialog holds it
  editor('The editor · the kitchen’s pendant', LIGHT_CARD),
  editor('The editor · the bedroom’s fan, its presets among its parts', FAN_CARD),
  editor('The editor · the living room’s thermostat', THERMOSTAT_CARD),
  editor('The editor · the lounge’s blind', BLIND_CARD),
];

/** A colour bulb, on in `rgb` (`hs`, as Home Assistant reports it beside it) at `level` %. */
const bulb = (
  name: string,
  rgb: readonly number[],
  hs: readonly number[],
  level: number,
): Record<string, unknown> => ({
  friendly_name: name,
  supported_color_modes: ['hs', 'color_temp'],
  color_mode: 'hs',
  brightness: Math.round((level / 100) * 255),
  rgb_color: rgb,
  hs_color: hs,
  min_color_temp_kelvin: 2200,
  max_color_temp_kelvin: 6500,
});
/** A reading of the house's, in its unit. */
const reading = (
  name: string,
  unit: string,
  more: Record<string, unknown> = {},
): Record<string, unknown> => ({
  friendly_name: name,
  unit_of_measurement: unit,
  state_class: 'measurement',
  ...more,
});

export const sheet: SheetSpec = {
  states: [
    [
      'climate.pd_living',
      'heat',
      {
        friendly_name: 'Living room',
        min_temp: 7,
        max_temp: 30,
        target_temp_step: 0.5,
        hvac_modes: ['off', 'heat', 'auto'],
        temperature: 21,
        current_temperature: 20.4,
        current_humidity: 48,
        hvac_action: 'heating',
        preset_modes: ['eco', 'comfort', 'boost'],
        preset_mode: 'comfort',
      },
    ],
    [
      'climate.pd_gone',
      'unavailable',
      { friendly_name: 'Study', hvac_modes: ['off', 'heat', 'auto'] },
    ],
    ['script.pd_heating_boost', 'off', { friendly_name: 'Heating boost' }],
    ['input_boolean.pd_away', 'off', { friendly_name: 'Away' }],
    ['switch.pd_heating_schedule', 'on', { friendly_name: 'Heating schedule' }],
    [
      'binary_sensor.pd_living_window',
      'off',
      { friendly_name: 'Living room window', device_class: 'window' },
    ],
    ['sensor.pd_living_valve', '42', reading('Radiator valve', '%')],
    [
      'sensor.pd_living_humidity',
      '48',
      reading('Living room humidity', '%', { device_class: 'humidity' }),
    ],
    [
      'cover.pd_lounge_blind',
      'open',
      {
        friendly_name: 'Lounge blind',
        device_class: 'blind',
        supported_features: BLIND,
        current_position: 60,
        current_tilt_position: 50,
      },
    ],
    [
      'cover.pd_patio_blind',
      'open',
      {
        friendly_name: 'Patio awning',
        device_class: 'blind',
        supported_features: BLIND,
        current_position: 80,
        current_tilt_position: 50,
      },
    ],
    [
      'cover.pd_gone',
      'unavailable',
      { friendly_name: 'Study blind', device_class: 'blind', supported_features: BLIND },
    ],
    ['script.pd_sun_shade', 'off', { friendly_name: 'Sun shade' }],
    ['script.pd_privacy', 'off', { friendly_name: 'Privacy' }],
    ['script.pd_evening', 'off', { friendly_name: 'Evening' }],
    [
      'binary_sensor.pd_lounge_window',
      'on',
      { friendly_name: 'Lounge window', device_class: 'window' },
    ],
    [
      'sensor.pd_outdoor_light',
      '18400',
      reading('Outdoor light', 'lx', { device_class: 'illuminance' }),
    ],
    ['sensor.pd_wind', '14', reading('Wind', 'km/h', { device_class: 'wind_speed' })],
    [
      'fan.pd_bedroom',
      'on',
      {
        friendly_name: 'Bedroom fan',
        supported_features: FAN_DOES,
        percentage: 66,
        percentage_step: 100 / 3,
        oscillating: true,
        direction: 'forward',
        preset_modes: ['normal', 'sleep', 'nature'],
        preset_mode: 'normal',
      },
    ],
    ['fan.pd_gone', 'unavailable', { friendly_name: 'Study fan', supported_features: FAN_DOES }],
    ['script.pd_fan_sleep_timer', 'off', { friendly_name: 'Sleep timer' }],
    ['button.pd_fan_breeze', 'unknown', { friendly_name: 'Breeze' }],
    [
      'sensor.pd_bedroom_temperature',
      '23.6',
      reading('Bedroom temperature', '°C', { device_class: 'temperature' }),
    ],
    [
      'sensor.pd_bedroom_humidity',
      '52',
      reading('Bedroom humidity', '%', { device_class: 'humidity' }),
    ],
    [
      'binary_sensor.pd_bedroom_window',
      'off',
      { friendly_name: 'Bedroom window', device_class: 'window' },
    ],
    ['light.pd_kitchen', 'on', bulb('Kitchen pendant', [255, 166, 87], [28, 66], 72)],
    ['light.pd_hall', 'on', bulb('Hall light', [255, 196, 140], [29, 45], 45)],
    [
      'light.pd_landing',
      'off',
      {
        ...bulb('Landing light', [255, 196, 140], [29, 45], 0),
        brightness: null,
        rgb_color: null,
        hs_color: null,
      },
    ],
    [
      'light.pd_gone',
      'unavailable',
      { friendly_name: 'Pantry light', supported_color_modes: ['hs', 'color_temp'] },
    ],
    ['scene.pd_kitchen_cooking', 'unknown', { friendly_name: 'Cooking' }],
    ['scene.pd_kitchen_dinner', 'unknown', { friendly_name: 'Dinner' }],
    ['scene.pd_kitchen_morning', 'unknown', { friendly_name: 'Morning' }],
    [
      'light.pd_kitchen_cabinets',
      'on',
      {
        friendly_name: 'Cabinets',
        supported_color_modes: ['brightness'],
        brightness: 180,
      },
    ],
    [
      'light.pd_kitchen_island',
      'off',
      { friendly_name: 'Island', supported_color_modes: ['brightness'] },
    ],
    [
      'binary_sensor.pd_kitchen_motion',
      'on',
      { friendly_name: 'Kitchen motion', device_class: 'motion' },
    ],
    [
      'media_player.pd_lounge',
      'playing',
      {
        friendly_name: 'Lounge speaker',
        media_title: 'Salut d’amour',
        media_artist: 'Edward Elgar',
        media_album_name: 'Miniatures',
        media_duration: 302,
        media_position: 118,
        // anchored to the page's clock, as the media sheet's: the card advances it once a second while playing
        media_position_updated_at: new Date().toISOString(),
        volume_level: 0.36,
        is_volume_muted: false,
        shuffle: false,
        repeat: 'off',
        source: 'Spotify',
        source_list: ['Spotify', 'Radio', 'TV', 'Bluetooth'],
        supported_features: SPEAKER,
      },
    ],
    [
      'media_player.pd_gone',
      'unavailable',
      { friendly_name: 'Garden speaker', supported_features: SPEAKER },
    ],
    ['script.pd_radio', 'off', { friendly_name: 'Radio' }],
    ['script.pd_morning_playlist', 'off', { friendly_name: 'Morning playlist' }],
    ['script.pd_group_all', 'off', { friendly_name: 'Play everywhere' }],
    ['switch.pd_subwoofer', 'on', { friendly_name: 'Subwoofer' }],
    ['switch.pd_night_mode', 'off', { friendly_name: 'Night mode' }],
    ['media_player.pd_lounge_tv', 'off', { friendly_name: 'Lounge TV', supported_features: 384 }],
    [
      'sensor.pd_bathroom_humidity',
      '64',
      reading('Bathroom humidity', '%', { device_class: 'humidity' }),
    ],
    [
      'sensor.pd_bathroom_temperature',
      '22.8',
      reading('Bathroom temperature', '°C', { device_class: 'temperature' }),
    ],
    ['sensor.pd_gone', 'unavailable', { friendly_name: 'Utility humidity' }],
    [
      'fan.pd_bathroom_extractor',
      'on',
      { friendly_name: 'Extractor fan', supported_features: 1 + 16 + 32, percentage: 100 },
    ],
    ['script.pd_extractor_boost', 'off', { friendly_name: 'Extractor boost' }],
    ['switch.pd_towel_rail', 'on', { friendly_name: 'Towel rail' }],
    [
      'binary_sensor.pd_bathroom_window',
      'off',
      { friendly_name: 'Bathroom window', device_class: 'window' },
    ],
    [
      'light.pd_bathroom_mirror',
      'off',
      { friendly_name: 'Mirror light', supported_color_modes: ['onoff'] },
    ],
  ],
  // the bathroom's humidity rising since the shower: its trend
  history: {
    'sensor.pd_bathroom_humidity': [52, 52, 53, 55, 58, 61, 63, 64],
    'sensor.pd_bedroom_humidity': [55, 55, 54, 53, 53, 52, 52, 52],
  },
  registry: {
    areas: {
      pd_living: { area_id: 'pd_living', name: 'Living room' },
      pd_kitchen: { area_id: 'pd_kitchen', name: 'Kitchen' },
      pd_bedroom: { area_id: 'pd_bedroom', name: 'Bedroom' },
    },
    entities: {
      'cover.pd_lounge_blind': { entity_id: 'cover.pd_lounge_blind', area_id: 'pd_living' },
      'fan.pd_bedroom': { entity_id: 'fan.pd_bedroom', area_id: 'pd_bedroom' },
      'light.pd_kitchen': { entity_id: 'light.pd_kitchen', area_id: 'pd_kitchen' },
    },
  },
  frames,
};
