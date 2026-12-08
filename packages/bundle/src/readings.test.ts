/**
 * The readings beside what a card already says (1.28: a list row's values, #302 #340; a heading's badges, #314; a
 * person's line, #303) are a chunk of their own: fetched by the first card whose config asks for one, its first frame
 * waiting for it, and what every page loads keeps the three cards alone — which reach the chunk by the base card's
 * dynamic import, never a static one, or the bundler would fold it back into core.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { chunkOf } from '../groups.mjs';

const PACKAGES = fileURLToPath(new URL('../../', import.meta.url)).replace(/\\/g, '/');
const at = (path: string): string => join(PACKAGES, path).replace(/\\/g, '/');

/** A module's static imports, a type's aside (the build erases those). */
const statics = (path: string): string[] =>
  [...readFileSync(at(path), 'utf8').matchAll(/^import (?!type\b)[^;]*?from '([^']+)';/gms)].map(
    (found) => found[1] as string,
  );

const CARDS = ['entities/entities-card.ts', 'heading/heading-card.ts', 'people/people-card.ts'];

describe('the readings beside what a card says', () => {
  it('are a chunk of their own with their English, the cards that draw them what every page loads', () => {
    expect(chunkOf(at('cards/src/shared/readings.ts'))).toBe('readings');
    expect(chunkOf(at('core/src/i18n/locales/en/readings.json'))).toBe('readings');
    for (const card of CARDS) expect(chunkOf(at(`cards/src/${card}`))).toBe('core');
  });

  it('are reached by the base card’s dynamic import alone', () => {
    expect(readFileSync(at('cards/src/shared/base.ts'), 'utf8')).toContain(
      "import('./readings.js')",
    );
    for (const path of ['cards/src/shared/base.ts', ...CARDS.map((card) => `cards/src/${card}`)])
      expect(statics(path).filter((from) => /readings\.js$/.test(from))).toEqual([]);
  });
});
