import type { CSSResult, CSSResultGroup } from 'lit';

/*
 * A card's own sheets as one line of text, each run of white space one space: what a test reads a rule in, written as
 * the source writes it, whatever the formatter did with its lines.
 */

/** The styles of the card defined as `tag`, as one line. */
export function stylesOf(tag: string): string {
  const element = customElements.get(tag) as unknown as { styles?: CSSResultGroup };
  return ([element.styles ?? []].flat(Infinity as 1) as CSSResult[])
    .map((sheet) => sheet.cssText)
    .join('\n')
    .replace(/\s+/g, ' ');
}
