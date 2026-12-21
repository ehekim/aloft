import device from './device.json';
import partsData from './parts.json';
import explodePresets from './explode.json';
import partLessonMap from './partLessonMap.json';
import signalPaths from './signalPaths.json';
import { buildModel } from './buildModel.js';

export const SOUND_MATERIALS = {
  rc_body_shell: { profil: 'plastik', perde: 0.72 },
  rc_chassis: { profil: 'plastik', perde: 0.65 },
  rc_wheel_fl: { profil: 'kaucuk', perde: 0.88 },
  rc_wheel_fr: { profil: 'kaucuk', perde: 0.9 },
  rc_wheel_rl: { profil: 'kaucuk', perde: 0.82 },
  rc_wheel_rr: { profil: 'kaucuk', perde: 0.84 },
  rc_drive_left: { profil: 'shield_can', perde: 0.78 },
  rc_drive_right: { profil: 'shield_can', perde: 0.8 },
  rc_motor_l: { profil: 'shield_can', perde: 0.96 },
  rc_motor_r: { profil: 'shield_can', perde: 0.98 },
  rc_gearbox_l: { profil: 'plastik', perde: 1.04 },
  rc_gearbox_r: { profil: 'plastik', perde: 1.06 },
  rc_control_board: { profil: 'pcb', perde: 0.92 },
  rc_pcb: { profil: 'pcb', perde: 0.95 },
  rc_receiver_ic: { profil: 'metal_pin', perde: 1.15 },
  rc_mcu_ic: { profil: 'metal_pin', perde: 1.18 },
  rc_hbridge_ic: { profil: 'shield_can', perde: 1.12 },
  rc_battery_pack: { profil: 'plastik', perde: 0.74 },
  rc_power_switch: { profil: 'buton', perde: 1.05 },
  rc_antenna: { profil: 'metal_pin', perde: 1.25 },
  rc_wire_harness: { profil: 'kaucuk', perde: 1.15 },
  rc_front_lights: { profil: 'led', perde: 1.1 }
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
