// @vitest-environment happy-dom
import type { HassEntity, HomeAssistant } from '@fluvy/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HeadFit } from '../energy/head.js';
import { FluvyPeopleCard, type PeopleCardConfig } from './people-card.js';
import { getConfigForm, lists } from './people-editor.js';
import { shownFields } from '../shared/fixtures/editor.js';

if (!customElements.get('fluvy-people-card'))
  customElements.define('fluvy-people-card', FluvyPeopleCard);

/*
 * #303: a line under each person — their own, else the card's for everyone; the first of its entries whose condition
 * holds (on the person's own state): how long they have been as they are, an entity's reading, a template's answer or
 * words, with an icon. In the grid every face keeps the line, blank where none holds, so the card's height is exact;
 * in a row it takes the detail's place. Where it would not hold its room its icon goes first; a reading then says its
 * shorter form, else it is left out and read; the person's own words end in their ellipsis.
 */

const NOW = '2026-09-17T19:47:00Z';

const person = (id: string, value: string, since: string): Record<string, HassEntity> => ({
  [id]: {
    entity_id: id,
    state: value,
    attributes: { friendly_name: id.split('.')[1]!.replace(/^./, (c) => c.toUpperCase()) },
    last_changed: since,
    last_updated: since,
  } as unknown as HassEntity,
});

const house = (answers: Record<string, string> = {}): HomeAssistant =>
  ({
    states: {
      ...person('person.michael', 'home', '2026-09-17T15:21:00Z'),
      ...person('person.robin', 'not_home', '2026-09-17T17:30:00Z'),
      ...person('person.kim', 'home', '2026-09-17T19:30:00Z'),
      'sensor.robin_drive': {
        entity_id: 'sensor.robin_drive',
        state: '18',
        attributes: { friendly_name: 'Robin drive', unit_of_measurement: 'min' },
        last_changed: NOW,
        last_updated: NOW,
      } as unknown as HassEntity,
    },
    entities: {},
    devices: {},
    areas: {},
    language: 'en',
    locale: { language: 'en', number_format: 'language', time_format: '24' },
    config: { unit_system: { temperature: '°C' }, time_zone: 'UTC' },
    connection: {
      subscribeMessage: (answer: (event: unknown) => void, message: { template: string }) => {
        answer({ result: answers[message.template] ?? '' });
        return Promise.resolve(() => undefined);
      },
    },
  }) as unknown as HomeAssistant;

afterEach(() => document.body.replaceChildren());

async function draw(
  config: Omit<PeopleCardConfig, 'type'>,
  width = 360,
  hass = house(),
): Promise<ShadowRoot> {
  const card = document.createElement('fluvy-people-card') as FluvyPeopleCard;
  vi.spyOn((card as unknown as { headFit: HeadFit }).headFit.ruler, 'width').mockImplementation(
    (_cls, text) => text.length * 6,
  );
  card.width = width;
  card.setConfig({ type: 'custom:fluvy-people-card', _now: NOW, ...config });
  card.hass = hass;
  document.body.append(card);
  await card.updateComplete;
  await card.updateComplete;
  return card.shadowRoot as ShadowRoot;
}

/** Each face's line as it shows: its words, whether its icon does, and what a reader hears of the person. */
const gridLines = (root: ShadowRoot) =>
  [...root.querySelectorAll<HTMLElement>('.am-person')].map((face) => {
    const line = face.querySelector<HTMLElement>('.am-person__line');
    return {
      line: line?.textContent?.trim() ?? null,
      icon: line?.querySelector('.fv-val__glyph') !== null && line !== null,
      label: face.getAttribute('aria-label'),
    };
  });

const DRIVE = {
  value: "{{ states('sensor.robin_drive') }} min home",
  icon: 'fluvy:car',
  show_when: { state_not: 'home' },
};

describe('a person’s line (#303)', () => {
  it('says the first entry that holds: how long someone has been home, the drive home of someone away', async () => {
    const root = await draw(
      {
        people: [
          'person.michael',
          { entity: 'person.robin', line: [DRIVE, { value: 'duration' }] },
        ],
        line: { value: 'duration', show_when: { state: 'home' } },
      },
      360,
      house({ [DRIVE.value]: '18 min home' }),
    );
    expect(gridLines(root)).toEqual([
      { line: 'For 4 h 26 min', icon: false, label: 'Michael · Home · 15:21 · For 4 h 26 min' },
      { line: '18 min home', icon: true, label: 'Robin · Away · 17:30 · 18 min home' },
    ]);
    // the drive is a reading: in the words' ink; how long, in the quiet one
    const [home, away] = root.querySelectorAll('.am-person__line');
    expect(home!.classList.contains('is-live')).toBe(false);
    expect(away!.classList.contains('is-live')).toBe(true);
  });

  it('keeps a blank line under a face none of whose entries hold, so the card keeps its height', async () => {
    const config = {
      people: ['person.robin', 'person.kim'],
      line: { value: 'duration', show_when: { state: 'home' } },
    };
    const root = await draw(config);
    expect(gridLines(root).map(({ line }) => line)).toEqual(['', 'For 17 min']);
    const plain = { type: 'x', people: ['person.robin', 'person.kim'] };
    expect(FluvyPeopleCard.layoutHeight({ ...plain, ...config })).toBe(
      FluvyPeopleCard.layoutHeight(plain) + 24,
    );
    expect(FluvyPeopleCard.layoutHeight({ ...plain, ...config, variant: 'rows' })).toBe(
      FluvyPeopleCard.layoutHeight({ ...plain, variant: 'rows' }),
    );
  });

  it('gives way in a narrow column: its icon, then a reading’s shorter form; the person’s words end in their ellipsis', async () => {
    // two columns of 77
    const root = await draw(
      {
        people: [
          { entity: 'person.michael', line: 'duration' },
          { entity: 'person.robin', line: [DRIVE] },
        ],
      },
      211,
      house({ [DRIVE.value]: '18 min home' }),
    );
    const [michael, robin] = gridLines(root);
    expect(michael).toMatchObject({ line: '4 h 26 min', icon: false });
    expect(robin).toMatchObject({ line: '18 min home', icon: false });
    expect(
      root.querySelector('.am-person:last-child .am-line__words')?.hasAttribute('data-name'),
    ).toBe(true);
  });

  it('leaves a reading out where not even its shorter form holds, and reads it', async () => {
    const root = await draw(
      { people: [{ entity: 'person.robin', line: 'sensor.robin_drive' }, 'person.kim'] },
      120,
    );
    const [robin] = gridLines(root);
    // two columns of 32: "18 min" is 36
    expect(robin!.line).toBe('');
    expect(robin!.label).toBe('Robin · Away · 18 min');
  });

  it('takes the detail’s place in a row while it says something', async () => {
    const root = await draw(
      {
        variant: 'rows',
        people: ['person.michael', { entity: 'person.robin', line: [DRIVE] }],
        line: { value: 'duration', show_when: { state: 'home' } },
      },
      360,
      house({ [DRIVE.value]: '18 min home' }),
    );
    const subs = [...root.querySelectorAll('.fv-row__sub')].map((sub) => sub.textContent?.trim());
    expect(subs).toEqual(['For 4 h 26 min', '18 min home']);
  });

  it('is edited per person and for everyone', () => {
    expect(lists[0]!.keys).toContain('line');
    expect(shownFields(getConfigForm().schema).map((field) => field.name)).toContain('line');
  });
});
