import { FluvyEnergyBalanceCard } from '../../../../packages/cards/src/balance/balance-card.js';
import { FluvyChartCard } from '../../../../packages/cards/src/chart/chart-card.js';
import { FluvyEnergyDevicesCard } from '../../../../packages/cards/src/energy-devices/energy-devices-card.js';
import { FluvyEnergyFlowCard } from '../../../../packages/cards/src/energy-flow/energy-flow-card.js';
import { FluvyEnergyUsageCard } from '../../../../packages/cards/src/energy-usage/energy-usage-card.js';
import { FluvyGaugeCard } from '../../../../packages/cards/src/gauge/gauge-card.js';
import { FluvyEnergySankeyCard } from '../../../../packages/cards/src/sankey/sankey-card.js';
import { FluvyEnergyScoreCard } from '../../../../packages/cards/src/score/score-card.js';
import '../editor-card.js';
import type { StateSeed } from '../hass.js';
import { house } from '../houses.js';
import { NOW } from '../now.js';
import type { SheetSpec } from '../scenes.js';

for (const [tag, element] of [
  ['fluvy-energy-flow-card', FluvyEnergyFlowCard],
  ['fluvy-energy-devices-card', FluvyEnergyDevicesCard],
  ['fluvy-chart-card', FluvyChartCard],
  ['fluvy-gauge-card', FluvyGaugeCard],
  ['fluvy-energy-balance-card', FluvyEnergyBalanceCard],
  ['fluvy-energy-score-card', FluvyEnergyScoreCard],
  ['fluvy-energy-sankey-card', FluvyEnergySankeyCard],
  ['fluvy-energy-usage-card', FluvyEnergyUsageCard],
] as const)
  if (!customElements.get(tag)) customElements.define(tag, element);

/*
 * A day, a week and a month of energy (1.28), on the sheets' Thursday evening: a house whose Energy dashboard meters
 * the grid, the roof and a battery, and lists its devices (a wallbox counting its day, smart plugs counting for ever,
 * a kitchen circuit with its oven and dishwasher inside it). #330: the flow over a day, a week, draws its consumers,
 * each by its meter (the wallbox's own, the heat pump's dashboard device's, the dryer's `energy`), and live the
 * wallbox's meter reads its device's power. #324: the plugs over a day, never their lifetime states; with their
 * chips; the automatic dashboard's card, by the dashboard's names and nested; the dashboard's devices live. #305: the
 * house's electricity by the month and the car's by the week, read by their months and weeks. #309: a day's rain as
 * the tank, in millimetres and in inches.
 */

const ISO = NOW.toISOString();
const DAY = 86_400_000;

type Attributes = Record<string, unknown>;
const power = (name: string, unit: 'W' | 'kW' = 'W'): Attributes => ({
  friendly_name: name,
  unit_of_measurement: unit,
  device_class: 'power',
  state_class: 'measurement',
});
const meter = (name: string): Attributes => ({
  friendly_name: name,
  unit_of_measurement: 'kWh',
  device_class: 'energy',
  state_class: 'total_increasing',
});
const rain = (name: string, unit: 'mm' | 'in'): Attributes => ({
  friendly_name: name,
  unit_of_measurement: unit,
  device_class: 'precipitation',
  state_class: 'total_increasing',
});

/**
 * Today so far (kWh), and how it fell in its four quarters (night, morning, afternoon, evening): 6.2 in from the grid,
 * 1.4 back out, 14.8 off the roof, the battery 3.0 in and 2.6 out, so the house used 19.2; the wallbox 8.4 of it, the
 * heat pump 4.1, the dryer 1.2; the kitchen 2.4 (its oven 0.7, its dishwasher 1.2), the living room 0.19, the freezer
 * 0.85 (#324's plugs).
 */
const TODAY: Readonly<Record<string, readonly [number, readonly number[]]>> = {
  'sensor.ep_grid_in': [6.2, [0.42, 0.08, 0, 0.5]],
  'sensor.ep_grid_out': [1.4, [0, 0.35, 0.65, 0]],
  'sensor.ep_solar': [14.8, [0, 0.38, 0.58, 0.04]],
  'sensor.ep_battery_out': [2.6, [0.35, 0, 0, 0.65]],
  'sensor.ep_battery_in': [3.0, [0, 0.45, 0.55, 0]],
  'sensor.ep_zappi_energy_today': [8.4, [0.25, 0, 0, 0.75]],
  'sensor.ep_heat_pump_energy': [4.1, [0.3, 0.2, 0.2, 0.3]],
  'sensor.ep_dryer_energy': [1.2, [0, 0.6, 0.4, 0]],
  'sensor.ep_kitchen_energy': [2.4, [0.05, 0.25, 0.2, 0.5]],
  'sensor.ep_oven_energy': [0.7, [0, 0.3, 0, 0.7]],
  'sensor.ep_dishwasher_energy': [1.2, [0, 0, 0.3, 0.7]],
  'sensor.ep_living_room_energy': [0.19, [0.1, 0.1, 0.2, 0.6]],
  'sensor.ep_freezer_energy': [0.85, [0.25, 0.25, 0.25, 0.25]],
  // what the grid cost (€0.30 a kWh) and what feeding it paid (€0.08)
  'sensor.ep_grid_cost': [1.86, [0.42, 0.08, 0, 0.5]],
  'sensor.ep_grid_compensation': [0.11, [0, 0.35, 0.65, 0]],
};

/** A pseudo-random fraction, the same on every page. */
const jitter = (n: number): number => (((Math.sin(n * 12.9898) * 43758.5453) % 1) + 1) % 1;

/**
 * A meter's whole day `k` days before today (kWh): its share of today's, a day longer than the evening so far, each
 * day its own, the grid's more in the winter and the roof's less; the car charged two days in three, more or less.
 */
const dayOf = (id: string, k: number): number => {
  const [today] = TODAY[id] ?? [0];
  if (k === 0) return today;
  const seed = jitter(k * 7 + id.length);
  if (id === 'sensor.ep_zappi_energy_today') return seed > 0.35 ? 4 + 10 * seed : 0;
  // 1 in mid-January, −1 in mid-July, about 0 in September
  const winter = Math.cos(((new Date(midnight(k)).getMonth() + 0.5) / 12) * 2 * Math.PI);
  const season =
    id === 'sensor.ep_grid_in'
      ? 1 + 0.45 * winter
      : id === 'sensor.ep_solar'
        ? 1 - 0.5 * winter
        : 1;
  return today * (0.85 + 0.5 * seed) * season;
};

/** Midnight `k` days before the sheets' Thursday, on the page's clock. */
const midnight = (k: number): number =>
  new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() - k).getTime();

/** Where the bucket of `period` that holds `t` starts and ends (Home Assistant's weeks start on Monday). */
const bucketOf = (t: number, period: string): readonly [number, number] => {
  const d = new Date(t);
  const [y, m, day] = [d.getFullYear(), d.getMonth(), d.getDate()];
  if (period === 'week') {
    const monday = day - ((d.getDay() + 6) % 7);
    return [new Date(y, m, monday).getTime(), new Date(y, m, monday + 7).getTime()];
  }
  if (period === 'month') return [new Date(y, m, 1).getTime(), new Date(y, m + 1, 1).getTime()];
  return [new Date(y, m, day).getTime(), new Date(y, m, day + 1).getTime()];
};

const round = (v: number): number => Math.round(v * 1000) / 1000;

/**
 * What the recorder keeps of the house's meters: today in its four quarters (what a day's diagram reads by the hour),
 * else every day to today, added up by the day, the week or the month asked.
 */
function statistics(message: Record<string, unknown>): unknown {
  const ids = ((message['statistic_ids'] as readonly string[] | undefined) ?? []).filter(
    (id) => id in TODAY,
  );
  if (!ids.length) return undefined;
  const period = String(message['period'] ?? 'hour');
  const from = Date.parse(String(message['start_time']));
  const to = Date.parse(String(message['end_time'] ?? ISO));
  const rows = (id: string): { start: number; end: number; change: number }[] => {
    if (period === 'hour' || period === '5minute') {
      const [today, quarters] = TODAY[id] ?? [0, []];
      return quarters.map((share, q) => ({
        start: midnight(0) + q * DAY * 0.25,
        end: midnight(0) + (q + 1) * DAY * 0.25,
        change: round(today * share),
      }));
    }
    const buckets = new Map<number, number>();
    const first = bucketOf(from, period)[0];
    for (let k = 400; k >= 0; k--) {
      const t = midnight(k);
      if (t < first || t >= to) continue;
      const [start] = bucketOf(t, period);
      buckets.set(start, (buckets.get(start) ?? 0) + dayOf(id, k));
    }
    return [...buckets].map(([start, change]) => ({
      start,
      end: bucketOf(start, period)[1],
      change: round(change),
    }));
  };
  return Object.fromEntries(ids.map((id) => [id, rows(id)]));
}

/** The Energy dashboard: the grid, the roof and the battery with their meters and power, and its devices. */
const PREFS = {
  energy_sources: [
    {
      type: 'grid',
      stat_energy_from: 'sensor.ep_grid_in',
      stat_energy_to: 'sensor.ep_grid_out',
      stat_cost: 'sensor.ep_grid_cost',
      stat_compensation: 'sensor.ep_grid_compensation',
      power_config: { stat_rate: 'sensor.ep_grid_power' },
    },
    { type: 'solar', stat_energy_from: 'sensor.ep_solar', stat_rate: 'sensor.ep_solar_power' },
    {
      type: 'battery',
      stat_energy_from: 'sensor.ep_battery_out',
      stat_energy_to: 'sensor.ep_battery_in',
      power_config: { stat_rate: 'sensor.ep_battery_power' },
      stat_soc: 'sensor.ep_battery_level',
      capacity: 10,
    },
  ],
  device_consumption: [
    {
      stat_consumption: 'sensor.ep_zappi_energy_today',
      name: 'Wallbox',
      stat_rate: 'sensor.ep_zappi_power',
    },
    {
      stat_consumption: 'sensor.ep_heat_pump_energy',
      name: 'Heat pump',
      stat_rate: 'sensor.ep_heat_pump_power',
    },
    {
      stat_consumption: 'sensor.ep_kitchen_energy',
      name: 'Kitchen',
      stat_rate: 'sensor.ep_kitchen_power',
    },
    {
      stat_consumption: 'sensor.ep_oven_energy',
      name: 'Oven',
      included_in_stat: 'sensor.ep_kitchen_energy',
    },
    {
      stat_consumption: 'sensor.ep_dishwasher_energy',
      name: 'Dishwasher',
      included_in_stat: 'sensor.ep_kitchen_energy',
      stat_rate: 'sensor.ep_dishwasher_power',
    },
    {
      stat_consumption: 'sensor.ep_living_room_energy',
      name: 'Living room',
      stat_rate: 'sensor.ep_living_room_power',
    },
    {
      stat_consumption: 'sensor.ep_freezer_energy',
      name: 'Freezer',
      stat_rate: 'sensor.ep_freezer_power',
    },
  ],
};

/** The frames' house: the Energy dashboard above and its statistics, on a connection of its own. */
const ENERGY = house({
  'energy/get_prefs': () => PREFS,
  'recorder/statistics_during_period': statistics,
});

/** The wallbox (its meter counts its day), the heat pump (by its power: the dashboard knows its meter) and the dryer. */
const CONSUMERS = [
  { entity: 'sensor.ep_zappi_energy_today', name: 'Wallbox', icon: 'car' },
  { entity: 'sensor.ep_heat_pump_power', name: 'Heat pump', icon: 'heater' },
  {
    entity: 'sensor.ep_dryer_power',
    name: 'Tumble dryer',
    icon: 'plug',
    energy: 'sensor.ep_dryer_energy',
  },
];

/** The other cards with a period's chips: what came in and went out, the score, where it went, the week's use. */
const PERIOD_CARDS = [
  { type: 'custom:fluvy-energy-balance-card', period: 'week', _now: ISO },
  { type: 'custom:fluvy-energy-score-card', period: 'month', _now: ISO },
  {
    type: 'custom:fluvy-energy-sankey-card',
    period: 'day',
    devices: [
      { entity: 'sensor.ep_zappi_energy_today', name: 'Wallbox' },
      { entity: 'sensor.ep_heat_pump_energy', name: 'Heat pump' },
      { entity: 'sensor.ep_kitchen_energy', name: 'Kitchen' },
    ],
    _now: ISO,
  },
  { type: 'custom:fluvy-energy-usage-card', period: 'week', _now: ISO },
];

const FLOW = 'custom:fluvy-energy-flow-card';
const DEVICES = 'custom:fluvy-energy-devices-card';

/** #324's three plugs, each counting for ever. */
const PLUGS = [
  { entity: 'sensor.ep_dishwasher_energy', name: 'Dishwasher', icon: 'plug' },
  { entity: 'sensor.ep_living_room_energy', name: 'Living room', icon: 'plug' },
  { entity: 'sensor.ep_freezer_energy', name: 'Freezer', icon: 'plug' },
];

/** The house's electricity, and the car's, from the recorder's statistics by `period`, as columns. */
const columns = (entity: string, name: string, period: 'week' | 'month', span: string) => ({
  type: 'custom:fluvy-chart-card',
  title: name,
  span,
  series: [{ entity, source: 'statistics', stat: 'change', period, kind: 'columns', name }],
  _now: ISO,
});

const STATES: readonly StateSeed[] = [
  /* now: the sun down, the grid and the battery carrying the house, the car on its wallbox */
  ['sensor.ep_solar_power', '0', power('Solar power')],
  ['sensor.ep_grid_power', '8.9', power('Grid power', 'kW')],
  ['sensor.ep_battery_power', '1.1', power('Battery power', 'kW')],
  [
    'sensor.ep_battery_level',
    '41',
    { friendly_name: 'Battery', unit_of_measurement: '%', device_class: 'battery' },
  ],
  ['sensor.ep_zappi_power', '7.2', power('Zappi power', 'kW')],
  ['sensor.ep_heat_pump_power', '900', power('Heat pump power')],
  ['sensor.ep_dryer_power', '0', power('Tumble dryer power')],
  ['sensor.ep_kitchen_power', '2.1', power('Kitchen circuit power', 'kW')],
  ['sensor.ep_dishwasher_power', '1.9', power('Dishwasher plug power', 'kW')],
  ['sensor.ep_living_room_power', '120', power('Living room plug power')],
  ['sensor.ep_freezer_power', '82', power('Freezer plug power')],

  /* the meters: the grid's, the roof's and the battery's for ever, the wallbox its day (the issue's Zappi) */
  ['sensor.ep_grid_in', '8123.4', meter('Grid import')],
  ['sensor.ep_grid_out', '1320.8', meter('Grid export')],
  ['sensor.ep_solar', '14022.1', meter('Solar production')],
  ['sensor.ep_battery_out', '2210.5', meter('Battery out')],
  ['sensor.ep_battery_in', '2480.2', meter('Battery in')],
  [
    'sensor.ep_grid_cost',
    '2436.9',
    {
      friendly_name: 'Grid cost',
      unit_of_measurement: 'EUR',
      device_class: 'monetary',
      state_class: 'total',
    },
  ],
  [
    'sensor.ep_grid_compensation',
    '105.7',
    {
      friendly_name: 'Grid compensation',
      unit_of_measurement: 'EUR',
      device_class: 'monetary',
      state_class: 'total',
    },
  ],
  ['sensor.ep_zappi_energy_today', '8.4', meter('Zappi energy used today')],
  ['sensor.ep_heat_pump_energy', '4211.9', meter('Heat pump energy')],
  ['sensor.ep_dryer_energy', '612.4', meter('Tumble dryer energy')],
  ['sensor.ep_kitchen_energy', '1802.6', meter('Kitchen circuit energy')],
  ['sensor.ep_oven_energy', '640.3', meter('Oven energy')],
  ['sensor.ep_dishwasher_energy', '2574.0', meter('Dishwasher plug energy')],
  ['sensor.ep_living_room_energy', '344.0', meter('Living room plug energy')],
  ['sensor.ep_freezer_energy', '128.0', meter('Freezer plug energy')],

  /* a day's rain, in a garden gauge's millimetres and a porch's inches (#309) */
  ['sensor.ep_rain_today', '12.4', rain('Rain today', 'mm')],
  ['sensor.ep_rain_today_in', '0.49', rain('Rain today', 'in')],
];

export const sheet: SheetSpec = {
  states: STATES,
  // the day's rain as it fell: a dry morning, the afternoon's showers
  history: {
    'sensor.ep_rain_today': [0, 0, 0, 0, 0.4, 1.8, 3.6, 6.2, 8.9, 10.8, 12.0, 12.4],
    'sensor.ep_rain_today_in': [0, 0, 0, 0, 0.02, 0.07, 0.14, 0.24, 0.35, 0.43, 0.47, 0.49],
  },
  frames: [
    // #330: the day's flow draws where it went, each consumer by its meter, the rest of the house what they leave
    {
      title: 'Today, where it went',
      hass: ENERGY,
      cards: [
        {
          type: FLOW,
          title: 'Today',
          period: 'day',
          badge: 'self_powered',
          consumers: CONSUMERS,
          _now: ISO,
        },
      ],
    },
    {
      title: 'Today, where it went · a desktop column',
      width: 736,
      hass: ENERGY,
      cards: [
        {
          type: FLOW,
          title: 'Today',
          period: 'day',
          badge: 'self_powered',
          consumers: CONSUMERS,
          _now: ISO,
        },
      ],
    },
    {
      title: 'This week, its chips',
      hass: ENERGY,
      cards: [{ type: FLOW, title: 'Energy', period: 'week', consumers: CONSUMERS, _now: ISO }],
    },
    {
      title: 'Now: the wallbox by its meter',
      hass: ENERGY,
      cards: [{ type: FLOW, consumers: CONSUMERS.slice(0, 2), _now: ISO }],
    },
    // half a section: the rows the cards declare, their chips on one line that scrolls where they do not hold it
    {
      title: 'Today, where it went · half a column',
      hass: ENERGY,
      heights: [152, 172, 211, 266],
      cards: [
        {
          type: FLOW,
          title: 'Today',
          period: 'day',
          consumers: CONSUMERS.slice(0, 1),
          cols: 6,
          _now: ISO,
        },
        {
          type: FLOW,
          title: 'Week',
          period: 'week',
          show_period: false,
          consumers: CONSUMERS.slice(1),
          cols: 6,
          _now: ISO,
        },
      ],
    },

    // #324: plugs that count for ever read their day, never their states
    {
      title: 'Plugs that count for ever, today',
      hass: ENERGY,
      cards: [{ type: DEVICES, title: 'Plugs', period: 'day', rows: PLUGS, _now: ISO }],
    },
    {
      title: 'The same plugs, live (as before)',
      hass: ENERGY,
      cards: [{ type: DEVICES, title: 'Plugs', rows: PLUGS, _now: ISO }],
    },
    {
      title: 'The plugs’ week, its chips',
      hass: ENERGY,
      cards: [
        {
          type: DEVICES,
          title: 'Plugs',
          period: 'week',
          show_period: true,
          rows: PLUGS,
          _now: ISO,
        },
      ],
    },
    // what the automatic dashboards write: the dashboard's names, nested as it nests them, over today
    {
      title: 'The automatic dashboard’s devices',
      hass: ENERGY,
      cards: [
        {
          type: DEVICES,
          title: 'Appliances',
          period: 'day',
          rows: [
            { entity: 'sensor.ep_zappi_energy_today', name: 'Wallbox' },
            { entity: 'sensor.ep_heat_pump_energy', name: 'Heat pump' },
            { entity: 'sensor.ep_kitchen_energy', name: 'Kitchen' },
            { entity: 'sensor.ep_oven_energy', name: 'Oven', parent: 'sensor.ep_kitchen_energy' },
            {
              entity: 'sensor.ep_dishwasher_energy',
              name: 'Dishwasher',
              parent: 'sensor.ep_kitchen_energy',
            },
            { entity: 'sensor.ep_living_room_energy', name: 'Living room' },
            { entity: 'sensor.ep_freezer_energy', name: 'Freezer' },
          ],
          _now: ISO,
        },
      ],
    },
    {
      title: 'The Energy dashboard’s devices, now',
      hass: ENERGY,
      cards: [{ type: DEVICES, title: 'Devices', period: 'live', _now: ISO }],
    },
    {
      title: 'The Energy dashboard’s devices, this month',
      hass: ENERGY,
      cards: [{ type: DEVICES, period: 'month', show_period: true, _now: ISO }],
    },
    {
      title: 'Plugs · half a column',
      hass: ENERGY,
      heights: [152, 172, 211, 266],
      cards: [
        { type: DEVICES, title: 'Plugs', period: 'day', rows: PLUGS, cols: 6, _now: ISO },
        {
          type: DEVICES,
          title: 'Week',
          period: 'week',
          show_period: true,
          rows: PLUGS.slice(0, 2),
          cols: 6,
          _now: ISO,
        },
      ],
    },
    // the period cards, a full column and half a section wide: their chips, legends, rings and rows of readouts keep
    // the rows a full column lays them in, on lines that scroll where they do not hold them, so every card stands as
    // tall as it declares at every width
    {
      title: 'Period cards · a full column',
      hass: ENERGY,
      cards: PERIOD_CARDS,
    },
    {
      title: 'Period cards · half a column',
      hass: ENERGY,
      heights: [152, 172, 211, 266],
      cards: PERIOD_CARDS.map((card) => ({ ...card, cols: 6 })),
    },
    // #305: a month by its month and year, a week by its days, the one running by its word
    {
      title: 'Electricity by the month',
      hass: ENERGY,
      cards: [columns('sensor.ep_grid_in', 'Grid import', 'month', '365d')],
    },
    {
      title: 'The car by the week',
      hass: ENERGY,
      cards: [columns('sensor.ep_zappi_energy_today', 'Wallbox', 'week', '84d')],
    },

    // #309: a day's rain fills the tank to its max
    {
      title: 'Rain today, as a tank',
      cards: [
        {
          type: 'custom:fluvy-gauge-card',
          entity: 'sensor.ep_rain_today',
          name: 'Garden',
          icon: 'rain',
          gauge: 'tank',
          max: 50,
          cols: 6,
        },
        {
          type: 'custom:fluvy-gauge-card',
          entity: 'sensor.ep_rain_today_in',
          name: 'Porch',
          icon: 'rain',
          gauge: 'tank',
          max: 2,
          cols: 6,
        },
      ],
    },
  ],
};
