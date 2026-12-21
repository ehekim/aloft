import { loadESP32Model } from '../../scene.js';

export async function buildModel(partsData) {
  const { rootGroup, partNodes } = await loadESP32Model(partsData);
  return {
    rootGroup,
    partNodes,
    animHooks: null
  };
}
