/**
 * A camera's picture over the whole window, for a browser that has no full screen for an element (an iPhone, and so
 * Home Assistant's app on one): the plate goes to the top layer as a manual popover. It is not moved in the document,
 * so its stream or its stills play on, and nothing an ancestor does (a transform, a clip, a stacking context) holds it
 * back. The plate's own round leaves it, as it leaves full screen.
 *
 * A browser with neither full screen nor popovers gets Home Assistant's dialog, as before: the caller's to open.
 */

/** The plate over the whole window. `false` where the browser cannot, and the plate is left as it was. */
export function fillWindow(plate: HTMLElement): boolean {
  if (typeof plate.showPopover !== 'function') return false;
  plate.setAttribute('popover', 'manual');
  try {
    plate.showPopover();
  } catch {
    plate.removeAttribute('popover');
    return false;
  }
  return true;
}

/** The plate back in its card. Nothing happens to a plate that was not over the window. */
export function leaveWindow(plate: Element | null | undefined): void {
  if (!(plate instanceof HTMLElement) || !plate.hasAttribute('popover')) return;
  try {
    plate.hidePopover();
  } catch {
    // already hidden (the element left the document while it was shown)
  }
  plate.removeAttribute('popover');
}

/**
 * The plate as large as the browser lets it be: full screen where it has it, else over the window (`filled`, once it
 * is), else nothing of ours (`none`: Home Assistant's dialog, the caller's to open).
 */
export function enlarge(plate: HTMLElement, filled: () => void, none: () => void): void {
  const fill = (): void => (fillWindow(plate) ? filled() : none());
  if (typeof plate.requestFullscreen !== 'function') fill();
  else plate.requestFullscreen().catch(fill);
}
