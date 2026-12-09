import {
  dateFormat,
  formatDate,
  houseZone,
  localize,
  plural,
  strings,
  wallClock,
  type HomeAssistant,
} from '@fluvy/core';
import type { Period, Range } from './period.js';

const p = strings('energy-period');
const bars = strings('history-bars');

const DAY = 86_400_000;

/** The house's dates of `options` (without a zone): in its language, on its clock. */
export function houseDates(
  hass: HomeAssistant | undefined,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  const zone = houseZone(hass);
  return dateFormat(hass?.language ?? 'en', { ...options, ...(zone ? { timeZone: zone } : {}) });
}

/**
 * A range in words, as a card following a date picker heads itself: "Today", "Yesterday", "24 Oct", "17 – 23 Sep",
 * "September", "2026", "17 Sep – 3 Oct" — on the house's clock, in its language, the year said only when it is not
 * this one. The end is the last day's last moment (23:59:59.999, as Home Assistant sets it) or a midnight: either way
 * the last day is the one the moment before it falls on.
 */
export function rangeWords(hass: HomeAssistant | undefined, range: Range, now: Date): string {
  const zone = houseZone(hass);
  const end = new Date((range.end ?? now).getTime() - 1);
  const first = wallClock(range.start, zone);
  const last = wallClock(end, zone);
  const today = wallClock(now, zone);
  const dayOf = (c: { year: number; month: number; day: number }): number =>
    Date.UTC(c.year, c.month - 1, c.day);
  const year: Intl.DateTimeFormatOptions =
    first.year === today.year && last.year === today.year ? {} : { year: 'numeric' };
  const words = (options: Intl.DateTimeFormatOptions, span = false): string => {
    const format = houseDates(hass, { ...options, ...year });
    if (!span) return format.format(range.start);
    return typeof format.formatRange === 'function'
      ? format.formatRange(range.start, end)
      : `${format.format(range.start)} – ${format.format(end)}`;
  };
  if (dayOf(first) === dayOf(last)) {
    if (dayOf(first) === dayOf(today)) return localize(hass, 'common.today');
    if (dayOf(first) === dayOf(today) - DAY) return p(hass, 'yesterday');
    return words({ day: 'numeric', month: 'short' });
  }
  const lastOfMonth = new Date(Date.UTC(last.year, last.month, 0)).getUTCDate() === last.day;
  if (first.day === 1 && lastOfMonth) {
    if (first.year === last.year && first.month === 1 && last.month === 12)
      return String(first.year);
    if (first.year === last.year && first.month === last.month) return words({ month: 'long' });
    return words({ month: 'short' }, true);
  }
  return words({ day: 'numeric', month: 'short' }, true);
}

/**
 * A card's own period in shorter words, for a head too narrow for its own ("Since midnight", "Last 7 days"): "Today",
 * "7 days"; a month's are short already.
 */
export const periodShorter = (hass: HomeAssistant | undefined, period: Period): string[] =>
  period === 'day'
    ? [localize(hass, 'common.today')]
    : period === 'week'
      ? [plural(hass, 'page.days', 7)]
      : [];

/** What a bucket of a chart holds: a day, a week, a month. */
export type Grain = 'day' | 'week' | 'month';

/** A bucket's grain by its length: a calendar month runs 28 days or more, a week 7 (a clock change either way). */
export const grainOf = (length: number): Grain =>
  length >= 27 * DAY ? 'month' : length >= 6 * DAY ? 'week' : 'day';

/** The days from `start` to the day `last` is in, by their dates ("5–11 Oct", "30 Sep – 1 Oct"). */
function daysWords(hass: HomeAssistant | undefined, start: number, last: number): string {
  const format = houseDates(hass, { day: 'numeric', month: 'short' });
  return typeof format.formatRange === 'function'
    ? format.formatRange(start, last)
    : `${format.format(start)} – ${format.format(last)}`;
}

/**
 * A bucket in words (#305), as a chart says where it is read: a month by its month and year ("October 2026", or "Oct
 * 2026" where `fits` says the long one does not hold), a week by its days ("5–11 Oct"), a day by its date ("Thu 1
 * Oct"), several days a slot (to `end`) by theirs ("16–17 Sep", today's among them where it still runs); the one that
 * holds `now` by its word, as the History bars name theirs ("This month", "This week", "Today"). On the house's clock,
 * in its language.
 */
export function bucketWords(
  hass: HomeAssistant | undefined,
  start: number,
  grain: Grain,
  o: {
    readonly now?: number | undefined;
    readonly end?: number | undefined;
    readonly fits?: (words: string) => boolean;
  } = {},
): string {
  const { now, end } = o;
  const zone = houseZone(hass);
  const at = wallClock(new Date(start), zone);
  const today = now === undefined ? undefined : wallClock(new Date(now), zone);
  const thisMonth = at.year === today?.year && at.month === today.month;
  if (grain === 'month') {
    if (thisMonth) return bars(hass, 'this_month');
    const long = houseDates(hass, { month: 'long', year: 'numeric' }).format(start);
    return !o.fits || o.fits(long)
      ? long
      : houseDates(hass, { month: 'short', year: 'numeric' }).format(start);
  }
  if (grain === 'week') {
    if (now !== undefined && start <= now && now < start + 7 * DAY) return bars(hass, 'this_week');
    // its seventh day by its middle, whatever a clock change did to its midnights
    return daysWords(hass, start, start + 6.5 * DAY);
  }
  // its last day by its middle
  if (end !== undefined && end - start > 1.5 * DAY) return daysWords(hass, start, end - DAY / 2);
  return thisMonth && at.day === today?.day
    ? localize(hass, 'common.today')
    : formatDate(hass, new Date(start), 'short');
}
