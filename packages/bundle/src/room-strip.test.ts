/**
 * What 1.27 gave the Room card (#292: its readouts alone, the room's name over them, the readouts a person lists) is a
 * chunk of its own: it is fetched by the first room that asks for any of it, and what every page loads keeps only the
 * card — which reaches the chunk by a dynamic import alone, or the bundler would fold it back into core.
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

describe('the Room card’s readouts alone', () => {
  it('are a chunk of their own, the card itself what every page loads', () => {
    expect(chunkOf(at('cards/src/room/strip.ts'))).toBe('room-strip');
    expect(chunkOf(at('cards/src/room/room-card.ts'))).toBe('core');
    expect(chunkOf(at('cards/src/room/room-editor.ts'))).toBe('forms');
  });

  it('are reached from the card by a dynamic import alone, and bring nothing but what core has', () => {
    expect(readFileSync(at('cards/src/room/room-card.ts'), 'utf8')).toContain(
      "import('./strip.js')",
    );
    expect(
      statics('cards/src/room/room-card.ts').filter((from) => /\/strip\.js$/.test(from)),
    ).toEqual([]);
    // what the strip is drawn with is core's: the chunk is its drawing and the readouts a person lists alone
    for (const from of statics('cards/src/room/strip.ts'))
      expect(
        from.startsWith('.')
          ? chunkOf(at(join('cards/src/room', from).replace(/\.js$/, '.ts')))
          : 'core',
        from,
      ).toBe('core');
  });
});
