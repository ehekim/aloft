/**
 * Aloft — Saf El Takibi Matematiği
 *
 * DOM, Three.js veya MediaPipe bağımlılığı içermez; tüm fonksiyonlar
 * doğrudan Node birim testlerinde çalıştırılabilir.
 */

import { HAND_CONFIG } from './handConfig.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function dist2D(a, b, aspect = 1) {
  const dx = (a.x - b.x) * aspect;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

/**
 * Tek eksenli One-Euro Filter (düşük hızda titreşimi bastırır, hızlı harekette gecikmeyi düşürür).
 */
export class OneEuroFilter {
  constructor(minCutoff = 1.6, beta = 0.55, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this._x = null;
    this._dx = 0;
    this._lastTs = null;
  }

  _alpha(cutoff, dtSec) {
    const tau = 1 / (2 * Math.PI * Math.max(cutoff, 0.001));
    return 1 / (1 + tau / Math.max(dtSec, 0.0001));
  }

  filter(value, timestampMs) {
    if (!Number.isFinite(value)) return this._x ?? 0;
    if (this._x === null || this._lastTs === null) {
      this._x = value;
      this._dx = 0;
      this._lastTs = timestampMs;
      return value;
    }

    const rawDt = (timestampMs - this._lastTs) / 1000;
    const dtSec = clamp(rawDt > 0 ? rawDt : 1 / 30, 1 / 240, 0.25);
    this._lastTs = timestampMs;

    const rawDx = (value - this._x) / dtSec;
    const aD = this._alpha(this.dCutoff, dtSec);
    this._dx = this._dx + aD * (rawDx - this._dx);

    const cutoff = this.minCutoff + this.beta * Math.abs(this._dx);
    const aX = this._alpha(cutoff, dtSec);
    this._x = this._x + aX * (value - this._x);
    return this._x;
  }

  reset() {
    this._x = null;
    this._dx = 0;
    this._lastTs = null;
  }
}

/**
 * Kamera kadrajının ortasındaki aktif kutuyu (varsayılan X/Y: 0.175..0.825)
 * ayna çevirmeli ve yumuşak clamp'li olarak ekran/NDC koordinatlarına eşler.
 */
export function activeBoxMap(rawX, rawY, cfg = HAND_CONFIG) {
  const min = Number.isFinite(cfg.activeBoxMin) ? cfg.activeBoxMin : 0.175;
  const max = Number.isFinite(cfg.activeBoxMax) ? cfg.activeBoxMax : 0.825;
  const span = Math.max(max - min, 1e-4);

  const mx = cfg.mirrorX ? 1 - rawX : rawX;
  const u = clamp((mx - min) / span, 0, 1);
  const v = clamp((rawY - min) / span, 0, 1);

  return {
    u,
    v,
    ndcX: u * 2 - 1,
    ndcY: 1 - v * 2
  };
}

/**
 * Ölçekten bağımsız, histerezisli pinch hesabı:
 *   ratio = dist(thumb_tip, index_tip) / dist(wrist, middle_mcp)
 */
export function normalizedPinch(landmarks, wasPinching = false, cfg = HAND_CONFIG, aspect = 1) {
  if (!landmarks || landmarks.length < 10) {
    return { ratio: Infinity, isPinching: false, palmSize: 0 };
  }
  const palmSize = dist2D(landmarks[0], landmarks[9], aspect);
  const safePalm = Math.max(palmSize, 1e-4);
  const pinchDist = dist2D(landmarks[4], landmarks[8], aspect);
  const ratio = pinchDist / safePalm;

  const closeTh = cfg.pinchCloseThreshold ?? 0.32;
  const openTh = cfg.pinchOpenThreshold ?? 0.45;
  const isPinching = wasPinching ? ratio < openTh : ratio < closeTh;

  return { ratio, isPinching, palmSize: safePalm };
}

function fingerRatio(lm, tipIdx, pipIdx, aspect) {
  const tipDist = dist2D(lm[tipIdx], lm[0], aspect);
  const pipDist = dist2D(lm[pipIdx], lm[0], aspect);
  return tipDist / Math.max(pipDist, 1e-4);
}

/**
 * Tek el landmark dizisinden jest sınıflandırır.
 * Çıktı jestleri: 'OPEN_PALM' | 'FIST' | 'PINCH' | 'V_ZOOM' | 'POINT' | 'NONE'
 */
export function classifyHandGesture(landmarks, wasPinching = false, cfg = HAND_CONFIG, aspect = 1) {
  if (!landmarks || landmarks.length < 21) {
    return {
      gesture: 'NONE',
      isPinching: false,
      pinchRatio: Infinity,
      fingers: { thumb: false, index: false, middle: false, ring: false, pinky: false }
    };
  }

  const openR = cfg.fingerOpenRatio ?? 1.15;
  const closedR = cfg.fingerClosedRatio ?? 1.06;
  const thumbOpenR = cfg.thumbOpenRatio ?? 0.58;

  const idxR = fingerRatio(landmarks, 8, 6, aspect);
  const midR = fingerRatio(landmarks, 12, 10, aspect);
  const rngR = fingerRatio(landmarks, 16, 14, aspect);
  const pnkR = fingerRatio(landmarks, 20, 18, aspect);

  const indexOpen = idxR >= openR;
  const middleOpen = midR >= openR;
  const ringOpen = rngR >= openR;
  const pinkyOpen = pnkR >= openR;

  const indexClosed = idxR <= closedR;
  const middleClosed = midR <= closedR;
  const ringClosed = rngR <= closedR;
  const pinkyClosed = pnkR <= closedR;

  const pinch = normalizedPinch(landmarks, wasPinching, cfg, aspect);
  const thumbSpread = dist2D(landmarks[4], landmarks[17], aspect) / pinch.palmSize;
  const thumbOpen = thumbSpread >= thumbOpenR;

  const fingers = {
    thumb: thumbOpen,
    index: indexOpen,
    middle: middleOpen,
    ring: ringOpen,
    pinky: pinkyOpen
  };

  // Gerçek yumruğu PINCH'ten önce ayır: dört ana parmak da bükülü ve başparmak kapalı
  const isTightFist =
    indexClosed && middleClosed && ringClosed && pinkyClosed && !thumbOpen;
  if (isTightFist) {
    return { gesture: 'FIST', isPinching: false, pinchRatio: pinch.ratio, fingers };
  }

  if (pinch.isPinching) {
    return { gesture: 'PINCH', isPinching: true, pinchRatio: pinch.ratio, fingers };
  }

  if (indexOpen && middleOpen && ringOpen && pinkyOpen && thumbOpen) {
    return { gesture: 'OPEN_PALM', isPinching: false, pinchRatio: pinch.ratio, fingers };
  }

  if (indexOpen && middleOpen && ringClosed && pinkyClosed) {
    return { gesture: 'V_ZOOM', isPinching: false, pinchRatio: pinch.ratio, fingers };
  }

  if (indexOpen && middleClosed && ringClosed && pinkyClosed) {
    return { gesture: 'POINT', isPinching: false, pinchRatio: pinch.ratio, fingers };
  }

  return { gesture: 'NONE', isPinching: false, pinchRatio: pinch.ratio, fingers };
}

/**
 * İki el pinch mesafe oranından sınırlanmış hedef kamera mesafesi hesaplar.
 * Eller açılınca (currentDist > startDist) yakınlaşır (targetDist küçülür).
 */
export function twoHandZoomDelta({
  startDist,
  currentDist,
  baseCamDist,
  minZoom = HAND_CONFIG.zoomMinFactor,
  maxZoom = HAND_CONFIG.zoomMaxFactor,
  minDistance = 0.8,
  maxDistance = 35
}) {
  if (!Number.isFinite(startDist) || startDist <= 1e-4 || !Number.isFinite(currentDist) || currentDist <= 1e-4) {
    return { targetDist: baseCamDist, zoomFactor: 1 };
  }
  const safeBase = Math.max(baseCamDist, 1e-4);
  const rawZoom = clamp(currentDist / startDist, minZoom, maxZoom);
  const rawTarget = safeBase / rawZoom;
  const loDist = Math.max(minDistance, safeBase / maxZoom);
  const hiDist = Math.min(maxDistance, safeBase / minZoom);
  const targetDist = loDist <= hiDist ? clamp(rawTarget, loDist, hiDist) : clamp(rawTarget, minDistance, maxDistance);
  return {
    targetDist,
    zoomFactor: safeBase / Math.max(targetDist, 1e-4)
  };
}

/**
 * Tek el V-işareti dikey hareketinden ölü bölgeli zoom mesafe çarpanı üretir.
 * Yukarı hareket (currentY < anchorY) -> < 1.0 (yakınlaş).
 * Aşağı hareket (currentY > anchorY) -> > 1.0 (uzaklaş).
 */
export function singleHandZoomStep({
  currentY,
  anchorY,
  deadzone = HAND_CONFIG.singleHandZoomDeadzone,
  rate = HAND_CONFIG.singleHandZoomRate,
  dtSec = 1 / 30
}) {
  const dy = anchorY - currentY; // yukarı = pozitif
  if (!Number.isFinite(dy) || Math.abs(dy) <= deadzone) {
    return 1.0;
  }
  const effectiveDy = dy > 0 ? dy - deadzone : dy + deadzone;
  const safeDt = clamp(dtSec, 0, 0.1);
  return Math.exp(-effectiveDy * rate * safeDt);
}
