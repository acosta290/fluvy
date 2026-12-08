// @vitest-environment happy-dom
import { THEME_SENTINEL } from '@fluvy/tokens/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { startLook } from '../look/start.js';
import { NO_FRAME } from '../shell/css/chrome.js';

/*
 * The floating frame on a wide screen (#310): Home Assistant pads its own pages by the frame's insets, but another app's
 * page (Music Assistant's, `app`; a web page, `iframe`) fills its frame and keeps clear of its edges itself, so the
 * frame steps aside there; HACS (`custom`, its page in a frame Home Assistant pads and Fluvy styles) keeps it. Home
 * Assistant moves between its pages as `navigate` does: the address changes, then `location-changed`; the browser's
 * back sends `popstate`. The page wears Fluvy's theme throughout.
 */
const PANELS = {
  lovelace: { component_name: 'lovelace' },
  'music-assistant': { component_name: 'app' },
  grafana: { component_name: 'iframe' },
  hacs: { component_name: 'custom' },
};

const go = (path: string): void => {
  history.pushState(null, '', path);
  window.dispatchEvent(new Event('location-changed'));
};

afterEach(() => {
  document.body.replaceChildren();
  document.documentElement.style.removeProperty(THEME_SENTINEL);
  history.replaceState(null, '', '/');
});

describe('the floating frame', () => {
  it('steps aside on an app’s page and a web page, and stays round a dashboard and HACS', () => {
    document.documentElement.style.setProperty(THEME_SENTINEL, '1');
    const app = Object.assign(document.createElement('home-assistant'), {
      hass: { panels: PANELS },
    });
    document.body.append(app);
    history.replaceState(null, '', '/lovelace/0');
    const look = startLook()!;
    const framed = (): boolean => !app.hasAttribute(NO_FRAME);
    expect(framed()).toBe(true);

    go('/music-assistant');
    expect(framed()).toBe(false);
    go('/hacs/dashboard');
    expect(framed()).toBe(true);
    go('/grafana');
    expect(framed()).toBe(false);
    // the browser's back, to a dashboard
    history.replaceState(null, '', '/lovelace/0');
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(framed()).toBe(true);
    look.stop();
  });

  it('stays while Home Assistant has no panels yet, and an app’s page read once it has them takes it away', () => {
    document.documentElement.style.setProperty(THEME_SENTINEL, '1');
    const app = Object.assign(document.createElement('home-assistant'), {
      hass: {} as { panels?: typeof PANELS },
    });
    document.body.append(app);
    history.replaceState(null, '', '/music-assistant');
    const look = startLook()!;
    expect(app.hasAttribute(NO_FRAME)).toBe(false);
    app.hass = { panels: PANELS };
    // the house's settings come after the panels: the look reads the page again as it applies them
    look.preview({});
    expect(app.hasAttribute(NO_FRAME)).toBe(true);
    look.stop();
  });

  it('steps aside on a reload straight onto an app’s page once Home Assistant has its panels, the settings there first', async () => {
    document.documentElement.style.setProperty(THEME_SENTINEL, '1');
    // connected, the house's settings answered (an empty answer), its panels not yet
    const connection = {
      subscribeMessage: (callback: (message: { value: unknown }) => void) => {
        callback({ value: null });
        return Promise.resolve(() => undefined);
      },
    };
    const app = Object.assign(document.createElement('home-assistant'), {
      hass: { connection, language: 'en' } as Record<string, unknown>,
    });
    document.body.append(app);
    history.replaceState(null, '', '/music-assistant');
    const look = startLook()!;
    await look.settled();
    expect(app.hasAttribute(NO_FRAME)).toBe(false);
    // the panels arrive: no navigation, no setting, and the frame steps aside
    app.hass = { ...app.hass, panels: PANELS };
    await vi.waitFor(() => expect(app.hasAttribute(NO_FRAME)).toBe(true));
    look.stop();
  });
});
