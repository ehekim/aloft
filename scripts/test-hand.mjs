/**
 * Aloft — El Takibi Saf Matematik Birim Testleri
 *
 * 1) activeBoxMap (merkez, aktif kutu kenarları 0.175/0.825, ayna X, clamp)
 * 2) OneEuroFilter (sabit gürültü bastırma, hızlı tepki, reset)
 * 3) normalizedPinch (ölçekten bağımsızlık + 0.32/0.45 histerezis)
 * 4) classifyHandGesture (OPEN_PALM, FIST, PINCH, V_ZOOM, POINT)
 * 5) twoHandZoomDelta (yakınlaşma/uzaklaşma + 0.5x–2.5x ve min/max mesafe sınırları)
 * 6) singleHandZoomStep (ölü bölge, yukarı=yakınlaş, aşağı=uzaklaş)
 */

import assert from 'node:assert/strict';
import { HAND_CONFIG } from '../src/input/handConfig.js';
import {
  OneEuroFilter,
  activeBoxMap,
  normalizedPinch,
  classifyHandGesture,
  twoHandZoomDelta,
  singleHandZoomStep
} from '../src/input/handMath.js';

function makeHand({
  scale = 1,
  fingersOpen = { thumb: true, index: true, middle: true, ring: true, pinky: true },
  pinchRatio = null
} = {}) {
  const lm = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  const cx = 0.5;
  const cy = 0.7;
  const p = (dx, dy) => ({ x: cx + dx * scale, y: cy + dy * scale, z: 0 });

  const palm = 0.14;
  // Bilek ve MCP kökleri
  lm[0] = p(0, 0);
  lm[5] = p(-0.045, -palm);
  lm[9] = p(0, -palm);
  lm[13] = p(0.04, -palm * 0.96);
  lm[17] = p(0.075, -palm * 0.88);

  const defs = [
    { mcp: 5, pip: 6, dip: 7, tip: 8, dx: -0.045, key: 'index' },
    { mcp: 9, pip: 10, dip: 11, tip: 12, dx: 0, key: 'middle' },
    { mcp: 13, pip: 14, dip: 15, tip: 16, dx: 0.04, key: 'ring' },
    { mcp: 17, pip: 18, dip: 19, tip: 20, dx: 0.075, key: 'pinky' }
  ];

  for (const d of defs) {
    const baseY = -palm;
    if (fingersOpen[d.key]) {
      lm[d.pip] = p(d.dx, baseY - 0.055);
      lm[d.dip] = p(d.dx, baseY - 0.095);
      lm[d.tip] = p(d.dx, baseY - 0.13);
    } else {
      lm[d.pip] = p(d.dx, baseY - 0.035);
      lm[d.dip] = p(d.dx, baseY + 0.005);
      lm[d.tip] = p(d.dx, baseY + 0.035);
    }
  }

  // Başparmak
  if (fingersOpen.thumb) {
    lm[1] = p(-0.03, -0.03);
    lm[2] = p(-0.065, -0.065);
    lm[3] = p(-0.095, -0.1);
    lm[4] = p(-0.125, -0.13);
  } else {
    lm[1] = p(-0.02, -0.03);
    lm[2] = p(-0.01, -0.07);
    lm[3] = p(0.02, -0.09);
    lm[4] = p(0.04, -0.095);
  }

  if (pinchRatio !== null) {
    // dist(thumb, index) = pinchRatio * palmSize (aspect=1)
    lm[4] = { x: lm[8].x - pinchRatio * palm * scale, y: lm[8].y, z: 0 };
  }

  return lm;
}

// 1) activeBoxMap
const center = activeBoxMap(0.5, 0.5, HAND_CONFIG);
assert.ok(Math.abs(center.u - 0.5) < 1e-6);
assert.ok(Math.abs(center.v - 0.5) < 1e-6);
assert.ok(Math.abs(center.ndcX) < 1e-6);
assert.ok(Math.abs(center.ndcY) < 1e-6);

// Ayna X: rawX = 0.175 -> mirrorX = 0.825 -> u = 1, ndcX = +1
const leftEdge = activeBoxMap(0.175, 0.175, HAND_CONFIG);
assert.ok(Math.abs(leftEdge.u - 1) < 1e-6);
assert.ok(Math.abs(leftEdge.v - 0) < 1e-6);
assert.ok(Math.abs(leftEdge.ndcX - 1) < 1e-6);
assert.ok(Math.abs(leftEdge.ndcY - 1) < 1e-6);

const rightEdge = activeBoxMap(0.825, 0.825, HAND_CONFIG);
assert.ok(Math.abs(rightEdge.u - 0) < 1e-6);
assert.ok(Math.abs(rightEdge.v - 1) < 1e-6);

const clamped = activeBoxMap(-0.2, 1.4, HAND_CONFIG);
assert.equal(clamped.u, 1);
assert.equal(clamped.v, 1);
assert.equal(clamped.ndcX, 1);
assert.equal(clamped.ndcY, -1);

// 2) OneEuroFilter
const filter = new OneEuroFilter(1.6, 0.55, 1.0);
assert.equal(filter.filter(0.5, 0), 0.5);
const smoothed = filter.filter(0.52, 33);
assert.ok(smoothed > 0.5 && smoothed < 0.52, 'Küçük titreşimi yumuşatmalı');
const jump = filter.filter(0.95, 66);
assert.ok(jump > 0.62, 'Hızlı harekette gecikmeyi azaltmalı');
filter.reset();
assert.equal(filter.filter(0.1, 100), 0.1);

// 3) normalizedPinch (ölçekten bağımsız + histerezis)
const pSmall = normalizedPinch(makeHand({ scale: 0.5, pinchRatio: 0.25 }), false, HAND_CONFIG);
const pLarge = normalizedPinch(makeHand({ scale: 2.0, pinchRatio: 0.25 }), false, HAND_CONFIG);
assert.ok(Math.abs(pSmall.ratio - pLarge.ratio) < 1e-6, 'Pinch oranı el ölçeğinden bağımsız olmalı');
assert.equal(pSmall.isPinching, true);
assert.equal(pLarge.isPinching, true);

const pMidHand = makeHand({ scale: 1.0, pinchRatio: 0.38 }); // 0.32 < 0.38 < 0.45
assert.equal(normalizedPinch(pMidHand, false, HAND_CONFIG).isPinching, false);
assert.equal(normalizedPinch(pMidHand, true, HAND_CONFIG).isPinching, true);

const pOpen = makeHand({ scale: 1.0, pinchRatio: 0.55 });
assert.equal(normalizedPinch(pOpen, true, HAND_CONFIG).isPinching, false);

// 4) classifyHandGesture
const openPalm = makeHand({
  fingersOpen: { thumb: true, index: true, middle: true, ring: true, pinky: true },
  pinchRatio: 0.9
});
assert.equal(classifyHandGesture(openPalm, false, HAND_CONFIG).gesture, 'OPEN_PALM');

const fist = makeHand({
  fingersOpen: { thumb: false, index: false, middle: false, ring: false, pinky: false },
  pinchRatio: null
});
// Başparmak avuç içine doğru (serçe tarafına) kıvrılı, işaret ucuna ~0.2 * palm yakınlıkta
fist[4] = { x: fist[8].x + 0.028, y: fist[8].y, z: 0 };
const fistCls = classifyHandGesture(fist, false, HAND_CONFIG);
assert.equal(fistCls.gesture, 'FIST');
assert.equal(fistCls.isPinching, false);

const pinch = makeHand({
  fingersOpen: { thumb: true, index: true, middle: false, ring: false, pinky: false },
  pinchRatio: 0.22
});
assert.equal(classifyHandGesture(pinch, false, HAND_CONFIG).gesture, 'PINCH');

const vZoom = makeHand({
  fingersOpen: { thumb: false, index: true, middle: true, ring: false, pinky: false },
  pinchRatio: 0.85
});
assert.equal(classifyHandGesture(vZoom, false, HAND_CONFIG).gesture, 'V_ZOOM');

const point = makeHand({
  fingersOpen: { thumb: false, index: true, middle: false, ring: false, pinky: false },
  pinchRatio: 0.85
});
assert.equal(classifyHandGesture(point, false, HAND_CONFIG).gesture, 'POINT');

// 5) twoHandZoomDelta
const zIn = twoHandZoomDelta({
  startDist: 0.4,
  currentDist: 0.8,
  baseCamDist: 10,
  minZoom: 0.5,
  maxZoom: 2.5,
  minDistance: 2,
  maxDistance: 30
});
assert.equal(zIn.targetDist, 5);
assert.equal(zIn.zoomFactor, 2);

const zOutClamped = twoHandZoomDelta({
  startDist: 0.8,
  currentDist: 0.1,
  baseCamDist: 10,
  minZoom: 0.5,
  maxZoom: 2.5,
  minDistance: 2,
  maxDistance: 30
});
assert.equal(zOutClamped.targetDist, 20, '0.5x alt sınırı korunmalı');

const zInClamped = twoHandZoomDelta({
  startDist: 0.2,
  currentDist: 2.0,
  baseCamDist: 10,
  minZoom: 0.5,
  maxZoom: 2.5,
  minDistance: 2,
  maxDistance: 30
});
assert.equal(zInClamped.targetDist, 4, '2.5x üst sınırı korunmalı');

// 6) singleHandZoomStep
assert.equal(
  singleHandZoomStep({ currentY: 0.52, anchorY: 0.5, deadzone: 0.035, rate: 2.2, dtSec: 0.033 }),
  1.0,
  'Ölü bölge içinde hareket olmamalı'
);
assert.ok(
  singleHandZoomStep({ currentY: 0.35, anchorY: 0.5, deadzone: 0.035, rate: 2.2, dtSec: 0.033 }) < 1.0,
  'Yukarı hareket yakınlaştırmalı'
);
assert.ok(
  singleHandZoomStep({ currentY: 0.65, anchorY: 0.5, deadzone: 0.035, rate: 2.2, dtSec: 0.033 }) > 1.0,
  'Aşağı hareket uzaklaştırmalı'
);

console.log('HAND_TESTS_PASSED', {
  activeBoxVerified: true,
  oneEuroVerified: true,
  normalizedPinchScaleInvariant: true,
  gesturesVerified: ['OPEN_PALM', 'FIST', 'PINCH', 'V_ZOOM', 'POINT'],
  twoHandZoomVerified: true,
  singleHandVZoomVerified: true
});
