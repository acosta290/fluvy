// @vitest-environment happy-dom
import type { HassEntity, HomeAssistant } from '@fluvy/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HeadFit } from '../energy/head.js';
import { FluvyHeadingCard, type HeadingCardConfig } from './heading-card.js';
import { shownFields } from '../shared/fixtures/editor.js';
import { getConfigForm, lists } from './heading-editor.js';

if (!customElements.get('fluvy-heading-card'))
  customElements.define('fluvy-heading-card', FluvyHeadingCard);

/*
 * #314: a heading's entities as badges (`variant: badges`) — each its icon and its state, as Home Assistant's own
 * heading says them, after the title and before its chevron, each a button to its details; never on two lines: the
 * words give way from the last, then the last badges, and only then the title's ellipsis. The count stays the default.
 */

const state = (
  entity_id: string,
  value: string,
  attributes: Record<string, unknown> = {},
): Record<string, HassEntity> => ({
  [entity_id]: {
    entity_id,
    state: value,
    attributes,
    last_changed: '2026-09-17T19:00:00Z',
    last_updated: '2026-09-17T19:00:00Z',
  } as unknown as HassEntity,
});

const hass = {
  states: {
    ...state('sensor.temperature', '21.4', {
      friendly_name: 'Living temperature',
      unit_of_measurement: '°C',
      device_class: 'temperature',
    }),
    ...state('sensor.humidity', '40', {
      friendly_name: 'Living humidity',
      unit_of_measurement: '%',
      device_class: 'humidity',
    }),
    ...state('light.living', 'on', { friendly_name: 'Living lights' }),
    ...state('binary_sensor.window', 'off', {
      friendly_name: 'Bay window',
      device_class: 'window',
    }),
    // a thermostat in heat that has reached its target, and one heating
    ...state('climate.study', 'heat', { friendly_name: 'Study', hvac_action: 'idle' }),
    ...state('climate.nursery', 'heat', { friendly_name: 'Nursery', hvac_action: 'heating' }),
  },
  entities: {},
  devices: {},
  areas: {},
  language: 'en',
  locale: { language: 'en', number_format: 'language' },
  config: { unit_system: { temperature: '°C' } },
  formatEntityState: (entity: HassEntity, value = entity.state) =>
    ({ on: 'On', off: 'Closed' })[value] ?? value,
} as unknown as HomeAssistant;

afterEach(() => document.body.replaceChildren());

/** The heading drawn `width` wide, its words 8 a letter. */
async function draw(
  config: Omit<HeadingCardConfig, 'type'> & Record<string, unknown>,
  width = 360,
): Promise<ShadowRoot> {
  const card = document.createElement('fluvy-heading-card') as FluvyHeadingCard;
  vi.spyOn((card as unknown as { head: HeadFit }).head.ruler, 'width').mockImplementation(
    (_cls, text) => text.length * 8,
  );
  card.width = width;
  card.setConfig({ type: 'custom:fluvy-heading-card', ...config });
  card.hass = hass;
  document.body.append(card);
  await card.updateComplete;
  return card.shadowRoot as ShadowRoot;
}

/** Each badge as it stands: what it says, whether its icon shows, what a reader hears. */
const badgesOf = (root: ShadowRoot) =>
  [...root.querySelectorAll<HTMLElement>('.hm-badges > .hm-badge')].map((badge) => ({
    words: badge.textContent?.trim() ?? '',
    icon: badge.querySelector('.fv-val__glyph') !== null,
    label: badge.getAttribute('aria-label'),
  }));

const BADGES = {
  title: 'Living room',
  variant: 'badges',
  entities: [
    'sensor.temperature',
    'sensor.humidity',
    { entity: 'light.living', show_state: false },
  ],
} as const;

describe('a heading’s badges (#314)', () => {
  it('say each entity’s icon and state after the title, each a button to its details', async () => {
    const root = await draw(BADGES);
    expect(badgesOf(root)).toEqual([
      { words: '21.4 °C', icon: true, label: 'Living temperature · 21.4 °C' },
      { words: '40 %', icon: true, label: 'Living humidity · 40 %' },
      { words: '', icon: true, label: 'Living lights · On' },
    ]);
    // the count is the bar's, never beside the badges
    expect(root.querySelector('.hm-section__text')).toBeNull();
    const opened: string[] = [];
    root.host.addEventListener('hass-more-info', (event) =>
      opened.push((event as CustomEvent<{ entityId: string }>).detail.entityId),
    );
    root.querySelector<HTMLElement>('.hm-badge')!.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(opened).toEqual(['sensor.temperature']);
  });

  it('say a temperature in the card’s own unit, a degree written of its own saying it too (#316)', async () => {
    const root = await draw({
      ...BADGES,
      temperature_unit: 'f',
      entities: ['sensor.temperature', { entity: 'sensor.temperature', unit: '°C', decimals: 0 }],
    });
    // 21.4 °C is 70.5 °F
    expect(badgesOf(root).map(({ words }) => words)).toEqual(['70.5 °F', '71 °F']);
    // in the house's own, as it always did
    const house = await draw({
      ...BADGES,
      entities: ['sensor.temperature', { entity: 'sensor.temperature', unit: '°C', decimals: 0 }],
    });
    expect(badgesOf(house).map(({ words }) => words)).toEqual(['21.4 °C', '21 °C']);
  });

  it('read Home Assistant’s keys: its icon alone, its words alone, what they say, while its condition holds', async () => {
    const root = await draw({
      title: 'Hall',
      variant: 'badges',
      entities: [
        { entity: 'sensor.temperature', show_icon: false },
        { entity: 'binary_sensor.window', show_when: { state: 'on' } },
        { entity: 'light.living', state_content: ['state', 'name'] },
      ],
    });
    expect(badgesOf(root).map(({ words, icon }) => [words, icon])).toEqual([
      ['21.4 °C', false],
      ['On · Living lights', true],
    ]);
  });

  it('say themselves as `state_display` asks, the key their editor writes, over Home Assistant’s own', async () => {
    const root = await draw({
      title: 'Hall',
      variant: 'badges',
      entities: [
        { entity: 'sensor.temperature', state_display: 'icon' },
        { entity: 'sensor.humidity', state_display: 'text' },
        { entity: 'light.living', state_display: 'both', show_state: false },
      ],
    });
    expect(badgesOf(root).map(({ words, icon }) => [words, icon])).toEqual([
      ['', true],
      ['40 %', false],
      ['On', true],
    ]);
  });

  it('wear their entity’s tone while it is on as every count says it: a thermostat idle in heat at rest, one heating lit', async () => {
    const root = await draw({
      title: 'Heating',
      variant: 'badges',
      entities: [
        'climate.study',
        'climate.nursery',
        // a colour of its own while it is on, as Home Assistant's heading draws it; one by state whatever it is doing
        { entity: 'climate.study', color: 'amber' },
        { entity: 'climate.nursery', color: 'amber' },
        { entity: 'climate.study', state_colors: { heat: 'cool' } },
      ],
    });
    const inks = [...root.querySelectorAll('.hm-badge')].map(
      (badge) => badge.querySelector<HTMLElement>('.fv-val__glyph')?.dataset['ink'] ?? '',
    );
    expect(inks.map((ink) => (ink.startsWith('#') ? 'amber' : ink))).toEqual([
      '',
      'heat',
      '',
      'amber',
      'cool',
    ]);
  });

  it('wear a colour of their own on a reading whenever it reads, and the icon and colour their templates answer, kept live (#346)', async () => {
    const open: Array<{ template: string; answer: (event: unknown) => void }> = [];
    const connection = {
      subscribeMessage: (answer: (event: unknown) => void, message: { template: string }) => {
        open.push({ template: message.template, answer });
        return Promise.resolve(() => undefined);
      },
    };
    const card = document.createElement('fluvy-heading-card') as FluvyHeadingCard;
    vi.spyOn((card as unknown as { head: HeadFit }).head.ruler, 'width').mockImplementation(
      (_cls, text) => text.length * 8,
    );
    card.width = 1000;
    const hot =
      "{{ 'danger' if states(entity) | float(0) > 24 else 'warning' if states(entity) | float(0) > 22 }}";
    const drop = "{{ 'mdi:water-alert' if states(entity) | float(0) > 35 else 'mdi:water' }}";
    card.setConfig({
      type: 'custom:fluvy-heading-card',
      title: 'Climate',
      variant: 'badges',
      entities: [
        // the issue's own: a glyph of its own, its colour a template's
        { entity: 'sensor.temperature', icon: 'fluvy:thermo', color: hot },
        // a reading's colour of its own, as Home Assistant's heading draws a sensor's
        { entity: 'sensor.humidity', color: 'warning' },
        // a device's only while it is on: a closed window keeps the quiet ink
        { entity: 'binary_sensor.window', color: 'warning' },
        // an icon a template names
        { entity: 'sensor.humidity', icon: drop },
      ],
    } as HeadingCardConfig);
    card.hass = { ...hass, connection } as unknown as HomeAssistant;
    document.body.append(card);
    await card.updateComplete;
    const root = card.shadowRoot as ShadowRoot;
    const inks = () =>
      [...root.querySelectorAll('.hm-badges > .hm-badge')].map(
        (badge) => badge.querySelector<HTMLElement>('.fv-val__glyph')?.dataset['ink'] ?? '',
      );
    const glyph = () =>
      (
        root.querySelectorAll('.hm-badges > .hm-badge')[3]?.querySelector('ha-icon') as
          (Element & { icon?: string }) | null
      )?.icon;
    // before Home Assistant answers: the reading's own colour, the window quiet, the humidity's own icon
    expect(inks()).toEqual(['', 'warning', '', '']);
    expect(glyph()).toBeUndefined();
    const answer = (template: string, result: string) =>
      open
        .filter((entry) => entry.template === template)
        .forEach((entry) => entry.answer({ result }));
    answer(hot, 'warning');
    answer(drop, 'mdi:water-alert');
    await card.updateComplete;
    expect(inks()).toEqual(['warning', 'warning', '', '']);
    expect(glyph()).toBe('mdi:water-alert');
    // kept live: each new answer draws it again, an empty one back to the quiet ink
    answer(hot, 'danger');
    answer(drop, 'mdi:water');
    await card.updateComplete;
    expect(inks()[0]).toBe('danger');
    expect(glyph()).toBe('mdi:water');
    answer(hot, '');
    await card.updateComplete;
    expect(inks()[0]).toBe('');
    // words that name no icon are never handed to one: the entity's own stays
    answer(drop, 'wet');
    await card.updateComplete;
    expect(glyph()).toBeUndefined();
    expect(
      root.querySelectorAll('.hm-badges > .hm-badge')[3]?.querySelector('.fv-val__glyph'),
    ).not.toBeNull();
  });

  it('say a template’s words in the colour a template answers, and leave out one with nothing to say (#345)', async () => {
    // a socket that holds each template, for the test to answer as Home Assistant would
    const open: Array<{ template: string; answer: (event: unknown) => void }> = [];
    const connection = {
      subscribeMessage: (answer: (event: unknown) => void, message: { template: string }) => {
        open.push({ template: message.template, answer });
        return Promise.resolve(() => undefined);
      },
    };
    const card = document.createElement('fluvy-heading-card') as FluvyHeadingCard;
    vi.spyOn((card as unknown as { head: HeadFit }).head.ruler, 'width').mockImplementation(
      (_cls, text) => text.length * 8,
    );
    card.width = 412;
    const hot =
      "{{ 'danger' if states(entity) | float(0) > 26 else 'warning' if states(entity) | float(0) > 24 }}";
    card.setConfig({
      type: 'custom:fluvy-heading-card',
      title: 'Bedroom',
      variant: 'badges',
      entities: [
        { entity: 'sensor.temperature', template: '{{ states(entity) }} °C', color: hot },
        { entity: 'sensor.humidity', template: '{{ states(entity) }} %' },
        {
          entity: 'sensor.humidity',
          icon: 'mdi:water-percent',
          template: '{{ states(entity) }} %',
        },
        // the entity's own reading past a threshold, in its tone
        {
          entity: 'sensor.humidity',
          icon: 'mdi:water',
          thresholds: [{ value: 30, tone: 'warning' }],
        },
      ],
    } as HeadingCardConfig);
    card.hass = { ...hass, connection } as unknown as HomeAssistant;
    document.body.append(card);
    await card.updateComplete;
    const root = card.shadowRoot as ShadowRoot;
    // nothing to say yet: only the one with an icon stands, its words to come
    expect(badgesOf(root).map(({ words, icon }) => [words, icon])).toEqual([
      ['', true],
      ['40 %', true],
    ]);
    const answer = (template: string, result: string) =>
      open
        .filter((entry) => entry.template === template)
        .forEach((entry) => entry.answer({ result }));
    answer('{{ states(entity) }} °C', '25.2 °C');
    answer('{{ states(entity) }} %', '40 %');
    answer(hot, 'warning');
    await card.updateComplete;
    expect(badgesOf(root).map(({ words }) => words)).toEqual(['25.2 °C', '40 %', '40 %', '40 %']);
    const inks = [...root.querySelectorAll('.hm-badges > .hm-badge')].map((badge) =>
      badge.getAttribute('data-ink'),
    );
    expect(inks[0]).toBe('warning');
    expect(inks[3]).toBe('warning');
    // an empty answer leaves that badge out, the others stay
    answer('{{ states(entity) }} °C', '');
    await card.updateComplete;
    expect(badgesOf(root).map(({ words }) => words)).toEqual(['40 %', '40 %', '40 %']);
  });

  it('give way: the last ones’ words first, then the last badges, then the title’s ellipsis', async () => {
    // the title is 88; with their words the badges are 76, 52 and 16 and their gaps
    const at = async (width: number, config: Record<string, unknown> = BADGES) =>
      badgesOf(await draw(config, width)).map(({ words }) => words);
    expect(await at(360)).toEqual(['21.4 °C', '40 %', '']);
    expect(await at(266)).toEqual(['21.4 °C', '', '']);
    expect(await at(211)).toEqual(['', '', '']);
    expect(await at(172)).toEqual(['', '']);
    expect(await at(120)).toEqual(['']);
    // a long title (184) keeps a badge, ending in its ellipsis down to 96
    expect(await at(211, { ...BADGES, title: 'Living room and kitchen' })).toEqual(['']);
  });

  it('keep the chevron after them where the heading goes somewhere, and its height', async () => {
    const root = await draw({ ...BADGES, path: '/living' });
    const section = root.querySelector('.hm-section')!;
    expect([...section.children].map((child) => child.className.split(' ')[0])).toEqual([
      'hm-section__lead',
      'hm-badges',
      'hm-section__meta',
    ]);
    expect(root.querySelector('.hm-section__meta svg')).not.toBeNull();
    expect(FluvyHeadingCard.layoutHeight({ type: 'x', ...BADGES } as HeadingCardConfig)).toBe(24);
  });

  it('are none in the bar, which counts as it did', async () => {
    const root = await draw({ ...BADGES, variant: 'bar' });
    expect(root.querySelector('.hm-badges')).toBeNull();
    expect(root.querySelector('.hm-section__text')?.textContent).toBe('1 of 3 on');
  });

  it('are edited one by one while the heading draws them', () => {
    const [badges] = lists;
    expect(badges!.when?.({ variant: 'badges' })).toBe(true);
    expect(badges!.when?.({ variant: 'bar' })).toBe(false);
    expect(badges!.when?.({ variant: 'badges', heading_style: 'label' })).toBe(false);
    // back to the count with a badge's keys still on them: each its entity alone, never in the picker that cannot
    // hold them
    const bar = {
      variant: 'bar',
      entities: [{ entity: 'sensor.a', state_display: 'icon' }, 'sensor.b'],
    };
    expect(badges!.when?.(bar)).toBe(true);
    expect(badges!.schemaOf!({}, bar).map((field) => field.name)).toEqual(['entity']);
    expect(badges!.schemaOf!({}, { variant: 'badges' }).length).toBeGreaterThan(1);
    const picker = shownFields(getConfigForm().schema).find((field) => field.name === 'entities')!;
    expect(picker.when?.(bar)).toBe(false);
    expect(picker.when?.({ variant: 'bar', entities: ['sensor.a', 'sensor.b'] })).toBe(true);
    expect(badges!.when?.({ variant: 'bar', entities: ['sensor.a', 'sensor.b'] })).toBe(false);
  });
});
