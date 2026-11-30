import type { LovelaceCardConfig } from '@fluvy/core';
import '../editor-card.js';
import type { StateSeed } from '../hass.js';
import { drawMaps } from '../hui-card.js';
import type { FrameSpec, SheetSpec } from '../scenes.js';
import { sheet as ambient } from './ambient.js';
import { sheet as cameras } from './cameras.js';
import { sheet as chart } from './chart.js';
import { sheet as climate } from './climate.js';
import { sheet as devicesSecurity } from './devices-security.js';
import { cardsOf } from './hero.js';
import { sheet as home } from './home.js';
import { sheet as lists } from './lists.js';
import { sheet as rooms } from './rooms.js';
import { sheet as web } from './web.js';

/*
 * Cards as tall as their row (#276), in sections of Home Assistant's grid (`section`), a row as tall as its tallest
 * card. The reporter's row in a section two columns wide: the supply's voltage at the meter and in the house on gauges
 * beside the house's electricity, level with `stretch` and ragged as in 1.26, the flow's diagram (and its figures
 * under it) in the middle of the room under its head; cards of every kind composing the room beside a thermostat (a
 * head over its parts, a tile, a clock, a room's photo, a list); a chart, a camera and the map beside
 * taller cards, each taking the room in its part (the plot, the picture, the map) — those four a picture at their own
 * width (Home Assistant folds a section two columns wide to one on a phone: no probe squeezes them); half a section, a
 * tile beside a chart and the flow beside a gauge, level; and cells of fixed rows (#285), which a chart, the map, the
 * cameras and a web page fill with `stretch` alone (the second chart is as tall as it declares, as in 1.26); and rows of
 * cards each in three, four, five or six of the grid's rows, as the editor's Height writes them, in a phone's column too,
 * and that editor. The house's setting for every card is `&stretch=1` (main.ts). Its own entities (`sr_`: the supply,
 * two of the household on Home Assistant's map), the rest from their sheets.
 */

/** The supply's bands: normal from 207 V, low under it, high from 253 V. */
const SUPPLY = [
  { value: 207, tone: 'ok', label: 'Normal' },
  { value: 207, below: true, tone: 'warning', label: 'Low' },
  { value: 253, tone: 'danger', label: 'High' },
];

/** A voltage of the supply on the reporter's gauge, 120 to 300 V, its reading alone. */
const voltage = (entity: string, name: string): LovelaceCardConfig => ({
  type: 'custom:fluvy-gauge-card',
  entity,
  name,
  min: 120,
  max: 300,
  thresholds: SUPPLY,
  show_stats: false,
});

/** The house's electricity: what it takes from the grid, and what it uses. */
const FLOW: LovelaceCardConfig = {
  type: 'custom:fluvy-energy-flow-card',
  title: 'Electricity',
  home: 'sensor.sr_house_power',
  sources: [{ type: 'grid', power: 'sensor.sr_grid_power' }],
};

/** The reporter's row: the voltage at the meter and in the house, a quarter each, beside the house's electricity. */
const REPORTER: FrameSpec['cards'] = [
  { ...voltage('sensor.sr_voltage_in', 'Incoming'), cols: 6 },
  { ...voltage('sensor.sr_voltage_house', 'In the house'), cols: 6 },
  { ...FLOW, cols: 12 },
];

/** The living room's air on the Humidity card. */
const AIR: LovelaceCardConfig = {
  type: 'custom:fluvy-humidity-card',
  entity: 'sensor.am_living_humidity',
};
/** The wind at the pier on the Compass card: its speed in the ring, the way it blows. */
const WIND: LovelaceCardConfig = {
  type: 'custom:fluvy-compass-card',
  name: 'Wind',
  entity: 'sensor.am_wind_speed',
  direction_entity: 'sensor.am_wind_bearing',
};
const CEILING: LovelaceCardConfig = { type: 'custom:fluvy-tile-card', entity: 'light.ceiling' };
const FRONT_DOOR: LovelaceCardConfig = {
  type: 'custom:fluvy-lock-card',
  entity: 'lock.front_door',
};

/** The house's electricity with today's figures under it: what came from the grid, and what the house used. */
const FIGURED: LovelaceCardConfig = {
  ...FLOW,
  readouts: ['sensor.sr_imported_today', 'sensor.sr_used_today'],
};

/** Every card of a row as tall as the row. */
const stretched = (cards: FrameSpec['cards']): FrameSpec['cards'] =>
  cards.map((card) => ({ ...card, stretch: true }));

/**
 * Every card of a row in a number of the grid's rows, as its editor's Height writes it (the owner's 1.27): Home
 * Assistant's rows with `stretch`, so each fills them.
 */
const inRows = (rows: number, cards: FrameSpec['cards']): FrameSpec['cards'] =>
  cards.map((card) => ({ ...card, stretch: true, grid_options: { rows } }));

const NORDPOOL = cardsOf(chart, 'Chart · Nordpool')[0]!;
const THERMOSTAT: LovelaceCardConfig = {
  type: 'custom:fluvy-thermostat-card',
  entity: 'climate.living',
};
const CAMERA = cardsOf(devicesSecurity, 'Camera')[0]!;
/** The mockup's four cameras two a row, by their own names (the driveway, the garden, the terrace, the garage). */
const CAMERAS: LovelaceCardConfig = {
  type: 'custom:fluvy-cameras-card',
  cameras: [
    { entity: 'camera.cm_driveway', icon: 'mdi:fence' },
    { entity: 'camera.cm_garden', icon: 'mdi:sprout' },
    { entity: 'camera.cm_terrace', icon: 'mdi:umbrella-outline' },
    { entity: 'camera.cm_garage', icon: 'mdi:garage' },
  ],
  columns: 2,
};
const PAGE = cardsOf(web, 'Plate · 16:9')[0]!;
/** The kitchen's list of seven, as the gallery shows it. */
const KITCHEN = cardsOf(lists, 'Entities')[0]!;
/** Two of the household on Home Assistant's map: Emma at home, Oliver out. */
const MAP: LovelaceCardConfig = {
  type: 'custom:fluvy-map-card',
  variant: 'map',
  entities: ['person.sr_emma', 'person.sr_oliver'],
};

// Home Assistant's map of these two is drawn here: any other map is not made, as without its card helpers
drawMaps('person.sr_emma', 'person.sr_oliver');

const measured = (unit: string, device: string, name: string) => ({
  friendly_name: name,
  unit_of_measurement: unit,
  device_class: device,
  state_class: 'measurement',
});

const totalled = (name: string) => ({
  friendly_name: name,
  unit_of_measurement: 'kWh',
  device_class: 'energy',
  state_class: 'total_increasing',
});

const STATES: readonly StateSeed[] = [
  ['sensor.sr_voltage_in', '237', measured('V', 'voltage', 'Incoming voltage')],
  ['sensor.sr_voltage_house', '213', measured('V', 'voltage', 'House voltage')],
  ['sensor.sr_grid_power', '0.5', measured('kW', 'power', 'Grid power')],
  ['sensor.sr_imported_today', '4.1', totalled('Imported today')],
  ['sensor.sr_used_today', '6.8', totalled('Used today')],
  ['sensor.sr_house_power', '0.2', measured('kW', 'power', 'House power')],
  ['person.sr_emma', 'home', { friendly_name: 'Emma', latitude: 51.5072, longitude: -0.1276 }],
  [
    'person.sr_oliver',
    'not_home',
    { friendly_name: 'Oliver', latitude: 51.5155, longitude: -0.0922 },
  ],
];

export const sheet: SheetSpec = {
  states: STATES,
  on: [chart, climate, devicesSecurity, cameras, ambient, home, lists, rooms, web],
  frames: [
    {
      title: 'Stretch · the reporter’s row',
      section: true,
      columns: 24,
      width: 960,
      dashboard: false,
      measure: false,
      cards: stretched(REPORTER),
    },
    {
      title: 'Stretch · off, as in 1.26',
      section: true,
      columns: 24,
      width: 960,
      dashboard: false,
      measure: false,
      cards: REPORTER,
    },
    {
      title: 'Stretch · the flow and its figures beside a thermostat',
      section: true,
      columns: 24,
      width: 960,
      dashboard: false,
      measure: false,
      cards: stretched([
        { ...THERMOSTAT, cols: 12 },
        { ...FIGURED, cols: 12 },
      ]),
    },
    {
      title: 'Stretch · each card composes its room',
      section: true,
      columns: 24,
      width: 960,
      dashboard: false,
      measure: false,
      cards: stretched([
        { ...THERMOSTAT, cols: 8 },
        { type: 'custom:fluvy-tile-card', entity: 'light.ceiling', cols: 4 },
        { ...voltage('sensor.sr_voltage_in', 'Incoming'), cols: 6 },
        { type: 'custom:fluvy-clock-card', cols: 6 },
      ]),
    },
    {
      title: 'Stretch · a room’s photo and a list beside a thermostat',
      section: true,
      columns: 24,
      width: 960,
      dashboard: false,
      measure: false,
      cards: stretched([
        { type: 'custom:fluvy-room-card', area: 'rm_living', cols: 8 },
        { ...THERMOSTAT, cols: 8 },
        { ...KITCHEN, cols: 8 },
      ]),
    },
    {
      title: 'Stretch · a chart and a camera beside a thermostat',
      section: true,
      columns: 24,
      width: 960,
      dashboard: false,
      measure: false,
      cards: [
        { ...THERMOSTAT, cols: 8 },
        { ...NORDPOOL, stretch: true, cols: 8 },
        { ...CAMERA, stretch: true, cols: 8 },
      ],
    },
    {
      title: 'Stretch · the map beside the cameras',
      section: true,
      columns: 24,
      width: 960,
      dashboard: false,
      measure: false,
      cards: [
        { ...MAP, stretch: true, cols: 12 },
        { ...CAMERAS, cols: 12 },
      ],
    },
    {
      title: 'Stretch · the cameras beside a thermostat',
      section: true,
      columns: 24,
      width: 960,
      dashboard: false,
      measure: false,
      cards: [
        { ...CAMERAS, stretch: true, cols: 16 },
        { ...THERMOSTAT, cols: 8 },
      ],
    },
    {
      title: 'Stretch · a tile beside a chart',
      section: true,
      cards: [
        { type: 'custom:fluvy-tile-card', entity: 'light.ceiling', stretch: true, cols: 6 },
        { ...NORDPOOL, variant: 'compact', cols: 6 },
      ],
    },
    {
      title: 'Stretch · the flow and a gauge, half a section each',
      section: true,
      cards: stretched([
        { ...voltage('sensor.sr_voltage_in', 'Incoming'), variant: 'bar', cols: 6 },
        { ...FLOW, cols: 6 },
      ]),
    },
    {
      title: 'Stretch · a chart in eight rows',
      section: true,
      cards: [
        { ...NORDPOOL, stretch: true, grid_options: { rows: 8 } },
        { ...NORDPOOL, grid_options: { rows: 8 } },
      ],
    },
    {
      title: 'Stretch · the map in eight rows',
      section: true,
      cards: [{ ...MAP, stretch: true, grid_options: { rows: 8 } }],
    },
    {
      title: 'Stretch · two cameras in eight rows',
      section: true,
      cards: [
        {
          ...CAMERAS,
          cameras: (CAMERAS['cameras'] as readonly unknown[]).slice(0, 2),
          stretch: true,
          grid_options: { rows: 8 },
        },
      ],
    },
    {
      title: 'Stretch · a web page in seven rows',
      section: true,
      cards: [{ ...PAGE, stretch: true, grid_options: { rows: 7 } }],
    },
    // the height chosen in the editor (the owner's 1.27): a row of cards each in as many of the grid's rows
    {
      title: 'Height · three rows',
      section: true,
      columns: 24,
      width: 960,
      dashboard: false,
      measure: false,
      cards: inRows(3, [
        { ...CEILING, cols: 6 },
        { type: 'custom:fluvy-tile-card', entity: 'cover.blinds', cols: 6 },
        { type: 'custom:fluvy-tile-card', entity: 'switch.desk_plug', cols: 6 },
        { ...FRONT_DOOR, cols: 6 },
      ]),
    },
    {
      title: 'Height · four rows',
      section: true,
      columns: 24,
      width: 960,
      dashboard: false,
      measure: false,
      cards: inRows(4, [
        { ...FLOW, cols: 12 },
        { ...CEILING, cols: 6 },
        { ...FRONT_DOOR, cols: 6 },
      ]),
    },
    {
      title: 'Height · five rows',
      section: true,
      columns: 24,
      width: 960,
      dashboard: false,
      measure: false,
      cards: inRows(5, [
        { ...voltage('sensor.sr_voltage_in', 'Incoming'), cols: 6 },
        { type: 'custom:fluvy-clock-card', cols: 6 },
        { ...WIND, cols: 6 },
        { ...AIR, cols: 6 },
      ]),
    },
    {
      title: 'Height · six rows',
      section: true,
      columns: 24,
      width: 960,
      dashboard: false,
      measure: false,
      cards: inRows(6, [
        { type: 'custom:fluvy-light-card', entity: 'light.ceiling', cols: 8 },
        { ...voltage('sensor.sr_voltage_house', 'In the house'), cols: 8 },
        { type: 'custom:fluvy-clock-card', cols: 8 },
      ]),
    },
    {
      title: 'Height · three and five rows in a phone’s column',
      section: true,
      cards: [
        ...inRows(3, [
          { ...CEILING, cols: 6 },
          { ...FRONT_DOOR, cols: 6 },
        ]),
        ...inRows(5, [
          { ...voltage('sensor.sr_voltage_in', 'Incoming'), cols: 6 },
          { ...voltage('sensor.sr_voltage_house', 'In the house'), cols: 6 },
        ]),
      ],
    },
    {
      title: 'Height · the editor, five rows',
      // the "Edit card" dialog's width; Home Assistant's form, not a card of ours to measure
      width: 560,
      measure: false,
      dashboard: false,
      cards: [
        {
          type: 'custom:pg-editor-card',
          card: {
            ...voltage('sensor.sr_voltage_in', 'Incoming'),
            stretch: true,
            grid_options: { rows: 5 },
          },
        },
      ],
    },
  ],
};
