// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { askMap } from './map-plate.js';

/** The map's chunk, out of reach for the first fetch alone (the network gone a moment). */
const reach = vi.hoisted(() => ({ fails: 1, fetched: 0 }));
vi.mock('./ha-map.js', async (original) => {
  reach.fetched += 1;
  if (reach.fails-- > 0) throw new Error('offline');
  return original();
});

/** Each pending promise settled. */
const settled = () => new Promise((resolve) => setTimeout(resolve));

describe('Home Assistant’s map, asked for by a card that draws its plate', () => {
  it('is asked for once at a time, again by the next draw after a fetch that failed, and handed to the card as it lands', async () => {
    const card = {};
    const made: unknown[] = [];
    // a draw asks; another before it is answered asks nothing
    askMap(card, (maker) => made.push(maker));
    askMap(card, (maker) => made.push(maker));
    await settled();
    expect(reach.fetched).toBe(1);
    expect(made).toEqual([]);
    // the next draw asks again, and the map lands
    askMap(card, (maker) => made.push(maker));
    await settled();
    expect(reach.fetched).toBe(2);
    expect(made).toHaveLength(1);
    expect(typeof made[0]).toBe('function');
    // made: never asked for again
    askMap(card, (maker) => made.push(maker));
    await settled();
    expect(made).toHaveLength(1);
  });
});
