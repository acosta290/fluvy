// @vitest-environment happy-dom
import { writeDevice } from '@fluvy/core';
import type { CSSResult, CSSResultGroup } from 'lit';
import { describe, expect, it, vi } from 'vitest';
import { FluvyKeypad } from '../alarm/keypad.js';
import { FluvyAlertsSheet } from '../alerts/sheet/alerts-sheet.js';
import { FluvyScheduleSheet } from '../automations/sheet/schedule-sheet.js';
import { FluvyCamerasSheet } from '../camera/sheet/cameras-sheet.js';
import { FluvyDetailsLight } from '../details/light.js';
import { FluvyEnergyPeriodCard } from '../energy-period/energy-period-card.js';
import { FluvyItemsSheet } from '../items/sheet/items-sheet.js';
import { FluvyLightsColourSheet } from '../lights/sheet/lights-colour-sheet.js';
import { customiseStyles } from '../panel/customise/styles.js';
import { FluvyHeatingSheet } from '../schedule/sheet/heating-sheet.js';
import { FluvyDriveSheet } from '../vacuum/drive/drive-sheet.js';
import { FULL_WIDTH, openSheet, sheetDialog, sheetInsets } from './sheet-insets.js';

/*
 * Where a modal sheet stands on a phone (#190): one rule that every sheet of ours shares — its foot over the system's
 * bar (the inset Home Assistant hands on from the Companion app, else the browser's), its top short of the status bar
 * or by 24, both in the screen's pixels whatever size the sheet is drawn at — and no sheet with a rule of its own for
 * either; and the one dialog they all stand in, which no sheet draws again.
 */

const SHEETS: ReadonlyArray<readonly [string, { readonly styles?: CSSResultGroup }]> = [
  ['a details sheet', FluvyDetailsLight],
  ['the alerts’ sheet', FluvyAlertsSheet],
  ['the cameras’ sheet', FluvyCamerasSheet],
  ['an item’s sheet', FluvyItemsSheet],
  ['a schedule’s sheet', FluvyScheduleSheet],
  ['a day’s heating', FluvyHeatingSheet],
  ['the room lights’ colours', FluvyLightsColourSheet],
  ['the robot’s drive', FluvyDriveSheet],
  ['the keypad', FluvyKeypad],
  ['the Energy period’s sheet', FluvyEnergyPeriodCard],
];

const sheetsOf = (group: CSSResultGroup | undefined): CSSResult[] =>
  [group ?? []].flat(Infinity as 1) as CSSResult[];
/** A stylesheet's text on one line, its spaces single. */
const line = (text: string): string => text.replace(/\s+/g, ' ');

describe('where a modal sheet stands on a phone', () => {
  it('keeps its foot over the system bar and its top under the status bar, in the screen’s pixels', () => {
    const rule = line(sheetInsets.cssText);
    expect(rule).toMatch(
      /padding-bottom: max\( ?16px, var\(--safe-area-inset-bottom, env\(safe-area-inset-bottom, 0px\)\) \/ var\(--fv-zoom, 1\) ?\)/,
    );
    expect(rule).toMatch(
      /max-height: calc\( ?100% - max\( ?24px, var\(--safe-area-inset-top, env\(safe-area-inset-top, 0px\)\) \/ var\(--fv-zoom, 1\) ?\) ?\)/,
    );
    expect(rule).toMatch(/^ ?dialog \.fv-sheet \{/);
  });

  it.each(SHEETS)(
    '%s stands by it, with no rule of its own for its foot or its top',
    (_, sheet) => {
      const styles = sheetsOf(sheet.styles);
      expect(styles).toContain(sheetInsets);
      const own = line(
        styles
          .filter((one) => one !== sheetInsets)
          .map((one) => one.cssText)
          .join('\n'),
      );
      // the browser's inset alone misses the Companion app's; a full height leaves no scrim to tap
      expect(own).not.toMatch(/(?<!var\(--safe-area-inset-(top|bottom), )env\(safe-area-inset/);
      expect(own).not.toMatch(/max-height: 100%/);
    },
  );

  it('stands Customise’s options sheet by it too', () => {
    const text = line(customiseStyles.cssText);
    expect(text).toContain(line(sheetInsets.cssText));
    const own = /\.cz-sheet \{[^}]*\}/.exec(text)?.[0] ?? '';
    expect(own).toContain('position: fixed');
    expect(own).not.toMatch(/max-height|padding-bottom/);
  });

  it('stands every sheet in one dialog: a scrim a finger moves nothing under, a sheet it scrolls', () => {
    const frame = line(sheetDialog.cssText);
    expect(frame).toMatch(/^ ?dialog \{[^}]*touch-action: none;[^}]*overscroll-behavior: contain;/);
    expect(frame).toMatch(/dialog \.fv-sheet \{[^}]*touch-action: pan-y;/);
  });

  it('spans a phone’s screen where the device asks for it (#304): its sides flush, a wide screen’s dialog at its size', () => {
    const frame = line(sheetDialog.cssText);
    expect(frame).toMatch(/dialog \.fv-sheet \{ max-width: 392px;/);
    expect(frame).toContain(
      `@media (max-width: 599px) { :host([${FULL_WIDTH}]:not([wide])) dialog .fv-sheet { max-width: none; } }`,
    );
  });

  it('says how wide this device opens a phone’s sheets as each one opens, read again every time', () => {
    const host = document.createElement('div');
    const dialog = { showModal: vi.fn() } as unknown as HTMLDialogElement;
    try {
      writeDevice({ sheets: 'full' });
      openSheet(host, dialog);
      expect(host.hasAttribute(FULL_WIDTH)).toBe(true);
      writeDevice({ sheets: 'standard' });
      openSheet(host, dialog);
      expect(host.hasAttribute(FULL_WIDTH)).toBe(false);
      expect(dialog.showModal).toHaveBeenCalledTimes(2);
    } finally {
      writeDevice({ sheets: 'standard' });
    }
  });

  it('is its colour whole, as before, unless the house makes the dialogs see-through, and then readable (#289)', () => {
    const rule = line(sheetInsets.cssText);
    // only where the browser blurs what lies behind and mixes colours: elsewhere the sheet stays solid
    expect(rule).toContain(
      '@supports ((backdrop-filter: none) or (-webkit-backdrop-filter: none)) and (color: color-mix(in srgb, red, red))',
    );
    // the opacity and the blur the look says on the page's root; said nothing, the colour whole and nothing blurred
    expect(rule).toContain(
      'background: color-mix(in srgb, var(--fluvy-card) var(--fv-dialog-glass, 100%), transparent);',
    );
    expect(rule).toContain('backdrop-filter: var(--fv-dialog-blur, none);');
    // while it is see-through, the quiet words towards the main ink as far as the sheet lets the page through, as a
    // see-through card's, from the colours the sheet stands in
    expect(rule).toMatch(
      /@container style\(--fv-dialog-glass\) \{ \.fv-sheet \{ --fv-sheet-quiet: clamp\(0%, var\(--fv-dialog-glass\) \* 2 - 100%, 100%\); --fv-sheet-secondary: var\(--fluvy-text-secondary\);/,
    );
    expect(rule).toMatch(
      /\.fv-sheet > \* \{ --fluvy-text-secondary: color-mix\( ?in srgb, var\(--fv-sheet-secondary\) var\(--fv-sheet-quiet\), var\(--fluvy-text\) ?\);/,
    );
  });

  it('fades its scrim by its colour and the sheet by itself: no dialog cuts a see-through sheet off from the page (#289)', () => {
    for (const text of [line(sheetDialog.cssText), line(customiseStyles.cssText)]) {
      const keyframes = new Map(
        [...text.matchAll(/@keyframes ([\w-]+) \{(.*?\}) ?\}/g)].map(([, name, body]) => [
          name!,
          body!,
        ]),
      );
      const dialogs = [...text.matchAll(/(?<![\w.-])dialog(?:\.[\w-]+)* \{([^}]*)\}/g)].map(
        ([, body]) => body!,
      );
      expect(dialogs.length).toBeGreaterThan(1);
      for (const body of dialogs)
        for (const [, name] of body.matchAll(/animation: ([\w-]+)/g)) {
          expect(keyframes.get(name!)).toContain('background-color: transparent');
          expect(keyframes.get(name!)).not.toContain('opacity');
        }
    }
  });

  it.each(SHEETS)('%s stands in it, with no dialog of its own', (_, sheet) => {
    const styles = sheetsOf(sheet.styles);
    expect(styles).toContain(sheetDialog);
    const own = line(
      styles
        .filter((one) => one !== sheetDialog)
        .map((one) => one.cssText)
        .join('\n'),
    );
    expect(own).not.toMatch(/(?:^|\}) ?dialog(?:::backdrop|\[open\])? \{/);
  });
});
