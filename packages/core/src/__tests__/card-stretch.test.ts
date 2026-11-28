// @vitest-environment happy-dom
import { baseStyles } from '@fluvy/ui';
import { html, type CSSResultGroup, type TemplateResult } from 'lit';
import { afterEach, describe, expect, it } from 'vitest';
import { FluvyCard, setCardDefaults, type FluvyCardConfig } from '../card.js';
import type { HomeAssistant } from '../ha/types.js';
import { HOUSE_DEFAULTS } from '../settings/schema.js';

/**
 * A card as tall as its row (1.27, #276): its own `stretch` › the house's › off, and only where a section of Home
 * Assistant's grid lays it out (`layout: grid`); the host is then marked `stretch` (what `ui/styles/interaction.css`
 * makes it as tall as its cell by), a card that draws no surface never.
 */
class StretchCard extends FluvyCard {
  static override styles: CSSResultGroup = [...baseStyles];
  protected renderCard(): TemplateResult {
    return html`<article class="fv-card"></article>`;
  }
}
customElements.define('fluvy-card-stretch-test-card', StretchCard);

/** The same, drawing no surface of its own (a heading, a greeting). */
class BareCard extends StretchCard {
  protected override get surface(): boolean {
    return false;
  }
}
customElements.define('fluvy-card-stretch-bare-test-card', BareCard);

const HOUSE = HOUSE_DEFAULTS.cards;

async function mounted(
  config: Omit<FluvyCardConfig, 'type'> = {},
  { layout = 'grid', tag = 'fluvy-card-stretch-test-card' }: { layout?: string; tag?: string } = {},
): Promise<FluvyCard> {
  const card = document.createElement(tag) as FluvyCard;
  card.setConfig({ ...config, type: `custom:${tag}` });
  card.hass = { states: {}, themes: { darkMode: false } } as unknown as HomeAssistant;
  card.layout = layout;
  document.body.append(card);
  await card.updateComplete;
  return card;
}

afterEach(() => {
  setCardDefaults(HOUSE);
  document.body.replaceChildren();
});

describe('a card as tall as its row', () => {
  it('is marked where it asks and a section of Home Assistant’s grid lays it out', async () => {
    expect((await mounted()).hasAttribute('stretch')).toBe(false);
    expect((await mounted({ stretch: false })).hasAttribute('stretch')).toBe(false);
    expect((await mounted({ stretch: true })).hasAttribute('stretch')).toBe(true);
  });

  it('is never marked outside a section: a masonry view, a panel, a stack', async () => {
    expect((await mounted({ stretch: true }, { layout: 'panel' })).hasAttribute('stretch')).toBe(
      false,
    );
    const held = document.createElement('fluvy-card-stretch-test-card') as FluvyCard;
    held.setConfig({ type: 'custom:fluvy-card-stretch-test-card', stretch: true });
    document.body.append(held);
    await held.updateComplete;
    expect(held.hasAttribute('stretch')).toBe(false);
  });

  it('follows the house at once, a card’s own kept', async () => {
    const plain = await mounted();
    const own = await mounted({ stretch: false });
    setCardDefaults({ ...HOUSE, stretch: true });
    expect(plain.hasAttribute('stretch')).toBe(true);
    expect(own.hasAttribute('stretch')).toBe(false);
    setCardDefaults(HOUSE);
    expect(plain.hasAttribute('stretch')).toBe(false);
  });

  it('follows its config and where it is laid out as they change', async () => {
    const card = await mounted({ stretch: true });
    card.layout = 'panel';
    await card.updateComplete;
    expect(card.hasAttribute('stretch')).toBe(false);
    card.layout = 'grid';
    await card.updateComplete;
    expect(card.hasAttribute('stretch')).toBe(true);
    card.setConfig({ type: 'custom:fluvy-card-stretch-test-card' });
    await card.updateComplete;
    expect(card.hasAttribute('stretch')).toBe(false);
  });

  it('is never marked on a card that draws no surface', async () => {
    setCardDefaults({ ...HOUSE, stretch: true });
    const bare = await mounted({ stretch: true }, { tag: 'fluvy-card-stretch-bare-test-card' });
    expect(bare.hasAttribute('stretch')).toBe(false);
  });
});
