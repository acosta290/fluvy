import { FluvySliderCard } from '../../../../packages/cards/src/slider/slider-card.js';
import { FluvyTemplateCard } from '../../../../packages/cards/src/template/template-card.js';
import type { SheetSpec } from '../scenes.js';

// their chunks land after the page has drawn: the sheet defines the cards from their modules, as the template sheet does
if (!customElements.get('fluvy-template-card'))
  customElements.define('fluvy-template-card', FluvyTemplateCard);
if (!customElements.get('fluvy-slider-card'))
  customElements.define('fluvy-slider-card', FluvySliderCard);

/*
 * Pictures in an icon's place (#341): the family's faces on their person tiles where the card asks for them
 * (`show_entity_picture`, Home Assistant's Tile key), in the three sizes and a group of them; the dog's tracker; a
 * speaker's artwork on its Slider card and its row; the template card's own picture (Mushroom's `picture`) and an
 * address written as its icon, the issue's gas supplier's mark, drawn in the circle where it drew at its own size; and
 * a picture that will not load, its icon in its place. Light and dark are the page's (`&mode=dark`).
 */

const TILE = 'custom:fluvy-tile-card';
const TILES = 'custom:fluvy-tiles-card';
const TEMPLATE = 'custom:fluvy-template-card';

const svg = (body: string, size = 96): string =>
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}">${body}</svg>`,
  );

/** A face drawn as the family's phones' contact pictures are: head and shoulders on a ground of its own. */
const face = (ground: string, skin: string, hair: string, cloth: string, long: boolean): string =>
  svg(
    `<rect width="96" height="96" fill="${ground}"/>` +
      (long ? `<path d="M26 44c0-18 9-28 22-28s22 10 22 28v34H26z" fill="${hair}"/>` : '') +
      `<path d="M14 96c2-19 16-28 34-28s32 9 34 28z" fill="${cloth}"/>` +
      `<rect x="41" y="56" width="14" height="14" rx="6" fill="${skin}"/>` +
      `<ellipse cx="48" cy="43" rx="16" ry="18" fill="${skin}"/>` +
      `<path d="M31 41c0-13 7-20 17-20s17 7 17 20c-5-7-12-10-21-10-5 0-9 3-13 10z" fill="${hair}"/>`,
  );

const AMELIA = face('#cfd9c6', '#f0d2b6', '#4b3226', '#7f9a87', true);
const OLIVER = face('#c3d0dc', '#e6c09d', '#8a5a3c', '#3f5a78', false);
const GRACE = face('#e8d6c3', '#c99572', '#2c211c', '#b3654a', true);

/** Biscuit, the dog: a beagle's head on a warm ground. */
const BISCUIT = svg(
  '<rect width="96" height="96" fill="#ead8bd"/>' +
    '<path d="M24 34c-8 6-10 26-4 36 5 4 11 0 12-8l2-24z" fill="#6b4328"/>' +
    '<path d="M72 34c8 6 10 26 4 36-5 4-11 0-12-8l-2-24z" fill="#6b4328"/>' +
    '<path d="M30 40c0-14 8-22 18-22s18 8 18 22v18c0 14-8 24-18 24s-18-10-18-24z" fill="#c2884f"/>' +
    '<path d="M44 26h8v44h-8z" fill="#f4ecdf"/><path d="M38 62c0-6 4-9 10-9s10 3 10 9-4 14-10 14-10-8-10-14z" fill="#f4ecdf"/>' +
    '<ellipse cx="48" cy="60" rx="5" ry="3.5" fill="#2b1d16"/>' +
    '<circle cx="40" cy="45" r="3" fill="#2b1d16"/><circle cx="56" cy="45" r="3" fill="#2b1d16"/>',
);

/** The record playing in the kitchen: its sleeve. */
const SLEEVE = svg(
  '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d9784f"/>' +
    '<stop offset="1" stop-color="#5d3b6e"/></linearGradient></defs><rect width="96" height="96" fill="url(#g)"/>' +
    '<circle cx="48" cy="48" r="26" fill="none" stroke="#f6e7d8" stroke-width="3" opacity="0.8"/>' +
    '<circle cx="48" cy="48" r="9" fill="#f6e7d8" opacity="0.9"/>',
);

/** A picture that never arrives: the person is there, the picture is not. */
const BROKEN = 'data:image/png;base64,iVBORw0KAAAA';

/** The issue's gas supplier's mark, as an address its brand page serves: a flame on no ground. */
const FLAME = svg(
  '<path d="M50 8c6 14-4 20-4 30 0 6 4 10 9 10 7 0 10-8 8-16 10 8 15 20 15 31 0 17-13 27-29 27S20 80 20 63c0-14 9-23 17-31 2 8 6 11 9 11-6-12 0-26 4-35z" fill="#1f6fb5"/>' +
    '<path d="M48 54c4 6 9 9 9 16 0 6-4 10-9 10s-9-4-9-10c0-6 4-9 9-16z" fill="#7fb6e6"/>',
);

export const sheet: SheetSpec = {
  states: [
    [
      'person.pc_amelia',
      'home',
      { friendly_name: 'Amelia', entity_picture: AMELIA, source: 'device_tracker.pc_amelia' },
      2400,
    ],
    [
      'person.pc_oliver',
      'not_home',
      { friendly_name: 'Oliver', entity_picture: OLIVER, source: 'device_tracker.pc_oliver' },
      9300,
    ],
    ['person.pc_grace', 'Work', { friendly_name: 'Grace', entity_picture: GRACE }, 15_600],
    // a person who has set no picture: the glyph, as before
    ['person.pc_harry', 'home', { friendly_name: 'Harry' }, 5400],
    [
      'device_tracker.pc_biscuit',
      'home',
      { friendly_name: 'Biscuit', entity_picture: BISCUIT },
      1200,
    ],
    [
      'media_player.pc_kitchen',
      'playing',
      {
        friendly_name: 'Kitchen speaker',
        entity_picture: SLEEVE,
        media_title: 'Northern Lights',
        media_artist: 'The Wildwood',
        volume_level: 0.42,
        supported_features: 4 | 8 | 16384,
      },
      780,
    ],
    // a picture that will not load (a token that expired): its icon in its place
    ['person.pc_ellie', 'home', { friendly_name: 'Ellie', entity_picture: BROKEN }, 3000],
    ['sensor.pc_gas', '1284.6', { friendly_name: 'Gas meter', unit_of_measurement: 'm³' }],
  ],
  frames: [
    // the family, two a row on a phone, as the issue asks: their faces in their circles
    {
      title: 'Tiles · faces',
      cards: [
        {
          type: TILES,
          size: 'large',
          columns: 2,
          show_entity_picture: true,
          tiles: ['person.pc_amelia', 'person.pc_oliver', 'person.pc_grace', 'person.pc_harry'],
        },
      ],
    },
    // the three sizes of one tile, and the dog's
    {
      title: 'Compact and mini',
      heights: [152, 172, 211, 266],
      cards: [
        {
          type: TILE,
          entity: 'person.pc_amelia',
          size: 'compact',
          show_entity_picture: true,
          cols: 6,
        },
        {
          type: TILE,
          entity: 'device_tracker.pc_biscuit',
          size: 'compact',
          show_entity_picture: true,
          cols: 6,
        },
        {
          type: TILES,
          size: 'mini',
          columns: 3,
          show_entity_picture: true,
          tiles: ['person.pc_amelia', 'person.pc_oliver', 'device_tracker.pc_biscuit'],
        },
      ],
    },
    // the speaker's sleeve on its Slider card and its row; the people's faces down an Entities card
    {
      title: 'Slider and rows',
      cards: [
        {
          type: 'custom:fluvy-slider-card',
          entity: 'media_player.pc_kitchen',
          show_entity_picture: true,
        },
        {
          type: 'custom:fluvy-entities-card',
          title: 'Who is home',
          icon: 'mdi:home-account',
          show_entity_picture: true,
          rows: [
            'person.pc_amelia',
            'person.pc_oliver',
            'person.pc_grace',
            'person.pc_harry',
            'media_player.pc_kitchen',
          ],
        },
      ],
    },
    // the issue's gas supplier: its mark as the template card's picture (Mushroom's), and as an address written as
    // the icon, where it drew at its own size
    {
      title: 'Template · picture',
      heights: [152, 172, 211, 266],
      cards: [
        {
          type: TEMPLATE,
          entity: 'sensor.pc_gas',
          name: 'Gas',
          picture: FLAME,
          cols: 6,
        },
        { type: TEMPLATE, name: 'Gas supplier', icon: FLAME, secondary: 'Fixed tariff', cols: 6 },
        {
          type: TEMPLATE,
          entity: 'person.pc_amelia',
          variant: 'card',
          icon_type: 'entity-picture',
          secondary: "{{ 'At home' if is_state(entity, 'home') else 'Away' }}",
        },
      ],
    },
    // Ellie's picture will not load: her glyph in its place
    {
      title: 'A picture that will not load',
      cards: [
        {
          type: TILE,
          entity: 'person.pc_ellie',
          size: 'compact',
          show_entity_picture: true,
          cols: 6,
        },
        {
          type: TILE,
          entity: 'person.pc_ellie',
          size: 'compact',
          icon: 'mdi:human-greeting',
          show_entity_picture: true,
          cols: 6,
        },
      ],
    },
  ],
};
