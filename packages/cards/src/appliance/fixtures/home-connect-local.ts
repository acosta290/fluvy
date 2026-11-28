import { device, entriesFor, type ApplianceFixture, type FixtureAt } from './house.js';

/*
 * Home Connect Local (`homeconnect_ws`, vemboy200/homeconnect_local_hass@757b707c, #270): Bosch's and Siemens'
 * appliances on the house's own network, from HACS, as it registers them. Each entity's translation key is its
 * description's key, its platform before it (entity.py:71-72); its operation state, phases and events are enums
 * lowercased from the appliance's own (sensor.py:1037-1081), its events to look after one state each among options
 * whose last is fine (sensor.py:897-986, :1126-1136), its times durations in their suggested hours (sensor.py:525-585),
 * its programme the select of the one chosen, run together ("dishcare_dishwasher_program_eco50", common.py:292-298),
 * its Start a button that starts it (button.py:96-159). The ids are a German house's, as Home Assistant names them from
 * the integration's own words (translations/de.json). Alone in their house, as the pet devices are: the house-wide
 * fixtures stay as they were.
 */

const PLATFORM = 'homeconnect_ws';
const config = { entity_category: 'config' } as const;
const diagnostic = { entity_category: 'diagnostic' } as const;

/** The operation state's options (sensor.py:1037-1039: the appliance's enum, lowercased). */
const OPERATION = {
  device_class: 'enum',
  options: [
    'inactive',
    'ready',
    'delayedstart',
    'run',
    'pause',
    'actionrequired',
    'finished',
    'error',
    'aborting',
  ],
};
/** An event sensor's state among its options, the last fine (sensor.py:1126-1136). */
const among = (options: readonly string[]) => ({ device_class: 'enum', options: [...options] });
/** A duration in the hours Home Assistant shows it in (sensor.py:525-585, suggested hours). */
const HOURS = { device_class: 'duration', unit_of_measurement: 'h' };
const PERCENT = { unit_of_measurement: '%' };
/** Its programme select: the programmes it offers, the one chosen. */
const programmes = (options: readonly string[]) => ({ options: [...options] });
/** The energy it has used all its years (sensor.py:621-628), in the kWh Home Assistant suggests. */
const METER = {
  device_class: 'energy',
  unit_of_measurement: 'kWh',
  state_class: 'total_increasing',
};
/** A problem sensor at rest (sensor.py:1146-1200): "ok" first, then what it may say. */
const PROBLEM = among(['ok', 'aqua_stop', 'low_water_pressure', 'program_aborted']);

/** A Siemens dishwasher on Eco 50, its main wash under way: its salt nearly out, its rinse aid out. */
export const hclDishwasher: FixtureAt = () => {
  const e = entriesFor(PLATFORM, 'hcl-dish');
  return {
    title: 'Home Connect Local dishwasher, main wash, rinse aid out',
    platform: PLATFORM,
    device: device('hcl-dish', 'Geschirrspüler EG', 'SN87YX03CE', 'Siemens'),
    entities: [
      e('sensor.geschirrspuler_eg_betriebszustand', 'sensor_operation_state'),
      e('sensor.geschirrspuler_eg_programmphase', 'sensor_program_phase'),
      e('sensor.geschirrspuler_eg_verbleibende_programmlaufzeit', 'sensor_remaining_program_time'),
      e('sensor.geschirrspuler_eg_programmfortschritt', 'sensor_program_progress'),
      e('binary_sensor.geschirrspuler_eg_tur', 'binary_sensor_door_state'),
      e(
        'binary_sensor.geschirrspuler_eg_fernstart_erlaubt',
        'binary_remote_start_allowed',
        diagnostic,
      ),
      e('select.geschirrspuler_eg_ausgewahltes_programm', 'select_program'),
      e('button.geschirrspuler_eg_start', 'button_start_program'),
      e('button.geschirrspuler_eg_pause', 'button_pause_program'),
      e('button.geschirrspuler_eg_fortsetzen', 'button_resume_program'),
      e('button.geschirrspuler_eg_abbrechen', 'button_abort_program'),
      e('switch.geschirrspuler_eg_einschalter', 'switch_power_state'),
      e('sensor.geschirrspuler_eg_salz', 'sensor_salt'),
      e('sensor.geschirrspuler_eg_klarspuler', 'sensor_rinse_aid'),
      e(
        'binary_sensor.geschirrspuler_eg_maschinenreinigung',
        'binary_sensor_machinecarereminder',
        diagnostic,
      ),
      e('sensor.geschirrspuler_eg_problem', 'sensor_problem'),
      e('sensor.geschirrspuler_eg_energieverbrauch', 'sensor_energy_consumed'),
    ],
    states: [
      ['sensor.geschirrspuler_eg_betriebszustand', 'run', OPERATION, 52 * 60],
      [
        'sensor.geschirrspuler_eg_programmphase',
        'mainwash',
        among(['none', 'prerinse', 'mainwash', 'finalrinse', 'drying']),
        20 * 60,
      ],
      ['sensor.geschirrspuler_eg_verbleibende_programmlaufzeit', '0.95', HOURS],
      ['sensor.geschirrspuler_eg_programmfortschritt', '48', PERCENT],
      ['binary_sensor.geschirrspuler_eg_tur', 'off', { device_class: 'door' }, 53 * 60],
      ['binary_sensor.geschirrspuler_eg_fernstart_erlaubt', 'on'],
      [
        'select.geschirrspuler_eg_ausgewahltes_programm',
        'dishcare_dishwasher_program_eco50',
        programmes([
          'dishcare_dishwasher_program_auto2',
          'dishcare_dishwasher_program_eco50',
          'dishcare_dishwasher_program_quick45',
          'dishcare_dishwasher_program_intensiv70',
        ]),
      ],
      ['button.geschirrspuler_eg_start', 'unknown'],
      ['button.geschirrspuler_eg_pause', 'unknown'],
      ['button.geschirrspuler_eg_fortsetzen', 'unknown'],
      ['button.geschirrspuler_eg_abbrechen', 'unknown'],
      ['switch.geschirrspuler_eg_einschalter', 'on'],
      ['sensor.geschirrspuler_eg_salz', 'nearly_empty', among(['empty', 'nearly_empty', 'full'])],
      [
        'sensor.geschirrspuler_eg_klarspuler',
        'empty',
        among(['empty', 'nearly_empty', 'full']),
        3 * 3600,
      ],
      ['binary_sensor.geschirrspuler_eg_maschinenreinigung', 'off', { device_class: 'problem' }],
      ['sensor.geschirrspuler_eg_problem', 'ok', PROBLEM],
      ['sensor.geschirrspuler_eg_energieverbrauch', '214.73', METER],
    ],
    expected: {
      kind: 'dishwasher',
      status: 'running',
      listed: true,
      roles: {
        state: 'sensor.geschirrspuler_eg_betriebszustand',
        phase: 'sensor.geschirrspuler_eg_programmphase',
        remaining: 'sensor.geschirrspuler_eg_verbleibende_programmlaufzeit',
        progress: 'sensor.geschirrspuler_eg_programmfortschritt',
        door: 'binary_sensor.geschirrspuler_eg_tur',
        remote: 'binary_sensor.geschirrspuler_eg_fernstart_erlaubt',
        program: 'select.geschirrspuler_eg_ausgewahltes_programm',
        start: 'button.geschirrspuler_eg_start',
        pause: 'button.geschirrspuler_eg_pause',
        resume: 'button.geschirrspuler_eg_fortsetzen',
        stop: 'button.geschirrspuler_eg_abbrechen',
        power: 'switch.geschirrspuler_eg_einschalter',
        error: 'sensor.geschirrspuler_eg_problem',
        energy: 'sensor.geschirrspuler_eg_energieverbrauch',
      },
    },
  };
};

/** A Bosch washer at rest on Cotton 40 °C, its door a sensor of four states, its first i-DOS tank running low. */
export const hclWasher: FixtureAt = () => {
  const e = entriesFor(PLATFORM, 'hcl-washer');
  return {
    title: 'Home Connect Local washer, ready, i-DOS low',
    platform: PLATFORM,
    device: device('hcl-washer', 'Waschmaschine Waschküche', 'WGB256090', 'Bosch'),
    entities: [
      e('sensor.waschmaschine_waschkuche_betriebszustand', 'sensor_operation_state'),
      e('sensor.waschmaschine_waschkuche_tur', 'sensor_door_state'),
      e(
        'binary_sensor.waschmaschine_waschkuche_fernstart_erlaubt',
        'binary_remote_start_allowed',
        diagnostic,
      ),
      e('select.waschmaschine_waschkuche_ausgewahltes_programm', 'select_program'),
      e('select.waschmaschine_waschkuche_waschtemperatur', 'select_laundry_option_temperature'),
      e('select.waschmaschine_waschkuche_schleudergeschwindigkeit', 'select_laundry_spin_speed'),
      e('button.waschmaschine_waschkuche_start', 'button_start_program'),
      e('button.waschmaschine_waschkuche_pause', 'button_pause_program'),
      e('button.waschmaschine_waschkuche_fortsetzen', 'button_resume_program'),
      e('button.waschmaschine_waschkuche_abbrechen', 'button_abort_program'),
      e('switch.waschmaschine_waschkuche_einschalter', 'switch_power_state'),
      e(
        'switch.waschmaschine_waschkuche_i_dos_flussigwaschmittel_behalter_1',
        'switch_laundry_idos1_active',
      ),
      e(
        'binary_sensor.waschmaschine_waschkuche_i_dos_1_niedrig',
        'binary_sensor_idos1_fill_level_poor',
        diagnostic,
      ),
      e(
        'binary_sensor.waschmaschine_waschkuche_i_dos_2_niedrig',
        'binary_sensor_idos2_fill_level_poor',
        diagnostic,
      ),
      e('sensor.waschmaschine_waschkuche_energieverbrauch', 'sensor_energy_consumed'),
    ],
    states: [
      ['sensor.waschmaschine_waschkuche_betriebszustand', 'ready', OPERATION],
      [
        'sensor.waschmaschine_waschkuche_tur',
        'closed',
        among(['open', 'closed', 'locked', 'ajar']),
      ],
      ['binary_sensor.waschmaschine_waschkuche_fernstart_erlaubt', 'on'],
      [
        'select.waschmaschine_waschkuche_ausgewahltes_programm',
        'laundrycare_washer_program_cotton',
        programmes([
          'laundrycare_washer_program_cotton',
          'laundrycare_washer_program_easycare',
          'laundrycare_washer_program_mix',
          'laundrycare_washer_program_wool',
        ]),
      ],
      [
        'select.waschmaschine_waschkuche_waschtemperatur',
        'gc40',
        { options: ['cold', 'gc20', 'gc30', 'gc40', 'gc60', 'gc90'] },
      ],
      [
        'select.waschmaschine_waschkuche_schleudergeschwindigkeit',
        'rpm1400',
        { options: ['off', 'rpm400', 'rpm800', 'rpm1000', 'rpm1200', 'rpm1400'] },
      ],
      ['button.waschmaschine_waschkuche_start', 'unknown'],
      ['button.waschmaschine_waschkuche_pause', 'unknown'],
      ['button.waschmaschine_waschkuche_fortsetzen', 'unknown'],
      ['button.waschmaschine_waschkuche_abbrechen', 'unknown'],
      ['switch.waschmaschine_waschkuche_einschalter', 'on'],
      ['switch.waschmaschine_waschkuche_i_dos_flussigwaschmittel_behalter_1', 'on'],
      [
        'binary_sensor.waschmaschine_waschkuche_i_dos_1_niedrig',
        'on',
        { device_class: 'problem' },
        26 * 3600,
      ],
      [
        'binary_sensor.waschmaschine_waschkuche_i_dos_2_niedrig',
        'off',
        { device_class: 'problem' },
      ],
      ['sensor.waschmaschine_waschkuche_energieverbrauch', '388.4', METER],
    ],
    expected: {
      kind: 'washer',
      status: 'idle',
      listed: true,
      roles: {
        state: 'sensor.waschmaschine_waschkuche_betriebszustand',
        door: 'sensor.waschmaschine_waschkuche_tur',
        program: 'select.waschmaschine_waschkuche_ausgewahltes_programm',
        wash_temperature: 'select.waschmaschine_waschkuche_waschtemperatur',
        spin: 'select.waschmaschine_waschkuche_schleudergeschwindigkeit',
        start: 'button.waschmaschine_waschkuche_start',
      },
    },
  };
};

/** A Bosch dryer drying cottons to cupboard dry, three quarters of an hour left. */
export const hclDryer: FixtureAt = () => {
  const e = entriesFor(PLATFORM, 'hcl-dryer');
  return {
    title: 'Home Connect Local dryer, drying',
    platform: PLATFORM,
    device: device('hcl-dryer', 'Wäschetrockner', 'WTX87MA9', 'Bosch'),
    entities: [
      e('sensor.waschetrockner_betriebszustand', 'sensor_operation_state'),
      e('sensor.waschetrockner_prozessphase', 'sensor_dryer_process_phase'),
      e('sensor.waschetrockner_verbleibende_programmlaufzeit', 'sensor_remaining_program_time'),
      e('sensor.waschetrockner_programmfortschritt', 'sensor_program_progress'),
      e('select.waschetrockner_ausgewahltes_programm', 'select_program'),
      e('select.waschetrockner_trockenziel', 'select_laundry_drying_target'),
      e('binary_sensor.waschetrockner_tur', 'binary_sensor_door_state'),
      e('button.waschetrockner_start', 'button_start_program'),
      e('button.waschetrockner_pause', 'button_pause_program'),
      e('button.waschetrockner_abbrechen', 'button_abort_program'),
      e('switch.waschetrockner_einschalter', 'switch_power_state'),
      e('binary_sensor.waschetrockner_flusenfilter', 'binary_sensor_lint_filter_full', diagnostic),
    ],
    states: [
      ['sensor.waschetrockner_betriebszustand', 'run', OPERATION, 61 * 60],
      ['sensor.waschetrockner_prozessphase', 'drying', { device_class: 'enum' }, 55 * 60],
      ['sensor.waschetrockner_verbleibende_programmlaufzeit', '0.75', HOURS],
      ['sensor.waschetrockner_programmfortschritt', '57', PERCENT],
      [
        'select.waschetrockner_ausgewahltes_programm',
        'laundrycare_dryer_program_cotton',
        programmes([
          'laundrycare_dryer_program_cotton',
          'laundrycare_dryer_program_synthetic',
          'laundrycare_dryer_program_mix',
        ]),
      ],
      [
        'select.waschetrockner_trockenziel',
        'cupboarddry',
        { options: ['irondry', 'gentledry', 'cupboarddry', 'cupboarddryplus', 'extradry'] },
      ],
      ['binary_sensor.waschetrockner_tur', 'off', { device_class: 'door' }, 62 * 60],
      ['button.waschetrockner_start', 'unknown'],
      ['button.waschetrockner_pause', 'unknown'],
      ['button.waschetrockner_abbrechen', 'unknown'],
      ['switch.waschetrockner_einschalter', 'on'],
      ['binary_sensor.waschetrockner_flusenfilter', 'off', { device_class: 'problem' }],
    ],
    expected: {
      kind: 'dryer',
      status: 'running',
      listed: true,
      roles: {
        phase: 'sensor.waschetrockner_prozessphase',
        dryness: 'select.waschetrockner_trockenziel',
      },
    },
  };
};

/** A Bosch oven heating on 3D hot air to 180 °C, 142 °C inside, its cavity's light off. */
export const hclOven: FixtureAt = () => {
  const e = entriesFor(PLATFORM, 'hcl-oven');
  return {
    title: 'Home Connect Local oven, heating',
    platform: PLATFORM,
    device: device('hcl-oven', 'Einbaubackofen', 'HBG7764B1', 'Bosch'),
    entities: [
      e('sensor.einbaubackofen_betriebszustand', 'sensor_operation_state'),
      e('sensor.einbaubackofen_aktuelle_temperatur', 'sensor_oven_current_temperature'),
      e('number.einbaubackofen_sollwert_temperatur', 'number_oven_setpoint_temperature'),
      e('binary_sensor.einbaubackofen_vorheizen_beendet', 'binary_sensor_oven_preheat_finished'),
      e('select.einbaubackofen_ausgewahltes_programm', 'select_program'),
      e('light.einbaubackofen_garraumlicht', 'light_oven_cavity'),
      e('binary_sensor.einbaubackofen_tur', 'binary_sensor_door_state'),
      e(
        'binary_sensor.einbaubackofen_fernstart_erlaubt',
        'binary_remote_start_allowed',
        diagnostic,
      ),
      e('button.einbaubackofen_start', 'button_start_program'),
      e('button.einbaubackofen_abbrechen', 'button_abort_program'),
      e('switch.einbaubackofen_einschalter', 'switch_power_state'),
    ],
    states: [
      ['sensor.einbaubackofen_betriebszustand', 'run', OPERATION, 9 * 60],
      [
        'sensor.einbaubackofen_aktuelle_temperatur',
        '142',
        { device_class: 'temperature', unit_of_measurement: '°C' },
      ],
      [
        'number.einbaubackofen_sollwert_temperatur',
        '180',
        { device_class: 'temperature', unit_of_measurement: '°C', min: 30, max: 275, step: 5 },
      ],
      ['binary_sensor.einbaubackofen_vorheizen_beendet', 'off'],
      [
        'select.einbaubackofen_ausgewahltes_programm',
        'cooking_oven_program_heatingmode_3dhotair',
        programmes([
          'cooking_oven_program_heatingmode_3dhotair',
          'cooking_oven_program_heatingmode_hotair',
          'cooking_oven_program_heatingmode_pizzasetting',
          'cooking_oven_program_heatingmode_hotairgrilling',
        ]),
      ],
      ['light.einbaubackofen_garraumlicht', 'off'],
      ['binary_sensor.einbaubackofen_tur', 'off', { device_class: 'door' }],
      ['binary_sensor.einbaubackofen_fernstart_erlaubt', 'on'],
      ['button.einbaubackofen_start', 'unknown'],
      ['button.einbaubackofen_abbrechen', 'unknown'],
      ['switch.einbaubackofen_einschalter', 'on'],
    ],
    expected: {
      kind: 'oven',
      status: 'running',
      listed: true,
      roles: {
        temperature: 'sensor.einbaubackofen_aktuelle_temperatur',
        target: 'number.einbaubackofen_sollwert_temperatur',
        preheated: 'binary_sensor.einbaubackofen_vorheizen_beendet',
        light: 'light.einbaubackofen_garraumlicht',
        start: 'button.einbaubackofen_start',
        stop: 'button.einbaubackofen_abbrechen',
      },
    },
  };
};

/** A Bosch fridge freezer: its two setpoints, the fridge's door open three minutes, super cooling. */
export const hclFridge: FixtureAt = () => {
  const e = entriesFor(PLATFORM, 'hcl-fridge');
  const setpoint = (min: number, max: number): Record<string, unknown> => ({
    device_class: 'temperature',
    unit_of_measurement: '°C',
    min,
    max,
    step: 1,
  });
  return {
    title: 'Home Connect Local fridge freezer, its door open three minutes',
    platform: PLATFORM,
    device: device('hcl-fridge', 'Kühlschrank Küche', 'KGN49AIBT', 'Bosch'),
    entities: [
      // its own words, "Kühlschank" as it spells them (translations/de.json)
      e('number.kuhlschrank_kuche_temperature_kuhlschank', 'number_setpoint_refrigerator'),
      e('number.kuhlschrank_kuche_temperatur_gefrierschrank', 'number_setpoint_freezer'),
      e('binary_sensor.kuhlschrank_kuche_kuhlschranktur', 'binary_sensor_fridge_door_state'),
      e('binary_sensor.kuhlschrank_kuche_gefrierschranktur', 'binary_sensor_freezer_door_state'),
      e('switch.kuhlschrank_kuche_super_modus_kuhlschrank', 'switch_super_refrigerator'),
      e('switch.kuhlschrank_kuche_super_modus_gefrierschrank', 'switch_super_freezer'),
      e('switch.kuhlschrank_kuche_eco_modus', 'switch_refrigerator_eco'),
      e('switch.kuhlschrank_kuche_urlaubsmodus', 'switch_refrigerator_vacation'),
      e('light.kuhlschrank_kuche_innenbeleuchtung', 'light_internal', config),
    ],
    states: [
      ['number.kuhlschrank_kuche_temperature_kuhlschank', '4', setpoint(2, 8)],
      ['number.kuhlschrank_kuche_temperatur_gefrierschrank', '-18', setpoint(-24, -16)],
      ['binary_sensor.kuhlschrank_kuche_kuhlschranktur', 'on', { device_class: 'door' }, 180],
      ['binary_sensor.kuhlschrank_kuche_gefrierschranktur', 'off', { device_class: 'door' }],
      ['switch.kuhlschrank_kuche_super_modus_kuhlschrank', 'on'],
      ['switch.kuhlschrank_kuche_super_modus_gefrierschrank', 'off'],
      ['switch.kuhlschrank_kuche_eco_modus', 'off'],
      ['switch.kuhlschrank_kuche_urlaubsmodus', 'off'],
      ['light.kuhlschrank_kuche_innenbeleuchtung', 'off'],
    ],
    expected: { kind: 'fridge', listed: true },
  };
};

/** A Siemens coffee machine at rest: its water tank nearly empty, descaling due. */
export const hclCoffee: FixtureAt = () => {
  const e = entriesFor(PLATFORM, 'hcl-coffee');
  return {
    title: 'Home Connect Local coffee machine, descaling due',
    platform: PLATFORM,
    device: device('hcl-coffee', 'Kaffeevollautomat Büro', 'TI9578X1DE', 'Siemens'),
    entities: [
      e('sensor.kaffeevollautomat_buro_betriebszustand', 'sensor_operation_state'),
      e('select.kaffeevollautomat_buro_ausgewahltes_programm', 'select_program'),
      e('button.kaffeevollautomat_buro_start', 'button_start_program'),
      e('switch.kaffeevollautomat_buro_einschalter', 'switch_power_state'),
      e('sensor.kaffeevollautomat_buro_wassertank', 'sensor_water_tank'),
      e('sensor.kaffeevollautomat_buro_auffangschale', 'sensor_drip_tray'),
      e('sensor.kaffeevollautomat_buro_entkalken', 'sensor_coffee_descaling'),
      e(
        'binary_sensor.kaffeevollautomat_buro_reinigung_fallig',
        'binary_sensor_coffee_cleaning_due',
      ),
    ],
    states: [
      ['sensor.kaffeevollautomat_buro_betriebszustand', 'ready', OPERATION],
      [
        'select.kaffeevollautomat_buro_ausgewahltes_programm',
        'consumerproducts_coffeemaker_program_beverage_espresso',
        programmes([
          'consumerproducts_coffeemaker_program_beverage_espresso',
          'consumerproducts_coffeemaker_program_beverage_coffee',
          'consumerproducts_coffeemaker_program_beverage_cappuccino',
          'consumerproducts_coffeemaker_program_beverage_lattemacchiato',
        ]),
      ],
      ['button.kaffeevollautomat_buro_start', 'unknown'],
      ['switch.kaffeevollautomat_buro_einschalter', 'on'],
      [
        'sensor.kaffeevollautomat_buro_wassertank',
        'nearly_empty',
        among(['empty', 'nearly_empty', 'not_inserted', 'full']),
        40 * 60,
      ],
      ['sensor.kaffeevollautomat_buro_auffangschale', 'ok', among(['full', 'not_inserted', 'ok'])],
      [
        'sensor.kaffeevollautomat_buro_entkalken',
        'due',
        among(['blocked', 'overdue', 'due', 'ok']),
        2 * 24 * 3600,
      ],
      ['binary_sensor.kaffeevollautomat_buro_reinigung_fallig', 'off', { device_class: 'problem' }],
    ],
    expected: { kind: 'coffee', status: 'idle', listed: true },
  };
};

/** Every Home Connect Local appliance at a moment, alone in their house. */
export const homeConnectLocalFixtures = (now: number): readonly ApplianceFixture[] => [
  hclDishwasher(now),
  hclWasher(now),
  hclDryer(now),
  hclOven(now),
  hclFridge(now),
  hclCoffee(now),
];
