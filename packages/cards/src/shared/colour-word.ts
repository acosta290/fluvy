import { TONES, type Tone } from '@fluvy/ui';

/*
 * A colour said in words — a template card's answer (1.10), an Items card's value's (1.27, #272): a tone of the
 * palette by its name, or a colour as the card's palette draws it. The shared chunk's, as both cards come later.
 */

/** A colour a word gives: a tone of the palette (`heat`, `warning`), or a colour as the card's palette draws it. */
export interface WordColour {
  readonly tone?: Tone;
  readonly color?: string;
}

/**
 * The colour a word gives: a tone by its name, else what `pick` (the card's `accents.pick`) makes of it on the
 * palette the card wears — a Home Assistant colour's name, `#rrggbb`, `rgb(…)`, `primary` — as the hex it draws, or
 * nothing for a word no colour answers to.
 */
export function colourOf(text: string, pick: (choice: string) => string | undefined): WordColour {
  const word = text.trim();
  if ((TONES as readonly string[]).includes(word)) return { tone: word as Tone };
  const color = word ? pick(word) : undefined;
  return color ? { color } : {};
}
