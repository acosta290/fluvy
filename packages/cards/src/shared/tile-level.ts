import type { ReactiveControllerHost } from 'lit';
import { Level } from './level.js';

/*
 * A tile's level as the controls that set it share it (1.27): a compact tile as its own slider (`tile/line.ts`) and a
 * number's − and + on its tile (`number-controls.ts`, #297) are drawn by chunks of their own, and one `Level` an
 * entity holds what either chose, so a drag and a step say one figure. A chunk of its own (`tile-level`), so neither
 * carries the other's: it comes with the first of them.
 */

/** One tile's level as its card holds it: its `Level`, and what a choice sends, as the last draw had it. */
export interface Setting {
  readonly level: Level;
  commit: (value: number) => void;
}

const settings = new WeakMap<ReactiveControllerHost, Map<string, Setting>>();

/** A tile's level on its card, by its entity: made the first time it is drawn. */
export function settingOf(card: ReactiveControllerHost, id: string): Setting {
  let own = settings.get(card);
  if (!own) settings.set(card, (own = new Map()));
  let setting = own.get(id);
  if (!setting) {
    const made: Setting = {
      level: new Level(card, (value) => made.commit(value)),
      commit: () => undefined,
    };
    own.set(id, (setting = made));
  }
  return setting;
}
