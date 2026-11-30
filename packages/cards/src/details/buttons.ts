import { textName, type ActionConfig, type SheetButtonConfig } from '@fluvy/core';
import { icon, optionGrid, type IconRef } from '@fluvy/ui';
import { html, nothing, type TemplateResult } from 'lit';
import { actionGap } from '../cover/common.js';
import type { TextRuler } from '../shared/fit.js';

/*
 * The buttons of the person's own under a sheet's controls (1.27, #299), and a player's Browse: what a config writes
 * of them, kept where it is safe to run, and their row.
 */

/** A button as the sheet runs it: its name, its glyph where it has one, and its action. */
export interface SheetButton {
  readonly name: string;
  readonly icon: string | undefined;
  readonly action: ActionConfig;
}

/** A key of the row as drawn: its glyph, its words, and what a tap does. */
export interface SheetKey {
  readonly glyph: IconRef | string | undefined;
  readonly word: string;
  /** Its words are a name of the person's own: they may end in an ellipsis, as names do. */
  readonly named?: boolean;
  readonly disabled?: boolean;
  readonly press: () => void;
}

/** An address a config writes, read against the page; none where it is no address. */
const address = (raw: unknown): URL | undefined => {
  try {
    return typeof raw === 'string' ? new URL(raw, location.href) : undefined;
  } catch {
    return undefined;
  }
};

/**
 * The buttons a config lists (`buttons` on the action that opens the sheet, #299), each that says an action: its name
 * (else what its action names, as a key of the person's own on a card says it), its icon, its tap — which opens no
 * sheet with buttons of its own. A page to go to is one of the app's own and an address to open a web page's (http or
 * https): never a script or another site's page in the app's place; a button that names another is left out.
 */
export function sheetButtons(raw: unknown): SheetButton[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry: unknown): SheetButton[] => {
    const { name, icon: glyph, tap_action: tap } = (entry ?? {}) as SheetButtonConfig;
    if (typeof tap?.action !== 'string') return [];
    if (tap.action === 'navigate' && address(tap.navigation_path)?.origin !== location.origin)
      return [];
    if (tap.action === 'url' && !/^https?:$/.test(address(tap.url_path)?.protocol ?? '')) return [];
    const { buttons: _theirs, ...action } = tap;
    void _theirs;
    return [
      {
        name:
          textName(name) ??
          (action.perform_action || action.navigation_path || action.url_path || ''),
        icon: typeof glyph === 'string' ? glyph : undefined,
        action,
      },
    ];
  });
}

/** What a key holds besides its words: 8 at each side, as a filled chip, and its 20 glyph with the 8 before its words. */
const SIDES = 16;
const GLYPH = 28;

/**
 * The row of buttons under a sheet's controls: keys of the sheet's (its action row's 44 cells, radius 12, the gap that
 * lands them on the grid), each its glyph and its words beside it, in equal cells that fill the column — as many a row
 * as hold every key's words whole on one line, the rows as even as they come and a shorter last row splitting it among
 * its own. Where one key a row does not hold a key's words beside its glyph, the keys give their glyphs to their words
 * together, and words one line still cannot hold go onto a second (`styles.ts`). None where there are none.
 */
export function buttonsRow(
  ruler: TextRuler,
  width: number,
  keys: readonly SheetKey[],
): TemplateResult | typeof nothing {
  if (!keys.length) return nothing;
  /** The width a key needs: its words on one line beside its glyph, else its glyph alone in its 44. */
  const need = (key: SheetKey): number =>
    key.word ? SIDES + (key.glyph ? GLYPH : 0) + ruler.width('dt-button__word', key.word) : 44;
  const holds = (columns: number): boolean => {
    const { gap } = actionGap(width, columns);
    const cell = (width - gap * (columns - 1)) / columns;
    return keys.every((key) => need(key) <= cell);
  };
  let most = keys.length;
  while (most > 1 && !holds(most)) most--;
  // one a row and still not whole beside its glyph: the glyphs give way to the words
  const glyphs = holds(most);
  const columns = Math.ceil(keys.length / Math.ceil(keys.length / most));
  const grid = optionGrid(keys.length, columns);
  return html`<div
    class="fv-actions dt-buttons"
    data-fill-row
    style="gap:${actionGap(width, columns).gap}px;grid-template-columns:repeat(${grid.tracks}, minmax(0, 1fr))"
  >
    ${keys.map(
      (key, at) =>
        html`<button
          class="fv-action dt-button"
          data-control
          data-target
          title=${key.word || nothing}
          style=${grid.spans[at] === 1 ? nothing : `grid-column:span ${grid.spans[at]}`}
          ?disabled=${key.disabled ?? false}
          @click=${key.press}
        >
          ${key.glyph && (glyphs || !key.word) ? icon(key.glyph) : nothing}
          ${
            key.word
              ? html`<span class="dt-button__word" data-name=${key.named ? '' : nothing}
                  >${key.word}</span
                >`
              : nothing
          }
        </button>`,
    )}
  </div>`;
}
