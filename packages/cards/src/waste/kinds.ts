import { addGlyphs } from '@fluvy/ui';
import { says, type Rules } from '../shared/words.js';

/*
 * The kinds of waste a house sorts (#282), told by the words a type is named with, in the languages Fluvy speaks: what
 * a type with no icon and no colour of its own is drawn as, so a card of three sensors reads as the issue's picture
 * does (the bin, the leaf green, the paper blue). Of two words that overlap the longer wins (`shared/words.ts`); a
 * type of no kind is the bin, in no colour.
 */

/*
 * The glyphs the set has none for, in its hand (the 24 grid, a 1.75 round stroke, ink 3..21): a newspaper (its
 * picture, its lines), a bottle with its label, a glass on its stem.
 */
addGlyphs({
  wastePaper:
    '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><rect x="7" y="8.75" width="3.75" height="3.75" rx=".75"/><path d="M13.75 9h3.25"/><path d="M13.75 12.25h3.25"/><path d="M7 15.5h10"/>',
  wasteBottle:
    '<path d="M10 3.5h4"/><path d="M10.25 3.5v2.75c0 1.5-2.75 2.5-2.75 5.25v7a2 2 0 0 0 2 2h5a2 2 0 0 0 2-2v-7c0-2.75-2.75-3.75-2.75-5.25V3.5"/><path d="M7.5 13.5h9"/>',
  wasteGlass:
    '<path d="M7.5 3.5h9V8a4.5 4.5 0 0 1-9 0Z"/><path d="M12 12.5v8"/><path d="M8.5 20.5h7"/>',
});

/**
 * A kind of waste: its glyph (one of the set's other parts by its `fluvy:` name, outlined as Home Assistant fetches
 * it), and the colour it wears where it has one (a name of Home Assistant's).
 */
export interface WasteKind {
  readonly glyph: string;
  readonly color?: string;
}

const PACKAGING: WasteKind = { glyph: 'wasteBottle', color: 'yellow' };
const PAPER: WasteKind = { glyph: 'wastePaper', color: 'blue' };
const GLASS: WasteKind = { glyph: 'wasteGlass', color: 'teal' };
const ORGANIC: WasteKind = { glyph: 'leaf', color: 'green' };
/** Mixed recycling, a council's blue bin: the outdoors' three arrows. */
const RECYCLING: WasteKind = { glyph: 'fluvy:recycle', color: 'blue' };
/** What is left over, and a type of no kind: the bin. */
const BIN: WasteKind = { glyph: 'trash' };

/**
 * Each kind by the words that say it, in every language Fluvy speaks ("drink cartons" are packaging, not paper); of
 * two words apart the kind listed first wins: "paper recycling" is paper, "mixed recycling" recycling, not the bin.
 */
const KINDS: Rules<WasteKind> = [
  [
    PACKAGING,
    /pmd|plast|verpa[ck]k|packag|emball|envases|imballag|embalag|gelb|yellow|geel|jaune|amarill|m[űu]anyag|\bobal|opakowa|tworzyw|ambalaj|metal|\bcans?\b|\btins?\b|drankkarton|пластик|упаков|опаков|プラ|塑[料膠胶]|包装/,
  ],
  [
    PAPER,
    /pap[ieíp]|paper|carta|cart[oó]n|karton|cardboard|ka[ğg][ıi]t|бумаг|папер|папір|картон|харти|макулатур|[紙纸]/,
  ],
  [
    GLASS,
    /glas|verre|vidr[io]|vetro|szk[lł]o|sklo|[üu]veg|\bcam\b|ст[еъ]кл|скло|ガラス|びん|[瓶玻]/,
  ],
  [
    ORGANIC,
    /gft|organ|bio|[ck]ompost|food|garden|green|groen|gr[üu]e?n|tuin|\bverts?\b|verde|umido|jardi|giardin|z[öo]ld|haveaffald|tr[äa]dg[åa]rd|matavfall|madaffald|mutfak|bah[çc]e|зел[её]н|орган|пищев|харчов|хранител|био|生ごみ|生ゴミ|[厨廚]余/,
  ],
  [
    RECYCLING,
    /recyc|recicl|ricicl|wertstoff|[åa]tervinn|genbrug|recykl|geri d[öo]n[üu]ş|переработ|переробк|рецикл|リサイクル|回收|[资資]源/,
  ],
  [
    BIN,
    /rest|resid|general|landfill|trash|garbage|rubbish|refuse|gr[ae]y|grijs|grau|ordures|indifferenz|secco|mixt|mixed|zmiesz|sm[eě]s|zmes|komm?un[aá]l|vegyes|br[äa]nnbar|evsel|[çc][öo]p|остаточ|смешан|змішан|несортир|б[иы]тов|побутов|可燃|燃[えや]|一般|其他/,
  ],
];

/**
 * The kind the first of `words` that says one says (a type's name, then its entity's id), the bin where none says
 * one: a sensor named "Organic" whose id says "garbage" is the leaf.
 */
export const kindOf = (...words: readonly string[]): WasteKind =>
  words.reduce<WasteKind | undefined>(
    (kind, said) => kind ?? says(said.toLocaleLowerCase().replace(/_/g, ' '), KINDS),
    undefined,
  ) ?? BIN;
