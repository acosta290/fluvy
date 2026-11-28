import { isTimeZone, wallClock, type EntityView, type HomeAssistant } from '@fluvy/core';
import type { CalEvent } from '../calendar/events.js';

/*
 * What a waste type's entity says of its collections (#282), read and never guessed. A day is the instant of its UTC
 * midnight (`dayAt`), so two days are whole days apart whatever the daylight saving, and "in 4 days" counts calendar
 * days: at 22:43 a collection at 00:00 four days on is in 4 days, where the hours between them round to 3. Days are
 * the house's (`wallZone`): a collection happens where the bins are, whichever screen shows it.
 *
 * A sensor, in this order, the first that reads:
 *   1. its state, a date (`2026-11-30`) or a date and time (`2026-11-30T00:00:00+01:00`, `2026-11-30 00:00:00`): a
 *      date or a timestamp sensor, a date helper, Afvalwijzer's sensors;
 *   2. its `next_date` (Garbage Collection, whose state says 0, 1 or 2 for today, tomorrow and later);
 *   3. the dates it lists (Waste Collection Schedule's details): an attribute named by a date that says its types
 *      (`upcoming`), one named by a type that says its date (`appointment_types`), or its `upcoming` list of
 *      collections (`generic`), those that say `match`;
 *   4. the days it counts: `days_until_collection_date` (Afvalwijzer), `daysTo` (Waste Collection Schedule's
 *      `add_days_to`), `days` (Garbage Collection);
 *   5. its state, a whole number of days.
 * A date is read before a count: an integration counts its days when it updates, and a day later they are one too many.
 * A calendar's coming events are its collections, by their words (`calendarDays`).
 */

export const DAY = 86_400_000;

/** A calendar day as an instant: its UTC midnight. */
export const dayAt = (year: number, month: number, day: number): number =>
  Date.UTC(year, month - 1, day);

/** The zone the house's days are counted in: Home Assistant's own, the browser's where it names none this one knows. */
export function wallZone(hass: HomeAssistant | undefined): string | undefined {
  const zone = hass?.config?.time_zone;
  return typeof zone === 'string' && isTimeZone(zone) ? zone : undefined;
}

/** The day it is at `at` on a wall of `zone` (the browser's without one), and the minute of that day. */
export function wallDay(
  at: Date,
  zone: string | undefined,
): { readonly day: number; readonly minute: number } {
  const wall = wallClock(at, zone);
  return { day: dayAt(wall.year, wall.month, wall.day), minute: wall.hour * 60 + wall.minute };
}

/** A date as Home Assistant and its integrations write one: the date alone, or a time after it, in a zone or none. */
const DATE =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?)?$/;

/**
 * The day a text says: a date's own; a time in a zone of its own, the day it is then on the house's wall (a timestamp
 * sensor's state is written in UTC: 23:00Z is midnight in Amsterdam); a time in none, the day as written. None for
 * anything else, a date that does not exist included (the 31st of a month of 30).
 */
export function dayOf(text: unknown, zone: string | undefined): number | undefined {
  const found = typeof text === 'string' ? DATE.exec(text.trim()) : null;
  if (!found) return undefined;
  if (found[4]) {
    const at = new Date(found[0].replace(' ', 'T'));
    return Number.isFinite(at.getTime()) ? wallDay(at, zone).day : undefined;
  }
  const [year, month, day] = [Number(found[1]), Number(found[2]), Number(found[3])];
  const at = new Date(dayAt(year, month, day));
  return at.getUTCDate() === day && at.getUTCMonth() === month - 1 ? at.getTime() : undefined;
}

/** A collection an entity lists: its day, and the words that say what is collected then. */
export interface Listed {
  readonly day: number;
  readonly words: string;
}

/** Of `listed`, those from `today` on whose words say `match` (in any case; all without one), soonest first. */
export function coming(
  listed: readonly Listed[],
  today: number,
  match: string | undefined,
): Listed[] {
  const word = match?.trim().toLocaleLowerCase();
  return listed
    .filter(({ day, words }) => day >= today && (!word || words.toLocaleLowerCase().includes(word)))
    .sort((a, b) => a.day - b.day);
}

/** An attribute that names a date alone: `2026-12-01`. */
const DATE_ALONE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The collections a sensor lists in its attributes, as Waste Collection Schedule writes its details: each date with
 * the types collected then, each type with its date, or a list of collections with their `date` and `type`.
 */
function listedIn(attributes: Readonly<Record<string, unknown>>): Listed[] {
  const listed: Listed[] = [];
  const add = (date: unknown, words: unknown): void => {
    const day = typeof date === 'string' && DATE_ALONE.test(date) ? dayOf(date, undefined) : NaN;
    if (Number.isFinite(day) && typeof words === 'string')
      listed.push({ day: day as number, words });
  };
  for (const [key, value] of Object.entries(attributes)) {
    add(key, value);
    add(value, key);
  }
  const upcoming = attributes['upcoming'];
  if (Array.isArray(upcoming))
    for (const one of upcoming as readonly (Readonly<Record<string, unknown>> | null)[])
      add(one?.['date'], one?.['type']);
  return listed;
}

/** Whether a sensor's attributes list its collections (`listedIn`): where a type's `match` acts. */
export const lists = (attributes: Readonly<Record<string, unknown>>): boolean =>
  listedIn(attributes).length > 0;

/** The attributes an integration counts its days to a collection in. */
const COUNTS = ['days_until_collection_date', 'daysTo', 'days'] as const;

/**
 * The days a sensor says its type is collected on from `today`, soonest first (see the order above): none for one out
 * of reach, one that says neither a date nor a whole number of days, or one whose date has passed (an integration
 * that has not updated yet).
 */
export function sensorDays(
  view: EntityView,
  today: number,
  zone: string | undefined,
  match?: string,
): number[] {
  if (view.status !== 'ok' || !view.stateObj) return [];
  const { attributes } = view.stateObj;
  const dated = dayOf(view.state, zone) ?? dayOf(attributes['next_date'], zone);
  if (dated !== undefined) return dated >= today ? [dated] : [];
  const listed = coming(listedIn(attributes), today, match);
  if (listed.length) return [...new Set(listed.map(({ day }) => day))];
  const counted = [...COUNTS.map((key) => attributes[key]), view.number].find(
    (days): days is number => typeof days === 'number' && Number.isInteger(days),
  );
  return counted === undefined || counted < 0 ? [] : [today + counted * DAY];
}

/**
 * A calendar's events as collections: each on the day it starts — a day's own for one that lasts all day, the house's
 * wall's for one at a time — told by its summary.
 */
export const calendarListed = (events: readonly CalEvent[], zone: string | undefined): Listed[] =>
  events.map(({ start, allDay, summary }) => ({
    day: allDay
      ? dayAt(start.getFullYear(), start.getMonth() + 1, start.getDate())
      : wallDay(start, zone).day,
    words: summary,
  }));
