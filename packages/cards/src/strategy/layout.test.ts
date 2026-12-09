// @vitest-environment happy-dom
import type { HomeAssistant } from '@fluvy/core';
import { describe, expect, it, vi } from 'vitest';

/*
 * A view's columns are chosen among every way of cutting its blocks into them; each card is counted once however many
 * ways that is (1.28.0 counted every card again for every cut: the demo's automatic dashboard took 18 s to build).
 */

const counted = vi.hoisted(() => ({ times: new Map<unknown, number>() }));
vi.mock('../house-heights.js', async (original) => {
  const own = await original<typeof import('../house-heights.js')>();
  return {
    ...own,
    houseHeightOf: (card: unknown, fallback: number, hass?: HomeAssistant) => {
      counted.times.set(card, (counted.times.get(card) ?? 0) + 1);
      return own.houseHeightOf(card as never, fallback, hass);
    },
  };
});

const { flowed } = await import('./layout.js');

const hass = { states: {}, entities: {}, devices: {}, areas: {} } as unknown as HomeAssistant;
const tile = (n: number) => ({ type: 'custom:fluvy-tile-card', entity: `light.l${n}` });

describe('a view’s columns', () => {
  it('count each card once, however many ways its blocks are cut', () => {
    counted.times.clear();
    // twelve blocks, one of them a pair of half-column tiles, and two loose cards: 55 ways to cut them in three
    const blocks = [
      ...Array.from({ length: 11 }, (_, i) => [tile(i)]),
      [
        { ...tile(11), grid_options: { columns: 6 } },
        { ...tile(12), grid_options: { columns: 6 } },
      ],
    ];
    const loose = [tile(13), [tile(14), tile(15)]];
    const sections = flowed({ header: 76, hass }, blocks, loose);
    expect(sections).toHaveLength(3);
    expect(sections.flatMap((section) => section.cards ?? [])).toHaveLength(16);
    expect(counted.times.size).toBe(16);
    expect([...counted.times.values()].every((times) => times === 1)).toBe(true);
  });
});
