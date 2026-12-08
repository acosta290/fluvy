/**
 * Temperatures in a unit a person or a card chose (1.28, #316) are a chunk of their own: the view of `hass` in the unit
 * and the maths of the unit and of a thermostat's steps are fetched as one is first chosen, and what every page loads
 * keeps only the choice and what a view says of itself (`temperature.ts`) — the view reached by a dynamic import
 * alone, or the bundler would fold it back into core.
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

describe('the temperatures’ chunk', () => {
  it('holds the view in a unit and its maths, and nothing every page needs', () => {
    expect(chunkOf(at('core/src/temperatures/view.ts'))).toBe('temperatures');
    expect(chunkOf(at('core/src/temperatures/convert.ts'))).toBe('temperatures');
    for (const path of ['core/src/temperature.ts', 'core/src/card.ts'])
      expect(chunkOf(at(path)), path).toBe('core');
  });

  it('is reached from what every page loads by a dynamic import alone', () => {
    expect(readFileSync(at('core/src/card.ts'), 'utf8')).toContain(
      "import('./temperatures/view.js')",
    );
    for (const path of ['core/src/card.ts', 'core/src/temperature.ts', 'core/src/index.ts'])
      expect(
        statics(path).filter((from) => /temperatures\//.test(from)),
        path,
      ).toEqual([]);
  });
});
