import {
  canBeOn,
  isActiveState,
  localize,
  playerOn,
  plural,
  type EntityView,
  type HomeAssistant,
} from '@fluvy/core';
import type { Tone } from '@fluvy/ui';

/** What a thermostat that says it does nothing is doing: waiting in its mode, or switched off. */
const RESTING = new Set(['idle', 'off']);

/**
 * The domains whose state is a value it holds, never on (beside the measures and moments `isActive` never counts): a
 * choice ("Comfort"), a count, a list's open items, words, a date or a time.
 */
const VALUES: ReadonlySet<string> = new Set([
  'select',
  'input_select',
  'counter',
  'todo',
  'text',
  'input_text',
  'date',
  'time',
  'datetime',
  'input_datetime',
]);

/** Whether an entity can be on at all: no measure, moment or value, whose states are never counted. */
export const switchable = (view: EntityView): boolean =>
  canBeOn(view.domain) && !VALUES.has(view.domain);

/**
 * Whether an entity counts as on, in the state it is drawn in (`state`: the one a tap expects until Home Assistant says
 * it): the one rule of every count, head, badge, a room's rows and its lit look, a round's light and a list's row. As it
 * reads on, but a value never is; a player while it is on (`playerOn`, #320: a television idle at its home screen, one
 * paused); a thermostat whose own action says it is idle or off is not, its mode heat or cool notwithstanding (#300,
 * #308), and one that sends no action counts by its mode, as before.
 */
export const worksIn = (view: EntityView, state: string): boolean =>
  switchable(view) &&
  (view.domain === 'media_player'
    ? playerOn(view, state)
    : view.status === 'ok' &&
      isActiveState(view.domain, state) &&
      !(
        view.domain === 'climate' && RESTING.has(String(view.stateObj?.attributes['hvac_action']))
      ));

/** Whether an entity counts as on as Home Assistant says it is (`worksIn`). */
export const isWorking = (view: EntityView): boolean => worksIn(view, view.state);

/**
 * A set's head circle (#317): its tone while something in the set is on (`on`: whether, or how many), else neutral,
 * as the badge beside it says.
 */
export const setTone = (on: boolean | number, tone: Tone): Tone => (on ? tone : 'neutral');

/**
 * A list's head circle (the Entities, Helpers and Expander cards'): `setTone` by what it lists, where something in it
 * can be on; a list of readings, values and moments alone keeps its tone, having no off to say.
 */
export const listTone = (views: readonly EntityView[], tone: Tone): Tone =>
  setTone(views.some(isWorking) || !views.some(switchable), tone);

/** What a set of entities says of itself: "2 of 4 on" while something is on, "4 devices" ("1 device") when nothing is. */
export function counted(
  hass: HomeAssistant | undefined,
  ids: readonly string[],
  entity: (id: string) => EntityView,
): string {
  if (ids.length === 0) return '';
  const on = ids.filter((id) => isWorking(entity(id))).length;
  if (on > 0) return localize(hass, 'common.on_of', { on, count: ids.length });
  return plural(hass, 'common.devices', ids.length, { count: ids.length });
}

/**
 * What a set of entities says of itself (`counted`) in the forms a line that must not cut it takes, longest first: "2
 * of 4 on", then its shorter forms (`onOfShort`) while something is on.
 */
export function countedForms(
  hass: HomeAssistant | undefined,
  ids: readonly string[],
  entity: (id: string) => EntityView,
): string[] {
  const on = ids.filter((id) => isWorking(entity(id))).length;
  return [counted(hass, ids, entity), ...(on ? onOfShort(hass, on, ids.length) : [])];
}

/**
 * What a head's badge says of a set (the Entities card's count, the Room lights card's, #261): "2 on" in `tone` while
 * something is on — "On" where the card counts none (`counts`) — else "Off", neutral.
 */
export const onBadge = (
  hass: HomeAssistant | undefined,
  on: number,
  tone: Tone,
  counts = true,
): { text: string; tone: Tone } => {
  const word = localize(hass, on ? 'common.on' : 'common.off');
  return on && counts
    ? { text: `${on} ${word.toLowerCase()}`, tone }
    : { text: word, tone: setTone(on, tone) };
};

/**
 * "2 of 4 on" in its shorter forms, longest first ("2/4 on", then "2/4"): a line too narrow for the words keeps the
 * count. Devices count in the shared words; a card that counts something else says its own (the automations card,
 * whose words a language may count with another word: Japanese 件, where a device is 台).
 */
export const onOfShort = (
  hass: HomeAssistant | undefined,
  on: number,
  count: number,
  said = localize(hass, 'common.on_of_short', { on, count }),
): string[] => [said, `${on}/${count}`];
