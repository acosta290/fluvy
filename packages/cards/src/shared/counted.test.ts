import { resolveEntity, type HomeAssistant } from '@fluvy/core';
import { describe, expect, it } from 'vitest';
import { counted, isWorking, listTone, setTone } from './counted.js';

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
