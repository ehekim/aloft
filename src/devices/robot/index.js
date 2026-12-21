import device from './device.json';
import partsData from './parts.json';
import explodePresets from './explode.json';
import partLessonMap from './partLessonMap.json';
import signalPaths from './signalPaths.json';
import { buildModel } from './buildModel.js';

export const SOUND_MATERIALS = {
  rob_chassis: { profil: 'plastik', perde: 0.72 },
  rob_top_deck: { profil: 'plastik', perde: 0.8 },
  rob_standoffs: { profil: 'metal_pin', perde: 1.24 },
  rob_wheel_l: { profil: 'kaucuk', perde: 0.85 },
  rob_wheel_r: { profil: 'kaucuk', perde: 0.87 },
  rob_caster: { profil: 'metal_pin', perde: 1.08 },
  rob_motor_l: { profil: 'shield_can', perde: 0.92 },
  rob_motor_r: { profil: 'shield_can', perde: 0.94 },
  rob_brain: { profil: 'pcb', perde: 1.0 },
  rob_driver: { profil: 'shield_can', perde: 1.04 },
  rob_ultrasonic: { profil: 'metal_pin', perde: 1.22 },
  rob_sensor_bracket: { profil: 'plastik', perde: 1.08 },
  rob_battery_pack: { profil: 'plastik', perde: 0.74 },
  rob_power_switch: { profil: 'buton', perde: 1.05 },
  rob_status_led: { profil: 'led', perde: 1.15 },
  rob_wire_harness: { profil: 'kaucuk', perde: 1.15 }
};

export default {
  id: device.id,
  device,
  partsData,
  explodePresets,
  partLessonMap,
  signalPaths,
  soundMaterials: SOUND_MATERIALS,
  buildModel
};
