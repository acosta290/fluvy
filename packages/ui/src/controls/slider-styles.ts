import { html, nothing, svg, type TemplateResult } from 'lit';
import { sliderStylesCss } from '../styles/slider-styles.js';

/*
 * The styles a slider is drawn in besides the ruler (1.18, #144): the bar (Home Assistant's idea in the ruler's
 * slot), the liquid (the bar's slot, the fill water with two slow waves at its edge) and a tile's fill (the whole tile
 * is the slider). Each is drawn by the ruler itself in its own band (`look`), with the ruler's gestures but the fine
 * scale. And a reading's bar (1.27, #271): what a ruler nobody can move draws where it is asked for the bar. A module
 * of its own, fetched by the first ruler asked for one (`fetchSliderStyles`), so a house of rulers never pays for it.
 */

/** The sheet every ruler drawn in one of the styles adopts beside its own. */
export const sliderStylesSheet = new CSSStyleSheet();
sliderStylesSheet.replaceSync(sliderStylesCss);

/** A bar's handle along the band's thickness, whatever the band: the same pill on a tile as on a card. */
const HANDLE = 20;
/** The handle under a finger standing still on it (hold to slide, #166). */
const HANDLE_HELD = 28;
/** A reading's bar across its band: 8, in the middle of the 16 a card gives it, or of the ruler's 44 (a timer's). */
const READING = 8;
/** A fill's handle stands this far inside the level's end (its 4 and the 8 before the end), never nearer the start than 4. */
const FILL_HANDLE = 12;

/** What a style is drawn from: the band, the level as the ruler shows it, and the state the ruler is in. */
export interface StyleDrawing {
  /** The scale's length and the thickness drawn (the band's, or its `face`), in CSS px. */
  readonly len: number;
  readonly band: number;
  /** The ruler is a read-only marker: a bar asked of it is a reading's (`drawReading`). */
  readonly marker: boolean;
  readonly vertical: boolean;
  /** Where the level stands, 0..1 of the length (the ruler's `shown`: the finger's while it drags). */
  readonly fraction: number;
  /** A tinted scale (`warm-cool`, `hue`): the gradient is the track itself and nothing fills it. */
  readonly tint: string;
  /** The colour under the level on a tinted scale (the knob's dot): what a liquid's water takes. */
  readonly dot: string;
  /** No level shown: the device is off and no finger moves it. */
  readonly inactive: boolean;
  readonly disabled: boolean;
  readonly dragging: boolean;
  /** Hold to slide (#166): how long a finger standing still waits to arm the slider (its cue drawn); 0: none. */
  readonly wait: number;
  /** The press waited: from its wait to its release (a liquid shows the bar's handle all that while). */
  readonly held: boolean;
}

const state = (o: StyleDrawing): string =>
  `${o.vertical ? ' sb-bar--vertical' : ''}${o.disabled ? ' is-disabled' : ''}`;

/**
 * A bar's handle: a 4-wide pill of the card's colour, `size` across the band, 8 inside the level's end and never
 * nearer the ends than 8 (`onLevel`: at the level itself, as on a tinted bar's gradient). It follows the level, so the
 * measurer reads it as a value.
 */
function handle(o: StyleDrawing, size: number, onLevel: boolean): TemplateResult {
  const x = Math.round(o.fraction * o.len);
  const along = Math.min(Math.max(onLevel ? x - 2 : x - 8 - 4, 8), o.len - 8 - 4);
  const across = (o.band - size) / 2;
  return html`<span
    class="sb-bar__handle"
    data-measure="value"
    style=${
      o.vertical
        ? `left:${across}px;top:${o.len - 4 - along}px;width:${size}px;height:4px`
        : `left:${along}px;top:${across}px;width:4px;height:${size}px`
    }
  ></span>`;
}

/**
 * The bar: the track the inset ground, the fill the tone's ink to the level, the handle a 4 × 20 pill of the card's
 * colour 8 inside the fill's end (on a tinted bar, at the level itself, on the gradient), grown to 28 under a finger
 * standing still on it (hold to slide). Vertical, lit from the foot. Asleep, the track alone. The fill follows the
 * level, so the measurer reads it as a value.
 */
export function drawBar(o: StyleDrawing): TemplateResult {
  if (o.marker) return drawReading(o);
  const x = Math.round(o.fraction * o.len);
  const fill =
    o.tint || o.inactive
      ? nothing
      : html`<span
          class="sb-bar__fill"
          data-measure="value"
          style=${o.vertical ? `height:${x}px` : `width:${x}px`}
        ></span>`;
  return html`<span
    class="sb-bar${o.tint ? ` sb-bar--${o.tint}` : ''}${state(o)}"
    style="height:${o.vertical ? o.len : o.band}px"
    >${fill}${o.inactive ? nothing : handle(o, o.wait ? HANDLE_HELD : HANDLE, !!o.tint)}</span
  >`;
}

/**
 * A reading's bar (1.27, #271: a battery's level, a tank's, a timer's elapsed time on a ruler nobody can move): a
 * track 8 thick with round ends in the middle of its band, the inset ground, filled from its start to the reading in
 * the tone's ink. No ticks, no handle, no bubble: nothing a finger would reach for. Vertical, filled from the foot.
 * Without a reading, the track alone. The fill follows the level, so the measurer reads it as a value.
 */
function drawReading(o: StyleDrawing): TemplateResult {
  const x = Math.round(o.fraction * o.len);
  const at = (o.band - READING) / 2;
  return html`<span
    class="sb-read${state(o)}"
    style=${o.vertical ? `left:${at}px;width:${READING}px` : `top:${at}px;height:${READING}px`}
    >${
      o.inactive
        ? nothing
        : html`<span
            class="sb-read__fill"
            data-measure="value"
            style=${o.vertical ? `height:${x}px` : `width:${x}px`}
          ></span>`
    }</span
  >`;
}

/** The water's edge: a sine along the band's thickness, two wavelengths longer than it so it can travel one. */
function edge(o: StyleDrawing, amplitude: number, wavelength: number, phase: number): string {
  const span = o.band + wavelength * 2;
  let d = '';
  for (let t = -wavelength; t <= span; t += 2) {
    const s = Math.sin(((t + phase) / wavelength) * Math.PI * 2) * amplitude;
    d += `${d ? 'L' : 'M'}${o.vertical ? `${t} ${(-s).toFixed(1)}` : `${s.toFixed(1)} ${t}`}`;
  }
  return d;
}

/**
 * The liquid: the bar's slot, the fill water — two waves at its edge (amplitudes 3 and 2.5, wavelengths 26 and 20),
 * translucent over the ground, each travelling one wavelength along the edge and repeating (the sheet's 9 s and 14 s;
 * at rest on its first frame without motion). A tinted liquid's water takes the colour under its edge. Asleep, the
 * ground alone. The level is the group's; the path inside it travels. Under a finger that stood still on it (hold to
 * slide), the bar's handle surfaces at the level and stays till the finger lifts.
 */
export function drawLiquid(o: StyleDrawing): TemplateResult {
  const w = o.vertical ? o.band : o.len;
  const h = o.vertical ? o.len : o.band;
  const level = o.vertical ? Math.round((1 - o.fraction) * h) : Math.round(o.fraction * w);
  const layer = (amplitude: number, wavelength: number, phase: number, cls: string) =>
    o.vertical
      ? svg`<g style="transform:translate(0px,${level}px)"><path class="${cls} lq-x${wavelength}" d="${edge(o, amplitude, wavelength, phase)} L${w + wavelength} ${h + 40} L${-wavelength} ${h + 40} Z" /></g>`
      : svg`<g style="transform:translate(${level}px,0px)"><path class="${cls} lq-y${wavelength}" d="${edge(o, amplitude, wavelength, phase)} L${-w - 40} ${h + wavelength} L${-w - 40} ${-wavelength} Z" /></g>`;
  return html`<span
    class="sb-liq${o.disabled ? ' is-disabled' : ''}"
    style="height:${h}px${o.tint ? `;--tone-ink:${o.dot}` : ''}"
  >
    <svg width=${w} height=${h} viewBox="0 0 ${w} ${h}" aria-hidden="true">
      ${o.inactive ? nothing : [layer(3, 26, 0, 'lq-b'), layer(2.5, 20, 7, 'lq-a')]}
    </svg>
    ${o.held && !o.inactive ? handle(o, HANDLE, false) : nothing}
  </span>`;
}

/**
 * A tile's fill: the level from the tile's start, its end round at the tile's own corners (the sheet), under the
 * tile's words (tiles.css); and its handle, a 4 × 32 pill 8 inside the end that the sheet shows only under a finger —
 * as it moves, and over the wait of one standing still (hold to slide), growing from its middle. Asleep, nothing: the
 * tile is its plain self.
 */
export function drawFill(o: StyleDrawing): TemplateResult | typeof nothing {
  if (o.inactive) return nothing;
  const x = Math.round(o.fraction * o.len);
  return html`<span class="sb-fill" data-measure="value" style="width:${x}px"></span
    ><span
      class="sb-fill__handle${o.wait ? ' is-waiting' : ''}"
      data-measure="value"
      style="translate:${Math.max(x - FILL_HANDLE, 4)}px 0${o.wait ? `;--fv-wait:${o.wait}ms` : ''}"
    ></span>`;
}
