import {
  degree,
  entityName,
  listedName,
  resolveEntity,
  strings,
  type HomeAssistant,
} from '@fluvy/core';
import { icon } from '@fluvy/ui';
import { css, html, nothing, type TemplateResult } from 'lit';
import { iconOf } from '../shared/domain.js';
import type { TextRuler } from '../shared/fit.js';
import { giving, readoutName, readoutsRow, type ReadoutsRow } from '../shared/readouts.js';
import { askedParts } from '../shared/units.js';
import {
  listedReadouts,
  readoutsAsk,
  type RoomCardConfig,
  type RoomReading,
  type RoomReadout,
  type Stat,
} from './room-card.js';

/*
 * The Room card's readouts alone and the readouts a person lists (1.27, #292), in a chunk of their own: the strip
 * (`variant: readouts`), the room's name over it where asked (`show_name`), and what `readouts` says, in its order —
 * the room's own by their words, sensors with their own name, icon, unit and decimals. Fetched by the first room that
 * asks for any of it, which draws its first frame once it is here; a room that asks for none never pays for it.
 */

const s = strings('room');

/** The readouts a room gives of its own, by their words. */
export const READINGS: readonly string[] = ['temperature', 'humidity', 'lights', 'devices_on'];

/** What the strip reads of its room: the card hands it over. */
export interface StripHost {
  readonly hass: HomeAssistant | undefined;
  readonly config: RoomCardConfig | undefined;
  /** The room's name (a sensor's readout says what it says beyond it) and its glyph. */
  readonly name: string;
  readonly glyph: string;
  readonly ruler: TextRuler;
  /** The card's content width. */
  readonly width: number;
  /** Where the strip's sheet is worn. */
  readonly root: Node;
  /** One of the room's own readouts, undefined where it has none to give, and those it shows where it lists none. */
  readonly stat: (kind: RoomReading) => Stat | undefined;
  readonly stats: () => Stat[];
  /** The readouts' row as the card draws it under its photo. */
  readonly row: (stats: readonly Stat[], row: ReadoutsRow) => TemplateResult;
  /** The room's button, laid over the strip: its tap, hold and double tap; none where none can run. */
  readonly cover: () => TemplateResult | typeof nothing;
}

/** The strip's sheet: its name's line, and the words of a room with nothing to read. */
const SHEET = css`
  /* the readouts alone (#292): their row on the card's own surface, the card's 20 all round */
  .rm-strip > .am-area__stats {
    margin-top: 0;
  }
  /* the room's name over them where asked: its glyph in the accent, as its pill's, 8 before the name in the card's
     ink, which may end in an ellipsis; 12 over the readouts' labels */
  .rm-strip__name {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 20px;
    margin: 0 0 12px;
    font-size: 14px;
    font-weight: 600;
    line-height: 20px;
  }
  .rm-strip__name > svg {
    flex: none;
    width: 16px;
    height: 16px;
    color: var(--fluvy-accent);
  }
  .rm-strip__name > .fv-haicon {
    flex: none;
    --fv-haicon-box: 16px;
    color: var(--fluvy-accent);
  }
  .rm-strip__name > span {
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  /* a room with nothing to read: the words for it centred where the readouts would be, as tall */
  .rm-strip__none {
    display: flex;
    align-items: center;
    justify-content: center;
    margin: 0;
    line-height: 20px;
    text-align: center;
    text-wrap: balance;
  }
`;

/** The strip's sheet on the card's root, after its own, once. */
function wear(root: Node): void {
  const sheet = SHEET.styleSheet;
  if (root instanceof ShadowRoot && sheet && !root.adoptedStyleSheets.includes(sheet))
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
}

/**
 * One of the readouts a room's config lists: one of the room's own by its word (alone, or as `readout`), where the
 * room gives it (a room without lights says nothing of them); a sensor's figure in the unit and the decimals it asks
 * for, said as a tile's readout says it (`readoutName`: its own name, a power's word, "CO₂" for "Living room CO₂" on
 * the living room's card), with its own icon, else its entity's. What names neither a word of the room's nor an entity
 * is none.
 */
export function readoutOf(host: StripHost, entry: unknown): Stat | undefined {
  const { hass, config } = host;
  const own = (
    typeof entry !== 'string'
      ? entry
      : READINGS.includes(entry)
        ? { readout: entry }
        : { entity: entry }
  ) as Partial<RoomReadout> | null;
  if (own?.readout && READINGS.includes(own.readout)) return host.stat(own.readout);
  if (typeof own?.entity !== 'string' || !own.entity.includes('.')) return undefined;
  const view = resolveEntity(hass, own.entity);
  // its own name as configured, else the one its card asks for what says none (`names`), as a tile's readout is named
  const named = own.name ? entityName(hass, view, own.name) : '';
  return {
    label: readoutName(hass, view, named, listedName(hass, view, config?.names), host.name).label,
    glyph: iconOf(view, own.icon),
    ...giving(askedParts(hass, view, own), degree(hass)),
  };
}

/** The readouts the room's config lists, in its order (`readoutOf`): what the room cannot give is left out. */
export const listed = (host: StripHost): Stat[] =>
  (listedReadouts(host.config) ?? []).flatMap((entry) => readoutOf(host, entry) ?? []);

/**
 * Its name over the readouts (`show_name`): the room's glyph, which gives way first where the name and the glyph do
 * not both hold the line (none at all where the card shows no icon), then the name to its ellipsis, as a name may.
 */
function nameLine({ config, ruler, width, name, glyph }: StripHost): TemplateResult {
  const glyphed =
    config?.show_icon !== 'never' && ruler.width('rm-strip__name', name) + 24 <= width;
  return html`<p class="rm-strip__name">
    ${glyphed ? icon(glyph) : nothing}<span data-name>${name}</span>
  </p>`;
}

/**
 * The words of a room with nothing to read, where its readouts would be and as tall (`tall`): on two lines under
 * labels, one without, and none where they would not hold them.
 */
function noneLine({ hass, ruler, width }: StripHost, tall: number): TemplateResult {
  const none = s(hass, 'nothing');
  const holds = ruler.width('fv-empty rm-strip__none', none) <= width * (tall > 24 ? 1.8 : 1);
  return html`<p class="fv-empty rm-strip__none" style="height:${tall}px">
    ${holds ? none : nothing}
  </p>`;
}

/**
 * The readouts alone (`variant: readouts`): on the card's own surface, the room's name over them where asked, on one
 * row across the card. What does not hold gives way as under the photo — the labels to their icons, the figures to
 * the smaller size, then to their short form — and past that the last readouts leave: never a row of their own, never
 * a cut figure, the card as tall as its config says. The card is its room's button (its tap, hold and double tap), its
 * name read out where it is not drawn; a room with nothing to read says so where its readouts would be.
 */
export function drawn(host: StripHost): TemplateResult {
  const { config, ruler, width, name } = host;
  wear(host.root);
  const cover = host.cover();
  // one row whatever it holds: the labels as asked, never wrapped
  const ask = { labels: readoutsAsk(config).labels };
  let kept = listedReadouts(config) ? listed(host) : host.stats();
  let row = readoutsRow(ruler, width, kept, ask);
  while (row.columns < kept.length) {
    kept = kept.slice(0, -1);
    row = readoutsRow(ruler, width, kept, ask);
  }
  return html`<article
    class="fv-card am-card rm-strip ${cover === nothing ? '' : 'fv-tile--tap'}"
    data-card
  >
    ${
      config?.show_name
        ? nameLine(host)
        : cover === nothing
          ? html`<span class="fv-sr" data-measure="skip">${name}</span>`
          : nothing
    }
    ${kept.length ? host.row(kept, row) : noneLine(host, ask.labels === 'none' ? 24 : 44)} ${cover}
  </article>`;
}
