// @vitest-environment happy-dom
import {
  setChartDefaults,
  CHART_DEFAULTS,
  type HaFormSchemaItem,
  type HomeAssistant,
} from '@fluvy/core';
import { afterEach, describe, expect, it } from 'vitest';
import { FluvyHumidityCard, type HumidityCardConfig } from './humidity-card.js';
import * as humidityEditor from './humidity-editor.js';
import { loadChartEngine } from '../shared/chart-load.js';

if (!customElements.get('fluvy-humidity-card'))
  customElements.define('fluvy-humidity-card', FluvyHumidityCard);
// the liquid is the chart engine's: it lands as the bundle starts, so a card has it from its first render
await loadChartEngine();

const house = (): HomeAssistant =>
  ({
    language: 'en',
    locale: { language: 'en', number_format: 'language', time_format: '24' },
    states: {
      'sensor.humidity': {
        entity_id: 'sensor.humidity',
        state: '46',
        attributes: { unit_of_measurement: '%', device_class: 'humidity', friendly_name: 'Living' },
        last_changed: '',
        last_updated: '',
      },
    },
    entities: {},
    devices: {},
    areas: {},
    localize: (key: string) => key,
    callWS: async () => ({}),
  }) as unknown as HomeAssistant;

async function mount(config: Partial<HumidityCardConfig>): Promise<FluvyHumidityCard> {
  const card = document.createElement('fluvy-humidity-card') as FluvyHumidityCard;
  card.setConfig({ type: 'custom:fluvy-humidity-card', entity: 'sensor.humidity', ...config });
  card.hass = house();
  document.body.append(card);
  await card.updateComplete;
  return card;
}

const ruler = (card: FluvyHumidityCard): Element | null =>
  card.shadowRoot!.querySelector('.so-band fluvy-ruler');

afterEach(() => {
  document.body.replaceChildren();
  setChartDefaults({ settings: CHART_DEFAULTS, sets: [] });
});

describe('the humidity’s ruler, in its gauge styles', () => {
  it('rides its marker on the comfort ruler as 1.10 did while the house keeps its factory gauge', async () => {
    const card = await mount({});
    expect(ruler(card)?.hasAttribute('marker')).toBe(true);
    expect(ruler(card)?.hasAttribute('readonly')).toBe(false);
    expect(card.shadowRoot!.querySelector('.so-band__zone')).not.toBeNull();
  });

  it('rides its needle where the card or the house says ruler, as a reading wears no knob (1.27); a dial reads ticks', async () => {
    const own = ruler(await mount({ gauge: 'ruler' }));
    expect([own?.hasAttribute('marker'), own?.hasAttribute('readonly')]).toEqual([true, false]);
    setChartDefaults({ settings: { ...CHART_DEFAULTS, gauge: 'ruler' }, sets: [] });
    expect(ruler(await mount({}))?.hasAttribute('readonly')).toBe(false);
    setChartDefaults({ settings: { ...CHART_DEFAULTS, gauge: 'dial' }, sets: [] });
    expect(ruler(await mount({}))?.hasAttribute('marker')).toBe(true);
  });

  it('offers its two looks, the ruler and the liquid, and motion beside the liquid', () => {
    const row = humidityEditor
      .getConfigForm()
      .schema.find((item) => item.schema?.some((field) => field.name === 'gauge'));
    const [gauge, animate] = row?.schema as HaFormSchemaItem[];
    expect(
      (gauge?.selector as { select: { options: { value: string }[] } }).select.options.map(
        (o) => o.value,
      ),
    ).toEqual(['ticks', 'liquid']);
    expect(animate?.name).toBe('animate');
    expect(animate?.when?.({ gauge: 'liquid' })).toBe(true);
    expect(animate?.when?.({ gauge: 'ticks' })).toBe(false);
  });
});

describe('the humidity’s reading as a bar (#271)', () => {
  const look = (card: FluvyHumidityCard) => {
    const drawn = ruler(card) as unknown as { look: string; band: number } | null;
    return {
      look: drawn?.look,
      band: drawn?.band,
      bar: card.shadowRoot!.querySelector('.so-band')?.classList.contains('is-bar'),
      scale: card.shadowRoot!.querySelector('.fv-ruler-labels') !== null,
    };
  };

  it('draws a bar of its own in 16 through its band, no scale unless asked, the card that much shorter', async () => {
    expect(look(await mount({ reading_style: 'bar' }))).toEqual({
      look: 'bar',
      band: 16,
      bar: true,
      scale: false,
    });
    expect(look(await mount({ reading_style: 'bar', reading_scale: true })).scale).toBe(true);
    const base = {
      type: 'custom:fluvy-humidity-card',
      entity: 'sensor.humidity',
      show_trend: false,
    };
    expect(FluvyHumidityCard.layoutHeight(base)).toBe(236);
    expect(FluvyHumidityCard.layoutHeight({ ...base, reading_style: 'bar' })).toBe(236 - 48);
    expect(
      FluvyHumidityCard.layoutHeight({ ...base, reading_style: 'bar', reading_scale: true }),
    ).toBe(236 - 28);
    expect(FluvyHumidityCard.layoutHeight({ ...base, reading_scale: false })).toBe(236 - 20);
    // a liquid of its own stands in the whole room, whatever is said of a reading
    expect(FluvyHumidityCard.layoutHeight({ ...base, gauge: 'liquid', reading_style: 'bar' })).toBe(
      236,
    );
  });

  it('asks for the ruler in a house of liquids where it says how its reading is drawn, and only then', async () => {
    setChartDefaults({ settings: { ...CHART_DEFAULTS, gauge: 'liquid' }, sets: [] });
    expect(look(await mount({ reading_style: 'bar' })).look).toBe('bar');
    expect(ruler(await mount({ reading_scale: false }))).not.toBeNull();
    // the editor shows the scale said and the house's style: the liquid still, and its motion offered
    expect(ruler(await mount({ reading_style: 'house', reading_scale: true }))).toBeNull();
    const animate = humidityEditor
      .getConfigForm()
      .schema.flatMap((item) => item.schema ?? [item])
      .find((field) => field.name === 'animate');
    expect(animate?.when?.({ reading_style: 'house', reading_scale: true })).toBe(true);
  });
});

describe('the humidity’s liquid', () => {
  it('takes the ruler’s room and its labels’, its level the reading, where the card or the house says liquid', async () => {
    const card = await mount({ gauge: 'liquid' });
    const scene = card.shadowRoot!.querySelector('.so-band .fc-water') as HTMLElement;
    expect(scene.style.height).toBe('64px');
    expect(ruler(card)).toBeNull();
    expect(card.shadowRoot!.querySelector('.fv-ruler-labels')).toBeNull();
    // the figure is the readout's over it: the liquid says nothing
    expect(scene.querySelector('.fc-reading')).toBeNull();
    setChartDefaults({ settings: { ...CHART_DEFAULTS, gauge: 'liquid' }, sets: [] });
    expect((await mount({})).shadowRoot!.querySelector('.so-band .fc-water')).not.toBeNull();
  });

  it('rests on its first frame where the card says so', async () => {
    const card = await mount({ gauge: 'liquid', animate: false });
    expect(card.shadowRoot!.querySelector('.fc-water')?.classList.contains('is-still')).toBe(true);
  });
});
