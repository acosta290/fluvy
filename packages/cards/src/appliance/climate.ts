import {
  numberAttr,
  type EntityView,
  type HassEntity,
  type HomeAssistant,
  type MessageKey,
} from '@fluvy/core';
import type { Tone } from '@fluvy/ui';
import { ACTION_TONE, MODE_TONE } from '../thermostat/tones.js';
import type { ApplianceKind } from './kinds.js';
import { inBase } from './plug.js';
import type { Heat } from './reading.js';
import type { ApplianceStatus } from './status.js';
import { setterFor, type Setter } from './zones.js';

/*
 * An air conditioner and a heater (#278): what conditions a room's air, read as an appliance only where a card says it
 * is one. Its thermostat (a `climate`) is the appliance itself: what it does is its action (heating, cooling, drying,
 * its fan, idle), its figures the room's temperature and what it is set to, its power its own on and off, its target
 * set as any thermostat's is. With no thermostat it is read from its plug, as any appliance on one, but for its
 * thermostat's bursts, which finish no cycle: at work while it draws, idle between, off with its switch. Both together,
 * the plug says whether a thermostat that tells no action is at work. Its words are the Thermostat card's (core's
 * `climate.action.*` and `climate.mode.*`), its tones that card's table (`thermostat/tones.ts`); what the Thermostat
 * card sets beyond a target — a mode, a fan speed, a preset — stays that card's, and its sheet's, which a tap opens.
 */

/** A climate's `supported_features` bit for a target temperature. */
const TARGET = 1;

/** What a mode does while it is at work: what a thermostat that tells no action does while its plug draws. */
const RUNS: Readonly<Record<string, string>> = {
  heat: 'heating',
  cool: 'cooling',
  dry: 'drying',
  fan_only: 'fan',
};

/** What an air conditioner's or a heater's thermostat says it is doing. */
export interface Conditioning {
  readonly status: ApplianceStatus;
  /** Its word: the action's, else the mode's. */
  readonly word: MessageKey;
  /** The tone of what it does (an air conditioner that heats is the heat's); none at rest. */
  readonly tone?: Tone;
}

/**
 * What a thermostat is doing, as an appliance's status: out of reach; off; its action — idle at rest, anything else at
 * work, in the action's word and tone; where it tells none, what its mode does while its plug draws `running` watts
 * and idle under them, else (no plug to say) its mode, at work.
 */
export function conditioning(
  climate: EntityView,
  watts: EntityView | undefined,
  running: number,
): Conditioning {
  if (climate.status !== 'ok') return { status: 'offline', word: 'appliance.status_offline' };
  const mode = climate.state;
  if (mode === 'off') return { status: 'off', word: 'appliance.status_off' };
  const action = climate.attr<unknown>('hvac_action');
  const drawn = watts?.status === 'ok' ? inBase(watts.state, watts.unit) : null;
  const idle =
    typeof action === 'string' ? /^(idle|off)$/.test(action) : drawn !== null && drawn < running;
  if (idle) return { status: 'idle', word: 'climate.action.idle' };
  const does = typeof action === 'string' ? action : drawn === null ? undefined : RUNS[mode];
  const tone = (does && ACTION_TONE.get(does)) || MODE_TONE[mode];
  return {
    status: 'running',
    word: (does && ACTION_TONE.has(does)
      ? `climate.action.${does}`
      : drawn === null && mode in MODE_TONE
        ? `climate.mode.${mode}`
        : 'appliance.status_running') as MessageKey,
    ...(tone ? { tone } : {}),
  };
}

/**
 * The word for what an air conditioner or a heater does: its thermostat's while that is its status (a failure it says
 * outright is not); on a plug alone, a heater at work heats and either at rest is idle; else its status's.
 */
export const conditionedWord = (
  kind: ApplianceKind,
  status: ApplianceStatus,
  said: Conditioning | undefined,
): MessageKey =>
  said?.status === status
    ? said.word
    : status === 'idle'
      ? 'climate.action.idle'
      : status === 'running' && kind === 'heater'
        ? 'climate.action.heating'
        : `appliance.status_${status}`;

/**
 * The room's temperature and what its thermostat is set to, in the house's unit: the thermostat's own reading, else
 * the sensor's a card names for it (a thermostat that reads no room, an infrared remote's); its low and its high while
 * it holds a range.
 */
export function roomOf(
  hass: Pick<HomeAssistant, 'config'> | undefined,
  climate: EntityView,
  sensor: EntityView | undefined,
): Heat {
  const target = numberAttr(climate, 'temperature');
  const low = numberAttr(climate, 'target_temp_low');
  const high = numberAttr(climate, 'target_temp_high');
  return {
    current:
      numberAttr(climate, 'current_temperature') ??
      (sensor?.status === 'ok' ? sensor.number : null),
    target,
    unit: hass?.config.unit_system.temperature ?? '°C',
    ready: false,
    progress: null,
    ...(target === null && low !== null && high !== null ? { range: [low, high] } : {}),
  };
}

/**
 * How a thermostat's target is set from its appliance's card: its `set_temperature` within its own range, by its own
 * step — a half degree, a whole one in Fahrenheit, where it says none, as Home Assistant's own thermostat steps; none
 * where it takes no target. What it can do it can do out of reach too (`setterFor`).
 */
export function targetOf(
  hass: Pick<HomeAssistant, 'config'> | undefined,
  state: HassEntity | undefined,
): Setter | undefined {
  const setter =
    Number(state?.attributes['supported_features']) & TARGET ? setterFor(hass, state) : undefined;
  return setter && { step: /F$/.test(setter.unit ?? '') ? 1 : 0.5, ...setter };
}
