import type { HomeAssistant } from '@fluvy/core';
import { css, html, LitElement, type TemplateResult } from 'lit';
import { toYaml } from '../../../packages/cards/src/panel/sidebar/yaml.js';

/**
 * Home Assistant's selector as the playground stands it in, for the ones the settings panel asks of it: an entity
 * picker, as many as chosen (what a dashboard leaves out) — a field an entry, its entity's name (an id the house does
 * not know, a pattern, as written), then Home Assistant's Add button — its YAML field (`object`: a list's cards
 * where its stack editor is not to be had), the value as YAML in a box, and a view's name and icon (#331) as Home
 * Assistant draws its text field and its icon picker in the house's soft face: one box, the label raised over the
 * value (the placeholder's, and the label in the box's middle, while there is none). The words are typed here; the
 * picking itself is Home Assistant's.
 */
/** A value as the YAML field shows it: its own lines, without a key over them. */
const yamlOf = (value: unknown): string => {
  const [first = '', ...rest] = toYaml('value', value).split('\n');
  return rest.length ? rest.map((line) => line.slice(2)).join('\n') : first.replace('value: ', '');
};

class MockSelector extends LitElement {
  static override properties = {
    hass: { attribute: false },
    selector: { attribute: false },
    value: { attribute: false },
    label: { attribute: false },
    placeholder: { attribute: false },
    required: { attribute: false },
    disabled: { type: Boolean },
  };
  declare hass: HomeAssistant | undefined;
  declare selector: unknown;
  declare value: unknown;
  declare label: string | undefined;
  declare placeholder: string | undefined;
  declare required: boolean | undefined;
  declare disabled: boolean;

  static override styles = css`
    .list {
      display: grid;
      gap: 8px;
    }
    .field {
      display: grid;
      align-content: center;
      min-height: 56px;
      padding: 0 16px;
      border-radius: var(--fluvy-radius-control);
      box-shadow: inset 0 0 0 1px var(--fluvy-border-strong);
    }
    .field span {
      overflow: hidden;
      font-size: 16px;
      line-height: 24px;
      color: var(--fluvy-text);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .code {
      margin: 0;
      padding: 12px 16px;
      overflow: auto hidden;
      border-radius: var(--fluvy-radius-control);
      box-shadow: inset 0 0 0 1px var(--fluvy-border-strong);
      color: var(--fluvy-text);
      font:
        13px/20px ui-monospace,
        SFMono-Regular,
        Menlo,
        Consolas,
        monospace;
      white-space: pre;
    }
    .add {
      justify-self: start;
      height: 40px;
      padding: 0 12px;
      border: 0;
      border-radius: 20px;
      background: none;
      color: var(--fluvy-accent);
      font: inherit;
      font-size: 14px;
      font-weight: 600;
    }
    .box {
      display: flex;
      align-items: center;
      gap: 12px;
      box-sizing: border-box;
      min-height: 56px;
      padding: 0 16px;
      border-radius: var(--fluvy-radius-control);
      background: var(--fluvy-inset, var(--fluvy-page));
    }
    .box:focus-within {
      background: var(--fluvy-card);
      box-shadow: inset 0 0 0 2px var(--fluvy-accent);
    }
    .box ha-icon {
      flex: 0 0 auto;
      width: 24px;
      height: 24px;
      color: var(--fluvy-text-secondary);
    }
    .words {
      display: grid;
      flex: 1 1 auto;
      min-width: 0;
    }
    .raised {
      font-size: 11px;
      font-weight: 500;
      line-height: 16px;
      color: var(--fluvy-text-secondary);
    }
    .box:focus-within .raised {
      color: var(--fluvy-accent);
    }
    .words input,
    .value {
      overflow: hidden;
      min-width: 0;
      margin: 0;
      padding: 0;
      border: 0;
      background: none;
      outline: none;
      color: var(--fluvy-text);
      font: inherit;
      font-size: 16px;
      line-height: 24px;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .words input::placeholder,
    .value.is-empty {
      color: var(--fluvy-text-secondary);
    }
    .chevron {
      flex: 0 0 auto;
      width: 20px;
      height: 20px;
      color: var(--fluvy-text-secondary);
    }
  `;

  /** Says what was typed or picked, as Home Assistant's selector does: none for an empty field that is not required. */
  private say(value: string): void {
    this.dispatchEvent(
      new CustomEvent('value-changed', {
        detail: { value: value === '' && this.required === false ? undefined : value },
      }),
    );
  }

  override render(): TemplateResult {
    const selector = this.selector as
      { object?: unknown; text?: unknown; icon?: { placeholder?: string } } | undefined;
    if (selector?.object) return html`<pre class="code">${yamlOf(this.value)}</pre>`;
    const value = typeof this.value === 'string' ? this.value : '';
    if (selector?.text)
      return html`<label class="box"
        ><span class="words"
          >${value || this.placeholder ? html`<span class="raised">${this.label}</span>` : ''}<input
            .value=${value}
            placeholder=${value || !this.placeholder ? (this.label ?? '') : this.placeholder}
            aria-label=${this.label ?? ''}
            @input=${(event: Event) => this.say((event.target as HTMLInputElement).value)} /></span
      ></label>`;
    if (selector?.icon)
      return html`<div class="box" role="button" tabindex="0" aria-label=${this.label ?? ''}>
        <ha-icon .icon=${value || selector.icon.placeholder}></ha-icon>
        <span class="words"
          >${value ? html`<span class="raised">${this.label}</span>` : ''}<span
            class="value ${value ? '' : 'is-empty'}"
            >${value || this.label}</span
          ></span
        >
        <svg
          class="chevron"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
        >
          <path d="m7 10 5 5 5-5" />
        </svg>
      </div>`;
    const ids = Array.isArray(this.value)
      ? this.value.filter((id): id is string => typeof id === 'string')
      : [];
    return html`<div class="list">
      ${ids.map((id) => {
        const name = this.hass?.states[id]?.attributes['friendly_name'];
        return html`<div class="field"><span>${typeof name === 'string' ? name : id}</span></div>`;
      })}
      <button class="add" ?disabled=${this.disabled}>+ Add entity</button>
    </div>`;
  }
}

/** Defines the stand-in where Home Assistant's own is not there (always, in the playground). */
export function defineSelectorStub(): void {
  if (!customElements.get('ha-selector')) customElements.define('ha-selector', MockSelector);
}
