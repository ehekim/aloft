import device from './device.json';
import partsData from './parts.json';
import explodePresets from './explode.json';
import partLessonMap from './partLessonMap.json';
import signalPaths from './signalPaths.json';
import { buildModel } from './buildModel.js';

export default {
  id: device.id,
  device,
  partsData,
  explodePresets,
  partLessonMap,
  signalPaths,
  soundMaterials: {},
  buildModel
};
