import type { LovelaceCardConfig } from '@fluvy/core';
import { FluvyEnergyFlowCard } from '../../../../packages/cards/src/energy-flow/energy-flow-card.js';
import '../../../../packages/cards/src/expander/english.js';
import { FluvyLockCard } from '../../../../packages/cards/src/lock/lock-card.js';
import { FluvyMediaCard } from '../../../../packages/cards/src/media/media-card.js';
import '../../../../packages/cards/src/stack/english.js';
import { FluvyStackCard } from '../../../../packages/cards/src/stack/stack-card.js';
import { FluvyThermostatCard } from '../../../../packages/cards/src/thermostat/thermostat-card.js';
import type { StateSeed } from '../hass.js';
import { defineCardWrapper } from '../hui-card.js';
import type { SheetSpec } from '../scenes.js';

// its chunk lands after the page has drawn: the sheet defines the card from its module, as the Expander's sheet does,
// and the cards it holds that come in chunks of their own; Home Assistant's wrapper is the playground's stand-in
const define = (tag: string, element: CustomElementConstructor): void => {
  if (!customElements.get(tag)) customElements.define(tag, element);
};
define('fluvy-stack-card', FluvyStackCard);
define('fluvy-energy-flow-card', FluvyEnergyFlowCard);
define('fluvy-lock-card', FluvyLockCard);
define('fluvy-thermostat-card', FluvyThermostatCard);
define('fluvy-media-card', FluvyMediaCard);
defineCardWrapper();

const STACK = 'custom:fluvy-stack-card';
const NOW = '2026-09-17T21:47:12';

type Card = Record<string, unknown>;
/** A stack of `cards`. */
const stack = (cards: readonly Card[], extra: Card = {}): LovelaceCardConfig => ({
  type: STACK,
  cards,
  ...extra,
});

type Attributes = Record<string, unknown>;
const measured = (name: string, unit: string, device_class: string): Attributes => ({
  friendly_name: name,
  unit_of_measurement: unit,
  device_class,
  state_class: 'measurement',
});
/** A lamp that dims, lit at `level` % (or off), warm where it says a white. */
const lamp = (name: string, level?: number, kelvin?: number): Attributes => ({
  friendly_name: name,
  supported_color_modes: kelvin ? ['color_temp'] : ['brightness'],
  ...(kelvin ? { min_color_temp_kelvin: 2200, max_color_temp_kelvin: 6500 } : {}),
  ...(level === undefined
    ? {}
    : {
        color_mode: kelvin ? 'color_temp' : 'brightness',
        brightness: Math.round((level / 100) * 255),
        ...(kelvin ? { color_temp_kelvin: kelvin } : {}),
      }),
});
/* supported_features bits of media_player: pause, volume, mute, previous, next, on, off, play, stop */
const SPEAKER = 1 | 4 | 8 | 16 | 32 | 128 | 256 | 16384 | 4096;

/** Album art as a data URI: the playground never reaches out to the network. */
const ART =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3b4a7a"/><stop offset="1" stop-color="#e2a06a"/></linearGradient></defs><rect width="240" height="240" fill="url(#g)"/><circle cx="170" cy="70" r="44" fill="#ffffff" opacity="0.2"/><circle cx="72" cy="182" r="62" fill="#000000" opacity="0.12"/></svg>',
  );

/** A day of a supply's voltage, half an hour a reading: quiet at night, the street's load pulling it down at dusk. */
const volts = (base: number, dip: number): number[] =>
  Array.from({ length: 44 }, (_unused, i) => {
    const hour = i / 2;
    return (
      Math.round((base - dip * Math.exp(-((hour - 19) ** 2) / 8) + Math.sin(i * 1.7) * 0.8) * 10) /
      10
    );
  });

const STATES: readonly StateSeed[] = [
  // the house's supply: what comes in from the street, and what the stabiliser hands the house
  ['sensor.bk_grid', '0.6', measured('Grid', 'kW', 'power')],
  ['sensor.bk_voltage_in', '234', measured('Incoming', 'V', 'voltage')],
  ['sensor.bk_voltage_house', '221', measured('In the house', 'V', 'voltage')],
  // the doors to the garden
  ['lock.bk_front_door', 'unlocked', { friendly_name: 'Front door', changed_by: 'Marta' }],
  ['lock.bk_terrace', 'locked', { friendly_name: 'Terrace', changed_by: 'Marta' }],
  // an evening in the living room
  ['light.bk_floor_lamp', 'on', lamp('Floor lamp', 62, 2700)],
  ['light.bk_guest_lamp', 'off', lamp('Guest room')],
  [
    'climate.bk_living',
    'heat',
    {
      friendly_name: 'Heating',
      min_temp: 15,
      max_temp: 30,
      target_temp_step: 0.5,
      hvac_modes: ['off', 'heat'],
      temperature: 21.5,
      current_temperature: 20.8,
      hvac_action: 'heating',
    },
  ],
  [
    'media_player.bk_living',
    'playing',
    {
      friendly_name: 'Living room',
      supported_features: SPEAKER,
      media_title: 'Pink Moon',
      media_artist: 'Nick Drake',
      entity_picture: ART,
      volume_level: 0.28,
      is_volume_muted: false,
    },
  ],
  ['sensor.bk_temperature', '21.4', measured('Temperature', '°C', 'temperature')],
  ['sensor.bk_humidity', '48', measured('Humidity', '%', 'humidity')],
  ['sensor.bk_co2', '612', measured('CO₂', 'ppm', 'carbon_dioxide')],
  ['switch.bk_kettle', 'off', { friendly_name: 'Kettle' }],
  ['switch.bk_towel_rail', 'on', { friendly_name: 'Towel rail' }],
  ['binary_sensor.bk_guests', 'off', { friendly_name: 'Guests', device_class: 'presence' }],
];

/**
 * A voltage on its ring, 180 to 260 V, with no figures under it: the reporter's pair, each in its own colour while
 * the supply is in its band ("Normal"), amber under 207 V and from 244 V, as the standard gives a 230 V line its ten
 * percent.
 */
const gauge = (entity: string, label: string, color: string): Card => ({
  type: 'custom:fluvy-gauge-card',
  entity,
  label,
  min: 180,
  max: 260,
  show_stats: false,
  show_icon: 'never',
  name_lines: 0,
  thresholds: [
    { value: 207, below: true, tone: 'warning', label: 'Low' },
    { value: 207, color, label: 'Normal' },
    { value: 244, tone: 'warning', label: 'High' },
  ],
});
/** What comes in from the grid and where it goes: the head of the reporter's block. */
const FLOW: Card = {
  type: 'custom:fluvy-energy-flow-card',
  title: 'Electricity',
  sources: [{ type: 'grid', power: 'sensor.bk_grid' }],
  _now: NOW,
};
const VOLTAGES = [
  gauge('sensor.bk_voltage_in', 'Incoming', 'orange'),
  gauge('sensor.bk_voltage_house', 'House', 'blue'),
];
/** The reporter's block: the flow over its two voltages, side by side, a hairline between them. */
const ELECTRICITY = (extra: Card = {}): LovelaceCardConfig =>
  stack([FLOW, stack(VOLTAGES, { direction: 'row' })], { divider: true, ...extra });

/** A door's lock as a head and its slide: half a section holds one. */
const lock = (entity: string): Card => ({
  type: 'custom:fluvy-lock-card',
  entity,
  variant: 'compact',
});
const LOCKS = [lock('lock.bk_front_door'), lock('lock.bk_terrace')];

/** The living room's evening: its lamp on the dimmer, its heating, what plays, its air. */
const LAMP: Card = { type: 'custom:fluvy-light-card', entity: 'light.bk_floor_lamp' };
/** Two lamps lit in their whole colour: neither skin may cover the card beside it. */
const LIT = [
  { ...LAMP, tint: 'on', variant: 'compact' },
  { ...LAMP, tint: 'on', variant: 'compact', color: 'teal' },
];
const HEATING: Card = {
  type: 'custom:fluvy-thermostat-card',
  entity: 'climate.bk_living',
  variant: 'compact',
};
const PLAYER: Card = {
  type: 'custom:fluvy-media-card',
  entity: 'media_player.bk_living',
  variant: 'mini',
};
const AIR: Card = {
  type: 'custom:fluvy-readouts-card',
  entities: ['sensor.bk_temperature', 'sensor.bk_humidity', 'sensor.bk_co2'],
};
const LIVING = [LAMP, HEATING, PLAYER];
/** The living room across a desktop under a head of its own: its lamp on the widest share, its heating, its air. */
const ACROSS = stack([LAMP, HEATING, AIR], {
  title: 'Living room',
  icon: 'mdi:sofa',
  subtitle: 'Evening',
  direction: 'row',
  weights: [3, 2, 2],
  divider: true,
});

/** A view's background behind see-through cards: dusk over the garden. */
const DUSK = 'linear-gradient(160deg, #1f2f4f 0%, #6f5a86 52%, #e39a72 100%)';

/**
 * The Stack card (#275): any cards as one block — the reporter's electricity on one surface with a hairline between
 * its cards, and see-through over a view's background; his two locks side by side, and each on its own surface,
 * joined, and with a head in a colour of its own; the cards' own rhythm with no hairline, a hairline between, each
 * card on its own surface joined to the next; a row by shares of the width under a head across a desktop that stands
 * one under another on a phone; Home Assistant's own cards and a tile on its surface, a card hidden by its
 * conditions, and no cards yet.
 */
export const sheet: SheetSpec = {
  states: STATES,
  history: {
    'sensor.bk_voltage_in': volts(236, 9),
    'sensor.bk_voltage_house': volts(221, 1),
  },
  frames: [
    // the reporter's picture: the flow of the house and its two voltages, one block with a hairline between
    { title: 'Electricity · one block', cards: [ELECTRICITY()] },
    // see-through over a view's background: the surface blurs what shows through, what it holds draws no box
    {
      title: 'Electricity · see-through',
      backdrop: DUSK,
      cards: [ELECTRICITY({ card_opacity: 60 })],
    },
    // his two locks, side by side on one surface, a hairline down between them; and each on its surface, joined
    { title: 'Locks · side by side', cards: [stack(LOCKS, { direction: 'row', divider: true })] },
    {
      title: 'Locks · each keeps its surface',
      cards: [stack(LOCKS, { direction: 'row', keep_cards: true })],
    },
    // with a head of its own, in a colour of its own: the doors in half a section each
    {
      title: 'Locks · a head, a colour, half a section',
      heights: [152, 172, 211, 266],
      cards: [
        {
          ...stack(LOCKS, { title: 'Doors', icon: 'lock', divider: true, card_color: 'indigo' }),
          cols: 6,
        },
        { ...stack(LOCKS, { keep_cards: true }), cols: 6 },
      ],
    },
    // the cards follow one another as a card's own parts do: no hairline, 16 between them
    { title: 'Living room · one under another', cards: [stack(LIVING)] },
    {
      title: 'Lit lamps · one under another',
      cards: [stack([...LIT, HEATING], { title: 'Lamps' })],
    },
    { title: 'Lit lamps · side by side', width: 760, cards: [stack(LIT, { direction: 'row' })] },
    { title: 'Living room · a hairline between', cards: [stack(LIVING, { divider: true })] },
    // each card keeps its surface: joined, square where they meet, one hairline round them all
    { title: 'Living room · each keeps its surface', cards: [stack(LIVING, { keep_cards: true })] },
    // three in a row across a desktop by their shares; a phone's column gives each too little, and stands them one
    // under another
    { title: 'A row · 1400', width: 1400, cards: [ACROSS] },
    { title: 'A row · on a phone, one under another', cards: [ACROSS] },
    // each on its own surface, joined side by side: the shorter cards' surfaces reach the block's foot
    {
      title: 'A row · each keeps its surface · 1400',
      width: 1400,
      cards: [
        stack([LAMP, HEATING, AIR], { direction: 'row', weights: [3, 2, 2], keep_cards: true }),
      ],
    },
    // Home Assistant's own cards on its surface, in its column, a tile keeping a surface of its own
    {
      title: 'Home Assistant’s cards on its surface',
      cards: [
        stack(
          [
            PLAYER,
            {
              type: 'entities',
              title: 'Bathroom',
              entities: ['switch.bk_towel_rail', 'switch.bk_kettle'],
            },
            { type: 'tile', entity: 'light.bk_floor_lamp' },
          ],
          { divider: true },
        ),
      ],
    },
    // the guest room's lamp shows while there are guests: hidden, no hairline stands before the first card that shows
    {
      title: 'A card that hides',
      cards: [
        stack(
          [
            {
              type: 'custom:fluvy-light-card',
              entity: 'light.bk_guest_lamp',
              variant: 'compact',
              visibility: [{ condition: 'state', entity: 'binary_sensor.bk_guests', state: 'on' }],
            },
            HEATING,
            PLAYER,
          ],
          { divider: true },
        ),
      ],
    },
    { title: 'No cards yet', cards: [stack([]), stack([], { keep_cards: true })] },
  ],
};
