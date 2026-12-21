/**
 * Aloft — RC Araba Prosedürel 3B Modeli (temsili, <= 20.000 üçgen)
 *
 * Tank tipi iki motorlu şasi, dişli kutuları, alıcı/kontrol kartı,
 * InstancedMesh tekerlek dişleri ve pil hücreleri.
 */

import * as THREE from 'three';
import {
  createStudioMaterials,
  createRoundedBox,
  createCylinderPart,
  createWheel,
  createGearbox,
  createParametricPcb,
  createIcPackage,
  createAntennaWire,
  createCableTube,
  createBatteryPack,
  createSlideSwitch,
  createLedPart
} from '../shared/primitives.js';

function createDcMotor(mats) {
  const g = new THREE.Group();
  const can = createCylinderPart(0.18, 0.18, 0.62, 16, mats.metal);
  can.rotation.x = Math.PI / 2;
  const endCap = createCylinderPart(0.175, 0.175, 0.08, 16, mats.shellDark);
  endCap.rotation.x = Math.PI / 2;
  endCap.position.z = 0.31;
  const shaft = createCylinderPart(0.036, 0.036, 0.24, 10, mats.rim);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.z = -0.36;
  const collar = createCylinderPart(0.075, 0.075, 0.05, 12, mats.copper);
  collar.rotation.x = Math.PI / 2;
  collar.position.z = -0.32;
  g.add(can, endCap, shaft, collar);
  return g;
}

export async function buildModel() {
  const mats = createStudioMaterials();
  const rootGroup = new THREE.Group();
  rootGroup.name = 'rc_car';
  const partNodes = new Map();
  partNodes.set('rc_car', rootGroup);

  const register = (id, parent = rootGroup) => {
    const g = new THREE.Group();
    g.name = id;
    parent.add(g);
    partNodes.set(id, g);
    return g;
  };

  // Alt şasi
  const chassis = register('rc_chassis');
  const plate = createRoundedBox(2.05, 0.16, 3.85, 0.18, mats.chassis);
  plate.position.y = -0.22;
  const frontBumper = createRoundedBox(2.15, 0.18, 0.26, 0.08, mats.shellDark);
  frontBumper.position.set(0, -0.18, 1.98);
  const rearBumper = createRoundedBox(2.15, 0.18, 0.24, 0.08, mats.shellDark);
  rearBumper.position.set(0, -0.18, -1.96);
  const sideRailL = createRoundedBox(0.12, 0.24, 2.4, 0.04, mats.shellDark);
  sideRailL.position.set(-0.96, -0.05, 0);
  const sideRailR = createRoundedBox(0.12, 0.24, 2.4, 0.04, mats.shellDark);
  sideRailR.position.set(0.96, -0.05, 0);
  chassis.add(plate, frontBumper, rearBumper, sideRailL, sideRailR);

  // Üst gövde kabuğu (sade, yuvarlatılmış, hafif kabinli)
  const body = register('rc_body_shell');
  const lowerHood = createRoundedBox(1.98, 0.42, 3.55, 0.28, mats.shellLight);
  lowerHood.position.y = 0.28;
  const cabin = createRoundedBox(1.52, 0.44, 1.65, 0.24, mats.shellLight);
  cabin.position.set(0, 0.66, -0.15);
  const visor = createRoundedBox(1.42, 0.22, 0.85, 0.12, mats.shellDark);
  visor.position.set(0, 0.68, 0.34);
  const stripe = createRoundedBox(0.28, 0.05, 3.45, 0.04, mats.shellAccent);
  stripe.position.set(0, 0.5, 0);
  const spoiler = createRoundedBox(1.62, 0.08, 0.32, 0.04, mats.shellAccent);
  spoiler.position.set(0, 0.86, -1.52);
  const spoilerL = createRoundedBox(0.08, 0.34, 0.16, 0.02, mats.shellDark);
  spoilerL.position.set(-0.56, 0.68, -1.5);
  const spoilerR = createRoundedBox(0.08, 0.34, 0.16, 0.02, mats.shellDark);
  spoilerR.position.set(0.56, 0.68, -1.5);
  body.add(lowerHood, cabin, visor, stripe, spoiler, spoilerL, spoilerR);

  // 4 tekerlek
  const wheelCoords = [
    ['rc_wheel_fl', -1.24, -0.22, 1.24],
    ['rc_wheel_fr', 1.24, -0.22, 1.24],
    ['rc_wheel_rl', -1.24, -0.22, -1.16],
    ['rc_wheel_rr', 1.24, -0.22, -1.16]
  ];
  const leftWheels = [];
  const rightWheels = [];
  for (const [id, x, y, z] of wheelCoords) {
    const wg = register(id);
    wg.position.set(x, y, z);
    const wheelMesh = createWheel(0.54, 0.36, mats, { treadCount: 14 });
    wg.add(wheelMesh);
    if (x < 0) leftWheels.push(wheelMesh);
    else rightWheels.push(wheelMesh);
  }

  // Sol ve sağ tahrik grupları (Seviye 2)
  const driveL = register('rc_drive_left');
  driveL.position.set(-0.56, -0.02, -0.95);
  const motorL = register('rc_motor_l', driveL);
  motorL.position.set(0, 0.02, 0.42);
  motorL.add(createDcMotor(mats));
  const gearboxL = register('rc_gearbox_l', driveL);
  gearboxL.position.set(-0.18, -0.06, -0.22);
  gearboxL.add(createGearbox(0.52, 0.38, 0.62, mats));

  const driveR = register('rc_drive_right');
  driveR.position.set(0.56, -0.02, -0.95);
  const motorR = register('rc_motor_r', driveR);
  motorR.position.set(0, 0.02, 0.42);
  motorR.add(createDcMotor(mats));
  const gearboxR = register('rc_gearbox_r', driveR);
  gearboxR.position.set(0.18, -0.06, -0.22);
  gearboxR.add(createGearbox(0.52, 0.38, 0.62, mats));

  // Alıcı ve kontrol kartı (Seviye 2)
  const ctrlBoard = register('rc_control_board');
  ctrlBoard.position.set(0, 0.14, 0.68);
  const pcb = register('rc_pcb', ctrlBoard);
  pcb.add(createParametricPcb(1.42, 0.07, 1.32, { baseColor: '#1f5a44', label: 'ALICI + H', subLabel: 'TEMSILI' }));
  const rxIc = register('rc_receiver_ic', ctrlBoard);
  rxIc.position.set(-0.36, 0.11, -0.22);
  rxIc.add(createIcPackage(0.38, 0.08, 0.38, mats, { pinsPerSide: 4 }));
  const mcuIc = register('rc_mcu_ic', ctrlBoard);
  mcuIc.position.set(0.06, 0.11, 0.14);
  mcuIc.add(createIcPackage(0.42, 0.09, 0.42, mats, { pinsPerSide: 5 }));
  const hbridgeIc = register('rc_hbridge_ic', ctrlBoard);
  hbridgeIc.position.set(0.44, 0.12, -0.22);
  const hbPkg = createIcPackage(0.34, 0.12, 0.46, mats, { pinsPerSide: 4 });
  const hbFin = createRoundedBox(0.28, 0.14, 0.4, 0.02, mats.heatsink);
  hbFin.position.y = 0.12;
  hbridgeIc.add(hbPkg, hbFin);

  // Pil yuvası ve hücreler
  const battery = register('rc_battery_pack');
  battery.position.set(0, 0.02, -0.95);
  const { holder, cellsGroup } = createBatteryPack(3, mats);
  battery.add(holder, cellsGroup);

  // Güç anahtarı
  const sw = register('rc_power_switch');
  sw.position.set(0.86, 0.08, 0.52);
  sw.rotation.y = Math.PI / 2;
  sw.add(createSlideSwitch(mats));

  // Alıcı anteni (taban bilezikli)
  const ant = register('rc_antenna');
  ant.position.set(-0.68, 0.24, -0.58);
  const antBoot = createCylinderPart(0.08, 0.1, 0.14, 10, mats.rubber);
  antBoot.position.y = 0.07;
  ant.add(antBoot, createAntennaWire(1.25, mats));

  // Kablo demeti
  const wires = register('rc_wire_harness');
  wires.add(
    createCableTube(
      [
        [0, 0.06, -0.32],
        [0.45, 0.12, 0.08],
        [0.82, 0.08, 0.45],
        [0.36, 0.16, 0.62]
      ],
      0.026,
      mats.batteryCell
    ),
    createCableTube(
      [
        [-0.36, 0.15, 0.4],
        [-0.56, 0.14, -0.05],
        [-0.56, 0.06, -0.46]
      ],
      0.024,
      mats.shellAccent
    ),
    createCableTube(
      [
        [0.36, 0.15, 0.4],
        [0.56, 0.14, -0.05],
        [0.56, 0.06, -0.46]
      ],
      0.024,
      mats.shellAccent
    )
  );

  // Ön far LED çifti (hafif yuva bilezikli)
  const lights = register('rc_front_lights');
  for (const sx of [-0.62, 0.62]) {
    const bezel = createCylinderPart(0.115, 0.125, 0.08, 12, mats.rim);
    bezel.rotation.x = Math.PI / 2;
    bezel.position.set(sx, -0.12, 1.98);
    const led = createLedPart(mats.ledAmber, mats);
    led.rotation.x = Math.PI / 2;
    led.position.set(sx, -0.12, 2.0);
    lights.add(bezel, led);
  }

  let wheelSpeedL = 0;
  let wheelSpeedR = 0;

  return {
    rootGroup,
    partNodes,
    animHooks: {
      setWheelSpeeds(l, r) {
        wheelSpeedL = Number.isFinite(l) ? l : 0;
        wheelSpeedR = Number.isFinite(r) ? r : 0;
      },
      update(dt) {
        const sDt = Math.min(Math.max(dt || 0, 0), 0.05);
        if (Math.abs(wheelSpeedL) > 0.001) {
          for (const w of leftWheels) w.rotation.x += wheelSpeedL * sDt * 4.5;
        }
        if (Math.abs(wheelSpeedR) > 0.001) {
          for (const w of rightWheels) w.rotation.x += wheelSpeedR * sDt * 4.5;
        }
      }
    }
  };
}
