import type { HomeAssistant, LovelaceCardConfig } from '@fluvy/core';
import { defineFormStub } from './ha-form.js';

type Editor = HTMLElement & { hass?: HomeAssistant; setConfig(config: LovelaceCardConfig): void };
type EditorClass = CustomElementConstructor & { getConfigElement?(): Promise<Editor> | Editor };

/*
 * A card's editor in a frame (`type: custom:pg-editor-card`, `card:` the config it edits), as Home Assistant's "Edit
 * card" dialog holds it: the card's own editor, asked for as Home Assistant asks (`getConfigElement`), on the house
 * the frame shows, its form the playground's stand-in (`ha-form.ts`) with every folded section open, so a frame shows
 * what each section offers for the card it edits. What the editor says is kept, as the dialog keeps it until Save.
 */
class EditorCard extends HTMLElement {
  private config: LovelaceCardConfig | undefined;
  private house: HomeAssistant | undefined;
  private editor: Editor | undefined;

  setConfig(config: LovelaceCardConfig): void {
    this.config = config;
    void this.mount();
  }

  set hass(hass: HomeAssistant) {
    this.house = hass;
    if (this.editor) this.editor.hass = hass;
    void this.mount();
  }

  getCardSize(): number {
    return 12;
  }

  private async mount(): Promise<void> {
    const card = this.config?.['card'] as LovelaceCardConfig | undefined;
    if (this.editor || !card || !this.house) return;
    defineFormStub();
    // the dialog's surface, its 24 column
    this.style.cssText =
      'display:block;padding:24px;border-radius:var(--fluvy-radius-card);background:var(--fluvy-card);' +
      'box-shadow:inset 0 0 0 1px var(--fluvy-border);color:var(--fluvy-text)';
    const tag = String(card.type).replace(/^custom:/, '');
    await customElements.whenDefined(tag);
    const element = customElements.get(tag) as EditorClass | undefined;
    const editor = await element?.getConfigElement?.();
    if (!editor || this.editor) return;
    this.editor = editor;
    editor.hass = this.house;
    editor.setConfig(card);
    editor.addEventListener('config-changed', (event) =>
      editor.setConfig((event as CustomEvent<{ config: LovelaceCardConfig }>).detail.config),
    );
    this.append(editor);
    // every section open, once the editor has drawn its form
    const open = (): void => {
      const form = editor.shadowRoot?.querySelector('ha-form') as
        (HTMLElement & { open?: boolean }) | null;
      if (form) form.open = true;
      else requestAnimationFrame(open);
    };
    open();
  }
}

if (!customElements.get('pg-editor-card')) customElements.define('pg-editor-card', EditorCard);
