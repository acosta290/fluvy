import { localize, type HomeAssistant } from '@fluvy/core';
import { listRow } from '@fluvy/ui';
import { nothing, type TemplateResult } from 'lit';
import type { HeadFit } from '../energy/head.js';
import { folded, type Folded } from './lists.js';

/*
 * A card's list folded behind its "N more" row (`max_rows`, #290), in a chunk of its own: its first rows drawn, and
 * under them the row that opens the rest in place and then folds it again ("Show less"). It folds what the card draws:
 * a row its condition hides is not counted, and the card's head counts the list whole. Fetched by the first card whose
 * config asks for a fold, which draws its first frame once it is here; a card that asks none never pays for it.
 */

/** The card whose list folds, as its fold reads it: its language, its config (`Folded`), and its drawing again. */
export interface FoldHost {
  readonly hass?: HomeAssistant | undefined;
  readonly config?: object | undefined;
  requestUpdate(): void;
}

/** A list's entries up to its `rows`-th row (`row` tells one from a section among them). */
function upTo<T>(entries: readonly T[], rows: number, row: (entry: T) => boolean): T[] {
  let seen = 0;
  const last = entries.findIndex((entry) => row(entry) && ++seen === rows);
  return last < 0 ? [...entries] : entries.slice(0, last + 1);
}

/** Each card's fold: whether it is open, and how many rows it holds now (none where nothing folds). */
const folds = new WeakMap<FoldHost, { open: boolean; more: number }>();

/**
 * What `card` draws of its list's `entries` (`row` tells a row from a section among them): every one where nothing
 * folds or its fold is open, else up to its last row shown.
 */
export function cut<T>(
  card: FoldHost,
  entries: readonly T[],
  row: (entry: T) => boolean = () => true,
): readonly T[] {
  const config = card.config as Folded | undefined;
  const fold = folds.get(card) ?? { open: config?._unfolded === true, more: 0 };
  folds.set(card, fold);
  const n = entries.filter(row).length;
  const shown = folded(n, config?.max_rows);
  fold.more = n - shown;
  return fold.more && !fold.open ? upTo(entries, shown, row) : entries;
}

/**
 * The fold's row under `card`'s list (`cut`), a row of the list's own (`compact`) on its head's ruler, its circle
 * where the rows keep theirs (`keep`): "3 more", "+3" where its words would not hold beside its chevron, and once open
 * "Show less", its chevron alone where they would not (read aloud whole either way). Nothing where nothing folds.
 */
export function foldRow(
  card: FoldHost,
  fit: HeadFit,
  width: number,
  compact = false,
  keep = false,
): TemplateResult | typeof nothing {
  const fold = folds.get(card);
  if (!fold?.more) return nothing;
  const { open, more } = fold;
  const words = localize(card.hass, open ? 'common.less' : 'common.more_count', { count: more });
  const holds = (text: string, icon: boolean): boolean =>
    fit.ruler.width('fv-row__title', text) <= fit.rowRoom(width, '', { icon, compact, end: 44 });
  // its circle where the short form holds beside it, as the rows' circles give way before a word is cut
  const icon = keep && holds(`+${more}`, true);
  return listRow({
    icon: icon ? 'list' : null,
    tone: 'neutral',
    title: holds(words, icon) ? words : open ? '' : `+${more}`,
    label: words,
    trailing: 'chevron',
    compact,
    open,
    onTap: () => {
      fold.open = !open;
      card.requestUpdate();
    },
  });
}
