import { strings, type LovelaceConfigForm } from '@fluvy/core';
import { BADGE_BASE } from '../shared/base.js';
import {
  actionFields,
  appearanceSection,
  boolField,
  colourFields,
  editorLabels,
  entityField,
  fieldRow,
  nameIconFields,
  headFields,
  headSection,
  onlyWhen,
  readingFields,
  showsSection,
} from '../shared/form.js';
import { configKeys } from '../shared/config.js';
import type { EditorDefaults } from '../shared/rows-editor.js';
import type { TimerCardConfig } from './timer-card.js';

/** The timer card's editor: fetched by its `editor()` the first time the card is edited, never by a dashboard. */

const s = strings('timer');

/** The elapsed time is a reading with no scale to say: how it is drawn alone (#271). */
export const base = [...BADGE_BASE, 'reading_style'] as const;

export const keys = configKeys<TimerCardConfig>()(['show_gauge', 'show_actions']);

/** What the editor shows where the config says nothing: what the card does then. */
export const defaults: EditorDefaults = () => ({ show_gauge: true, show_actions: true });

export function getConfigForm(): LovelaceConfigForm {
  return {
    schema: [
      entityField(['timer']),
      nameIconFields(),
      headSection(headFields({ badge: true })),
      showsSection(fieldRow(boolField('show_gauge'), boolField('show_actions'))),
      appearanceSection(
        ...colourFields(),
        // the elapsed time's look, while it is drawn
        onlyWhen(({ show_gauge }) => show_gauge !== false, readingFields({ scale: false })),
      ),
      actionFields({ icon: true }),
    ],
    ...editorLabels(s, { show_gauge: 'elapsed' }, {}),
  };
}
