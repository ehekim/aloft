import device from './device.json';
import partsData from './parts.json';
import explodePresets from './explode.json';
import partLessonMap from './partLessonMap.json';
import signalPaths from './signalPaths.json';
import { SOUND_MATERIALS as CAR_SOUND } from '../rc-car/index.js';
import { SOUND_MATERIALS as REM_SOUND } from '../rc-remote/index.js';
import { buildModel } from './buildModel.js';

export const SOUND_MATERIALS = {
  ...CAR_SOUND,
  ...REM_SOUND,
  pair_remote: { profil: 'plastik', perde: 0.8 },
  pair_car: { profil: 'plastik', perde: 0.72 }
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
