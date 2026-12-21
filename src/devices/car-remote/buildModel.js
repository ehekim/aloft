/**
 * Aloft — Araba + Kumanda Eşleştirilmiş 3B Görünüm (<= 35.000 üçgen)
 *
 * RC Kumanda ve RC Araba modellerini yeniden kullanır, iç parça düğümlerini
 * `partNodes` içinde sinyal yolu animasyonu için korur.
 */

import * as THREE from 'three';
import { buildModel as buildRemote } from '../rc-remote/buildModel.js';
import { buildModel as buildCar } from '../rc-car/buildModel.js';

export async function buildModel() {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'car_remote_pair';
  const partNodes = new Map();
  partNodes.set('car_remote_pair', rootGroup);

  const remoteBuilt = await buildRemote();
  const carBuilt = await buildCar();

  const pairRemote = new THREE.Group();
  pairRemote.name = 'pair_remote';
  remoteBuilt.rootGroup.scale.setScalar(0.82);
  pairRemote.position.set(-2.35, 0.05, 0.25);
  pairRemote.rotation.y = 0.28;
  pairRemote.add(remoteBuilt.rootGroup);
  rootGroup.add(pairRemote);
  partNodes.set('pair_remote', pairRemote);

  const pairCar = new THREE.Group();
  pairCar.name = 'pair_car';
  carBuilt.rootGroup.scale.setScalar(0.86);
  pairCar.position.set(1.95, 0.12, 0);
  pairCar.rotation.y = -0.34;
  pairCar.add(carBuilt.rootGroup);
  rootGroup.add(pairCar);
  partNodes.set('pair_car', pairCar);

  // Sinyal yolu çizimi için iç bileşenleri partNodes haritasına aktar (ana patlatma listesi pair_remote/pair_car olarak kalır)
  for (const [id, node] of remoteBuilt.partNodes.entries()) {
    if (id !== 'rc_remote') partNodes.set(id, node);
  }
  for (const [id, node] of carBuilt.partNodes.entries()) {
    if (id !== 'rc_car') partNodes.set(id, node);
  }

  return {
    rootGroup,
    partNodes,
    animHooks: {
      setJoystick(x, y) {
        remoteBuilt.animHooks?.setJoystick?.(x, y);
      },
      setWheelSpeeds(l, r) {
        carBuilt.animHooks?.setWheelSpeeds?.(l, r);
      },
      update(dt) {
        remoteBuilt.animHooks?.update?.(dt);
        carBuilt.animHooks?.update?.(dt);
      }
    }
  };
}
