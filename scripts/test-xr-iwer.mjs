/**
 * Anatome — IWER (Immersive Web Emulation Runtime) Masaüstü WebXR Testi
 *
 * Gerçek bir Meta Quest 3 olmadan:
 *  1) Sahte Quest 3 WebXR oturumunun açıldığını (`immersive-vr`, `hand-tracking`)
 *  2) Sol/sağ ellerden 25 XRHand ekleminin geldiğini
 *  3) Pinch histerezisi (1.5 cm / 3.0 cm), kısa pinch -> onSelect,
 *     tut-çevir + atalet, iki el pinch -> ölçek (0.5x..2.0x) + taşıma,
 *     iki el açık avuç uzaklaştırma -> onExplode, birleştirme/yumruk -> onCollapse
 *     olaylarının tetiklendiğini
 *  4) World-space VR etiketinin 70 cm mesafede >= 2 cm yazı yüksekliği verdiğini
 * doğrular.
 */

import assert from 'node:assert/strict';
import * as THREE from 'three';
import { XRDevice, metaQuest3 } from 'iwer';
import {
  XRHandInput,
  XR_HAND_CONFIG,
  measureXRPinch,
  classifyXRHandPose,
  computeIndexRay,
  XRTwoHandGestureTracker
} from '../src/input/XRHandInput.js';
import { computeVRLabelMetrics } from '../src/labels.js';

function createMinimalDomShim() {
  const makeEl = (tag) => ({
    tagName: tag,
    style: {},
    dataset: {},
    children: [],
    appendChild(c) {
      this.children.push(c);
      return c;
    },
    removeChild() {},
    addEventListener() {},
    removeEventListener() {},
    setAttribute() {},
    getBoundingClientRect() {
      return { width: 1280, height: 720, left: 0, top: 0 };
    }
  });

  if (typeof globalThis.document === 'undefined') {
    globalThis.document = {
      createElement: makeEl,
      body: makeEl('body'),
      addEventListener() {},
      removeEventListener() {}
    };
  }
  if (typeof globalThis.window === 'undefined') {
    globalThis.window = globalThis;
  }
  if (typeof globalThis.requestAnimationFrame === 'undefined') {
    globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 14);
    globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
  }
  const memStore = new Map();
  const storageShim = {
    getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
    setItem: (k, v) => memStore.set(k, String(v)),
    removeItem: (k) => memStore.delete(k)
  };
  try {
    Object.defineProperty(globalThis, 'localStorage', { value: storageShim, configurable: true });
  } catch {
    // Mevcut getter değiştirilemiyorsa geç
  }
  return makeEl;
}

function makeJoints({
  wrist = [0, 1.1, -0.5],
  wristQuat = [0, 0, 0, 1],
  pinchDist = 0.06,
  pose = 'OPEN_PALM'
} = {}) {
  const [wx, wy, wz] = wrist;
  const handSize = 0.095;
  const ext = pose === 'OPEN_PALM' ? 0.11 : pose === 'FIST' ? 0.032 : 0.068;
  const joints = {};
  const set = (name, x, y, z, q = wristQuat) => {
    joints[name] = {
      visible: true,
      position: new THREE.Vector3(x, y, z),
      quaternion: new THREE.Quaternion(q[0], q[1], q[2], q[3]),
      jointRadius: 0.008
    };
  };

  set('wrist', wx, wy, wz);
  set('middle-finger-metacarpal', wx, wy + handSize * 0.8, wz - 0.02);

  // Palm center ≈ [wx, wy + handSize * 0.4, wz - 0.01]
  const py = wy + handSize * 0.4;
  const pz = wz - 0.01;

  // Thumb & index tips placed pinchDist apart
  set('thumb-metacarpal', wx - 0.025, wy + 0.02, wz);
  set('thumb-phalanx-proximal', wx - 0.035, wy + 0.04, wz - 0.01);
  set('thumb-phalanx-distal', wx - 0.025, py + 0.02, pz - 0.02);
  set('thumb-tip', wx - pinchDist * 0.5, py + ext * 0.72, pz - 0.02);

  set('index-finger-metacarpal', wx - 0.015, py + 0.02, pz);
  set('index-finger-phalanx-proximal', wx - 0.015, py + 0.045, pz - 0.01);
  set('index-finger-phalanx-intermediate', wx - 0.01, py + 0.06, pz - 0.02);
  set('index-finger-phalanx-distal', wx + pinchDist * 0.5, py + ext * 0.72, pz - 0.005);
  set('index-finger-tip', wx + pinchDist * 0.5, py + ext * 0.72, pz - 0.025);

  // Other fingertips
  set('middle-finger-phalanx-proximal', wx, py + 0.03, pz);
  set('middle-finger-phalanx-intermediate', wx, py + 0.045, pz);
  set('middle-finger-phalanx-distal', wx, py + 0.055, pz);
  set('middle-finger-tip', wx, py + ext, pz);

  set('ring-finger-metacarpal', wx + 0.018, py + 0.01, pz);
  set('ring-finger-phalanx-proximal', wx + 0.018, py + 0.03, pz);
  set('ring-finger-phalanx-intermediate', wx + 0.018, py + 0.045, pz);
  set('ring-finger-phalanx-distal', wx + 0.018, py + 0.055, pz);
  set('ring-finger-tip', wx + 0.018, py + ext, pz);

  set('pinky-finger-metacarpal', wx + 0.035, py, pz);
  set('pinky-finger-phalanx-proximal', wx + 0.035, py + 0.025, pz);
  set('pinky-finger-phalanx-intermediate', wx + 0.035, py + 0.038, pz);
  set('pinky-finger-phalanx-distal', wx + 0.035, py + 0.048, pz);
  set('pinky-finger-tip', wx + 0.035, py + ext * 0.92, pz);

  return joints;
}

class FakeEventTarget extends THREE.Object3D {
  constructor() {
    super();
    this.visible = false;
    this.joints = {};
  }
}

async function main() {
  const makeEl = createMinimalDomShim();

  // 1. IWER Meta Quest 3 runtime kurulumu ve oturum testi
  const xrDevice = new XRDevice(metaQuest3, { canvasContainer: makeEl('div') });
  xrDevice.installRuntime();
  xrDevice.primaryInputMode = 'hand';

  const supported = await navigator.xr.isSessionSupported('immersive-vr');
  assert.equal(supported, true, 'immersive-vr desteklenmeli');

  const session = await navigator.xr.requestSession('immersive-vr', {
    optionalFeatures: ['hand-tracking', 'local-floor']
  });
  assert.ok(session, 'XRSession oluşturulmalı');

  const leftHandJointsCount = xrDevice.hands.left?.inputSource?.hand?.size || 0;
  const rightHandJointsCount = xrDevice.hands.right?.inputSource?.hand?.size || 0;
  assert.equal(leftHandJointsCount, 25, 'Sol el 25 eklem sağlamalı');
  assert.equal(rightHandJointsCount, 25, 'Sağ el 25 eklem sağlamalı');

  // IWER el poz/pinch emülasyonu kontrolü
  xrDevice.hands.right.setPinchValueImmediate(1);
  assert.equal(xrDevice.hands.right.pinchValue, 1);
  xrDevice.hands.right.setPinchValueImmediate(0);
  assert.equal(xrDevice.hands.right.pinchValue, 0);

  await session.end();

  // 2. Saf XR fonksiyon testleri
  const openJoints = makeJoints({ pinchDist: 0.06, pose: 'OPEN_PALM' });
  const closeJoints = makeJoints({ pinchDist: 0.01, pose: 'NEUTRAL' });
  const midJoints = makeJoints({ pinchDist: 0.022, pose: 'NEUTRAL' });
  const fistJoints = makeJoints({ pinchDist: 0.035, pose: 'FIST' });

  // Pinch histerezisi: 1.5 cm kapanış, 3.0 cm açılış
  assert.equal(measureXRPinch(closeJoints, false).isPinching, true);
  assert.equal(measureXRPinch(midJoints, false).isPinching, false); // 2.2 cm açılışta kapalı değil
  assert.equal(measureXRPinch(midJoints, true).isPinching, true); // 2.2 cm kapanmışken açık sayılmaz
  assert.equal(measureXRPinch(openJoints, true).isPinching, false); // 6 cm açılır

  assert.equal(classifyXRHandPose(openJoints), 'OPEN_PALM');
  assert.equal(classifyXRHandPose(fistJoints), 'FIST');

  const ray = computeIndexRay(openJoints);
  assert.ok(ray instanceof THREE.Ray && ray.direction.length() > 0.99);

  // İki el jest takipçisi: açma -> explode, birleştirme -> collapse, yumruk -> collapse
  const tracker = new XRTwoHandGestureTracker();
  let r1 = tracker.update({ poseA: 'OPEN_PALM', posA: new THREE.Vector3(-0.1, 1.2, -0.5), poseB: 'OPEN_PALM', posB: new THREE.Vector3(0.1, 1.2, -0.5), nowMs: 100 });
  assert.equal(r1.action, null);
  r1 = tracker.update({ poseA: 'OPEN_PALM', posA: new THREE.Vector3(-0.25, 1.2, -0.5), poseB: 'OPEN_PALM', posB: new THREE.Vector3(0.25, 1.2, -0.5), nowMs: 350 });
  assert.equal(r1.action, 'explode');

  // Cooldown sonrası birleştirme -> collapse
  tracker.update({ poseA: 'OPEN_PALM', posA: new THREE.Vector3(-0.25, 1.2, -0.5), poseB: 'OPEN_PALM', posB: new THREE.Vector3(0.25, 1.2, -0.5), nowMs: 1400 });
  const r2 = tracker.update({ poseA: 'OPEN_PALM', posA: new THREE.Vector3(-0.08, 1.2, -0.5), poseB: 'OPEN_PALM', posB: new THREE.Vector3(0.08, 1.2, -0.5), nowMs: 1650 });
  assert.equal(r2.action, 'collapse');

  // Cooldown sonrası yumruk 600ms -> collapse
  tracker.update({ poseA: 'FIST', posA: new THREE.Vector3(-0.1, 1.2, -0.5), poseB: 'FIST', posB: new THREE.Vector3(0.1, 1.2, -0.5), nowMs: 2800 });
  const r3 = tracker.update({ poseA: 'FIST', posA: new THREE.Vector3(-0.1, 1.2, -0.5), poseB: 'FIST', posB: new THREE.Vector3(0.1, 1.2, -0.5), nowMs: 3500 });
  assert.equal(r3.action, 'collapse');

  // 3. XRHandInput adaptör entegrasyon testi (kısa pinch, tut-çevir+atalet, iki el ölçek+taşıma, patlatma)
  const fakeHands = [new FakeEventTarget(), new FakeEventTarget()];
  const fakeCtrls = [new FakeEventTarget(), new FakeEventTarget()];
  const fakeGrips = [new FakeEventTarget(), new FakeEventTarget()];
  const fakeRenderer = {
    xr: {
      getHand: (i) => fakeHands[i],
      getController: (i) => fakeCtrls[i],
      getControllerGrip: (i) => fakeGrips[i]
    }
  };
  const scene = new THREE.Scene();
  const modelRoot = new THREE.Group();
  const baseScale = 0.06;
  modelRoot.scale.setScalar(baseScale);
  modelRoot.position.set(0, 1.15, -0.70);

  const xrInput = new XRHandInput(fakeRenderer, scene, { modelRoot, baseScale });
  let selectCount = 0;
  let explodeCount = 0;
  let collapseCount = 0;
  xrInput.onSelect = () => { selectCount += 1; };
  xrInput.onExplode = () => { explodeCount += 1; };
  xrInput.onCollapse = () => { collapseCount += 1; };

  // Kısa pinch -> onSelect
  fakeHands[1].joints = makeJoints({ wrist: [0.1, 1.1, -0.5], pinchDist: 0.01 });
  xrInput.update(0.014);
  fakeHands[1].joints = makeJoints({ wrist: [0.1, 1.1, -0.5], pinchDist: 0.06 });
  xrInput.update(0.014);
  assert.equal(selectCount, 1, 'Kısa pinch onSelect tetiklemeli');

  // İki el pinch -> ölçekleme (0.5x..2.0x sınırı) ve orta nokta taşıma
  fakeHands[0].joints = makeJoints({ wrist: [-0.1, 1.1, -0.5], pinchDist: 0.01 });
  fakeHands[1].joints = makeJoints({ wrist: [0.1, 1.1, -0.5], pinchDist: 0.01 });
  xrInput.update(0.014);
  fakeHands[0].joints = makeJoints({ wrist: [-0.4, 1.2, -0.5], pinchDist: 0.01 });
  fakeHands[1].joints = makeJoints({ wrist: [0.4, 1.2, -0.5], pinchDist: 0.01 });
  xrInput.update(0.014);
  assert.ok(Math.abs(modelRoot.scale.x - baseScale * XR_HAND_CONFIG.maxScaleFactor) < 1e-4, 'Ölçek 2.0x ile sınırlanmalı');
  assert.ok(modelRoot.position.y > 1.2, 'Orta nokta hareketi modeli taşımalı');
  // İki eli bırak
  fakeHands[0].joints = makeJoints({ wrist: [-0.4, 1.2, -0.5], pinchDist: 0.06 });
  fakeHands[1].joints = makeJoints({ wrist: [0.4, 1.2, -0.5], pinchDist: 0.06 });
  xrInput.update(0.014);

  // Tut-çevir + bırakınca atalet
  const startQuat = modelRoot.quaternion.clone();
  const qRot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.4);
  fakeHands[0].joints = makeJoints({ wrist: [-0.1, 1.1, -0.5], pinchDist: 0.01, wristQuat: [0, 0, 0, 1] });
  xrInput.update(0.014);
  fakeHands[0].joints = makeJoints({ wrist: [-0.2, 1.1, -0.5], pinchDist: 0.01, wristQuat: [qRot.x, qRot.y, qRot.z, qRot.w] });
  xrInput.update(0.014);
  assert.ok(modelRoot.quaternion.angleTo(startQuat) > 0.2, 'Tut-çevir model dönüşünü güncellemeli');
  const releaseQuat = modelRoot.quaternion.clone();
  fakeHands[0].joints = makeJoints({ wrist: [-0.2, 1.1, -0.5], pinchDist: 0.06 });
  xrInput.update(0.014);
  xrInput.update(0.014);
  assert.ok(modelRoot.quaternion.angleTo(releaseQuat) > 0.01, 'Bırakma sonrası atalet dönüşü sürmeli');

  // İki el açık avuç uzaklaştırma -> onExplode
  explodeCount = 0;
  collapseCount = 0;
  xrInput._gestureTracker.reset();
  xrInput._gestureTracker.cooldownUntilMs = 0;
  fakeHands[0].joints = makeJoints({ wrist: [-0.1, 1.2, -0.5], pinchDist: 0.06, pose: 'OPEN_PALM' });
  fakeHands[1].joints = makeJoints({ wrist: [0.1, 1.2, -0.5], pinchDist: 0.06, pose: 'OPEN_PALM' });
  xrInput.update(0.014);
  await new Promise((r) => setTimeout(r, 120));
  fakeHands[0].joints = makeJoints({ wrist: [-0.25, 1.2, -0.5], pinchDist: 0.06, pose: 'OPEN_PALM' });
  fakeHands[1].joints = makeJoints({ wrist: [0.25, 1.2, -0.5], pinchDist: 0.06, pose: 'OPEN_PALM' });
  xrInput.update(0.014);
  assert.equal(explodeCount, 1, 'İki el açık avuç uzaklaştırma onExplode tetiklemeli');

  // İki el açık avuç birleştirme -> onCollapse
  xrInput._gestureTracker.reset();
  xrInput._gestureTracker.cooldownUntilMs = 0;
  fakeHands[0].joints = makeJoints({ wrist: [-0.25, 1.2, -0.5], pinchDist: 0.06, pose: 'OPEN_PALM' });
  fakeHands[1].joints = makeJoints({ wrist: [0.25, 1.2, -0.5], pinchDist: 0.06, pose: 'OPEN_PALM' });
  xrInput.update(0.014);
  await new Promise((r) => setTimeout(r, 120));
  fakeHands[0].joints = makeJoints({ wrist: [-0.08, 1.2, -0.5], pinchDist: 0.06, pose: 'OPEN_PALM' });
  fakeHands[1].joints = makeJoints({ wrist: [0.08, 1.2, -0.5], pinchDist: 0.06, pose: 'OPEN_PALM' });
  xrInput.update(0.014);
  assert.equal(collapseCount, 1, 'İki el açık avuç birleştirme onCollapse tetiklemeli');

  xrInput.dispose();

  // 4. World-space VR etiket okunabilirlik kontrolü (0.70 m'de >= 2 cm)
  const labelMetrics = computeVRLabelMetrics(0.7);
  assert.ok(labelMetrics.titleHeightM >= 0.02, 'Başlık yazı yüksekliği >= 2 cm olmalı');

  console.log('IWER_XR_TEST_PASSED', {
    iwerSessionOpened: true,
    jointsPerHand: { left: leftHandJointsCount, right: rightHandJointsCount },
    pinchHysteresis: { closeM: XR_HAND_CONFIG.pinchCloseMeters, openM: XR_HAND_CONFIG.pinchOpenMeters },
    events: { selectCount, explodeCount, collapseCount },
    scaleClampedTo: Number(modelRoot.scale.x.toFixed(4)),
    vrLabelTitleCmAt70cm: Number((labelMetrics.titleHeightM * 100).toFixed(2))
  });
}

main().catch((err) => {
  console.error('IWER_XR_TEST_FAILED', err);
  process.exit(1);
});
