// @vitest-environment happy-dom
import type { HassEntity, HomeAssistant, LovelaceCardConfig } from '@fluvy/core';
import { afterEach, describe, expect, it } from 'vitest';
import { FluvyApplianceCard } from './appliance-card.js';
import { boostCall, resetCall, targetSetter } from './commands.js';
import {
  hclCoffee,
  hclDishwasher,
  hclFridge,
  homeConnectLocalFixtures,
  houseOf,
  type ApplianceFixture,
} from './fixtures/index.js';
import { applianceDevices, kindOf, signalsOf } from './kinds.js';
import { maintenanceItem, maintenanceOf } from './maintenance.js';
import { findAppliance, readAppliance, type ApplianceReading } from './reading.js';
import { applianceEntities, partOf, type Candidate } from './roles.js';
import { boostOf, hobOf, zoneOf, zoneSetter } from './zones.js';

if (!customElements.get('fluvy-appliance-card'))
  customElements.define('fluvy-appliance-card', FluvyApplianceCard);

/*
 * Home Connect Local (`homeconnect_ws`, vemboy200/homeconnect_local_hass@757b707c, #270), as it registers Bosch's and
 * Siemens' appliances on the house's own network: what each is, who plays what, what it is doing, what it asks to be
 * looked after, its compartments and quick modes, the writes its source pins, and the card that draws them. Nothing
 * of another integration reads otherwise (the house-wide fixtures' suites stand as they were).
 */

const NOW = Date.parse('2026-10-17T12:00:00Z');
const AT = new Date(NOW).toISOString();
const FIXTURES = homeConnectLocalFixtures(NOW);

/** A house of Home Connect Local's appliances, some states changed, Home Assistant's calls recorded. */
function house(changes: Record<string, Partial<HassEntity>> = {}): HomeAssistant & {
  calls: Array<{ domain: string; service: string; data: Record<string, unknown> }>;
} {
  const calls: Array<{ domain: string; service: string; data: Record<string, unknown> }> = [];
  const base = houseOf(FIXTURES, NOW);
  const states = { ...base.states };
  for (const [id, change] of Object.entries(changes))
    states[id] = {
      ...(states[id] as HassEntity),
      ...change,
      attributes: { ...states[id]?.attributes, ...change.attributes },
    } as HassEntity;
  return {
    ...base,
    states,
    calls,
    themes: { darkMode: false },
    user: { id: 'u', name: 'U', is_admin: true },
    callService: async (domain: string, service: string, data: Record<string, unknown> = {}) => {
      calls.push({ domain, service, data });
    },
    callWS: async () => ({}),
  } as unknown as HomeAssistant & { calls: typeof calls };
}

/** An appliance of the house read now, as its card reads it. */
const read = (device: string, hass: HomeAssistant = house()): ApplianceReading =>
  readAppliance(hass, findAppliance(hass, { device }), {}, NOW);

/** A Home Connect Local entity as the card's discovery reads it. */
const candidate = (domain: string, key: string, more: Partial<Candidate> = {}): Candidate => ({
  id: `${domain}.x_${key}`,
  domain,
  key,
  platform: 'homeconnect_ws',
  object: key,
  ...more,
});

afterEach(() => document.body.replaceChildren());

describe('what a Home Connect Local appliance is', () => {
  it.each(FIXTURES.map((fixture) => [fixture.title, fixture] as const))(
    'knows %s, and lists it among the house’s appliances',
    (_, fixture: ApplianceFixture) => {
      const hass = house();
      expect(kindOf(signalsOf(hass, fixture.device.id))).toMatchObject({
        kind: fixture.expected.kind,
      });
      expect(applianceDevices(hass)).toContain(fixture.device.id);
    },
  );

  it('by its programmes, run together: a robot’s are never an appliance’s', () => {
    const signals = signalsOf(house(), 'hcl-dish');
    const by = (programs: string[]) => kindOf({ ...signals, programs, keys: new Set() });
    expect(by(['laundrycare_washerdryer_program_mix'])).toMatchObject({ kind: 'washer_dryer' });
    expect(by(['cooking_oven_program_microwave_600watt'])).toMatchObject({ kind: 'microwave' });
    // an oven with a microwave's programmes beside its heating modes is an oven
    expect(
      by(['cooking_oven_program_microwave_600watt', 'cooking_oven_program_heatingmode_hotair']),
    ).toMatchObject({ kind: 'oven' });
    expect(by(['cooking_hob_program_powermove'])).toMatchObject({ kind: 'hob' });
    expect(by(['cooking_common_program_hood_venting'])).toMatchObject({ kind: 'hood' });
    expect(by(['consumerproducts_cleaningrobot_program_cleaning_cleanall'])).toEqual({
      excluded: 'vacuum',
    });
  });

  it('by the keys only one kind has, where no programme says', () => {
    const signals = { ...signalsOf(house(), 'hcl-dish'), programs: [] };
    const by = (...keys: string[]) => kindOf({ ...signals, keys: new Set(keys) });
    expect(by('sensor_salt')).toMatchObject({ kind: 'dishwasher' });
    expect(by('binary_sensor_idos1_fill_level_poor')).toMatchObject({ kind: 'washer' });
    expect(by('select_laundry_drying_target')).toMatchObject({ kind: 'dryer' });
    // a dryer's drying target beside a washer's spin is a washer-dryer's
    expect(by('select_laundry_drying_target', 'select_laundry_spin_speed')).toMatchObject({
      kind: 'washer_dryer',
    });
    expect(by('sensor_oven_current_temperature_group')).toMatchObject({ kind: 'oven' });
    expect(by('sensor_drip_tray')).toMatchObject({ kind: 'coffee' });
    expect(by('number_setpoint_refrigerator', 'number_setpoint_freezer')).toMatchObject({
      kind: 'fridge',
    });
    expect(by('number_setpoint_freezer')).toMatchObject({ kind: 'freezer' });
    expect(by('fan_hood')).toMatchObject({ kind: 'hood' });
    expect(by('sensor_hob_zone_power_level')).toMatchObject({ kind: 'hob' });
  });
});

describe('who plays what on a Home Connect Local appliance', () => {
  it.each(FIXTURES.filter((fixture) => fixture.expected.roles).map((f) => [f.title, f] as const))(
    'finds %s’s by its keys, its platform before them',
    (_, fixture: ApplianceFixture) => {
      expect(applianceEntities(house(), fixture.device.id).roles).toMatchObject(
        fixture.expected.roles ?? {},
      );
    },
  );

  it('takes its own keys over the ones the integrations share: its abort is a stop, its mains off none', () => {
    expect(partOf(candidate('button', 'button_abort_program'))?.role).toBe('stop');
    expect(partOf(candidate('button', 'button_mains_power_off'))).toBeUndefined();
    expect(partOf(candidate('sensor', 'sensor_estimated_remaining_program_time'))?.role).toBe(
      'total',
    );
    // what tells nothing of a programme: its last programme's water, its forecasts, its settings
    expect(partOf(candidate('sensor', 'sensor_water_consumed_last'))).toBeUndefined();
    expect(partOf(candidate('select', 'select_remote_control_level'))).toBeUndefined();
  });

  it('reads a fridge freezer’s compartments by their setpoints and doors, its quick modes by their switches', () => {
    const r = read('hcl-fridge');
    expect(r.zones).toEqual([
      {
        kind: 'fridge',
        setpoint: 'number.kuhlschrank_kuche_temperature_kuhlschank',
        door: 'binary_sensor.kuhlschrank_kuche_kuhlschranktur',
      },
      {
        kind: 'freezer',
        setpoint: 'number.kuhlschrank_kuche_temperatur_gefrierschrank',
        door: 'binary_sensor.kuhlschrank_kuche_gefrierschranktur',
      },
    ]);
    expect(r.door?.open).toBe(true);
    expect(r.boosts).toHaveLength(4);
    expect(boostOf(candidate('switch', 'switch_refrigerator_vacation'))).toBe('holiday');
    expect(zoneOf(candidate('number', 'number_setpoint_chiller_right'))).toEqual({
      part: 'setpoint',
      kind: 'chiller',
      index: 2,
    });
    // a hob's zones by their power levels
    expect(
      hobOf(candidate('sensor', 'sensor_hob_zone_power_level', { object: 'zone_2_power_level' })),
    ).toEqual({ index: 2 });
  });
});

describe('what a Home Connect Local appliance is doing', () => {
  it('reads its operation state, its step, its time left in hours and its progress', () => {
    const r = read('hcl-dish');
    expect(r.status).toBe('running');
    expect(r.step).toBe('wash');
    expect(r.clock.left).toBe(57 * 60);
    expect(r.clock.progress).toBe(48);
    expect(read('hcl-dryer').step).toBe('dry');
    expect(read('hcl-washer').status).toBe('idle');
    expect(read('hcl-oven').heat).toMatchObject({ current: 142, target: 180, ready: false });
  });

  it('says its oven heated where its flag says so, a door ajar open', () => {
    const preheated = house({ 'binary_sensor.einbaubackofen_vorheizen_beendet': { state: 'on' } });
    expect(read('hcl-oven', preheated).heat?.ready).toBe(true);
    const ajar = house({ 'sensor.waschmaschine_waschkuche_tur': { state: 'ajar' } });
    expect(read('hcl-washer', ajar).door?.open).toBe(true);
    expect(read('hcl-washer').door?.open).toBe(false);
  });

  it('says why it failed in Home Assistant’s words of its problem, nothing while it is ok', () => {
    expect(read('hcl-dish').attention.some((item) => item.key === 'appliance.failure')).toBe(false);
    const blocked = house({
      'sensor.geschirrspuler_eg_problem': {
        state: 'low_water_pressure',
        attributes: { options: ['ok', 'low_water_pressure'] },
      },
    });
    const hass = {
      ...blocked,
      formatEntityState: (state: HassEntity) =>
        state.state === 'low_water_pressure' ? 'Low water pressure' : state.state,
    } as HomeAssistant;
    const r = read('hcl-dish', hass);
    expect(r.status).toBe('error');
    expect(r.attention[0]).toMatchObject({ key: 'appliance.failure', text: 'Low water pressure' });
  });
});

describe('what a Home Connect Local appliance asks to be looked after', () => {
  const items = (device: string) =>
    Object.fromEntries(read(device).maintenance.map((item) => [item.key, item.severity]));

  it('a dishwasher’s rinse aid out and its salt nearly so, a washer’s i-DOS low', () => {
    expect(items('hcl-dish')).toEqual({ rinse_aid: 'due', salt: 'soon', machine_care: 'ok' });
    expect(items('hcl-washer')).toMatchObject({ detergent: 'soon', softener: 'ok' });
  });

  it('a coffee machine’s tank nearly empty, its descaling due, its tray fine', () => {
    expect(items('hcl-coffee')).toEqual({
      descale: 'due',
      water_tank: 'soon',
      drip_tray: 'ok',
      clean: 'ok',
    });
  });

  it('reads an event among its options by its last, the fine one, whatever it lacks', () => {
    const spec = maintenanceOf(candidate('sensor', 'sensor_coffee_descaling'));
    expect(spec).toEqual({ key: 'descale', form: 'options' });
    const severity = (value: string, options: string[]) =>
      spec && maintenanceItem(spec, state(value, options))?.severity;
    const state = (value: string, options: string[]): HassEntity => ({
      entity_id: 'sensor.x',
      state: value,
      attributes: { options },
      last_changed: AT,
      last_updated: AT,
      context: { id: '', parent_id: null, user_id: null },
    });
    // a machine that knows only that descaling is due keeps its fine option last
    expect(severity('ok', ['due', 'ok'])).toBe('ok');
    expect(severity('blocked', ['blocked', 'ok'])).toBe('due');
    expect(severity('nearly_empty', ['empty', 'nearly_empty', 'full'])).toBe('soon');
    expect(severity('unknown', ['due', 'ok'])).toBeUndefined();
  });
});

describe('what a card can make a Home Connect Local appliance do', () => {
  const commands = (device: string, hass: HomeAssistant = house()) =>
    Object.fromEntries(
      read(device, hass).commands.map((command) => [
        command.action,
        { call: command.call, confirm: command.confirm, blocked: command.blocked },
      ]),
    );

  it('pauses and stops a running dishwasher by its buttons, a stop and its power off asked first', () => {
    // button.py:64-69 (pause, resume and abort: the command written true), switch.py:63-80 (its power state)
    expect(commands('hcl-dish')).toMatchObject({
      pause: {
        call: {
          domain: 'button',
          service: 'press',
          data: { entity_id: 'button.geschirrspuler_eg_pause' },
        },
      },
      stop: {
        call: {
          domain: 'button',
          service: 'press',
          data: { entity_id: 'button.geschirrspuler_eg_abbrechen' },
        },
        confirm: 'stop',
      },
      power_off: {
        call: {
          domain: 'switch',
          service: 'turn_off',
          data: { entity_id: 'switch.geschirrspuler_eg_einschalter' },
        },
        confirm: 'power_off',
      },
    });
  });

  it('starts a washer by its Start, its remote start on; never by choosing its programme', () => {
    // button.py:96-159 (the programme chosen written to the active one; refused with its remote start off)
    expect(commands('hcl-washer')['start']).toEqual({
      call: {
        domain: 'button',
        service: 'press',
        data: { entity_id: 'button.waschmaschine_waschkuche_start' },
      },
      confirm: undefined,
      blocked: undefined,
    });
    const off = house({
      'binary_sensor.waschmaschine_waschkuche_fernstart_erlaubt': { state: 'off' },
    });
    expect(commands('hcl-washer', off)['start']?.blocked).toBe('remote_off');
    // choosing a programme may start it (select.py:244-259): the card never chooses one
    expect(read('hcl-washer').programs).toBeUndefined();
  });

  it('asks before an oven starts, as every oven does; toggles its cavity’s light (light.py:218-272)', () => {
    const resting = house({ 'sensor.einbaubackofen_betriebszustand': { state: 'ready' } });
    expect(commands('hcl-oven', resting)['start']).toMatchObject({
      call: {
        domain: 'button',
        service: 'press',
        data: { entity_id: 'button.einbaubackofen_start' },
      },
      confirm: 'start',
    });
    expect(commands('hcl-oven')['light']?.call).toEqual({
      domain: 'light',
      service: 'toggle',
      data: { entity_id: 'light.einbaubackofen_garraumlicht' },
    });
  });

  it('sets an oven’s target and a compartment’s setpoint, switches a quick mode, resets a filter', () => {
    // number.py:111-114 (set_native_value), switch.py:63-80, button.py:64-69
    const hass = house();
    const oven = findAppliance(hass, { device: 'hcl-oven' });
    expect(targetSetter(hass, oven.platform, oven.entities.roles)).toMatchObject({
      domain: 'number',
      service: 'set_value',
      min: 30,
      max: 275,
      step: 5,
    });
    expect(
      zoneSetter(
        hass,
        'homeconnect_ws',
        hass.states['number.kuhlschrank_kuche_temperature_kuhlschank'],
      ),
    ).toMatchObject({ domain: 'number', service: 'set_value', min: 2, max: 8 });
    expect(
      boostCall('homeconnect_ws', 'switch.kuhlschrank_kuche_super_modus_kuhlschrank', false),
    ).toEqual({
      domain: 'switch',
      service: 'turn_off',
      data: { entity_id: 'switch.kuhlschrank_kuche_super_modus_kuhlschrank' },
    });
    expect(resetCall('homeconnect_ws', 'button.x_button_hood_grease_filter_reset')).toEqual({
      domain: 'button',
      service: 'press',
      data: { entity_id: 'button.x_button_hood_grease_filter_reset' },
    });
  });
});

describe('the card of a Home Connect Local appliance', () => {
  type Mounted = FluvyApplianceCard & { updateComplete: Promise<boolean> };
  async function mount(config: Record<string, unknown>, hass: HomeAssistant): Promise<Mounted> {
    const card = document.createElement('fluvy-appliance-card') as Mounted;
    card.setConfig({
      type: 'custom:fluvy-appliance-card',
      _now: AT,
      ...config,
    } as LovelaceCardConfig);
    card.hass = hass;
    (card as unknown as { width: number }).width = 360;
    document.body.append(card);
    await card.updateComplete;
    await card.updateComplete;
    return card;
  }

  it('draws a dishwasher’s cycle and its buttons, a press its Start’s, asked first where it asks', async () => {
    const hass = house({ 'sensor.geschirrspuler_eg_betriebszustand': { state: 'ready' } });
    const card = await mount({ device: hclDishwasher(NOW).device.id, show_controls: true }, hass);
    const start = card.shadowRoot?.querySelector<HTMLButtonElement>('[data-action="start"]');
    expect(start?.disabled).toBe(false);
    start?.click();
    expect(hass.calls).toEqual([
      { domain: 'button', service: 'press', data: { entity_id: 'button.geschirrspuler_eg_start' } },
    ]);
  });

  it('opens a coffee machine’s programme for a drink, never choosing one', async () => {
    const hass = house();
    const card = await mount({ device: hclCoffee(NOW).device.id }, hass);
    const drink = card.shadowRoot?.querySelector<HTMLButtonElement>('.ap-drink');
    expect(drink).not.toBeNull();
    drink?.click();
    expect(hass.calls.filter((call) => call.domain === 'select')).toEqual([]);
  });

  it('steps a fridge’s compartments, its quick modes as chips', async () => {
    const card = await mount(
      { device: hclFridge(NOW).device.id, setpoint_style: 'stepper', show_modes: true },
      house(),
    );
    expect(card.shadowRoot?.querySelectorAll('.ap-zone')).toHaveLength(2);
    expect(card.shadowRoot?.querySelector('.ap-modes')).not.toBeNull();
  });
});
