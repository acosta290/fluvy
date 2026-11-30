/*
 * Dialogs, sheets and alerts.
 */

/**
 * `ha-dialog-header` (more-info, pickers, the new dialogs): the title at 600 like every sheet title, and
 * names that end in an ellipsis instead of a hard cut. Clipped sideways only: more-info stacks its
 * breadcrumb over the name and lets both overflow the 24 title line on purpose.
 */
export const dialogHeaderCss = `.header-title { font-weight: 600; letter-spacing: -0.01em; overflow-x: clip; overflow-y: visible; text-overflow: ellipsis; white-space: nowrap; }
.header-subtitle { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }`;

/** `ha-alert`: our status panel — the role's pastel fill (not a 12 % wash of its ink), radius 12, 20 px lines, the icon centred. */
export const alertCss = `.issue-type { padding: 12px 16px; border-radius: var(--fluvy-radius-control); align-items: center; isolation: isolate; }
.issue-type::after { opacity: 1; border-radius: var(--fluvy-radius-control); z-index: -1; }
.issue-type.info::after { background-color: var(--fluvy-info-fill); }
.issue-type.warning::after { background-color: var(--fluvy-warning-fill); }
.issue-type.error::after { background-color: var(--fluvy-danger-fill); }
.issue-type.success::after { background-color: var(--fluvy-success-fill); }
.main-content { line-height: 20px; }
.title { font-weight: 600; }`;

/**
 * The "Create automation / script" chooser: as tall as what it lists (HA fixes it at 720). Its minimum is unset,
 * never 0: HA takes the dialog's maximum from the same variable, so a 0 drew the chooser 0 px tall (#73). Unset,
 * the chooser sizes as every HA dialog without a minimum of its own: by its content, up to the screen's height.
 */
export const newAutomationDialogCss = 'ha-adaptive-dialog { --ha-dialog-min-height: initial; }';

/**
 * Every dialog's footer on the body's 24 column (HA pads the footer 16 against a 24 body: buttons stuck out 8 px
 * past the fields), its buttons 8 apart and one width (112) when two sit side by side. A footer whose buttons do not
 * fit wraps, where they left the dialog by its start edge.
 */
export const dialogCss = '::slotted([slot="footer"]) { padding: 0 24px 24px; }';
export const bottomSheetCss = '::slotted([slot="footer"]) { padding-inline: 24px; }';
export const dialogFooterCss =
  ':host { --ha-button-height: 48px; } footer { gap: 8px; flex-wrap: wrap; } ::slotted(ha-button), ::slotted(ha-progress-button) { min-width: 112px; }';

/**
 * The card editor: fields, preview and footer on one 24 column (HA put them at 12, 8 and 16). On a phone its three
 * buttons need more than the column (412 in a 364, more in Spanish or German) and "Show code editor" was cut at the
 * dialog's edge: under 450 the code editor's button takes a line of its own, 36 tall, and Cancel and Save share the
 * line under it in two equal halves. Home Assistant keeps a hidden icon in that button, 27 px of nothing, taken out so
 * its words stand in its middle. The desktop's footer does not change.
 */
export const editCardDialogCss = `ha-dialog { --dialog-content-padding: 0 24px 8px; }
.content .element-editor { margin-inline-start: 0; padding-inline-end: 0; }
@media (min-width: 1000px) { .content > .element-editor { padding-inline-end: 16px; } }
@media (max-width: 450px) {
  ha-dialog-footer .gui-mode-button { flex: 1 0 100%; margin: 0; --ha-button-height: 36px; }
  ha-dialog-footer .gui-mode-button ha-icon { display: none; }
  ha-dialog-footer ha-button:not(.gui-mode-button) { flex: 1 1 0; }
}`;

/** The card picker: its search, section titles and card tiles on one column (HA put them at 220, 224 and 228). */
export const cardPickerCss =
  'ha-input-search { padding: 12px 20px 0; } .cards-container-header { padding-inline: 12px; }';

/** Add dashboard: the choices' titles 16/600 in one or two lines, descriptions 13/500 (HA's 1.2 / 0.9 rem broke a title into four lines beside a greedy preview); the section title on the cards' column. */
export const dashboardCardCss = `.card-header { flex: 1 1 0; min-width: 0; padding: 16px; }
.preview { flex: 0 0 40%; box-sizing: border-box; padding: 12px; display: flex; align-items: center; justify-content: center; }
.preview img { max-width: 100%; max-height: 136px; }
h2 { font-size: 16px; line-height: 20px; font-weight: 600; letter-spacing: -0.006em; margin: 0 0 4px; }
p { font-size: 13px; line-height: 16px; font-weight: 500; }`;
export const newDashboardDialogCss =
  '.cards-container-header { padding-inline: 0; font-weight: 600; }';

/** Web Awesome's dialogs rise 12 px instead of scaling from 0.8: a virtual list measured during the scale (Add integration) laid its 56 rows 46 apart and never measured again. */
export const waDialogCss =
  '@keyframes show-dialog { from { opacity: 0; translate: 0 12px; } to { opacity: 1; translate: 0 0; } }';

/** The automation's rename: its description 16 under its name (HA left the textarea out of its margins). */
export const automationSaveDialogCss = 'ha-textarea { margin-top: 16px; }';

/** The date picker: previous / next centred on the week's first and last columns, the month on one line, 40 px days. */
export const datePickerCss = `calendar-date::part(previous) { translate: 16px 0; } calendar-date::part(next) { translate: -16px 0; }
.month-year { white-space: nowrap; }
calendar-month::part(button) { width: 40px; height: 40px; margin: 1px 0; }`;

/** The phone's bottom sheet spans the screen (HA's width assumed a 2 px border; ours is 1). */
export const resizableSheetCss =
  'dialog { width: calc(100% - 2 * var(--ha-bottom-sheet-border-width, 2px) - var(--safe-area-inset-left, 0px) - var(--safe-area-inset-right, 0px)); }';

/**
 * A surface of Home Assistant's that can never be see-through (#242): the plain colour the look says on `<html>`
 * (`DIALOG_BASE_ATTRIBUTE`, a hex: anything else draws nothing), and over it, as an image, the surface Home Assistant
 * paints there, so a variable that does not resolve on a device leaves the look's colour under the words, never the
 * dashboard. The dialog's surface is its part `dialog`; the bottom sheet's, its drawer's part `body` (the drawer's own
 * dialog is see-through on purpose), in the variable every holder of Home Assistant's sets on it (its adaptive dialog,
 * a picker): one that sets none stands on the look's colour, which is the same surface.
 *
 * Where the house makes them see-through (#289), the colour is said with their opacity and their blur
 * (`#28241d 75 16`), and what the glass chunk draws of them (`look/glass.ts`, handed over by `setSeeThrough` once it
 * has landed) is laid over that base; until then, or where it draws nothing, the base alone.
 */
type SeeThrough = (part: string, hex: string, glass: string, blur: string) => string;
let seeThrough: SeeThrough | undefined;
export const setSeeThrough = (draw: SeeThrough): void => {
  seeThrough = draw;
};
const surfaceCss =
  (part: string, surface: string) =>
  (value: string): string => {
    const [hex = '', glass = '', blur = ''] = value.split(' ');
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return '';
    const solid = `${part} { background-color: ${hex}; background-image: linear-gradient(${surface}, ${surface}); }`;
    return solid + (seeThrough?.(part, hex, glass, blur) ?? '');
  };
export const dialogSurfaceCss = surfaceCss(
  'wa-dialog::part(dialog)',
  'var(--wa-color-surface-raised)',
);
export const sheetSurfaceCss = surfaceCss(
  'wa-drawer::part(body)',
  'var(--ha-bottom-sheet-surface-background)',
);
