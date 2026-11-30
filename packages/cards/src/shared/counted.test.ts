import { resolveEntity, type HomeAssistant } from '@fluvy/core';
import { describe, expect, it } from 'vitest';
import { counted, isWorking } from './counted.js';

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

  it('says a room with its light on and its thermostat idle "1 of 3 on"', () => {
    expect(counted(hass, ['light.ceiling', 'switch.fan', 'climate.idle'], view)).toMatch(/^1 of 3/);
    expect(counted(hass, ['switch.fan', 'climate.idle'], view)).not.toMatch(/ of /);
  });
});
