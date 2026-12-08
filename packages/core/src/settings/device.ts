import { readStored, writeStored } from '../storage.js';
import type { CardSurface, EffectiveSettings } from './schema.js';

/*
 * What this browser is: a wall panel, or not, the size it reads its dashboards at, and how hard it works. The house
 * says how its walls behave (`HouseSettings.wall`); the device says it is one, in its own storage, so a person's
 * phone never becomes a wall because the house has some — a tablet across the room reads larger, and an old one draws
 * Lite, without the phone following.
 */

export const DEVICE_KEY = 'fluvy:device';
export const DEVICE_VERSION = 1;

/** The sizes a device may read its dashboards at, in percent (the loader carries the same list). */
export const DEVICE_ZOOMS = [90, 100, 110, 125, 150] as const;
export type DeviceZoom = (typeof DEVICE_ZOOMS)[number];

/**
 * How hard a device works (1.19, #165): Auto (Lite where it asks for less motion or is short of memory), Full, or Lite,
 * what an old tablet that struggles wants: no blur, no entrance, every gauge and liquid at rest.
 */
export const DEVICE_PERFORMANCES = ['auto', 'full', 'lite'] as const;
export type DevicePerformance = (typeof DEVICE_PERFORMANCES)[number];

/**
 * How wide a phone's sheets open (1.28, #304): Standard, the sheet's own 392 in the middle; or Full width, across the
 * whole screen, as a phone read zoomed out wants them. A wide screen's dialog keeps its size either way.
 */
export type DeviceSheets = 'standard' | 'full';

export interface DeviceSettings {
  readonly version: typeof DEVICE_VERSION;
  /** This browser is a wall panel. */
  readonly wall: boolean;
  /** The size this browser reads its dashboards at (the view alone, never Home Assistant's chrome). */
  readonly zoom: DeviceZoom;
  readonly performance: DevicePerformance;
  /**
   * The sidebar beside the page (1.20, #173): on a wide screen it stays hidden until a menu button asks for it, then
   * stands beside the page, and the next ask hides it again (`look/dock.ts`) — a tablet's choice, a desktop keeps
   * Home Assistant's way.
   */
  readonly dock: boolean;
  /**
   * The screensaver at this device's size too (1.21, #190): a wall read from across the room reads its clock as large
   * as its cards. Off, it keeps 100 %, as the corner, the toast and the way back always do.
   */
  readonly screensaverZoom: boolean;
  /**
   * No dashboard draws its own sidebar on this device (1.21, #187: `fluvy_sidebar:`): a phone, or a small tablet,
   * keeps the whole screen for the views whatever the dashboard asks for.
   */
  readonly hideSidebars: boolean;
  readonly sheets: DeviceSheets;
}

/** What a device may change about itself (the version is never written). */
export type DevicePatch = Partial<Omit<DeviceSettings, 'version'>>;

export const DEVICE_DEFAULTS: DeviceSettings = {
  version: DEVICE_VERSION,
  wall: false,
  zoom: 100,
  performance: 'auto',
  dock: false,
  screensaverZoom: false,
  hideSidebars: false,
  sheets: 'standard',
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isZoom = (value: unknown): value is DeviceZoom =>
  (DEVICE_ZOOMS as readonly unknown[]).includes(value);

/** What this browser remembers of itself; anything missing or broken is the default. */
export function parseDevice(raw: unknown): DeviceSettings {
  const value = isRecord(raw) ? raw : {};
  const performance = value['performance'];
  return {
    version: DEVICE_VERSION,
    wall: typeof value['wall'] === 'boolean' ? value['wall'] : DEVICE_DEFAULTS.wall,
    zoom: isZoom(value['zoom']) ? value['zoom'] : DEVICE_DEFAULTS.zoom,
    performance: (DEVICE_PERFORMANCES as readonly unknown[]).includes(performance)
      ? (performance as DevicePerformance)
      : DEVICE_DEFAULTS.performance,
    dock: value['dock'] === true,
    screensaverZoom: value['screensaverZoom'] === true,
    hideSidebars: value['hideSidebars'] === true,
    sheets: value['sheets'] === 'full' ? 'full' : 'standard',
  };
}

export const readDevice = (): DeviceSettings => parseDevice(readStored<unknown>(DEVICE_KEY));

/**
 * Whether this device draws Lite: its own choice, or Auto's, which is Lite where the system asks for less motion or the
 * browser says the device has 2 GB of memory or less (`navigator.deviceMemory`, Chromium's; a browser that does not
 * say counts by the motion alone).
 */
export function isLite(performance: DevicePerformance = readDevice().performance): boolean {
  if (performance !== 'auto') return performance === 'lite';
  const memory = (navigator as { deviceMemory?: number }).deviceMemory;
  return (
    (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) ||
    (memory !== undefined && memory <= 2)
  );
}

/**
 * The settings as a device in Lite wears them (#165): what exists, turned down, and nothing new — motion reduced (no
 * card enters, no spring glides), nothing blurred behind a see-through card, every chart and gauge at rest (a liquid
 * on its first frame). What the person and the house chose stays theirs: Full wears it again.
 */
export function wornLite<
  T extends Pick<EffectiveSettings, 'motion' | 'charts'> & {
    readonly cards: Omit<CardSurface, 'native'>;
  },
>(settings: T): T {
  return {
    ...settings,
    motion: 'reduced',
    cards: { ...settings.cards, blur: false },
    charts: { ...settings.charts, animate: false },
  };
}

export function writeDevice(patch: DevicePatch): DeviceSettings {
  const next = parseDevice({ ...readDevice(), ...patch });
  writeStored(DEVICE_KEY, next);
  return next;
}

/**
 * `?kiosk` on a dashboard's address says what this device is: `?kiosk`, `?kiosk=1` and `?kiosk=on` make it a wall,
 * `?kiosk=0` and `?kiosk=off` a device again; anything else leaves it as it is (undefined). The answer is remembered.
 */
export function latchFromUrl(search: string): boolean | undefined {
  const params = new URLSearchParams(search);
  if (!params.has('kiosk')) return undefined;
  const value = params.get('kiosk')?.toLowerCase() ?? '';
  const wall =
    value === '' || value === '1' || value === 'on'
      ? true
      : value === '0' || value === 'off'
        ? false
        : undefined;
  if (wall !== undefined) writeDevice({ wall });
  return wall;
}

/**
 * `?zoom=125` on a dashboard's address sizes this device: one of the listed sizes is remembered, `?zoom=100` and
 * `?zoom=off` bring it back to 100; anything else leaves it as it is (undefined).
 */
export function latchZoomFromUrl(search: string): DeviceZoom | undefined {
  const params = new URLSearchParams(search);
  if (!params.has('zoom')) return undefined;
  const value = params.get('zoom')?.toLowerCase() ?? '';
  const zoom = value === 'off' ? 100 : Number(value);
  if (!isZoom(zoom)) return undefined;
  writeDevice({ zoom });
  return zoom;
}
