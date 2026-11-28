/**
 * Home Assistant's own map on a plate of ours (1.26, #266) is a chunk of its own: what makes it through Home
 * Assistant's card helpers, fits it again as its plate's size settles, tells it the house and the page's mode, and
 * hides the keys of Home Assistant's a card asks it to (the Vehicle card's word) is fetched by the first Map card drawn
 * as a map and the first Vehicle card asked for one, through the one module that asks for it (`askMap`, in core) — by
 * a dynamic import alone, or the bundler would fold it back into core, which every page loads.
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

/** What asks for it (`askMap`), and the cards that draw a plate for it. */
const ASKER = 'cards/src/shared/map-plate.ts';
const ASKING = ['cards/src/map/map-card.ts', 'cards/src/vehicle/vehicle-card.ts'];

describe('the map’s chunk', () => {
  it('holds what makes Home Assistant’s map on a plate, and nothing of the cards that ask for it', () => {
    expect(chunkOf(at('cards/src/shared/ha-map.ts'))).toBe('ha-map');
    expect(chunkOf(at('cards/src/map/map-card.ts'))).toBe('core');
    expect(chunkOf(at('cards/src/vehicle/vehicle-card.ts'))).toBe('vehicle');
    // it draws nothing of its own: no module of ours travels with it, Lit's `css` (core's) its one import
    expect(statics('cards/src/shared/ha-map.ts')).toEqual(['lit']);
  });

  it('holds Home Assistant’s keys by their selectors: a card that asks hands it a word alone', () => {
    const map = readFileSync(at('cards/src/shared/ha-map.ts'), 'utf8');
    for (const key of ['#root > #buttons', '.maplibregl-ctrl-group', '.leaflet-control-zoom'])
      expect(map).toContain(key);
    // never the tiles' attribution
    expect(map).not.toMatch(/ctrl-attrib|control-attribution/);
    for (const path of ASKING)
      expect(readFileSync(at(path), 'utf8'), path).not.toMatch(/maplibregl|leaflet-|#buttons/);
  });

  it('is reached by a dynamic import alone, of the one module that asks for it', () => {
    expect(chunkOf(at(ASKER))).toBe('core');
    expect(readFileSync(at(ASKER), 'utf8')).toContain("import('./ha-map.js')");
    for (const path of [ASKER, ...ASKING])
      expect(
        statics(path).filter((from) => /ha-map\.js$/.test(from)),
        path,
      ).toEqual([]);
    for (const path of ASKING) expect(statics(path), path).toContain('../shared/map-plate.js');
  });
});
