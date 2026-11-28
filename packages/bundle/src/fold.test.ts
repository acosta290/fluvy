/**
 * A list folded behind its "N more" row (1.27, #290: what cuts it and draws the row that opens the rest) is a chunk of
 * its own: every page keeps only what counts the fold for the heights, and the base card reaches the rest by a dynamic
 * import alone, fetched by the first card whose config asks for a fold; the chunks of the rows that fold (a device's,
 * the Room lights card's) bring it with them.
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

describe('a list’s fold', () => {
  it('is a chunk of its own, what counts it for the heights in core', () => {
    expect(chunkOf(at('cards/src/shared/fold.ts'))).toBe('fold');
    expect(chunkOf(at('cards/src/shared/lists.ts'))).toBe('core');
    expect(chunkOf(at('cards/src/shared/base.ts'))).toBe('core');
  });

  it('is reached from the base card by a dynamic import alone, and from the rows’ chunks', () => {
    expect(readFileSync(at('cards/src/shared/base.ts'), 'utf8')).toContain("import('./fold.js')");
    for (const card of [
      'shared/base.ts',
      'shared/lists.ts',
      'shared/heights.ts',
      'entities/entities-card.ts',
      'bars/bars-card.ts',
      'lights/lights-card.ts',
    ])
      expect(
        statics(`cards/src/${card}`).filter((from) => /\/fold\.js$/.test(from)),
        card,
      ).toEqual([]);
    expect(chunkOf(at('cards/src/lock/rows.ts'))).toBe('devices');
    expect(statics('cards/src/lock/rows.ts')).toContain('../shared/fold.js');
    expect(statics('cards/src/lights/rows.ts')).toContain('../shared/fold.js');
  });
});
