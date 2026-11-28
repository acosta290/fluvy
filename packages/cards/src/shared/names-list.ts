import type { HomeAssistant } from '@fluvy/core';

/**
 * Names as a list in the house's language ("Ceiling and Reading lamp", "Residual and Organic"); commas where the
 * engine has no list words. What the light colour sheet and the Waste collection card say of several things at once:
 * the shared chunk's, as the two are fetched later.
 */
export function namesOf(hass: HomeAssistant | undefined, names: readonly string[]): string {
  try {
    return new Intl.ListFormat(hass?.language ?? 'en', { type: 'conjunction' }).format(names);
  } catch {
    return names.join(', ');
  }
}
