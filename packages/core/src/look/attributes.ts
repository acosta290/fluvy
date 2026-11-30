/** On `<html>` (and a panel frame's): the look covers the whole app, and the shell styles Home Assistant's own pages. */
export const PAGE_ATTRIBUTE = 'fluvy-look';

/** On a dashboard's `ha-panel-lovelace`: this dashboard wears the look (the `dashboards` scope). */
export const PANEL_ATTRIBUTE = 'fluvy-look';

/**
 * On an element Home Assistant themed with the theme named Fluvy (a view, a section, a card's `theme:`): it wears the
 * look over the theme file's colours (`themed.ts`).
 */
export const THEMED_ATTRIBUTE = 'fluvy-themed';

/** On `<html>`: the house keeps Home Assistant's own Activity page (fluvy's settings). */
export const ORIGINAL_ACTIVITY = 'fluvy-original-activity';
/** Set while the house keeps Home Assistant's own History page. */
export const ORIGINAL_HISTORY = 'fluvy-original-history';
/** Set while the house keeps the history block of Home Assistant's details dialog (1.20, #162). */
export const ORIGINAL_DETAILS = 'fluvy-original-details';

/** On `<html>`: this person wants the Activity page's timeline on a card (fluvy's preferences). */
export const ACTIVITY_CARD = 'fluvy-activity-card';

/** On `<html>`: this device is a wall panel and the page is one of the house's walls (the shell hides the chrome). */
export const WALL_ATTRIBUTE = 'fluvy-wall';
/** On `<html>`: the wall's background for the dashboard's view (the wall mesh), read by the shell's wall sheet. */
export const WALL_BACKGROUND_VAR = '--fluvy-wall-bg';
/** On `<html>`: a wall's subviews show Home Assistant's header (its back arrow and the view's title). */
export const WALL_HEADER_ATTRIBUTE = 'fluvy-wall-header';
/** On `<html>`: a wall's subviews have the floating way back (the view keeps its room under it). */
export const WALL_BACK_ATTRIBUTE = 'fluvy-wall-way-back';
/** On `<html>`: how far down the wall's corner sits (Home Assistant's header, in a subview that shows it). */
export const WALL_TOP_VAR = '--fluvy-wall-top';

/**
 * On `<html>` (and a panel frame's): the plain colour of Home Assistant's dialogs and sheets in the look and the mode
 * on the page (a hex), which the shell paints under the theme's own surface (#242); where the house makes them
 * see-through, followed by their opacity and their blur (#289: `#28241d 75 16`).
 */
export const DIALOG_BASE_ATTRIBUTE = 'fluvy-dialog-base';

/**
 * On `<html>` (and a panel frame's): the face Home Assistant's fields wear, as the house chose it (`soft`, `outline`,
 * `filled`), which the shell's field sheets are drawn from; `ha` leaves them to Home Assistant.
 */
export const FIELDS_ATTRIBUTE = 'fluvy-fields';
