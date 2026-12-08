import type { HomeAssistant } from '@fluvy/core';
import { release, type Subscription } from '../shared/subscription.js';
import type { SourceRow } from './engine.js';

/*
 * Home Assistant's notifications (`persistent_notification`, #344), as an alert reads them: the list its notifications
 * drawer shows, heard as it changes (`persistent_notification/subscribe`, which every person may hear: all of them at
 * first, then each one added, updated or dismissed), each titled by its own title, else by its message's first line in
 * plain words, its next line said under it. One store per connection, open while a card listens: several alerts cards
 * hear the list once.
 */

/** A notification as Home Assistant sends it. */
export interface PersistentNotification {
  readonly notification_id: string;
  readonly title?: string | null;
  /** Markdown, as `persistent_notification.create` was given it. */
  readonly message?: string | null;
  readonly created_at?: string;
}

/** What Home Assistant says of its notifications: every one of them now, or those added, updated or dismissed. */
interface NotificationsMessage {
  readonly type: 'current' | 'added' | 'updated' | 'removed';
  readonly notifications?: Readonly<Record<string, PersistentNotification>>;
}

/** A notification as an alert's row says it. */
export interface NotificationItem {
  /** Its `notification_id`: its row's id, and what Dismiss names. */
  readonly id: string;
  readonly title: string;
  /** What a line under its title says: its message's first line the title is not, in plain words. */
  readonly line: string;
  /** Its message whole, in Markdown as written. */
  readonly message: string;
  readonly since: number;
}

/**
 * A line of Markdown in plain words: a link and a picture by their words, emphasis, struck and code text by theirs, a
 * heading's, a quote's and a list's marks and any tag left out. An underscore inside a word is the word's (`backup_nas`).
 */
export const plain = (line: string): string =>
  line
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]*>/g, '')
    .replace(/^\s*(#{1,6}\s+|>\s*|[-*+]\s+|\d+[.)]\s+)/, '')
    .replace(/(\*\*|__|~~|\*|`)(\S(?:.*?\S)?)\1/g, '$2')
    .replace(/(^|\W)_(\S(?:.*?\S)?)_(?!\w)/g, '$1$2')
    .replace(/\\([\\`*_{}[\]()#+\-.!>~|])/g, '$1')
    .trim();

/**
 * A notification's words: its title (its own, else its message's first line that says anything, else its id) and the
 * line under it (its message's first line the title is not), in plain words.
 */
export function wordsOf(notification: PersistentNotification): { title: string; line: string } {
  const lines = (notification.message ?? '').split('\n').map(plain).filter(Boolean);
  const title = notification.title?.trim() || lines.shift() || notification.notification_id;
  return { title, line: lines[0] ?? '' };
}

const itemOf = (notification: PersistentNotification, id: string): NotificationItem => {
  const created = notification.created_at ? Date.parse(notification.created_at) : Number.NaN;
  return {
    id,
    ...wordsOf({ ...notification, notification_id: id }),
    message: notification.message ?? '',
    since: Number.isFinite(created) ? created : Date.now(),
  };
};

/** The notifications of one connection: heard while anyone listens, as Home Assistant says they change. */
export class NotificationsStore {
  items: readonly NotificationItem[] = [];
  private readonly held = new Map<string, NotificationItem>();
  private readonly listeners = new Set<() => void>();
  private subscription: Subscription | undefined;

  constructor(private hass: HomeAssistant) {}

  /** Opens the next subscription on the `hass` handed in from now on. */
  use(hass: HomeAssistant): this {
    this.hass = hass;
    return this;
  }

  /** What the engine is fed: each notification's id and since when. */
  rows(): SourceRow[] {
    return this.items.map(({ id, since }) => ({ id, since }));
  }

  item(id: string): NotificationItem | undefined {
    return this.held.get(id);
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    if (this.listeners.size === 1) this.open();
    let listening = true;
    return () => {
      if (!listening) return;
      listening = false;
      this.listeners.delete(listener);
      if (!this.listeners.size) this.close();
    };
  }

  private open(): void {
    const subscription: Subscription = { cancelled: false };
    this.subscription = subscription;
    this.hass.connection
      .subscribeMessage<NotificationsMessage>(
        (message) => {
          if (!subscription.cancelled) this.hear(message);
        },
        { type: 'persistent_notification/subscribe' },
      )
      .then((unsubscribe) => {
        subscription.unsubscribe = unsubscribe;
        if (subscription.cancelled) release(subscription);
      })
      .catch(() => undefined); // refused or dropped: what was heard last stays
  }

  private close(): void {
    if (this.subscription) release(this.subscription);
    this.subscription = undefined;
  }

  /**
   * What Home Assistant said: all of them (at first, and again after a reconnection: those dismissed meanwhile go), or
   * those added, updated or dismissed. Listeners hear it.
   */
  private hear({ type, notifications = {} }: NotificationsMessage): void {
    if (type === 'current') this.held.clear();
    for (const [id, notification] of Object.entries(notifications))
      if (type === 'removed') this.held.delete(id);
      else this.held.set(id, itemOf(notification, id));
    this.items = [...this.held.values()];
    for (const listener of this.listeners) listener();
  }
}

const stores = new WeakMap<object, NotificationsStore>();

/** The notifications of this `hass`'s connection: one store per connection. */
export function notificationsFor(hass: HomeAssistant): NotificationsStore {
  const connection = (hass.connection as object | undefined) ?? hass;
  let store = stores.get(connection);
  if (!store) stores.set(connection, (store = new NotificationsStore(hass)));
  return store.use(hass);
}
