// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';

import { enlarge, fillWindow, leaveWindow } from './window.js';

/** A plate, with the popover methods a browser that has them gives it. */
function plate(popovers = true): HTMLElement {
  const el = document.createElement('div');
  if (popovers) {
    Object.assign(el, { showPopover: vi.fn(), hidePopover: vi.fn() });
  } else {
    Object.assign(el, { showPopover: undefined, hidePopover: undefined });
  }
  document.body.append(el);
  return el;
}

describe('a picture over the whole window', () => {
  it('goes to the top layer as a manual popover, and is not moved', () => {
    const el = plate();
    const parent = el.parentElement;
    expect(fillWindow(el)).toBe(true);
    expect(el.getAttribute('popover')).toBe('manual');
    expect(el.showPopover).toHaveBeenCalledOnce();
    expect(el.parentElement).toBe(parent);
    expect(el.hasAttribute('popover')).toBe(true);
  });

  it('comes back to its card', () => {
    const el = plate();
    fillWindow(el);
    leaveWindow(el);
    expect(el.hidePopover).toHaveBeenCalledOnce();
    expect(el.hasAttribute('popover')).toBe(false);
  });

  it('is refused by a browser without popovers, and the plate is left as it was', () => {
    const el = plate(false);
    expect(fillWindow(el)).toBe(false);
    expect(el.hasAttribute('popover')).toBe(false);
  });

  it('is refused where the browser cannot show it, and the plate is left as it was', () => {
    const el = plate();
    vi.mocked(el.showPopover).mockImplementation(() => {
      throw new DOMException('not connected', 'InvalidStateError');
    });
    expect(fillWindow(el)).toBe(false);
    expect(el.hasAttribute('popover')).toBe(false);
  });

  it('leaves a plate that was never over the window alone', () => {
    const el = plate();
    leaveWindow(el);
    leaveWindow(null);
    expect(el.hidePopover).not.toHaveBeenCalled();
  });

  it('comes back even where the popover is already hidden', () => {
    const el = plate();
    fillWindow(el);
    vi.mocked(el.hidePopover).mockImplementation(() => {
      throw new DOMException('not shown', 'InvalidStateError');
    });
    expect(() => leaveWindow(el)).not.toThrow();
    expect(el.hasAttribute('popover')).toBe(false);
  });

  it('is as large as the browser lets it be: full screen, else the window, else nothing of ours', async () => {
    const filled = vi.fn();
    const none = vi.fn();
    // full screen where the browser has it: never the window
    const full = plate();
    Object.assign(full, { requestFullscreen: vi.fn(() => Promise.resolve()) });
    enlarge(full, filled, none);
    await Promise.resolve();
    expect(full.requestFullscreen).toHaveBeenCalledOnce();
    expect(full.hasAttribute('popover')).toBe(false);
    // an iPhone: no full screen for an element, the window
    const phone = plate();
    Object.assign(phone, { requestFullscreen: undefined });
    enlarge(phone, filled, none);
    expect(phone.getAttribute('popover')).toBe('manual');
    expect(filled).toHaveBeenCalledOnce();
    // full screen refused: the window
    const refused = plate();
    Object.assign(refused, { requestFullscreen: vi.fn(() => Promise.reject(new Error('denied'))) });
    enlarge(refused, filled, none);
    await vi.waitFor(() => expect(filled).toHaveBeenCalledTimes(2));
    // neither: Home Assistant's dialog, the caller's
    const bare = plate(false);
    Object.assign(bare, { requestFullscreen: undefined });
    enlarge(bare, filled, none);
    expect(none).toHaveBeenCalledOnce();
  });
});
