import { restIcon, strings, type HaFormSchemaItem, type LovelaceConfigForm } from '@fluvy/core';
import { HEAD_BASE, SLIDER_BASE, type BaseKey } from '../shared/base.js';
import { configKeys } from '../shared/config.js';
import {
  actionFields,
  appearanceSection,
  boolField,
  colourFields,
  editorLabels,
  editorLanguage,
  entityField,
  entityPictureField,
  fieldRow,
  nameIconFields,
  onlyWhen,
  selectField,
  headFields,
  headSection,
  showsSection,
  sliderFields,
  TEMPERATURE_BASE,
  textField,
  tintField,
} from '../shared/form.js';
import type { EditorDefaults } from '../shared/rows-editor.js';
import { restIconField } from '../tiles/tiles-editor.js';
import { CONTROLS, DOMAINS, VARIANTS, type SliderCardConfig } from './slider-card.js';

/** The Slider card's editor: fetched by its `editor()` the first time the card is edited, never by a dashboard. */

const s = strings('slider');

type Data = Readonly<Record<string, unknown>>;

/** The house's large tile: no head of the card's, no circle to show or hide. */
const tile = (data: Data): boolean => data['variant'] === 'tile';
/** The ends are a range's — a number's or a helper's, a player's volume — where a fan stops at its speeds. */
const ranged = (data: Data): boolean => !String(data['entity'] ?? '').startsWith('fan.');
/** A switch in the head, by the entity or another's: where the control may be one. */
const switches = ({ control }: Data): boolean =>
  !control || control === 'auto' || control === 'switch';

/** One of the ruler's own ends: any number, within the entity's range. */
const end = (name: string): HaFormSchemaItem => ({
  name,
  selector: { number: { mode: 'box', step: 'any' } },
});

export const base: readonly BaseKey[] = [
  ...HEAD_BASE,
  'show_entity_picture',
  ...SLIDER_BASE,
  ...TEMPERATURE_BASE,
];

export const keys = configKeys<SliderCardConfig>()([
  'variant',
  'control',
  'toggle_entity',
  'show_stepper',
  'live_update',
  'min',
  'max',
  'label',
  'tint',
  'rest_icon',
]);

/** What the editor shows where the config says nothing: what the card does then (a tile shows its colour when on). */
export const defaults: EditorDefaults = (config) => ({
  variant: 'full',
  show_entity_picture: false,
  control: 'auto',
  show_stepper: true,
  live_update: false,
  tint: tile(config) ? 'on' : 'off',
  rest_icon: restIcon(),
});

export function getConfigForm(): LovelaceConfigForm {
  return {
    schema: [
      entityField(DOMAINS),
      nameIconFields(),
      selectField('variant', VARIANTS),
      // its head (the tile has none of the card's) and what ends it
      headSection(
        onlyWhen((data) => !tile(data), headFields()),
        selectField('control', CONTROLS),
        onlyWhen(
          switches,
          entityField(
            ['switch', 'input_boolean', 'light', 'fan', 'media_player'],
            'toggle_entity',
            false,
          ),
        ),
      ),
      showsSection(
        fieldRow(
          // the − and + are the full card's
          onlyWhen(
            (data) => !data['variant'] || data['variant'] === 'full',
            boolField('show_stepper'),
          ),
          boolField('live_update'),
        ),
        onlyWhen(ranged, fieldRow(end('min'), end('max'))),
        textField('label'),
      ),
      // its entity's picture in its circle, where it has one (#341)
      appearanceSection(
        entityPictureField(),
        ...colourFields({ degrees: 'named' }),
        // the tile's icon at rest (#321)
        fieldRow(tintField(['off', 'on', 'always']), onlyWhen(tile, restIconField())),
        // the slider's style: the fill is the tile's
        ...sliderFields(tile),
      ),
      actionFields({ icon: true }),
    ],
    ...editorLabels(s, { control: 'editor.control', toggle_entity: 'editor.toggle_entity' }),
    computeHelper: (schema) =>
      schema.name === 'control'
        ? s(editorLanguage(), 'editor.control_helper')
        : schema.name === 'toggle_entity'
          ? s(editorLanguage(), 'editor.toggle_entity_helper')
          : undefined,
  };
}
