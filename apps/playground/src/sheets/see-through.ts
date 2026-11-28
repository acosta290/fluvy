import type { FrameSpec, SheetSpec } from '../scenes.js';
import { DUNES } from './background.js';
import { sheet as details } from './details-sheets.js';
import { PICTURE } from './glass.js';

/**
 * See-through dialogs (1.27, #289): Fluvy's own sheets as the house makes them where the look covers the app and its
 * cards are see-through — the sheet's colour at the cards' opacity, never under 75 %, what lies behind blurred as
 * behind a card, its quiet words towards its main ink — over the dunes and over a busy picture, in either mode
 * (`&mode=dark`): a light's sheet solid as before beside it at 60 % (drawn at the floor, 75 %) and at 90 %, a
 * thermostat's, a player's, a cover's as a wide screen's dialog, and a light's on a device that draws Lite (nothing
 * blurred). Home Assistant's own dialogs take the same surface from the shell, on a real Home Assistant.
 */

/** The dunes, filling the frame behind its sheet. */
const DUNES_BACKDROP = `center / cover no-repeat url(${DUNES})`;

/** A frame of one docked sheet over a picture, the house's cards at `opacity` (none: solid, as before). */
const over = (
  title: string,
  kind: string,
  entity: string,
  dialogs?: FrameSpec['dialogs'],
  backdrop = DUNES_BACKDROP,
  wide = false,
): FrameSpec => ({
  title,
  backdrop,
  ...(wide ? { width: 392 } : {}),
  ...(dialogs ? { dialogs } : {}),
  cards: [{ type: `custom:fluvy-details-${kind}`, entity, _docked: wide ? 'wide' : true }],
});

export const sheet: SheetSpec = {
  on: [details],
  states: [],
  frames: [
    over('A light · solid, as before', 'light', 'light.dt_floor'),
    over('A light · cards at 60 %, the sheet at 75 %', 'light', 'light.dt_floor', {
      opacity: 60,
    }),
    over('A light · cards at 90 %, the sheet with them', 'light', 'light.dt_floor', {
      opacity: 90,
    }),
    over('A thermostat · cards at 60 %', 'climate', 'climate.dt_living', { opacity: 60 }),
    over('A player · cards at 60 %', 'media', 'media_player.dt_kitchen', { opacity: 60 }),
    over('A fan · over a busy picture', 'fan', 'fan.dt_ceiling', { opacity: 60 }, PICTURE),
    over(
      'A cover · a wide screen’s dialog',
      'cover',
      'cover.dt_blind',
      { opacity: 60 },
      DUNES_BACKDROP,
      true,
    ),
    over('A light · Lite, nothing blurred', 'light', 'light.dt_floor', {
      opacity: 60,
      lite: true,
    }),
  ],
};
