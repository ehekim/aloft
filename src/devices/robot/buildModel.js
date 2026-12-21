/**
 * Aloft — Engelden Kaçan Robot Prosedürel 3B Modeli (temsili, <= 20.000 üçgen)
 *
 * Çift katlı açık şasi, ultrasonik sensör, H-köprü sürücü ve tıklanınca tam
 * ESP32 cihazına inen küçültülmüş ESP32 beyin kartı.
 */

import * as THREE from 'three';
import {
  createStudioMaterials,
  createRoundedBox,
  createCylinderPart,
  createWheel,
  createParametricPcb,
  createIcPackage,
  createCableTube,
  createBatteryPack,
  createSlideSwitch,
  createLedPart
} from '../shared/primitives.js';

function createTtMotor(mats) {
  const g = new THREE.Group();
  const body = createRoundedBox(0.36, 0.34, 0.78, 0.05, mats.batteryCell);
  const can = createCylinderPart(0.14, 0.14, 0.36, 14, mats.metal);
  can.rotation.x = Math.PI / 2;
  can.position.z = -0.52;
  const shaft = createCylinderPart(0.055, 0.055, 0.62, 10, mats.shellLight);
  shaft.rotation.z = Math.PI / 2;
  shaft.position.z = 0.22;
  g.add(body, can, shaft);
  return g;
}

function createMiniEsp32(mats) {
  const g = new THREE.Group();
  const pcb = createParametricPcb(0.86, 0.06, 1.44, { baseColor: '#22272c', label: 'ESP32', subLabel: 'TIKLA' });
  const shield = createRoundedBox(0.56, 0.1, 0.56, 0.02, mats.metal);
  shield.position.set(0, 0.09, -0.26);
  const ant = createRoundedBox(0.5, 0.03, 0.2, 0.01, mats.copper);
  ant.position.set(0, 0.06, -0.62);
  const usb = createRoundedBox(0.24, 0.09, 0.18, 0.02, mats.metal);
  usb.position.set(0, 0.08, 0.68);
  const pinL = createRoundedBox(0.07, 0.08, 1.18, 0.01, mats.gold);
  pinL.position.set(-0.36, 0.04, 0.04);
  const pinR = createRoundedBox(0.07, 0.08, 1.18, 0.01, mats.gold);
  pinR.position.set(0.36, 0.04, 0.04);
  g.add(pcb, shield, ant, usb, pinL, pinR);
  return g;
}

function createUltrasonicModule(mats) {
  const g = new THREE.Group();
  const pcb = createParametricPcb(1.18, 0.06, 0.52, { baseColor: '#214c70', label: 'HC-SR04', subLabel: 'TEMSILI' });
  pcb.rotation.x = Math.PI / 2;
  const eyeGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.28, 18);
  eyeGeo.rotateX(Math.PI / 2);
  const eyeL = new THREE.Mesh(eyeGeo, mats.metal);
  eyeL.position.set(-0.31, 0, 0.18);
  const eyeR = new THREE.Mesh(eyeGeo, mats.metal);
  eyeR.position.set(0.31, 0, 0.18);
  const meshGeo = new THREE.CylinderGeometry(0.145, 0.145, 0.03, 16);
  meshGeo.rotateX(Math.PI / 2);
  const grillL = new THREE.Mesh(meshGeo, mats.shellDark);
  grillL.position.set(-0.31, 0, 0.31);
  const grillR = new THREE.Mesh(meshGeo, mats.shellDark);
  grillR.position.set(0.31, 0, 0.31);
  g.add(pcb, eyeL, eyeR, grillL, grillR);
  return g;
}

export async function buildModel() {
  const mats = createStudioMaterials();
  const rootGroup = new THREE.Group();
  rootGroup.name = 'robot_kit';
  const partNodes = new Map();
  partNodes.set('robot_kit', rootGroup);

  const register = (id, parent = rootGroup) => {
    const g = new THREE.Group();
    g.name = id;
    parent.add(g);
    partNodes.set(id, g);
    return g;
  };

  // Alt ve üst şasi
  const chassis = register('rob_chassis');
  const lowerPlate = createRoundedBox(2.02, 0.12, 2.95, 0.26, mats.chassis);
  lowerPlate.position.y = -0.18;
  chassis.add(lowerPlate);

  const topDeck = register('rob_top_deck');
  const upperPlate = createRoundedBox(1.88, 0.1, 2.65, 0.24, mats.shellLight);
  upperPlate.position.y = 0.56;
  topDeck.add(upperPlate);

  // Pirinç ara dikmeler (InstancedMesh)
  const standoffs = register('rob_standoffs');
  const postGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.68, 6);
  const posts = new THREE.InstancedMesh(postGeo, mats.gold, 4);
  const dummy = new THREE.Object3D();
  const coords = [
    [-0.74, 0.2, 0.92],
    [0.74, 0.2, 0.92],
    [-0.74, 0.2, -0.92],
    [0.74, 0.2, -0.92]
  ];
  coords.forEach(([x, y, z], i) => {
    dummy.position.set(x, y, z);
    dummy.updateMatrix();
    posts.setMatrixAt(i, dummy.matrix);
  });
  posts.instanceMatrix.needsUpdate = true;
  standoffs.add(posts);

  // Tekerlekler (2 aktif + 1 arka serbest)
  const wheelLNode = register('rob_wheel_l');
  wheelLNode.position.set(-1.26, -0.24, 0.42);
  const wheelL = createWheel(0.62, 0.34, mats, { treadCount: 14 });
  wheelLNode.add(wheelL);

  const wheelRNode = register('rob_wheel_r');
  wheelRNode.position.set(1.26, -0.24, 0.42);
  const wheelR = createWheel(0.62, 0.34, mats, { treadCount: 14 });
  wheelRNode.add(wheelR);

  const caster = register('rob_caster');
  caster.position.set(0, -0.46, -1.08);
  const cHousing = createCylinderPart(0.24, 0.2, 0.26, 14, mats.metal);
  cHousing.position.y = 0.14;
  const cBall = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 12), mats.shellLight);
  cBall.position.y = -0.14;
  caster.add(cHousing, cBall);

  // Redüktörlü motorlar
  const motorL = register('rob_motor_l');
  motorL.position.set(-0.78, -0.34, 0.22);
  motorL.add(createTtMotor(mats));

  const motorR = register('rob_motor_r');
  motorR.position.set(0.78, -0.34, 0.22);
  motorR.add(createTtMotor(mats));

  // ESP32 beyin kartı (tıklanınca tam esp32 cihazına iner)
  const brain = register('rob_brain');
  brain.position.set(-0.14, 0.69, 0.14);
  brain.add(createMiniEsp32(mats));

  // H-köprü motor sürücü
  const driver = register('rob_driver');
  driver.position.set(0.42, 0.72, -0.78);
  const drvPcb = createParametricPcb(0.86, 0.06, 0.86, { baseColor: '#7a2c24', label: 'H-KOPRU', subLabel: 'TEMSILI' });
  const drvIc = createIcPackage(0.32, 0.12, 0.36, mats, { pinsPerSide: 4 });
  drvIc.position.y = 0.1;
  const drvFin = createRoundedBox(0.28, 0.2, 0.26, 0.02, mats.heatsink);
  drvFin.position.set(0, 0.22, -0.14);
  driver.add(drvPcb, drvIc, drvFin);

  // Ultrasonik sensör ve tutucu
  const bracket = register('rob_sensor_bracket');
  bracket.position.set(0, 0.76, 1.24);
  const bBase = createRoundedBox(0.86, 0.06, 0.28, 0.02, mats.shellAccent);
  bBase.position.y = -0.14;
  const bWall = createRoundedBox(0.86, 0.34, 0.06, 0.02, mats.shellAccent);
  bWall.position.set(0, 0.03, 0.1);
  bracket.add(bBase, bWall);

  const ultrasonic = register('rob_ultrasonic');
  ultrasonic.position.set(0, 0.86, 1.38);
  ultrasonic.add(createUltrasonicModule(mats));

  // Pil grubu (alt şasi arka)
  const battery = register('rob_battery_pack');
  battery.position.set(0, 0.06, -0.62);
  const { holder, cellsGroup } = createBatteryPack(3, mats);
  battery.add(holder, cellsGroup);

  // Güç anahtarı
  const sw = register('rob_power_switch');
  sw.position.set(0.76, 0.64, 0.62);
  sw.rotation.y = Math.PI / 2;
  sw.add(createSlideSwitch(mats));

  // Durum LED'i
  const led = register('rob_status_led');
  led.position.set(-0.74, 0.64, 0.66);
  led.add(createLedPart(mats.ledGreen, mats));

  // Kablo demeti
  const wires = register('rob_wire_harness');
  wires.add(
    createCableTube(
      [
        [0, 0.12, -0.25],
        [0.52, 0.35, -0.45],
        [0.42, 0.68, -0.65]
      ],
      0.025,
      mats.batteryCell
    ),
    createCableTube(
      [
        [0, 0.86, 1.24],
        [0, 0.78, 0.92],
        [-0.14, 0.72, 0.56]
      ],
      0.022,
      mats.shellAccent
    ),
    createCableTube(
      [
        [-0.12, 0.7, -0.35],
        [0.12, 0.72, -0.58],
        [0.32, 0.74, -0.68]
      ],
      0.022,
      mats.ledGreen
    )
  );

  let speedL = 0;
  let speedR = 0;

  return {
    rootGroup,
    partNodes,
    animHooks: {
      setWheelSpeeds(l, r) {
        speedL = Number.isFinite(l) ? l : 0;
        speedR = Number.isFinite(r) ? r : 0;
      },
      update(dt) {
        const sDt = Math.min(Math.max(dt || 0, 0), 0.05);
        if (Math.abs(speedL) > 0.001) wheelL.rotation.x += speedL * sDt * 4.2;
        if (Math.abs(speedR) > 0.001) wheelR.rotation.x += speedR * sDt * 4.2;
      }
    }
  };
}
