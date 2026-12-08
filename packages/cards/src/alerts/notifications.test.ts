import type { HomeAssistant } from '@fluvy/core';
import { describe, expect, it, vi } from 'vitest';
import { notificationsFor, plain, wordsOf, type PersistentNotification } from './notifications.js';

const note = (id: string, extra: Partial<PersistentNotification> = {}): PersistentNotification => ({
  notification_id: id,
  title: 'Washing machine',
  message: 'The cycle finished.',
  created_at: '2026-10-17T10:00:00Z',
  ...extra,
});

/** A connection that hears Home Assistant's notifications through `say`, and lets go when asked. */
function socket() {
  const listeners: Array<(message: unknown) => void> = [];
  const asked: string[] = [];
  let unsubscribed = 0;
  const hass = {
    connection: {
      subscribeMessage: async (callback: (message: unknown) => void, message: { type: string }) => {
        asked.push(message.type);
        listeners.push(callback);
        return () => {
          unsubscribed += 1;
        };
      },
    },
  } as unknown as HomeAssistant;
  return {
    hass,
    asked,
    say: (message: unknown) => listeners.forEach((listener) => listener(message)),
    unsubscribed: () => unsubscribed,
  };
}

describe('a notification’s words (#344)', () => {
  it('reads a line of Markdown in plain words', () => {
    expect(plain('**Backup** to the NAS _failed_: [open the backups](/config/backup)')).toBe(
      'Backup to the NAS failed: open the backups',
    );
    expect(plain('## New devices found')).toBe('New devices found');
    expect(plain('- `sensor.attic` ~~stuck~~ ![chart](/local/c.png)')).toBe(
      'sensor.attic stuck chart',
    );
    expect(plain('> 2 updates <b>waiting</b>')).toBe('2 updates waiting');
    // an underscore inside a word is the word's, an escaped mark is the mark
    expect(plain('backup_nas_daily failed at 3 \\* 2')).toBe('backup_nas_daily failed at 3 * 2');
  });

  it('is titled by its own title, else its message’s first line that says anything, else its id; its next line under it', () => {
    expect(wordsOf(note('a'))).toEqual({ title: 'Washing machine', line: 'The cycle finished.' });
    expect(
      wordsOf(note('a', { title: null, message: '\n\n**Login** attempt failed\n\nfrom 10.0.0.5' })),
    ).toEqual({ title: 'Login attempt failed', line: 'from 10.0.0.5' });
    expect(wordsOf(note('backup_nas', { title: '  ', message: '' }))).toEqual({
      title: 'backup_nas',
      line: '',
    });
  });
});

describe('the notifications an alert reads (#344)', () => {
  it('hears them once per connection: all of them, then each added, updated or dismissed', async () => {
    const house = socket();
    const store = notificationsFor(house.hass);
    expect(notificationsFor(house.hass)).toBe(store);
    const heard = vi.fn();
    const stop = store.subscribe(heard);
    const other = store.subscribe(() => undefined);
    await Promise.resolve();
    expect(house.asked).toEqual(['persistent_notification/subscribe']);
    house.say({
      type: 'current',
      notifications: { a: note('a'), b: note('b', { title: 'Backup' }) },
    });
    expect(store.items.map(({ id, title }) => [id, title])).toEqual([
      ['a', 'Washing machine'],
      ['b', 'Backup'],
    ]);
    expect(store.rows()).toEqual([
      { id: 'a', since: Date.parse('2026-10-17T10:00:00Z') },
      { id: 'b', since: Date.parse('2026-10-17T10:00:00Z') },
    ]);
    house.say({
      type: 'added',
      notifications: { c: note('c', { title: 'Login attempt failed' }) },
    });
    house.say({ type: 'updated', notifications: { a: note('a', { message: 'Hang it out.' }) } });
    house.say({ type: 'removed', notifications: { b: note('b') } });
    expect(store.items.map(({ id }) => id)).toEqual(['a', 'c']);
    expect(store.item('a')?.message).toBe('Hang it out.');
    expect(store.item('b')).toBeUndefined();
    expect(heard).toHaveBeenCalledTimes(4);
    // back after a dropped connection, Home Assistant says them all again: one dismissed meanwhile goes
    house.say({ type: 'current', notifications: { c: note('c') } });
    expect(store.items.map(({ id }) => id)).toEqual(['c']);
    // the last listener leaving lets go of the socket
    stop();
    expect(house.unsubscribed()).toBe(0);
    other();
    expect(house.unsubscribed()).toBe(1);
  });
});
