/**
 * What 1.28 gave the Room card (#319: the rows a person lists, its blinds' and its fans' among them) is a chunk of its
 * own: it is fetched by the first room that lists its rows, and what every page loads keeps only the card — which
 * reaches the chunk by a dynamic import alone, or the bundler would fold it back into core.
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

describe('the Room card’s rows of the person’s own', () => {
  it('are a chunk of their own with their English, the card itself what every page loads', () => {
    expect(chunkOf(at('cards/src/room/rows.ts'))).toBe('room-rows');
    expect(chunkOf(at('core/src/i18n/locales/en/room-rows.json'))).toBe('room-rows');
    expect(chunkOf(at('cards/src/room/room-card.ts'))).toBe('core');
  });

  it('are reached from the card by a dynamic import alone', () => {
    expect(readFileSync(at('cards/src/room/room-card.ts'), 'utf8')).toContain(
      "import('./rows.js')",
    );
    expect(
      statics('cards/src/room/room-card.ts').filter((from) => /\/rows\.js$/.test(from)),
    ).toEqual([]);
  });
});
