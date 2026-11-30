import { FluvyChartCard } from '../../../../packages/cards/src/chart/chart-card.js';
import type { StateSeed } from '../hass.js';
import { NOW } from '../now.js';
import type { SheetSpec } from '../scenes.js';

if (!customElements.get('fluvy-chart-card'))
  customElements.define('fluvy-chart-card', FluvyChartCard);

/*
 * A Chart card's series of states (#228), on the sheets' evening (Thursday 17 September 2026, 21:47): the hall tablet's
 * battery over the day with its charger's smart plug as a strip under it (the plug turns on at 20 % and off at 80 %,
 * and dropped off the network for forty minutes before dawn: striped, never "off"); the heat pump's power with its
 * mode as words, each in a colour of its own and its standby the strip's own fill; the kitchen's temperature with the
 * back door under it; the washer and the porch light as strips alone, and the front door alone, a tile too; a boiler's
 * call for heat as a template sensor's 0 and 100, read as their mean and as their highest (`stat: max`); and a sensor
 * that went unavailable for four hours, drawn as a gap in a line and in columns; and #268, the living room's
 * temperature with its lowest and highest in figures, its radiators' heating as a strip under it; and #298, four
 * bathrooms' humidity with their fans, each on a scale of its own and then on one (`y_min`, `y_max`). The recorder
 * answers from the sheets' moment alone, so a frame is the same at every width and in either theme.
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const NOW_ISO = NOW.toISOString();
/** Thursday's midnight: the times below are its clock's (negative: Wednesday's). */
const TODAY = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate()).getTime();
const at = (hour: number, minute = 0): number => TODAY + hour * HOUR + minute * MINUTE;

const BATTERY = 'sensor.chs_tablet_battery';
const CHARGER = 'switch.chs_tablet_charger';
const PUMP_POWER = 'sensor.chs_heat_pump_power';
const PUMP_MODE = 'sensor.chs_heat_pump_mode';
const KITCHEN = 'sensor.chs_kitchen_temperature';
const BACK_DOOR = 'binary_sensor.chs_back_door';
const FRONT_DOOR = 'binary_sensor.chs_front_door';
const WASHER = 'sensor.chs_washer';
const PORCH = 'light.chs_porch';
const BOILER = 'sensor.chs_boiler_call';
const BEDROOM = 'sensor.chs_bedroom_temperature';
const DEHUMIDIFIER = 'sensor.chs_dehumidifier_power';
const GARAGE_PLUG = 'switch.chs_garage_plug';
const LIVING = 'sensor.chs_living_temperature';
const LIVING_HEATING = 'binary_sensor.chs_living_heating';
const BATHS = [
  ['sensor.chs_main_bath_humidity', 'switch.chs_main_bath_fan', 'Main bathroom'],
  ['sensor.chs_en_suite_humidity', 'switch.chs_en_suite_fan', 'En suite'],
  ['sensor.chs_family_bath_humidity', 'switch.chs_family_bath_fan', 'Family bathroom'],
  ['sensor.chs_cloakroom_humidity', 'switch.chs_cloakroom_fan', 'Cloakroom'],
] as const;

/** A pseudo-random fraction of an index, the same on every page. */
const noise = (i: number): number => (((Math.sin(i * 12.9898) * 43758.5453) % 1) + 1) % 1;

/** A thing's changes of state: from each moment, its state until the next. */
type Changes = ReadonlyArray<readonly [number, string]>;

/** The state in force at `t`. */
const stateAt = (changes: Changes, t: number): string => {
  let state = changes[0]?.[1] ?? 'unknown';
  for (const [from, said] of changes) if (from <= t) state = said;
  return state;
};

/* ---------- the hall tablet and its charger ---------- */

/**
 * The tablet's battery from Tuesday's 21:00, every five minutes, and its charger's plug: a wall tablet's screen takes
 * six points an hour, the charger gives twenty-five; an automation turns the plug on at 20 % and off at 80 %. The plug
 * dropped off the network from 05:10 to 05:50 (the tablet ran on, the charger was off).
 */
const tablet = (() => {
  const levels: Array<readonly [number, number]> = [];
  const plug: Array<[number, string]> = [];
  const lost = [at(5, 10), at(5, 50)] as const;
  let level = 63;
  let on = false;
  plug.push([at(-25), 'off']);
  for (let t = at(-25); t <= NOW.getTime(); t += 5 * MINUTE) {
    level += on ? 25 / 12 : -(5.4 + 1.2 * noise(t / HOUR)) / 12;
    if (!on && level <= 20) {
      on = true;
      plug.push([t, 'on']);
    } else if (on && level >= 80) {
      on = false;
      plug.push([t, 'off']);
    }
    levels.push([t, Math.round(level)]);
  }
  plug.push([lost[0], 'unavailable'], [lost[1], stateAt(plug, lost[1])]);
  plug.sort((a, b) => a[0] - b[0]);
  return { levels, plug: plug as Changes };
})();

/* ---------- the heat pump ---------- */

/** The heat pump's mode through the day: standby at night, heating the morning and the evening, hot water and defrosts. */
const PUMP: Changes = [
  [at(-25), 'standby'],
  [at(-5, 30), 'heating'],
  [at(-3, 0), 'standby'],
  [at(5, 20), 'heating'],
  [at(6, 0), 'hot_water'],
  [at(6, 40), 'heating'],
  [at(7, 12), 'defrost'],
  [at(7, 21), 'heating'],
  [at(9, 15), 'standby'],
  [at(15, 50), 'heating'],
  [at(18, 22), 'defrost'],
  [at(18, 30), 'heating'],
  [at(19, 5), 'hot_water'],
  [at(19, 48), 'heating'],
  [at(21, 30), 'standby'],
];

/** What the heat pump draws in each mode (W), with a compressor's wobble. */
const PUMP_WATTS: Readonly<Record<string, number>> = {
  standby: 18,
  heating: 1650,
  hot_water: 2350,
  defrost: 420,
};
const pumpPower = (t: number): number => {
  const watts = PUMP_WATTS[stateAt(PUMP, t)] ?? 0;
  return watts < 100 ? watts : Math.round(watts * (0.92 + 0.14 * noise(t / (10 * MINUTE))));
};

/* ---------- the kitchen and its back door ---------- */

/** The back door: the morning's bins, the lunch break, the shopping brought in, the cat let out. */
const BACK: Changes = [
  [at(-25), 'off'],
  [at(-6, 10), 'on'],
  [at(-6, 14), 'off'],
  [at(7, 42), 'on'],
  [at(7, 49), 'off'],
  [at(12, 31), 'on'],
  [at(12, 34), 'off'],
  [at(17, 55), 'on'],
  [at(18, 21), 'off'],
  [at(21, 8), 'on'],
  [at(21, 11), 'off'],
];

/** The kitchen's temperature: the day's swing, the oven at dinner, and a cool draught while the back door is open. */
const kitchen = (t: number): number => {
  const hour = (t - TODAY) / HOUR;
  let cooled = 0;
  BACK.forEach(([from, state], i) => {
    if (state !== 'on' || from > t) return;
    const to = BACK[i + 1]?.[0] ?? t;
    const open = Math.min(t, to) - from;
    cooled +=
      Math.min(2.4, (open / MINUTE) * 0.12) * Math.exp(-Math.max(0, t - to) / (40 * MINUTE));
  });
  const day = 20.4 + 1.3 * Math.sin(((hour - 10) / 24) * 2 * Math.PI);
  const oven = 1.4 * Math.exp(-(((((hour % 24) + 24) % 24) - 19) ** 2) / 1.2);
  return Math.round((day + oven - cooled) * 10) / 10;
};

/* ---------- strips alone ---------- */

/** The washer's programme this morning and this evening, its words as its integration writes them. */
const WASHER_STATES: Changes = [
  [at(-25), 'idle'],
  [at(8, 5), 'washing'],
  [at(9, 0), 'rinsing'],
  [at(9, 25), 'spinning'],
  [at(9, 38), 'idle'],
  [at(18, 40), 'washing'],
  [at(19, 30), 'rinsing'],
  [at(19, 52), 'spinning'],
  [at(20, 4), 'idle'],
];

/** The porch light: on from dusk to its timer, and from dusk again tonight. */
const PORCH_STATES: Changes = [
  [at(-25), 'on'],
  [at(-1, 0), 'off'],
  [at(5, 55), 'on'],
  [at(7, 10), 'off'],
  [at(19, 58), 'on'],
];

/** The front door: out in the morning, the post at noon, home in the evening. */
const FRONT: Changes = [
  [at(-25), 'off'],
  [at(7, 55), 'on'],
  [at(7, 57), 'off'],
  [at(12, 2), 'on'],
  [at(12, 3), 'off'],
  [at(17, 48), 'on'],
  [at(17, 51), 'off'],
  [at(20, 15), 'on'],
  [at(20, 16), 'off'],
];

/* ---------- a 0/100 template sensor (#228, @twodrops) ---------- */

/** The boiler's call for heat as a template sensor writes it: 100 while it calls, 0 while it does not. */
const BOILER_CALLS: Changes = [
  [at(-25), '0'],
  [at(9, 52), '100'],
  [at(10, 31), '0'],
  [at(11, 40), '100'],
  [at(11, 58), '0'],
  [at(13, 14), '100'],
  [at(14, 2), '0'],
  [at(15, 33), '100'],
  [at(15, 41), '0'],
  [at(17, 5), '100'],
  [at(18, 20), '0'],
  [at(19, 26), '100'],
  [at(20, 9), '0'],
  [at(21, 4), '100'],
  [at(21, 22), '0'],
];

/* ---------- a sensor that went away (the gap) ---------- */

/** Off the network from 01:40 to 05:50 (the Zigbee router's update): a gap, never the last reading carried across. */
const AWAY = [at(1, 40), at(5, 50)] as const;
const bedroom = (t: number): number => {
  const hour = (t - TODAY) / HOUR;
  return Math.round((18.9 + 1.6 * Math.sin(((hour - 11) / 24) * 2 * Math.PI)) * 10) / 10;
};
const dehumidifier = (t: number): number => {
  const hour = ((((t - TODAY) / HOUR) % 24) + 24) % 24;
  return hour > 1 && hour < 8 ? Math.round(185 + 30 * noise(t / (15 * MINUTE))) : 2;
};

/** The garage plug: on overnight for the mower's battery, out of reach since 20:40. */
const GARAGE: Changes = [
  [at(-25), 'off'],
  [at(-2, 0), 'on'],
  [at(6, 30), 'off'],
  [at(20, 40), 'unavailable'],
];

/* ---------- the living room and its heating (#268, @ramuwe) ---------- */

/** The living room's radiators: yesterday evening's, this morning's and this evening's heating. */
const HEATING: Changes = [
  [at(-25), 'off'],
  [at(-7, 10), 'on'],
  [at(-3, 20), 'off'],
  [at(6, 15), 'on'],
  [at(7, 40), 'off'],
  [at(17, 30), 'on'],
  [at(21, 25), 'off'],
];

/**
 * The living room's temperature every five minutes: towards 21.8 while the radiators heat, slowly towards the
 * September night's 15 while they do not, the afternoon sun through the window lifting it a little.
 */
const livingRoom = (() => {
  const readings = new Map<number, number>();
  let level = 19.4;
  for (let t = at(-25); t <= NOW.getTime(); t += 5 * MINUTE) {
    const hour = ((((t - TODAY) / HOUR) % 24) + 24) % 24;
    const sun = 0.018 * Math.max(0, Math.sin(((hour - 10) / 7) * Math.PI));
    level += stateAt(HEATING, t) === 'on' ? (21.8 - level) * 0.05 : (15 - level) * 0.0055 + sun;
    readings.set(t, Math.round(level * 10) / 10);
  }
  return (t: number): number => readings.get(t) ?? level;
})();

/* ---------- four bathrooms and their fans (#298, @Carl-Primitive) ---------- */

/** A fan's run: when it starts, how many minutes it runs. */
type Run = readonly [start: number, minutes: number];
/** A shower or a bath: when it starts, how many minutes it runs, the humidity its steam drives the room towards. */
type Shower = readonly [start: number, minutes: number, peak: number];

/**
 * A bathroom's humidity every five minutes and its extractor fan: the room's own level through the day, the steam of
 * each shower driving it up, the fan (on with the shower, on for half an hour after it) clearing it three times as fast
 * as the room would alone. The cloakroom has no shower: its fan runs with its light, and its air barely moves.
 */
const bathroom = (rest: number, showers: readonly Shower[], lit: readonly Run[] = []) => {
  const fan: Array<readonly [number, string]> = [[at(-25), 'off']];
  for (const [start, minutes] of [
    ...showers.map(([from, length]): Run => [from, length + 30]),
    ...lit,
  ])
    fan.push([start, 'on'], [start + minutes * MINUTE, 'off']);
  fan.sort((a, b) => a[0] - b[0]);
  const readings = new Map<number, number>();
  let level = rest;
  for (let t = at(-25); t <= NOW.getTime(); t += 5 * MINUTE) {
    const hour = (t - TODAY) / HOUR;
    const resting = rest + 1.4 * Math.sin(((hour - 15) / 24) * 2 * Math.PI) + 0.8 * noise(t / HOUR);
    const steam = showers.find(([start, minutes]) => t >= start && t < start + minutes * MINUTE);
    level += steam
      ? (steam[2] - level) * 0.6
      : (resting - level) * (stateAt(fan, t) === 'on' ? 0.12 : 0.04);
    readings.set(t, Math.round(level * 10) / 10);
  }
  return { humidity: (t: number): number => readings.get(t) ?? level, fan };
};

const ROOMS = [
  bathroom(61, [
    [at(-2, 10), 30, 82],
    [at(7, 5), 15, 90],
    [at(19, 40), 20, 80],
  ]),
  bathroom(57, [
    [at(-1, 15), 12, 86],
    [at(6, 30), 18, 93],
  ]),
  bathroom(59, [
    [at(7, 40), 12, 85],
    [at(18, 30), 35, 77],
  ]),
  bathroom(
    54,
    [],
    [
      [at(8, 2), 6],
      [at(12, 10), 8],
      [at(19, 5), 5],
    ],
  ),
];

/* ---------- the recorder ---------- */

/** A thing's changes as `history/history_during_period` sends them: its state at the window's start, each change in it. */
const rowsOf = (changes: Changes, start: number, end: number) => {
  const to = Math.min(end, NOW.getTime());
  return [
    { s: stateAt(changes, start), lu: start / 1000 },
    ...changes.filter(([t]) => t > start && t <= to).map(([t, s]) => ({ s, lu: t / 1000 })),
  ];
};

/** A sensor read every `step`, as changes (a reading only where it moved), unavailable where `away` says. */
const readOf = (
  value: (t: number) => number,
  step: number,
  away?: readonly [number, number],
): Changes => {
  const out: Array<[number, string]> = [];
  for (let t = at(-25); t <= NOW.getTime(); t += step) {
    const said = away && t >= away[0] && t < away[1] ? 'unavailable' : String(value(t));
    if (out[out.length - 1]?.[1] !== said) out.push([t, said]);
  }
  return out;
};

const RECORDED: Readonly<Record<string, Changes>> = {
  [BATTERY]: tablet.levels.map(([t, v]) => [t, String(v)] as const),
  [CHARGER]: tablet.plug,
  [PUMP_POWER]: readOf(pumpPower, 2 * MINUTE),
  [PUMP_MODE]: PUMP,
  [KITCHEN]: readOf(kitchen, 2 * MINUTE),
  [BACK_DOOR]: BACK,
  [FRONT_DOOR]: FRONT,
  [WASHER]: WASHER_STATES,
  [PORCH]: PORCH_STATES,
  [BOILER]: BOILER_CALLS,
  [BEDROOM]: readOf(bedroom, 5 * MINUTE, AWAY),
  [DEHUMIDIFIER]: readOf(dehumidifier, 5 * MINUTE, AWAY),
  [GARAGE_PLUG]: GARAGE,
  [LIVING]: readOf(livingRoom, 5 * MINUTE),
  [LIVING_HEATING]: HEATING,
  ...Object.fromEntries(
    BATHS.flatMap(([humidity, fan], i) => {
      const room = ROOMS[i] as (typeof ROOMS)[number];
      return [
        [humidity, readOf(room.humidity, 5 * MINUTE)],
        [fan, room.fan],
      ];
    }),
  ),
};

/** The state now: the last change. */
const now = (id: string): string => stateAt(RECORDED[id] ?? [], NOW.getTime());

const seed = (id: string, name: string, attributes: Record<string, unknown> = {}): StateSeed => [
  id,
  now(id),
  { friendly_name: name, ...attributes },
];

const POWER = { unit_of_measurement: 'W', device_class: 'power', state_class: 'measurement' };
const HUMIDITY = { unit_of_measurement: '%', device_class: 'humidity', state_class: 'measurement' };
const TEMPERATURE = {
  unit_of_measurement: '°C',
  device_class: 'temperature',
  state_class: 'measurement',
};

/** A Chart card frozen on the sheets' moment. */
const card = (extra: Record<string, unknown>) => ({
  type: 'custom:fluvy-chart-card',
  _now: NOW_ISO,
  ...extra,
});

/** The issue's card: the hall tablet's battery over the day, its charger's plug as a strip under it. */
const TABLET = card({
  title: 'Hall tablet',
  icon: 'battery',
  series: [
    { entity: BATTERY, name: 'Battery' },
    { entity: CHARGER, kind: 'states', name: 'Charger' },
  ],
  span: '24h',
  chart: 'soft',
});

/** The heat pump's power, its mode as words under it: heating, hot water and defrost in colours of their own. */
const HEAT_PUMP = card({
  title: 'Heat pump',
  icon: 'heater',
  series: [
    { entity: PUMP_POWER, name: 'Power' },
    {
      entity: PUMP_MODE,
      kind: 'states',
      name: 'Mode',
      state_colors: { heating: 'heat', hot_water: 'water', defrost: 'cool', standby: 'none' },
    },
  ],
  span: '24h',
  chart: 'soft',
});

/** The kitchen's temperature, the back door under it: the draughts line up with the door. */
const KITCHEN_DOOR = card({
  title: 'Kitchen',
  series: [
    { entity: KITCHEN, name: 'Temperature' },
    { entity: BACK_DOOR, kind: 'states', name: 'Back door' },
  ],
  span: 'today',
  chart: 'classic',
});

/**
 * The washer and the porch light as strips alone: they take the plot's room. The washer's words are all "doing
 * something" to Home Assistant: its colours name each phase, and its idle the strip's own fill.
 */
const STRIPS_ALONE = card({
  title: 'Utility',
  series: [
    {
      entity: WASHER,
      kind: 'states',
      name: 'Washer',
      state_colors: { idle: 'none', washing: 'water', rinsing: 'cool', spinning: 'accent' },
    },
    { entity: PORCH, kind: 'states', name: 'Porch light' },
  ],
  span: '24h',
});

const FRONT_ALONE = card({
  series: [{ entity: FRONT_DOOR, kind: 'states', name: 'Front door' }],
  span: '24h',
});

/** The boiler's call as 0 and 100: its mean blurs a call's edges, its highest stepped keeps them square. */
const boiler = (extra: Record<string, unknown>) =>
  card({
    series: [{ entity: BOILER, name: 'Boiler call', ...extra }],
    span: '12h',
    chart: 'soft',
    show_head: false,
  });
const HIGHEST = { stat: 'max', curve: 'step' };

/**
 * #268, the reporter's card: the living room's temperature with its lowest and highest points, its heating as a strip
 * under it: the figures on a line over the legend's lines.
 */
const LIVING_POINTS = card({
  title: 'Living room',
  icon: 'thermo',
  series: [
    { entity: LIVING, name: 'Temperature', highlight: 'both' },
    { entity: LIVING_HEATING, kind: 'states', name: 'Heating' },
  ],
  span: '24h',
  chart: 'soft',
});

/**
 * #298's cards: a bathroom's humidity with its fan as a strip under it, as the reporter has them, one a room; with
 * `y_min` and `y_max` they share a scale, the cloakroom's still air low on it and a shower's steam high.
 */
const bath = (index: number, extra: Record<string, unknown> = {}) => {
  const [humidity, fan, title] = BATHS[index] as (typeof BATHS)[number];
  return card({
    title,
    icon: 'bathroom',
    series: [
      { entity: humidity, name: 'Humidity' },
      { entity: fan, kind: 'states', name: 'Fan' },
    ],
    span: '24h',
    cols: 6,
    ...extra,
  });
};
const SHARED = { y_min: 30, y_max: 100 };

export const sheet: SheetSpec = {
  states: [
    seed(BATTERY, 'Hall tablet battery', {
      unit_of_measurement: '%',
      device_class: 'battery',
      state_class: 'measurement',
    }),
    seed(CHARGER, 'Hall tablet charger'),
    seed(PUMP_POWER, 'Heat pump power', POWER),
    seed(PUMP_MODE, 'Heat pump mode', {
      device_class: 'enum',
      options: ['standby', 'heating', 'hot_water', 'defrost'],
    }),
    seed(KITCHEN, 'Kitchen temperature', TEMPERATURE),
    seed(BACK_DOOR, 'Back door', { device_class: 'door' }),
    seed(FRONT_DOOR, 'Front door', { device_class: 'door' }),
    seed(WASHER, 'Washer', {
      device_class: 'enum',
      options: ['idle', 'washing', 'rinsing', 'spinning'],
    }),
    seed(PORCH, 'Porch light'),
    seed(BOILER, 'Boiler call'),
    seed(BEDROOM, 'Bedroom temperature', TEMPERATURE),
    seed(DEHUMIDIFIER, 'Dehumidifier', POWER),
    seed(GARAGE_PLUG, 'Garage plug'),
    seed(LIVING, 'Living room temperature', TEMPERATURE),
    seed(LIVING_HEATING, 'Living room heating'),
    ...BATHS.flatMap(([humidity, fan, name]) => [
      seed(humidity, `${name} humidity`, HUMIDITY),
      seed(fan, `${name} fan`),
    ]),
  ],
  ws: {
    'history/history_during_period': (message) => {
      const ids = (message['entity_ids'] as readonly string[]).filter((id) => id in RECORDED);
      if (!ids.length) return undefined;
      const start = Date.parse(String(message['start_time']));
      const end = Date.parse(String(message['end_time']));
      return Object.fromEntries(ids.map((id) => [id, rowsOf(RECORDED[id] ?? [], start, end)]));
    },
  },
  frames: [
    // #228's picture: a battery's line and its charger's on and off as a strip under the plot, on its time
    { title: 'Chart states · tablet and charger', cards: [TABLET] },
    { title: 'Chart states · tablet and charger, a phone', width: 360, cards: [TABLET] },
    // a word state in colours of its own (`state_colors`), its standby the strip's own fill
    { title: 'Chart states · heat pump and its mode', cards: [HEAT_PUMP] },
    { title: 'Chart states · kitchen and back door', cards: [KITCHEN_DOOR] },
    // states alone: the strips take the plot's room, read by hand as a chart is
    { title: 'Chart states · strips alone', cards: [STRIPS_ALONE, FRONT_ALONE] },
    {
      title: 'Chart states · compact and tiles',
      cards: [
        { ...TABLET, variant: 'compact' },
        { ...FRONT_ALONE, variant: 'tile', cols: 6 },
        { ...TABLET, variant: 'tile', cols: 6 },
      ],
    },
    // four series: the legend under the axis, the strip under the plot
    {
      title: 'Chart states · four series',
      cards: [
        card({
          title: 'Heat pump',
          series: [
            { entity: PUMP_POWER, name: 'Power' },
            { entity: KITCHEN, name: 'Kitchen' },
            { entity: BEDROOM, name: 'Bedroom' },
            {
              entity: PUMP_MODE,
              kind: 'states',
              name: 'Mode',
              state_colors: {
                heating: 'heat',
                hot_water: 'water',
                defrost: 'cool',
                standby: 'none',
              },
            },
          ],
          span: '24h',
        }),
      ],
    },
    // a plug out of reach now: its last stretch striped, the card in the off skin
    {
      title: 'Chart states · out of reach',
      cards: [
        card({
          series: [{ entity: GARAGE_PLUG, kind: 'states', name: 'Garage plug' }],
          span: '24h',
        }),
      ],
    },
    {
      title: 'Chart states · half a section',
      heights: [152, 172, 211, 266],
      cards: [
        { ...TABLET, cols: 6 },
        { ...FRONT_ALONE, cols: 6 },
      ],
    },
    // @twodrops' template sensor of 0 and 100: its mean draws ramps between them, its highest stepped only 0 and 100
    {
      title: 'Chart · 0 and 100, the mean and the highest',
      cards: [
        { ...boiler({}), title: 'The mean' },
        { ...boiler(HIGHEST), title: 'The highest' },
      ],
    },
    // #268: a series' lowest and highest in figures beside a strip — on a line over the legend's lines, the lowest
    // first in the tones of their dots; with the legend hidden, the lone series' pills; beside another room, the first
    // series' that marks them in its colour, the plot giving what a third line takes
    { title: 'Chart states · lowest and highest beside a strip', cards: [LIVING_POINTS] },
    {
      title: 'Chart states · lowest and highest beside a strip, a phone',
      width: 360,
      cards: [LIVING_POINTS],
    },
    {
      title: 'Chart states · lowest and highest, the legend hidden',
      cards: [{ ...LIVING_POINTS, show_legend: false }],
    },
    {
      title: 'Chart states · lowest and highest beside another room',
      cards: [
        card({
          title: 'Rooms',
          series: [
            { entity: LIVING, name: 'Living room', highlight: 'both' },
            { entity: KITCHEN, name: 'Kitchen' },
            { entity: LIVING_HEATING, kind: 'states', name: 'Heating' },
          ],
          span: '24h',
          chart: 'soft',
        }),
      ],
    },
    {
      title: 'Chart states · lowest and highest at half a section',
      heights: [152, 172, 211, 266],
      cards: [
        { ...LIVING_POINTS, cols: 6 },
        { ...LIVING_POINTS, show_legend: false, cols: 6 },
      ],
    },
    // a sensor unavailable from 01:40 to 05:50: a gap in its line and its columns, never its last reading carried on
    {
      title: 'Chart · a sensor that went away',
      cards: [
        card({
          series: [{ entity: BEDROOM, name: 'Bedroom' }],
          span: '24h',
          chart: 'soft',
        }),
        card({
          series: [{ entity: DEHUMIDIFIER, name: 'Dehumidifier', kind: 'columns' }],
          span: '24h',
        }),
      ],
    },
    // #298: four bathrooms each on a scale of its own (the cloakroom's still 54 % fills its chart as a shower's steam
    // does), then on one, 30 to 100 %, compared at a glance
    {
      title: 'Chart range · four bathrooms, each on its own scale',
      cards: [0, 1, 2, 3].map((i) => bath(i)),
    },
    {
      title: 'Chart range · four bathrooms on one scale',
      cards: [0, 1, 2, 3].map((i) => bath(i, SHARED)),
    },
    // under a grid the ends are its ticks where a nice step lands on them: 40 · 60 · 80 · 100
    {
      title: 'Chart range · on one scale, with its ticks',
      cards: [0, 1, 2, 3].map((i) => bath(i, { y_min: 40, y_max: 100, show_grid: 'y' })),
    },
    // a reading past an end stretches the scale: the en suite's 91 % over a top of 80, the family bathroom within it
    {
      title: 'Chart range · a reading past the top',
      cards: [1, 2].map((i) => bath(i, { y_min: 40, y_max: 80, show_grid: 'y' })),
    },
    {
      title: 'Chart range · on one scale, a phone',
      width: 360,
      cards: [0, 3].map((i) => bath(i, { ...SHARED, cols: 12 })),
    },
    {
      title: 'Chart range · at half a section',
      heights: [152, 172, 211, 266],
      cards: [0, 3].map((i) => bath(i, SHARED)),
    },
  ],
};
