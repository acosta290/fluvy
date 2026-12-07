// @vitest-environment happy-dom
import type { HaFormSchemaItem } from '@fluvy/core';
import { describe, expect, it } from 'vitest';
import { MODES, modeDescription, modeName, type Mode } from './alarm-card.js';
import { getConfigForm, keys } from './alarm-editor.js';

/* The modes in the owner's words (`mode_names`, `mode_descriptions`): on their tiles before Fluvy's, and in the editor. */

const mode = (key: string): Mode => MODES.find((m) => m.key === key)!;
const EN = { language: 'en' };

describe('mode_names', () => {
  it('names a mode in the owner’s words, else in Fluvy’s', () => {
    const config = { mode_names: { disarm: 'Désarmé', arm_home: '  Partielle ', arm_away: '' } };
    expect(modeName(EN, config, mode('disarm'))).toBe('Désarmé');
    expect(modeName(EN, config, mode('arm_home'))).toBe('Partielle');
    expect(modeName(EN, config, mode('arm_away'))).toBe('Away');
    expect(modeName(EN, {}, mode('arm_night'))).toBe('Night');
    expect(modeName(EN, undefined, mode('disarm'))).toBe('Disarmed');
  });

  it('ignores a name that is not words', () => {
    const config = { mode_names: { disarm: 3 as unknown as string } };
    expect(modeName(EN, config, mode('disarm'))).toBe('Disarmed');
  });

  it('says what a mode covers in the owner’s words, none where they leave it empty', () => {
    const config = { mode_descriptions: { arm_home: ' Ground floor ', disarm: '' } };
    expect(modeDescription(EN, config, mode('arm_home'))).toBe('Ground floor');
    expect(modeDescription(EN, config, mode('disarm'))).toBe('');
    expect(modeDescription(EN, config, mode('arm_away'))).toBe('All zones');
    expect(modeDescription(EN, undefined, mode('disarm'))).toBe('Off');
  });

  it('is in the editor: a field for each mode, named by the mode', () => {
    expect(keys).toContain('mode_names');
    const form = getConfigForm();
    expect(keys).toContain('mode_descriptions');
    const find = (
      items: readonly HaFormSchemaItem[],
      name: string,
    ): HaFormSchemaItem | undefined => {
      for (const item of items) {
        if (item.name === name) return item;
        const inner = item.schema ? find(item.schema, name) : undefined;
        if (inner) return inner;
      }
      return undefined;
    };
    for (const name of ['mode_names', 'mode_descriptions'])
      expect(find(form.schema, name)?.schema?.map((field) => field.name)).toEqual(
        MODES.map((m) => m.key),
      );
    const label = (name: string) => form.computeLabel?.({ name } as HaFormSchemaItem, (k) => k);
    expect(label('arm_away')).toBe('Away');
    expect(label('mode_names')).toBe('Names of the modes');
    expect(label('mode_descriptions')).toBe('What the modes cover');
  });
});
