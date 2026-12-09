import { FluvyRoomCard } from '../../../../packages/cards/src/room/room-card.js';
import '../editor-card.js';
import type { StateSeed } from '../hass.js';
import type { FrameSpec, SheetSpec } from '../scenes.js';

if (!customElements.get('fluvy-room-card')) customElements.define('fluvy-room-card', FluvyRoomCard);

/*
 * The Room card's square (#343, requested by @zoic21): a compact room for a grid of rooms, two a row on a phone and
 * four in a desktop's section, as the reporter's screenshot draws his ground floor — the room's name, its picture at
 * its top end, its temperature large, a hairline and its quick actions under it. His seven rooms in an English house on
 * an evening: a study, a shower room, a gym and a hallway; a workshop, a garage and a laundry whose only sensor is its
 * lamp, as his Buanderie reads nothing. Then a house without pictures (each room its icon's circle), the quick
 * actions' two layouts, their states, the extras, and the rooms out of reach.
 */

/** A drawing in the reporter's style: small objects in isometric projection, on nothing. */
class Iso {
  private readonly parts: string[] = [];
  private box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };

  /** A point of the room (x to the right, y to the left, z up) on the picture. */
  private at(x: number, y: number, z: number): [number, number] {
    const point: [number, number] = [(x - y) * 0.866, (x + y) * 0.5 - z];
    this.box = {
      left: Math.min(this.box.left, point[0]),
      top: Math.min(this.box.top, point[1]),
      right: Math.max(this.box.right, point[0]),
      bottom: Math.max(this.box.bottom, point[1]),
    };
    return point;
  }

  private face(points: readonly [number, number][], fill: string, more = ''): void {
    this.parts.push(
      `<polygon points="${points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}" fill="${fill}"${more}/>`,
    );
  }

  /** A block: its top lighter, its left face its colour, its right face in shade. */
  block(
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    h: number,
    colour: string,
    more = '',
  ): this {
    const p = (dx: number, dy: number, dz: number) => this.at(x + dx, y + dy, z + dz);
    this.face([p(w, 0, 0), p(w, d, 0), p(w, d, h), p(w, 0, h)], shade(colour, 0.78), more);
    this.face([p(0, d, 0), p(w, d, 0), p(w, d, h), p(0, d, h)], colour, more);
    this.face([p(0, 0, h), p(w, 0, h), p(w, d, h), p(0, d, h)], shade(colour, 1.14), more);
    return this;
  }

  /** A shadow under what stands on the floor. */
  shadow(x: number, y: number, w: number, d: number): this {
    const p = (dx: number, dy: number) => this.at(x + dx, y + dy, 0);
    this.face([p(-4, -4), p(w + 6, -4), p(w + 6, d + 6), p(-4, d + 6)], '#000', ' opacity=".1"');
    return this;
  }

  /** A standing cylinder: its side, its top. */
  drum(x: number, y: number, z: number, r: number, h: number, colour: string): this {
    const [cx, cy] = this.at(x, y, z);
    const [, top] = this.at(x, y, z + h);
    const rx = r * 1.2247;
    const ry = r * 0.7071;
    this.at(x + r, y + r, z);
    this.at(x - r, y - r, z + h);
    this.parts.push(
      `<ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" fill="${shade(colour, 0.78)}"/>`,
      `<rect x="${(cx - rx).toFixed(1)}" y="${top.toFixed(1)}" width="${(2 * rx).toFixed(1)}" height="${(cy - top).toFixed(1)}" fill="${shade(colour, 0.9)}"/>`,
      `<ellipse cx="${cx.toFixed(1)}" cy="${top.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" fill="${shade(colour, 1.14)}"/>`,
    );
    return this;
  }

  /** A round thing: a leaf, a bundle of washing, a coat. */
  ball(x: number, y: number, z: number, r: number, colour: string): this {
    const [cx, cy] = this.at(x, y, z);
    this.at(x + r, y + r, z + r);
    this.at(x - r, y - r, z - r);
    this.parts.push(
      `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r}" fill="${colour}"/>`,
      `<circle cx="${(cx - r * 0.3).toFixed(1)}" cy="${(cy - r * 0.3).toFixed(1)}" r="${(r * 0.55).toFixed(1)}" fill="#fff" opacity=".18"/>`,
    );
    return this;
  }

  /** A disc on a face that looks left (a wheel, a porthole): `r` across, in `colour`, its rim `rim` wide. */
  disc(x: number, y: number, z: number, r: number, colour: string, rim?: string): this {
    const [cx, cy] = this.at(x, y, z);
    this.at(x + r, y, z + r);
    this.at(x - r, y, z - r);
    const on = `transform="matrix(0.866 0.5 0 -1 ${cx.toFixed(1)} ${cy.toFixed(1)})"`;
    this.parts.push(`<circle r="${r}" fill="${colour}" ${on}/>`);
    if (rim) this.parts.push(`<circle r="${(r * 0.5).toFixed(1)}" fill="${rim}" ${on}/>`);
    return this;
  }

  /** The picture, as a `picture:` would name it. */
  url(): string {
    const pad = 4;
    const { left, top, right, bottom } = this.box;
    const side = Math.max(right - left, bottom - top) + 2 * pad;
    const x = (left + right) / 2 - side / 2;
    const y = (top + bottom) / 2 - side / 2;
    return `data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x.toFixed(1)} ${y.toFixed(1)} ${side.toFixed(1)} ${side.toFixed(1)}">${this.parts.join('')}</svg>`,
    )}`;
  }
}

/** A colour lighter or darker by `k`. */
function shade(hex: string, k: number): string {
  const channel = (at: number) =>
    Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(at, at + 2), 16) * k)))
      .toString(16)
      .padStart(2, '0');
  return `#${channel(1)}${channel(3)}${channel(5)}`;
}

const WOOD = '#c98f57';
const OAK = '#e0b47c';
const INK = '#36404b';
const WHITE = '#eef1f4';
const LEAF = '#5f9e4f';
const NAVY = '#2c4470';

const STUDY = new Iso()
  .shadow(0, 0, 90, 50)
  .block(2, 2, 0, 6, 6, 34, WOOD)
  .block(82, 2, 0, 6, 6, 34, WOOD)
  .block(58, 6, 0, 28, 40, 32, WOOD)
  .block(2, 42, 0, 6, 6, 34, WOOD)
  .block(0, 0, 34, 90, 50, 5, OAK)
  .block(40, 8, 39, 6, 6, 9, INK)
  .block(18, 6, 48, 48, 4, 28, INK)
  .block(20, 9.9, 50, 44, 0.2, 24, '#4f7fb8')
  .block(26, 24, 39, 30, 10, 2, '#cfd6dd')
  .drum(80, 14, 39, 6, 9, '#c8673f')
  .ball(80, 14, 54, 7, LEAF)
  .ball(76, 16, 60, 5, shade(LEAF, 1.15))
  .drum(44, 74, 0, 3, 18, INK)
  .block(30, 62, 18, 26, 24, 5, '#3a9d8f')
  .block(30, 82, 23, 26, 4, 24, '#3a9d8f')
  .url();

const SHOWER = new Iso()
  .shadow(0, 0, 92, 54)
  .block(0, 0, 0, 52, 52, 6, WHITE)
  .block(0, 0, 6, 52, 2, 74, '#c9dbe6')
  .block(0, 0, 6, 2, 52, 74, '#bcd0dd')
  .block(22, 2, 62, 8, 10, 3, '#9aa3ad')
  .block(50, 0, 6, 2, 52, 74, '#cfe3ef', ' opacity=".45"')
  .block(0, 50, 6, 52, 2, 74, '#cfe3ef', ' opacity=".45"')
  .block(60, 12, 0, 30, 30, 34, WOOD)
  .block(60, 12, 34, 30, 30, 4, WHITE)
  .drum(75, 27, 38, 9, 1, '#d7dee5')
  .block(70, 10, 48, 18, 2, 26, '#a9c4d6')
  .block(88, 30, 10, 2, 14, 22, '#4f9a83')
  .url();

const GYM = new Iso()
  .shadow(0, 10, 86, 24)
  .block(4, 14, 0, 70, 14, 3, '#4a5560')
  .disc(20, 30, 20, 16, '#555f6a', '#8b949d')
  .block(54, 19, 3, 6, 4, 38, INK)
  .block(46, 14, 41, 20, 12, 5, '#1f252b')
  .block(14, 19, 3, 6, 4, 46, INK)
  .block(10, 8, 49, 6, 24, 4, '#1f252b')
  .drum(86, 40, 0, 9, 16, WHITE)
  .ball(86, 40, 26, 9, LEAF)
  .ball(82, 44, 34, 6, shade(LEAF, 1.15))
  .ball(90, 36, 33, 5, shade(LEAF, 0.9))
  .url();

const HALL = new Iso()
  .shadow(0, 0, 70, 46)
  .block(0, 0, 0, 64, 5, 82, '#d9dee4')
  .block(12, 5, 0, 34, 2, 72, NAVY)
  .block(16, 6.8, 50, 26, 0.4, 18, '#6f87b0')
  .block(38, 7, 34, 3, 3, 3, '#d9b45a')
  .block(10, 26, 0, 44, 16, 18, WOOD)
  .block(10, 26, 18, 44, 16, 3, OAK)
  .drum(58, 22, 0, 1.6, 74, INK)
  .ball(58, 22, 64, 8, '#4f8a5e')
  .ball(56, 25, 56, 7, '#7a5a3c')
  .block(16, 44, 0, 10, 5, 5, '#2f3a45')
  .block(30, 44, 0, 10, 5, 5, '#8a4f3a')
  .url();

const WORKSHOP = new Iso()
  .shadow(0, 0, 84, 70)
  .block(0, 0, 0, 84, 3, 78, '#b98652')
  .block(10, 3, 44, 3, 1, 22, '#8b949d')
  .block(22, 3, 48, 10, 1, 4, '#d0543f')
  .block(40, 3, 42, 3, 1, 24, '#8b949d')
  .block(52, 3, 46, 12, 1, 12, '#3e6fb0')
  .block(4, 6, 0, 6, 6, 32, WOOD)
  .block(74, 6, 0, 6, 6, 32, WOOD)
  .block(4, 34, 0, 6, 6, 32, WOOD)
  .block(74, 34, 0, 6, 6, 32, WOOD)
  .block(8, 12, 6, 70, 26, 12, '#3a8f6e')
  .block(0, 4, 32, 84, 38, 5, OAK)
  .block(48, 14, 37, 22, 12, 10, '#d0543f')
  .block(56, 18, 47, 6, 4, 3, INK)
  .drum(36, 60, 0, 6, 20, INK)
  .drum(36, 60, 20, 10, 3, '#e08a3c')
  .url();

const GARAGE = new Iso()
  .shadow(0, 0, 96, 60)
  .block(60, 0, 0, 34, 14, 56, '#9aa3ad')
  .block(62, 1, 18, 30, 12, 2, '#7d868f')
  .block(64, 2, 20, 12, 10, 12, '#3e6fb0')
  .block(78, 2, 20, 12, 10, 10, '#d0543f')
  .block(66, 2, 38, 22, 10, 12, '#8a6a4a')
  .block(0, 18, 6, 72, 34, 16, '#2f5fa8')
  .block(16, 20, 22, 36, 30, 13, '#eef1f4')
  .block(20, 49.8, 24, 12, 0.4, 9, '#6f87b0')
  .block(36, 49.8, 24, 12, 0.4, 9, '#6f87b0')
  .disc(16, 52, 8, 8, '#1f252b', '#b7bec5')
  .disc(56, 52, 8, 8, '#1f252b', '#b7bec5')
  .block(72, 22, 14, 0.5, 8, 4, '#f6e7a1')
  .block(84, 46, 0, 8, 8, 12, '#d0543f')
  .url();

const LAUNDRY = new Iso()
  .shadow(0, 0, 80, 56)
  .block(0, 0, 0, 42, 42, 48, WHITE)
  .block(0, 42, 40, 42, 0.4, 6, '#d3d9df')
  .disc(21, 42.2, 20, 12, '#9aa3ad', '#4f6b85')
  .block(4, 6, 48, 16, 12, 8, '#5aa0c8')
  .drum(28, 14, 48, 4, 10, WHITE)
  .ball(28, 14, 62, 6, LEAF)
  .drum(62, 34, 0, 13, 20, '#b07a45')
  .ball(58, 36, 24, 7, '#e8e3da')
  .ball(66, 32, 25, 7, '#7fa9c9')
  .ball(62, 40, 27, 6, '#d98b6a')
  .url();

/** The seven rooms' pictures, by their areas. */
const PICTURES: Readonly<Record<string, string>> = {
  sq_study: STUDY,
  sq_shower: SHOWER,
  sq_gym: GYM,
  sq_hall: HALL,
  sq_workshop: WORKSHOP,
  sq_garage: GARAGE,
  sq_laundry: LAUNDRY,
};

/** A room's temperature, its humidity. */
const reading = (id: string, value: string, kind: 'temperature' | 'humidity'): StateSeed => [
  `sensor.${id}_${kind}`,
  value,
  {
    friendly_name: `${id.replace(/^sq_/, '')} ${kind}`,
    device_class: kind,
    unit_of_measurement: kind === 'temperature' ? '°C' : '%',
    state_class: 'measurement',
  },
];
const lamp = (id: string, name: string, on: boolean, brightness = 255): StateSeed => [
  `light.${id}`,
  on ? 'on' : 'off',
  {
    friendly_name: name,
    supported_color_modes: ['brightness'],
    color_mode: on ? 'brightness' : null,
    brightness: on ? brightness : null,
  },
];
const plug = (id: string, name: string, on: boolean): StateSeed => [
  `switch.${id}`,
  on ? 'on' : 'off',
  { friendly_name: name, device_class: 'outlet' },
];

/** Each room's things, by its area. */
const THINGS: Readonly<Record<string, readonly StateSeed[]>> = {
  sq_study: [
    reading('sq_study', '22.2', 'temperature'),
    reading('sq_study', '44', 'humidity'),
    lamp('sq_study_ceiling', 'Study ceiling', false),
    lamp('sq_study_desk_lamp', 'Desk lamp', true, 90),
    plug('sq_study_monitor', 'Monitor', true),
    plug('sq_study_heater', 'Study heater', true),
  ],
  sq_shower: [
    reading('sq_shower', '18.9', 'temperature'),
    reading('sq_shower', '71', 'humidity'),
    lamp('sq_shower_ceiling', 'Shower room ceiling', false),
    plug('sq_shower_towel_rail', 'Towel rail', true),
  ],
  sq_gym: [
    reading('sq_gym', '19.0', 'temperature'),
    reading('sq_gym', '52', 'humidity'),
    lamp('sq_gym_ceiling', 'Gym ceiling', false),
    plug('sq_gym_heater', 'Gym heater', true),
    ['fan.sq_gym_fan', 'off', { friendly_name: 'Gym fan', percentage: 0, supported_features: 1 }],
  ],
  sq_hall: [
    reading('sq_hall', '19.0', 'temperature'),
    reading('sq_hall', '48', 'humidity'),
    lamp('sq_hall_ceiling', 'Hallway ceiling', false),
    ['lock.sq_front_door', 'locked', { friendly_name: 'Front door' }],
  ],
  sq_workshop: [
    reading('sq_workshop', '20.0', 'temperature'),
    reading('sq_workshop', '55', 'humidity'),
    lamp('sq_workshop_ceiling', 'Workshop ceiling', false),
  ],
  sq_garage: [
    reading('sq_garage', '18.5', 'temperature'),
    reading('sq_garage', '61', 'humidity'),
    lamp('sq_garage_ceiling', 'Garage ceiling', false),
    [
      'cover.sq_garage_door',
      'closed',
      { friendly_name: 'Garage door', device_class: 'garage', supported_features: 3 },
    ],
  ],
  // the reporter's Buanderie reads nothing: a lamp alone
  sq_laundry: [lamp('sq_laundry_ceiling', 'Laundry ceiling', false)],
  // a living room, a kitchen and a bedroom without pictures: their icons' circles
  sq_living: [
    reading('sq_living', '21.4', 'temperature'),
    reading('sq_living', '46', 'humidity'),
    lamp('sq_living_floor', 'Floor lamp', true, 160),
    lamp('sq_living_ceiling', 'Living room ceiling', false),
    [
      'cover.sq_living_blinds',
      'open',
      { friendly_name: 'Living room blinds', current_position: 70, supported_features: 15 },
    ],
    ['media_player.sq_living_tv', 'playing', { friendly_name: 'TV', supported_features: 21437 }],
  ],
  sq_kitchen: [
    reading('sq_kitchen', '22.8', 'temperature'),
    reading('sq_kitchen', '52', 'humidity'),
    lamp('sq_kitchen_spots', 'Spots', true, 220),
    lamp('sq_kitchen_island', 'Island pendant', false),
    plug('sq_kitchen_kettle', 'Kettle', false),
  ],
  sq_bedroom: [
    reading('sq_bedroom', '19.6', 'temperature'),
    reading('sq_bedroom', '48', 'humidity'),
    lamp('sq_bedroom_bedside', 'Bedside lamp', false),
    [
      'cover.sq_bedroom_blinds',
      'closed',
      { friendly_name: 'Bedroom blinds', current_position: 0, supported_features: 15 },
    ],
  ],
  // out of reach: its sensors' batteries ran out, its lamp is unplugged
  sq_landing: [
    reading('sq_landing', 'unavailable', 'temperature'),
    reading('sq_landing', 'unavailable', 'humidity'),
    ['light.sq_landing_lamp', 'unavailable', { friendly_name: 'Landing lamp' }],
  ],
};

const AREAS = [
  { area_id: 'sq_study', name: 'Study', icon: 'mdi:desk' },
  { area_id: 'sq_shower', name: 'Shower room', icon: 'mdi:shower' },
  { area_id: 'sq_gym', name: 'Gym', icon: 'mdi:dumbbell' },
  { area_id: 'sq_hall', name: 'Hallway', icon: 'mdi:coat-rack' },
  { area_id: 'sq_workshop', name: 'Workshop', icon: 'mdi:tools' },
  { area_id: 'sq_garage', name: 'Garage', icon: 'mdi:garage' },
  { area_id: 'sq_laundry', name: 'Laundry', icon: 'mdi:washing-machine' },
  { area_id: 'sq_living', name: 'Living room', icon: 'mdi:sofa' },
  { area_id: 'sq_kitchen', name: 'Kitchen', icon: 'mdi:stove' },
  { area_id: 'sq_bedroom', name: 'Bedroom', icon: 'mdi:bed' },
  { area_id: 'sq_landing', name: 'Landing', icon: 'mdi:stairs' },
  { area_id: 'sq_attic', name: 'Attic', icon: 'mdi:home-outline' },
];

/** Each of the reporter's rooms as his screenshot draws it: its picture, its quick actions. */
const ROUNDS: Readonly<Record<string, readonly unknown[]>> = {
  sq_study: [
    'lights',
    { entity: 'switch.sq_study_monitor', icon: 'mdi:monitor', tone: 'cool' },
    'light.sq_study_desk_lamp',
    { entity: 'switch.sq_study_heater', icon: 'mdi:radiator', tone: 'heat' },
  ],
  sq_shower: [
    'lights',
    { entity: 'switch.sq_shower_towel_rail', icon: 'mdi:radiator', tone: 'heat' },
  ],
  sq_gym: [
    'lights',
    { entity: 'switch.sq_gym_heater', icon: 'mdi:radiator', tone: 'heat' },
    'fans',
  ],
  sq_hall: ['lights', 'lock.sq_front_door'],
  sq_workshop: ['lights'],
  sq_garage: ['lights', 'cover.sq_garage_door'],
  sq_laundry: ['lights'],
};

/** What a room of his says of its own: the laundry counts nothing, as his Buanderie reads nothing. */
const OWN: Readonly<Record<string, Record<string, unknown>>> = {
  sq_laundry: { show_count: false },
};

/** A room as a square in the reporter's look (`square_style: picture`), its picture and its rounds as his. */
const square = (area: string, more: Record<string, unknown> = {}) => ({
  type: 'custom:fluvy-room-card',
  area,
  variant: 'square',
  square_style: 'picture',
  ...(PICTURES[area] ? { picture: PICTURES[area] } : {}),
  ...(ROUNDS[area] ? { quick_actions: ROUNDS[area] } : {}),
  ...OWN[area],
  path: `/fluvy-auto/room-${area}`,
  ...more,
});

/** …and in the house's look (`square_style: icon`): the same room, its icon in its circle, lit while anything is on. */
const icon = (area: string, more: Record<string, unknown> = {}) =>
  square(area, { square_style: 'icon', ...more });

const DAILY = ['sq_study', 'sq_shower', 'sq_gym', 'sq_hall'];
const PRACTICAL = ['sq_workshop', 'sq_garage', 'sq_laundry'];
const PLAIN = ['sq_living', 'sq_kitchen', 'sq_bedroom', 'sq_study'];

/** …and in neither, as a person writes it: the house's look where the room has no picture, else the reporter's. */
const unstyled = (area: string, more: Record<string, unknown> = {}) => {
  const { square_style: _style, ...config } = square(area, more);
  void _style;
  return config;
};

/** Four rooms, two a row: half a section each. */
const four = (areas: readonly string[], more: Record<string, unknown> = {}) =>
  areas.map((area) => ({ ...square(area, more), cols: 6 }));

/** Each room in both looks, side by side: the picture's, then the icon's, `cols` each. */
const pairs = (areas: readonly string[], cols: number) =>
  areas.flatMap((area) => [
    { ...square(area), cols },
    { ...icon(area), cols },
  ]);

/** The reporter's ground floor at a desktop's section, four a row as his screenshot. */
const SECTION: Pick<FrameSpec, 'section' | 'width' | 'dashboard'> = {
  section: true,
  width: 960,
  dashboard: false,
};

export const sheet: SheetSpec = {
  states: Object.values(THINGS).flat(),
  registry: {
    // each temperature in tenths of a degree, as the house shows it ("19.0 °C")
    entities: Object.fromEntries(
      Object.entries(THINGS).flatMap(([area_id, seeds]) =>
        seeds.map(
          ([entity_id]) =>
            [
              entity_id,
              {
                entity_id,
                area_id,
                ...(entity_id.endsWith('_temperature') ? { display_precision: 1 } : {}),
              },
            ] as const,
        ),
      ),
    ),
    areas: Object.fromEntries(AREAS.map((area) => [area.area_id, area])),
  },
  frames: [
    // the two looks the owner chooses between (1.28): the same four rooms in the reporter's look and in the house's,
    // each room's two side by side on a phone, then a row of each at a desktop
    { title: 'Room · square, the two looks side by side (#343)', cards: pairs(DAILY, 6) },
    {
      title: 'Room · square, the two looks at a desktop (#343)',
      ...SECTION,
      cards: [
        ...DAILY.map((area) => ({ ...square(area), cols: 3 })),
        ...DAILY.map((area) => ({ ...icon(area), cols: 3 })),
      ],
    },
    // the house's look in a grid of four on a phone, and the ground floor at a desktop: the rooms with something on
    // lit as tiles are, each room's own icon (a desk, a shower, a hanger; the gym and the workshop Home Assistant's)
    {
      title: 'Room · square, the icon look, four rooms on a phone (#343)',
      cards: DAILY.map((area) => ({ ...icon(area), cols: 6 })),
    },
    {
      title: 'Room · square, the icon look, the practical rooms (#343)',
      cards: PRACTICAL.map((area) => ({ ...icon(area), cols: 6 })),
    },
    {
      title: 'Room · square, the icon look at a desktop (#343)',
      ...SECTION,
      cards: [...DAILY, ...PRACTICAL].map((area) => ({ ...icon(area), cols: 3 })),
    },
    // rooms without pictures take the house's look by themselves; its second readout at the name's end, its states,
    // a room out of reach and an empty one
    {
      title: 'Room · square, the icon look by default, its extras, out of reach (#343)',
      cards: [
        { ...unstyled('sq_living', { show_second_readout: true }), cols: 6 },
        { ...unstyled('sq_kitchen'), cols: 6 },
        { ...icon('sq_living', { show_quick_states: true, show_second_readout: true }), cols: 12 },
        { ...icon('sq_landing', { quick_actions: ['lights'] }), cols: 6 },
        { ...icon('sq_attic'), cols: 6 },
      ],
    },
    // the ask (#343) at a phone's column: four rooms, two a row, each its picture, its temperature and its rounds
    { title: 'Room · square, four rooms on a phone (#343)', cards: four(DAILY) },
    // …and the rest of the ground floor: the laundry reads nothing (it counts nothing either), its hairline and its
    // round where its neighbours' are
    { title: 'Room · square, the practical rooms (#343)', cards: four(PRACTICAL) },
    // the reporter's screenshot as he drew it: four a row in a desktop's section, then three
    {
      title: 'Room · square, the ground floor at a desktop (#343)',
      ...SECTION,
      cards: [...DAILY, ...PRACTICAL].map((area) => ({ ...square(area), cols: 3 })),
    },
    // half a section at a desktop: two a row, the picture as large as the top
    {
      title: 'Room · square, half a section at a desktop (#343)',
      ...SECTION,
      cards: DAILY.map((area) => ({ ...square(area), cols: 6 })),
    },
    // a house without pictures: each room its icon's circle, lit while anything of it is on; its own rounds by default
    { title: 'Room · square, rooms without pictures (#343)', cards: four(PLAIN) },
    // the quick actions spread across their line, each in the middle of its share, where the default stands them in
    // the line's columns
    {
      title: 'Room · square, quick actions spread across (#343)',
      cards: four(DAILY, { quick_align: 'across' }),
    },
    {
      title: 'Room · square, quick actions spread across at a desktop (#343)',
      ...SECTION,
      cards: [...DAILY, ...PRACTICAL].map((area) => ({
        ...square(area, { quick_align: 'across' }),
        cols: 3,
      })),
    },
    // their states under their glyphs (20 taller), and beside them (as tall)
    {
      title: 'Room · square, the quick actions’ states (#343)',
      cards: [
        { ...square('sq_living', { show_quick_states: true }), cols: 6 },
        { ...square('sq_study', { show_quick_states: true }), cols: 6 },
        {
          ...square('sq_living', { show_quick_states: true, quick_state_position: 'beside' }),
          cols: 12,
        },
      ],
    },
    // the extras: the humidity small after the temperature, no hairline, a photo filling its corner, nothing in it
    {
      title: 'Room · square, its second readout, no hairline, a photo, no picture (#343)',
      cards: [
        { ...square('sq_study', { show_second_readout: true }), cols: 6 },
        { ...square('sq_shower', { show_second_readout: true, show_divider: false }), cols: 6 },
        { ...square('sq_living', { show_second_readout: true }), cols: 12 },
        { ...square('sq_gym', { picture_fit: 'cover' }), cols: 6 },
        { ...square('sq_hall', { show_icon: 'never' }), cols: 6 },
      ],
    },
    // what it reads, in an order of its own: the humidity first; the lights on of all
    {
      title: 'Room · square, its own readouts first (#343)',
      cards: [
        {
          ...square('sq_shower', {
            readouts: ['humidity', 'temperature'],
            show_second_readout: true,
          }),
          cols: 6,
        },
        { ...square('sq_living', { readouts: ['lights'] }), cols: 6 },
      ],
    },
    // out of reach: a dash where the figure would be, as tall; a room with nothing in it says so
    {
      title: 'Room · square, out of reach and an empty room (#343)',
      cards: [
        { ...square('sq_landing', { quick_actions: ['lights'] }), cols: 6 },
        { ...square('sq_attic'), cols: 6 },
      ],
    },
    // one a row, as a narrow column (211, 266) or a quarter of a desktop's section draws it: the picture as large as
    // the name and the reading leave it, the circle, the second readout, the states beside their glyphs
    {
      title: 'Room · square, one a row (#343)',
      cards: [
        square('sq_study'),
        square('sq_living', { show_second_readout: true }),
        square('sq_garage', { show_quick_states: true, quick_state_position: 'beside' }),
        square('sq_hall', { show_quick_states: true }),
      ],
    },
    // half a section and a narrow column: what does not hold gives way, the name never squeezed by the picture
    {
      title: 'Room · square in a narrow column (#343)',
      heights: [152, 172, 211, 266],
      cards: [
        ...four(DAILY),
        { ...square('sq_living', { show_quick_states: true }), cols: 6 },
        { ...square('sq_living', { show_second_readout: true }), cols: 6 },
      ],
    },
    // …and in the house's look: the reading beside the circle, the smaller circle, then the reading alone
    {
      title: 'Room · square, the icon look in a narrow column (#343)',
      heights: [152, 172, 211, 266],
      cards: [
        ...DAILY.map((area) => ({ ...icon(area), cols: 6 })),
        { ...icon('sq_living', { show_quick_states: true }), cols: 6 },
        { ...icon('sq_living', { show_second_readout: true }), cols: 6 },
      ],
    },
    {
      title: 'Room · square, the icon look one a row (#343)',
      cards: [
        icon('sq_study'),
        icon('sq_living', { show_second_readout: true }),
        icon('sq_garage', { show_quick_states: true, quick_state_position: 'beside' }),
        icon('sq_hall', { show_quick_states: true }),
      ],
    },
    // the editor: the square's own fields
    {
      title: 'The editor · a square room',
      // the "Edit card" dialog's width; Home Assistant's form, not a card of ours to measure
      width: 560,
      measure: false,
      cards: [{ type: 'custom:pg-editor-card', card: square('sq_study') }],
    },
    {
      title: 'The editor · a square room in the icon look',
      width: 560,
      measure: false,
      cards: [{ type: 'custom:pg-editor-card', card: icon('sq_study') }],
    },
  ],
};
