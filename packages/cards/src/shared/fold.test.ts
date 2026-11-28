// @vitest-environment happy-dom
import type { HassEntity, HomeAssistant, LovelaceCardConfig } from '@fluvy/core';
import { afterEach, describe, expect, it } from 'vitest';
import { FluvyActionsCard } from '../actions/actions-card.js';
import { FluvyBarsCard } from '../bars/bars-card.js';
import { FluvyEntitiesCard } from '../entities/entities-card.js';
import { helpersHeight } from '../helpers/helpers-card.js';
import { lightHeight } from '../light/light-card.js';
import { lightsHeight } from '../lights/lights-card.js';
import { thermostatsHeight } from '../thermostats-family.js';
import { updatesHeight } from '../updates/updates-card.js';
import { vacuumHeight } from '../vacuum-family.js';
import { foldedRows, rowsUnder, sectionsHeight } from './heights.js';
import { folded } from './lists.js';

/*
 * #290: a list folded behind its "N more" row (`max_rows`): its first rows drawn, the row under them opening the rest
 * in place and folding it again; one row over is a row, never "1 more"; rows a condition hides are not counted; a list
 * that ends in the dashboards' row to the rest elsewhere (`more_path`) never folds; left out, every row as ever.
 */

if (!customElements.get('fluvy-entities-card'))
  customElements.define('fluvy-entities-card', FluvyEntitiesCard);

const state = (entity_id: string, value: string, attributes: Record<string, unknown> = {}) =>
  ({
    entity_id,
    state: value,
    attributes: { friendly_name: entity_id.split('.')[1]!.replace(/_/g, ' '), ...attributes },
    last_changed: '',
    last_updated: '',
  }) as HassEntity;

const SWITCHES = ['hall', 'kitchen', 'porch', 'garden', 'garage', 'study'].map((room) =>
  state(`switch.${room}`, room === 'porch' ? 'on' : 'off'),
);

const hass = {
  states: Object.fromEntries(SWITCHES.map((s) => [s.entity_id, s])),
  entities: {},
  devices: {},
  areas: {},
  language: 'en',
  locale: { language: 'en' },
  config: { unit_system: { temperature: '°C' } },
} as unknown as HomeAssistant;

const IDS = SWITCHES.map((s) => s.entity_id);

async function mount(config: Record<string, unknown>): Promise<ShadowRoot> {
  const card = document.createElement('fluvy-entities-card') as FluvyEntitiesCard;
  card.setConfig({ type: 'custom:fluvy-entities-card', ...config });
  card.hass = hass;
  document.body.append(card);
  await card.updateComplete;
  return card.shadowRoot as ShadowRoot;
}

/** The rows' titles as drawn, the fold's among them. */
const titles = (root: ShadowRoot) =>
  [...root.querySelectorAll('.fv-rows > .fv-row, .fv-rows > .fv-section')].map((row) =>
    row.querySelector('.fv-row__title, .fv-label')?.textContent?.trim(),
  );

afterEach(() => document.body.replaceChildren());

describe('how many rows a fold shows', () => {
  it('its first `max_rows` where more than one more follows them, else every one', () => {
    expect(folded(6, 3)).toBe(3);
    expect(folded(5, 3)).toBe(3);
    // one over the fold is a row of its own, never "1 more"
    expect(folded(4, 3)).toBe(4);
    expect(folded(3, 3)).toBe(3);
    expect(folded(2, 3)).toBe(2);
    // a fold it asks none of, or none it can keep to: every row
    for (const asked of [undefined, null, 0, -2, 'many', Number.NaN])
      expect(folded(6, asked)).toBe(6);
    // a figure in words, as YAML may write it, is a figure
    expect(folded(6, '2')).toBe(2);
    expect(folded(6, 2.4)).toBe(2);
  });

  it('draws those rows and its own', () => {
    expect(foldedRows(6, 3)).toBe(4);
    expect(foldedRows(4, 3)).toBe(4);
    expect(foldedRows(6, undefined)).toBe(6);
  });
});

describe('the Entities card folded (#290)', () => {
  it('draws its first rows and "N more", which opens the rest in place and folds them again', async () => {
    const root = await mount({ title: 'Switches', rows: IDS, max_rows: 3 });
    expect(titles(root)).toEqual(['hall', 'kitchen', 'porch', '3 more']);
    const fold = [...root.querySelectorAll<HTMLElement>('.fv-rows > .fv-row')].at(-1)!;
    expect(fold.getAttribute('aria-expanded')).toBe('false');
    expect(fold.getAttribute('aria-label')).toBe('3 more');
    fold.click();
    await (root.host as FluvyEntitiesCard).updateComplete;
    expect(titles(root)).toEqual([
      'hall',
      'kitchen',
      'porch',
      'garden',
      'garage',
      'study',
      'Show less',
    ]);
    const open = [...root.querySelectorAll<HTMLElement>('.fv-rows > .fv-row')].at(-1)!;
    expect(open.getAttribute('aria-expanded')).toBe('true');
    open.click();
    await (root.host as FluvyEntitiesCard).updateComplete;
    expect(titles(root)).toEqual(['hall', 'kitchen', 'porch', '3 more']);
  });

  it('draws one row over the fold instead of "1 more", and every row where it asks none', async () => {
    expect(titles(await mount({ rows: IDS.slice(0, 4), max_rows: 3 }))).toEqual([
      'hall',
      'kitchen',
      'porch',
      'garden',
    ]);
    expect(titles(await mount({ rows: IDS }))).toHaveLength(6);
  });

  it('counts none a condition hides, and keeps the head’s count whole', async () => {
    const root = await mount({
      title: 'Switches',
      show_count: true,
      rows: [
        ...IDS.slice(0, 4),
        ...IDS.slice(4).map((entity) => ({ entity, show_when: { state: 'on' } })),
      ],
      max_rows: 3,
    });
    // two rows hidden by their condition: four show, one over the fold, so no fold
    expect(titles(root)).toEqual(['hall', 'kitchen', 'porch', 'garden']);
    expect(root.querySelector('.fv-badge')?.textContent?.trim()).toBe('1 on');
  });

  it('keeps a section over the rows it shows, and none over those it folds', async () => {
    const rows = [
      { section: 'Downstairs' },
      ...IDS.slice(0, 3),
      { section: 'Outside' },
      ...IDS.slice(3),
    ];
    const root = await mount({ rows, max_rows: 3 });
    expect(titles(root)).toEqual(['Downstairs', 'hall', 'kitchen', 'porch', '3 more']);
    const config = { type: 'custom:fluvy-entities-card', title: 'T', rows } as LovelaceCardConfig;
    // the head and 8, the rows the fold shows and its row, the first section's label (28)
    expect(FluvyEntitiesCard.layoutHeight({ ...config, max_rows: 3 })).toBe(92 + 4 * 60 + 28);
    expect(FluvyEntitiesCard.layoutHeight(config)).toBe(92 + 6 * 60 + 28 + 28);
    expect(sectionsHeight(rows, 28, 3)).toBe(28);
    expect(sectionsHeight(rows, 28, 4)).toBe(56);
  });

  it('never folds a list that ends in the row to the rest elsewhere: that row is its fold', async () => {
    const root = await mount({
      rows: IDS,
      max_rows: 2,
      more: 4,
      more_path: '/fluvy-auto/home-lights',
    });
    expect(titles(root)).toEqual([...IDS.map((id) => id.split('.')[1]), '4 more']);
    const config = { type: 'custom:fluvy-entities-card', rows: IDS, more: 4, more_path: '/x' };
    expect(FluvyEntitiesCard.layoutHeight({ ...config, max_rows: 2 })).toBe(
      FluvyEntitiesCard.layoutHeight(config),
    );
  });

  it('declares the rows the fold shows and its row, compact ones too', () => {
    const config = { type: 'custom:fluvy-entities-card', title: 'T', rows: IDS };
    expect(FluvyEntitiesCard.layoutHeight({ ...config, max_rows: 3 })).toBe(92 + 4 * 60);
    expect(FluvyEntitiesCard.layoutHeight({ ...config, max_rows: 5 })).toBe(92 + 6 * 60);
    expect(FluvyEntitiesCard.layoutHeight({ ...config, variant: 'compact', max_rows: 2 })).toBe(
      92 + 3 * 48,
    );
  });
});

describe('every other card whose list folds (#290) declares the rows it shows and its fold’s', () => {
  const six = IDS;

  it('the Bars card: its bar rows, the fold a list’s row', () => {
    const bars = { type: 'custom:fluvy-bars-card', rows: six };
    const two = { type: 'custom:fluvy-bars-card', rows: six.slice(0, 2) };
    expect(FluvyBarsCard.layoutHeight({ ...bars, max_rows: 2 })).toBe(
      FluvyBarsCard.layoutHeight(two) + 60,
    );
    expect(FluvyBarsCard.layoutHeight({ ...bars, variant: 'compact', max_rows: 2 })).toBe(
      FluvyBarsCard.layoutHeight({ ...two, variant: 'compact' }) + 48,
    );
  });

  it('the Updates, Actions and Helpers cards', () => {
    const updates = { type: 'custom:fluvy-updates-card', entities: six };
    expect(updatesHeight({ ...updates, max_rows: 2 }, 6)).toBe(updatesHeight(updates, 3));
    const actions = { type: 'custom:fluvy-actions-card', rows: six };
    expect(FluvyActionsCard.layoutHeight({ ...actions, max_rows: 2 })).toBe(
      FluvyActionsCard.layoutHeight({ ...actions, rows: six.slice(0, 3) }),
    );
    expect(FluvyActionsCard.layoutHeight({ ...actions, columns: 2, max_rows: 3 })).toBe(
      FluvyActionsCard.layoutHeight({ ...actions, columns: 2, rows: six.slice(0, 3) }) + 68,
    );
    // the fold's row joins the rows before it, or stands in its own group after a block
    const helpers = { type: 'custom:fluvy-helpers-card', rows: six };
    expect(helpersHeight({ ...helpers, max_rows: 2 })).toBe(
      helpersHeight({ ...helpers, rows: six.slice(0, 3) }),
    );
    const blocks = {
      type: 'custom:fluvy-helpers-card',
      rows: six.map((_, i) => `input_text.t${i}`),
    };
    expect(helpersHeight({ ...blocks, max_rows: 2 })).toBe(
      helpersHeight({ ...blocks, rows: blocks.rows.slice(0, 2) }) + 16 + 60,
    );
  });

  it('the Thermostats card: rows, compact rows, and the tiles with the fold’s row 16 under them', () => {
    const climates = six.map((id) => id.replace('switch.', 'climate.'));
    const card = { type: 'custom:fluvy-thermostats-card', thermostats: climates };
    const three = { ...card, thermostats: climates.slice(0, 3) };
    expect(thermostatsHeight({ ...card, max_rows: 2 })).toBe(thermostatsHeight(three));
    expect(thermostatsHeight({ ...card, variant: 'compact', max_rows: 2 })).toBe(
      thermostatsHeight({ ...three, variant: 'compact' }),
    );
    expect(thermostatsHeight({ ...card, variant: 'tiles', max_rows: 2 })).toBe(
      thermostatsHeight({ ...card, thermostats: climates.slice(0, 2), variant: 'tiles' }) + 16 + 48,
    );
  });

  it('the Room lights card in rows, and none of its other variants', () => {
    const lights = six.map((id) => id.replace('switch.', 'light.'));
    const rows = { type: 'custom:fluvy-lights-card', variant: 'rows' as const, lights };
    expect(lightsHeight({ ...rows, max_rows: 2 })).toBe(
      lightsHeight({ ...rows, lights: lights.slice(0, 3) }),
    );
    for (const variant of ['row', 'chips', 'tiles'] as const)
      expect(lightsHeight({ ...rows, variant, max_rows: 2 }), variant).toBe(
        lightsHeight({ ...rows, variant }),
      );
  });

  it('the rows under a card of one device: a light’s, a robot’s', () => {
    const light = { type: 'custom:fluvy-light-card', entity: 'light.sofa', rows: six };
    expect(rowsUnder({ ...light, max_rows: 2 })).toBe(16 + 3 * 60);
    expect(rowsUnder({ ...light, max_rows: 2, show_rows: false })).toBe(0);
    expect(lightHeight({ ...light, max_rows: 2 })).toBe(
      lightHeight({ ...light, rows: six.slice(0, 3) }),
    );
    const robot = { type: 'custom:fluvy-vacuum-card', entity: 'vacuum.robot', rows: six };
    expect(vacuumHeight({ ...robot, max_rows: 4 })).toBe(
      vacuumHeight({ ...robot, rows: six.slice(0, 5) }),
    );
  });
});
