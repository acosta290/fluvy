import type { LovelaceCardConfig } from '@fluvy/core';
import { FluvyGaugeCard } from '../../../../packages/cards/src/gauge/gauge-card.js';
import '../editor-card.js';
import type { StateSeed } from '../hass.js';
import type { FrameSpec, SheetSpec } from '../scenes.js';

if (!customElements.get('fluvy-gauge-card'))
  customElements.define('fluvy-gauge-card', FluvyGaugeCard);

/**
 * The Gauge card's ring drawn small (1.27, the owner's review of the Stack): the reporter's two voltages with their
 * band's badge alone in their heads, centred over their dials; a humidity, a temperature, a kitchen's power and a
 * person's long label, the word over each figure clear of the ticks or giving way; the read dial, the ring and the
 * signed ring; and out of reach. Half a section each, so the measurer draws them at 152 and 172 (the small dial), and
 * at 211 and 266 a card each.
 */

const GAUGE = 'custom:fluvy-gauge-card';

const measured = (name: string, unit: string, device_class: string): Record<string, unknown> => ({
  friendly_name: name,
  unit_of_measurement: unit,
  device_class,
  state_class: 'measurement',
});

const STATES: readonly StateSeed[] = [
  ['sensor.gs_voltage_in', '234', measured('Incoming', 'V', 'voltage')],
  ['sensor.gs_voltage_house', '221', measured('In the house', 'V', 'voltage')],
  ['sensor.gs_humidity', '48', measured('Bathroom', '%', 'humidity')],
  ['sensor.gs_temperature', '21.4', measured('Living room', '°C', 'temperature')],
  ['sensor.gs_power', '1840', measured('Kitchen', 'W', 'power')],
  ['sensor.gs_grid', '-1.8', measured('Grid', 'kW', 'power')],
  ['sensor.gs_voltage_garage', 'unavailable', measured('Garage', 'V', 'voltage')],
];

/** The supply's bands, the reporter's: normal in the line's ten percent, in the dial's own colour; amber outside it. */
const bands = (color: string): LovelaceCardConfig['thresholds'] => [
  { value: 207, below: true, tone: 'warning', label: 'Low' },
  { value: 207, color, label: 'Normal' },
  { value: 244, tone: 'warning', label: 'High' },
];

/** The reporter's voltage, as the Stack's example holds it: its ring and its band's badge alone, no row. */
const voltage = (entity: string, label: string, color: string): LovelaceCardConfig => ({
  type: GAUGE,
  entity,
  label,
  min: 180,
  max: 260,
  show_stats: false,
  show_icon: 'never',
  name_lines: 0,
  thresholds: bands(color),
});

/** Cards half a section each. */
const half = (cards: readonly LovelaceCardConfig[]): FrameSpec['cards'] =>
  cards.map((card) => ({ ...card, cols: 6 }));

/** Sensors of four kinds: the words of their class over the figure, and a label of a person's own. */
const HUMIDITY: LovelaceCardConfig = {
  type: GAUGE,
  entity: 'sensor.gs_humidity',
  show_stats: false,
};
const KINDS: readonly LovelaceCardConfig[] = [
  HUMIDITY,
  { type: GAUGE, entity: 'sensor.gs_temperature', min: -10, max: 40, show_stats: false },
  { type: GAUGE, entity: 'sensor.gs_power', max: 3000, show_stats: false },
  {
    type: GAUGE,
    entity: 'sensor.gs_voltage_in',
    label: 'Incoming supply',
    min: 180,
    max: 260,
    show_stats: false,
  },
];
const SUPPLY = KINDS[3]!;

/** The grid's signed ring, and the same with its badge alone. */
const SIGNED: LovelaceCardConfig = {
  type: GAUGE,
  entity: 'sensor.gs_grid',
  variant: 'signed',
  max: 5,
  show_stats: false,
};

export const sheet: SheetSpec = {
  states: STATES,
  history: {
    'sensor.gs_power': [420, 380, 900, 1840, 2600, 1200],
    'sensor.gs_grid': [-0.4, 0.6, 2.1, -1.8, -2.6, 1.2],
  },
  frames: [
    // the badge belongs to its dial: centred over it, wherever the card stands
    {
      title: 'Gauge · its badge alone, half a section',
      cards: half([
        voltage('sensor.gs_voltage_in', 'Incoming', 'orange'),
        voltage('sensor.gs_voltage_house', 'House', 'blue'),
      ]),
    },
    {
      title: 'Gauge · its badge alone, a section',
      cards: [voltage('sensor.gs_voltage_in', 'Incoming', 'orange')],
    },
    // the word over the figure 8 clear of the ticks: the figure steps down, a class's word leaves, a name is cut
    { title: 'Gauge · the word over the figure, half a section', cards: half(KINDS) },
    {
      title: 'Gauge · the read dial, the ring and the signed ring, half a section',
      cards: half([
        { ...HUMIDITY, gauge: 'dial' },
        { ...SUPPLY, gauge: 'dial' },
        { ...HUMIDITY, gauge: 'ring' },
        { ...SUPPLY, gauge: 'ring' },
        SIGNED,
        { ...SIGNED, label: 'Net', show_icon: 'never', name_lines: 0 },
      ]),
    },
    {
      title: 'Gauge · out of reach, half a section',
      cards: half([
        voltage('sensor.gs_voltage_garage', 'Garage', 'orange'),
        { ...SUPPLY, entity: 'sensor.gs_voltage_garage' },
      ]),
    },
    // the editor (1.27): its sensor and its style, then its head, its scale, its look
    {
      title: 'The editor · a gauge, in its sections',
      // the "Edit card" dialog's width; Home Assistant's form, not a card of ours to measure
      width: 560,
      measure: false,
      cards: [{ type: 'custom:pg-editor-card', card: SUPPLY }],
    },
  ],
};
