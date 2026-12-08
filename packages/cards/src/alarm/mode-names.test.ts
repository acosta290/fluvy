// @vitest-environment happy-dom
import type { HaFormSchemaItem, HassEntity, HomeAssistant } from '@fluvy/core';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { familiesDefined } from '../index.js';
import { normaliseConfig } from '../shared/config.js';
import { visibleFields } from '../shared/form.js';
import { FluvyAlarmCard, MODES, modeName, ownWords, type Mode } from './alarm-card.js';
import { defaults, getConfigForm, keys } from './alarm-editor.js';

/*
 * The modes in the owner's words (#336, #337): their names on their tiles, their chips and the badge while one is in
 * force, the lines under them or none, and the editor's section of them, for the modes the card draws.
 */

beforeAll(() => familiesDefined);
afterEach(() => document.body.replaceChildren());

const mode = (key: string): Mode => MODES.find((m) => m.key === key)!;
const EN = { language: 'en' };
const ID = 'alarm_control_panel.house';
const STAMP = '2026-09-17T19:00:00+00:00';

/** A panel that arms home and away (and night, with `features` 7), in `state`. */
const panel = (state: string, features = 3, more: Record<string, unknown> = {}): HassEntity => ({
  entity_id: ID,
  state,
  attributes: { friendly_name: 'House alarm', supported_features: features, ...more },
  last_changed: STAMP,
  last_updated: STAMP,
  context: { id: '', parent_id: null, user_id: null },
});
const house = (state: HassEntity): HomeAssistant =>
  ({
    language: 'en',
    locale: { language: 'en', number_format: 'language', time_format: '24' },
    config: { unit_system: { temperature: '°C' }, time_zone: 'UTC' },
    states: { [state.entity_id]: state },
    entities: {},
    devices: {},
    areas: {},
    themes: { darkMode: false },
    callService: async () => undefined,
  }) as unknown as HomeAssistant;

/** A ruler of 8 a letter: the widths a head, a tile's label and its line are fitted by. */
const RULER = {
  width: (_cls: string, text: string) => text.length * 8,
  pill: (_cls: string, text: string, sides: number) => text.length * 8 + sides,
  clear() {},
};

type Drawn = FluvyAlarmCard & { width: number };

/** The card drawn for a panel in `state` at a 412 column, with `more` of its config. */
async function draw(state: HassEntity, more: Record<string, unknown> = {}) {
  const card = document.createElement('fluvy-alarm-card') as Drawn;
  Object.assign(card, { ruler: RULER });
  Object.assign((card as unknown as { headFit: object }).headFit, { ruler: RULER });
  card.setConfig({ type: 'custom:fluvy-alarm-card', entity: ID, ...more });
  card.hass = house(state);
  card.width = 412;
  document.body.append(card);
  await card.updateComplete;
  const root = card.shadowRoot!;
  const texts = (selector: string): string[] =>
    [...root.querySelectorAll(selector)].map((el) => el.textContent?.trim() ?? '');
  return {
    badge: root.querySelector('.fv-card__head .fv-badge')?.textContent?.trim(),
    names: texts('.fv-option__label'),
    lines: texts('.fv-option__value'),
  };
}

const NAMES = { disarm: 'Disarmed', arm_home: 'Partial', arm_away: 'Armed' };

describe('mode_names', () => {
  it('names a mode in the owner’s words, else in Fluvy’s', () => {
    const config = { mode_names: { disarm: 'Désarmé', arm_home: '  Partielle ', arm_away: '' } };
    expect(modeName(EN, config, mode('disarm'))).toBe('Désarmé');
    expect(modeName(EN, config, mode('arm_home'))).toBe('Partielle');
    expect(modeName(EN, config, mode('arm_away'))).toBe('Away');
    expect(modeName(EN, {}, mode('arm_night'))).toBe('Night');
    expect(modeName(EN, undefined, mode('disarm'))).toBe('Disarmed');
  });

  it('ignores a name that is not words', () => {
    const config = { mode_names: { disarm: 3 as unknown as string } };
    expect(modeName(EN, config, mode('disarm'))).toBe('Disarmed');
  });

  it('names its tiles, and the badge the mode in force where the owner named it', async () => {
    const home = await draw(panel('armed_home'), { mode_names: NAMES });
    expect(home.names).toEqual(['Disarmed', 'Partial', 'Armed']);
    expect(home.badge).toBe('Partial');
    // a mode in force with no name of the owner's says what the badge says today
    expect((await draw(panel('armed_home'), { mode_names: { arm_away: 'Armed' } })).badge).toBe(
      'Armed',
    );
    expect((await draw(panel('armed_away'))).badge).toBe('Armed');
    expect((await draw(panel('disarmed'), { mode_names: { disarm: 'Off' } })).badge).toBe('Off');
    // arming, pending and triggered keep Home Assistant's words
    const arming = panel('arming', 3, { next_state: 'armed_home' });
    expect((await draw(arming, { mode_names: NAMES })).badge).not.toBe('Partial');
    expect((await draw(panel('triggered'), { mode_names: NAMES })).badge).toBe('Triggered');
  });
});

describe('mode_descriptions and show_mode_descriptions', () => {
  it('reads the owner’s line for a mode, none where they wrote none', () => {
    const lines = { arm_home: ' Ground floor ', disarm: '', arm_away: 4 as unknown as string };
    expect(ownWords(lines, mode('arm_home'))).toBe('Ground floor');
    expect(ownWords(lines, mode('disarm'))).toBeUndefined();
    expect(ownWords(lines, mode('arm_away'))).toBeUndefined();
    expect(ownWords(undefined, mode('disarm'))).toBeUndefined();
  });

  it('says what each mode covers in the owner’s words where one is written, else in Fluvy’s', async () => {
    const drawn = await draw(panel('armed_home'), { mode_descriptions: { arm_home: 'Upstairs' } });
    expect(drawn.lines).toEqual(['Off', 'Upstairs', 'All zones']);
  });

  it('leaves every tile with its name alone where the lines are off, or one of the owner’s would wrap', async () => {
    const off = await draw(panel('armed_home'), { show_mode_descriptions: false });
    expect(off.lines).toEqual(['', '', '']);
    const long = { arm_home: 'The ground floor and the garage' };
    expect((await draw(panel('armed_home'), { mode_descriptions: long })).lines).toEqual([
      '',
      '',
      '',
    ]);
  });

  it('reads an empty line, the option’s first shape, as the lines off, and keeps the others', () => {
    const read = (config: Record<string, unknown>) =>
      normaliseConfig(
        { type: 'custom:fluvy-alarm-card', entity: ID, ...config },
        {
          ...FluvyAlarmCard.aliases,
        },
      );
    expect(read({ mode_descriptions: { disarm: '', arm_home: 'Upstairs' } })).toEqual({
      type: 'custom:fluvy-alarm-card',
      entity: ID,
      mode_descriptions: { arm_home: 'Upstairs' },
      show_mode_descriptions: false,
    });
    expect(read({ mode_descriptions: { disarm: ' ' } })).toEqual({
      type: 'custom:fluvy-alarm-card',
      entity: ID,
      show_mode_descriptions: false,
    });
    const kept = { mode_descriptions: { arm_home: 'Upstairs' } };
    expect(read(kept)).toEqual({ type: 'custom:fluvy-alarm-card', entity: ID, ...kept });
  });
});

describe('the editor’s Names of the modes', () => {
  const form = getConfigForm();
  /** The form as the editor shows it for `config` over the card's defaults, in a house with `state`. */
  const shown = (config: Record<string, unknown>, state = panel('disarmed')) => {
    const hass = house(state);
    const card = { type: 'custom:fluvy-alarm-card', entity: ID, ...config };
    return visibleFields(form.schema, { ...defaults(card, hass), ...card }, hass);
  };
  const find = (items: readonly HaFormSchemaItem[], name: string): HaFormSchemaItem | undefined => {
    for (const item of items) {
      if (item.name === name) return item;
      const inner = item.schema ? find(item.schema, name) : undefined;
      if (inner) return inner;
    }
    return undefined;
  };
  /** The group a field named `name` stands in. */
  const holding = (
    items: readonly HaFormSchemaItem[],
    name: string,
  ): HaFormSchemaItem | undefined => {
    for (const item of items) {
      if (item.schema?.some((field) => field.name === name)) return item;
      const inner = item.schema ? holding(item.schema, name) : undefined;
      if (inner) return inner;
    }
    return undefined;
  };
  const fieldsOf = (items: readonly HaFormSchemaItem[], name: string) =>
    find(items, name)?.schema?.map((field) => field.name);
  const label = (name: string) => form.computeLabel?.({ name } as HaFormSchemaItem, (k) => k);

  it('holds the names, the switch and the lines in one section', () => {
    expect(keys).toEqual(
      expect.arrayContaining(['mode_names', 'mode_descriptions', 'show_mode_descriptions']),
    );
    const section = holding(form.schema, 'mode_names');
    expect(section?.title).toBe('Names of the modes');
    expect(section?.helper).toBe('editor.mode_names_helper');
    expect(section?.schema?.map((item) => item.name)).toEqual([
      'mode_names',
      'show_mode_descriptions',
      'mode_descriptions',
    ]);
    expect(label('arm_away')).toBe('Away');
    expect(label('show_mode_descriptions')).toBe('What the modes cover');
  });

  it('offers a field for each mode the card draws: the panel’s, or those its `modes` keeps', () => {
    expect(fieldsOf(shown({}), 'mode_names')).toEqual(['disarm', 'arm_home', 'arm_away']);
    expect(fieldsOf(shown({}, panel('disarmed', 7)), 'mode_descriptions')).toEqual([
      'disarm',
      'arm_home',
      'arm_away',
      'arm_night',
    ]);
    expect(fieldsOf(shown({ modes: ['arm_away', 'disarm', 'arm_night'] }), 'mode_names')).toEqual([
      'disarm',
      'arm_away',
    ]);
    // a panel not known yet: every mode
    expect(fieldsOf(shown({ entity: 'alarm_control_panel.gone' }), 'mode_names')).toHaveLength(6);
  });

  it('shows the lines’ fields only while the lines show', () => {
    expect(defaults({ type: 'custom:fluvy-alarm-card' }, undefined)['show_mode_descriptions']).toBe(
      true,
    );
    expect(find(shown({ show_mode_descriptions: false }), 'mode_descriptions')).toBeUndefined();
    expect(find(shown({}), 'show_mode_descriptions')).toBeDefined();
  });
});
