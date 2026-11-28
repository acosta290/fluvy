// @vitest-environment happy-dom
import type { HomeAssistant, LovelaceCardConfig } from '@fluvy/core';
import { afterEach, describe, expect, it } from 'vitest';
import { hass as house } from '../shared/fixtures/house.js';
import { FluvyEvChargerCard } from './ev-charger-card.js';

if (!customElements.get('fluvy-ev-charger-card'))
  customElements.define('fluvy-ev-charger-card', FluvyEvChargerCard);

/** The house with a car charging on its charger: 7.4 kW, its status a sensor's word. */
const hass = {
  ...house,
  states: {
    ...house.states,
    'sensor.wallbox_power': {
      entity_id: 'sensor.wallbox_power',
      state: '7400',
      attributes: { unit_of_measurement: 'W', device_class: 'power', friendly_name: 'Wallbox' },
    },
    'sensor.wallbox_status': {
      entity_id: 'sensor.wallbox_status',
      state: 'Charging',
      attributes: { friendly_name: 'Wallbox status' },
    },
  },
} as unknown as HomeAssistant;

type Mounted = FluvyEvChargerCard & { updateComplete: Promise<boolean> };

/** The line under the charger's name, as its config asks. */
async function line(config: Record<string, unknown>): Promise<string> {
  const card = document.createElement('fluvy-ev-charger-card') as Mounted;
  card.setConfig({
    type: 'custom:fluvy-ev-charger-card',
    entity: 'sensor.wallbox_power',
    status: 'sensor.wallbox_status',
    vehicle: 'Model Y',
    ...config,
  } as LovelaceCardConfig);
  card.hass = hass;
  (card as unknown as { width: number }).width = 360;
  document.body.append(card);
  await card.updateComplete;
  return (card.shadowRoot?.querySelector('.fv-card__sub')?.textContent ?? '').trim();
}

afterEach(() => document.body.replaceChildren());

describe('the car charger’s head', () => {
  it('says its status and the car’s name, else the line its config gives (`subtitle`), none for an empty one', async () => {
    expect(await line({})).toBe('Charging · Model Y');
    expect(await line({ subtitle: 'Garage, the left bay' })).toBe('Garage, the left bay');
    // an entity's state, as every card's line reads it
    expect(await line({ subtitle: 'sensor.wallbox_status' })).toBe('Charging');
    expect(await line({ subtitle: '' })).toBe('');
  });
});
