// @vitest-environment happy-dom
import { html, LitElement, render } from 'lit';
import { describe, expect, it } from 'vitest';
import type { TextRuler } from '../shared/fit.js';
import { PeriodChips } from './period-chips.js';

/** A ruler that writes every word 40 wide, as "Month" is at 13/600. */
const ruler = { width: () => 40 } as unknown as TextRuler;
const items = ['day', 'week', 'month'].map((key, i) => ({ key, label: key, active: i === 1 }));

class Host extends LitElement {
  readonly periods = new PeriodChips(this);
  width = 320;
  protected override render() {
    return html`<div class="en-period">
      ${this.periods.render(items, () => undefined, { ruler, width: this.width })}
    </div>`;
  }
}
customElements.define('period-chips-host', Host);

describe('a period’s chips', () => {
  it('fill their row where they hold it, as they always did', () => {
    const root = document.createElement('div');
    render(
      new PeriodChips(new Host()).render(items, () => undefined, { ruler, width: 320 }),
      root,
    );
    expect(root.querySelector('.fv-chips--fill')).not.toBeNull();
    expect(root.querySelector('.en-scroll')).toBeNull();
  });

  it('keep one line that scrolls where they do not (half a section), never a second row', async () => {
    const host = document.createElement('period-chips-host') as Host;
    host.width = 112;
    document.body.append(host);
    await host.updateComplete;
    const row = host.shadowRoot!.querySelector<HTMLElement>('.en-scroll');
    expect(row?.hasAttribute('data-scroll-row')).toBe(true);
    // content-sized chips, every one on the line
    expect(row?.querySelector('.fv-chips--fill')).toBeNull();
    expect(row?.querySelectorAll('.fv-chip')).toHaveLength(3);
    host.remove();
  });
});
