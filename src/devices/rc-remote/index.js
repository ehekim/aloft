import device from './device.json';
import partsData from './parts.json';
import explodePresets from './explode.json';
import partLessonMap from './partLessonMap.json';
import signalPaths from './signalPaths.json';
import { buildModel } from './buildModel.js';

export const SOUND_MATERIALS = {
  rem_top_shell: { profil: 'plastik', perde: 0.82 },
  rem_bottom_shell: { profil: 'plastik', perde: 0.76 },
  rem_joy_left: { profil: 'kaucuk', perde: 0.96 },
  rem_joy_right: { profil: 'kaucuk', perde: 0.98 },
  rem_joy_l_gimbal: { profil: 'plastik', perde: 1.05 },
  rem_joy_l_potx: { profil: 'metal_pin', perde: 1.2 },
  rem_joy_l_poty: { profil: 'metal_pin', perde: 1.22 },
  rem_joy_l_spring: { profil: 'metal_pin', perde: 1.32 },
  rem_joy_l_stick: { profil: 'kaucuk', perde: 1.08 },
  rem_joy_r_gimbal: { profil: 'plastik', perde: 1.06 },
  rem_joy_r_potx: { profil: 'metal_pin', perde: 1.2 },
  rem_joy_r_poty: { profil: 'metal_pin', perde: 1.22 },
  rem_joy_r_spring: { profil: 'metal_pin', perde: 1.32 },
  rem_joy_r_stick: { profil: 'kaucuk', perde: 1.08 },
  rem_pcb: { profil: 'pcb', perde: 0.92 },
  rem_mcu_ic: { profil: 'metal_pin', perde: 1.18 },
  rem_tx_module: { profil: 'shield_can', perde: 1.14 },
  rem_antenna: { profil: 'metal_pin', perde: 1.28 },
  rem_buttons: { profil: 'buton', perde: 1.1 },
  rem_power_switch: { profil: 'buton', perde: 1.02 },
  rem_status_led: { profil: 'led', perde: 1.15 },
  rem_battery_pack: { profil: 'plastik', perde: 0.78 }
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
