import type { HomeAssistant } from '@fluvy/core';
import type { TemplateId } from '../../../../packages/cards/src/strategy/types.js';
import type { FrameSpec, SheetSpec } from '../scenes.js';
import { viewCards } from './room-tabs.js';

/*
 * The readouts on one row at a phone's width (#294, requested by @Gnomi2): the summary a room's page draws of its
 * readings — what its thermostat is set to and reads, and its humidity — as three readouts side by side on every
 * automatic dashboard, where the Rooms dashboard's page laid two and one in Fluvy's phone column (328 at a 360 phone,
 * its sections 16 from the screen's edges) and the Climate dashboard's one row in Home Assistant's (344, 8 from them).
 * The reporter's Kantoor as his screenshots show it (Doel 24.5 °C rising, Huidig 14.9 °C falling, 58 % falling), and
 * an English study whose radiator valve says what it is set to and reads, on an evening; each frame a view as its
 * strategy writes it for this house, in the page's language (`&lang=nl`, `de`, `ru`). The house is the frames' own, so
 * no other sheet gains a room.
 */

/** One thing of the house: the room it is in (none: the house's), its id, its state and what it says of itself. */
type Thing = readonly [
  area: string | undefined,
  id: string,
  state: string,
  attributes: Record<string, unknown>,
];

/** A reading: a thermometer's or a hygrometer's, under its own name, in a room or the house's. */
const reading = (
  area: string | undefined,
  id: string,
  name: string,
  kind: 'temperature' | 'humidity',
  value: number,
): Thing => [
  area,
  `sensor.rw_${id}`,
  String(value),
  {
    friendly_name: name,
    device_class: kind,
    unit_of_measurement: kind === 'humidity' ? '%' : '°C',
    state_class: 'measurement',
  },
];

/** A radiator's thermostat: what it is set to, what it reads, calling for heat where the room is colder. */
const thermostat = (area: string, name: string, target: number, current: number): Thing => [
  area,
  `climate.${area}`,
  'heat',
  {
    friendly_name: name,
    min_temp: 5,
    max_temp: 30,
    target_temp_step: 0.5,
    hvac_modes: ['off', 'heat', 'auto'],
    supported_features: 1,
    temperature: target,
    current_temperature: current,
    hvac_action: current < target ? 'heating' : 'idle',
  },
];

const AREAS = [
  { area_id: 'rw_kantoor', name: 'Kantoor', icon: 'mdi:desk' },
  { area_id: 'rw_study', name: 'Study', icon: 'mdi:bookshelf' },
];

const THINGS: readonly Thing[] = [
  // the reporter's: his thermostat's target and reading as sensors of their own, in his words, and the humidity
  thermostat('rw_kantoor', 'Kantoor', 24.5, 14.9),
  reading('rw_kantoor', 'kantoor_doel', 'Doel', 'temperature', 24.5),
  reading('rw_kantoor', 'kantoor_huidig', 'Huidig', 'temperature', 14.9),
  reading('rw_kantoor', 'kantoor_vochtigheid', 'Vochtigheid', 'humidity', 58),
  // a study whose radiator valve says what it is set to and reads, beside the room's hygrometer
  thermostat('rw_study', 'Study radiator', 20.5, 19.2),
  reading('rw_study', 'study_set_temperature', 'Target', 'temperature', 20.5),
  reading('rw_study', 'study_temperature', 'Current', 'temperature', 19.2),
  reading('rw_study', 'study_humidity', 'Study humidity', 'humidity', 47),
  // the house's own thermometers: the hall's, the garden's as the evening cools, the loft's warmed by the day
  reading(undefined, 'hall', 'Hall', 'temperature', 19.8),
  reading(undefined, 'garden', 'Garden', 'temperature', 11.4),
  reading(undefined, 'loft', 'Loft', 'temperature', 23.6),
];

const HOUSE = {
  states: Object.fromEntries(
    THINGS.map(([, entity_id, state, attributes]) => [
      entity_id,
      {
        entity_id,
        state,
        attributes,
        last_changed: '2026-09-17T19:20:00Z',
        last_updated: '2026-09-17T19:20:00Z',
      },
    ]),
  ),
  entities: Object.fromEntries(
    THINGS.map(([area_id, entity_id]) => [
      entity_id,
      { entity_id, ...(area_id ? { area_id } : {}) },
    ]),
  ),
  devices: {},
  areas: Object.fromEntries(AREAS.map((area) => [area.area_id, area])),
  floors: {},
};
/** The house the frames stand on: its own things and rooms, in the page's language and mode. */
const house = (hass: HomeAssistant): HomeAssistant => ({ ...hass, ...HOUSE }) as HomeAssistant;

/**
 * The last six hours of a reading, ending where it reads now: a target raised an hour ago, a room and the garden cooling
 * since the afternoon, the air drying as the heating runs, the loft still warming; the rest steady.
 */
const RISEN = new Set([
  'sensor.rw_kantoor_doel',
  'sensor.rw_study_set_temperature',
  'sensor.rw_loft',
]);
const FALLEN = new Set([
  'sensor.rw_garden',
  'sensor.rw_kantoor_huidig',
  'sensor.rw_kantoor_vochtigheid',
  'sensor.rw_study_temperature',
  'sensor.rw_study_humidity',
]);
const sixHours = (id: string, value: number): number[] =>
  Array.from({ length: 24 }, (_unused, step) => {
    const left = (23 - step) / 23;
    const swing = RISEN.has(id) ? -2 : FALLEN.has(id) ? 1.5 : 0;
    return Math.round((value + swing * left) * 10) / 10;
  });

/** Fluvy's phone column (a 360 phone: its sections 16 from the edges), a 412 phone's, Home Assistant's at 360. */
const PHONE = 328;
const WIDE_PHONE = 380;
const OWN_GAP = 344;

/** A frame of a view of one of the dashboards at a phone's column, its cards as the strategy writes them. */
const view = (title: string, width: number, id: TemplateId, path: string): FrameSpec => ({
  title,
  width,
  hass: house,
  get cards() {
    return viewCards(HOUSE, id, path, {});
  },
});

export const sheet: SheetSpec = {
  states: [],
  house,
  history: Object.fromEntries(
    THINGS.filter(([, id]) => id.startsWith('sensor.')).map(([, id, state]) => [
      id,
      sixHours(id, Number(state)),
    ]),
  ),
  frames: [
    // the Rooms dashboard's page of a room, as the reporter's second picture: its way back, its thermostat, then its
    // readings on one row in Fluvy's phone column and in a 412 phone's
    view('Rooms · Kantoor at a 360 phone (#294)', PHONE, 'rooms', 'room-rw_kantoor'),
    view('Rooms · Kantoor at a 412 phone (#294)', WIDE_PHONE, 'rooms', 'room-rw_kantoor'),
    view('Rooms · Study at a 360 phone (#294)', PHONE, 'rooms', 'room-rw_study'),
    view('Rooms · Study at a 412 phone (#294)', WIDE_PHONE, 'rooms', 'room-rw_study'),
    // the Climate dashboard's tab of the room, as the reporter's first picture: Home Assistant's own column, as before
    view(
      'Climate · Kantoor, Home Assistant’s column (#294)',
      OWN_GAP,
      'climate',
      'room-rw_kantoor',
    ),
    // a card of one's own, three thermometers by their names, at a section's width and as its column narrows (the
    // measurer's card widths): the names' tracking, then the figures' size, their arrows and their unit give way before
    // a column goes
    {
      title: 'Readouts · three of one’s own as the column narrows (#294)',
      hass: house,
      cards: [
        {
          type: 'custom:fluvy-readouts-card',
          entities: ['sensor.rw_hall', 'sensor.rw_garden', 'sensor.rw_loft'],
        },
      ],
    },
  ],
};
