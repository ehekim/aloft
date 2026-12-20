/**
 * Aloft — El Takibi (HandInput) Saf Birim Testleri
 *
 * 1) OneEuroFilter kararlılığı ve hız tepkisi
 * 2) computeHybridPinch (2D / 3D / hibrit eğim geçişi)
 * 3) computeCalibratedPinchThresholds
 * 4) classifyHand3D: avuç içi (OPEN_PALM), el sırtı (OPEN_PALM), eğik el, POINT, PINCH (histerezis), FIST
 * 5) TwoHandZoomStateMachine: 150 ms arm, dolly clamp, 200 ms tek el bırakma toleransı, çıkış
 * 6) computeRecordingStats ve pinchSensitivity localStorage kalıcılığı
 */

import assert from 'node:assert/strict';
import {
  OneEuroFilter,
  computeHybridPinch,
  computeCalibratedPinchThresholds,
  classifyHand3D,
  TwoHandZoomStateMachine,
  computeRecordingStats,
  loadPinchSensitivity,
  savePinchSensitivity
} from '../src/input/HandInput.js';
import { HAND_CONFIG } from '../src/input/handConfig.js';

function make3DHand({
  palmFacing = 'front',
  curl = { index: false, middle: false, ring: false, pinky: false },
  thumbOpen = true,
  pinchDist = 0.09
} = {}) {
  const zSign = palmFacing === 'back' ? -1 : 1;
  const xSign = palmFacing === 'tilted' ? 0.85 : 0;
  const zScale = palmFacing === 'tilted' ? 0.25 : 1;
  const lm = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));

  const pt = (x, y, z = 0) => ({
    x: x + z * xSign,
    y,
    z: z * zSign * zScale
  });

  // Bilek ve avuç kökü
  lm[0] = pt(0, 0, 0);
  lm[5] = pt(-0.035, -0.09, 0);
  lm[9] = pt(0, -0.095, 0);
  lm[13] = pt(0.03, -0.088, 0);
  lm[17] = pt(0.055, -0.075, 0);

  // Dört ana parmak
  const fingerDefs = [
    { mcp: 5, pip: 6, dip: 7, tip: 8, x: -0.035, key: 'index' },
    { mcp: 9, pip: 10, dip: 11, tip: 12, x: 0, key: 'middle' },
    { mcp: 13, pip: 14, dip: 15, tip: 16, x: 0.03, key: 'ring' },
    { mcp: 17, pip: 18, dip: 19, tip: 20, x: 0.055, key: 'pinky' }
  ];

  for (const f of fingerDefs) {
    const baseY = lm[f.mcp].y;
    if (curl[f.key]) {
      // Bükülü parmak: MCP->PIP->TIP dar açı ve bileğe yakın uç
      lm[f.pip] = pt(f.x, baseY - 0.035, 0.025);
      lm[f.dip] = pt(f.x, baseY - 0.015, 0.045);
      lm[f.tip] = pt(f.x, baseY + 0.01, 0.035);
    } else {
      // Açık parmak: düz zincir
      lm[f.pip] = pt(f.x, baseY - 0.035, 0);
      lm[f.dip] = pt(f.x, baseY - 0.06, 0);
      lm[f.tip] = pt(f.x, baseY - 0.085, 0);
    }
  }

  // Başparmak
  if (thumbOpen) {
    lm[1] = pt(-0.025, -0.02, 0.01);
    lm[2] = pt(-0.055, -0.045, 0.015);
    lm[3] = pt(-0.08, -0.068, 0.015);
    lm[4] = pt(-0.105, -0.088, 0.015);
  } else {
    lm[1] = pt(-0.02, -0.02, 0.015);
    lm[2] = pt(-0.015, -0.05, 0.035);
    lm[3] = pt(0.015, -0.058, 0.042);
    lm[4] = pt(0.035, -0.055, 0.038);
  }

  // İsteğe bağlı hassas pinch mesafesi ayarı (işaret + başparmak uçları)
  if (pinchDist !== null) {
    const ix = lm[8].x;
    const iy = lm[8].y;
    const iz = lm[8].z;
    lm[4] = { x: ix - pinchDist, y: iy, z: iz };
  }

  return lm;
}

// 1) OneEuroFilter
const f = new OneEuroFilter(1.8, 0.6, 1.0);
assert.equal(f.filter(0.5, 0), 0.5);
const steady = f.filter(0.52, 33);
assert.ok(steady > 0.5 && steady < 0.52, 'Sabit küçük gürültüyü yumuşatmalı');
const fast = f.filter(0.95, 66);
assert.ok(fast > 0.65, 'Hızlı harekette gecikmeyi azaltmalı');
f.reset();
assert.equal(f.filter(0.1, 100), 0.1);

// 2) computeHybridPinch
const openFront = make3DHand({ palmFacing: 'front', pinchDist: 0.095 });
const hybFront = computeHybridPinch(openFront, openFront, HAND_CONFIG);
assert.equal(hybFront.source, '2D', 'Kameraya dönük düz elde 2D kullanılmalı');

const tiltedHand = make3DHand({ palmFacing: 'tilted', pinchDist: 0.06 });
// Avuç içi normalini tam X eksenine (yan dönmüş el, nz = 0) çevir
tiltedHand[5] = { x: 0, y: -0.09, z: -0.035 };
tiltedHand[17] = { x: 0, y: -0.075, z: 0.055 };
const hybTilted = computeHybridPinch(tiltedHand, tiltedHand, HAND_CONFIG);
assert.equal(hybTilted.source, '3D', 'Aşırı eğik elde 3D kullanılmalı');

const mode2d = computeHybridPinch(openFront, openFront, { ...HAND_CONFIG, pinchMode: '2d' });
assert.equal(mode2d.w3D, 0);
const mode3d = computeHybridPinch(openFront, openFront, { ...HAND_CONFIG, pinchMode: '3d' });
assert.equal(mode3d.w3D, 1);

// 3) computeCalibratedPinchThresholds
const th = computeCalibratedPinchThresholds(0.8, 0.12, HAND_CONFIG, 0);
assert.ok(th.pinchCloseThreshold < th.pinchOpenThreshold, 'Kapanış < açılış histerezisi');
const thMore = computeCalibratedPinchThresholds(0.8, 0.12, HAND_CONFIG, 0.05);
assert.ok(thMore.pinchCloseThreshold > th.pinchCloseThreshold, 'Hassasiyet eşiği kaydırmalı');

// 4) classifyHand3D: avuç içi, el sırtı, yumruk, işaret, pinch histerezisi
const openPalmFront = make3DHand({ palmFacing: 'front', thumbOpen: true, pinchDist: null });
assert.equal(classifyHand3D(openPalmFront, false, HAND_CONFIG).gesture, 'OPEN_PALM');

const openPalmBack = make3DHand({ palmFacing: 'back', thumbOpen: true, pinchDist: null });
assert.equal(
  classifyHand3D(openPalmBack, false, HAND_CONFIG).gesture,
  'OPEN_PALM',
  'El sırtı dönükken de OPEN_PALM algılanmalı'
);

const fistHand = make3DHand({
  palmFacing: 'front',
  curl: { index: true, middle: true, ring: true, pinky: true },
  thumbOpen: false,
  pinchDist: null
});
assert.equal(classifyHand3D(fistHand, false, HAND_CONFIG).gesture, 'FIST');

const pointHand = make3DHand({
  palmFacing: 'front',
  curl: { index: false, middle: true, ring: true, pinky: true },
  thumbOpen: false,
  pinchDist: 0.09
});
assert.equal(classifyHand3D(pointHand, false, HAND_CONFIG).gesture, 'POINT');

const pinchClosed = make3DHand({
  palmFacing: 'front',
  curl: { index: false, middle: true, ring: true, pinky: true },
  thumbOpen: true,
  pinchDist: 0.02
});
assert.equal(classifyHand3D(pinchClosed, false, HAND_CONFIG).isPinching, true);

const pinchHyst = make3DHand({
  palmFacing: 'front',
  curl: { index: false, middle: true, ring: true, pinky: true },
  thumbOpen: true,
  pinchDist: 0.038 // ~0.40 ratio: kapalı değilken false, kapalıyken true
});
assert.equal(classifyHand3D(pinchHyst, false, HAND_CONFIG).isPinching, false);
assert.equal(classifyHand3D(pinchHyst, true, HAND_CONFIG).isPinching, true);

// 5) TwoHandZoomStateMachine
const zm = new TwoHandZoomStateMachine(HAND_CONFIG);
let zr = zm.update({
  rightGrabbing: true,
  leftGrabbing: true,
  rightPos: { x: 0.2, y: 0 },
  leftPos: { x: -0.2, y: 0 },
  camDist: 8,
  minDistance: 2,
  maxDistance: 20,
  nowMs: 0
});
assert.equal(zr.active, false, '150 ms dolmadan aktif olmamalı');

zr = zm.update({
  rightGrabbing: true,
  leftGrabbing: true,
  rightPos: { x: 0.2, y: 0 },
  leftPos: { x: -0.2, y: 0 },
  camDist: 8,
  minDistance: 2,
  maxDistance: 20,
  nowMs: 200
});
assert.equal(zr.entered, true);
assert.equal(zr.active, true);

// Elleri aç -> yakınlaş (mesafe küçülsün)
zr = zm.update({
  rightGrabbing: true,
  leftGrabbing: true,
  rightPos: { x: 0.4, y: 0 },
  leftPos: { x: -0.4, y: 0 },
  camDist: 8,
  minDistance: 2,
  maxDistance: 20,
  nowMs: 260
});
assert.ok(zr.targetCamDist < 8, 'Elleri açmak yakınlaştırmalı');

// Tek el bırakma toleransı (200 ms içinde aktif kalmalı)
zr = zm.update({
  rightGrabbing: true,
  leftGrabbing: false,
  rightPos: { x: 0.4, y: 0 },
  leftPos: { x: -0.4, y: 0 },
  camDist: zr.targetCamDist,
  minDistance: 2,
  maxDistance: 20,
  nowMs: 360
});
assert.equal(zr.active, true, '200 ms toleransta aktif kalmalı');

zr = zm.update({
  rightGrabbing: true,
  leftGrabbing: false,
  rightPos: { x: 0.4, y: 0 },
  leftPos: { x: -0.4, y: 0 },
  camDist: zr.targetCamDist,
  minDistance: 2,
  maxDistance: 20,
  nowMs: 620
});
assert.equal(zr.exited, true);
assert.equal(zr.active, false);

// 6) computeRecordingStats + pinchSensitivity localStorage kalıcılığı
const recStats = computeRecordingStats(
  [
    { videoTimeMs: 0, arrivalMs: 10, detectMs: 12, rawX: 0.1, rawY: 0.2, filteredX: 0.1, filteredY: 0.2 },
    { videoTimeMs: 33, arrivalMs: 45, detectMs: 14, rawX: 0.15, rawY: 0.22, filteredX: 0.12, filteredY: 0.21 },
    { videoTimeMs: 66, arrivalMs: 78, detectMs: 13, rawX: 0.18, rawY: 0.21, filteredX: 0.14, filteredY: 0.21 }
  ],
  [0, 16, 33, 50, 66]
);
assert.equal(recStats.sampleCount, 3);
assert.ok(recStats.cameraFps > 20);
assert.ok(recStats.rafFps > 50);

const mem = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k)
  }
});
assert.equal(savePinchSensitivity(0.08), true);
assert.equal(loadPinchSensitivity(0), 0.08);
assert.equal(savePinchSensitivity(0.99), true);
assert.equal(loadPinchSensitivity(0), 0.15, 'Üst sınır 0.15 olarak kırpılmalı');

console.log('HAND_TESTS_PASSED', {
  oneEuroVerified: true,
  hybridPinchVerified: true,
  posesVerified: ['OPEN_PALM_FRONT', 'OPEN_PALM_BACK', 'FIST', 'POINT', 'PINCH_HYSTERESIS'],
  twoHandZoomVerified: true,
  sensitivityPersisted: true
});
