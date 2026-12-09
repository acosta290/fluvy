// @vitest-environment happy-dom
import type { HassEntity, HomeAssistant } from '@fluvy/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HeadFit } from '../energy/head.js';
import { shownFields } from '../shared/fixtures/editor.js';
import { FluvyEntitiesCard, type EntitiesCardConfig } from './entities-card.js';
import { getConfigForm, lists } from './entities-editor.js';

if (!customElements.get('fluvy-entities-card'))
  customElements.define('fluvy-entities-card', FluvyEntitiesCard);

/*
 * #302, #340: a row's values after its own reading, before what ends it — each an entity, an attribute, a template or
 * words, said in words, as an icon or both, in its own colours, under its name where names show, on its condition and
 * with its own tap; `state_display: none` takes the row's own reading out; the rows give way at every width and keep
 * their declared height; a multiple-entity-row pastes in as it is.
 */

const state = (
  entity_id: string,
  value: string,
  attributes: Record<string, unknown> = {},
): Record<string, HassEntity> => ({
  [entity_id]: {
    entity_id,
    state: value,
    attributes: { friendly_name: entity_id.split('.')[1], ...attributes },
    last_changed: '2026-09-17T19:00:00Z',
    last_updated: '2026-09-17T19:00:00Z',
    context: { id: '' },
  } as unknown as HassEntity,
});

/** The house the rows read, a template answered as Home Assistant would. */
const house = (answers: Record<string, string> = {}): HomeAssistant =>
  ({
    states: {
      ...state('sensor.nursery_status', 'ok', { friendly_name: 'Nursery status' }),
      ...state('climate.nursery', 'heat', {
        friendly_name: 'Nursery radiator',
        hvac_action: 'heating',
      }),
      ...state('climate.study', 'heat', { friendly_name: 'Study radiator', hvac_action: 'idle' }),
      ...state('sensor.garden_solar', '21.4', {
        friendly_name: 'Garden solar',
        unit_of_measurement: 'W',
        device_class: 'power',
      }),
      ...state('sensor.bedroom_temperature', '18.2', {
        friendly_name: 'Bedroom temperature',
        unit_of_measurement: '°C',
        device_class: 'temperature',
      }),
      ...state('sensor.bedroom_humidity', '44', {
        friendly_name: 'Bedroom humidity',
        unit_of_measurement: '%',
        device_class: 'humidity',
      }),
      ...state('sensor.bedroom_co2', '812', {
        friendly_name: 'Bedroom CO₂',
        unit_of_measurement: 'ppm',
      }),
      ...state('sensor.gone', 'unavailable', { friendly_name: 'Gone' }),
      ...state('binary_sensor.airing', 'off', { friendly_name: 'Cellar airing' }),
      ...state('binary_sensor.window', 'on', { friendly_name: 'Window', device_class: 'window' }),
      ...state('switch.dehumidifier', 'on', { friendly_name: 'Dehumidifier' }),
    },
    entities: {},
    devices: {},
    areas: {},
    language: 'en',
    locale: { language: 'en', number_format: 'language' },
    config: { unit_system: { temperature: '°C' } },
    formatEntityState: (entity: HassEntity, value = entity.state) =>
      ({ ok: 'OK', heat: 'Heat', on: 'On', off: 'Off' })[value] ?? value,
    connection: {
      subscribeMessage: (answer: (event: unknown) => void, message: { template: string }) => {
        answer({ result: answers[message.template] ?? '' });
        return Promise.resolve(() => undefined);
      },
    },
  }) as unknown as HomeAssistant;

afterEach(() => document.body.replaceChildren());

/** What an element shows, what it says only to a reader left out. */
const shown = (element: Element | null | undefined): string => {
  const copy = element?.cloneNode(true) as Element | undefined;
  copy?.querySelectorAll('.fv-sr').forEach((read) => read.remove());
  return copy?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
};

/** The card drawn `width` wide, its words measured at 8 a letter (6 for a value's name), as a ruler would. */
async function draw(
  config: Omit<EntitiesCardConfig, 'type'>,
  width = 360,
  hass = house(),
): Promise<ShadowRoot> {
  const card = document.createElement('fluvy-entities-card') as FluvyEntitiesCard;
  vi.spyOn((card as unknown as { head: HeadFit }).head.ruler, 'width').mockImplementation(
    (cls, text) => text.length * (cls.includes('__name') ? 6 : 8),
  );
  card.width = width;
  card.setConfig({ type: 'custom:fluvy-entities-card', ...config });
  card.hass = hass;
  document.body.append(card);
  await card.updateComplete;
  await card.updateComplete;
  return card.shadowRoot as ShadowRoot;
}

/** A row as it stands: its circle, its values (and under its words or not), what ends it. */
const rowOf = (root: ShadowRoot, index = 0) => {
  const row = root.querySelectorAll<HTMLElement>('.fv-rows > .fv-row')[index]!;
  const vals = row.querySelector<HTMLElement>(':scope > .fv-vals');
  return {
    row,
    bare: row.classList.contains('fv-row--bare'),
    under: vals?.classList.contains('fv-vals--under') ?? false,
    values: [...(vals?.querySelectorAll<HTMLElement>(':scope > .fv-val') ?? [])],
    read: vals?.querySelector(':scope > .fv-sr')?.textContent ?? '',
    end: [...row.children].at(-1)!,
  };
};

const RADIATOR = {
  entity: 'climate.nursery',
  attribute: 'hvac_action',
  icon: 'mdi:radiator',
  state_display: 'icon',
  state_colors: { heating: 'danger' },
} as const;

const STATUS = {
  entity: 'sensor.nursery_status',
  name: 'Nursery',
  secondary: 'none',
  state_display: 'icon',
  state_icons: { ok: 'mdi:check-circle-outline' },
} as const;

describe('a row’s values (#302)', () => {
  it('stand after the row’s own reading, in their order, each said as it asks', async () => {
    const root = await draw({
      rows: [
        {
          ...STATUS,
          values: [
            RADIATOR,
            {
              entity: 'sensor.garden_solar',
              icon: 'fluvy:sun',
              state_display: 'both',
              decimals: 0,
            },
            { entity: 'sensor.bedroom_co2' },
          ],
        },
      ],
    });
    const { values, under, bare } = rowOf(root);
    expect(under || bare).toBe(false);
    expect(values).toHaveLength(4);
    // the row's own status as its icon, as #234 draws it, in the ink it always wore
    expect(values[0]!.querySelector('.fv-row__state')?.getAttribute('aria-label')).toBe('OK');
    expect(values[0]!.querySelector('.fv-row__state--quiet')).toBeNull();
    // the radiator heating, in the danger's ink
    const radiator = values[1]!.querySelector<HTMLElement>('.fv-row__state')!;
    expect(radiator.dataset['ink']).toBe('danger');
    expect(radiator.getAttribute('aria-label')).toBe('Hvac action heating');
    // the solar figure after its glyph, to the decimals asked
    expect(shown(values[2]!.querySelector('.fv-row__value--glyph'))).toBe('21 W');
    // a figure alone, in the row value's face, its name read beside it
    expect(values[3]!.querySelector('.fv-row__value')?.textContent?.trim()).toBe(
      'Bedroom CO₂ 812 ppm',
    );
  });

  it('keep the row’s control at its edge, after them', async () => {
    const root = await draw({
      rows: [{ entity: 'switch.dehumidifier', values: ['sensor.garden_solar'] }],
    });
    const { row, values } = rowOf(root);
    expect(values).toHaveLength(1);
    const children = [...row.children].map((child) => child.className);
    expect(children.indexOf('fv-vals ')).toBeLessThan(
      children.findIndex((c) => c.includes('fv-hit')),
    );
  });

  it('say an icon at rest in the quiet ink, in its entity’s tone while active, and a dash where it cannot be read', async () => {
    const root = await draw({
      rows: [
        {
          ...STATUS,
          values: [
            {
              entity: 'climate.study',
              attribute: 'hvac_action',
              icon: 'mdi:radiator',
              state_display: 'icon',
            },
            { entity: 'binary_sensor.airing', icon: 'fluvy:wind', state_display: 'icon' },
            { entity: 'binary_sensor.window', state_display: 'icon' },
            { entity: 'sensor.gone', state_display: 'icon' },
          ],
        },
      ],
    });
    const [, idle, airing, window, gone] = rowOf(root).values;
    expect(idle!.querySelector('.fv-row__state--quiet')).not.toBeNull();
    expect(airing!.querySelector('.fv-row__state--quiet')).not.toBeNull();
    // an open window says so in the warning's ink
    expect(window!.querySelector<HTMLElement>('.fv-row__state')?.dataset['ink']).toBe('warning');
    expect(gone!.querySelector('.fv-row__value')?.textContent?.trim()).toBe('Gone —');
    expect(gone!.querySelector('.fv-row__state')).toBeNull();
  });

  it('say a thermostat at rest while it idles in heat and lit while it heats, as every count does; a colour of their own stays', async () => {
    const root = await draw({
      rows: [
        {
          ...STATUS,
          values: [
            { entity: 'climate.study', state_display: 'icon' },
            { entity: 'climate.nursery', state_display: 'icon' },
            { entity: 'climate.study', state_display: 'icon', color: 'heat' },
            { entity: 'climate.study', state_display: 'icon', state_colors: { heat: 'cool' } },
          ],
        },
      ],
    });
    const [, idle, heating, own, byState] = rowOf(root).values.map((value) =>
      value.querySelector<HTMLElement>('.fv-row__state')!,
    );
    expect(idle!.dataset['ink']).toBeUndefined();
    expect(idle!.classList.contains('fv-row__state--quiet')).toBe(true);
    expect(heating!.dataset['ink']).toBe('heat');
    expect(own!.dataset['ink']).toBe('heat');
    expect(byState!.dataset['ink']).toBe('cool');
  });

  it('take a threshold’s colour, a colour of their own, and leave out what their condition says', async () => {
    const root = await draw({
      rows: [
        {
          entity: 'sensor.bedroom_temperature',
          name: 'Bedroom',
          values: [
            { entity: 'sensor.bedroom_co2', thresholds: [{ value: 800, tone: 'warning' }] },
            { entity: 'sensor.bedroom_humidity', color: 'heat' },
            { entity: 'binary_sensor.airing', show_when: { state: 'on' } },
          ],
        },
      ],
    });
    const [, co2, humidity, airing] = rowOf(root).values;
    expect(co2!.querySelector<HTMLElement>('.fv-row__value')?.dataset['ink']).toBe('warning');
    expect(humidity!.querySelector<HTMLElement>('.fv-row__value')?.dataset['ink']).toBe('heat');
    expect(airing).toBeUndefined();
  });

  it('show as soon as their condition holds, the entity they read followed while they are hidden', async () => {
    const airing = {
      entity: 'binary_sensor.airing',
      icon: 'fluvy:wind',
      state_display: 'icon',
      show_when: { state: 'on' },
    } as const;
    const root = await draw({ rows: [{ entity: 'sensor.bedroom_temperature', values: [airing] }] });
    // the row's own reading alone while the cellar needs no airing
    expect(rowOf(root).values).toHaveLength(1);
    const card = root.host as FluvyEntitiesCard;
    card.hass = {
      ...card.hass!,
      states: { ...card.hass!.states, ...state('binary_sensor.airing', 'on') },
    } as HomeAssistant;
    await card.updateComplete;
    expect(rowOf(root).values).toHaveLength(2);
  });

  it('say "—" for an entity their value names that the house does not hold', async () => {
    const root = await draw({
      rows: [{ entity: 'sensor.bedroom_temperature', values: [{ value: 'sensor.nowhere' }] }],
    });
    expect(shown(rowOf(root).values[1])).toBe('—');
  });

  it('say a template’s answer with its unit, and words of the person’s own', async () => {
    const template = "{{ states('sensor.bedroom_co2') | int // 10 * 10 }}";
    const root = await draw(
      {
        rows: [
          {
            entity: 'sensor.bedroom_temperature',
            values: [{ value: template, unit: 'ppm', name: 'CO₂' }, { value: 'Aired' }],
          },
        ],
      },
      360,
      house({ [template]: '810' }),
    );
    const [, co2, words] = rowOf(root).values;
    expect(co2!.textContent?.replace(/\s+/g, ' ').trim()).toBe('CO₂ 810 ppm');
    expect(words!.textContent?.trim()).toBe('Aired');
  });

  it('stand under their names where names show, never in a compact row', async () => {
    const config = {
      show_names: true,
      rows: [
        {
          entity: 'sensor.bedroom_temperature',
          name: 'Bedroom',
          values: [{ entity: 'sensor.bedroom_humidity', name: 'Humidity' }],
        },
        {
          entity: 'sensor.bedroom_co2',
          name: 'Air',
          show_names: false,
          values: ['sensor.bedroom_humidity'],
        },
      ],
    } satisfies Omit<EntitiesCardConfig, 'type'>;
    const root = await draw(config);
    const names = (index: number) =>
      [...rowOf(root, index).row.querySelectorAll('.fv-val__name')].map((n) => n.textContent);
    // the row's own reading is called by what it measures beyond the row's name
    expect(names(0)).toEqual(['Temperature', 'Humidity']);
    expect(names(1)).toEqual([]);
    const compact = await draw({ ...config, variant: 'compact' });
    expect(compact.querySelector('.fv-val__name')).toBeNull();
    expect(compact.querySelector('.fv-vals .fv-sr')?.textContent?.trim()).toBe('Humidity');
  });

  it('answer a tap of their own, never the row’s, and are part of the row without one', async () => {
    const root = await draw({
      rows: [
        {
          entity: 'sensor.bedroom_temperature',
          values: [
            { entity: 'sensor.bedroom_co2', tap_action: { action: 'more-info' } },
            'sensor.bedroom_humidity',
          ],
        },
      ],
    });
    const [, co2, humidity] = rowOf(root).values;
    expect(co2!.localName).toBe('button');
    expect(humidity!.localName).toBe('span');
    const opened: string[] = [];
    root.host.addEventListener('hass-more-info', (event) =>
      opened.push((event as CustomEvent<{ entityId: string }>).detail.entityId),
    );
    co2!.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(opened).toEqual(['sensor.bedroom_co2']);
  });
});

describe('a row’s values give way, as every row’s end does (#302)', () => {
  // "Living room" is 88 wide; two icons and their gap are 52, one is 20
  const two = {
    entity: 'sensor.nursery_status',
    name: 'Living room',
    secondary: 'none',
    state_display: 'icon',
    state_icons: { ok: 'mdi:check' },
    values: [RADIATOR],
  } as const;
  const one = { ...two, name: 'Bedroom', state_display: 'none' } as const;

  it('stand beside the name with the circles at 360 and at 266', async () => {
    for (const width of [360, 266]) {
      const { bare, under } = rowOf(await draw({ rows: [two] }, width));
      expect([width, bare, under]).toEqual([width, false, false]);
    }
  });

  it('give the circles to the names at 211, and stay beside them', async () => {
    const { bare, under } = rowOf(await draw({ rows: [two] }, 211));
    expect([bare, under]).toEqual([true, false]);
  });

  it('go under the name across the row at 172 where they would leave it under its room; one icon stays beside', async () => {
    const root = await draw({ rows: [two, one] }, 172);
    expect(rowOf(root, 0)).toMatchObject({ bare: true, under: true });
    expect(rowOf(root, 1)).toMatchObject({ bare: true, under: false });
  });

  it('under the name at 152, the last giving way first and read', async () => {
    const many = {
      ...two,
      values: [
        RADIATOR,
        RADIATOR,
        RADIATOR,
        { ...RADIATOR, entity: 'climate.study', name: 'Study' },
      ],
    };
    const { under, values, read } = rowOf(await draw({ rows: [many] }, 152));
    expect(under).toBe(true);
    // 112 holds three icons and their gaps (84), not four (116)
    expect(values).toHaveLength(3);
    expect(read).toBe('Hvac action heating, Study idle');
  });

  it('keep the card’s declared height', () => {
    const plain = {
      type: 'custom:fluvy-entities-card',
      title: 'Rooms',
      rows: ['sensor.a', 'sensor.b'],
    };
    const valued = {
      ...plain,
      show_names: true,
      rows: [{ entity: 'sensor.a', values: ['sensor.c', 'sensor.d'] }, 'sensor.b'],
    };
    expect(FluvyEntitiesCard.layoutHeight(valued)).toBe(FluvyEntitiesCard.layoutHeight(plain));
  });
});

describe('a row with no reading of its own (`state_display: none`, #302)', () => {
  it('ends in nothing, or in its values alone, the row’s or the card’s say', async () => {
    const root = await draw({
      rows: [
        { entity: 'sensor.nursery_status', state_display: 'none' },
        {
          entity: 'binary_sensor.airing',
          state_display: 'none',
          values: [{ entity: 'binary_sensor.airing', icon: 'fluvy:wind', state_display: 'icon' }],
        },
      ],
    });
    expect(
      rowOf(root, 0).row.querySelector('.fv-row__value, .fv-row__state, .fv-row__chevron'),
    ).toBeNull();
    expect(rowOf(root, 1).values).toHaveLength(1);
    const card = await draw({ state_display: 'none', rows: ['sensor.bedroom_co2', 'sensor.gone'] });
    expect(card.querySelector('.fv-row__value, .fv-row__state, .fv-row__chevron')).toBeNull();
  });

  it('draws as before where it asks nothing: its value, a chevron for what cannot be read', async () => {
    const root = await draw({ rows: ['sensor.bedroom_co2', 'sensor.gone'] });
    expect(rowOf(root, 0).row.querySelector('.fv-row__value')?.textContent?.trim()).toBe('812 ppm');
    expect(rowOf(root, 1).row.querySelector('.fv-row__chevron')).not.toBeNull();
    expect(root.querySelector('.fv-vals')).toBeNull();
  });
});

describe('a multiple-entity-row pasted in (#340)', () => {
  it('reads its entities as values under their names, `show_state: false`, `format: precisionN` and `template`', async () => {
    const template = "{{ states('sensor.bedroom_co2') }}";
    const root = await draw(
      {
        entities: [
          {
            entity: 'sensor.bedroom_temperature',
            type: 'custom:multiple-entity-row',
            name: 'Bedroom',
            show_state: false,
            entities: [
              { entity: 'sensor.garden_solar', name: 'Solar', format: 'precision1' },
              { template, unit: 'ppm', name: false },
            ],
          } as never,
        ],
      },
      360,
      house({ [template]: '812' }),
    );
    const { values } = rowOf(root);
    expect(values.map((value) => shown(value.querySelector('.fv-row__value')))).toEqual([
      '21.4 W',
      '812 ppm',
    ]);
    expect(values.map((value) => value.querySelector('.fv-val__name')?.textContent)).toEqual([
      'Solar',
      '',
    ]);
  });
});

describe('the rows’ editor (#302)', () => {
  const [rows] = lists;
  const names = (item: Record<string, unknown>) =>
    shownFields(rows!.schemaOf!(item, {})).map((field) => field.name);

  it('lists every row’s values, and their names’ switch once it lists some', () => {
    expect(names({ entity: 'switch.a' })).toContain('values');
    expect(names({ entity: 'switch.a' })).not.toContain('show_names');
    expect(names({ entity: 'sensor.a', values: ['sensor.b'] })).toContain('show_names');
    expect(rows!.keys).toEqual(expect.arrayContaining(['values', 'show_names']));
  });

  it('offers `none` among the ways a state is said, and the names for the card once a row lists values', () => {
    const fields = shownFields(getConfigForm().schema);
    const display = fields.find((field) => field.name === 'state_display');
    expect(
      (display?.selector as { select: { options: { value: string }[] } }).select.options.map(
        (o) => o.value,
      ),
    ).toEqual(['text', 'icon', 'none']);
    const names = fields.find((field) => field.name === 'show_names')!;
    expect(names.when?.({ rows: ['sensor.a'] })).toBe(false);
    expect(names.when?.({ rows: [{ entity: 'sensor.a', values: ['sensor.b'] }] })).toBe(true);
  });
});
