import type { HaMap } from './ha-map.js';

/*
 * Home Assistant's map on a plate of ours (`ha-map.ts`, a chunk of its own), asked for by the card that draws the plate
 * (the Map card, the Vehicle card's mini map): once at a time for each card, and again by the card's next draw where
 * it could not be fetched (the network gone a moment), never left as a failure nobody hears.
 */

/** The cards whose map is being asked for, or made. */
const asked = new WeakSet<object>();

/** Asks for what makes the map for `card`, handed to `made` as it lands: nothing while it is asked for already. */
export function askMap(card: object, made: (maker: typeof HaMap) => void): void {
  if (asked.has(card)) return;
  asked.add(card);
  import('./ha-map.js').then(
    ({ HaMap }) => made(HaMap),
    () => asked.delete(card),
  );
}
