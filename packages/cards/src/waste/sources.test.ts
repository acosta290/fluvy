import { resolveEntity, type HomeAssistant } from '@fluvy/core';
import { describe, expect, it } from 'vitest';
import { toEvents } from '../calendar/events.js';
import { kindOf } from './kinds.js';
import { calendarListed, coming, dayAt, dayOf, lists, sensorDays, wallDay } from './sources.js';

/*
 * What a waste type's entity says of its collections (#282), as the three integrations the issue names write their
 * sensors (read from their own code: Afvalwijzer's `sensor_provider.py`, Waste Collection Schedule's `sensor.py`,
 * Garbage Collection's `sensor.py`), a date helper and a calendar. The house is in Amsterdam.
 */

const AMSTERDAM = 'Europe/Amsterdam';
/** Thursday 26 November 2026, the issue's picture's day. */
const TODAY = dayAt(2026, 11, 26);
const day = (month: number, date: number): number => dayAt(2026, month, date);

const view = (state: string, attributes: Record<string, unknown> = {}, id = 'sensor.bin') =>
  resolveEntity(
    {
      states: {
        [id]: {
          entity_id: id,
          state,
          attributes,
          last_changed: '',
          last_updated: '',
          context: { id: '', parent_id: null, user_id: null },
        },
      },
      entities: {},
      devices: {},
      areas: {},
    } as unknown as HomeAssistant,
    id,
  );

describe('the days a waste type is collected on (#282)', () => {
  it('reads a date, a time in a zone on the house’s wall, a time in none as written, and nothing else', () => {
    expect(dayOf('2026-11-30', AMSTERDAM)).toBe(day(11, 30));
    // a timestamp sensor's state is written in UTC: 23:00Z is midnight in Amsterdam, the next day
    expect(dayOf('2026-11-29T23:00:00+00:00', AMSTERDAM)).toBe(day(11, 30));
    expect(dayOf('2026-11-30T00:00:00+01:00', AMSTERDAM)).toBe(day(11, 30));
    // a date helper's date and time, in no zone
    expect(dayOf('2026-11-30 00:00:00', AMSTERDAM)).toBe(day(11, 30));
    expect(dayOf('2026-11-31', AMSTERDAM)).toBeUndefined();
    expect(dayOf('geen', AMSTERDAM)).toBeUndefined();
    expect(dayOf(4, AMSTERDAM)).toBeUndefined();
  });

  it('counts calendar days: at 22:43 the collection at midnight four days on is four days away', () => {
    const { day: today, minute } = wallDay(new Date('2026-11-26T22:43:00+01:00'), AMSTERDAM);
    expect(today).toBe(TODAY);
    expect(minute).toBe(22 * 60 + 43);
    expect((dayOf('2026-11-29T23:00:00+00:00', AMSTERDAM)! - today) / 86_400_000).toBe(4);
  });

  it('reads Afvalwijzer: its date first, its count where its state says none ("geen")', () => {
    const attributes = { days_until_collection_date: 3, is_collection_date_today: false };
    expect(sensorDays(view('2026-11-29T23:00:00+00:00', attributes), TODAY, AMSTERDAM)).toEqual([
      day(11, 30),
    ]);
    // the count is a day old once the day has turned: the date wins
    expect(sensorDays(view('2026-11-30', attributes), TODAY, AMSTERDAM)).toEqual([day(11, 30)]);
    expect(sensorDays(view('geen', { days_until_collection_date: 4 }), TODAY, AMSTERDAM)).toEqual([
      day(11, 30),
    ]);
    expect(
      sensorDays(view('geen', { days_until_collection_date: null }), TODAY, AMSTERDAM),
    ).toEqual([]);
  });

  it('reads Garbage Collection: its state says later (2), its next date says when', () => {
    const glass = view('2', { next_date: '2026-11-30T00:00:00+01:00', days: 4 });
    expect(sensorDays(glass, TODAY, AMSTERDAM)).toEqual([day(11, 30)]);
    expect(sensorDays(view('1', { next_date: null, days: 1 }), TODAY, AMSTERDAM)).toEqual([
      day(11, 27),
    ]);
  });

  it('reads Waste Collection Schedule’s details, each type by its words: upcoming, appointment types, generic', () => {
    const upcoming = view('Restafval, GFT in 4 days', {
      '2026-11-30': 'Restafval, GFT',
      '2026-12-07': 'GFT',
      '2026-12-23': 'Papier',
      daysTo: 4,
      attribution: 'Last update: 11/26/26 06:00:12',
    });
    expect(lists(upcoming.stateObj!.attributes)).toBe(true);
    expect(sensorDays(upcoming, TODAY, AMSTERDAM, 'gft')).toEqual([day(11, 30), day(12, 7)]);
    expect(sensorDays(upcoming, TODAY, AMSTERDAM, 'Papier')).toEqual([day(12, 23)]);
    expect(sensorDays(upcoming, TODAY, AMSTERDAM)).toEqual([day(11, 30), day(12, 7), day(12, 23)]);
    const types = view('Papier in 27 days', { Restafval: '2026-11-30', Papier: '2026-12-23' });
    expect(sensorDays(types, TODAY, AMSTERDAM, 'papier')).toEqual([day(12, 23)]);
    const generic = view('Restafval in 4 days', {
      types: ['Restafval', 'Papier'],
      upcoming: [
        { date: '2026-11-30', type: 'Restafval', icon: 'mdi:trash-can', picture: null },
        { date: '2026-12-23', type: 'Papier', icon: 'mdi:newspaper', picture: null },
      ],
    });
    expect(sensorDays(generic, TODAY, AMSTERDAM, 'Restafval')).toEqual([day(11, 30)]);
    // its days counted (`add_days_to`) where it lists none
    expect(sensorDays(view('Restafval in 4 days', { daysTo: 4 }), TODAY, AMSTERDAM)).toEqual([
      day(11, 30),
    ]);
    expect(lists({ daysTo: 4 })).toBe(false);
  });

  it('reads a whole number of days in its state; a date gone by, one out of reach or words say none', () => {
    expect(sensorDays(view('4'), TODAY, AMSTERDAM)).toEqual([day(11, 30)]);
    expect(sensorDays(view('2026-11-25'), TODAY, AMSTERDAM)).toEqual([]);
    expect(sensorDays(view('unavailable'), TODAY, AMSTERDAM)).toEqual([]);
    expect(sensorDays(view('On request'), TODAY, AMSTERDAM)).toEqual([]);
    expect(sensorDays(view('2.5'), TODAY, AMSTERDAM)).toEqual([]);
  });

  it('reads a calendar’s events by their words: an all-day event on its date, a timed one on the house’s wall', () => {
    const events = toEvents('calendar.afval', [
      { summary: 'Restafval', start: { date: '2026-11-30' }, end: { date: '2026-12-01' } },
      { summary: 'GFT', start: { date: '2026-11-25' }, end: { date: '2026-11-26' } },
      {
        summary: 'GFT-afval',
        start: { dateTime: '2026-12-07T06:00:00+01:00' },
        end: { dateTime: '2026-12-07T07:00:00+01:00' },
      },
    ]);
    const listed = calendarListed(events, AMSTERDAM);
    expect(coming(listed, TODAY, 'gft')).toEqual([{ day: day(12, 7), words: 'GFT-afval' }]);
    expect(coming(listed, TODAY, undefined).map(({ words }) => words)).toEqual([
      'Restafval',
      'GFT-afval',
    ]);
  });

  it('tells a type’s kind by its name first, then its id, in the languages the house speaks', () => {
    expect(kindOf('Restafval').glyph).toBe('trash');
    expect(kindOf('GFT')).toEqual({ glyph: 'leaf', color: 'green' });
    expect(kindOf('Papier en karton')).toEqual({ glyph: 'wastePaper', color: 'blue' });
    expect(kindOf('PMD')).toEqual({ glyph: 'wasteBottle', color: 'yellow' });
    expect(kindOf('Altglas')).toEqual({ glyph: 'wasteGlass', color: 'teal' });
    expect(kindOf('Biomüll').color).toBe('green');
    expect(kindOf('Organic', 'sensor.garbage_paper').color).toBe('green');
    expect(kindOf('Kerstbomen', 'sensor.afvalwijzer_kerstbomen')).toEqual({ glyph: 'trash' });
    expect(kindOf('Bin', 'sensor.waste_paper').color).toBe('blue');
    // recycling: the outdoors' arrows, unless it is one kind's ("paper recycling"); mixed, no bin
    expect(kindOf('Recycling')).toEqual({ glyph: 'fluvy:recycle', color: 'blue' });
    expect(kindOf('Mixed recycling').glyph).toBe('fluvy:recycle');
    expect(kindOf('Paper recycling').glyph).toBe('wastePaper');
    expect(kindOf('Wertstofftonne').glyph).toBe('fluvy:recycle');
  });
});
