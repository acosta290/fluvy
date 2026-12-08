// @vitest-environment happy-dom
import {
  HOUSE_DEFAULTS,
  setCardDefaults,
  type HaFormSchemaItem,
  type HomeAssistant,
} from '@fluvy/core';
import { describe, expect, it, vi } from 'vitest';
import {
  accentField,
  appearanceSection,
  boolField,
  byName,
  cardSurfaceFields,
  colourFields,
  editorLabels,
  fieldRow,
  formLabels,
  headSection,
  holdsDevice,
  namesField,
  offersHeight,
  onlyWhen,
  pickFields,
  sectionField,
  selectField,
  sheetDialDefault,
  sheetDialField,
  showsSection,
  textField,
  toneField,
  visibleFields,
} from './form.js';

const label = (form: ReturnType<typeof formLabels>, name: string): string | undefined =>
  form.computeLabel?.({ name } as HaFormSchemaItem, (key) => key);
/** A form as names, a row or a section as the list of its own. */
const shape = (form: readonly HaFormSchemaItem[]): unknown[] =>
  form.map((item) => (item.schema ? shape(item.schema) : item.name));
/** A field of a card's colours, by its name, through their rows. */
const colour = (name: string): HaFormSchemaItem | undefined =>
  colourFields()
    .flatMap((item) => item.schema ?? [item])
    .find((field) => field.name === name);

describe('editor labels', () => {
  it('name the shared fields without a card listing them', () => {
    document.documentElement.lang = 'en';
    expect(label(formLabels(), 'title')).toBe('Title');
    expect(label(formLabels(), 'entities')).toBe('Entities');
    expect(label(formLabels(), 'mystery')).toBeUndefined();
  });
  it('let a card give a shared field another word, and its own fields its own', () => {
    document.documentElement.lang = 'en';
    expect(label(formLabels({ title: 'editor.tabs' }), 'title')).toBe('Tabs');
    const own = editorLabels((_hass, key: 'mine') => `own:${key}`, { field: 'mine' });
    expect(label(own, 'field')).toBe('own:mine');
    expect(label(own, 'icon')).toBe('Icon');
  });
});

describe('the choices of a select', () => {
  const labels = (item: HaFormSchemaItem): string[] =>
    ((item.selector as { select: { options: { label: string }[] } }).select.options ?? []).map(
      (option) => option.label,
    );
  it('are said in the editor’s language, from the catalogue', () => {
    document.documentElement.lang = 'es';
    expect(labels(selectField('variant', ['full', 'compact']))).toEqual(['Completa', 'Compacta']);
    expect(labels(toneField())).toContain('Ventilador');
    document.documentElement.lang = 'en';
    expect(labels(selectField('forecast', ['both', 'none']))).toEqual(['Daily and hourly', 'None']);
    expect(labels(toneField())[0]).toBe('Accent');
  });
});

describe('a select that takes a value of its own', () => {
  const select = (item: HaFormSchemaItem): Record<string, unknown> =>
    (item.selector as { select: Record<string, unknown> }).select;
  it('offers it only when asked (a keyword, an attribute or a template in the second line)', () => {
    expect(select(selectField('variant', ['full', 'compact']))['custom_value']).toBeUndefined();
    expect(
      select(selectField('secondary', ['area', 'none'], { custom: true }))['custom_value'],
    ).toBe(true);
  });
});

describe('a colour field', () => {
  const picker = (item: HaFormSchemaItem): Record<string, unknown> =>
    (item.selector as { ui_color: Record<string, unknown> }).ui_color;
  it('says the palette’s accent for a card’s colour, none for a surface until one is chosen (#40)', () => {
    expect(picker(accentField())).toMatchObject({ default_color: 'primary', include_none: false });
    const surface = colourFields()[1]!;
    expect(surface.name).toBe('card_color');
    expect(picker(surface)).toMatchObject({ default_color: 'none', include_none: true });
  });
  it('offers the card’s opacity beside its surface colour, a percentage on the slider in 5 % steps (1.15)', () => {
    const [, surface, opacity] = colourFields();
    expect(surface!.name).toBe('card_color');
    expect(opacity).toMatchObject({
      name: 'card_opacity',
      helper: 'editor.card_opacity_helper',
      selector: {
        number: { min: 0, max: 100, step: 5, mode: 'slider', unit_of_measurement: '%' },
      },
    });
    document.documentElement.lang = 'en';
    expect(label(formLabels(), 'card_opacity')).toBe('Card opacity');
  });

  it('offers the card’s border under its opacity, a switch, the house’s until chosen (1.19, #171)', () => {
    const [, , opacity] = colourFields();
    expect(opacity!.name).toBe('card_opacity');
    expect(colour('card_border')).toEqual({
      name: 'card_border',
      selector: { boolean: {} },
      helper: 'editor.card_border_helper',
    });
    document.documentElement.lang = 'en';
    expect(label(formLabels(), 'card_border')).toBe('Card border');
    // the opacity, the border, the blur, the height and the colours as named always together, wherever a card offers
    // its surface: the switches in pairs, the border beside the blur, the height beside the colours as named (1.27)
    expect(shape(cardSurfaceFields())).toEqual([
      'card_opacity',
      ['card_border', 'card_blur'],
      ['stretch', 'exact_colors'],
    ]);
    // the border on its own line while the card is opaque, with no blur to stand beside
    expect(shape(visibleFields(cardSurfaceFields(), { card_opacity: 100 }))).toEqual([
      'card_opacity',
      'card_border',
      ['stretch', 'exact_colors'],
    ]);
    expect(shape(visibleFields(cardSurfaceFields(), { card_opacity: 60 }))).toEqual([
      'card_opacity',
      ['card_border', 'card_blur'],
      ['stretch', 'exact_colors'],
    ]);
  });

  it('offers its height under the blur, its own or as tall as its row, the house’s until chosen (#276)', () => {
    document.documentElement.lang = 'en';
    expect(colour('stretch')).toEqual({
      name: 'stretch',
      selector: {
        select: {
          mode: 'dropdown',
          options: [
            { value: 'false', label: 'Its own' },
            { value: 'true', label: 'As tall as its row' },
          ],
        },
      },
      helper: 'editor.height_helper',
    });
    expect(label(formLabels(), 'stretch')).toBe('Height');
    expect(offersHeight(colourFields())).toBe(true);
    expect(offersHeight([appearanceSection(...cardSurfaceFields())])).toBe(true);
    expect(offersHeight([boolField('stretch')])).toBe(false);
  });

  it('offers the colours as named under the blur, a switch, the house’s until chosen (#250)', () => {
    expect(colour('exact_colors')).toEqual({
      name: 'exact_colors',
      selector: { boolean: {} },
      helper: 'editor.exact_colors_helper',
    });
    document.documentElement.lang = 'en';
    expect(label(formLabels(), 'exact_colors')).toBe('Exact colours');
  });

  it('offers the blur of what shows through under its border, a switch, only while the card is see-through (#213)', () => {
    const blur = colour('card_blur');
    expect(blur).toMatchObject({
      name: 'card_blur',
      selector: { boolean: {} },
      helper: 'editor.card_blur_helper',
    });
    document.documentElement.lang = 'en';
    expect(label(formLabels(), 'card_blur')).toBe('Blur what shows through');
    // by its own opacity, else the house's (what the editor's defaults show it)
    const shown = (data: Record<string, unknown>): boolean =>
      visibleFields([blur!], data).length === 1;
    expect(shown({ card_opacity: 100 })).toBe(false);
    expect(shown({ card_opacity: 95 })).toBe(true);
    expect(shown({ card_opacity: 0 })).toBe(true);
    expect(shown({})).toBe(false);
    setCardDefaults({ ...HOUSE_DEFAULTS.cards, opacity: 70 });
    expect(shown({})).toBe(true);
    expect(shown({ card_opacity: 100 })).toBe(false);
    setCardDefaults(HOUSE_DEFAULTS.cards);
  });

  it('offers how the card looks out of reach after its opacity, dashed or as when off, the house’s until chosen (#126)', () => {
    const look = colourFields().at(-1);
    expect(look).toMatchObject({
      name: 'unavailable',
      helper: 'editor.unavailable_helper',
      selector: { select: { mode: 'dropdown' } },
    });
    document.documentElement.lang = 'en';
    expect(
      (look!.selector as { select: { options: { value: string; label: string }[] } }).select
        .options,
    ).toEqual([
      { value: 'dashed', label: 'Dashed' },
      { value: 'quiet', label: 'As when off' },
    ]);
    expect(label(formLabels(), 'unavailable')).toBe('When unavailable');
    // a card that shows no entity has nothing out of reach
    expect(colourFields({ unavailable: false }).map((field) => field.name)).not.toContain(
      'unavailable',
    );
  });

  it('shows none chosen for an item’s colour, and says under it what the item wears then', () => {
    // the picker would call the card's colour "Primary": no default of its own, the word under the field instead
    const bulb = accentField('color', { item: 'bulb' });
    expect(picker(bulb)['default_color']).toBeUndefined();
    expect(bulb.helper).toBe('editor.item_color_helper');
    const card = accentField('color', { item: 'card' });
    expect(picker(card)['default_color']).toBeUndefined();
    expect(card.helper).toBe('editor.item_color_card_helper');
    const own = accentField('color', { item: 'own' });
    expect(picker(own)['default_color']).toBeUndefined();
    expect(own.helper).toBe('editor.item_color_own_helper');
    expect(accentField().helper).toBeUndefined();
  });
});

describe('a form that shows only what can act', () => {
  const full = ({ variant }: Readonly<Record<string, unknown>>): boolean => variant !== 'compact';
  const schema: HaFormSchemaItem[] = [
    selectField('variant', ['full', 'compact']),
    fieldRow(textField('title'), onlyWhen(full, textField('subtitle'))),
    onlyWhen(full, fieldRow(boolField('show_rows'), boolField('show_icon'))),
    boolField('live_update'),
  ];
  /** Whether anything in a form is a function. */
  const callable = (form: readonly HaFormSchemaItem[]): boolean =>
    form.some(
      (item) =>
        Object.values(item).some((value) => typeof value === 'function') ||
        callable(item.schema ?? []),
    );

  it('keeps every field and row while each can act', () => {
    expect(shape(visibleFields(schema, { variant: 'full' }))).toEqual([
      'variant',
      ['title', 'subtitle'],
      ['show_rows', 'show_icon'],
      'live_update',
    ]);
  });

  it('drops a field or a whole row that cannot, and a row that loses one field keeps the other on its own line', () => {
    expect(shape(visibleFields(schema, { variant: 'compact' }))).toEqual([
      'variant',
      'title',
      'live_update',
    ]);
  });

  it('hands Home Assistant’s form no function: every `when` stays behind', () => {
    expect(callable(schema)).toBe(true);
    expect(callable(visibleFields(schema, { variant: 'full' }))).toBe(false);
    expect(callable(visibleFields(schema, { variant: 'compact' }))).toBe(false);
    // the fields themselves are the card's, whole
    expect(visibleFields(schema, {})[0]).toBe(schema[0]);
    expect(visibleFields(schema, {})[1]?.schema?.[1]).toEqual(textField('subtitle'));
  });

  it('asks with what the form holds and the house', () => {
    const when = vi.fn(() => true);
    const hass = { language: 'en' } as HomeAssistant;
    const data = { variant: 'full' };
    visibleFields([onlyWhen(when, textField('title'))], data, hass);
    expect(when).toHaveBeenCalledWith(data, hass);
  });

  it('keeps a field’s own condition beside the one it is shown under', () => {
    const blur = onlyWhen(
      full,
      onlyWhen(({ card_opacity }) => card_opacity !== 100, boolField('blur')),
    );
    const shown = (data: Readonly<Record<string, unknown>>): boolean =>
      visibleFields([blur], data).length === 1;
    expect(shown({ variant: 'full', card_opacity: 50 })).toBe(true);
    expect(shown({ variant: 'compact', card_opacity: 50 })).toBe(false);
    expect(shown({ variant: 'full', card_opacity: 100 })).toBe(false);
  });

  it('picks by any test of the item, a row and a field alike; by name, every row is opened', () => {
    const title = { name: 'title', selector: { text: {} } };
    const rows: HaFormSchemaItem[] = [fieldRow(title, textField('subtitle')), textField('icon')];
    expect(shape(pickFields(rows, (item) => !item.schema))).toEqual(['icon']);
    expect(
      shape(
        pickFields(
          rows,
          byName((name) => name !== 'subtitle'),
        ),
      ),
    ).toEqual(['title', 'icon']);
    expect(
      pickFields(
        rows,
        byName((name) => name !== 'subtitle'),
      )[0],
    ).toBe(title);
    expect(
      pickFields(
        rows,
        byName(() => true),
      )[0],
    ).toBe(rows[0]);
  });

  it('titles the sections every card’s editor shares in the editors’ words, folded until opened (1.27)', () => {
    document.documentElement.lang = 'en';
    const icon = boolField('show_icon');
    expect(headSection(icon)).toEqual({
      type: 'expandable',
      name: '',
      title: 'Head',
      flatten: true,
      schema: [icon],
    });
    expect(showsSection(icon).title).toBe('What it shows');
    expect(appearanceSection(...colourFields()).schema).toEqual(colourFields());
    expect(appearanceSection(...colourFields()).title).toBe('Appearance');
    document.documentElement.lang = 'de';
    expect(showsSection(icon).title).toBe('Anzeige');
    document.documentElement.lang = 'en';
  });

  it('a section whose row is down to one field keeps its title over what it has left, though it holds as many items as before', () => {
    const group = sectionField('editor.section_show', [
      fieldRow(textField('title'), textField('subtitle')),
      textField('icon'),
    ]);
    const [picked, ...rest] = pickFields(
      [group],
      byName((name) => name !== 'subtitle'),
    );
    expect(rest).toEqual([]);
    expect(picked).toMatchObject({ type: 'expandable', title: group.title, flatten: true });
    expect(shape(picked?.schema ?? [])).toEqual(['title', 'icon']);
  });

  it('keeps a section over the fields it has left wherever one cannot act, and draws none left with nothing (#269)', () => {
    document.documentElement.lang = 'en';
    const sections: HaFormSchemaItem[] = [
      selectField('variant', ['full', 'compact']),
      sectionField('editor.section_show', [
        boolField('show_hero'),
        onlyWhen(full, boolField('show_rows')),
      ]),
      sectionField('appliance.section_plug', [onlyWhen(full, boolField('show_icon'))]),
      boolField('live_update'),
    ];
    // a section that loses a field keeps the other under its title: never spilled into the form around it
    const compact = visibleFields(sections, { variant: 'compact' });
    expect(shape(compact)).toEqual(['variant', ['show_hero'], 'live_update']);
    expect(compact[1]).toMatchObject({ type: 'expandable', title: 'What it shows' });
    expect(shape(visibleFields(sections, { variant: 'full' }))).toEqual([
      'variant',
      ['show_hero', 'show_rows'],
      ['show_icon'],
      'live_update',
    ]);
    // the optional actions keep theirs behind "Add interaction" alike
    const optional: HaFormSchemaItem = {
      type: 'optional_actions',
      name: '',
      flatten: true,
      schema: [textField('double_tap_action'), onlyWhen(full, textField('icon_tap_action'))],
    };
    expect(visibleFields([optional], { variant: 'compact' })).toEqual([
      { ...optional, schema: [textField('double_tap_action')] },
    ]);
  });

  it('a group that holds its fields under a key of its own keeps those it has left under it', () => {
    const held: HaFormSchemaItem = {
      type: 'expandable',
      name: 'map',
      schema: [fieldRow(textField('image'), textField('topic')), textField('rooms')],
    };
    const [picked, ...rest] = pickFields(
      [held],
      byName((name) => name !== 'topic'),
    );
    expect(rest).toEqual([]);
    expect(picked).toMatchObject({ type: 'expandable', name: 'map' });
    expect(shape(picked?.schema ?? [])).toEqual(['image', 'rooms']);
  });
});

describe('whether a card’s details sheet keeps its dial (#258)', () => {
  const shown = (data: Readonly<Record<string, unknown>>, sets?: () => boolean): boolean =>
    visibleFields([sheetDialField(sets)], data).length === 1;
  const blind = { entity: 'cover.blind' };

  it('is a switch with its word, the house’s until chosen: every kind’s where no look says', () => {
    const field = sheetDialField();
    expect(field.selector).toEqual({ boolean: {} });
    expect(field.helper).toBe('editor.sheet_dial_helper');
    document.documentElement.lang = 'en';
    expect(label(formLabels(), 'sheet_dial')).toBe('Dial in the details sheet');
    for (const kind of ['light', 'climate', 'cover', 'media', 'fan'] as const)
      expect(sheetDialDefault(kind)).toBe(true);
  });

  it('shows while the card opens its own entity’s sheet: its tap and its hold do where none is chosen', () => {
    expect(shown(blind)).toBe(true);
    // a tap that toggles leaves the hold, which still opens the details
    expect(shown({ ...blind, tap_action: { action: 'toggle' } })).toBe(true);
    expect(
      shown({ ...blind, tap_action: { action: 'toggle' }, hold_action: { action: 'none' } }),
    ).toBe(false);
    // a double tap, or the circle's, opens them too
    expect(
      shown({
        ...blind,
        tap_action: { action: 'none' },
        hold_action: { action: 'none' },
        icon_tap_action: { action: 'more-info' },
      }),
    ).toBe(true);
  });

  it('hides where no action of the card opens that sheet, or the action says the dial itself', () => {
    const only = (action: Record<string, unknown>) => ({
      ...blind,
      tap_action: { action: 'more-info', ...action },
      hold_action: { action: 'none' },
    });
    expect(shown(only({}))).toBe(true);
    // another entity's details, Home Assistant's dialog, and an action that says its own dial
    expect(shown(only({ entity: 'light.desk' }))).toBe(false);
    expect(shown(only({ details: 'home-assistant' }))).toBe(false);
    expect(shown(only({ dial: false }))).toBe(false);
    expect(shown(only({ details: 'fluvy' }))).toBe(true);
  });

  it('hides where the sheet has no dial to keep: the card says what its entity sets', () => {
    expect(shown(blind, () => false)).toBe(false);
    expect(shown(blind, () => true)).toBe(true);
  });
});

describe('fieldRow', () => {
  const text = { name: 'a', selector: { text: {} } };
  const entity = { name: 'b', selector: { entity: {} } };
  const statistic = { name: 'c', selector: { statistic: {} } };

  it('stacks a picker whose label stands above its box beside a field whose label is inside its own (#150)', () => {
    expect(fieldRow(entity, text).column_min_width).toBe('100%');
    expect(fieldRow(text, statistic).column_min_width).toBe('100%');
  });

  it('keeps side by side the fields whose boxes line up', () => {
    expect(fieldRow(text, text)).not.toHaveProperty('column_min_width');
    expect(fieldRow(entity, statistic)).not.toHaveProperty('column_min_width');
  });

  it('stands a switch on a line of its own, at the end of its own label’s row, never beside another field (#313)', () => {
    const shown = boolField('show_next');
    expect(fieldRow(shown, boolField('show_timeline')).column_min_width).toBe('100%');
    expect(fieldRow(text, shown).column_min_width).toBe('100%');
    // shown only when it can act, it is still a switch
    expect(
      fieldRow(
        text,
        onlyWhen(() => true, shown),
      ).column_min_width,
    ).toBe('100%');
  });
});

describe('the names of a list (#200)', () => {
  const hass = {
    language: 'en',
    states: {
      'camera.garden': { entity_id: 'camera.garden', state: 'idle', attributes: {} },
    },
    entities: {
      'binary_sensor.hall_motion': { entity_id: 'binary_sensor.hall_motion', device_id: 'd1' },
      'camera.garden': { entity_id: 'camera.garden', device_id: 'd2', area_id: 'garden' },
      'input_boolean.guests': { entity_id: 'input_boolean.guests' },
    },
    devices: { d1: { id: 'd1' }, d2: { id: 'd2' } },
    areas: { garden: { area_id: 'garden', name: 'Garden' } },
  } as unknown as HomeAssistant;
  const form = [onlyWhen(holdsDevice('rows', 'entities', 'camera'), namesField())];
  const shown = (
    data: Readonly<Record<string, unknown>>,
    house: HomeAssistant | undefined = hass,
  ) => visibleFields(form, data, house).map((item) => item.name);

  it('offers how its items are named while one of them is a device’s, the list under either key', () => {
    expect(
      shown({ rows: ['input_boolean.guests', { entity: 'binary_sensor.hall_motion' }] }),
    ).toEqual(['names']);
    expect(shown({ entities: ['binary_sensor.hall_motion'] })).toEqual(['names']);
    // the full name, an entity's own and its device's, in a dropdown
    expect(namesField().selector).toMatchObject({
      select: {
        mode: 'dropdown',
        options: [{ value: 'full' }, { value: 'entity' }, { value: 'device' }],
      },
    });
  });

  it('hides it where every item has one name, its own (a helper), and where the list is empty', () => {
    expect(shown({ rows: ['input_boolean.guests'] })).toEqual([]);
    expect(shown({})).toEqual([]);
  });

  it('reads an area’s entities of the card’s kind while the list names none, and shows it without a house', () => {
    expect(shown({ area: 'garden' })).toEqual(['names']);
    expect(shown({ rows: ['binary_sensor.hall_motion'] }, undefined)).toEqual(['names']);
  });
});
