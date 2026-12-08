// @vitest-environment happy-dom
import type { HomeAssistant, LovelaceCardConfig } from '@fluvy/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { alertsHeight } from '../alerts-family.js';
import { FluvyAlertsCard } from './alerts-card.js';
import { change, house, iso, KIOSK, MINUTE, NOW, type HouseOptions, type Seed } from './fixture.js';
import { alertFields, ALERTS_LIST } from './form.js';
import type { PersistentNotification } from './notifications.js';
import type { FluvyAlertsSheet } from './sheet/alerts-sheet.js';

if (!customElements.get('fluvy-alerts-card'))
  customElements.define('fluvy-alerts-card', FluvyAlertsCard);

const AT = new Date(NOW).toISOString();
const battery = (state: string, device: string): Seed => ({
  state,
  attributes: { device_class: 'battery', unit_of_measurement: '%' },
  device,
  changed: NOW - 2 * 60 * MINUTE,
});
const door = (state: string, minutes = 6): Seed => ({
  state,
  attributes: { device_class: 'door' },
  changed: NOW - minutes * MINUTE,
});

/** Home Assistant's notifications (#344): an automation's two about the washer, a failed backup's, a login's. */
const NOTIFICATIONS: readonly PersistentNotification[] = [
  {
    notification_id: 'washer_done',
    title: 'Washing machine',
    message: 'The **cotton 40°** cycle finished at 11:35.',
    created_at: iso(NOW - 25 * MINUTE),
  },
  {
    notification_id: 'washer_clean',
    title: 'Drum clean due',
    message: 'Thirty cycles since the last one.',
    created_at: iso(NOW - 26 * 60 * MINUTE),
  },
  {
    notification_id: 'backup_nas',
    title: null,
    message:
      '**Backup** to the NAS failed: [open the backups](/config/backup)\nThe share was not reachable.',
    created_at: iso(NOW - 3 * 60 * MINUTE),
  },
  {
    notification_id: 'http-login',
    title: 'Login attempt failed',
    message: 'Login attempt or request with invalid authentication from 10.0.0.5.',
    created_at: iso(NOW - 5 * 60 * MINUTE),
  },
];

const SEEDS: Record<string, Seed> = {
  'sensor.hall_battery': battery('12', 'hall'),
  'sensor.porch_battery': battery('18', 'porch'),
  'binary_sensor.front_door': door('on'),
  'binary_sensor.back_door': door('off'),
  'binary_sensor.kitchen_leak': {
    state: 'on',
    attributes: { device_class: 'moisture' },
    changed: NOW - 3 * MINUTE,
  },
  'update.core': { state: 'on', attributes: { supported_features: 1 }, category: 'config' },
  'lock.shed': { state: 'unlocked', changed: NOW - 60 * MINUTE },
  'lock.gate': { state: 'unlocked', changed: NOW - 30 * MINUTE },
};

interface Socket {
  readonly calls: Array<{ domain: string; service: string; target: unknown }>;
  readonly ws: Array<Record<string, unknown>>;
  /** Who listens to the repairs' changes. */
  readonly heard: Array<() => void>;
  /** The notifications dismissed through Home Assistant, by id, in order (#344). */
  readonly dismissed: string[];
}

/**
 * A house and the socket a card talks to: its notifications told to whoever subscribes, and taken away as Home
 * Assistant dismisses them.
 */
function home(
  seeds: Record<string, Seed> = SEEDS,
  options: {
    admin?: boolean;
    issues?: unknown[];
    areas?: HouseOptions['areas'];
    notifications?: readonly PersistentNotification[];
  } = {},
): { hass: HomeAssistant; socket: Socket } {
  const socket: Socket = { calls: [], ws: [], heard: [], dismissed: [] };
  const notes = new Map(options.notifications?.map((note) => [note.notification_id, note]));
  const hearing: Array<(message: unknown) => void> = [];
  const dismiss = (id: string): void => {
    const note = notes.get(id);
    if (!note) return;
    notes.delete(id);
    socket.dismissed.push(id);
    for (const hear of hearing) hear({ type: 'removed', notifications: { [id]: note } });
  };
  const base = house(seeds, { admin: options.admin ?? true, areas: options.areas ?? {} });
  const hass = {
    ...base,
    themes: { darkMode: false },
    localize: (key: string, values?: Record<string, unknown>) =>
      key === 'component.zha.issues.network.title'
        ? `Zigbee ${String(values?.['what'] ?? '')} changed`
        : key,
    loadBackendTranslation: vi.fn(async () => hass.localize),
    callService: async (
      domain: string,
      service: string,
      data: Record<string, unknown> | undefined,
      target: unknown,
    ) => {
      socket.calls.push({ domain, service, target });
      if (domain !== 'persistent_notification') return;
      if (service === 'dismiss_all') [...notes.keys()].forEach(dismiss);
      else dismiss(String(data?.['notification_id']));
    },
    callWS: async (message: Record<string, unknown>) => {
      socket.ws.push(message);
      if (message['type'] === 'repairs/list_issues') return { issues: options.issues ?? [] };
      return { value: null };
    },
    connection: {
      subscribeMessage: async (
        callback: (message: unknown) => void,
        message: Record<string, unknown>,
      ) => {
        socket.ws.push(message);
        if (message['event_type'] === 'repairs_issue_registry_updated')
          socket.heard.push(() => callback(undefined));
        if (message['type'] === 'persistent_notification/subscribe') {
          hearing.push(callback);
          callback({ type: 'current', notifications: Object.fromEntries(notes) });
        }
        return () => undefined;
      },
    },
  } as unknown as HomeAssistant;
  return { hass, socket };
}

type Mounted = FluvyAlertsCard & {
  updateComplete: Promise<boolean>;
  preview: boolean;
  connectedWhileHidden?: boolean;
};

async function mount(
  config: Record<string, unknown>,
  hass: HomeAssistant = home().hass,
  preview = false,
): Promise<Mounted> {
  const card = document.createElement('fluvy-alerts-card') as Mounted;
  card.setConfig({ type: 'custom:fluvy-alerts-card', _now: AT, ...config } as LovelaceCardConfig);
  card.hass = hass;
  card.preview = preview;
  (card as unknown as { width: number }).width = 360;
  document.body.append(card);
  await card.updateComplete;
  await card.updateComplete;
  return card;
}

const root = (card: Mounted): ShadowRoot => card.shadowRoot as ShadowRoot;
const text = (el: Element | null | undefined): string =>
  (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const tiles = (card: Mounted): HTMLElement[] => [
  ...root(card).querySelectorAll<HTMLElement>('.al-tile'),
];

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe('the alerts card', () => {
  it('orders its alerts by severity and draws each in its tone: critical the danger, warning its own, info the notice', async () => {
    const card = await mount({
      alerts: [{ preset: 'updates' }, { preset: 'low_battery' }, { preset: 'hazards' }],
    });
    const drawn = tiles(card).map((tile) => ({
      name: text(tile.querySelector('.fv-tile__name')),
      tone: [...tile.classList].find((name) => /^fv-tile--(danger|warning|notice)$/.test(name)),
    }));
    expect(drawn).toEqual([
      { name: 'Hazards', tone: 'fv-tile--danger' },
      { name: 'Low batteries', tone: 'fv-tile--warning' },
      { name: 'Updates', tone: 'fv-tile--notice' },
    ]);
  });

  it('names one match with how long; several by their names, counted', async () => {
    const card = await mount({
      alerts: [{ preset: 'open' }, { preset: 'low_battery' }],
      columns: 1,
    });
    const [open, low] = tiles(card);
    // the same severity reads as listed; the lowest battery first, the count in its badge, the names in its line
    expect(text(low?.querySelector('.fv-tile__state'))).toBe('hall, porch');
    expect(text(low?.querySelector('.al-count'))).toBe('2');
    expect(text(open?.querySelector('.fv-tile__state'))).toBe('front_door · 6 min');
    expect(open?.querySelector('.al-count')).toBeNull();
  });

  it('names windows of one name by their areas, says how many share a name, and keeps its badge (#89)', async () => {
    const rooms = {
      kitchen: { name: 'Kitchen' },
      bath: { name: 'Bathroom' },
      bedroom: { name: 'Bedroom' },
      hall: { name: 'Hall' },
    };
    const line = async (areas: ReadonlyArray<string | undefined>): Promise<string[]> => {
      const seeds = Object.fromEntries(
        areas.map((area, i): [string, Seed] => [
          `binary_sensor.window_${i}`,
          {
            state: 'on',
            attributes: { device_class: 'window', friendly_name: 'Window' },
            changed: NOW - (10 + i) * MINUTE,
            ...(area ? { area } : {}),
          },
        ]),
      );
      const card = await mount(
        { alerts: [{ preset: 'open', for: 0 }], columns: 1 },
        home(seeds, { areas: rooms }).hass,
      );
      const [tile] = tiles(card);
      return [text(tile?.querySelector('.fv-tile__state')), text(tile?.querySelector('.al-count'))];
    };
    // the longest open first
    expect(await line(['hall', 'bedroom', 'bath', 'kitchen'])).toEqual([
      'Kitchen, Bathroom, Bedroom, Hall',
      '4',
    ]);
    expect(await line(['kitchen', 'kitchen', 'kitchen', 'kitchen'])).toEqual(['Window ×4', '4']);
    expect(await line([undefined, 'kitchen', 'bath', 'kitchen'])).toEqual([
      'Kitchen ×2, Bathroom, Window',
      '4',
    ]);
  });

  it('paints an alert’s own colour on its circle, never on its severity’s fill', async () => {
    const card = await mount({ alerts: [{ preset: 'hazards', color: 'orange' }], columns: 1 });
    const [tile] = tiles(card);
    expect(tile?.classList.contains('fv-tile--danger')).toBe(true);
    expect(tile?.querySelector('.fv-ico')?.getAttribute('data-accent')).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('says nothing of how long in a match’s first minute: the name alone, then "1 min"', async () => {
    const leak = (seconds: number): Seed => ({
      state: 'on',
      attributes: { device_class: 'moisture' },
      changed: NOW - seconds * 1000,
    });
    const fresh = await mount(
      { alerts: [{ preset: 'hazards' }] },
      home({ 'binary_sensor.kitchen_leak': leak(20) }).hass,
    );
    expect(text(tiles(fresh)[0]?.querySelector('.fv-tile__state'))).toBe('kitchen_leak');
    const minute = await mount(
      { alerts: [{ preset: 'hazards' }] },
      home({ 'binary_sensor.kitchen_leak': leak(75) }).hass,
    );
    expect(text(tiles(minute)[0]?.querySelector('.fv-tile__state'))).toBe('kitchen_leak · 1 min');
  });

  it('a tone asked for by name outranks the severity', async () => {
    const card = await mount({ alerts: [{ preset: 'hazards', tone: 'water' }] });
    expect(tiles(card)[0]?.classList.contains('fv-tile--water')).toBe(true);
  });

  it('steps aside while all is clear, says so both ways, and comes back with a match', async () => {
    const { hass } = home({ 'binary_sensor.front_door': door('off') });
    const heard: boolean[] = [];
    const card = document.createElement('fluvy-alerts-card') as Mounted;
    card.addEventListener('card-visibility-changed', (event) =>
      heard.push((event as CustomEvent<{ value: boolean }>).detail.value),
    );
    card.setConfig({
      type: 'custom:fluvy-alerts-card',
      _now: AT,
      alerts: [{ preset: 'open' }],
    } as LovelaceCardConfig);
    card.hass = hass;
    document.body.append(card);
    await card.updateComplete;
    expect(card.hidden).toBe(true);
    expect(card.connectedWhileHidden).toBe(true);
    card.hass = change(hass, 'binary_sensor.front_door', door('on'));
    await card.updateComplete;
    await card.updateComplete;
    expect(card.hidden).toBe(false);
    expect(tiles(card)).toHaveLength(1);
    expect(heard).toEqual([false, true]);
  });

  it('stays in the editor while clear, saying it hides on the dashboard', async () => {
    const card = await mount(
      { alerts: [{ preset: 'open' }] },
      home({ 'binary_sensor.front_door': door('off') }).hass,
      true,
    );
    expect(card.hidden).toBe(false);
    expect(text(root(card).querySelector('.fv-tile__name'))).toBe('All clear');
    expect(text(root(card).querySelector('.fv-tile__state'))).toBe(
      'Hidden on the dashboard while all is clear',
    );
  });

  it('draws rows under a head that counts in the gravest tone, chips, and a still banner that says how many more', async () => {
    const alerts = [{ preset: 'low_battery' }, { preset: 'hazards' }, { preset: 'open' }];
    const rows = await mount({ alerts, variant: 'rows' });
    expect(text(root(rows).querySelector('.fv-card__head .fv-badge'))).toBe('3 alerts');
    expect(root(rows).querySelector('.fv-card__head .fv-badge--danger')).not.toBeNull();
    expect(root(rows).querySelectorAll('.al-rows .fv-row')).toHaveLength(3);
    const chips = await mount({ alerts, variant: 'chips' });
    expect(root(chips).querySelectorAll('.fv-chip.is-active')).toHaveLength(3);
    const banner = await mount({ alerts, variant: 'banner', rotate: 0 });
    expect(tiles(banner)).toHaveLength(1);
    expect(text(root(banner).querySelector('.fv-tile__state'))).toMatch(/2 more$/);
  });

  it('keeps its other alerts beside one written wrong, which says why in its place (#327)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const alerts = [
      { preset: 'hazards' },
      { preset: 'batery' },
      { preset: 'custom', name: 'Shed', entity: 'lock.shed', state: 'unlocked' },
    ];
    const card = await mount({ alerts, columns: 1 });
    expect(
      tiles(card).map((tile) => [
        text(tile.querySelector('.fv-tile__name')),
        [...tile.classList].find((name) => /^fv-tile--(danger|warning)$/.test(name)),
      ]),
    ).toEqual([
      ['Hazards', 'fv-tile--danger'],
      ['Configuration error', 'fv-tile--warning'],
      ['Shed', 'fv-tile--warning'],
    ]);
    const wrong = tiles(card)[1];
    expect(text(wrong?.querySelector('.al-who'))).toMatch(
      /^alerts\[1\]: unknown preset "batery" \(low_battery, .*, custom\)$/,
    );
    expect(wrong?.querySelector('.al-count')).toBeNull();
    // a chip says no figure for it
    const chips = await mount({ alerts, variant: 'chips' });
    const counts = [...root(chips).querySelectorAll('.fv-chip.is-active')].map((chip) =>
      text(chip.querySelector('.al-chip__count')),
    );
    expect(counts).toEqual(['1', '', '1']);
    // alone, it keeps the card in sight; its sheet says why, whole, over a Close
    const alone = await mount({ alerts: [{ preset: 'batery' }], _sheet: 'unread:0' });
    expect(alone.hidden).toBe(false);
    const sheet = root(alone).querySelector('fluvy-alerts-sheet') as FluvyAlertsSheet;
    await vi.waitFor(() =>
      expect(sheet.shadowRoot?.querySelector('.fv-sheet__title')).toBeTruthy(),
    );
    await sheet.updateComplete;
    const own = sheet.shadowRoot as ShadowRoot;
    expect(text(own.querySelector('.fv-sheet__title'))).toBe('Configuration error');
    expect(text(own.querySelector('.fv-sheet__head .fv-card__sub'))).toMatch(
      /^alerts\[0\]: unknown preset "batery"/,
    );
    expect(own.querySelector('.as-rows')).toBeNull();
    expect([...own.querySelectorAll('.as-actions .fv-btn')].map((button) => text(button))).toEqual([
      'Close',
    ]);
    warn.mockRestore();
  });

  it('opens its sheet on a tap, every alert on a hold, and stays in sight until a sheet that cleared the last match closes', async () => {
    const { hass, socket } = home({
      'lock.shed': { state: 'unlocked', changed: NOW - 60 * MINUTE },
    });
    const card = await mount({ alerts: [{ preset: 'unlocked', id: 'locks' }] }, hass);
    const cover = tiles(card)[0]?.querySelector<HTMLElement & { fvTap?: () => void }>(
      '.fv-tile__tap',
    );
    cover?.fvTap?.();
    await vi.waitFor(() =>
      expect(root(card).querySelector<FluvyAlertsSheet>('fluvy-alerts-sheet')?.isOpen).toBe(true),
    );
    const sheet = root(card).querySelector('fluvy-alerts-sheet') as FluvyAlertsSheet;
    await sheet.updateComplete;
    // Lock all asks first, in the sheet; the second tap locks every match at once
    const lockAll = [
      ...sheet.shadowRoot!.querySelectorAll<HTMLElement>('.as-actions .fv-btn'),
    ].find((button) => text(button) === 'Lock all');
    lockAll?.click();
    await sheet.updateComplete;
    expect(socket.calls).toEqual([]);
    expect(text(sheet.shadowRoot!.querySelector('.as-actions .fv-btn--armed'))).toBe(
      'Tap again to confirm',
    );
    (sheet.shadowRoot!.querySelector('.as-actions .fv-btn--armed') as HTMLElement).click();
    expect(socket.calls).toEqual([
      { domain: 'lock', service: 'lock', target: { entity_id: ['lock.shed'] } },
    ]);
    // the last match locked: the sheet says all is clear, the card stays until it closes
    card.hass = change(hass, 'lock.shed', { state: 'locked' });
    await card.updateComplete;
    await sheet.updateComplete;
    expect(text(sheet.shadowRoot!.querySelector('.fv-empty-state'))).toMatch(/^All clear/);
    expect(card.hidden).toBe(false);
    sheet.close();
    await vi.waitFor(() => expect(card.hidden).toBe(true));
  });

  it('opens its sheet in the card’s own mode, and the sheet follows the card while it is open', async () => {
    const { hass } = home();
    const dark = { ...hass, themes: { darkMode: true } } as unknown as HomeAssistant;
    const card = await mount({ alerts: [{ preset: 'unlocked', id: 'locks' }] }, dark);
    tiles(card)[0]?.querySelector<HTMLElement & { fvTap?: () => void }>('.fv-tile__tap')?.fvTap?.();
    await vi.waitFor(() =>
      expect(root(card).querySelector<FluvyAlertsSheet>('fluvy-alerts-sheet')?.isOpen).toBe(true),
    );
    const sheet = root(card).querySelector('fluvy-alerts-sheet') as FluvyAlertsSheet;
    // the card's `dark` on the sheet: its own `:host([dark])` rules (an off switch's thumb) apply as on the card
    expect(card.hasAttribute('dark')).toBe(true);
    expect(sheet.hasAttribute('dark')).toBe(true);
    expect(sheet.hasAttribute('no-theme')).toBe(card.hasAttribute('no-theme'));
    card.hass = { ...hass, themes: { darkMode: false } } as unknown as HomeAssistant;
    await card.updateComplete;
    await card.updateComplete;
    expect(sheet.hasAttribute('dark')).toBe(false);
  });

  it('reads Home Assistant’s repairs for an administrator, titled in the integration’s words, the ignored ones left out', async () => {
    const issues = [
      {
        domain: 'zha',
        issue_id: 'network_1',
        translation_key: 'network',
        translation_placeholders: { what: 'channel' },
        severity: 'error',
        created: new Date(NOW - 60 * MINUTE).toISOString(),
      },
      { domain: 'hacs', issue_id: 'restart_required', severity: 'warning', ignored: true },
    ];
    const { hass, socket } = home({}, { issues });
    const card = await mount({ alerts: [{ preset: 'repairs' }], columns: 1 }, hass);
    await vi.waitFor(() => expect(tiles(card)).toHaveLength(1));
    const [tile] = tiles(card);
    expect(text(tile?.querySelector('.fv-tile__state'))).toBe('Zigbee channel changed · 1 h');
    // a repair's error is critical
    expect(tile?.classList.contains('fv-tile--danger')).toBe(true);
    expect(
      socket.ws.some((message) => message['event_type'] === 'repairs_issue_registry_updated'),
    ).toBe(true);
    // someone else never asks: the repairs are an administrator's
    const guest = home({}, { admin: false, issues });
    const hidden = await mount({ alerts: [{ preset: 'repairs' }] }, guest.hass);
    expect(guest.socket.ws.some((message) => message['type'] === 'repairs/list_issues')).toBe(
      false,
    );
    expect(hidden.hidden).toBe(true);
  });

  it('reads Home Assistant’s notifications for everyone: one tile, titled by each one’s title or first line (#344)', async () => {
    const guest = home({}, { admin: false, notifications: NOTIFICATIONS });
    const card = await mount({ alerts: [{ preset: 'notifications' }], columns: 1 }, guest.hass);
    const subscribed = (socket: Socket): number =>
      socket.ws.filter((message) => message['type'] === 'persistent_notification/subscribe').length;
    await vi.waitFor(() => expect(tiles(card)).toHaveLength(1));
    const tile = (): HTMLElement | undefined => tiles(card)[0];
    expect(text(tile()?.querySelector('.fv-tile__name'))).toBe('Notifications');
    // the oldest first; one without a title by its message's first line, in plain words
    expect(text(tile()?.querySelector('.al-who'))).toBe(
      'Drum clean due, Login attempt failed, Backup to the NAS failed: open the backups, Washing machine',
    );
    expect(text(tile()?.querySelector('.al-count'))).toBe('4');
    expect(tile()?.classList.contains('fv-tile--notice')).toBe(true);
    expect(subscribed(guest.socket)).toBe(1);
    // dismissed elsewhere: the tile follows
    await guest.hass.callService('persistent_notification', 'dismiss', {
      notification_id: 'http-login',
    });
    await guest.hass.callService('persistent_notification', 'dismiss', {
      notification_id: 'backup_nas',
    });
    await guest.hass.callService('persistent_notification', 'dismiss', {
      notification_id: 'washer_clean',
    });
    await card.updateComplete;
    await card.updateComplete;
    expect(text(tile()?.querySelector('.fv-tile__state'))).toBe('Washing machine · 25 min');
    // a tile each (`split`): its title, its next words ending in their ellipsis where they must, how long
    const each = await mount(
      { alerts: [{ preset: 'notifications', split: true }], columns: 1 },
      home({}, { notifications: NOTIFICATIONS }).hass,
    );
    await vi.waitFor(() => expect(tiles(each)).toHaveLength(4));
    expect(
      tiles(each).map((one) => [
        text(one.querySelector('.fv-tile__name')),
        text(one.querySelector('.al-who')),
        text(one.querySelector('.al-what')),
      ]),
    ).toEqual([
      ['Drum clean due', 'Thirty cycles since the last one.', '· 1 d'],
      [
        'Login attempt failed',
        'Login attempt or request with invalid authentication from 10.0.0.5.',
        '· 5 h',
      ],
      ['Backup to the NAS failed: open the backups', 'The share was not reachable.', '· 3 h'],
      ['Washing machine', 'The cotton 40° cycle finished at 11:35.', '· 25 min'],
    ]);
    // a card that lists no notifications never asks for them
    const other = home({}, { notifications: NOTIFICATIONS });
    await mount({ alerts: [{ preset: 'hazards' }] }, other.hass);
    expect(subscribed(other.socket)).toBe(0);
  });

  it('lists the notifications its ids name, Dismiss on each, Dismiss all asked first and only those it lists (#344)', async () => {
    const { hass, socket } = home({}, { notifications: NOTIFICATIONS });
    const card = await mount(
      {
        alerts: [{ preset: 'notifications', notification_id: ['washer_*'], id: 'washer' }],
        _sheet: 'washer',
      },
      hass,
    );
    const sheet = root(card).querySelector('fluvy-alerts-sheet') as FluvyAlertsSheet;
    const own = (): ShadowRoot => sheet.shadowRoot as ShadowRoot;
    const rows = (): string[] =>
      [...own().querySelectorAll('.as-rows .fv-row__title')].map((title) => text(title));
    await vi.waitFor(() => expect(rows()).toEqual(['Drum clean due', 'Washing machine']));
    // each row's Dismiss dismisses that one, as Home Assistant's drawer does
    (own().querySelector('.as-rows .fv-row .as-hit') as HTMLElement).click();
    await card.updateComplete;
    await sheet.updateComplete;
    expect(socket.dismissed).toEqual(['washer_clean']);
    expect(rows()).toEqual(['Washing machine']);
    // Dismiss all asks first, then dismisses what the alert lists, one by one: never a notification it leaves out
    const all = (): HTMLElement | undefined =>
      [...own().querySelectorAll<HTMLElement>('.as-actions .fv-btn')].find((button) =>
        /Dismiss all|Tap again/.test(text(button)),
      );
    all()?.click();
    await sheet.updateComplete;
    expect(text(all())).toBe('Tap again to confirm');
    expect(socket.dismissed).toEqual(['washer_clean']);
    all()?.click();
    await card.updateComplete;
    await sheet.updateComplete;
    expect(socket.dismissed).toEqual(['washer_clean', 'washer_done']);
    expect(socket.calls.map(({ service }) => service)).toEqual(['dismiss', 'dismiss']);
    expect(text(own().querySelector('.fv-empty-state'))).toMatch(/^All clear/);
  });

  it('opens a notification’s message from its row, and a split tile’s at once (#344)', async () => {
    const { hass, socket } = home({}, { notifications: NOTIFICATIONS });
    const card = await mount(
      { alerts: [{ preset: 'notifications', id: 'notes' }], _sheet: 'notes' },
      hass,
    );
    const sheet = root(card).querySelector('fluvy-alerts-sheet') as FluvyAlertsSheet;
    const own = (): ShadowRoot => sheet.shadowRoot as ShadowRoot;
    await vi.waitFor(() => expect(own().querySelectorAll('.as-rows .fv-row')).toHaveLength(4));
    const backup = [...own().querySelectorAll('.as-rows .fv-row')].find((row) =>
      text(row).startsWith('Backup'),
    );
    (
      backup?.querySelector('.fv-tile__tap') as (HTMLElement & { fvTap?: () => void }) | null
    )?.fvTap?.();
    await sheet.updateComplete;
    expect(text(own().querySelector('.fv-sheet__title'))).toBe(
      'Backup to the NAS failed: open the backups',
    );
    // where the page has no Markdown of Home Assistant's, its words line by line
    expect(own().querySelector('.as-message-text')?.textContent).toBe(
      'Backup to the NAS failed: open the backups\nThe share was not reachable.',
    );
    expect(text(own().querySelector('.fv-sheet__head .fv-card__sub'))).toMatch(/^\d{1,2}:00 · /);
    const buttons = [...own().querySelectorAll<HTMLElement>('.as-actions .fv-btn')];
    expect(buttons.map((button) => text(button))).toEqual(['Dismiss', 'Close']);
    // its Dismiss: that one, and back to the alert's rows
    buttons[0]?.click();
    await card.updateComplete;
    await sheet.updateComplete;
    expect(socket.dismissed).toEqual(['backup_nas']);
    expect(own().querySelectorAll('.as-rows .fv-row')).toHaveLength(3);
    // one tile each (`split`): its sheet is its message
    const split = await mount(
      { alerts: [{ preset: 'notifications', id: 'one', split: true }], _sheet: 'one/washer_done' },
      hass,
    );
    const alone = root(split).querySelector('fluvy-alerts-sheet') as FluvyAlertsSheet;
    await vi.waitFor(() =>
      expect(text(alone.shadowRoot?.querySelector('.fv-sheet__title'))).toBe('Washing machine'),
    );
    expect(text(alone.shadowRoot?.querySelector('.as-message-text'))).toBe(
      'The cotton 40° cycle finished at 11:35.',
    );
  });

  it('says each repair’s own severity in its own ink in the sheet, a warning beside a critical one', async () => {
    const issues = [
      { domain: 'zha', issue_id: 'network_1', severity: 'error', created: AT },
      { domain: 'mqtt', issue_id: 'yaml_1', severity: 'warning', created: AT },
    ];
    const { hass } = home({}, { issues });
    const card = await mount(
      { alerts: [{ preset: 'repairs', id: 'repairs' }], _sheet: 'repairs' },
      hass,
    );
    const values = async (): Promise<string[]> => {
      const sheet = root(card).querySelector('fluvy-alerts-sheet') as FluvyAlertsSheet | null;
      await sheet?.updateComplete;
      return [...(sheet?.shadowRoot?.querySelectorAll('.as-value') ?? [])].map(
        (value) => `${text(value)} ${[...value.classList].find((c) => c.startsWith('fv-tone--'))}`,
      );
    };
    await vi.waitFor(async () => expect(await values()).toHaveLength(2));
    expect((await values()).sort()).toEqual([
      'Critical fv-tone--danger',
      'Warning fv-tone--warning',
    ]);
  });

  it('draws each entity of a split alert in its own words, glyph, time and tone (#184)', async () => {
    const card = await mount(
      {
        alerts: [
          {
            id: 'kiosk',
            entity_id: 'binary_sensor.kiosk_*',
            state: 'on',
            attributes: { severity: ['error', 'warning', 'success'] },
            split: true,
            name: 'attribute:title',
            icon: 'attribute:icon',
            secondary: 'attribute:message',
            severity: 'attribute:severity',
            since: 'attribute:start_date',
          },
        ],
        columns: 1,
      },
      home(KIOSK).hass,
    );
    expect(
      tiles(card).map((tile) => [
        text(tile.querySelector('.fv-tile__name')),
        text(tile.querySelector('.al-who')),
        text(tile.querySelector('.al-what')),
        [...tile.classList].find((name) => /^fv-tile--(danger|warning|notice|ok)$/.test(name)),
      ]),
    ).toEqual([
      // the message may end in its ellipsis (a name's), how long stays whole beside it
      ['Aquarium in the nursery', 'Replace the biochemical filter.', '· 2 h', 'fv-tile--danger'],
      ['Monstera', 'Water me.', '· 20 min', 'fv-tile--warning'],
      ['Backup', 'Done.', '· 10 min', 'fv-tile--ok'],
    ]);
    expect(tiles(card)[0]?.querySelector('.al-who')?.hasAttribute('data-name')).toBe(true);
  });

  it('says an entity’s message whole in its sheet, over where it is and how long (#184)', async () => {
    const card = await mount(
      {
        alerts: [
          {
            id: 'kiosk',
            entity_id: 'binary_sensor.kiosk_*',
            state: 'on',
            name: 'Kiosk',
            name_by: 'attribute:title',
            secondary: 'attribute:message',
          },
        ],
        _sheet: 'kiosk',
      },
      home(KIOSK).hass,
    );
    const rows = async (): Promise<string[][]> => {
      const sheet = root(card).querySelector('fluvy-alerts-sheet') as FluvyAlertsSheet | null;
      await sheet?.updateComplete;
      return [...(sheet?.shadowRoot?.querySelectorAll('.as-rows .fv-row') ?? [])].map((row) => [
        text(row.querySelector('.fv-row__title')),
        text(row.querySelector('.as-message')),
      ]);
    };
    await vi.waitFor(async () => expect(await rows()).toHaveLength(4));
    expect(await rows()).toEqual([
      ['Aquarium in the nursery', 'Replace the biochemical filter.'],
      ['Monstera', 'Water me.'],
      ['Backup', 'Done.'],
      ['kiosk_bare', ''],
    ]);
  });

  it('renders a template for each entity it matches, and lets go of one that leaves (#184)', async () => {
    const { hass } = home(KIOSK);
    const live = new Map<string, ReturnType<typeof vi.fn>>();
    const connection = {
      subscribeMessage: async (
        callback: (message: { result: unknown }) => void,
        message: { type: string; template?: string; variables?: { entity?: string } },
      ) => {
        if (message.type !== 'render_template') return () => undefined;
        const entity = message.variables?.entity ?? '';
        const attribute = /'(\w+)' *\) *}}/.exec(message.template ?? '')?.[1] ?? '';
        queueMicrotask(() =>
          callback({ result: hass.states[entity]?.attributes[attribute] ?? '' }),
        );
        const stop = vi.fn();
        live.set(`${entity} ${attribute}`, stop);
        return stop;
      },
    };
    const templated = { ...hass, connection } as unknown as HomeAssistant;
    const card = await mount(
      {
        alerts: [
          {
            id: 'kiosk',
            entity_id: 'binary_sensor.kiosk_*',
            state: 'on',
            attributes: { severity: ['error', 'warning'] },
            split: true,
            name: "{{ state_attr(entity, 'title') }}",
            secondary: "{{ state_attr(entity, 'message') }}",
          },
        ],
        columns: 1,
      },
      templated,
    );
    await vi.waitFor(() =>
      expect(tiles(card).map((tile) => text(tile.querySelector('.fv-tile__name')))).toEqual([
        'Aquarium in the nursery',
        'Monstera',
      ]),
    );
    expect(text(tiles(card)[1]?.querySelector('.fv-tile__state'))).toBe('Water me. · 20 min');
    expect([...live.keys()].sort()).toEqual([
      'binary_sensor.kiosk_fish message',
      'binary_sensor.kiosk_fish title',
      'binary_sensor.kiosk_plant message',
      'binary_sensor.kiosk_plant title',
    ]);
    card.hass = change(templated, 'binary_sensor.kiosk_plant', { state: 'off' });
    await card.updateComplete;
    await card.updateComplete;
    expect(tiles(card)).toHaveLength(1);
    expect(live.get('binary_sensor.kiosk_plant title')).toHaveBeenCalled();
    expect(live.get('binary_sensor.kiosk_plant message')).toHaveBeenCalled();
    expect(live.get('binary_sensor.kiosk_fish title')).not.toHaveBeenCalled();
  });

  it('keeps no timer once it leaves the page, and watches again when it is back', async () => {
    vi.useFakeTimers({ now: NOW, toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const { hass } = home({
      'binary_sensor.front_door': door('on', 1),
      'binary_sensor.back_door': door('off'),
    });
    const card = document.createElement('fluvy-alerts-card') as Mounted;
    card.setConfig({
      type: 'custom:fluvy-alerts-card',
      alerts: [{ preset: 'open', for: { minutes: 5 } }],
    } as LovelaceCardConfig);
    card.hass = hass;
    document.body.append(card);
    await card.updateComplete;
    expect(card.hidden).toBe(true);
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    // the door's five minutes reached: the card shows itself
    await vi.advanceTimersByTimeAsync(4 * MINUTE + 1000);
    await card.updateComplete;
    expect(card.hidden).toBe(false);
    card.remove();
    expect(vi.getTimerCount()).toBe(0);
    // a view shown again: the card reads the house as it is now
    document.body.append(card);
    card.hass = change(hass, 'binary_sensor.back_door', door('on', 10));
    await card.updateComplete;
    await card.updateComplete;
    expect(tiles(card).map((tile) => text(tile.querySelector('.fv-tile__state')))).toEqual([
      'back_door, front_door',
    ]);
  });

  it('says its height from its config, never from the house', () => {
    const four = { type: 'custom:fluvy-alerts-card', alerts: [{}, {}, {}, {}] };
    expect(alertsHeight(four)).toBe(2 * 84 - 8);
    expect(alertsHeight({ ...four, variant: 'mini' })).toBe(2 * 116 - 8);
    // the rows start 4 under the head (88), not a list's 16
    expect(alertsHeight({ ...four, variant: 'rows' })).toBe(88 + 4 * 60);
    expect(alertsHeight({ ...four, variant: 'rows', compact: true })).toBe(88 + 4 * 48);
    expect(alertsHeight({ ...four, variant: 'chips' })).toBe(2 * 44);
    expect(alertsHeight({ ...four, variant: 'banner' })).toBe(76);
    expect(alertsHeight({ type: 'custom:fluvy-alerts-card', alerts: [] })).toBe(76);
  });
});

describe('the alerts card’s editor', () => {
  it('shows a preset’s own fields and parameters, and a custom alert’s whole matcher', () => {
    const names = (item: Record<string, unknown>): string[] =>
      alertFields(item).flatMap((field) =>
        field.schema ? field.schema.map((inner) => inner.name) : [field.name],
      );
    expect(names({ preset: 'low_battery' })).toEqual(expect.arrayContaining(['below', 'phones']));
    expect(names({ preset: 'low_battery' })).not.toContain('domain');
    expect(names({ preset: 'repairs' })).not.toContain('area');
    // Home Assistant's notifications: which ones, and a tile each (#344)
    expect(names({ preset: 'notifications' })).toEqual(
      expect.arrayContaining(['notification_id', 'split', 'row_button', 'actions']),
    );
    expect(names({ preset: 'notifications' })).not.toContain('area');
    expect(names({ preset: 'open' })).not.toContain('notification_id');
    expect(names({ preset: 'custom' })).toEqual(
      expect.arrayContaining(['domain', 'state', 'above', 'unchanged_for', 'match']),
    );
    // one array per answer: the item's form is not rebuilt on every render
    expect(alertFields({ preset: 'open' })).toBe(alertFields({ preset: 'open', name: 'Doors' }));
  });

  it('reads an alert without a preset as custom, and writes it back as the person’s own', () => {
    const read = ALERTS_LIST.read!;
    const write = ALERTS_LIST.write!;
    expect(read({ domain: 'light' })).toEqual({ preset: 'custom', domain: 'light' });
    expect(write({ preset: 'custom', domain: ['light'], name: '' })).toEqual({ domain: ['light'] });
    // a custom alert that matches nothing yet is a list still empty, never a mistake
    expect(write({ preset: 'custom' })).toEqual({ match: [] });
    expect(write({ preset: 'open', exclude: [] })).toEqual({ preset: 'open' });
  });

  it('offers the words read off each entity where they act, a severity and a row’s name typed as an attribute (#184)', () => {
    const fields = (item: Record<string, unknown>) =>
      alertFields(item).flatMap((field) => field.schema ?? [field]);
    const names = (item: Record<string, unknown>): string[] => fields(item).map(({ name }) => name);
    expect(names({ preset: 'custom' })).toEqual(
      expect.arrayContaining(['attribute', 'attributes', 'secondary', 'since']),
    );
    expect(names({ preset: 'open' })).toEqual(expect.arrayContaining(['secondary', 'since']));
    expect(names({ preset: 'open' })).not.toContain('attributes');
    // a repair has no entity to read
    expect(names({ preset: 'repairs' })).not.toContain('secondary');
    expect(names({ preset: 'repairs' })).not.toContain('since');
    const select = (name: string) =>
      fields({ preset: 'custom' }).find((field) => field.name === name)?.selector?.['select'];
    expect(select('severity')).toMatchObject({ custom_value: true });
    expect(select('name_by')).toMatchObject({ custom_value: true });
  });
});
