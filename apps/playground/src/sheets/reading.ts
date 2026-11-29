import { FluvyBatteriesCard } from '../../../../packages/cards/src/batteries/batteries-card.js';
import { FluvyEvChargerCard } from '../../../../packages/cards/src/ev-charger/ev-charger-card.js';
import { FluvyHumidityCard } from '../../../../packages/cards/src/humidity/humidity-card.js';
import { FluvyTimerCard } from '../../../../packages/cards/src/timer/timer-card.js';
import { FluvyVacuumCard } from '../../../../packages/cards/src/vacuum/vacuum-card.js';
import { FluvyVehicleCard } from '../../../../packages/cards/src/vehicle/vehicle-card.js';
import type { FrameSpec, SheetSpec } from '../scenes.js';
import { sheet as storage } from './storage.js';
import { sheet as vehicle } from './vehicle.js';

// their chunks land after the page has drawn: the sheet defines the cards from their modules, as their own sheets do
for (const [tag, element] of [
  ['fluvy-vacuum-card', FluvyVacuumCard],
  ['fluvy-batteries-card', FluvyBatteriesCard],
  ['fluvy-ev-charger-card', FluvyEvChargerCard],
  ['fluvy-vehicle-card', FluvyVehicleCard],
  ['fluvy-timer-card', FluvyTimerCard],
  ['fluvy-humidity-card', FluvyHumidityCard],
] as const)
  if (!customElements.get(tag)) customElements.define(tag, element);

/*
 * A reading nobody can move, as its needle or as a thin bar (1.27, #271): the six cards that draw one on a ruler — the
 * robot's battery, the house's batteries with their reserve, the car charger's car with its target, the car's battery
 * with its limit, the timer's elapsed time, the room's humidity in its comfort band — each with the needle of 1.26 and
 * beside it with `reading_style: bar`, the card as tall: the bar and its figures in the middle of the ruler's room. Then
 * what the bar carries: a low battery's colour, a bar and a needle without their figures, a car's two gauges, a reading
 * out of reach; the car in each of its looks (its needle, a bar, a liquid, a ring), a hybrid's two alike; and each
 * card at half a section and at a narrow column's width.
 *
 * The house's choice is the page's (`&sliders={"reading":"bar"}`): the frames that say nothing of their own then draw
 * the bar, as tall as they were, the last frame's card keeping its needle.
 *   ?sheet=reading&at=2026-09-17T19:50:00Z
 */

/** The storage sheet's and the vehicle sheet's moment: "by 07:00" and the times to full are counted from it. */
const NOW = '2026-09-17T21:47:12';

/* vacuum: PAUSE 4 · STOP 8 · RETURN_HOME 16 · FAN_SPEED 32 · BATTERY 64 · LOCATE 512 · START 8192 */
const ROBOT = 4 + 8 + 16 + 32 + 64 + 512 + 8192;
const robot = (name: string, battery: number) => ({
  friendly_name: name,
  supported_features: ROBOT,
  battery_level: battery,
  fan_speed: 'standard',
  fan_speed_list: ['quiet', 'standard', 'turbo', 'max'],
});
const HUMIDITY = { unit_of_measurement: '%', device_class: 'humidity' };

/** How a frame's cards draw their reading: as the house does (nothing said), or as their own key says. */
type Style = 'needle' | 'bar' | 'liquid' | 'ring';
type Card = FrameSpec['cards'][number];
const drawn = (card: Card, style?: Style, more: Record<string, unknown> = {}): Card => ({
  ...card,
  ...(style ? { reading_style: style } : {}),
  ...more,
});

const VACUUM: Card = { type: 'custom:fluvy-vacuum-card', entity: 'vacuum.rd_robot' };
/** Two batteries of 10 kWh charging from the sun, their reserve at 20 %. */
const BATTERIES: Card = {
  type: 'custom:fluvy-batteries-card',
  batteries: [
    {
      power: 'sensor.st_garage',
      level: 'sensor.st_garage_level',
      capacity: 10,
      name: 'Garage',
    },
    {
      power: 'sensor.st_basement',
      level: 'sensor.st_basement_level',
      capacity: 10,
      name: 'Basement',
    },
  ],
  reserve: 20,
};
/** One battery alone: the charge and its ruler, no rows under them. */
const BATTERY: Card = {
  type: 'custom:fluvy-batteries-card',
  title: 'Home battery',
  batteries: [{ power: 'sensor.st_one', level: 'sensor.st_one_level', capacity: 13.5 }],
  reserve: 20,
};
/** The wallbox charging the car to 80 % by 07:00, what the session added beside how long it has charged. */
const CHARGER: Card = {
  type: 'custom:fluvy-ev-charger-card',
  entity: 'sensor.st_wallbox',
  level: 'sensor.st_car_level',
  target: 80,
  ready_by: '07:00',
  session_energy: 'sensor.st_session',
  status: 'sensor.st_wallbox_status',
  vehicle: 'Model 3',
  _now: NOW,
};
/** A Model Y charging at home to its limit of 80 %. */
const CAR: Card = {
  type: 'custom:fluvy-vehicle-card',
  device: 'd-model-y',
  show_rows: false,
  _now: NOW,
};
/** A plug-in hybrid: its battery and its tank, a gauge each. */
const HYBRID: Card = {
  type: 'custom:fluvy-vehicle-card',
  device: 'd-niro',
  energy: 'hybrid',
  show_rows: false,
  _now: NOW,
};
const TIMER: Card = { type: 'custom:fluvy-timer-card', entity: 'timer.rd_kitchen' };
/** The living room's humidity alone, as half a section shows it. */
const AIR_ALONE: Card = {
  type: 'custom:fluvy-humidity-card',
  entity: 'sensor.rd_living_humidity',
  show_trend: false,
};
/** … and with its dew point beside it. */
const AIR: Card = { ...AIR_ALONE, temperature_entity: 'sensor.rd_living_temperature' };

/** The six cards, by the name their frames carry. */
const CARDS: ReadonlyArray<readonly [name: string, card: Card]> = [
  ['Vacuum', VACUUM],
  ['Batteries', BATTERIES],
  ['Car charger', CHARGER],
  ['Vehicle', CAR],
  ['Timer', TIMER],
  ['Humidity', AIR],
];

/**
 * A timer that began `elapsed` seconds ago of `total`. Its end is read off the page's clock when the house is seeded,
 * after `?at=` has pinned it (the sheets load before), so a pinned page counts down from the same moment.
 */
const running = (name: string, total: number, elapsed: number) => {
  const clock = (seconds: number): string =>
    `${Math.floor(seconds / 3600)}:${String(Math.floor((seconds % 3600) / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  return {
    friendly_name: name,
    duration: clock(total),
    remaining: clock(total - elapsed),
    get finishes_at(): string {
      return new Date(Date.now() + (total - elapsed) * 1000).toISOString();
    },
  };
};

export const sheet: SheetSpec = {
  on: [storage, vehicle],
  states: [
    ['vacuum.rd_robot', 'docked', robot('Robot vacuum', 64)],
    ['vacuum.rd_low', 'returning', robot('Upstairs robot', 12)],
    ['vacuum.rd_gone', 'unavailable', { friendly_name: 'Garage robot', supported_features: ROBOT }],
    ['timer.rd_kitchen', 'active', running('Kitchen timer', 30 * 60, 17 * 60 + 24)],
    ['timer.rd_gone', 'unavailable', { friendly_name: 'Garage timer' }],
    ['sensor.rd_living_humidity', '47', { friendly_name: 'Living room', ...HUMIDITY }],
    ['sensor.rd_cellar_humidity', '74', { friendly_name: 'Cellar', ...HUMIDITY }],
    ['sensor.rd_attic_humidity', 'unavailable', { friendly_name: 'Attic', ...HUMIDITY }],
    [
      'sensor.rd_living_temperature',
      '21.5',
      {
        friendly_name: 'Living room temperature',
        unit_of_measurement: '°C',
        device_class: 'temperature',
      },
    ],
  ],
  registry: {
    areas: { rd_living: { area_id: 'rd_living', name: 'Living room' } },
    entities: Object.fromEntries(
      ['vacuum.rd_robot', 'vacuum.rd_low', 'vacuum.rd_gone'].map((entity) => [
        entity,
        { entity_id: entity, area_id: 'rd_living' },
      ]),
    ),
  },
  frames: [
    // each card as 1.26 drew it, then with the bar of its own: the same reading, the card as tall
    ...CARDS.flatMap(([name, card]): FrameSpec[] => [
      { title: `${name} · needle`, cards: [card] },
      { title: `${name} · bar`, cards: [drawn(card, 'bar')] },
    ]),
    // one battery alone: the bar closes the card
    { title: 'One battery · bar', cards: [drawn(BATTERY, 'bar')] },
    // a battery under a fifth takes the warning's colour, on the needle and on the bar alike
    {
      title: 'A low battery · needle',
      cards: [{ ...VACUUM, entity: 'vacuum.rd_low', show_suction: false }],
    },
    {
      title: 'A low battery · bar',
      cards: [drawn({ ...VACUUM, entity: 'vacuum.rd_low', show_suction: false }, 'bar')],
    },
    // a car's low range on the bar, and its limit's mark past the charge
    {
      title: 'A car running low · bar',
      cards: [drawn({ ...CAR, device: 'd-model-x', low_range: 300, show_controls: false }, 'bar')],
    },
    // a plug-in hybrid: its battery and its tank, two bars
    { title: 'A hybrid’s two · needle', cards: [HYBRID] },
    { title: 'A hybrid’s two · bar', cards: [drawn(HYBRID, 'bar')] },
    // the car in each of its looks, the card as tall in every one: its needle, a bar, a liquid, a ring (#271)
    ...(['needle', 'bar', 'liquid', 'ring'] as const).map((look): FrameSpec => ({
      title: `The car · ${look}`,
      cards: [drawn(CAR, look)],
    })),
    { title: 'A hybrid’s two · liquid', cards: [drawn(HYBRID, 'liquid')] },
    { title: 'A hybrid’s two · ring', cards: [drawn(HYBRID, 'ring')] },
    // 1.26's key for the ring, read as the look it names; the car's petrol tank as a ring, out of reach
    { title: 'The car · 1.26’s hero: ring', cards: [{ ...CAR, hero: 'ring' }] },
    {
      title: 'A ring · a tank, and out of reach',
      cards: [
        drawn({ ...CAR, device: 'd-yaris', show_controls: false }, 'ring'),
        drawn({ ...CAR, device: 'd-leaf', show_controls: false }, 'ring'),
      ],
    },
    // the car's looks at half a section: the ring from the column, its words where the disc holds them
    {
      title: 'The car’s looks · half a section',
      cards: (['bar', 'liquid', 'ring'] as const).map((look) => ({
        ...drawn({ ...CAR, show_controls: false }, look),
        cols: 6,
      })),
    },
    // the scale's figures under the bar: the mark's word at its place, the band's ends
    {
      title: 'A bar with its scale',
      cards: [drawn(BATTERY, 'bar'), drawn(CHARGER, 'bar'), drawn(AIR, 'bar')],
    },
    // … and a bar without them, alone in the middle of its room
    {
      title: 'A bar without its scale',
      cards: [
        drawn({ ...VACUUM, show_suction: false }, 'bar', { reading_scale: false }),
        drawn(CAR, 'bar', { reading_scale: false }),
        drawn(AIR, 'bar', { reading_scale: false }),
      ],
    },
    // … and a needle that says none, its ticks in the middle of its room
    {
      title: 'A needle without its scale',
      cards: [
        drawn({ ...VACUUM, show_suction: false }, 'needle', { reading_scale: false }),
        drawn(BATTERY, 'needle', { reading_scale: false }),
        drawn(AIR, 'needle', { reading_scale: false }),
      ],
    },
    // too dry and too humid: the reading outside its band, on the needle and on the bar
    {
      title: 'Humidity · outside its band',
      cards: [
        { ...AIR, entity: 'sensor.rd_cellar_humidity' },
        drawn({ ...AIR, entity: 'sensor.rd_cellar_humidity' }, 'bar'),
        drawn({ ...AIR, entity: 'sensor.rd_cellar_humidity', low: 40, high: 55 }, 'bar', {
          reading_scale: false,
        }),
      ],
    },
    // the card's own colour is the bar's
    {
      title: 'In the card’s own colour',
      cards: [
        drawn({ ...VACUUM, show_suction: false, color: 'teal' }, 'bar'),
        drawn({ ...TIMER, color: 'deep-orange' }, 'bar'),
      ],
    },
    // out of reach: the track alone, the card at the size it has while it reads
    {
      title: 'Out of reach · bar',
      cards: [
        drawn({ ...VACUUM, entity: 'vacuum.rd_gone', show_suction: false }, 'bar'),
        drawn({ ...TIMER, entity: 'timer.rd_gone' }, 'bar'),
        drawn({ ...AIR, entity: 'sensor.rd_attic_humidity' }, 'bar'),
        drawn({ ...CAR, device: 'd-leaf', show_controls: false }, 'bar'),
      ],
    },
    // half a section, the needle's card beside the bar's (the robot's card takes two thirds of one at the least; the
    // humidity alone, its dew point's word stacked under it being the value row's and not the reading's)
    ...CARDS.filter(([, card]) => card !== VACUUM).map(([name, card]): FrameSpec => {
      const half = card === AIR ? AIR_ALONE : card;
      return {
        title: `${name} · half a section`,
        cards: [
          { ...half, cols: 6 },
          { ...drawn(half, 'bar'), cols: 6 },
        ],
      };
    }),
    // a card that keeps its needle whatever the house says (`&sliders={"reading":"bar"}`)
    {
      title: 'Its own needle, whatever the house says',
      cards: [drawn({ ...VACUUM, show_suction: false }, 'needle'), drawn(BATTERY, 'needle')],
    },
  ],
};
