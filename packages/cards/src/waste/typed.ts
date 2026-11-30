import { paletteOf, wornFrom } from '@fluvy/core';
import {
  accentFamilyVars,
  declarationsCss,
  DEFAULT_PALETTE,
  parsePaletteKey,
  seedOf,
  splitStatuses,
  type PaletteMode,
} from '@fluvy/tokens/runtime';

/*
 * A type's colour as typed (the owner's review of 1.27: "si alguien quiere poner un amarillo y no un azul, pueda"): a
 * hex or `rgb(…)` is the person's exact choice and is worn as typed, the family a card asked for its colours as named
 * wears (`@fluvy/tokens/exact`), where a colour's name or a tone of the palette follows the palette as every colour
 * does. The Waste collection card's alone: its other colours, and every other card's, are the house's.
 */

/** A colour as typed: a hex, `rgb(…)` or `rgba(…)`, or a triplet from YAML (`[242, 194, 0]`). */
export const asTyped = (choice: unknown): boolean =>
  Array.isArray(choice) || (typeof choice === 'string' && /^\s*(?:#|rgba?\()/i.test(choice));

/** A type's colour as typed, as its `data-accent` says it: this mark, then its hex. */
export const TYPED = 'typed ';

/**
 * What wears a colour as typed, once the first card with one has fetched it (the chunk a card worn as named fetches);
 * one that cannot be fetched leaves those types in the palette's tone of their colour.
 */
let worn: typeof import('@fluvy/tokens/exact') | undefined;
export const typedChunk = wornFrom(
  () => import('@fluvy/tokens/exact'),
  (module) => {
    worn = module;
  },
);

/** Whether what wears a colour as typed is here. */
export const typedWorn = (): boolean => worn !== undefined;

/** A family's washes, which a see-through card takes at its opacity (`--fv-glass`), as its sheet takes the palette's
 * (`look/glass.ts`). */
const WASH = /--fluvy-(accent-rest(?:-inner)?):(#[0-9a-f]{6});/g;
/** A colour as the card resolves a typed one: anything else never reaches a rule's selector. */
const HEX = /^#[0-9a-f]{6}$/i;

/**
 * The rules of the colours typed for a card's types on a palette × mode: each its family worn exactly, on the
 * `data-accent` of its mark under the host (over the card's own colour, `:host > *`, wherever the sheet stands), its
 * washes at a see-through card's opacity (solid on a solid card); none until what wears them is here, and none for
 * what is not a hex.
 */
export function typedCss(paletteKey: string, mode: PaletteMode, hexes: readonly string[]): string {
  const family = worn?.exactFamily;
  if (!family || !hexes.length) return '';
  const { palette, statuses } = splitStatuses(paletteKey);
  const choice = parsePaletteKey(palette) ?? DEFAULT_PALETTE;
  const colors = paletteOf(choice, statuses)[mode];
  const seed = seedOf(choice);
  return hexes
    .filter((hex) => HEX.test(hex))
    .map((hex) => {
      const vars = declarationsCss(accentFamilyVars(family(seed, colors, hex), colors)).replace(
        WASH,
        (_, name: string, wash: string) =>
          `--fluvy-${name}:color-mix(in srgb,${wash} var(--fv-glass,100%),transparent);`,
      );
      return `:host [data-accent="${TYPED}${hex}"]{${vars}}`;
    })
    .join('');
}
