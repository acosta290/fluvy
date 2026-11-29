import { FluvyWasteCard } from '../../../../packages/cards/src/waste/waste-card.js';
import type { StateSeed } from '../hass.js';
import { NOW, type SheetSpec } from '../scenes.js';

// its chunk lands after the page has drawn: the sheet defines the card from its module, as the Rounds sheet does
if (!customElements.get('fluvy-waste-card'))
  customElements.define('fluvy-waste-card', FluvyWasteCard);

const WASTE = 'custom:fluvy-waste-card';

/**
 * The bins of the sheets' house on Thursday 17 September 2026 at 21:47 (Madrid's zone, the house's), as Afvalwijzer
 * writes them (#282, @Gnomi2's integration): a timestamp sensor a type, its state the collection's midnight in UTC, its
 * days counted when it last updated. Residual on Monday (in 4 days), organic the Monday after (11), paper on Wednesday
 * 14 October (27) and packaging on Friday (8); the textiles' sensor gone since the integration's last update.
 */
const midnight = (day: string): string =>
  new Date(`${day}T00:00:00+02:00`).toISOString().replace('.000Z', '+00:00');
const afvalwijzer = (type: string, day: string, days: number): StateSeed => [
  `sensor.afvalwijzer_${type}`,
  midnight(day),
  {
    friendly_name: `Afvalwijzer ${type}`,
    device_class: 'timestamp',
    days_until_collection_date: days,
    is_collection_date_today: days === 0,
    is_collection_date_tomorrow: days === 1,
    is_collection_date_day_after_tomorrow: days === 2,
    collector: 'mijnafvalwijzer',
  },
];

/** The issue's three, named as his picture names them. */
const RESIDUAL = { entity: 'sensor.afvalwijzer_restafval', name: 'Residual' };
const ORGANIC = { entity: 'sensor.afvalwijzer_gft', name: 'Organic' };
const PAPER = { entity: 'sensor.afvalwijzer_papier', name: 'Paper' };
const PACKAGING = { entity: 'sensor.afvalwijzer_pmd', name: 'Packaging' };
/** Every card's clock stands at the sheets' moment, unless it says another of its own. */
const AT = NOW.toISOString();
/**
 * The reminder's two moments on the house's wall, written with its offset (Madrid's in September) so the browser's own
 * zone never moves them: the evening before residual's Monday, and that Monday's morning before 08:00.
 */
const EVENING = '2026-09-20T20:15:00+02:00';
const MORNING = '2026-09-21T06:40:00+02:00';
const HOME = { type: WASTE, subtitle: 'Home', _now: AT, types: [RESIDUAL, ORGANIC, PAPER] };

/**
 * The issue's own moment: Thursday 26 November 2026 at 22:43, his picture's (in the Netherlands' zone, an hour after
 * UTC, as Madrid's): residual on Monday 30 November, organic on Monday 7 December, paper on Wednesday 23 December. At
 * 22:43 the collection at midnight four days on is "in 4 days", never the 3 its hours round to.
 */
const ISSUE = '2026-11-26T22:43:00+01:00';
const winter = (day: string): string =>
  new Date(`${day}T00:00:00+01:00`).toISOString().replace('.000Z', '+00:00');
const PICTURE = {
  type: WASTE,
  subtitle: 'Home',
  _now: ISSUE,
  types: [
    { entity: 'sensor.home_restafval', name: 'Residual' },
    { entity: 'sensor.home_gft', name: 'Organic' },
    { entity: 'sensor.home_papier', name: 'Paper' },
  ],
};

/** The evening before residual's Monday at the issue's, on the house's wall. */
const SUNDAY = '2026-11-29T20:15:00+01:00';

/**
 * The issue's three in colours of the person's own (the owner's review of 1.27: "if someone wants a yellow and not a
 * blue"): residual a brown as a hex and paper a yellow as rgb, each worn as typed, organic Home Assistant's purple in
 * the palette's tone of it; the line ahead four weeks long, so each has its marker on it.
 */
const OWN = {
  ...PICTURE,
  days: 28,
  types: [
    { entity: 'sensor.home_restafval', name: 'Residual', color: '#8b5a2b' },
    { entity: 'sensor.home_gft', name: 'Organic', color: 'purple' },
    { entity: 'sensor.home_papier', name: 'Paper', color: 'rgb(255, 204, 0)' },
  ],
};

/**
 * A council in England on Waste Collection Schedule: one sensor for every bin (`details_format: upcoming`, the dates
 * and what goes out then, `add_days_to`), its state its own sentence; and the same council's calendar.
 */
const COUNCIL = 'sensor.bin_collection';
const BIN_DAYS = 'calendar.bin_days';
const SEPTEMBER = (day: number): string => `2026-09-${String(day).padStart(2, '0')}`;
const OCTOBER = (day: number): string => `2026-10-${String(day).padStart(2, '0')}`;
/** The calendar's collections: general waste on Tuesdays, recycling every other Friday, garden waste every other
 * Tuesday. */
const CALENDAR: readonly (readonly [day: string, summary: string])[] = [
  [SEPTEMBER(22), 'General waste'],
  [SEPTEMBER(22), 'Garden waste'],
  [SEPTEMBER(25), 'Recycling'],
  [SEPTEMBER(29), 'General waste'],
  [OCTOBER(6), 'General waste'],
  [OCTOBER(6), 'Garden waste'],
  [OCTOBER(9), 'Recycling'],
  [OCTOBER(13), 'General waste'],
];

export const sheet: SheetSpec = {
  states: [
    afvalwijzer('restafval', SEPTEMBER(21), 4),
    afvalwijzer('gft', SEPTEMBER(28), 11),
    afvalwijzer('papier', OCTOBER(14), 27),
    afvalwijzer('pmd', SEPTEMBER(25), 8),
    [
      'sensor.afvalwijzer_textiel',
      'unavailable',
      { friendly_name: 'Afvalwijzer textiel', restored: true },
    ],
    // the issue's moment's sensors (see `PICTURE`)
    [
      'sensor.home_restafval',
      winter('2026-11-30'),
      { friendly_name: 'Restafval', device_class: 'timestamp', days_until_collection_date: 4 },
    ],
    [
      'sensor.home_gft',
      winter('2026-12-07'),
      { friendly_name: 'GFT', device_class: 'timestamp', days_until_collection_date: 11 },
    ],
    [
      'sensor.home_papier',
      winter('2026-12-23'),
      { friendly_name: 'Papier', device_class: 'timestamp', days_until_collection_date: 27 },
    ],
    [
      COUNCIL,
      'General waste, Garden waste in 5 days',
      {
        friendly_name: 'Bin collection',
        [SEPTEMBER(22)]: 'General waste, Garden waste',
        [SEPTEMBER(25)]: 'Recycling',
        [SEPTEMBER(29)]: 'General waste',
        [OCTOBER(6)]: 'General waste, Garden waste',
        daysTo: 5,
        attribution: 'Last update: 09/17/26 06:00:12',
      },
    ],
    // Garbage Collection: its state says later (2), its next date and its days
    [
      'sensor.glass',
      '2',
      {
        friendly_name: 'Glass',
        next_date: '2026-10-02T00:00:00+02:00',
        days: 15,
        last_collection: null,
        device_class: 'garbage_collection__schedule',
      },
    ],
    // a date helper for what goes once a year
    [
      'input_datetime.christmas_trees',
      '2027-01-09',
      {
        friendly_name: 'Christmas trees',
        has_date: true,
        has_time: false,
        year: 2027,
        month: 1,
        day: 9,
      },
    ],
    // a template sensor that says words no date is read from
    ['sensor.bulky_waste', 'On request', { friendly_name: 'Bulky waste' }],
    [BIN_DAYS, 'off', { friendly_name: 'Bin days', message: 'General waste', all_day: true }],
    ['calendar.bin_days_offline', 'unavailable', { friendly_name: 'Bin days' }],
  ],
  api: (method, path) => {
    if (method !== 'GET' || !path.startsWith(`calendars/${BIN_DAYS}?`)) return undefined;
    return CALENDAR.map(([day, summary]) => {
      const next = new Date(`${day}T12:00:00Z`);
      next.setUTCDate(next.getUTCDate() + 1);
      return {
        summary,
        start: { date: day },
        end: { date: next.toISOString().slice(0, 10) },
        uid: `${day}-${summary}`,
      };
    });
  },
  frames: [
    // the issue's picture (282-3), at its own moment: its head with the place, the next collection, the next two
    // weeks with their markers, a row a type washed in its colour
    { title: 'The issue’s picture', cards: [PICTURE] },
    // each type in a colour of the person's own: a hex and rgb as typed, a name in the palette's tone; then as named
    { title: 'Colours of your own', cards: [OWN] },
    { title: 'Colours as named', cards: [{ ...OWN, exact_colors: true }] },
    // the evening before residual's Monday, put out in its brown; organic's and paper's tiles in theirs
    {
      title: 'Colours of your own, the evening before',
      cards: [
        { ...OWN, variant: 'compact', reminder: true, _now: SUNDAY },
        { ...OWN, variant: 'tile', types: OWN.types.slice(1, 2), cols: 6 },
        { ...OWN, variant: 'tile', types: OWN.types.slice(2), cols: 6 },
      ],
    },
    // the same bins on the sheets' evening, with packaging on Friday
    {
      title: 'Collection days',
      cards: [{ ...HOME, types: [RESIDUAL, ORGANIC, PAPER, PACKAGING] }],
    },
    // its head and the next collection alone; a tile beside another, each half a section
    { title: 'Compact', cards: [{ ...HOME, variant: 'compact' }] },
    {
      title: 'Tiles',
      cards: [
        { ...HOME, variant: 'tile', cols: 6 },
        { ...HOME, variant: 'tile', types: [ORGANIC, PAPER], cols: 6 },
      ],
    },
    // the evening before: put out tonight, on the panel and on the tile; the morning of, until 08:00
    {
      title: 'The reminder',
      cards: [
        { ...HOME, reminder: true, _now: EVENING },
        { ...HOME, variant: 'tile', reminder: true, _now: EVENING, cols: 6 },
        {
          ...HOME,
          variant: 'tile',
          reminder: true,
          reminder_until: '08:00',
          _now: MORNING,
          cols: 6,
        },
      ],
    },
    // the next collection hidden: the reminder says itself in the head's line
    {
      title: 'The reminder in the head',
      cards: [{ ...HOME, reminder: true, show_next: false, _now: EVENING }],
    },
    // a council's one sensor of every bin (Waste Collection Schedule), each type told by its words; two the same day
    {
      title: 'Waste Collection Schedule',
      cards: [
        {
          type: WASTE,
          title: 'Bin day',
          subtitle: 'Hartley Road',
          _now: AT,
          types: [
            { entity: COUNCIL, match: 'General waste' },
            { entity: COUNCIL, match: 'Recycling' },
            { entity: COUNCIL, match: 'Garden waste' },
          ],
        },
      ],
    },
    // the council's bins in their own colours as named: the black one still has its marker on a dark card's line
    {
      title: 'Black, blue and brown bins',
      cards: [
        {
          type: WASTE,
          title: 'Bin day',
          subtitle: 'Hartley Road',
          _now: AT,
          exact_colors: true,
          types: [
            { entity: COUNCIL, match: 'General waste', color: 'black' },
            { entity: COUNCIL, match: 'Recycling', color: '#1e5aa8' },
            { entity: COUNCIL, match: 'Garden waste', color: '#6d4c41' },
          ],
        },
      ],
    },
    // the same council's calendar: each type by the words of its events
    {
      title: 'A calendar',
      cards: [
        {
          type: WASTE,
          title: 'Bin day',
          subtitle: 'Hartley Road',
          _now: AT,
          days: 21,
          types: [
            { entity: BIN_DAYS, match: 'General' },
            { entity: BIN_DAYS, match: 'Recycling' },
            { entity: BIN_DAYS, match: 'Garden' },
          ],
        },
      ],
    },
    // Garbage Collection, a date helper with its own icon and colour, the date at the rows' ends, the order as written
    {
      title: 'Dates at the ends, as written',
      cards: [
        {
          ...HOME,
          label: 'date',
          sort: 'none',
          show_timeline: false,
          types: [
            PAPER,
            'sensor.glass',
            { entity: 'input_datetime.christmas_trees', icon: 'fluvy:tree', color: 'red' },
            RESIDUAL,
          ],
        },
      ],
    },
    // what cannot be read says so: words no date is read from, a sensor gone, a calendar out of reach
    {
      title: 'What cannot be read',
      cards: [
        {
          ...HOME,
          show_next: false,
          types: [
            RESIDUAL,
            'sensor.bulky_waste',
            'sensor.afvalwijzer_textiel',
            { entity: 'calendar.bin_days_offline', match: 'Recycling' },
          ],
        },
      ],
    },
    // half a section: the parts keep their heights, the words give way
    {
      title: 'Halves',
      heights: [152, 172],
      cards: [
        { ...HOME, cols: 6 },
        { ...HOME, variant: 'compact', reminder: true, _now: EVENING, cols: 6 },
      ],
    },
    // a desktop's section: the card, the compact card and two tiles
    {
      title: 'On a desktop · 1400',
      width: 1400,
      cards: [
        { ...HOME, types: [RESIDUAL, ORGANIC, PAPER, PACKAGING], cols: 4 },
        { ...HOME, variant: 'compact', cols: 4 },
        { ...HOME, variant: 'tile', cols: 4 },
        { ...HOME, variant: 'tile', reminder: true, _now: EVENING, cols: 4 },
      ],
    },
    // none yet: the panel and its hint
    { title: 'None yet', cards: [{ type: WASTE, _now: AT, types: [] }] },
    // the editor (1.27): its head, what it shows and its reminder, its look and its taps, the types under the form
    {
      title: 'The editor · the bins, their reminder',
      // the "Edit card" dialog's width; Home Assistant's form, not a card of ours to measure
      width: 560,
      measure: false,
      cards: [
        {
          type: 'custom:pg-editor-card',
          card: { ...HOME, reminder: true, reminder_until: '07:00:00' },
        },
      ],
    },
  ],
};
