import type { HassEntity, HomeAssistant, LovelaceCardConfig } from '@fluvy/core';
import { FluvyApplianceCard } from '../../../../packages/cards/src/appliance/appliance-card.js';
import { FluvyAppliancesCard } from '../../../../packages/cards/src/appliance/appliances-card.js';
import { climateFixtures } from '../../../../packages/cards/src/appliance/fixtures/index.js';
import { NOW } from '../now.js';
import type { FrameSpec, SheetSpec } from '../scenes.js';

if (!customElements.get('fluvy-appliance-card'))
  customElements.define('fluvy-appliance-card', FluvyApplianceCard);
if (!customElements.get('fluvy-appliances-card'))
  customElements.define('fluvy-appliances-card', FluvyAppliancesCard);

/*
 * An air conditioner and a heater among the appliances (#278), where a card says what they are: the living room's air
 * conditioner (its thermostat the appliance, its fan, its preset, the room's humidity), the study's oil-filled heater on
 * a plug that a generic thermostat switches (both together), the bathroom's fan heater on a plug alone (its power).
 * Each frame's house holds them alone, their states moved to the moment it shows: at work, at rest, switched off, the
 * air conditioner heating in winter, out of reach; then every layout at a phone's width, half a section and a narrow
 * column, the cards made one's own, the list, and a house in Fahrenheit.
 */

const now = NOW.getTime();
const at = (minutes: number): string => new Date(now + minutes * 60_000).toISOString();
const FIXTURES = climateFixtures(now);

/**
 * The plugs over the last hours, as the recorder keeps them: [minutes before now, watts], and their meters' kWh (what
 * this time at work used is their gain since it began).
 */
const HISTORY: Readonly<Record<string, ReadonlyArray<readonly [number, number]>>> = {
  // the study's heater: at work for 25 minutes, its thermostat holding it there
  'sensor.study_heater_power': [
    [600, 0.4],
    [25, 1480],
  ],
  'sensor.study_heater_energy': [
    [600, 315.78],
    [25, 315.78],
    [10, 316.16],
  ],
  // the bathroom's: switched on 20 minutes ago
  'sensor.bathroom_heater_power': [
    [600, 0.3],
    [20, 2000],
  ],
  'sensor.bathroom_heater_energy': [
    [600, 88.23],
    [20, 88.23],
    [8, 88.63],
  ],
};

/** The recorder's raw states for the plugs, laid back from the moment the card asks to (its `_now`). */
function history(message: Record<string, unknown>): Record<string, unknown[]> {
  const end = Date.parse(String(message['end_time'] ?? NOW.toISOString()));
  const ids = (message['entity_ids'] as string[] | undefined) ?? [];
  return Object.fromEntries(
    ids.flatMap((id) => {
      const series = HISTORY[id];
      if (!series) return [];
      return [
        [id, series.map(([ago, value]) => ({ s: String(value), lu: (end - ago * 60_000) / 1000 }))],
      ];
    }),
  );
}

type Changes = Readonly<Record<string, Partial<HassEntity>>>;

/** The house with the three in it, their states changed as `changes` says (a state, attributes over its own). */
const air =
  (changes: Changes = {}, base: (hass: HomeAssistant) => HomeAssistant = (hass) => hass) =>
  (page: HomeAssistant): HomeAssistant => {
    const hass = base(page);
    const states: Record<string, HassEntity> = {};
    for (const fixture of FIXTURES)
      for (const [id, state, attributes = {}, ago = 7200] of fixture.states) {
        const changed = changes[id];
        const since = new Date(now - ago * 1000).toISOString();
        states[id] = {
          entity_id: id,
          state: changed?.state ?? state,
          attributes: { friendly_name: id, ...attributes, ...changed?.attributes },
          last_changed: changed?.last_changed ?? since,
          last_updated: changed?.last_changed ?? since,
        };
      }
    return {
      ...hass,
      devices: {
        ...hass.devices,
        ...Object.fromEntries(FIXTURES.map((fixture) => [fixture.device.id, fixture.device])),
      },
      entities: {
        ...hass.entities,
        ...Object.fromEntries(
          FIXTURES.flatMap((fixture) => fixture.entities.map((entry) => [entry.entity_id, entry])),
        ),
      },
      states: { ...hass.states, ...states },
    } as HomeAssistant;
  };

/**
 * At rest: the living room at its 23 °C, the study at its 20.5 °C (its plug's lamp alone), the bathroom's heater done
 * a few minutes ago, its plug still on.
 */
const REST: Changes = {
  'climate.living_room_ac': {
    attributes: { hvac_action: 'idle', current_temperature: 23 },
  },
  'sensor.living_room_ac_power_usage': { state: '6' },
  'climate.study': { attributes: { hvac_action: 'idle', current_temperature: 20.5 } },
  'sensor.study_heater_power': { state: '0.4', last_changed: at(-6) },
  'sensor.bathroom_heater_power': { state: '0.3', last_changed: at(-5) },
};

/** Switched off: each thermostat's Off, the bathroom's plug off. */
const OFF: Changes = {
  'climate.living_room_ac': {
    state: 'off',
    attributes: { hvac_action: 'off', current_temperature: 24.5 },
  },
  'sensor.living_room_ac_power_usage': { state: '2' },
  'climate.study': { state: 'off', attributes: { hvac_action: 'off', current_temperature: 17.2 } },
  'sensor.study_heater_power': { state: '0' },
  'switch.study_heater': { state: 'off' },
  'switch.bathroom_heater': { state: 'off' },
  'sensor.bathroom_heater_power': { state: '0' },
};

/** Winter: the air conditioner heats the living room from 19.5 °C to 21 °C. */
const WINTER: Changes = {
  'climate.living_room_ac': {
    state: 'heat',
    attributes: {
      hvac_action: 'heating',
      current_temperature: 19.5,
      temperature: 21,
      fan_mode: 'medium',
    },
  },
  'sensor.living_room_ac_outdoor_temperature': { state: '4.5' },
  'sensor.living_room_ac_power_usage': { state: '1150' },
};

/** Out of reach: every entity of the three. */
const OUT: Changes = Object.fromEntries(
  FIXTURES.flatMap((fixture) => fixture.states.map(([id]) => [id, { state: 'unavailable' }])),
);

/** A house in Fahrenheit: the air conditioner cooling from 79 °F to 74 °F, a whole degree a step. */
const IMPERIAL: Changes = {
  'climate.living_room_ac': {
    attributes: {
      current_temperature: 79,
      temperature: 74,
      min_temp: 62,
      max_temp: 86,
      target_temp_step: undefined,
    },
  },
  'sensor.living_room_ac_outdoor_temperature': {
    state: '91',
    attributes: { unit_of_measurement: '°F' },
  },
};
const fahrenheit = (hass: HomeAssistant): HomeAssistant =>
  ({
    ...hass,
    config: {
      ...hass.config,
      unit_system: { ...hass.config.unit_system, temperature: '°F' },
    },
  }) as HomeAssistant;

/** The three as a card names them: the air conditioner by its device, the study's heater by its thermostat. */
const AC = { device: 'ac-living', kind: 'air_conditioner' };
const STUDY = { device: 'plug-study', entity: 'climate.study', kind: 'heater' };
const BATHROOM = { device: 'plug-bathroom', kind: 'heater' };
const THREE = [AC, STUDY, BATHROOM];

const card = (
  item: Readonly<Record<string, unknown>>,
  more: Record<string, unknown> = {},
): LovelaceCardConfig => ({
  type: 'custom:fluvy-appliance-card',
  ...item,
  _now: NOW.toISOString(),
  ...more,
});

/** A frame of the three at a moment. */
const three = (
  title: string,
  changes: Changes,
  more: Record<string, unknown> = {},
  spec: Partial<FrameSpec> = {},
): FrameSpec => ({
  title,
  hass: air(changes),
  cards: THREE.map((item) => card(item, more)),
  ...spec,
});

/** The card widths a half card is drawn at too: half a section, a narrow column's. */
const HALF = [152, 172, 211, 266];

export const sheet: SheetSpec = {
  states: [],
  ws: { 'history/history_during_period': history },
  frames: [
    three('Air and heat · at work', {}),
    three('Air and heat · at rest', REST),
    three('Air and heat · switched off', OFF),
    // an air conditioner that heats is the heat's: its tone, its word, its mode's flame
    {
      title: 'Air and heat · an air conditioner heating',
      hass: air(WINTER),
      cards: [
        card(AC),
        card(AC, { variant: 'compact', cols: 6 }),
        card(AC, { variant: 'row', cols: 6 }),
      ],
    },
    // out of reach beside their live twins: the same size, every part in its place, its values a dash
    three('Air and heat · out of reach', OUT),
    // a phone's widths
    ...[360, 412].map((width) => three(`Air and heat · a phone, ${width}`, {}, {}, { width })),
    // half a section: compact and rows, held to their heights at a half card's widths
    {
      title: 'Air and heat · compact, half a section',
      hass: air(),
      width: 360,
      heights: HALF,
      cards: [AC, STUDY].map((item) => card(item, { variant: 'compact', cols: 6 })),
    },
    // the heater on a plug alone, compact as any appliance on a plug: its two readouts stack in half a section, which
    // the family counts as one row (found in 1.27, every plug's: not held to its heights here)
    {
      title: 'Air and heat · compact on a plug, half a section',
      hass: air(),
      width: 360,
      cards: [card(BATHROOM, { variant: 'compact', cols: 6 })],
    },
    three(
      'Air and heat · rows, half a section',
      REST,
      { variant: 'row', cols: 6 },
      { width: 360, heights: HALF },
    ),
    three('Air and heat · rows', {}, { variant: 'row' }),
    three('Air and heat · rings', {}, { variant: 'ring' }),
    three('Air and heat · rings out of reach', OUT, { variant: 'ring' }),
    // the cards made one's own: their names, icons, colours, rows and what the hero shows
    {
      title: 'Air and heat · their own',
      hass: air(),
      cards: [
        card(AC, {
          name: 'Air con',
          color: 'teal',
          rows: ['humidity', 'fan', 'power'],
          picture: 'icon',
        }),
        card(STUDY, { rows: ['preset', 'power', 'energy'], show_stepper: false }),
        card(BATHROOM, { name: 'Towel rail', show_hero: false, row_values: 'inline' }),
      ],
    },
    // the house's list of them, as rows and as tiles
    {
      title: 'Air and heat · the list',
      hass: air(),
      cards: [
        {
          type: 'custom:fluvy-appliances-card',
          _now: NOW.toISOString(),
          title: 'Air and heat',
          appliances: THREE,
        },
        {
          type: 'custom:fluvy-appliances-card',
          _now: NOW.toISOString(),
          variant: 'tiles',
          appliances: THREE,
        },
      ],
    },
    // a house in Fahrenheit: a whole degree a step where the thermostat says none
    {
      title: 'Air and heat · in Fahrenheit',
      hass: air(IMPERIAL, fahrenheit),
      cards: [
        card(AC),
        card(AC, { variant: 'compact', cols: 6 }),
        card(AC, { variant: 'row', cols: 6 }),
      ],
    },
  ],
};
