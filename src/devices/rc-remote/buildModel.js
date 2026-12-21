/**
 * Aloft — RC Kumanda Prosedürel 3B Modeli (temsili, hafif bütçe)
 */

import * as THREE from 'three';
import {
  createStudioMaterials,
  createRoundedBox,
  createParametricPcb,
  createIcPackage,
  createAntennaWire,
  createBatteryPack,
  createTactButton,
  createSlideSwitch,
  createLedPart,
  createJoystickSubParts
} from '../shared/primitives.js';

function populateJoystick(parentGroup, prefix, mats, register) {
  const { gimbal, potX, potY, spring, stick } = createJoystickSubParts(mats);
  const gNode = register(`${prefix}_gimbal`, parentGroup);
  gNode.add(gimbal);

  const pxNode = register(`${prefix}_potx`, parentGroup);
  pxNode.position.set(prefix.endsWith('l') ? 0.42 : -0.42, 0.02, 0);
  pxNode.add(potX);

  const pyNode = register(`${prefix}_poty`, parentGroup);
  pyNode.position.set(0, 0.02, -0.42);
  pyNode.add(potY);

  const spNode = register(`${prefix}_spring`, parentGroup);
  spNode.position.set(0, 0.14, 0);
  spNode.add(spring);

  const stNode = register(`${prefix}_stick`, parentGroup);
  stNode.position.set(0, 0.12, 0);
  stNode.add(stick);

  return stNode;
}

export async function buildModel() {
  const mats = createStudioMaterials();
  const rootGroup = new THREE.Group();
  rootGroup.name = 'rc_remote';
  const partNodes = new Map();
  partNodes.set('rc_remote', rootGroup);

  const register = (id, parent = rootGroup) => {
    const g = new THREE.Group();
    g.name = id;
    parent.add(g);
    partNodes.set(id, g);
    return g;
  };

  // Üst ve alt kabuk
  const top = register('rem_top_shell');
  const face = createRoundedBox(3.35, 0.24, 1.92, 0.34, mats.shellLight);
  face.position.y = 0.28;
  const trim = createRoundedBox(0.95, 0.08, 0.65, 0.12, mats.shellAccent);
  trim.position.set(0, 0.42, -0.48);
  const bezelGeo = new THREE.TorusGeometry(0.32, 0.04, 8, 20);
  bezelGeo.rotateX(Math.PI / 2);
  const bezelL = new THREE.Mesh(bezelGeo, mats.shellDark);
  bezelL.position.set(-0.92, 0.42, 0.08);
  const bezelR = new THREE.Mesh(bezelGeo, mats.shellDark);
  bezelR.position.set(0.92, 0.42, 0.08);
  top.add(face, trim, bezelL, bezelR);

  const bottom = register('rem_bottom_shell');
  const back = createRoundedBox(3.32, 0.44, 1.88, 0.34, mats.shellDark);
  back.position.y = -0.22;
  const gripL = createRoundedBox(0.54, 0.48, 0.88, 0.22, mats.rubber);
  gripL.position.set(-1.46, -0.28, 0.66);
  const gripR = createRoundedBox(0.54, 0.48, 0.88, 0.22, mats.rubber);
  gripR.position.set(1.46, -0.28, 0.66);
  bottom.add(back, gripL, gripR);

  // Ana verici PCB
  const pcb = register('rem_pcb');
  pcb.position.set(0, -0.02, 0.04);
  pcb.add(createParametricPcb(2.68, 0.06, 1.38, { baseColor: '#214c70', label: 'VERICI', subLabel: 'TEMSILI' }));

  // Joystick'ler (Seviye 2)
  const joyL = register('rem_joy_left');
  joyL.position.set(-0.92, 0.04, 0.08);
  const stickL = populateJoystick(joyL, 'rem_joy_l', mats, register);

  const joyR = register('rem_joy_right');
  joyR.position.set(0.92, 0.04, 0.08);
  const stickR = populateJoystick(joyR, 'rem_joy_r', mats, register);

  // İşlemci ve verici modülü
  const mcu = register('rem_mcu_ic');
  mcu.position.set(-0.18, 0.08, 0.24);
  mcu.add(createIcPackage(0.38, 0.08, 0.38, mats, { pinsPerSide: 4 }));

  const tx = register('rem_tx_module');
  tx.position.set(0.18, 0.1, -0.34);
  const txBoard = createRoundedBox(0.58, 0.08, 0.44, 0.03, mats.pcbGreen);
  const txCan = createRoundedBox(0.36, 0.09, 0.3, 0.02, mats.metal);
  txCan.position.y = 0.06;
  tx.add(txBoard, txCan);

  // Anten
  const ant = register('rem_antenna');
  ant.position.set(0.18, 0.18, -0.96);
  ant.rotation.x = -Math.PI / 2;
  ant.add(createAntennaWire(1.05, mats));

  // Yardımcı butonlar
  const btns = register('rem_buttons');
  const b1 = createTactButton(mats);
  b1.position.set(-0.22, 0.4, 0.44);
  const b2 = createTactButton(mats);
  b2.position.set(0.22, 0.4, 0.44);
  btns.add(b1, b2);

  // Güç anahtarı
  const sw = register('rem_power_switch');
  sw.position.set(1.36, 0.06, -0.92);
  sw.add(createSlideSwitch(mats));

  // Durum LED'i
  const led = register('rem_status_led');
  led.position.set(0, 0.42, -0.18);
  led.add(createLedPart(mats.ledGreen, mats));

  // Pil yuvası
  const bat = register('rem_battery_pack');
  bat.position.set(0, -0.34, 0.02);
  bat.rotation.y = Math.PI / 2;
  const { holder, cellsGroup } = createBatteryPack(2, mats);
  holder.scale.set(0.84, 0.72, 0.88);
  cellsGroup.scale.set(0.84, 0.72, 0.88);
  bat.add(holder, cellsGroup);

  return {
    rootGroup,
    partNodes,
    animHooks: {
      setJoystick(x = 0, y = 0) {
        const cx = Math.max(-1, Math.min(1, Number(x) || 0));
        const cy = Math.max(-1, Math.min(1, Number(y) || 0));
        stickL.rotation.x = -cy * 0.42;
        stickL.rotation.z = -cx * 0.16;
        stickR.rotation.z = -cx * 0.42;
      },
      update() {}
    }
  };
}
