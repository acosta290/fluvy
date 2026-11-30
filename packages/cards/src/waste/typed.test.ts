import { DEFAULT_PALETTE } from '@fluvy/tokens/runtime';
import { beforeAll, describe, expect, it } from 'vitest';
import { typedChunk, typedCss, typedWorn } from './typed.js';

describe('the rules of a typed colour', () => {
  beforeAll(() => typedChunk.fetch());

  it('wears a hex as typed and writes no rule for what is not one', () => {
    expect(typedWorn()).toBe(true);
    const css = typedCss(DEFAULT_PALETTE, 'light', ['#f2c200', '"]{}*{color:red}', 'red', '#fff']);
    expect(css).toContain('[data-accent="typed #f2c200"]');
    expect(css.match(/\[data-accent=/g)).toHaveLength(1);
    expect(css).not.toContain('color:red');
  });
});
