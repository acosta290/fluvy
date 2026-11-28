import { device, entriesFor, type ApplianceFixture, type FixtureAt } from './house.js';

/*
 * What conditions a room's air (#278), as an English house has it: an air conditioner on its own integration (ESPHome
 * running a Midea dongle: its thermostat, which tells what it is doing, its outdoor reading and its power), an oil-filled
 * heater on a smart plug run by a generic thermostat (Home Assistant's own helper, a climate with no device of its
 * own), and a fan heater on a plug alone. None of them is an appliance until a card says what it is (`kind:
 * air_conditioner`, `kind: heater`): the house's search lists none of them, and a thermostat stays the Thermostats
 * card's. Kept out of `allFixtures`, so the sheets and the house-wide tests that read every appliance are unchanged.
 */

/** A thermostat's `supported_features`: a target, a fan's speed, a preset, a swing, its own off and on. */
const TARGET = 1;
const FAN = 8;
const PRESET = 16;
const SWING = 32;
const OFF = 128;
const ON = 256;

/** The living room's air conditioner, cooling the room from 26.5 °C to 23 °C, its compressor drawing 820 W. */
export const livingRoomAc: FixtureAt = () => {
  const e = entriesFor('esphome', 'ac-living');
  return {
    title: 'An air conditioner',
    platform: 'esphome',
    device: device('ac-living', 'Living room AC', 'esp01_1m', 'Espressif'),
    entities: [
      e('climate.living_room_ac'),
      e('sensor.living_room_ac_outdoor_temperature'),
      e('sensor.living_room_ac_power_usage'),
      e('switch.living_room_ac_beeper', undefined, { entity_category: 'config' }),
    ],
    states: [
      [
        'climate.living_room_ac',
        'cool',
        {
          hvac_modes: ['off', 'heat_cool', 'cool', 'dry', 'fan_only', 'heat'],
          hvac_action: 'cooling',
          current_temperature: 26.5,
          temperature: 23,
          min_temp: 17,
          max_temp: 30,
          target_temp_step: 0.5,
          current_humidity: 54,
          fan_modes: ['auto', 'low', 'medium', 'high'],
          fan_mode: 'auto',
          preset_modes: ['none', 'eco', 'boost', 'sleep'],
          preset_mode: 'none',
          swing_modes: ['off', 'vertical'],
          swing_mode: 'vertical',
          friendly_name: 'Living room AC',
          supported_features: TARGET | FAN | PRESET | SWING | OFF | ON,
        },
        2400,
      ],
      [
        'sensor.living_room_ac_outdoor_temperature',
        '31.5',
        { device_class: 'temperature', unit_of_measurement: '°C', state_class: 'measurement' },
      ],
      [
        'sensor.living_room_ac_power_usage',
        '820',
        { device_class: 'power', unit_of_measurement: 'W', state_class: 'measurement' },
      ],
      ['switch.living_room_ac_beeper', 'off'],
    ],
    expected: { listed: false, roles: { climate: 'climate.living_room_ac' } },
  };
};

/**
 * The study's oil-filled heater on a Shelly plug, switched by a generic thermostat that holds the study at 20.5 °C (the
 * helper is no device's: a card names it as its entity, `device` the plug's). Heating for 25 minutes, drawing 1480 W.
 */
export const studyHeater: FixtureAt = () => {
  const e = entriesFor('shelly', 'plug-study');
  return {
    title: 'A heater on a plug, run by a thermostat',
    platform: 'shelly',
    device: device('plug-study', 'Study heater', 'Shelly Plus Plug S', 'Shelly'),
    entities: [
      e('switch.study_heater'),
      e('sensor.study_heater_power'),
      e('sensor.study_heater_energy'),
      { entity_id: 'climate.study', platform: 'generic_thermostat' },
    ],
    states: [
      ['switch.study_heater', 'on', {}, 1500],
      [
        'sensor.study_heater_power',
        '1480',
        { device_class: 'power', unit_of_measurement: 'W', state_class: 'measurement' },
        1500,
      ],
      [
        'sensor.study_heater_energy',
        '316.4',
        { device_class: 'energy', unit_of_measurement: 'kWh', state_class: 'total_increasing' },
        60,
      ],
      [
        'climate.study',
        'heat',
        {
          hvac_modes: ['heat', 'off'],
          hvac_action: 'heating',
          current_temperature: 18.6,
          temperature: 20.5,
          min_temp: 7,
          max_temp: 35,
          target_temp_step: 0.5,
          preset_modes: ['none', 'away', 'comfort', 'eco'],
          preset_mode: 'comfort',
          friendly_name: 'Study',
          supported_features: TARGET | PRESET | OFF | ON,
        },
        1500,
      ],
    ],
    expected: {
      listed: false,
      roles: { power: 'switch.study_heater', watts: 'sensor.study_heater_power' },
    },
  };
};

/**
 * The bathroom's fan heater on a plug alone, switched on 20 minutes ago and drawing 2000 W: nothing but its power says
 * what it does.
 */
export const bathroomHeater: FixtureAt = () => {
  const e = entriesFor('shelly', 'plug-bathroom');
  return {
    title: 'A heater on a plug',
    platform: 'shelly',
    device: device('plug-bathroom', 'Bathroom heater', 'Shelly Plus Plug S', 'Shelly'),
    entities: [
      e('switch.bathroom_heater'),
      e('sensor.bathroom_heater_power'),
      e('sensor.bathroom_heater_energy'),
    ],
    states: [
      ['switch.bathroom_heater', 'on', {}, 1200],
      [
        'sensor.bathroom_heater_power',
        '2000',
        { device_class: 'power', unit_of_measurement: 'W', state_class: 'measurement' },
        1200,
      ],
      [
        'sensor.bathroom_heater_energy',
        '88.9',
        { device_class: 'energy', unit_of_measurement: 'kWh', state_class: 'total_increasing' },
        60,
      ],
    ],
    expected: {
      listed: false,
      roles: { power: 'switch.bathroom_heater', watts: 'sensor.bathroom_heater_power' },
    },
  };
};

/** The three, at a moment. */
export const climateFixtures = (now: number): readonly ApplianceFixture[] => [
  livingRoomAc(now),
  studyHeater(now),
  bathroomHeater(now),
];
