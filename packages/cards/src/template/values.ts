import { isActiveState } from '@fluvy/core';

/**
 * What a template card's templates answer, read as the card reads it: each parser takes the text Home Assistant
 * rendered (a result is text by then: `true`, `21.5`, `warning`) and gives what the card draws, or nothing for a
 * text that says none — never the text itself where it is not the thing asked for. An icon is read as every card reads
 * one (`iconRefOf`, shared/templates.ts), a colour as the Items card's values read theirs (`colourOf`,
 * shared/colour-word.ts).
 */

/**
 * Whether an answer says on, by the house's rule: a number is on unless it is 0, `true` and `yes` are on, `false` and
 * `no` are off, and any other word is on unless it is one of the states that read as off (`off`, `closed`, `idle`,
 * `not_home` …). Nothing at all is off.
 */
export function activeOf(text: string): boolean {
  const word = text.trim().toLowerCase();
  if (word === '' || word === 'false' || word === 'no') return false;
  if (word === 'true' || word === 'yes') return true;
  const number = Number(word);
  return Number.isFinite(number) ? number !== 0 : isActiveState('', word);
}
