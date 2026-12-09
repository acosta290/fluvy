import { ensureLanguage, type HomeAssistant } from '@fluvy/core';
import { describe, expect, it } from 'vitest';
import { bucketWords, grainOf, periodShorter, rangeWords } from './range-words.js';

/** A house on a clock without summer time (Reykjavik's, UTC the year round), read in `language`. */
const house = (language: string): HomeAssistant =>
  ({
    language,
    locale: { language, number_format: 'language', time_format: '24', time_zone: 'server' },
    config: { time_zone: 'Atlantic/Reykjavik' },
  }) as unknown as HomeAssistant;

/** Saturday 24 October 2026, noon. */
const NOW = new Date('2026-10-24T12:00:00Z');

/** A range of whole days on the house's clock, ending as Home Assistant ends one (the last day's last moment). */
const days = (from: string, to = from): { start: Date; end: Date } => ({
  start: new Date(`${from}T00:00:00Z`),
  end: new Date(new Date(`${to}T00:00:00Z`).getTime() + 86_400_000 - 1),
});

describe('rangeWords', () => {
  it('names today and yesterday, then a day by its date, with its year only when it is not this one', () => {
    const en = house('en');
    expect(rangeWords(en, days('2026-10-24'), NOW)).toBe('Today');
    expect(rangeWords(en, days('2026-10-23'), NOW)).toBe('Yesterday');
    expect(rangeWords(en, days('2026-10-22'), NOW)).toMatch(/^Oct 22$|^22 Oct$/);
    expect(rangeWords(en, days('2025-10-24'), NOW)).toContain('2025');
  });

  it('spans days in one month and across months as one range', () => {
    const en = house('en');
    expect(rangeWords(en, days('2026-10-12', '2026-10-18'), NOW)).toMatch(/12.*18/);
    const across = rangeWords(en, days('2026-09-17', '2026-10-03'), NOW);
    expect(across).toMatch(/17/);
    expect(across).toMatch(/Sep/);
    expect(across).toMatch(/Oct/);
  });

  it('a whole month is its name, a whole year its number, several whole months their names', () => {
    const en = house('en');
    expect(rangeWords(en, days('2026-09-01', '2026-09-30'), NOW)).toBe('September');
    expect(rangeWords(en, days('2026-01-01', '2026-12-31'), NOW)).toBe('2026');
    expect(rangeWords(en, days('2025-09-01', '2025-09-30'), NOW)).toContain('2025');
    const quarter = rangeWords(en, days('2026-01-01', '2026-03-31'), NOW);
    expect(quarter).toMatch(/Jan/);
    expect(quarter).toMatch(/Mar/);
  });

  it('a midnight end belongs to the day before it (our own ranges end so)', () => {
    const en = house('en');
    expect(
      rangeWords(
        en,
        { start: new Date('2026-10-23T00:00:00Z'), end: new Date('2026-10-24T00:00:00Z') },
        NOW,
      ),
    ).toBe('Yesterday');
  });

  it('speaks the house’s language', async () => {
    await ensureLanguage('es');
    await ensureLanguage('de');
    const es = house('es');
    expect(rangeWords(es, days('2026-10-24'), NOW)).toBe('Hoy');
    expect(rangeWords(es, days('2026-10-23'), NOW)).toBe('Ayer');
    expect(rangeWords(es, days('2026-09-01', '2026-09-30'), NOW)).toBe('septiembre');
    const de = house('de');
    expect(rangeWords(de, days('2026-10-24'), NOW)).toBe('Heute');
    expect(rangeWords(de, days('2026-10-23'), NOW)).toBe('Gestern');
    expect(rangeWords(de, days('2026-09-01', '2026-09-30'), NOW)).toBe('September');
  });
});

describe('bucketWords (#305)', () => {
  const at = (iso: string): number => Date.parse(iso);

  it('says a month by its month and year, short where the long one does not hold, the running one as this month', () => {
    const en = house('en');
    expect(bucketWords(en, at('2026-09-01T00:00:00Z'), 'month', { now: NOW.getTime() })).toBe(
      'September 2026',
    );
    expect(
      bucketWords(en, at('2026-09-01T00:00:00Z'), 'month', {
        now: NOW.getTime(),
        fits: (words) => words.length <= 10,
      }),
    ).toBe('Sep 2026');
    expect(bucketWords(en, at('2026-10-01T00:00:00Z'), 'month', { now: NOW.getTime() })).toBe(
      'This month',
    );
    // without a now, no bucket is running: the Energy usage card's bubble
    expect(bucketWords(en, at('2026-10-01T00:00:00Z'), 'month')).toBe('October 2026');
  });

  it('says a week by its days, the running one as this week', () => {
    const en = house('en');
    const week = bucketWords(en, at('2026-10-12T00:00:00Z'), 'week', { now: NOW.getTime() });
    expect(week).toMatch(/12/);
    expect(week).toMatch(/18/);
    expect(week).toMatch(/Oct/);
    expect(bucketWords(en, at('2026-10-19T00:00:00Z'), 'week', { now: NOW.getTime() })).toBe(
      'This week',
    );
  });

  it('a week the clocks go forward in ends on its Sunday, not the Monday after', () => {
    const madrid = {
      ...house('en'),
      config: { time_zone: 'Europe/Madrid' },
    } as unknown as HomeAssistant;
    // Monday 23 March 2026 at Madrid's midnight; its Sunday is 23 hours long
    const week = bucketWords(madrid, at('2026-03-22T23:00:00Z'), 'week');
    expect(week).toMatch(/23/);
    expect(week).toMatch(/29/);
    expect(week).not.toMatch(/30/);
  });

  it('says a slot of several days by its days, never by its first alone: the running one with today among them', () => {
    const en = house('en');
    const now = NOW.getTime();
    // a two-day slot that started yesterday and still runs: today's energy is never yesterday's date
    const running = bucketWords(en, at('2026-10-23T00:00:00Z'), 'day', {
      now,
      end: at('2026-10-25T00:00:00Z'),
    });
    expect(running).toMatch(/23/);
    expect(running).toMatch(/24/);
    expect(running).not.toMatch(/Fri|Today/);
    // a seven-day slot of a rolling window, across a month's end, no calendar week: not "This week"
    const seven = bucketWords(en, at('2026-09-28T00:00:00Z'), 'day', {
      now,
      end: at('2026-10-05T00:00:00Z'),
    });
    expect(seven).toMatch(/28/);
    expect(seven).toMatch(/4/);
    expect(seven).toMatch(/Sep/);
    expect(seven).toMatch(/Oct/);
    // one day a slot is its date, or today
    expect(
      bucketWords(en, at('2026-10-24T00:00:00Z'), 'day', { now, end: at('2026-10-25T00:00:00Z') }),
    ).toBe('Today');
  });

  it('says a day by its date, the running one as today', () => {
    const en = house('en');
    expect(bucketWords(en, at('2026-10-22T00:00:00Z'), 'day', { now: NOW.getTime() })).toMatch(
      /Thu.*22|22.*Thu/,
    );
    expect(bucketWords(en, at('2026-10-24T00:00:00Z'), 'day', { now: NOW.getTime() })).toBe(
      'Today',
    );
  });

  it('speaks the house’s language: the issue’s German months', async () => {
    await ensureLanguage('de');
    const de = house('de');
    expect(bucketWords(de, at('2026-09-01T00:00:00Z'), 'month', { now: NOW.getTime() })).toBe(
      'September 2026',
    );
    expect(bucketWords(de, at('2026-10-01T00:00:00Z'), 'month', { now: NOW.getTime() })).toBe(
      'Dieser Monat',
    );
  });

  it('tells a bucket’s grain by its length: a calendar month, a week, a day, a clock change either way', () => {
    const day = 86_400_000;
    expect(grainOf(28 * day)).toBe('month');
    expect(grainOf(31 * day)).toBe('month');
    expect(grainOf(7 * day - 3_600_000)).toBe('week');
    expect(grainOf(day + 3_600_000)).toBe('day');
  });
});

describe('periodShorter', () => {
  it('gives a narrow head a period’s shorter words: the day’s, the week’s; a month’s are short already', () => {
    const en = house('en');
    expect(periodShorter(en, 'day')).toEqual(['Today']);
    expect(periodShorter(en, 'week')).toEqual(['7 days']);
    expect(periodShorter(en, 'month')).toEqual([]);
  });
});
