// @vitest-environment happy-dom
import { ensureLanguage, plural, type HomeAssistant, type LovelaceCardConfig } from '@fluvy/core';
import { OUT_OF_REACH, outOfReachStates } from '@fluvy/demo-home/out-of-reach';
import { afterEach, describe, expect, it } from 'vitest';
import { appliancesHeight } from '../appliances-family.js';
import { cardForm, drawEditor, shownNames } from '../shared/fixtures/editor.js';
import { FluvyApplianceCard } from './appliance-card.js';
import { FluvyAppliancesCard } from './appliances-card.js';
import { allFixtures, de1, houseOf, type De1Moment } from './fixtures/index.js';
import { applianceDevices } from './kinds.js';

if (!customElements.get('fluvy-appliances-card'))
  customElements.define('fluvy-appliances-card', FluvyAppliancesCard);
if (!customElements.get('fluvy-appliance-card'))
  customElements.define('fluvy-appliance-card', FluvyApplianceCard);

const NOW = Date.parse('2026-10-17T12:00:00Z');
const AT = new Date(NOW).toISOString();
const HOUSE = {
  ...houseOf(allFixtures(NOW), NOW),
  themes: { darkMode: false },
  callService: async () => undefined,
  callWS: async () => ({}),
} as unknown as HomeAssistant;

type Mounted = FluvyAppliancesCard & { updateComplete: Promise<boolean> };

async function mount(
  config: Record<string, unknown>,
  hass: HomeAssistant = HOUSE,
): Promise<Mounted> {
  const card = document.createElement('fluvy-appliances-card') as Mounted;
  card.setConfig({
    type: 'custom:fluvy-appliances-card',
    _now: AT,
    ...config,
  } as LovelaceCardConfig);
  card.hass = hass;
  (card as unknown as { width: number }).width = 360;
  document.body.append(card);
  await card.updateComplete;
  await card.updateComplete;
  return card;
}

const root = (card: Mounted): ShadowRoot => card.shadowRoot as ShadowRoot;
const text = (el: Element | null | undefined): string =>
  (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const titles = (card: Mounted): string[] =>
  [...root(card).querySelectorAll('.al-rows .fv-row--bar .fv-row__title')].map(text);

afterEach(() => document.body.replaceChildren());

describe('what needs a hand, shorter', () => {
  it('lists a call for a hand and a failure by a word of the house’s where a row cannot hold them: "Check", "Error"', async () => {
    // a glyph of 24 px: "Needs attention" and "Something went wrong" are over a row's line, "Check" and "Error" not
    const ruler = {
      width: (_cls: string, text: string) => text.length * 24,
      pill: (_cls: string, text: string, sides: number) => text.length * 24 + sides,
      clear() {},
    };
    const said = async (moment: De1Moment): Promise<string> => {
      const hass = { ...HOUSE, ...houseOf([de1(moment)(NOW)], NOW, HOUSE) } as HomeAssistant;
      const card = await mount({ appliances: ['de1'] }, hass);
      Object.assign((card as unknown as { head: object }).head, { ruler });
      card.requestUpdate();
      await card.updateComplete;
      const sub = text(root(card).querySelector('.al-rows .fv-row__sub'));
      card.remove();
      return sub;
    };
    expect(await said('refill')).toBe('Check');
    expect(await said('fatal')).toBe('Error');
  });
});

describe('the rows in half a section: what each needs whole, the fold as bare as the rows', () => {
  /** The house's list three rows long at `width`, each glyph 10 wide: each row's classes, style, line, and the fold. */
  const drawn = async (width: number) => {
    const card = await mount({ max_rows: 3 });
    (card as unknown as { width: number }).width = width;
    Object.assign((card as unknown as { head: object }).head, {
      ruler: {
        width: (_cls: string, words: string) => words.length * 10,
        pill: (_cls: string, words: string, sides: number) => words.length * 10 + sides,
        clear() {},
      },
    });
    card.requestUpdate();
    await card.updateComplete;
    const rows = [...root(card).querySelectorAll('.al-rows .fv-row--bar')].map((row) => ({
      under: row.classList.contains('al-row--under'),
      style: row.getAttribute('style'),
      sub: text(row.querySelector('.fv-row__sub')),
    }));
    const fold = root(card).querySelector('.al-rows .fv-row--compact:not(.fv-row--bar)');
    return { rows, fold: { circle: Boolean(fold?.querySelector('.fv-ico')), says: text(fold) } };
  };

  it('runs a line on under the value where its shortest words would not hold beside it, the circles gone', async () => {
    // a 112 column: "15 min" leaves 40 beside it, under which "Refill" would be cut; under it, the row's 112
    expect(await drawn(152)).toEqual({
      rows: [
        { under: true, style: '--al-under:72px', sub: 'Rinse aid' },
        { under: false, style: null, sub: 'Salt' },
        { under: false, style: null, sub: 'Empty' },
      ],
      fold: { circle: false, says: '44 more' },
    });
  });

  it('keeps them beside their values and the fold its circle where the column holds them', async () => {
    // a 360 column: the dryer's "Waiting to be unloaded" whole beside its "Done", with its circle
    const wide = await drawn(400);
    expect(wide.rows.map((row) => row.under)).toEqual([false, false, false]);
    expect(wide.fold).toEqual({ circle: true, says: '44 more' });
  });
});

describe('tiles two a row or one, by what they may say (#338’s review)', () => {
  /**
   * The tiles at `width` (the house's, else `appliances`), a glyph 8 wide (99 for the `long` words): whether they stand
   * one a row, and what each says.
   */
  const drawn = async (
    width: number,
    {
      hass = HOUSE,
      long = '',
      appliances,
    }: { hass?: HomeAssistant; long?: string; appliances?: string[] } = {},
  ): Promise<{ one: boolean; says: string[] }> => {
    const card = await mount({ variant: 'tiles', ...(appliances ? { appliances } : {}) }, hass);
    (card as unknown as { width: number }).width = width;
    const measure = (words: string): number => (words === long ? 99 : words.length) * 8;
    Object.assign((card as unknown as { head: object }).head, {
      ruler: {
        width: (_cls: string, words: string) => measure(words),
        pill: (_cls: string, words: string, sides: number) => measure(words) + sides,
        clear() {},
      },
    });
    card.requestUpdate();
    await card.updateComplete;
    const tiles = root(card).querySelector('.al-tiles');
    const says = [...root(card).querySelectorAll('.al-tile .fv-row__sub')].map(text);
    card.remove();
    return { one: Boolean(tiles?.classList.contains('al-tiles--one')), says };
  };

  it('stand as their card’s width and words ask, the same whatever the appliances do, out of reach too', async () => {
    const live = await mount({ variant: 'tiles' });
    const ids = (live as unknown as { watched(): readonly string[] }).watched();
    live.remove();
    // 211: "Preheating" (80) is over half a row's 57, whatever is said now; 266 and 360: every word holds in two lines
    for (const [width, one] of [
      [211, true],
      [266, false],
      [360, false],
    ] as const)
      for (const hass of [
        HOUSE,
        ...OUT_OF_REACH.map((kind) => ({
          ...HOUSE,
          states: outOfReachStates(HOUSE.states, ids, kind),
        })),
      ])
        expect((await drawn(width, { hass })).one).toBe(one);
  });

  it('say the state in Fluvy’s word where what they say would not hold in two lines', async () => {
    const washer = { appliances: ['wp-washer'] };
    expect((await drawn(360, washer)).says[0]?.split(' · ')[0]).toBe('25 min');
    expect((await drawn(360, { ...washer, long: '25' })).says[0]?.split(' · ')[0]).toBe('Running');
  });
});

describe('what a running appliance is doing, whole or not at all (1.22)', () => {
  it('says it under the name where it holds, and gives way where it would be cut, the circle and the time left kept', async () => {
    // a glyph of 12 px: "Cycle rinsing" holds beside the time left; of 16, it would be cut ("Centrifugando" at 211)
    const said = async (glyph: number): Promise<[string, boolean, string]> => {
      const card = await mount({ appliances: ['wp-washer'] });
      const ruler = {
        width: (_cls: string, words: string) => words.length * glyph,
        pill: (_cls: string, words: string, sides: number) => words.length * glyph + sides,
        clear() {},
      };
      Object.assign((card as unknown as { head: object }).head, { ruler });
      card.requestUpdate();
      await card.updateComplete;
      const row = root(card).querySelector('.al-rows .fv-row--bar');
      const line: [string, boolean, string] = [
        text(row?.querySelector('.fv-row__sub')),
        Boolean(row?.querySelector('.fv-ico')),
        text(row?.querySelector('.fv-row__value')),
      ];
      card.remove();
      return line;
    };
    expect(await said(12)).toEqual(['Cycle rinsing', true, '25 min']);
    expect(await said(16)).toEqual(['', true, '25 min']);
  });
});

describe('the house’s appliances', () => {
  // the owner's rule (1.9): the house's appliances are found in its registries, so their entities unavailable, unknown
  // or gone from the house leave every row, tile and whole card in place, each drawn as its live one is
  it.each(
    (['rows', 'compact', 'tiles', 'cards'] as const).flatMap((variant) =>
      OUT_OF_REACH.map((kind) => [variant, kind] as const),
    ),
  )(
    'as %s keeps every appliance of the house while their entities are %s',
    async (variant, kind) => {
      const config = { variant, max_rows: 30 };
      const live = await mount(config);
      const ids = (live as unknown as { watched(): readonly string[] }).watched();
      const gone = await mount(config, {
        ...HOUSE,
        states: outOfReachStates(HOUSE.states, ids, kind),
      });
      const parts = (card: Mounted): number =>
        root(card).querySelectorAll('.fv-row--bar, .al-tile, fluvy-appliance-card').length;
      expect(parts(gone)).toBeGreaterThan(0);
      expect(parts(gone)).toBe(parts(live));
      if (variant !== 'cards') return;
      // each whole card its live twin's sections, in the list's order (the cards keep their places)
      const wholes = async (card: Mounted): Promise<string[][]> => {
        const cards = [...root(card).querySelectorAll('fluvy-appliance-card')] as Array<
          FluvyApplianceCard & { updateComplete: Promise<boolean> }
        >;
        await Promise.all(cards.map((whole) => whole.updateComplete));
        return cards.map((whole) =>
          [...(whole.shadowRoot?.querySelector('article')?.children ?? [])].map(
            (el) =>
              `${el.tagName.toLowerCase()}.${[...el.classList]
                .filter((c) => !/^is-|^fv-tone--/.test(c))
                .sort()
                .join('.')}`,
          ),
        );
      };
      expect(await wholes(gone)).toEqual(await wholes(live));
    },
  );

  it('lists every appliance of the house, what needs a hand first, then what runs (ending soonest), then the rest', async () => {
    const card = await mount({ max_rows: 30 });
    const count = applianceDevices(HOUSE).length;
    // thirty rows at most, the rest under the fold
    expect(titles(card)).toHaveLength(Math.min(30, count));
    expect(text(root(card).querySelector('.al-rows:last-child .fv-row__title'))).toBe(
      `${count - 30} more`,
    );
    // a load to take out, a door left open, a failure or a reminder lead, then what runs
    const first = root(card).querySelector('.al-rows .fv-row--bar .fv-row__sub');
    expect(first?.classList.contains('fv-row__sub--warning')).toBe(true);
    const values = [...root(card).querySelectorAll('.al-rows .fv-row--bar')].map((row) => ({
      warning: Boolean(row.querySelector('.fv-row__sub--warning')),
      value: text(row.querySelector('.fv-row__value')),
    }));
    const lastWarning = values.map((row) => row.warning).lastIndexOf(true);
    expect(values.slice(0, lastWarning + 1).every((row) => row.warning)).toBe(true);
  });

  it('counts what runs, what is done and what rests in its head', async () => {
    const card = await mount({});
    expect(text(root(card).querySelector('.fv-card__sub'))).toMatch(
      /^\d+ running · \d+ done · \d+ at rest$/,
    );
  });

  // the global judge (1.9): one appliance is "1 läuft", never "1 laufen"
  it.each([
    ['de', 'running_count', '1 läuft', '2 laufen'],
    ['es', 'done_count', '1 terminado', '2 terminados'],
    ['fr', 'done_count', '1 terminé', '2 terminés'],
  ] as const)('counts one and two in %s, each in its number', async (language, key, one, two) => {
    await ensureLanguage(language);
    const hass = { language };
    expect(plural(hass, `appliance.${key}`, 1, { count: 1 })).toBe(one);
    expect(plural(hass, `appliance.${key}`, 2, { count: 2 })).toBe(two);
    // and the head says each count in its number
    const card = await mount({}, { ...HOUSE, language } as HomeAssistant);
    const parts = text(root(card).querySelector('.fv-card__sub')).split(' · ');
    const forms = [one, two].map((said) => said.slice(2));
    const ours = parts.filter((part) => forms.includes(part.replace(/^\d+ /, '')));
    expect(ours).toHaveLength(1);
    for (const part of ours) {
      const n = Number(part.split(' ')[0]);
      expect(part).toBe(`${n} ${n === 1 ? forms[0] : forms[1]}`);
    }
  });

  it('folds what is over its rows into a “more” row, which opens the rest', async () => {
    const card = await mount({ max_rows: 3 });
    expect(titles(card)).toHaveLength(3);
    const more = [...root(card).querySelectorAll<HTMLElement>('.fv-row--tap')].find((row) =>
      /more$/.test(text(row)),
    );
    expect(more).toBeDefined();
    more?.click();
    await card.updateComplete;
    expect(titles(card).length).toBeGreaterThan(3);
  });

  it('lists the appliances it names, in their order, each with its own name', async () => {
    const card = await mount({
      sort: 'name',
      appliances: [{ device: 'lg-washer', name: 'Laundry' }, 'hc-oven', 'lg-fridge'],
    });
    expect(titles(card)).toEqual(['Backofen', 'Kühlschrank', 'Laundry']);
  });

  it('says a state once: an appliance switched off long after its cycle says it at its row’s end alone', async () => {
    const row = async (at: number): Promise<{ sub: string | null; value: string }> => {
      const card = await mount({ appliances: ['lg-dryer'], _now: new Date(at).toISOString() });
      const bar = root(card).querySelector('.al-rows .fv-row--bar');
      const said = {
        sub: bar?.querySelector('.fv-row__sub') ? text(bar.querySelector('.fv-row__sub')) : null,
        value: text(bar?.querySelector('.fv-row__value')),
      };
      card.remove();
      return said;
    };
    // done 40 minutes ago: what it waits for under its name
    expect(await row(NOW)).toEqual({ sub: 'Waiting to be unloaded · 40 min', value: 'Done' });
    // switched off and its cycle hours behind it: "Off" at its end, nothing under its name to say it again
    expect(await row(NOW + 3 * 3_600_000)).toEqual({ sub: null, value: 'Off' });
  });

  it('says why it is empty, and hides itself then where asked', async () => {
    const none = await mount({ appliances: [] });
    expect(text(root(none).querySelector('.fv-empty-state'))).toBe('No appliance found');
    const quiet = await mount({ show: 'active', appliances: ['miele-coffee'] });
    expect(text(root(quiet).querySelector('.fv-empty-state'))).toBe('Nothing running');
    const hidden = await mount({ appliances: [], hide_empty: true });
    expect(hidden.hidden).toBe(true);
  });

  it('knows its height at a 360 column: rows, compact rows, tiles, an empty list', () => {
    const rows = (n: number) => Array.from({ length: n }, (_, i) => `d${i}`);
    // the rows start 4 under the head (88), not a list's 16
    expect(FluvyAppliancesCard.layoutHeight({ type: 'x', appliances: rows(3) })).toBe(88 + 3 * 76);
    expect(appliancesHeight({ type: 'x', appliances: rows(3), variant: 'compact' })).toBe(
      88 + 3 * 48,
    );
    // the house's appliances, which the config cannot count: as many as the fold allows, and the fold row
    expect(appliancesHeight({ type: 'x' })).toBe(88 + 6 * 76 + 4 + 48);
    expect(appliancesHeight({ type: 'x', max_rows: 4, variant: 'compact' })).toBe(88 + 4 * 48 + 52);
    expect(appliancesHeight({ type: 'x', appliances: rows(8) })).toBe(88 + 6 * 76 + 52);
    // tiles with their pictures (88), or with their circles (84)
    expect(appliancesHeight({ type: 'x', appliances: rows(3), variant: 'tiles' })).toBe(
      100 + 2 * 88 + 8,
    );
    expect(
      appliancesHeight({ type: 'x', appliances: rows(3), variant: 'tiles', picture: 'icon' }),
    ).toBe(100 + 2 * 84 + 8);
    expect(appliancesHeight({ type: 'x', appliances: [] }) % 4).toBe(0);
    // whole cards one under the other, 16 apart: a washer's 376, a toaster's row 88
    expect(
      appliancesHeight({
        type: 'x',
        variant: 'cards',
        appliances: [
          { device: 'a', kind: 'washer' },
          { device: 'b', kind: 'toaster' },
        ],
      }),
    ).toBe(376 + 16 + 88);
  });

  it('lays each appliance out as its whole card, side by side, as listed: the automatic dashboard’s band (#47)', async () => {
    const card = await mount({
      variant: 'cards',
      picture: 'icon',
      confirm: ['start', 'stop'],
      appliances: [
        { device: 'lg-fridge', kind: 'fridge' },
        'hc-oven',
        {
          device: 'lg-washer',
          rows: ['program', 'energy'],
          confirm: [],
          roles: [{ role: 'remote', entity: 'none' }],
        },
      ],
    });
    type Whole = HTMLElement & { config: Record<string, unknown>; hass: HomeAssistant };
    const wholes = (): Whole[] => [...root(card).querySelectorAll<Whole>('.al-cards > *')];
    // no head and no surface of its own: the cards stand in the section as its own would
    expect(root(card).querySelector('.fv-card__head, article')).toBeNull();
    expect(card.getGridOptions().columns).toBe('full');
    // as listed (whole cards never trade places), each its item as its config, the list's picture where it names none
    expect(wholes().map((whole) => whole.config['device'])).toEqual([
      'lg-fridge',
      'hc-oven',
      'lg-washer',
    ]);
    expect(wholes()[0]!.config).toMatchObject({
      type: 'custom:fluvy-appliance-card',
      kind: 'fridge',
      picture: 'icon',
      confirm: ['start', 'stop'],
      _now: AT,
    });
    expect(wholes()[2]!.config['rows']).toEqual(['program', 'energy']);
    // its roles as named, a role named none among them (#127)
    expect(wholes()[2]!.config['roles']).toEqual([{ role: 'remote', entity: 'none' }]);
    // what its whole cards ask before (#120): the list's, where an appliance names nothing of its own
    expect(wholes()[2]!.config['confirm']).toEqual([]);
    // the list's own surface is its cards' (they are its surfaces): its border (1.19, #171), its blur (1.23, #213) and
    // its colours as named (1.25, #250) too, none said none passed
    expect(wholes()[0]!.config).not.toHaveProperty('card_border');
    expect(wholes()[0]!.config).not.toHaveProperty('card_blur');
    expect(wholes()[0]!.config).not.toHaveProperty('exact_colors');
    const bare = await mount({
      variant: 'cards',
      card_border: false,
      card_blur: false,
      exact_colors: true,
      appliances: ['hc-oven'],
    });
    expect(root(bare).querySelector<Whole>('.al-cards > *')?.config).toMatchObject({
      card_border: false,
      card_blur: false,
      exact_colors: true,
    });
    // the unit of its temperatures (#316) too, where it has one of its own
    expect(wholes()[0]!.config).not.toHaveProperty('temperature_unit');
    const fahrenheit = await mount({
      variant: 'cards',
      temperature_unit: 'f',
      appliances: ['hc-oven'],
    });
    expect(root(fahrenheit).querySelector<Whole>('.al-cards > *')?.config).toMatchObject({
      temperature_unit: 'f',
    });
    // a whole card holds in 300 at least (four across a desktop's band), rows alone in 240
    const grid = root(card).querySelector<HTMLElement>('.al-cards');
    expect(grid?.style.getPropertyValue('--al-least')).toBe('300px');
    const rows = await mount({
      variant: 'cards',
      appliances: [{ device: 'tuya-kettle', variant: 'row' }],
    });
    expect(
      root(rows).querySelector<HTMLElement>('.al-cards')?.style.getPropertyValue('--al-least'),
    ).toBe('240px');
    // the same cards on the next render, every change of the house reaching them
    const [first] = wholes();
    const next = { ...HOUSE, states: { ...HOUSE.states } } as HomeAssistant;
    card.hass = next;
    await card.updateComplete;
    expect(wholes()[0]).toBe(first);
    expect(first!.hass.states).toBe(next.states);
    // sorted by name where asked
    const named = await mount({
      variant: 'cards',
      sort: 'name',
      appliances: ['lg-washer', 'hc-oven'],
    });
    expect(
      [...root(named).querySelectorAll<Whole>('.al-cards > *')].map(
        (whole) => whole.config['device'],
      ),
    ).toEqual(['hc-oven', 'lg-washer']);
  });
});

describe('the appliances card’s editor offers what acts in its style (#58)', () => {
  const shown = async (config: Record<string, unknown>): Promise<string[]> =>
    shownNames(
      cardForm(
        await drawEditor(await FluvyAppliancesCard.getConfigElement(), {
          type: 'custom:fluvy-appliances-card',
          ...config,
        }),
      ).schema,
    );
  const HEAD = ['title', 'subtitle', 'icon', 'show_icon', 'show_count', 'tone', 'color'];
  const SURFACE = ['card_color', 'tap_action', 'hold_action'];

  it('a picture for tiles and whole cards, which draw one; a row has its circle', async () => {
    expect(await shown({ variant: 'tiles' })).toContain('picture');
    expect(await shown({ variant: 'cards' })).toContain('picture');
    expect(await shown({})).not.toContain('picture');
    expect(await shown({ variant: 'compact' })).not.toContain('picture');
  });

  it('whole cards are every one there is, without the list’s head while one is shown, and none at all when an empty list hides', async () => {
    const rows = await shown({});
    for (const name of [...HEAD, ...SURFACE, 'max_rows']) expect(rows).toContain(name);
    const cards = await shown({ variant: 'cards' });
    expect(cards).not.toContain('max_rows');
    // with nothing to show, whole cards draw the list's head and its empty panel: its words, its colours, its actions
    for (const name of [...HEAD, ...SURFACE, 'empty_text', 'hide_empty'])
      expect(cards).toContain(name);
    const hidden = await shown({ variant: 'cards', hide_empty: true });
    for (const name of [...HEAD, ...SURFACE]) expect(hidden).not.toContain(name);
    for (const name of ['show', 'sort', 'picture', 'hide_empty']) expect(hidden).toContain(name);
  });
});
