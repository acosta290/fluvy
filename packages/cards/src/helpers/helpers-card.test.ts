// @vitest-environment happy-dom
import type { HassEntity, HomeAssistant } from '@fluvy/core';
import { afterEach, describe, expect, it } from 'vitest';
import { FluvyHelpersCard } from './helpers-card.js';

if (!customElements.get('fluvy-helpers-card'))
  customElements.define('fluvy-helpers-card', FluvyHelpersCard);

/*
 * #317: the Helpers card's head as every list's: its circle in its tone while a helper that can be on is (a guest
 * mode, a timer that runs), neutral while none is; a card of values alone (numbers, choices, dates) keeps its tone.
 */

const state = (entity_id: string, value: string, attributes: Record<string, unknown> = {}) =>
  ({
    entity_id,
    state: value,
    attributes: { friendly_name: entity_id.split('.')[1], ...attributes },
    last_changed: '',
    last_updated: '',
  }) as HassEntity;
const house = (guests: string, timer: string) =>
  ({
    language: 'en',
    locale: { language: 'en', number_format: 'language', time_format: '24' },
    states: Object.fromEntries(
      [
        state('input_boolean.guests', guests),
        state('timer.laundry', timer, { duration: '0:45:00' }),
        state('input_number.comfort', '21.5', { min: 5, max: 30, step: 0.5, mode: 'slider' }),
        state('input_select.mode', 'Home', { options: ['Home', 'Away'] }),
      ].map((one) => [one.entity_id, one]),
    ),
    entities: {},
    devices: {},
    areas: {},
  }) as unknown as HomeAssistant;

describe('the Helpers card’s head (#317)', () => {
  afterEach(() => document.body.replaceChildren());

  async function circle(rows: readonly string[], hass: HomeAssistant): Promise<string> {
    const card = document.createElement('fluvy-helpers-card') as FluvyHelpersCard;
    card.setConfig({ type: 'custom:fluvy-helpers-card', title: 'House', rows });
    card.hass = hass;
    document.body.append(card);
    await card.updateComplete;
    return [...(card.shadowRoot!.querySelector('.fv-card__head .fv-ico')?.classList ?? [])]
      .filter((name) => name.startsWith('fv-ico--'))
      .join(' ');
  }

  it('wears its tone while a helper is on, and is neutral while none is', async () => {
    const all = [
      'input_boolean.guests',
      'timer.laundry',
      'input_number.comfort',
      'input_select.mode',
    ];
    expect(await circle(all, house('off', 'idle'))).toBe('fv-ico--neutral');
    expect(await circle(all, house('off', 'active'))).toBe('fv-ico--accent');
    expect(await circle(all, house('on', 'idle'))).toBe('fv-ico--accent');
  });

  it('keeps its tone over values alone, which have no off to say', async () => {
    expect(await circle(['input_number.comfort', 'input_select.mode'], house('off', 'idle'))).toBe(
      'fv-ico--accent',
    );
  });
});
