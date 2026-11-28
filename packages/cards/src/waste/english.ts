import { addEnglish } from '@fluvy/core';
import words from '@fluvy/core/locales/en/waste.json';

/**
 * The Waste collection card's English, in its chunk: `waste-cards.ts` imports it first, so it is here before the card
 * speaks.
 */
addEnglish(words);
