import { resolveEntity, type HomeAssistant } from '@fluvy/core';
import { describe, expect, it } from 'vitest';
import { counted, isWorking, listTone, setTone, worksIn } from './counted.js';

const house = (states: Record<string, [string, Record<string, unknown>?]>): HomeAssistant =>
  ({
    states: Object.fromEntries(
      Object.entries(states).map(([entity_id, [state, attributes = {}]]) => [
        entity_id,
        { entity_id, state, attributes, last_changed: '', last_updated: '', context: { id: '' } },
      ]),
    ),
    locale: { language: 'en' },
    language: 'en',
  }) as unknown as HomeAssistant;

describe('what a set counts as on (#300)', () => {
  const hass = house({
    'light.ceiling': ['on'],
    'switch.fan': ['off'],
    'climate.idle': ['heat', { hvac_action: 'idle' }],
    'climate.off_action': ['heat', { hvac_action: 'off' }],
    'climate.heating': ['heat', { hvac_action: 'heating' }],
    'climate.silent': ['heat'],
    'climate.off': ['off'],
    'input_select.mode': ['Comfort'],
    'select.program': ['Eco'],
    'counter.visits': ['3'],
    'todo.shopping': ['2'],
    'input_text.note': ['Back at six'],
    'input_datetime.alarm': ['07:00:00'],
    'date.holiday': ['2026-12-24'],
    'sensor.power': ['120'],
    'media_player.lounge_tv': ['idle', { device_class: 'tv' }],
    'media_player.kitchen': ['paused'],
    'media_player.bedroom': ['idle'],
    'media_player.den_tv': ['standby', { device_class: 'tv' }],
    'switch.porch': ['unavailable'],
  });
  const view = (id: string) => resolveEntity(hass, id);

  it('counts a thermostat waiting in its mode as not on, one heating as on, one that says nothing by its mode', () => {
    expect(isWorking(view('climate.idle'))).toBe(false);
    expect(isWorking(view('climate.off_action'))).toBe(false);
    expect(isWorking(view('climate.heating'))).toBe(true);
    expect(isWorking(view('climate.silent'))).toBe(true);
    expect(isWorking(view('climate.off'))).toBe(false);
    expect(isWorking(view('light.ceiling'))).toBe(true);
  });

  it('counts a value as never on: a choice, a count, words, a date or a time (#317)', () => {
    for (const id of [
      'input_select.mode',
      'select.program',
      'counter.visits',
      'todo.shopping',
      'input_text.note',
      'input_datetime.alarm',
      'date.holiday',
      'sensor.power',
    ])
      expect(isWorking(view(id))).toBe(false);
  });

  it('counts a player while it is on: a television idle at its home screen, one paused; never one idle or asleep (#320)', () => {
    expect(isWorking(view('media_player.lounge_tv'))).toBe(true);
    expect(isWorking(view('media_player.kitchen'))).toBe(true);
    expect(isWorking(view('media_player.bedroom'))).toBe(false);
    expect(isWorking(view('media_player.den_tv'))).toBe(false);
  });

  it('reads the state a tap expects, where it is drawn before Home Assistant says it', () => {
    expect(worksIn(view('switch.fan'), 'on')).toBe(true);
    expect(worksIn(view('light.ceiling'), 'off')).toBe(false);
    expect(worksIn(view('media_player.bedroom'), 'playing')).toBe(true);
    expect(worksIn(view('climate.off'), 'heat')).toBe(true);
    expect(worksIn(view('climate.heating'), 'off')).toBe(false);
    // out of reach, whatever is expected
    expect(worksIn(view('switch.porch'), 'on')).toBe(false);
  });

  it('says a room with its light on and its thermostat idle "1 of 3 on"', () => {
    expect(counted(hass, ['light.ceiling', 'switch.fan', 'climate.idle'], view)).toMatch(/^1 of 3/);
    expect(counted(hass, ['switch.fan', 'climate.idle'], view)).not.toMatch(/ of /);
  });

  it('lights a head in its tone while something is on, else quiet; a list of readings and values keeps it (#317)', () => {
    expect([setTone(true, 'light'), setTone(2, 'light'), setTone(0, 'light')]).toEqual([
      'light',
      'light',
      'neutral',
    ]);
    const tone = (ids: readonly string[]) => listTone(ids.map(view), 'media');
    expect(tone(['switch.fan', 'climate.idle', 'input_select.mode'])).toBe('neutral');
    expect(tone(['switch.fan', 'light.ceiling'])).toBe('media');
    expect(tone(['sensor.power', 'counter.visits', 'date.holiday'])).toBe('media');
    expect(tone([])).toBe('media');
  });
});
