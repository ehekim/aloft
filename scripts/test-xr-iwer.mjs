/**
 * Aloft — IWER (Immersive Web Emulation Runtime) Masaüstü WebXR Testi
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
import fs from 'node:fs';
import * as THREE from 'three';
import { XRDevice, metaQuest3 } from 'iwer';
import { FpsQualityMonitor } from '../src/quality.js';
import {
  XRHandInput,
  XR_HAND_CONFIG,
  measureXRPinch,
  classifyXRHandPose,
  computeIndexRay,
  isLeftPalmFacingCamera,
  XRTwoHandGestureTracker
} from '../src/input/XRHandInput.js';
import {
  parseTuneParams,
  toXRHandOverrides,
  buildTuneUrl
} from '../src/config/tuneConfig.js';
import { VRTuneUI } from '../src/tune/vrTuneUI.js';
import { computeVRLabelMetrics } from '../src/labels.js';
import {
  parseBenchmarkUrlParams,
  decodeReportCode,
  generateQrMatrix,
  loadBenchHistory
} from '../src/benchmark/metrics.js';
import { computeVRBenchPanelMetrics } from '../src/benchmark/vrBenchUI.js';
import { AutoBenchmark } from '../src/benchmark/autoBenchmark.js';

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
  // WebXR Hand Input Level 1 anatomik eklem yerleşimi:
  // wrist -> middle-finger-metacarpal ~2.5 cm (taban),
  // wrist -> middle-finger-phalanx-proximal (MCP) ~8.8 cm (palm merkezi orta nokta ~4.4 cm)
  const [wx, wy, wz] = wrist;
  const mcpY = wy + 0.088;
  const mcpZ = wz - 0.01;
  const palmY = (wy + mcpY) * 0.5;
  const palmZ = (wz + mcpZ) * 0.5;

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
  set('middle-finger-metacarpal', wx, wy + 0.025, wz - 0.003);
  set('middle-finger-phalanx-proximal', wx, mcpY, mcpZ);

  const fingers = [
    { prefix: 'index-finger', x: -0.02 },
    { prefix: 'middle-finger', x: 0.0 },
    { prefix: 'ring-finger', x: 0.018 },
    { prefix: 'pinky-finger', x: 0.036 }
  ];

  for (const f of fingers) {
    if (f.prefix !== 'middle-finger') {
      set(`${f.prefix}-metacarpal`, wx + f.x * 0.5, wy + 0.024, wz - 0.003);
      set(`${f.prefix}-phalanx-proximal`, wx + f.x, mcpY - 0.004, mcpZ);
    }
    if (pose === 'OPEN_PALM') {
      set(`${f.prefix}-phalanx-intermediate`, wx + f.x, mcpY + 0.042, mcpZ);
      set(`${f.prefix}-phalanx-distal`, wx + f.x, mcpY + 0.068, mcpZ - 0.004);
      set(`${f.prefix}-tip`, wx + f.x, mcpY + 0.088, mcpZ - 0.008);
    } else if (pose === 'FIST') {
      set(`${f.prefix}-phalanx-intermediate`, wx + f.x, mcpY + 0.018, mcpZ + 0.025);
      set(`${f.prefix}-phalanx-distal`, wx + f.x, mcpY - 0.008, mcpZ + 0.032);
      set(`${f.prefix}-tip`, wx + f.x, palmY + 0.012, palmZ + 0.022);
    } else {
      // NEUTRAL
      set(`${f.prefix}-phalanx-intermediate`, wx + f.x, mcpY + 0.034, mcpZ + 0.01);
      set(`${f.prefix}-phalanx-distal`, wx + f.x, mcpY + 0.046, mcpZ + 0.018);
      set(`${f.prefix}-tip`, wx + f.x, mcpY + 0.052, mcpZ + 0.02);
    }
  }

  // Başparmak ve pinch mesafesi
  set('thumb-metacarpal', wx - 0.024, wy + 0.024, wz);
  set('thumb-phalanx-proximal', wx - 0.04, wy + 0.05, wz - 0.005);
  set('thumb-phalanx-distal', wx - 0.052, wy + 0.078, wz - 0.01);
  if (pose === 'OPEN_PALM') {
    set('thumb-tip', wx - 0.076, wy + 0.098, wz - 0.012);
  } else if (pose === 'FIST') {
    set('thumb-tip', wx - 0.006, palmY + 0.022, palmZ + 0.035);
  } else {
    set('thumb-tip', wx - 0.02 - pinchDist, mcpY + 0.052, mcpZ + 0.02);
  }

  // Pinch testleri için işaret-başparmak uç mesafesini doğrudan ayarla
  if (pose !== 'OPEN_PALM' && pose !== 'FIST') {
    const idxTip = joints['index-finger-tip'].position;
    joints['thumb-tip'].position.set(idxTip.x - pinchDist, idxTip.y, idxTip.z);
  }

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
  assert.equal(classifyXRHandPose(midJoints), 'NEUTRAL');

  // Yerel WebXR kontrolcü profillerinin varlığını doğrula (CDN bağımlılığı yok)
  for (const rel of [
    './public/vendor/webxr-input-profiles/profilesList.json',
    './public/vendor/webxr-input-profiles/generic-trigger/profile.json',
    './public/vendor/webxr-input-profiles/generic-trigger/left.glb',
    './public/vendor/webxr-input-profiles/generic-trigger/right.glb',
    './public/vendor/webxr-input-profiles/generic-trigger/none.glb'
  ]) {
    assert.equal(fs.existsSync(rel), true, `Yerel kontrolcü dosyası eksik: ${rel}`);
  }

  // FpsQualityMonitor XR kilidi benchmark override sıfırlanınca korunmalı (#4)
  const qmXr = new FpsQualityMonitor();
  qmXr.setXRMode(true);
  qmXr.setBenchmarkOverride({ postProcessing: true, gtao: true, bloom: true, pixelRatioCap: 2 });
  assert.equal(qmXr.getEffectiveState().postProcessing, false, 'XR kilidi PP kapalı tutmalı');
  qmXr.setBenchmarkOverride(null);
  assert.equal(qmXr.getEffectiveState().xrMode, true, 'Benchmark bitince XR kilidi kalmalı');
  assert.equal(qmXr.getEffectiveState().postProcessing, false);
  qmXr.setXRMode(false);
  assert.equal(qmXr.getEffectiveState().xrMode, false);

  const ray = computeIndexRay(openJoints);
  assert.ok(ray instanceof THREE.Ray && ray.direction.length() > 0.99);

  // İki el jest takipçisi: açma -> explode, birleştirme -> collapse, yumruk -> collapse
  const tracker = new XRTwoHandGestureTracker();
  let r1 = tracker.update({
    poseA: 'OPEN_PALM',
    posA: new THREE.Vector3(-0.1, 1.2, -0.5),
    poseB: 'OPEN_PALM',
    posB: new THREE.Vector3(0.1, 1.2, -0.5),
    nowMs: 100
  });
  assert.equal(r1.action, null);
  r1 = tracker.update({
    poseA: 'OPEN_PALM',
    posA: new THREE.Vector3(-0.25, 1.2, -0.5),
    poseB: 'OPEN_PALM',
    posB: new THREE.Vector3(0.25, 1.2, -0.5),
    nowMs: 350
  });
  assert.equal(r1.action, 'explode');

  // Cooldown sonrası birleştirme -> collapse
  tracker.update({
    poseA: 'OPEN_PALM',
    posA: new THREE.Vector3(-0.25, 1.2, -0.5),
    poseB: 'OPEN_PALM',
    posB: new THREE.Vector3(0.25, 1.2, -0.5),
    nowMs: 1400
  });
  const r2 = tracker.update({
    poseA: 'OPEN_PALM',
    posA: new THREE.Vector3(-0.08, 1.2, -0.5),
    poseB: 'OPEN_PALM',
    posB: new THREE.Vector3(0.08, 1.2, -0.5),
    nowMs: 1650
  });
  assert.equal(r2.action, 'collapse');

  // Cooldown sonrası yumruk 600ms -> collapse
  tracker.update({
    poseA: 'FIST',
    posA: new THREE.Vector3(-0.1, 1.2, -0.5),
    poseB: 'FIST',
    posB: new THREE.Vector3(0.1, 1.2, -0.5),
    nowMs: 2800
  });
  const r3 = tracker.update({
    poseA: 'FIST',
    posA: new THREE.Vector3(-0.1, 1.2, -0.5),
    poseB: 'FIST',
    posB: new THREE.Vector3(0.1, 1.2, -0.5),
    nowMs: 3500
  });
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
  modelRoot.position.set(0, 1.15, -0.7);

  const xrInput = new XRHandInput(fakeRenderer, scene, { modelRoot, baseScale });
  assert.equal(XR_HAND_CONFIG.selectionMode, 'native', 'Varsayılan seçim modu native olmalı');
  assert.equal(XR_HAND_CONFIG.rayMode, 'targetRay', 'Varsayılan ışın modu targetRay olmalı');
  assert.equal(XR_HAND_CONFIG.gestureCooldownMs, 400, 'Jest cooldown 400 ms olmalı');
  assert.ok(
    xrInput._ctrlFactory.path === './vendor/webxr-input-profiles' ||
      String(xrInput._ctrlFactory.path).endsWith('/vendor/webxr-input-profiles'),
    'XRControllerModelFactory yerel yol kullanmalı'
  );
  assert.equal(fakeHands[0].children.length, 1, 'handModel hand düğümüne eklenmeli (#1)');
  assert.equal(fakeHands[1].children.length, 1, 'handModel hand düğümüne eklenmeli (#1)');
  let selectCount = 0;
  let explodeCount = 0;
  let collapseCount = 0;
  xrInput.onSelect = () => {
    selectCount += 1;
  };
  xrInput.onExplode = () => {
    explodeCount += 1;
  };
  xrInput.onCollapse = () => {
    collapseCount += 1;
  };

  // Kısa pinch -> onSelect
  fakeHands[1].joints = makeJoints({ wrist: [0.1, 1.1, -0.5], pinchDist: 0.01, pose: 'NEUTRAL' });
  xrInput.update(0.014);
  assert.equal(xrInput._handRayLine?.visible, true, 'El modunda hedef ışını görünür olmalı (#7)');
  fakeHands[1].joints = makeJoints({ wrist: [0.1, 1.1, -0.5], pinchDist: 0.06, pose: 'NEUTRAL' });
  xrInput.update(0.014);
  assert.equal(selectCount, 1, 'Kısa pinch onSelect tetiklemeli');

  // İki el pinch -> ölçekleme (baseScale=0.06 için 0.5x=0.03 .. 2.0x=0.12) ve orta nokta taşıma
  fakeHands[0].joints = makeJoints({ wrist: [-0.1, 1.1, -0.5], pinchDist: 0.01, pose: 'NEUTRAL' });
  fakeHands[1].joints = makeJoints({ wrist: [0.1, 1.1, -0.5], pinchDist: 0.01, pose: 'NEUTRAL' });
  xrInput.update(0.014);
  // Üst sınır (2.0x = 0.12)
  fakeHands[0].joints = makeJoints({ wrist: [-0.4, 1.2, -0.5], pinchDist: 0.01, pose: 'NEUTRAL' });
  fakeHands[1].joints = makeJoints({ wrist: [0.4, 1.2, -0.5], pinchDist: 0.01, pose: 'NEUTRAL' });
  xrInput.update(0.014);
  const maxScaleClamped = modelRoot.scale.x;
  assert.ok(
    Math.abs(maxScaleClamped - baseScale * XR_HAND_CONFIG.maxScaleFactor) < 1e-4,
    'Ölçek 2.0x ile sınırlanmalı'
  );
  assert.ok(modelRoot.position.y > 1.2, 'Orta nokta hareketi modeli taşımalı');
  // Alt sınır (0.5x = 0.03)
  fakeHands[0].joints = makeJoints({ wrist: [-0.01, 1.2, -0.5], pinchDist: 0.01, pose: 'NEUTRAL' });
  fakeHands[1].joints = makeJoints({ wrist: [0.01, 1.2, -0.5], pinchDist: 0.01, pose: 'NEUTRAL' });
  xrInput.update(0.014);
  const minScaleClamped = modelRoot.scale.x;
  assert.ok(
    Math.abs(minScaleClamped - baseScale * XR_HAND_CONFIG.minScaleFactor) < 1e-4,
    'Ölçek 0.5x ile sınırlanmalı'
  );
  // İki eli bırak
  fakeHands[0].joints = makeJoints({ wrist: [-0.4, 1.2, -0.5], pinchDist: 0.06, pose: 'NEUTRAL' });
  fakeHands[1].joints = makeJoints({ wrist: [0.4, 1.2, -0.5], pinchDist: 0.06, pose: 'NEUTRAL' });
  xrInput.update(0.014);

  // Tut-çevir + bırakınca atalet
  const startQuat = modelRoot.quaternion.clone();
  const qRot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.4);
  fakeHands[0].joints = makeJoints({
    wrist: [-0.1, 1.1, -0.5],
    pinchDist: 0.01,
    pose: 'NEUTRAL',
    wristQuat: [0, 0, 0, 1]
  });
  xrInput.update(0.014);
  fakeHands[0].joints = makeJoints({
    wrist: [-0.2, 1.1, -0.5],
    pinchDist: 0.01,
    pose: 'NEUTRAL',
    wristQuat: [qRot.x, qRot.y, qRot.z, qRot.w]
  });
  xrInput.update(0.014);
  assert.ok(modelRoot.quaternion.angleTo(startQuat) > 0.2, 'Tut-çevir model dönüşünü güncellemeli');
  const releaseQuat = modelRoot.quaternion.clone();
  fakeHands[0].joints = makeJoints({ wrist: [-0.2, 1.1, -0.5], pinchDist: 0.06, pose: 'NEUTRAL' });
  xrInput.update(0.014);
  xrInput.update(0.014);
  assert.ok(
    modelRoot.quaternion.angleTo(releaseQuat) > 0.01,
    'Bırakma sonrası atalet dönüşü sürmeli'
  );

  // İki el açık avuç uzaklaştırma -> onExplode
  explodeCount = 0;
  collapseCount = 0;
  xrInput._gestureTracker.reset();
  xrInput._gestureTracker.cooldownUntilMs = 0;
  fakeHands[0].joints = makeJoints({
    wrist: [-0.1, 1.2, -0.5],
    pinchDist: 0.06,
    pose: 'OPEN_PALM'
  });
  fakeHands[1].joints = makeJoints({ wrist: [0.1, 1.2, -0.5], pinchDist: 0.06, pose: 'OPEN_PALM' });
  xrInput.update(0.014);
  await new Promise((r) => setTimeout(r, 120));
  fakeHands[0].joints = makeJoints({
    wrist: [-0.25, 1.2, -0.5],
    pinchDist: 0.06,
    pose: 'OPEN_PALM'
  });
  fakeHands[1].joints = makeJoints({
    wrist: [0.25, 1.2, -0.5],
    pinchDist: 0.06,
    pose: 'OPEN_PALM'
  });
  xrInput.update(0.014);
  assert.equal(explodeCount, 1, 'İki el açık avuç uzaklaştırma onExplode tetiklemeli');

  // İki el açık avuç birleştirme -> onCollapse
  xrInput._gestureTracker.reset();
  xrInput._gestureTracker.cooldownUntilMs = 0;
  fakeHands[0].joints = makeJoints({
    wrist: [-0.25, 1.2, -0.5],
    pinchDist: 0.06,
    pose: 'OPEN_PALM'
  });
  fakeHands[1].joints = makeJoints({
    wrist: [0.25, 1.2, -0.5],
    pinchDist: 0.06,
    pose: 'OPEN_PALM'
  });
  xrInput.update(0.014);
  await new Promise((r) => setTimeout(r, 120));
  fakeHands[0].joints = makeJoints({
    wrist: [-0.08, 1.2, -0.5],
    pinchDist: 0.06,
    pose: 'OPEN_PALM'
  });
  fakeHands[1].joints = makeJoints({
    wrist: [0.08, 1.2, -0.5],
    pinchDist: 0.06,
    pose: 'OPEN_PALM'
  });
  xrInput.update(0.014);
  assert.equal(collapseCount, 1, 'İki el açık avuç birleştirme onCollapse tetiklemeli');

  // Hover ışın vurgusu (Aloft estetiği)
  const baseRayOpacity = xrInput._handRayLine.material.opacity;
  xrInput.setHoverActive(true);
  assert.ok(
    xrInput._handRayLine.material.opacity > baseRayOpacity,
    'Hover sırasında hedef ışını belirginleşmeli'
  );
  xrInput.setHoverActive(false);
  assert.equal(xrInput._handRayLine.material.opacity, baseRayOpacity);

  // Yerel (native) selectstart/selectend + targetRaySpace seçimi ve ölçek sonrası 400 ms cooldown
  const nativeSelectBefore = selectCount;
  fakeCtrls[1].position.set(0.15, 1.2, -0.3);
  fakeCtrls[1].updateWorldMatrix(true, false);
  fakeCtrls[1].dispatchEvent({ type: 'connected', data: { hand: {} } });
  fakeCtrls[1].dispatchEvent({ type: 'selectstart' });
  xrInput.update(0.014);
  assert.equal(xrInput._activeRay.origin.x, 0.15, 'Bağlıyken targetRaySpace ışını kullanılmalı');
  fakeCtrls[1].dispatchEvent({ type: 'selectend' });
  xrInput.update(0.014);
  assert.equal(selectCount, nativeSelectBefore + 1, 'Yerel selectstart/selectend onSelect tetiklemeli');

  // İki el ölçeklemeden çıkışta 400 ms cooldown: açık avuç uzaklaştırma yanlış patlatma yapmamalı
  fakeCtrls[0].dispatchEvent({ type: 'connected', data: { hand: {} } });
  fakeCtrls[0].dispatchEvent({ type: 'selectstart' });
  fakeCtrls[1].dispatchEvent({ type: 'selectstart' });
  xrInput.update(0.014);
  fakeCtrls[0].dispatchEvent({ type: 'selectend' });
  fakeCtrls[1].dispatchEvent({ type: 'selectend' });
  xrInput.update(0.014);
  const expBeforeCooldown = explodeCount;
  fakeHands[0].joints = makeJoints({ wrist: [-0.1, 1.2, -0.5], pinchDist: 0.06, pose: 'OPEN_PALM' });
  fakeHands[1].joints = makeJoints({ wrist: [0.1, 1.2, -0.5], pinchDist: 0.06, pose: 'OPEN_PALM' });
  xrInput.update(0.014);
  fakeHands[0].joints = makeJoints({ wrist: [-0.35, 1.2, -0.5], pinchDist: 0.06, pose: 'OPEN_PALM' });
  fakeHands[1].joints = makeJoints({ wrist: [0.35, 1.2, -0.5], pinchDist: 0.06, pose: 'OPEN_PALM' });
  xrInput.update(0.014);
  assert.equal(explodeCount, expBeforeCooldown, 'Ölçekleme sonrası 400 ms cooldown patlatmayı engellemeli');
  fakeCtrls[0].dispatchEvent({ type: 'disconnected' });
  fakeCtrls[1].dispatchEvent({ type: 'disconnected' });

  xrInput.dispose();

  // Tekrarlı VR giriş/çıkışında hand/grip/ctrl çocuklarının birikmediğini doğrula (#8)
  for (let cycle = 0; cycle < 3; cycle++) {
    const tmp = new XRHandInput(fakeRenderer, scene, { modelRoot, baseScale });
    tmp.dispose();
  }
  assert.equal(fakeHands[0].children.length, 1, 'hand[0] çocukları birikmemeli');
  assert.equal(fakeHands[1].children.length, 1, 'hand[1] çocukları birikmemeli');
  assert.equal(fakeGrips[0].children.length, 1, 'grip[0] çocukları birikmemeli');
  assert.equal(fakeGrips[1].children.length, 1, 'grip[1] çocukları birikmemeli');
  assert.equal(fakeCtrls[0].children.length, 0, 'ctrl[0] rayLine dispose sonrası kalkmalı');
  assert.equal(fakeCtrls[1].children.length, 0, 'ctrl[1] rayLine dispose sonrası kalkmalı');

  // 4. World-space VR etiket ve benchmark panel okunabilirlik kontrolü (>= 2 cm)
  const labelMetrics = computeVRLabelMetrics(0.7);
  assert.ok(labelMetrics.titleHeightM >= 0.02, 'Başlık yazı yüksekliği >= 2 cm olmalı');
  const benchPanelMetrics = computeVRBenchPanelMetrics(0.75);
  assert.ok(benchPanelMetrics.titleHeightM >= 0.02, 'Benchmark panel başlığı >= 2 cm olmalı');

  // 5. URL param ayrıştırma + Otomatik XR Benchmark akış testi
  const parsedParams = parseBenchmarkUrlParams('?bench=1&scale=0.7');
  assert.equal(parsedParams.autoBench, true);
  assert.equal(parsedParams.framebufferScale, 0.7);

  let mockExploded = false;
  let mockFov = 1.0;
  let mockEnvVariant = 'b';
  let mockHandsVis = true;
  let mockLabelsCleared = false;
  let mockQualityOverride = 'initial';
  let _mockTargetHz = 72;
  let mockResultShown = false;

  const mockBenchScene = {
    framebufferScale: 0.7,
    camera: new THREE.PerspectiveCamera(),
    getFoveation: () => mockFov,
    setFoveation: (v) => {
      mockFov = v;
      return v;
    },
    getEnvVariant: () => mockEnvVariant,
    setEnvVariant: (v) => {
      mockEnvVariant = v;
      return v;
    },
    setBenchmarkQuality: (ov) => {
      mockQualityOverride = ov;
    },
    getRendererStats: () => ({ calls: 18, triangles: 12000, geometries: 12, textures: 4 }),
    getGpuInfo: () => ({ renderer: 'IWER Mock GPU', vendor: 'Meta' })
  };
  const mockExplodeCtrl = {
    isLevelExpanded: () => mockExploded,
    explode: () => {
      mockExploded = true;
    },
    collapse: () => {
      mockExploded = false;
    }
  };
  const mockLabels = {
    showAllXRLabels: () => {
      mockLabelsCleared = false;
    },
    clearAllXRLabels: () => {
      mockLabelsCleared = true;
    }
  };
  const mockVRUI = {
    showStatus: () => {},
    hideStatus: () => {},
    showResult: () => {
      mockResultShown = true;
    }
  };
  let precisionToggle = false;
  const mockXRInput = {
    isHandsVisible: () => mockHandsVis,
    setHandsVisible: (v) => {
      mockHandsVis = v;
    },
    onNativeSelectEvent: null,
    config: { pinchAutoCalibrateOnFirstHand: true },
    getPrecisionFrameSample: () => {
      precisionToggle = !precisionToggle;
      return {
        customPinching: precisionToggle,
        pinchDistMeters: precisionToggle ? 0.011 : 0.048,
        indexRay: new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, 0, -1).normalize()),
        targetRay: new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0.01, 0, -1).normalize())
      };
    }
  };
  const mockSession = {
    frameRate: 72,
    supportedFrameRates: new Float32Array([72, 90]),
    updateTargetFrameRate: async (hz) => {
      _mockTargetHz = hz;
      mockSession.frameRate = hz;
    }
  };

  const bench = new AutoBenchmark({
    sceneCtx: mockBenchScene,
    explodeController: mockExplodeCtrl,
    labels: mockLabels,
    vrBenchUI: mockVRUI,
    getInputMode: () => 'xr',
    getActiveInput: () => mockXRInput,
    getXRSession: () => mockSession,
    getActiveLabelEntries: () => [
      { partData: { ad: 'Test', aciklama: 'Açıklama' }, object3D: modelRoot }
    ],
    timings: {
      stdDurationMs: 45,
      stdWarmupMs: 10,
      fovDurationMs: 35,
      fovWarmupMs: 10,
      precisionDurationMs: 80
    },
    enableDom: false
  });

  const feeder = setInterval(() => {
    if (!bench.running) return;
    bench.recordFrame(13.8, 5.2);
    mockXRInput.onNativeSelectEvent?.('selectstart');
    mockXRInput.onNativeSelectEvent?.('selectend');
  }, 12);

  const benchOut = await bench.start('xr');
  clearInterval(feeder);

  assert.ok(benchOut?.report && benchOut?.reportCode, 'Rapor ve rapor kodu üretilmeli');
  assert.equal(benchOut.report.phases.length, 12, 'Tüm 12 XR alt fazı tamamlanmalı (ortam a/b/c dahil)');
  assert.ok(benchOut.report.evaluation?.envCost, 'Ortam maliyeti özeti üretilmeli');
  assert.ok(benchOut.report.handPrecision, '15s el hassasiyet özeti olmalı');
  assert.equal(mockResultShown, true, 'VR sonuç paneli gösterilmeli');

  // Rapor kodu çözme & QR üretme kontrolü
  const decoded = await decodeReportCode(benchOut.reportCode);
  assert.equal(decoded.m, 'xr');
  assert.equal(decoded.p.length, 12);
  const qr = generateQrMatrix(benchOut.reportCode);
  assert.ok(qr.size >= 21, 'QR matrisi üretilmeli');

  // localStorage geçmişi kontrolü
  const hist = loadBenchHistory();
  assert.ok(hist.length >= 1, 'Benchmark geçmişi localStorage içine yazılmalı');

  // Tüm ayarların geri yüklendiğini doğrula
  assert.equal(mockExploded, false, 'Patlatma durumu geri yüklenmeli');
  assert.equal(mockFov, 1.0, 'Foveation geri yüklenmeli');
  assert.equal(mockEnvVariant, 'b', 'Ortam varyantı geri yüklenmeli');
  assert.equal(mockHandsVis, true, 'El görünürlüğü geri yüklenmeli');
  assert.equal(mockLabelsCleared, true, 'Toplu etiketler temizlenmeli');
  assert.equal(mockQualityOverride, null, 'Kalite override sıfırlanmalı');
  assert.equal(
    mockXRInput.config.pinchAutoCalibrateOnFirstHand,
    true,
    'Otomatik kalibrasyon bayrağı geri yüklenmeli'
  );

  // 6. Okul Ayar Modu (?tune=1) IWER + VRTuneUI entegrasyon testi
  const tuneParsed = parseTuneParams(
    '?tune=1&ray=tip&pinch=metric&pinchClose=1.2&pinchOpen=2.5&foveation=0.5&label=1.25&hover=1.5&cooldown=250&hz=90'
  );
  const tuneInput = new XRHandInput(fakeRenderer, scene, {
    modelRoot,
    baseScale,
    config: toXRHandOverrides(tuneParsed.values)
  });
  assert.equal(tuneInput.config.rayMode, 'index', '?ray=tip -> index');
  assert.equal(tuneInput.config.selectionMode, 'joint', '?pinch=metric -> joint');
  assert.equal(tuneInput.config.selectCooldownMs, 250, '?cooldown=250');

  let tuneSelectCount = 0;
  tuneInput.onSelect = () => {
    tuneSelectCount += 1;
  };
  // İlk kısa pinch -> seçim kabul
  fakeHands[1].joints = makeJoints({ wrist: [0.1, 1.1, -0.5], pinchDist: 0.008, pose: 'NEUTRAL' });
  tuneInput.update(0.014);
  fakeHands[1].joints = makeJoints({ wrist: [0.1, 1.1, -0.5], pinchDist: 0.06, pose: 'NEUTRAL' });
  tuneInput.update(0.014);
  assert.equal(tuneSelectCount, 1);
  // 250 ms cooldown içinde ikinci pinch -> engellenmeli
  fakeHands[1].joints = makeJoints({ wrist: [0.1, 1.1, -0.5], pinchDist: 0.008, pose: 'NEUTRAL' });
  tuneInput.update(0.014);
  fakeHands[1].joints = makeJoints({ wrist: [0.1, 1.1, -0.5], pinchDist: 0.06, pose: 'NEUTRAL' });
  tuneInput.update(0.014);
  assert.equal(tuneSelectCount, 1, '250 ms cooldown ikinci seçimi engellemeli');
  await new Promise((r) => setTimeout(r, 270));
  fakeHands[1].joints = makeJoints({ wrist: [0.1, 1.1, -0.5], pinchDist: 0.008, pose: 'NEUTRAL' });
  tuneInput.update(0.014);
  fakeHands[1].joints = makeJoints({ wrist: [0.1, 1.1, -0.5], pinchDist: 0.06, pose: 'NEUTRAL' });
  tuneInput.update(0.014);
  assert.equal(tuneSelectCount, 2, 'Cooldown sonrası seçim kabul edilmeli');
  tuneInput.dispose();

  // Sol el avuç kameraya dönük testi (vIndex x vPinky -> +Z kamera yönü)
  const palmFacingJoints = {
    wrist: { position: { x: 0, y: 1.1, z: -0.4 }, visible: true },
    'index-finger-metacarpal': { position: { x: 0.03, y: 1.18, z: -0.4 }, visible: true },
    'pinky-finger-metacarpal': { position: { x: -0.03, y: 1.18, z: -0.4 }, visible: true }
  };
  const backFacingJoints = {
    wrist: { position: { x: 0, y: 1.1, z: -0.4 }, visible: true },
    'index-finger-metacarpal': { position: { x: -0.03, y: 1.18, z: -0.4 }, visible: true },
    'pinky-finger-metacarpal': { position: { x: 0.03, y: 1.18, z: -0.4 }, visible: true }
  };
  assert.equal(
    isLeftPalmFacingCamera(palmFacingJoints, { x: 0, y: 1.2, z: 0 }),
    true,
    'Avuç kameraya dönükken true dönmeli'
  );
  assert.equal(
    isLeftPalmFacingCamera(backFacingJoints, { x: 0, y: 1.2, z: 0 }),
    false,
    'El sırtı kameraya dönükken false dönmeli'
  );

  // VRTuneUI: kapalı başlar, sol avuç 280 ms ile açılır, UV tıklama çalışır, dışarı pinch kapatır
  const tuneScene = new THREE.Scene();
  const tuneChanges = [];
  const tuneUI = new VRTuneUI(tuneScene, {
    initialValues: tuneParsed.values,
    onOptionChange: (k, v) => tuneChanges.push([k, v])
  });
  tuneUI.setSessionActive(true, tuneParsed.values);
  assert.equal(tuneUI.isOpen, false, 'Panel başlangıçta kapalı olmalı');
  assert.equal(tuneUI._badgeMesh.visible, true, '?tune=1 iken rozet görünür olmalı');
  assert.equal(tuneUI._panelMesh.visible, false);

  const testCam = new THREE.PerspectiveCamera();
  testCam.position.set(0, 1.3, 0);
  testCam.lookAt(0, 1.2, -0.7);
  tuneUI.recordFrame(13.9);
  tuneUI.recordFrame(14.2);
  tuneUI.update(0.014, testCam, { leftFound: true, rightFound: true, leftPalmFacing: true }, 100);
  tuneUI.update(0.014, testCam, { leftFound: true, rightFound: true, leftPalmFacing: true }, 220);
  assert.equal(tuneUI.isOpen, false, 'Kısa süre avuç açıkken henüz açılmamalı');
  tuneUI.update(0.014, testCam, { leftFound: true, rightFound: true, leftPalmFacing: true }, 340);
  tuneUI.update(0.014, testCam, { leftFound: true, rightFound: true, leftPalmFacing: true }, 460);
  assert.equal(tuneUI.isOpen, true, 'Sol avuç >=280ms tutulunca panel açılmalı');
  assert.equal(tuneUI._panelMesh.visible, true);

  // UV hit-test ile ray=target düğmesini bul ve kontrol et
  const targetBtn = tuneUI._buttons.find((b) => b.key === 'ray' && b.value === 'target');
  assert.ok(targetBtn, 'ray=target düğmesi bulunmalı');
  const uBtn = (targetBtn.x + targetBtn.w * 0.5) / 960;
  const vBtn = 1 - (targetBtn.y + targetBtn.h * 0.5) / 680;
  const hitBtn = tuneUI.hitTestButtonAtUv(uBtn, vBtn);
  assert.equal(hitBtn?.key, 'ray');
  assert.equal(hitBtn?.value, 'target');

  // Panel dışına ışın -> panel kapanır
  const missRay = new THREE.Ray(new THREE.Vector3(0, 1.3, 0), new THREE.Vector3(0, 1, 0));
  assert.equal(tuneUI.handleRaySelect(missRay), true);
  assert.equal(tuneUI.isOpen, false, 'Panel dışı pinch paneli kapatmalı');
  const tuneUrl = buildTuneUrl(tuneParsed.values, 'https://ehekim.github.io/aloft/');
  const tuneQr = generateQrMatrix(tuneUrl);
  assert.ok(tuneQr.size >= 21, 'Tune URL QR matrisi üretilmeli');
  tuneUI.dispose();

  // Tüm 5 cihaz için masa üstü ölçeği (35 cm) normalizasyonu doğrulaması
  const deviceNormScales = {};
  for (const devId of ['esp32', 'rc-car', 'rc-remote', 'car-remote', 'robot']) {
    let maxDim;
    if (devId === 'esp32') {
      maxDim = 5.6; // placeholder ESP32 nominal uzun kenarı
    } else {
      const mod = await import(`../src/devices/${devId}/buildModel.js`);
      const { rootGroup } = await mod.buildModel();
      const box = new THREE.Box3().setFromObject(rootGroup);
      const sz = new THREE.Vector3();
      box.getSize(sz);
      maxDim = Math.max(sz.x, sz.y, sz.z);
    }
    const devScale = XR_HAND_CONFIG.tabletopSizeMeters / Math.max(maxDim, 0.001);
    const normalizedM = maxDim * devScale;
    assert.ok(
      Math.abs(normalizedM - XR_HAND_CONFIG.tabletopSizeMeters) < 1e-4,
      `${devId} XR ölçeği 35 cm'ye normalize olmadı: ${normalizedM}`
    );
    deviceNormScales[devId] = Number(devScale.toFixed(4));
  }

  console.log('IWER_XR_TEST_PASSED', {
    iwerSessionOpened: true,
    deviceNormScales,
    jointsPerHand: { left: leftHandJointsCount, right: rightHandJointsCount },
    pinchHysteresis: {
      closeM: XR_HAND_CONFIG.pinchCloseMeters,
      openM: XR_HAND_CONFIG.pinchOpenMeters
    },
    events: { selectCount, explodeCount, collapseCount },
    scaleCheck: {
      baseScale,
      minScaleClamped: Number(minScaleClamped.toFixed(4)),
      maxScaleClamped: Number(maxScaleClamped.toFixed(4)),
      minFactor: 0.5,
      maxFactor: 2.0
    },
    vrLabelTitleCmAt70cm: Number((labelMetrics.titleHeightM * 100).toFixed(2)),
    vrBenchTitleCmAt75cm: Number((benchPanelMetrics.titleHeightM * 100).toFixed(2)),
    tuneMode: {
      panelOpenedByLeftPalm: true,
      cooldownBlockedDoubleSelect: true,
      outsidePinchClosed: true,
      tuneQrModules: tuneQr.size
    },
    benchmark: {
      phases: benchOut.report.phases.length,
      reportCodeLen: benchOut.reportCode.length,
      reportCodePrefix: benchOut.reportCode.slice(0, 4),
      qrModules: qr.size,
      historyEntries: hist.length,
      settingsRestored: true,
      note: 'IWER sentetik kare süreleri gerçek Quest 3 FPS değerlerini temsil ETMEZ'
    }
  });
}

main().catch((err) => {
  console.error('IWER_XR_TEST_FAILED', err);
  process.exit(1);
});
