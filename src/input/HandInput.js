import * as THREE from 'three';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { HAND_CONFIG } from './handConfig.js';
import { emitSound } from '../audio/events.js';

// MediaPipe 21 el eklemi bağlantı çizgileri (iskelet çizimi için)
const HAND_CONNECTIONS = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4], // Başparmak
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8], // İşaret
  [0, 9],
  [9, 10],
  [10, 11],
  [11, 12], // Orta
  [0, 13],
  [13, 14],
  [14, 15],
  [15, 16], // Yüzük
  [0, 17],
  [17, 18],
  [18, 19],
  [19, 20], // Serçe
  [5, 9],
  [9, 13],
  [13, 17] // Avuç içi kemeri
];

const FINGERTIP_INDICES = new Set([4, 8, 12, 16, 20]);
const GESTURE_LIST = ['POINT', 'PINCH', 'OPEN_PALM', 'FIST'];
const HAND_SLOTS = ['right', 'left'];

const GESTURE_LABELS_TR = {
  NONE: 'Beklemede',
  POINT: 'İşaret (Hover)',
  PINCH: 'Pinch (Seç / Çevir)',
  OPEN_PALM: 'Açık Avuç (Patlat)',
  FIST: 'Yumruk (Topla)',
  ZOOM: 'İki El Zoom'
};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function clamp01(value) {
  return clamp(value, 0, 1);
}

function dist2D(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function dist3D(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
}

function jointAngleDeg(a, b, c) {
  const abx = a.x - b.x;
  const aby = a.y - b.y;
  const abz = (a.z || 0) - (b.z || 0);
  const cbx = c.x - b.x;
  const cby = c.y - b.y;
  const cbz = (c.z || 0) - (b.z || 0);

  const magAB = Math.hypot(abx, aby, abz);
  const magCB = Math.hypot(cbx, cby, cbz);
  if (magAB < 1e-6 || magCB < 1e-6) return 0;

  const cosAngle = clamp((abx * cbx + aby * cby + abz * cbz) / (magAB * magCB), -1, 1);
  return (Math.acos(cosAngle) * 180) / Math.PI;
}

function scoreOpen(value, closed, open) {
  if (open === closed) return value >= open ? 1 : 0;
  return clamp01((value - closed) / (open - closed));
}

function percentile(values, p) {
  if (!values || values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

function rmsDelta(points) {
  if (points.length < 2) return 0;
  let sumSq = 0;
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i - 1].x;
    const dy = points[i].y - points[i - 1].y;
    sumSq += dx * dx + dy * dy;
  }
  return Math.sqrt(sumSq / (points.length - 1));
}

/* -------------------------------------------------------------------------- */
/* Saf Yardımcılar (birim testlerde doğrudan kullanılır)                      */
/* -------------------------------------------------------------------------- */

function smoothingFactor(teSec, cutoffHz) {
  const r = 2 * Math.PI * cutoffHz * teSec;
  return r / (r + 1);
}

function exponentialSmoothing(alpha, current, previous) {
  return alpha * current + (1 - alpha) * previous;
}

export class OneEuroFilter {
  constructor(minCutoff = 1.8, beta = 0.6, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this._xPrev = null;
    this._dxPrev = 0;
    this._tPrevMs = null;
  }

  filter(value, timestampMs) {
    if (this._xPrev === null || this._tPrevMs === null) {
      this._xPrev = value;
      this._dxPrev = 0;
      this._tPrevMs = timestampMs;
      return value;
    }

    const teSec = Math.max((timestampMs - this._tPrevMs) / 1000, 1 / 240);
    const aD = smoothingFactor(teSec, this.dCutoff);
    const dx = (value - this._xPrev) / teSec;
    const dxHat = exponentialSmoothing(aD, dx, this._dxPrev);

    const cutoff = this.minCutoff + this.beta * Math.abs(dxHat);
    const a = smoothingFactor(teSec, cutoff);
    const xHat = exponentialSmoothing(a, value, this._xPrev);

    this._xPrev = xHat;
    this._dxPrev = dxHat;
    this._tPrevMs = timestampMs;
    return xHat;
  }

  getVelocity() {
    return this._dxPrev;
  }

  reset() {
    this._xPrev = null;
    this._dxPrev = 0;
    this._tPrevMs = null;
  }
}

class LandmarkFilter2D {
  constructor(count, cfg) {
    this.filtersX = Array.from(
      { length: count },
      () => new OneEuroFilter(cfg.oneEuroMinCutoff, cfg.oneEuroBeta, cfg.oneEuroDCutoff)
    );
    this.filtersY = Array.from(
      { length: count },
      () => new OneEuroFilter(cfg.oneEuroMinCutoff, cfg.oneEuroBeta, cfg.oneEuroDCutoff)
    );
  }

  filter(landmarks, videoTimeMs) {
    return landmarks.map((lm, i) => ({
      x: this.filtersX[i].filter(lm.x, videoTimeMs),
      y: this.filtersY[i].filter(lm.y, videoTimeMs)
    }));
  }

  getVelocity(index) {
    return {
      x: this.filtersX[index].getVelocity(),
      y: this.filtersY[index].getVelocity()
    };
  }

  reset() {
    for (let i = 0; i < this.filtersX.length; i++) {
      this.filtersX[i].reset();
      this.filtersY[i].reset();
    }
  }
}

function fingerOpenScore3D(lm, mcpIdx, pipIdx, tipIdx, cfg) {
  const wrist = lm[0];
  const angle = jointAngleDeg(lm[mcpIdx], lm[pipIdx], lm[tipIdx]);
  const ratio = dist3D(lm[tipIdx], wrist) / Math.max(dist3D(lm[pipIdx], wrist), 1e-5);
  const angleScore = scoreOpen(angle, cfg.fingerClosedAngleDeg, cfg.fingerOpenAngleDeg);
  const ratioScore = scoreOpen(ratio, cfg.fingerClosedRatio3D, cfg.fingerOpenRatio3D);
  return {
    angle,
    ratio,
    open: 0.6 * angleScore + 0.4 * ratioScore
  };
}

const PINCH_CALIB_STORAGE_KEY = 'aloft.pinchCalibration.v1';
const LEGACY_PINCH_CALIB_STORAGE_KEY = 'anatome.pinchCalibration.v1';
const PINCH_SENS_STORAGE_KEY = 'aloft.pinchSensitivity.v1';

export function loadPinchSensitivity(fallback = 0) {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(PINCH_SENS_STORAGE_KEY);
    if (raw === null) return fallback;
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      return clamp(parsed, -0.15, 0.15);
    }
  } catch {
    // localStorage erişilemiyor
  }
  return fallback;
}

export function savePinchSensitivity(value) {
  try {
    if (typeof localStorage === 'undefined') return false;
    const clamped = clamp(Number(value) || 0, -0.15, 0.15);
    localStorage.setItem(PINCH_SENS_STORAGE_KEY, String(clamped));
    return true;
  } catch {
    return false;
  }
}

/**
 * 2D normalize ve 3B dünya koordinatlı pinch mesafelerini hibrit olarak birleştirir.
 * El kameraya yaklaşık dönükken (düşük eğim) kararlı 2D normalize mesafeyi,
 * çok eğikken 3B dünya mesafesini kullanır.
 */
export function computeHybridPinch(lm2D, lm3D, cfg = HAND_CONFIG) {
  const handSize3D = Math.max(dist3D(lm3D[0], lm3D[9]), 1e-5);
  const pinch3D = dist3D(lm3D[4], lm3D[8]) / handSize3D;

  let pinch2D = pinch3D;
  if (lm2D && lm2D[0] && lm2D[4] && lm2D[8] && lm2D[9]) {
    const handSize2D = Math.max(dist2D(lm2D[0], lm2D[9]), 1e-5);
    pinch2D = dist2D(lm2D[4], lm2D[8]) / handSize2D;
  }

  // Avuç içi normal vektöründen eğim tahmini: v1 = 0->5, v2 = 0->17
  let tilt = 0;
  if (lm3D[0] && lm3D[5] && lm3D[17]) {
    const v1x = lm3D[5].x - lm3D[0].x;
    const v1y = lm3D[5].y - lm3D[0].y;
    const v1z = (lm3D[5].z || 0) - (lm3D[0].z || 0);
    const v2x = lm3D[17].x - lm3D[0].x;
    const v2y = lm3D[17].y - lm3D[0].y;
    const v2z = (lm3D[17].z || 0) - (lm3D[0].z || 0);

    const nx = v1y * v2z - v1z * v2y;
    const ny = v1z * v2x - v1x * v2z;
    const nz = v1x * v2y - v1y * v2x;
    const mag = Math.hypot(nx, ny, nz);
    if (mag > 1e-6) {
      tilt = clamp01(1 - Math.abs(nz) / mag);
    }
  }

  const mode = cfg.pinchMode || 'hybrid';
  if (mode === '2d') {
    return { ratio: pinch2D, pinch2D, pinch3D, tilt, w3D: 0, source: '2D' };
  }
  if (mode === '3d') {
    return { ratio: pinch3D, pinch2D, pinch3D, tilt, w3D: 1, source: '3D' };
  }

  const low = Number(cfg.pinchHybridTiltLow ?? 0.25);
  const high = Math.max(low + 0.05, Number(cfg.pinchHybridTiltHigh ?? 0.65));
  const w3D = clamp01((tilt - low) / (high - low));
  const ratio = pinch2D * (1 - w3D) + pinch3D * w3D;
  const source = w3D <= 0.05 ? '2D' : w3D >= 0.95 ? '3D' : 'HYB';
  return { ratio, pinch2D, pinch3D, tilt, w3D, source };
}

/**
 * Kişisel açık/kapalı pinch oranlarından histerezisli eşikleri hesaplar.
 */
export function computeCalibratedPinchThresholds(
  openRatio,
  closedRatio,
  cfg = HAND_CONFIG,
  sensitivity = 0
) {
  const safeClosed = Number.isFinite(closedRatio) ? closedRatio : 0.14;
  const safeOpen = Number.isFinite(openRatio) ? openRatio : 0.78;
  const span = Math.max(safeOpen - safeClosed, 0.2);

  const closeFrac = Number(cfg.pinchCalibCloseFrac ?? 0.35);
  const openFrac = Number(cfg.pinchCalibOpenFrac ?? 0.55);
  const sens = clamp(Number(sensitivity) || 0, -0.15, 0.15);

  const closeTh = clamp(safeClosed + span * closeFrac + sens, 0.1, 0.85);
  const openTh = clamp(Math.max(closeTh + 0.06, safeClosed + span * openFrac + sens), 0.16, 0.95);
  return {
    pinchCloseThreshold: Number(closeTh.toFixed(3)),
    pinchOpenThreshold: Number(openTh.toFixed(3))
  };
}

export function loadPinchCalibration() {
  try {
    if (typeof localStorage === 'undefined') return null;
    let raw = localStorage.getItem(PINCH_CALIB_STORAGE_KEY);
    let migratedFromLegacy = false;
    if (!raw) {
      raw = localStorage.getItem(LEGACY_PINCH_CALIB_STORAGE_KEY);
      migratedFromLegacy = Boolean(raw);
    }
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      Number.isFinite(parsed.openRatio) &&
      Number.isFinite(parsed.closedRatio) &&
      parsed.openRatio > parsed.closedRatio
    ) {
      if (migratedFromLegacy) {
        localStorage.setItem(PINCH_CALIB_STORAGE_KEY, JSON.stringify(parsed));
        localStorage.removeItem(LEGACY_PINCH_CALIB_STORAGE_KEY);
      }
      return parsed;
    }
  } catch {
    // localStorage erişilemiyor veya bozuk JSON
  }
  return null;
}

export function savePinchCalibration(data) {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(PINCH_CALIB_STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

/**
 * 21 adet metrik 3B world landmark noktasından jest sınıflandırması yapar.
 * `lm2D` verildiğinde hibrit 2D/3B pinch mesafesi kullanılır.
 */
export function classifyHand3D(lm, wasPinching = false, cfg = HAND_CONFIG, lm2D = null) {
  const wrist = lm[0];
  const handSize3D = Math.max(dist3D(wrist, lm[9]), 1e-5);

  const index = fingerOpenScore3D(lm, 5, 6, 8, cfg);
  const middle = fingerOpenScore3D(lm, 9, 10, 12, cfg);
  const ring = fingerOpenScore3D(lm, 13, 14, 16, cfg);
  const pinky = fingerOpenScore3D(lm, 17, 18, 20, cfg);

  const thumbAngle = jointAngleDeg(lm[2], lm[3], lm[4]);
  const thumbPalmRatio = dist3D(lm[4], lm[17]) / handSize3D;
  const thumbAngleScore = scoreOpen(thumbAngle, cfg.thumbClosedAngleDeg, cfg.thumbOpenAngleDeg);
  const thumbPalmScore = scoreOpen(
    thumbPalmRatio,
    cfg.thumbPalmClosedRatio3D,
    cfg.thumbPalmOpenRatio3D
  );

  const t = 0.45 * thumbAngleScore + 0.55 * thumbPalmScore;
  const i = index.open;
  const m = middle.open;
  const r = ring.open;
  const p = pinky.open;

  const pinchInfo = lm2D
    ? computeHybridPinch(lm2D, lm, cfg)
    : {
        ratio: dist3D(lm[4], lm[8]) / handSize3D,
        pinch2D: dist3D(lm[4], lm[8]) / handSize3D,
        pinch3D: dist3D(lm[4], lm[8]) / handSize3D,
        tilt: 1,
        w3D: 1,
        source: '3D'
      };
  const pinchRatio = pinchInfo.ratio;
  const isFistShape = i < 0.28 && m < 0.28 && r < 0.28 && p < 0.28;

  let isPinching;
  if (wasPinching) {
    isPinching = pinchRatio <= cfg.pinchOpenThreshold;
  } else {
    isPinching = pinchRatio < cfg.pinchCloseThreshold && !isFistShape;
  }

  // İmleç halkası için 0..1 pinch kapanma oranı (1 = tam pinch)
  const fullOpenRef = Math.max(cfg.pinchOpenThreshold + 0.34, cfg.pinchCloseThreshold + 0.45);
  const pinchCloseness = clamp01(
    (fullOpenRef - pinchRatio) / Math.max(fullOpenRef - cfg.pinchCloseThreshold, 0.08)
  );

  const pinchRange = Math.max(cfg.pinchOpenThreshold - cfg.pinchCloseThreshold, 0.05);
  const pinchRaw = clamp01(1 - (pinchRatio - cfg.pinchCloseThreshold) / (pinchRange * 1.6));
  const pinchConf = isFistShape && !wasPinching ? pinchRaw * 0.2 : pinchRaw;

  const openPalmConf = clamp01(((t + i + m + r + p) / 5) * Math.min(i, m, r, p) ** 0.5);
  const fistConf = clamp01(
    ((1 - i + (1 - m) + (1 - r) + (1 - p)) / 4) *
      (0.7 + 0.3 * (1 - t)) *
      (1 - Math.max(i, m, r, p) * 0.85)
  );
  const pointConf = clamp01(i * (1 - Math.max(m, r, p) * 0.92) * (1 - pinchConf * 0.7));

  const confidences = {
    POINT: pointConf,
    PINCH: isPinching ? Math.max(pinchConf, 0.72) : pinchConf,
    OPEN_PALM: openPalmConf,
    FIST: fistConf
  };

  let gesture = 'NONE';
  if (isPinching) {
    gesture = 'PINCH';
  } else if (i < 0.32 && m < 0.32 && r < 0.32 && p < 0.32 && t < 0.55) {
    gesture = 'FIST';
  } else if (t > 0.52 && i > 0.58 && m > 0.58 && r > 0.58 && p > 0.58) {
    gesture = 'OPEN_PALM';
  } else if (i > 0.58 && m < 0.42 && r < 0.42 && p < 0.42) {
    gesture = 'POINT';
  }

  return {
    gesture,
    isPinching,
    pinchRatio,
    pinchCloseness,
    pinchInfo,
    fingerAngles: {
      thumb: Math.round(thumbAngle),
      index: Math.round(index.angle),
      middle: Math.round(middle.angle),
      ring: Math.round(ring.angle),
      pinky: Math.round(pinky.angle)
    },
    confidences
  };
}

/**
 * İki el yakınlaştırma/uzaklaştırma + hafif pan durum makinesi.
 * - Her iki el PINCH veya FIST (tutma) durumundayken 150ms sonra aktif olur.
 * - Tek el bıraktığında 200ms toleransla aktif kalır.
 * - Mesafe oranı kamerayı [minDistance, maxDistance] içinde ölçekler.
 */
export class TwoHandZoomStateMachine {
  constructor(cfg = HAND_CONFIG) {
    this.cfg = cfg;
    this.active = false;
    this.armStartMs = null;
    this.graceStartMs = null;
    this.armProgress = 0;

    this.startDist = 0;
    this.startCamDist = 0;
    this.currentCamDist = 0;
    this.prevMid = null;
  }

  /**
   * @param {Object} params
   * @param {boolean} params.rightGrabbing
   * @param {boolean} params.leftGrabbing
   * @param {{x: number, y: number} | null} params.rightPos
   * @param {{x: number, y: number} | null} params.leftPos
   * @param {number} params.camDist
   * @param {number} params.minDistance
   * @param {number} params.maxDistance
   * @param {number} params.nowMs
   */
  update({
    rightGrabbing,
    leftGrabbing,
    rightPos,
    leftPos,
    camDist,
    minDistance,
    maxDistance,
    nowMs
  }) {
    const bothVisible = Boolean(rightPos && leftPos);
    const bothGrabbing = bothVisible && rightGrabbing && leftGrabbing;
    const eitherGrabbing = bothVisible && (rightGrabbing || leftGrabbing);

    if (!this.active) {
      if (bothGrabbing) {
        if (this.armStartMs === null) {
          this.armStartMs = nowMs;
        }
        const elapsed = nowMs - this.armStartMs;
        this.armProgress = clamp01(elapsed / this.cfg.twoHandZoomHoldMs);
        if (elapsed >= this.cfg.twoHandZoomHoldMs) {
          const dist = Math.max(Math.hypot(rightPos.x - leftPos.x, rightPos.y - leftPos.y), 0.05);
          this.active = true;
          this.graceStartMs = null;
          this.armProgress = 1;
          this.startDist = dist;
          this.startCamDist = camDist;
          this.currentCamDist = camDist;
          this.prevMid = {
            x: (rightPos.x + leftPos.x) * 0.5,
            y: (rightPos.y + leftPos.y) * 0.5
          };
          return {
            entered: true,
            exited: false,
            active: true,
            armProgress: 1,
            targetCamDist: camDist,
            panDelta: { x: 0, y: 0 }
          };
        }
        return {
          entered: false,
          exited: false,
          active: false,
          armProgress: this.armProgress,
          targetCamDist: camDist,
          panDelta: { x: 0, y: 0 }
        };
      }

      this.armStartMs = null;
      this.armProgress = 0;
      return {
        entered: false,
        exited: false,
        active: false,
        armProgress: 0,
        targetCamDist: camDist,
        panDelta: { x: 0, y: 0 }
      };
    }

    // Aktif zoom durumu: tek el bırakınca 200ms tolerans
    if (!bothGrabbing) {
      if (eitherGrabbing) {
        if (this.graceStartMs === null) {
          this.graceStartMs = nowMs;
        }
        if (nowMs - this.graceStartMs <= this.cfg.twoHandZoomGraceMs) {
          return {
            entered: false,
            exited: false,
            active: true,
            armProgress: 1,
            targetCamDist: this.currentCamDist,
            panDelta: { x: 0, y: 0 }
          };
        }
      }

      // Tolerans doldu veya iki el de bıraktı
      this.reset();
      return {
        entered: false,
        exited: true,
        active: false,
        armProgress: 0,
        targetCamDist: camDist,
        panDelta: { x: 0, y: 0 }
      };
    }

    // İki el aktif tutuyor: dolly oranı + orta nokta pan deltası
    this.graceStartMs = null;
    const handDist = Math.max(Math.hypot(rightPos.x - leftPos.x, rightPos.y - leftPos.y), 0.05);
    const ratio = this.startDist / handDist;
    const rawTarget = this.startCamDist * Math.pow(ratio, this.cfg.zoomSensitivity);
    const clampedTarget = clamp(rawTarget, minDistance, maxDistance);

    this.currentCamDist += (clampedTarget - this.currentCamDist) * this.cfg.zoomSmoothing;

    const mid = {
      x: (rightPos.x + leftPos.x) * 0.5,
      y: (rightPos.y + leftPos.y) * 0.5
    };
    const panDelta = this.prevMid
      ? { x: mid.x - this.prevMid.x, y: mid.y - this.prevMid.y }
      : { x: 0, y: 0 };
    this.prevMid = mid;

    return {
      entered: false,
      exited: false,
      active: true,
      armProgress: 1,
      targetCamDist: this.currentCamDist,
      panDelta
    };
  }

  reset() {
    this.active = false;
    this.armStartMs = null;
    this.graceStartMs = null;
    this.armProgress = 0;
    this.prevMid = null;
  }
}

/**
 * 5 saniyelik R tuşu kaydından istatistiksel özet çıkarır.
 */
export function computeRecordingStats(samples, rafTimestamps = []) {
  const intervals = [];
  const detectTimes = [];
  const rawPts = [];
  const filtPts = [];

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    detectTimes.push(s.detectMs);
    if (s.rawX != null && s.rawY != null) {
      rawPts.push({ x: s.rawX, y: s.rawY });
    }
    if (s.filteredX != null && s.filteredY != null) {
      filtPts.push({ x: s.filteredX, y: s.filteredY });
    }
    if (i > 0) {
      intervals.push(s.arrivalMs - samples[i - 1].arrivalMs);
    }
  }

  let cameraFps = 0;
  if (samples.length >= 2) {
    const spanSec = (samples[samples.length - 1].videoTimeMs - samples[0].videoTimeMs) / 1000;
    if (spanSec > 0.05) {
      cameraFps = (samples.length - 1) / spanSec;
    }
  }

  let rafFps = 0;
  if (rafTimestamps.length >= 2) {
    const spanSec = (rafTimestamps[rafTimestamps.length - 1] - rafTimestamps[0]) / 1000;
    if (spanSec > 0.05) {
      rafFps = (rafTimestamps.length - 1) / spanSec;
    }
  }

  const detectAvgMs =
    detectTimes.length > 0 ? detectTimes.reduce((a, b) => a + b, 0) / detectTimes.length : 0;

  return {
    sampleCount: samples.length,
    intervalMedianMs: Number(percentile(intervals, 50).toFixed(1)),
    intervalP95Ms: Number(percentile(intervals, 95).toFixed(1)),
    detectAvgMs: Number(detectAvgMs.toFixed(1)),
    detectP95Ms: Number(percentile(detectTimes, 95).toFixed(1)),
    cameraFps: Number(cameraFps.toFixed(1)),
    rafFps: Number(rafFps.toFixed(1)),
    rawJitterRms: Number(rmsDelta(rawPts).toFixed(4)),
    filteredJitterRms: Number(rmsDelta(filtPts).toFixed(4))
  };
}

function createHandSlot(side, cfg) {
  return {
    side,
    filter2D: new LandmarkFilter2D(21, cfg),
    visible: false,
    lastSeenMs: -Infinity,
    handednessScore: 0,
    lastWrist2D: null,
    filtered2D: null,
    rawCursorNdc: { x: 0, y: 0 },
    filteredCursorNdc: { x: 0, y: 0 },
    cursorVelNdc: { x: 0, y: 0 },
    pinchMidNdc: { x: 0, y: 0 },
    classification: null,
    isPinching: false,
    isGrabbing: false,
    lastActivePointPinchMs: -Infinity,
    holdGesture: null,
    holdStartMs: 0,
    holdProgress: 0,
    cooldownUntilMs: 0
  };
}

/* -------------------------------------------------------------------------- */
/* HandInput v3 Adaptörü (MouseInput ile birebir aynı arayüz)                 */
/* -------------------------------------------------------------------------- */

function resolveAssetUrl(relPath) {
  if (typeof window !== 'undefined' && window.location?.href) {
    try {
      return new URL(relPath, window.location.href).href;
    } catch {
      return relPath;
    }
  }
  return relPath;
}

export class HandInput {
  constructor(
    domElement,
    {
      controls = null,
      getExplodeState = null,
      explodeButton = null,
      collapseButton = null,
      backButton = null,
      onPerfSample = null,
      debugEnabled = false,
      config = HAND_CONFIG
    } = {}
  ) {
    this.domElement = domElement;
    this.controls = controls;
    this.getExplodeState = getExplodeState;
    this.explodeButton = explodeButton;
    this.collapseButton = collapseButton;
    this.backButton = backButton;
    this.onPerfSample = onPerfSample;
    this.debugEnabled = Boolean(debugEnabled);
    this.config = { ...config };

    // Kayıtlı pinch kalibrasyonu ve hassasiyetini yükle (localStorage, try/catch)
    this._calibration = loadPinchCalibration();
    this._pinchSensitivity = loadPinchSensitivity(Number(this.config.pinchSensitivity) || 0);
    this._applyPinchThresholds();
    this._calibActive = false;
    this._calibAutoTried = Boolean(this._calibration);
    this._calibStartMs = 0;
    this._calibOpenSamples = [];
    this._calibClosedSamples = [];

    // --- Ortak Girdi Arayüzü (MouseInput ile birebir aynı) ---
    this.pointer = { x: 0, y: 0 };
    this.isPointerActive = false;
    this.isDragging = false;
    this.isOverUI = false;
    this.onSelect = null;
    this.onExplode = null;
    this.onCollapse = null;
    this.onBack = null;

    // Çalışma modu ve yaşam döngüsü
    this.delegate = 'GPU';
    this.executionMode = 'Main';
    this.isRunning = false;
    this._disposed = false;

    // OrbitControls damping çakışmasını önle (dispose'da geri yükle)
    this._savedEnableDamping = this.controls ? this.controls.enableDamping : true;
    if (this.controls) {
      this.controls.enableDamping = false;
    }

    // Worker / Main thread detector + arka basınç
    this._worker = null;
    this._workerBusy = false;
    this._creatingBitmap = false;
    this._pendingFrame = false;
    this._droppedFrames = 0;
    this._lastDispatchMs = -Infinity;
    this._videoResolution = `${this.config.cameraWidth}x${this.config.cameraHeight}`;
    this._workerInputResolution = '—';
    this.handLandmarker = null;
    this.video = null;
    this.stream = null;
    this._rvfcHandle = null;
    this._detectRafHandle = null;
    this._cursorRafHandle = null;
    this._lastVideoTime = -1;
    this._lastVideoTimeMs = 0;
    this._lastArrivalVideoMs = -Infinity;

    // İki el slotu (ayrı filtre, ayrı jest, ayrı cooldown)
    this._hands = {
      right: createHandSlot('right', config),
      left: createHandSlot('left', config)
    };
    this._pointerHandSide = config.dominantHand;
    this._hadAnyHand = false;

    // Tek kademeli yumuşatma: OneEuro hedefi + sınırlı doğrusal ekstrapolasyon
    this._filteredTarget = { x: 0, y: 0 };
    this._filteredVel = { x: 0, y: 0 };
    this._lastSampleArrivalMs = 0;
    this._pointerHistory = [];
    this._hasCursorPosition = false;
    this._cursorVisible = false;
    this._cursorLastRafMs = 0;

    // Doğrudan 1:1 trackball döndürme + atalet
    this._singlePinching = false;
    this._pinchStartMs = 0;
    this._pinchStartMidNdc = { x: 0, y: 0 };
    this._pinchLastMidNdc = { x: 0, y: 0 };
    this._pinchLastVideoMs = 0;
    this._pinchMaxMove = 0;
    this._frozenPointer = { x: 0, y: 0 };
    this._angVelTheta = 0;
    this._angVelPhi = 0;

    // + / - butonunda basılı tutarak sürekli yakınlaş/uzaklaş
    this._holdingZoomBtn = null;
    this._holdingZoomRepeated = false;

    // İki el zoom durum makinesi
    this._zoomSM = new TwoHandZoomStateMachine(config);
    this._zoomReleaseUntilMs = 0;

    // Yeniden kullanılabilir Three.js vektörleri
    this._orbitOffset = new THREE.Vector3();
    this._orbitSpherical = new THREE.Spherical();
    this._panRight = new THREE.Vector3();
    this._panUp = new THREE.Vector3();

    // HTML buton hover
    this._hoveredButton = null;

    // Görsel durum
    this._triggerFlashUntilMs = 0;
    this._lastTriggeredLabel = '';
    this._debugVisible = this.debugEnabled ? Boolean(config.debugDefaultVisible) : false;
    this._skeletonVisible = config.skeletonOverlayDefaultVisible;
    this._skeletonHasContent = false;

    // Performans ve gecikme telemetrisi
    this._camFpsSamples = [];
    this._intervalSamples = [];
    this._lastResultArrivalMs = null;
    this._camFps = 0;
    this._detectMsEma = 0;
    this._frameToCursorMsEma = 0;
    this._intervalP95Ms = 0;
    this._pendingFrameCaptureMs = null;
    this._lastProcessMs = 0;
    this._lastSkeletonMs = 0;
    this._skeletonScaleX = 1;
    this._skeletonScaleY = 1;

    // R tuşu 5 saniyelik kayıt
    this._recording = false;
    this._recordEndMs = 0;
    this._recordSamples = [];
    this._recordRafTimes = [];
    this._recordSummaryText = 'R: 5s Kayıt';

    // DOM katmanları
    this._createSkeletonOverlay();
    this._createGrabBadge();
    this._createCalibrationUI();
    this._createCursorUI();
    this._createDebugUI();

    // Olay dinleyicileri
    this._handleKeyDown = this._handleKeyDown.bind(this);
    this._handleVisibilityChange = this._handleVisibilityChange.bind(this);
    this._domRect = null;
    this._refreshDomRect = () => {
      this._domRect = this.domElement?.getBoundingClientRect?.() || null;
    };
    this._refreshDomRect();
    this._handleResize = () => {
      this._refreshDomRect();
      this._resizeSkeletonOverlay();
    };
    this._cancelInertia = () => {
      this._angVelTheta = 0;
      this._angVelPhi = 0;
    };
    this._handleExplodeClick = () => this.onExplode?.();
    this._handleCollapseClick = () => this.onCollapse?.();
    this._handleBackClick = () => this.onBack?.();

    window.addEventListener('keydown', this._handleKeyDown);
    window.addEventListener('resize', this._handleResize);
    document.addEventListener('visibilitychange', this._handleVisibilityChange);
    this.domElement.addEventListener('pointerdown', this._cancelInertia, { passive: true });
    this.explodeButton?.addEventListener('click', this._handleExplodeClick);
    this.collapseButton?.addEventListener('click', this._handleCollapseClick);
    this.backButton?.addEventListener('click', this._handleBackClick);
  }

  /* ------------------------------------------------------------------------ */
  /* Başlatma: Kamera + Web Worker (başarısızsa ana thread fallback)          */
  /* ------------------------------------------------------------------------ */

  async start() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Tarayıcınız kamera erişimini (getUserMedia) desteklemiyor.');
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: this.config.cameraWidth, max: this.config.cameraWidth },
          height: { ideal: this.config.cameraHeight, max: this.config.cameraHeight },
          frameRate: { ideal: this.config.cameraFpsIdeal, min: this.config.cameraFpsMin },
          facingMode: 'user'
        },
        audio: false
      });
    } catch (err) {
      if (err && err.name === 'OverconstrainedError') {
        try {
          this.stream = await navigator.mediaDevices.getUserMedia({
            video: {
              width: { ideal: this.config.cameraWidth },
              height: { ideal: this.config.cameraHeight },
              frameRate: { ideal: this.config.cameraFpsIdeal },
              facingMode: 'user'
            },
            audio: false
          });
        } catch (fallbackErr) {
          throw new Error('Kamera başlatılamadı — fare moduna dönüldü.', { cause: fallbackErr });
        }
      } else if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
        throw new Error('Kamera izni reddedildi — fare moduna dönüldü.', { cause: err });
      } else if (err && (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError')) {
        throw new Error('Kamera bulunamadı — fare moduna dönüldü.', { cause: err });
      } else {
        throw new Error('Kamera başlatılamadı — fare moduna dönüldü.', { cause: err });
      }
    }

    if (this._disposed) {
      this._stopStream();
      return;
    }

    this.video = document.createElement('video');
    this.video.srcObject = this.stream;
    this.video.playsInline = true;
    this.video.muted = true;
    await this.video.play();

    if (this.video.videoWidth > 0 && this.video.videoHeight > 0) {
      this._videoResolution = `${this.video.videoWidth}x${this.video.videoHeight}`;
    }

    // Önce Module Web Worker dene; hata/zaman aşımında ana thread'e düş
    let workerStarted = false;
    if (
      this.config.useWorker &&
      typeof Worker !== 'undefined' &&
      typeof createImageBitmap === 'function'
    ) {
      try {
        await this._startWorker();
        workerStarted = true;
        this.executionMode = 'Worker';
      } catch (workerErr) {
        console.warn('[HandInput] Web Worker başlatılamadı, ana thread kullanılıyor:', workerErr);
        this._terminateWorker();
      }
    }

    if (!workerStarted) {
      await this._startMainThreadDetector();
      this.executionMode = 'Main';
    }

    if (this._disposed) {
      this.dispose();
      return;
    }

    this._delegateEl.textContent = `${this.delegate}/${this.executionMode}`;
    this.isRunning = true;
    this._cursorLastRafMs = performance.now();
    this._scheduleNextFrame();
    this._scheduleCursorLoop();
  }

  _startWorker() {
    return new Promise((resolve, reject) => {
      const worker = new Worker(new URL('./handWorker.js', import.meta.url), {
        type: 'module'
      });
      this._worker = worker;

      const timer = setTimeout(() => {
        reject(new Error('Worker init zaman aşımı'));
      }, this.config.workerInitTimeoutMs);

      const handleInitMsg = (event) => {
        const msg = event.data;
        if (!msg) return;
        if (msg.type === 'ready') {
          clearTimeout(timer);
          worker.removeEventListener('message', handleInitMsg);
          worker.addEventListener('message', (e) => this._handleWorkerMessage(e));
          this.delegate = msg.delegate || 'CPU';
          resolve();
        } else if (msg.type === 'error') {
          clearTimeout(timer);
          worker.removeEventListener('message', handleInitMsg);
          reject(new Error(msg.message || 'Worker hatası'));
        }
      };

      worker.addEventListener('message', handleInitMsg);
      worker.addEventListener('error', (err) => {
        clearTimeout(timer);
        reject(new Error(err?.message || 'Worker yükleme hatası'));
      });

      worker.postMessage({
        type: 'init',
        config: {
          wasmPath: resolveAssetUrl(this.config.wasmPath),
          modelPath: resolveAssetUrl(this.config.modelPath),
          numHands: this.config.numHands,
          minHandDetectionConfidence: this.config.minHandDetectionConfidence,
          minHandPresenceConfidence: this.config.minHandPresenceConfidence,
          minTrackingConfidence: this.config.minTrackingConfidence
        }
      });
    });
  }

  _handleWorkerMessage(event) {
    const msg = event.data;
    if (!msg || this._disposed) return;

    if (msg.type === 'frame-error') {
      this._workerBusy = false;
      console.warn('[HandInput] Worker kare hatası:', msg.message);
      this._drainPendingFrame();
      return;
    }

    if (msg.type === 'result') {
      this._workerBusy = false;
      this._onDetectionResult(msg, msg.detectMs, msg.videoTimeMs, msg.frameCaptureMs);
      this._drainPendingFrame();
    }
  }

  _drainPendingFrame() {
    if (
      !this._pendingFrame ||
      this._disposed ||
      !this.isRunning ||
      !this.video ||
      document.hidden
    ) {
      return;
    }
    const minIntervalMs = this._getMinDetectIntervalMs();
    if (performance.now() - this._lastDispatchMs < minIntervalMs) {
      return;
    }
    this._pendingFrame = false;
    this._submitVideoFrame(this.video.currentTime * 1000);
  }

  _getMinDetectIntervalMs() {
    const hz = this._hadAnyHand
      ? Number(this.config.detectHzActive ?? 30)
      : Number(this.config.detectHzIdle ?? 10);
    return 1000 / Math.max(1, hz);
  }

  _terminateWorker() {
    if (this._worker) {
      try {
        this._worker.postMessage({ type: 'dispose' });
      } catch {
        // Sessizce geç
      }
      this._worker.terminate();
      this._worker = null;
    }
    this._workerBusy = false;
    this._creatingBitmap = false;
    this._pendingFrame = false;
  }

  async _startMainThreadDetector() {
    const vision = await FilesetResolver.forVisionTasks(resolveAssetUrl(this.config.wasmPath));
    const createOptions = (delegate) => ({
      baseOptions: {
        modelAssetPath: resolveAssetUrl(this.config.modelPath),
        delegate
      },
      runningMode: 'VIDEO',
      numHands: this.config.numHands,
      minHandDetectionConfidence: this.config.minHandDetectionConfidence,
      minHandPresenceConfidence: this.config.minHandPresenceConfidence,
      minTrackingConfidence: this.config.minTrackingConfidence
    });

    try {
      this.handLandmarker = await HandLandmarker.createFromOptions(vision, createOptions('GPU'));
      this.delegate = 'GPU';
    } catch (gpuError) {
      console.warn('[HandInput] GPU delegate başarısız, CPU moduna düşülüyor:', gpuError);
      this.handLandmarker = await HandLandmarker.createFromOptions(vision, createOptions('CPU'));
      this.delegate = 'CPU';
    }
  }

  /* ------------------------------------------------------------------------ */
  /* UI Katmanları: Tam Ekran İskelet, Tutuluyor Rozeti, İmleç, Debug Panel   */
  /* ------------------------------------------------------------------------ */

  _createSkeletonOverlay() {
    this._skeletonCanvas = document.createElement('canvas');
    this._skeletonCanvas.className = 'hand-skeleton-overlay';
    this._skeletonCtx = this._skeletonCanvas.getContext('2d');
    document.body.appendChild(this._skeletonCanvas);
    this._resizeSkeletonOverlay();
  }

  _resizeSkeletonOverlay() {
    if (!this._skeletonCanvas) return;
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const maxW = Math.max(240, Number(this.config.skeletonMaxCanvasWidth ?? 640));
    const scale = Math.min(1, maxW / w);
    const cw = Math.max(1, Math.round(w * scale));
    const ch = Math.max(1, Math.round(h * scale));
    this._skeletonCanvas.width = cw;
    this._skeletonCanvas.height = ch;
    this._skeletonCanvas.style.width = `${w}px`;
    this._skeletonCanvas.style.height = `${h}px`;
    this._skeletonScaleX = cw / w;
    this._skeletonScaleY = ch / h;
    this._skeletonCtx?.setTransform(1, 0, 0, 1, 0, 0);
  }

  _applyPinchThresholds() {
    if (this._calibration) {
      const th = computeCalibratedPinchThresholds(
        this._calibration.openRatio,
        this._calibration.closedRatio,
        this.config,
        this._pinchSensitivity
      );
      this.config.pinchCloseThreshold = th.pinchCloseThreshold;
      this.config.pinchOpenThreshold = th.pinchOpenThreshold;
    } else {
      const baseClose = Number(HAND_CONFIG.pinchCloseThreshold ?? 0.34);
      const baseOpen = Number(HAND_CONFIG.pinchOpenThreshold ?? 0.46);
      const sens = clamp(this._pinchSensitivity, -0.15, 0.15);
      this.config.pinchCloseThreshold = Number(clamp(baseClose + sens, 0.1, 0.85).toFixed(3));
      this.config.pinchOpenThreshold = Number(
        clamp(
          Math.max(this.config.pinchCloseThreshold + 0.06, baseOpen + sens),
          0.16,
          0.95
        ).toFixed(3)
      );
    }
  }

  _createCalibrationUI() {
    this._calibBannerEl = document.createElement('div');
    this._calibBannerEl.className = 'hand-calib-banner';
    this._calibBannerEl.hidden = true;

    const top = document.createElement('div');
    top.className = 'hand-calib-top';
    this._calibTextEl = document.createElement('span');
    this._calibTextEl.className = 'hand-calib-text';
    this._calibTextEl.textContent = 'Pinch Kalibrasyonu';

    const skipBtn = document.createElement('button');
    skipBtn.type = 'button';
    skipBtn.className = 'hand-calib-skip';
    skipBtn.textContent = 'Atla';
    skipBtn.addEventListener('click', () => this.cancelCalibration());
    top.append(this._calibTextEl, skipBtn);

    const track = document.createElement('div');
    track.className = 'hand-calib-track';
    this._calibFillEl = document.createElement('div');
    this._calibFillEl.className = 'hand-calib-fill';
    track.appendChild(this._calibFillEl);

    this._calibBannerEl.append(top, track);
    document.body.appendChild(this._calibBannerEl);
  }

  startCalibration() {
    this._calibActive = true;
    this._calibAutoTried = true;
    this._calibStartMs = performance.now();
    this._calibOpenSamples = [];
    this._calibClosedSamples = [];
    if (this._calibBannerEl) {
      this._calibBannerEl.hidden = false;
      this._calibTextEl.textContent = 'Elini aç (1/2) · 2.5 sn';
      this._calibFillEl.style.width = '0%';
    }
  }

  cancelCalibration() {
    this._calibActive = false;
    this._calibAutoTried = true;
    if (this._calibBannerEl) {
      this._calibBannerEl.hidden = true;
    }
  }

  _updateCalibration(slot, nowMs) {
    if (!this._calibActive || !this._calibBannerEl) return;
    const duration = Math.max(1000, Number(this.config.pinchCalibDurationMs ?? 5000));
    const half = duration * 0.5;
    const elapsed = nowMs - this._calibStartMs;
    const ratio = slot.classification?.pinchRatio;

    if (Number.isFinite(ratio)) {
      if (elapsed < half) {
        // İlk 400 ms hazırlık payı
        if (elapsed >= 350) this._calibOpenSamples.push(ratio);
      } else {
        if (elapsed >= half + 350) this._calibClosedSamples.push(ratio);
      }
    }

    const pct = clamp01(elapsed / duration) * 100;
    this._calibFillEl.style.width = `${pct.toFixed(1)}%`;
    this._calibTextEl.textContent =
      elapsed < half
        ? `Elini aç (1/2) · ${((half - elapsed) / 1000).toFixed(1)}s`
        : `Pinch yap (2/2) · ${Math.max(0, (duration - elapsed) / 1000).toFixed(1)}s`;

    if (elapsed >= duration) {
      this._finishCalibration();
    }
  }

  _finishCalibration() {
    this._calibActive = false;
    if (this._calibBannerEl) this._calibBannerEl.hidden = true;

    const openMed = percentile(this._calibOpenSamples, 50);
    const closedMed = percentile(this._calibClosedSamples, 50);
    if (
      this._calibOpenSamples.length >= 4 &&
      this._calibClosedSamples.length >= 4 &&
      openMed > closedMed + 0.12
    ) {
      this._calibration = {
        openRatio: Number(openMed.toFixed(3)),
        closedRatio: Number(closedMed.toFixed(3)),
        updatedAt: Date.now()
      };
      savePinchCalibration(this._calibration);
      this._applyPinchThresholds();
      this._triggerFlash('KALİBRE EDİLDİ', performance.now());
      console.info('[HandInput] Pinch kalibrasyonu kaydedildi:', {
        ...this._calibration,
        closeTh: this.config.pinchCloseThreshold,
        openTh: this.config.pinchOpenThreshold
      });
    } else {
      console.warn('[HandInput] Kalibrasyon aralığı yetersiz; varsayılan/önceki eşik korundu.');
    }
  }

  getPerfSnapshot() {
    return {
      delegate: this.delegate,
      executionMode: this.executionMode,
      camFps: this._camFps,
      detectMs: this._detectMsEma,
      intervalP95Ms: this._intervalP95Ms,
      droppedFrames: this._droppedFrames,
      videoResolution: this._videoResolution,
      workerInputResolution: this._workerInputResolution,
      lastProcessMs: this._lastProcessMs,
      lastSkeletonMs: this._lastSkeletonMs,
      debugVisible: this._debugVisible,
      skeletonVisible: this._skeletonVisible
    };
  }

  _createGrabBadge() {
    this._grabBadgeEl = document.createElement('div');
    this._grabBadgeEl.className = 'hand-grab-badge';
    this._grabBadgeEl.textContent = 'Tutuluyor · Döndürülüyor';
    this._grabBadgeEl.hidden = true;
    document.body.appendChild(this._grabBadgeEl);
  }

  _createCursorUI() {
    const size = this.config.cursorSizePx;
    this._cursorEl = document.createElement('div');
    this._cursorEl.className = 'hand-cursor';
    this._cursorEl.hidden = true;
    this._cursorEl.style.setProperty('--cursor-size', `${size}px`);

    const ringEl = document.createElement('div');
    ringEl.className = 'hand-cursor-ring';

    const svgNS = 'http://www.w3.org/2000/svg';
    const progressSvg = document.createElementNS(svgNS, 'svg');
    progressSvg.setAttribute('class', 'hand-cursor-progress');
    progressSvg.setAttribute('viewBox', '0 0 44 44');

    const radius = 18;
    this._ringCircumference = 2 * Math.PI * radius;

    this._progressCircle = document.createElementNS(svgNS, 'circle');
    this._progressCircle.setAttribute('class', 'hand-cursor-hold-arc');
    this._progressCircle.setAttribute('cx', '22');
    this._progressCircle.setAttribute('cy', '22');
    this._progressCircle.setAttribute('r', String(radius));
    this._progressCircle.setAttribute('stroke-dasharray', String(this._ringCircumference));
    this._progressCircle.setAttribute('stroke-dashoffset', String(this._ringCircumference));
    progressSvg.appendChild(this._progressCircle);

    const pinchRadius = 13.5;
    this._pinchCircumference = 2 * Math.PI * pinchRadius;
    this._pinchCircle = document.createElementNS(svgNS, 'circle');
    this._pinchCircle.setAttribute('class', 'hand-cursor-pinch-arc');
    this._pinchCircle.setAttribute('cx', '22');
    this._pinchCircle.setAttribute('cy', '22');
    this._pinchCircle.setAttribute('r', String(pinchRadius));
    this._pinchCircle.setAttribute('stroke-dasharray', String(this._pinchCircumference));
    this._pinchCircle.setAttribute('stroke-dashoffset', String(this._pinchCircumference));
    progressSvg.appendChild(this._pinchCircle);

    this._cursorLabelEl = document.createElement('span');
    this._cursorLabelEl.className = 'hand-cursor-label';

    this._cursorEl.append(progressSvg, ringEl, this._cursorLabelEl);
    document.body.appendChild(this._cursorEl);
  }

  _createDebugUI() {
    this._debugEl = document.createElement('aside');
    this._debugEl.className = 'hand-debug';
    this._debugEl.hidden = !this._debugVisible;

    const header = document.createElement('div');
    header.className = 'hand-debug-header';

    this._gestureBadgeEl = document.createElement('span');
    this._gestureBadgeEl.className = 'hand-debug-gesture';
    this._gestureBadgeEl.textContent = GESTURE_LABELS_TR.NONE;

    const meta = document.createElement('span');
    meta.className = 'hand-debug-meta';
    this._delegateEl = document.createElement('span');
    this._delegateEl.textContent = `${this.delegate}/${this.executionMode}`;
    this._fpsEl = document.createElement('span');
    this._fpsEl.textContent = '0 fps';
    meta.append(this._delegateEl, ' · ', this._fpsEl);

    header.append(this._gestureBadgeEl, meta);

    this._metricsEl = document.createElement('div');
    this._metricsEl.className = 'hand-debug-metrics';
    this._metricsEl.textContent = 'p95: — ms · Tespit: — ms · Gecikme: — ms';

    this._debugCanvas = document.createElement('canvas');
    this._debugCanvas.className = 'hand-debug-canvas';
    this._debugCanvas.width = 240;
    this._debugCanvas.height = 180;
    this._debugCtx = this._debugCanvas.getContext('2d');

    this._confidenceBars = {};
    const barsWrap = document.createElement('div');
    barsWrap.className = 'hand-debug-bars';

    for (const gesture of GESTURE_LIST) {
      const row = document.createElement('div');
      row.className = 'hand-debug-bar-row';

      const nameEl = document.createElement('span');
      nameEl.className = 'hand-debug-bar-name';
      nameEl.textContent = gesture;

      const track = document.createElement('div');
      track.className = 'hand-debug-bar-track';

      const fill = document.createElement('div');
      fill.className = 'hand-debug-bar-fill';
      track.appendChild(fill);

      const valEl = document.createElement('span');
      valEl.className = 'hand-debug-bar-val';
      valEl.textContent = '0%';

      row.append(nameEl, track, valEl);
      barsWrap.appendChild(row);
      this._confidenceBars[gesture] = { row, fill, valEl };
    }

    this._pinchMetricsEl = document.createElement('div');
    this._pinchMetricsEl.className = 'hand-debug-metrics';
    this._pinchMetricsEl.textContent = `Pinch: — · Eşik: ${this.config.pinchCloseThreshold.toFixed(2)}/${this.config.pinchOpenThreshold.toFixed(2)}`;

    const sensRow = document.createElement('div');
    sensRow.className = 'hand-debug-sens';
    const sensLabel = document.createElement('span');
    sensLabel.textContent = 'Hassas.';
    this._sensSliderEl = document.createElement('input');
    this._sensSliderEl.type = 'range';
    this._sensSliderEl.min = '-0.15';
    this._sensSliderEl.max = '0.15';
    this._sensSliderEl.step = '0.01';
    this._sensSliderEl.value = String(this._pinchSensitivity);
    this._sensValEl = document.createElement('span');
    this._sensValEl.textContent = `${this._pinchSensitivity >= 0 ? '+' : ''}${this._pinchSensitivity.toFixed(2)}`;
    this._sensSliderEl.addEventListener('input', () => {
      this._pinchSensitivity = Number(this._sensSliderEl.value);
      this._sensValEl.textContent = `${this._pinchSensitivity >= 0 ? '+' : ''}${this._pinchSensitivity.toFixed(2)}`;
      savePinchSensitivity(this._pinchSensitivity);
      this._applyPinchThresholds();
    });
    this._calibBtnEl = document.createElement('button');
    this._calibBtnEl.type = 'button';
    this._calibBtnEl.className = 'hand-debug-calib-btn';
    this._calibBtnEl.textContent = 'Kalibre (C)';
    this._calibBtnEl.addEventListener('click', () => this.startCalibration());
    sensRow.append(sensLabel, this._sensSliderEl, this._sensValEl, this._calibBtnEl);

    this._debugRecordEl = document.createElement('div');
    this._debugRecordEl.className = 'hand-debug-record';
    this._debugRecordEl.textContent = this._recordSummaryText;

    this._debugStatusEl = document.createElement('div');
    this._debugStatusEl.className = 'hand-debug-status';
    this._debugStatusEl.textContent = 'El: — · K: İskelet · C: Kalibre · D: Gizle';

    this._debugEl.append(
      header,
      this._metricsEl,
      this._pinchMetricsEl,
      sensRow,
      this._debugCanvas,
      barsWrap,
      this._debugRecordEl,
      this._debugStatusEl
    );
    document.body.appendChild(this._debugEl);
  }

  toggleDebug(force) {
    this._debugVisible = typeof force === 'boolean' ? force : !this._debugVisible;
    this._debugEl.hidden = !this._debugVisible;
  }

  toggleSkeleton(force) {
    this._skeletonVisible = typeof force === 'boolean' ? force : !this._skeletonVisible;
    if (!this._skeletonVisible) {
      this._clearSkeletonOverlay();
    }
  }

  startRecording() {
    if (this._recording) return;
    this._recording = true;
    this._recordEndMs = performance.now() + this.config.recordDurationMs;
    this._recordSamples = [];
    this._recordRafTimes = [];
    this._recordSummaryText = 'Kayıt alınıyor (5s)...';
    if (this._debugRecordEl) {
      this._debugRecordEl.textContent = this._recordSummaryText;
    }
  }

  _finishRecording() {
    this._recording = false;
    const stats = computeRecordingStats(this._recordSamples, this._recordRafTimes);
    this._recordSummaryText =
      `5s: med ${stats.intervalMedianMs} / p95 ${stats.intervalP95Ms}ms · ` +
      `tespit ${stats.detectAvgMs}/${stats.detectP95Ms}ms · kam ${stats.cameraFps} / rAF ${stats.rafFps}`;
    if (this._debugRecordEl) {
      this._debugRecordEl.textContent = this._recordSummaryText;
    }
    if (this.debugEnabled) {
      console.info('[HandRecorder 5s Özeti]', stats);
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Video Kare Zaman Damgası Tabanlı Tespit Döngüsü                          */
  /* ------------------------------------------------------------------------ */

  _scheduleNextFrame() {
    if (this._disposed || !this.isRunning || !this.video || document.hidden) return;

    if (typeof this.video.requestVideoFrameCallback === 'function') {
      this._rvfcHandle = this.video.requestVideoFrameCallback((_now, metadata) => {
        this._rvfcHandle = null;
        const mediaMs =
          metadata && typeof metadata.mediaTime === 'number'
            ? metadata.mediaTime * 1000
            : this.video.currentTime * 1000;
        this._submitVideoFrame(mediaMs);
        this._scheduleNextFrame();
      });
    } else {
      this._detectRafHandle = requestAnimationFrame(() => {
        this._detectRafHandle = null;
        if (this.video && this.video.currentTime !== this._lastVideoTime) {
          this._lastVideoTime = this.video.currentTime;
          this._submitVideoFrame(this.video.currentTime * 1000);
        }
        this._scheduleNextFrame();
      });
    }
  }

  _cancelScheduledFrame() {
    if (
      this._rvfcHandle !== null &&
      this.video &&
      typeof this.video.cancelVideoFrameCallback === 'function'
    ) {
      this.video.cancelVideoFrameCallback(this._rvfcHandle);
      this._rvfcHandle = null;
    }
    if (this._detectRafHandle !== null) {
      cancelAnimationFrame(this._detectRafHandle);
      this._detectRafHandle = null;
    }
  }

  _submitVideoFrame(rawVideoTimeMs) {
    if (this._disposed || !this.isRunning || !this.video) return;
    if (this.video.readyState < 2 || document.hidden) return;

    const frameCaptureMs = performance.now();

    // Sabit hız sınırı: el görünüyorken 30 Hz, el yokken 10 Hz
    const minIntervalMs = this._getMinDetectIntervalMs();
    if (frameCaptureMs - this._lastDispatchMs < minIntervalMs) {
      this._pendingFrame = true;
      return;
    }

    // Arka basınç: aynı anda en fazla 1 kare işlemde; meşgulse at (en yeni kare kazanır)
    if (this._worker && (this._workerBusy || this._creatingBitmap)) {
      this._droppedFrames += 1;
      this._pendingFrame = true;
      return;
    }

    const videoTimeMs = Math.max(rawVideoTimeMs, this._lastVideoTimeMs + 1);
    this._lastVideoTimeMs = videoTimeMs;

    if (this._worker) {
      this._creatingBitmap = true;
      this._lastDispatchMs = frameCaptureMs;
      const vw = this.video.videoWidth || 0;
      const vh = this.video.videoHeight || 0;
      const targetW = Number(this.config.workerInputWidth) || 0;
      const shouldResize = targetW > 0 && vw > targetW && vh > 0;
      const bitmapPromise = shouldResize
        ? createImageBitmap(this.video, {
            resizeWidth: targetW,
            resizeHeight: Math.max(1, Math.round((vh * targetW) / vw)),
            resizeQuality: 'low'
          }).catch(() => createImageBitmap(this.video))
        : createImageBitmap(this.video);

      bitmapPromise
        .then((bitmap) => {
          this._creatingBitmap = false;
          if (this._disposed || !this._worker) {
            bitmap.close();
            this._workerBusy = false;
            return;
          }
          this._workerInputResolution = `${bitmap.width}x${bitmap.height}`;
          this._workerBusy = true;
          this._worker.postMessage(
            {
              type: 'frame',
              bitmap,
              timestampMs: Math.max(frameCaptureMs, this._lastArrivalVideoMs + 1),
              videoTimeMs,
              frameCaptureMs
            },
            [bitmap]
          );
          this._lastArrivalVideoMs = frameCaptureMs;
        })
        .catch(() => {
          this._creatingBitmap = false;
          this._workerBusy = false;
        });
      return;
    }

    if (!this.handLandmarker) return;

    this._lastDispatchMs = frameCaptureMs;
    this._workerInputResolution = `${this.video.videoWidth || 0}x${this.video.videoHeight || 0}`;
    const t0 = performance.now();
    const result = this.handLandmarker.detectForVideo(this.video, frameCaptureMs);
    const detectMs = performance.now() - t0;

    this._onDetectionResult(
      {
        landmarks: result?.landmarks || [],
        worldLandmarks: result?.worldLandmarks || [],
        handednesses: result?.handednesses || []
      },
      detectMs,
      videoTimeMs,
      frameCaptureMs
    );
  }

  /* ------------------------------------------------------------------------ */
  /* Tespit Sonuçlarını İşle (İki El + Zoom + Doğrudan Manipülasyon)          */
  /* ------------------------------------------------------------------------ */

  _onDetectionResult(result, detectMs, videoTimeMs, frameCaptureMs) {
    const procStartMs = performance.now();
    const arrivalMs = procStartMs;
    this._lastSkeletonMs = 0;

    // Kamera gerçek FPS ve sonuç aralığı p95
    this._camFpsSamples.push(arrivalMs);
    while (this._camFpsSamples.length > 0 && arrivalMs - this._camFpsSamples[0] > 1000) {
      this._camFpsSamples.shift();
    }
    this._camFps = this._camFpsSamples.length;

    if (this._lastResultArrivalMs !== null) {
      this._intervalSamples.push(arrivalMs - this._lastResultArrivalMs);
      if (this._intervalSamples.length > 60) this._intervalSamples.shift();
      this._intervalP95Ms = percentile(this._intervalSamples, 95);
    }
    this._lastResultArrivalMs = arrivalMs;

    this._detectMsEma =
      this._detectMsEma === 0 ? detectMs : this._detectMsEma * 0.8 + detectMs * 0.2;
    this._pendingFrameCaptureMs = frameCaptureMs;

    const assigned = this._assignDetectionsToSlots(result);

    for (const side of HAND_SLOTS) {
      const slot = this._hands[side];
      const det = assigned[side];

      if (!det) {
        if (slot.visible && arrivalMs - slot.lastSeenMs > this.config.handLostTimeoutMs) {
          this._resetHandSlot(slot);
        }
        continue;
      }

      slot.visible = true;
      slot.lastSeenMs = arrivalMs;
      slot.handednessScore = det.score;
      slot.lastWrist2D = { x: det.wrist2D.x, y: det.wrist2D.y };

      // dt olarak video karesinin zaman damgası kullanılır (düzensiz işlem süresinden bağımsız!)
      const filtered2D = slot.filter2D.filter(det.lm2D, videoTimeMs);
      slot.filtered2D = filtered2D;

      slot.rawCursorNdc = this._mapLandmarkToNDC(det.lm2D[8]);
      slot.filteredCursorNdc = this._mapLandmarkToNDC(filtered2D[8]);

      // OneEuro hızını NDC/sn'ye çevir (tek kademeli ekstrapolasyon için)
      const lmVel = slot.filter2D.getVelocity(8);
      const signX = this.config.mirrorX ? -1 : 1;
      const scale = 2 / this.config.roiSize;
      slot.cursorVelNdc = {
        x: lmVel.x * signX * scale,
        y: -lmVel.y * scale
      };

      slot.pinchMidNdc = this._mapLandmarkToNDC({
        x: (filtered2D[4].x + filtered2D[8].x) * 0.5,
        y: (filtered2D[4].y + filtered2D[8].y) * 0.5
      });

      const classification = classifyHand3D(det.lm3D, slot.isPinching, this.config, det.lm2D);
      slot.classification = classification;
      slot.isPinching = classification.isPinching;
      slot.isGrabbing = slot.isPinching || classification.gesture === 'FIST';

      if (classification.gesture === 'POINT' || classification.gesture === 'PINCH') {
        slot.lastActivePointPinchMs = arrivalMs;
      }
    }

    const activeSides = HAND_SLOTS.filter((side) => this._hands[side].visible);
    if (activeSides.length === 0) {
      this._onAllHandsLost();
      if (this._recording) {
        this._recordSamples.push({
          videoTimeMs,
          arrivalMs,
          detectMs,
          rawX: null,
          rawY: null,
          filteredX: null,
          filteredY: null
        });
      }
      if (this._debugVisible) this._renderDebug(arrivalMs);
      this._updateTelemetryGlobal();
      this._lastProcessMs = Math.max(0, performance.now() - procStartMs - this._lastSkeletonMs);
      this.onPerfSample?.({
        detectMs,
        camFps: this._camFps,
        processMs: this._lastProcessMs,
        skeletonMs: this._lastSkeletonMs
      });
      return;
    }

    if (!this._hadAnyHand) {
      this._hadAnyHand = true;
      emitSound('hand:found', { count: activeSides.length });
      if (
        this.config.pinchAutoCalibrateOnFirstHand &&
        !this._calibAutoTried &&
        !this._calibActive
      ) {
        this.startCalibration();
      }
    }

    // İki el yakınlaştırma (PINCH veya FIST) + hafif pan
    const rightSlot = this._hands.right;
    const leftSlot = this._hands.left;
    const camDist = this.controls
      ? this.controls.object.position.distanceTo(this.controls.target)
      : 5;

    const zoomRes = this._zoomSM.update({
      rightGrabbing: rightSlot.visible && rightSlot.isGrabbing,
      leftGrabbing: leftSlot.visible && leftSlot.isGrabbing,
      rightPos: rightSlot.visible ? rightSlot.pinchMidNdc : null,
      leftPos: leftSlot.visible ? leftSlot.pinchMidNdc : null,
      camDist,
      minDistance: this.controls ? this.controls.minDistance : 1.0,
      maxDistance: this.controls ? this.controls.maxDistance : 35,
      nowMs: arrivalMs
    });

    if (zoomRes.entered) {
      this._cancelInertia();
      this._singlePinching = false;
      this._holdingZoomBtn = null;
      this.isDragging = false;
      this.isPointerActive = false;
      this._cursorVisible = false;
      this._clearButtonHover();
      this.controls?.dispatchEvent({ type: 'start' });
      emitSound('grab:start', { eller: 2 });
    }

    if (zoomRes.active) {
      this._applyTwoHandZoomAndPan(zoomRes.targetCamDist, zoomRes.panDelta);
      if (Math.abs(zoomRes.targetCamDist - camDist) > 0.004)
        emitSound('zoom:delta', {
          hiz: Math.min(
            1,
            Math.abs(zoomRes.targetCamDist - camDist) / Math.max(0.5, camDist * 0.12)
          )
        });
      this._renderSkeletonOverlay();
      if (this._debugVisible) this._renderDebug(arrivalMs);
      this._updateTelemetryGlobal();
      this._lastProcessMs = Math.max(0, performance.now() - procStartMs - this._lastSkeletonMs);
      this.onPerfSample?.({
        detectMs,
        camFps: this._camFps,
        processMs: this._lastProcessMs,
        skeletonMs: this._lastSkeletonMs
      });
      return;
    }

    if (zoomRes.exited) {
      this._zoomReleaseUntilMs = arrivalMs + this.config.zoomReleaseCooldownMs;
      this._singlePinching = false;
      this.isDragging = false;
      emitSound('grab:end', { eller: 2 });
    }

    // İmleç elini seç
    let chosenSide;
    if (activeSides.length === 1) {
      chosenSide = activeSides[0];
    } else {
      const bothConfident = rightSlot.handednessScore >= 0.6 && leftSlot.handednessScore >= 0.6;
      if (bothConfident) {
        chosenSide = this.config.dominantHand;
      } else {
        chosenSide =
          rightSlot.lastActivePointPinchMs >= leftSlot.lastActivePointPinchMs ? 'right' : 'left';
      }
    }

    if (chosenSide !== this._pointerHandSide) {
      this._pointerHandSide = chosenSide;
      this._singlePinching = false;
      this._holdingZoomBtn = null;
      this.isDragging = false;
    }

    const pointerSlot = this._hands[this._pointerHandSide];

    if (this._calibActive) {
      this._updateCalibration(pointerSlot, arrivalMs);
    }

    // Tek kademeli yumuşatma: OneEuro çıktısını doğrudan hedef yap
    this._filteredTarget.x = pointerSlot.filteredCursorNdc.x;
    this._filteredTarget.y = pointerSlot.filteredCursorNdc.y;
    this._filteredVel.x = pointerSlot.cursorVelNdc.x;
    this._filteredVel.y = pointerSlot.cursorVelNdc.y;
    this._lastSampleArrivalMs = arrivalMs;

    if (!this._hasCursorPosition) {
      this.pointer.x = this._filteredTarget.x;
      this.pointer.y = this._filteredTarget.y;
      this._hasCursorPosition = true;
    }

    // Kayıt aktifse örneği sakla
    if (this._recording) {
      this._recordSamples.push({
        videoTimeMs,
        arrivalMs,
        detectMs,
        rawX: pointerSlot.rawCursorNdc.x,
        rawY: pointerSlot.rawCursorNdc.y,
        filteredX: pointerSlot.filteredCursorNdc.x,
        filteredY: pointerSlot.filteredCursorNdc.y
      });
    }

    // Tek el pinch: kısa tık / + - sürekli zoom / 1:1 trackball döndürme
    this._updateSinglePinch(pointerSlot, arrivalMs, videoTimeMs);
    this.isPointerActive = true;
    this._cursorVisible = true;

    // Hold jestleri (iki el zoom aktif değilken her el kendi durumunda)
    for (const side of activeSides) {
      this._updateHoldGestureForSlot(this._hands[side], arrivalMs);
    }

    this._renderSkeletonOverlay();
    if (this._debugVisible) {
      this._renderDebug(arrivalMs);
    }
    this._updateTelemetryGlobal();
    this._lastProcessMs = Math.max(0, performance.now() - procStartMs - this._lastSkeletonMs);
    this.onPerfSample?.({
      detectMs,
      camFps: this._camFps,
      processMs: this._lastProcessMs,
      skeletonMs: this._lastSkeletonMs
    });
  }

  _updateTelemetryGlobal() {
    window.__handTelemetry = {
      delegate: this.delegate,
      executionMode: this.executionMode,
      camFps: this._camFps,
      intervalP95Ms: Number(this._intervalP95Ms.toFixed(1)),
      detectMs: Number(this._detectMsEma.toFixed(1)),
      frameToCursorMs: Number(this._frameToCursorMsEma.toFixed(1))
    };
  }

  _assignDetectionsToSlots(result) {
    const lms = result?.landmarks || [];
    const worldLms = result?.worldLandmarks || [];
    const handednesses = result?.handednesses || [];

    const assigned = { right: null, left: null };
    const unassigned = [];

    for (let k = 0; k < lms.length; k++) {
      const lm2D = lms[k];
      const lm3D = worldLms[k] || lm2D;
      const hInfo = handednesses[k]?.[0];
      let rawLabel = hInfo?.categoryName ? hInfo.categoryName.toLowerCase() : '';
      const score = typeof hInfo?.score === 'number' ? hInfo.score : 0;

      if (this.config.invertHandednessForMirror && this.config.mirrorX) {
        if (rawLabel === 'left') rawLabel = 'right';
        else if (rawLabel === 'right') rawLabel = 'left';
      }

      const det = { lm2D, lm3D, score, wrist2D: lm2D[0] };
      if ((rawLabel === 'right' || rawLabel === 'left') && score >= 0.6 && !assigned[rawLabel]) {
        assigned[rawLabel] = det;
      } else {
        unassigned.push(det);
      }
    }

    for (const det of unassigned) {
      const openSides = HAND_SLOTS.filter((side) => !assigned[side]);
      if (openSides.length === 0) break;

      if (openSides.length === 1) {
        assigned[openSides[0]] = det;
        continue;
      }

      let bestSide = openSides[0];
      let bestDist = Infinity;
      for (const side of openSides) {
        const prev = this._hands[side].lastWrist2D;
        const d = prev ? dist2D(det.wrist2D, prev) : Infinity;
        if (d < bestDist) {
          bestDist = d;
          bestSide = side;
        }
      }
      if (!Number.isFinite(bestDist)) {
        bestSide = this.config.dominantHand;
      }
      assigned[bestSide] = det;
    }

    return assigned;
  }

  _applyTwoHandZoomAndPan(targetCamDist, panDelta) {
    const controls = this.controls;
    if (!controls || !controls.object) return;
    const camera = controls.object;

    // Hafif ekran-uzayı pan
    if (Math.abs(panDelta.x) > 0.0005 || Math.abs(panDelta.y) > 0.0005) {
      const panScale = targetCamDist * this.config.twoHandPanSensitivity;
      this._panRight.setFromMatrixColumn(camera.matrix, 0).multiplyScalar(-panDelta.x * panScale);
      this._panUp.setFromMatrixColumn(camera.matrix, 1).multiplyScalar(-panDelta.y * panScale);
      controls.target.add(this._panRight).add(this._panUp);
      camera.position.add(this._panRight).add(this._panUp);
    }

    // Dolly ölçekleme
    this._orbitOffset.copy(camera.position).sub(controls.target);
    if (this._orbitOffset.lengthSq() < 1e-6) this._orbitOffset.set(0, 0, 1);
    this._orbitOffset.normalize().multiplyScalar(targetCamDist);
    camera.position.copy(controls.target).add(this._orbitOffset);
    camera.lookAt(controls.target);
    controls.update();
  }

  _updateSinglePinch(slot, nowMs, videoTimeMs) {
    const isPinching = slot.isPinching && nowMs >= this._zoomReleaseUntilMs;
    const wasPinching = this._singlePinching;
    const midNdc = slot.pinchMidNdc;
    this._singlePinching = isPinching;

    // Pinch başlangıcı
    if (!wasPinching && isPinching) {
      this._cancelInertia();
      this._frozenPointer = this._getPointerFromHistory(nowMs - this.config.pinchFreezeLookbackMs);
      this.pointer.x = this._frozenPointer.x;
      this.pointer.y = this._frozenPointer.y;

      this._pinchStartMs = nowMs;
      this._pinchStartMidNdc = { x: midNdc.x, y: midNdc.y };
      this._pinchLastMidNdc = { x: midNdc.x, y: midNdc.y };
      this._pinchLastVideoMs = videoTimeMs;
      this._pinchMaxMove = 0;
      this.isDragging = false;

      // + / - butonu üstünde başladıysa sürekli basılı tutma adayı olarak işaretle
      const screen = this._ndcToScreen(this._frozenPointer);
      const btn = this._findInteractiveButtonAt(screen.x, screen.y);
      this._holdingZoomBtn = btn && btn.dataset.zoomDir ? btn : null;
      this._holdingZoomRepeated = false;
      return;
    }

    // Pinch devam ediyor
    if (wasPinching && isPinching) {
      if (this._holdingZoomBtn) {
        return; // Sürekli zoom 60fps _stepCursor içinde uygulanır
      }

      const moveFromStart = Math.hypot(
        midNdc.x - this._pinchStartMidNdc.x,
        midNdc.y - this._pinchStartMidNdc.y
      );
      if (moveFromStart > this._pinchMaxMove) {
        this._pinchMaxMove = moveFromStart;
      }

      const elapsedMs = nowMs - this._pinchStartMs;
      if (
        !this.isDragging &&
        elapsedMs >= this.config.pinchDragDelayMs &&
        moveFromStart > this.config.pinchDragStartMoveNdc
      ) {
        this.isDragging = true;
        this.controls?.dispatchEvent({ type: 'start' });
        emitSound('grab:start', { eller: 1 });
      }

      if (this.isDragging) {
        const dx = midNdc.x - this._pinchLastMidNdc.x;
        const dy = midNdc.y - this._pinchLastMidNdc.y;
        const dtVideoSec = clamp((videoTimeMs - this._pinchLastVideoMs) / 1000, 1 / 120, 0.1);
        const radPerNdc = (this.config.orbitFullScreenDeg * Math.PI) / 180 / 2;
        const dTheta = -dx * radPerNdc;
        const dPhi = dy * radPerNdc;

        this._applyOrbitDelta(dTheta, dPhi);

        // Atalet için açısal hız (EMA yumuşatmalı)
        const instVelT = clamp(
          dTheta / dtVideoSec,
          -this.config.orbitMaxAngularVel,
          this.config.orbitMaxAngularVel
        );
        const instVelP = clamp(
          dPhi / dtVideoSec,
          -this.config.orbitMaxAngularVel,
          this.config.orbitMaxAngularVel
        );
        this._angVelTheta = this._angVelTheta * 0.45 + instVelT * 0.55;
        this._angVelPhi = this._angVelPhi * 0.45 + instVelP * 0.55;
      } else {
        this.pointer.x = this._frozenPointer.x;
        this.pointer.y = this._frozenPointer.y;
      }

      this._pinchLastMidNdc = { x: midNdc.x, y: midNdc.y };
      this._pinchLastVideoMs = videoTimeMs;
      return;
    }

    // Pinch bitti
    if (wasPinching && !isPinching) {
      if (this._holdingZoomBtn) {
        if (!this._holdingZoomRepeated) {
          this._triggerFlash('ZOOM', nowMs);
          this._holdingZoomBtn.click();
        }
        this._holdingZoomBtn = null;
        this._holdingZoomRepeated = false;
        this.isDragging = false;
        return;
      }

      const durationMs = nowMs - this._pinchStartMs;
      const wasClick =
        !this.isDragging &&
        durationMs < this.config.pinchClickMaxMs &&
        this._pinchMaxMove < this.config.pinchClickMaxMoveNdc;

      if (wasClick) {
        this._cancelInertia();
        const screen = this._ndcToScreen(this._frozenPointer);
        const btn = this._findInteractiveButtonAt(screen.x, screen.y);
        if (btn) {
          this._triggerFlash('TIKLANDI', nowMs);
          btn.click();
        } else {
          this._triggerFlash('SEÇİM', nowMs);
          this.onSelect?.({ x: this._frozenPointer.x, y: this._frozenPointer.y });
        }
      }

      if (this.isDragging) emitSound('grab:end', { eller: 1 });
      this.isDragging = false;
      this._pinchMaxMove = 0;
    }
  }

  _applyOrbitDelta(dTheta, dPhi) {
    const controls = this.controls;
    if (!controls || !controls.object) return;
    if (controls._pointers && controls._pointers.length > 0) return;

    const camera = controls.object;
    this._orbitOffset.copy(camera.position).sub(controls.target);
    this._orbitSpherical.setFromVector3(this._orbitOffset);

    this._orbitSpherical.theta += dTheta;
    this._orbitSpherical.phi = clamp(
      this._orbitSpherical.phi + dPhi,
      controls.minPolarAngle + 0.01,
      controls.maxPolarAngle - 0.01
    );
    this._orbitSpherical.makeSafe();

    this._orbitOffset.setFromSpherical(this._orbitSpherical);
    camera.position.copy(controls.target).add(this._orbitOffset);
    camera.lookAt(controls.target);
    controls.update();
  }

  _updateHoldGestureForSlot(slot, nowMs) {
    const gesture = slot.classification?.gesture || 'NONE';

    if (slot.isPinching || this._zoomSM.active || nowMs < slot.cooldownUntilMs) {
      slot.holdGesture = null;
      slot.holdProgress = 0;
      return;
    }

    const explodeState = this.getExplodeState ? this.getExplodeState() : null;
    const isEligible =
      (gesture === 'OPEN_PALM' && (explodeState === null || explodeState === 'COLLAPSED')) ||
      (gesture === 'FIST' && (explodeState === null || explodeState === 'EXPLODED'));

    if (!isEligible) {
      slot.holdGesture = null;
      slot.holdProgress = 0;
      return;
    }

    if (slot.holdGesture !== gesture) {
      slot.holdGesture = gesture;
      slot.holdStartMs = nowMs;
      slot.holdProgress = 0;
      return;
    }

    slot.holdProgress = clamp01((nowMs - slot.holdStartMs) / this.config.holdDurationMs);
    emitSound('hold:progress', { jest: gesture, progress: slot.holdProgress });

    if (slot.holdProgress >= 1) {
      slot.cooldownUntilMs = nowMs + this.config.gestureCooldownMs;
      slot.holdGesture = null;
      slot.holdProgress = 0;
      this._triggerFlash(gesture === 'OPEN_PALM' ? 'PATLAT' : 'TOPLA', nowMs);

      if (gesture === 'OPEN_PALM') {
        this.onExplode?.();
      } else if (gesture === 'FIST') {
        this.onCollapse?.();
      }
    }
  }

  /* ------------------------------------------------------------------------ */
  /* 60fps Ana Döngü: Tek Kademeli Ekstrapolasyon + Atalet + Sürekli +/− Zoom */
  /* ------------------------------------------------------------------------ */

  _scheduleCursorLoop() {
    if (this._disposed || !this.isRunning) return;
    this._cursorRafHandle = requestAnimationFrame((now) => {
      this._cursorRafHandle = null;
      this._stepCursor(now);
      this._scheduleCursorLoop();
    });
  }

  _stepCursor(now) {
    const dtSec = clamp((now - this._cursorLastRafMs) / 1000, 1 / 240, 0.05);
    this._cursorLastRafMs = now;

    // 5 saniyelik kayıt rAF zaman damgaları
    if (this._recording) {
      this._recordRafTimes.push(now);
      if (now >= this._recordEndMs) {
        this._finishRecording();
      }
    }

    // Bırakıldıktan sonra trackball açısal ataleti
    if (!this.isDragging && !this._zoomSM.active) {
      if (
        Math.abs(this._angVelTheta) > this.config.orbitInertiaStopEps ||
        Math.abs(this._angVelPhi) > this.config.orbitInertiaStopEps
      ) {
        this._applyOrbitDelta(this._angVelTheta * dtSec, this._angVelPhi * dtSec);
        const decay = Math.exp(-this.config.orbitInertiaDamping * dtSec);
        this._angVelTheta *= decay;
        this._angVelPhi *= decay;
      } else {
        this._angVelTheta = 0;
        this._angVelPhi = 0;
      }
    }

    // + / - butonunda basılı tutulduysa sürekli zoom
    if (
      this._holdingZoomBtn &&
      this._singlePinching &&
      now - this._pinchStartMs >= this.config.buttonHoldRepeatDelayMs
    ) {
      this._holdingZoomRepeated = true;
      const dir = this._holdingZoomBtn.dataset.zoomDir === 'in' ? -1 : 1;
      const factor = Math.exp(dir * this.config.buttonZoomRatePerSec * dtSec);
      this._scaleCameraDistanceBy(factor);
    }

    // Tutuluyor rozeti
    this._grabBadgeEl.hidden = !this.isDragging;

    if (!this._cursorVisible || this._zoomSM.active) {
      this._cursorEl.hidden = true;
      this._clearButtonHover();
      return;
    }

    // Tek kademeli yumuşatma: OneEuro hedefi + sınırlı doğrusal ekstrapolasyon
    if (!this._singlePinching && this._hasCursorPosition) {
      const dtExtrap = clamp(
        (now - this._lastSampleArrivalMs) / 1000,
        0,
        this.config.cursorMaxExtrapMs / 1000
      );
      const gain = this.config.cursorExtrapGain;
      const maxOff = this.config.cursorMaxExtrapOffsetNdc;
      const offX = clamp(this._filteredVel.x * dtExtrap * gain, -maxOff, maxOff);
      const offY = clamp(this._filteredVel.y * dtExtrap * gain, -maxOff, maxOff);

      this.pointer.x = clamp(this._filteredTarget.x + offX, -1, 1);
      this.pointer.y = clamp(this._filteredTarget.y + offY, -1, 1);
    }

    this._recordPointerHistory(this.pointer, now);

    if (this._pendingFrameCaptureMs !== null) {
      const latency = now - this._pendingFrameCaptureMs;
      this._frameToCursorMsEma =
        this._frameToCursorMsEma === 0 ? latency : this._frameToCursorMsEma * 0.8 + latency * 0.2;
      this._pendingFrameCaptureMs = null;
    }

    const screen = this._ndcToScreen(this.pointer);
    this._updateButtonHover(screen.x, screen.y);

    const activeSlot = this._hands[this._pointerHandSide];
    const activeGesture = activeSlot.classification?.gesture || 'NONE';

    this._cursorEl.hidden = this.isDragging;
    this._cursorEl.style.transform = `translate3d(${screen.x}px, ${screen.y}px, 0)`;
    this._cursorEl.classList.toggle('is-pinching', this._singlePinching);
    this._cursorEl.classList.toggle('is-dragging', this.isDragging);
    this._cursorEl.classList.toggle('is-triggered', now < this._triggerFlashUntilMs);
    this._cursorEl.classList.toggle('is-over-ui', this.isOverUI);

    const holdSlot =
      this._hands.right.holdProgress >= this._hands.left.holdProgress
        ? this._hands.right
        : this._hands.left;
    const dashOffset = this._ringCircumference * (1 - holdSlot.holdProgress);
    this._progressCircle.setAttribute('stroke-dashoffset', String(dashOffset));

    if (this._pinchCircle) {
      const pinchCloseness = activeSlot.classification?.pinchCloseness ?? 0;
      const pinchOffset = this._pinchCircumference * (1 - pinchCloseness);
      this._pinchCircle.setAttribute('stroke-dashoffset', String(pinchOffset));
      this._pinchCircle.classList.toggle('is-closed', activeSlot.isPinching);
      const ringScale = 1 - pinchCloseness * 0.34;
      this._cursorEl.style.setProperty('--pinch-scale', ringScale.toFixed(3));
    }

    if (now < this._triggerFlashUntilMs && this._lastTriggeredLabel) {
      this._cursorLabelEl.textContent = `✓ ${this._lastTriggeredLabel}`;
    } else if (holdSlot.holdGesture) {
      this._cursorLabelEl.textContent =
        GESTURE_LABELS_TR[holdSlot.holdGesture] || holdSlot.holdGesture;
    } else if (activeGesture === 'POINT' || activeGesture === 'NONE') {
      this._cursorLabelEl.textContent = '';
    } else {
      this._cursorLabelEl.textContent = GESTURE_LABELS_TR[activeGesture] || '';
    }
  }

  _scaleCameraDistanceBy(factor) {
    const controls = this.controls;
    if (!controls || !controls.object) return;
    const camera = controls.object;
    this._orbitOffset.copy(camera.position).sub(controls.target);
    const curDist = this._orbitOffset.length();
    if (curDist < 1e-5) return;
    const nextDist = clamp(curDist * factor, controls.minDistance, controls.maxDistance);
    controls.dispatchEvent({ type: 'start' });
    this._orbitOffset.normalize().multiplyScalar(nextDist);
    camera.position.copy(controls.target).add(this._orbitOffset);
    camera.lookAt(controls.target);
    controls.update();
  }

  /* ------------------------------------------------------------------------ */
  /* Tam Ekran Yarı Saydam İskelet Çizimi (K tuşuyla aç/kapa)                 */
  /* ------------------------------------------------------------------------ */

  _clearSkeletonOverlay() {
    if (!this._skeletonHasContent || !this._skeletonCtx) return;
    this._skeletonCtx.clearRect(0, 0, this._skeletonCanvas.width, this._skeletonCanvas.height);
    this._skeletonHasContent = false;
  }

  _renderSkeletonOverlay() {
    if (!this._skeletonVisible || !this._skeletonCtx) {
      this._clearSkeletonOverlay();
      return;
    }

    const activeSides = HAND_SLOTS.filter(
      (side) => this._hands[side].visible && this._hands[side].filtered2D
    );
    if (activeSides.length === 0) {
      this._clearSkeletonOverlay();
      return;
    }

    const skelT0 = performance.now();
    const ctx = this._skeletonCtx;
    const cw = this._skeletonCanvas.width;
    const ch = this._skeletonCanvas.height;
    ctx.clearRect(0, 0, cw, ch);
    this._skeletonHasContent = true;

    const toScreen = (lm) => {
      const mx = this.config.mirrorX ? 1 - lm.x : lm.x;
      const margin = (1 - this.config.roiSize) / 2;
      const u = clamp01((mx - margin) / this.config.roiSize);
      const v = clamp01((lm.y - margin) / this.config.roiSize);
      return { x: u * cw, y: v * ch };
    };

    for (const side of activeSides) {
      const slot = this._hands[side];
      const lms = slot.filtered2D;

      // İnce (1.2 px), nötr gri-beyaz, %35 opaklık
      ctx.strokeStyle = 'rgba(130, 134, 140, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.lineCap = 'round';

      ctx.beginPath();
      for (const [a, b] of HAND_CONNECTIONS) {
        const pa = toScreen(lms[a]);
        const pb = toScreen(lms[b]);
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
      }
      ctx.stroke();

      // Sadece parmak uçları ve pinch noktası vurgulu
      for (const i of FINGERTIP_INDICES) {
        const pt = toScreen(lms[i]);
        const isPinchPoint = slot.isPinching && (i === 4 || i === 8);

        if (isPinchPoint) {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 6, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(230, 57, 70, 0.32)';
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(pt.x, pt.y, isPinchPoint ? 3 : 2, 0, Math.PI * 2);
        ctx.fillStyle = isPinchPoint ? 'rgba(230, 57, 70, 0.92)' : 'rgba(235, 238, 242, 0.65)';
        ctx.fill();
      }
    }

    // İki el görünüyorsa ince nötr çizgi ve ZOOM göstergesi çiz
    if (activeSides.length === 2) {
      const rMid = toScreen({
        x: (this._hands.right.filtered2D[4].x + this._hands.right.filtered2D[8].x) * 0.5,
        y: (this._hands.right.filtered2D[4].y + this._hands.right.filtered2D[8].y) * 0.5
      });
      const lMid = toScreen({
        x: (this._hands.left.filtered2D[4].x + this._hands.left.filtered2D[8].x) * 0.5,
        y: (this._hands.left.filtered2D[4].y + this._hands.left.filtered2D[8].y) * 0.5
      });

      ctx.save();
      ctx.strokeStyle = this._zoomSM.active
        ? 'rgba(46, 204, 113, 0.72)'
        : 'rgba(130, 134, 140, 0.35)';
      ctx.lineWidth = this._zoomSM.active ? 1.5 : 1.0;
      ctx.setLineDash(this._zoomSM.active ? [] : [4, 4]);
      ctx.beginPath();
      ctx.moveTo(rMid.x, rMid.y);
      ctx.lineTo(lMid.x, lMid.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    this._lastSkeletonMs = performance.now() - skelT0;
  }

  /* ------------------------------------------------------------------------ */
  /* Debug Paneli Çizimi (sol alt, yalnızca açıkken çalışır)                  */
  /* ------------------------------------------------------------------------ */

  _renderDebug(now) {
    if (!this._debugVisible || !this._debugCtx || !this.video) return;

    const ctx = this._debugCtx;
    const w = this._debugCanvas.width;
    const h = this._debugCanvas.height;

    ctx.clearRect(0, 0, w, h);

    ctx.save();
    if (this.config.mirrorX) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(this.video, 0, 0, w, h);
    ctx.restore();

    const margin = (1 - this.config.roiSize) / 2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(margin * w, margin * h, this.config.roiSize * w, this.config.roiSize * h);
    ctx.setLineDash([]);

    const toX = (lm) => (this.config.mirrorX ? 1 - lm.x : lm.x) * w;
    const toY = (lm) => lm.y * h;

    for (const side of HAND_SLOTS) {
      const slot = this._hands[side];
      if (!slot.visible || !slot.filtered2D) continue;
      const isPointer = side === this._pointerHandSide;

      ctx.strokeStyle = slot.isPinching
        ? '#e63946'
        : slot.isGrabbing
          ? '#f59e0b'
          : isPointer
            ? '#3b7ea1'
            : '#94a3b8';
      ctx.lineWidth = isPointer ? 2 : 1.5;
      for (const [a, b] of HAND_CONNECTIONS) {
        ctx.beginPath();
        ctx.moveTo(toX(slot.filtered2D[a]), toY(slot.filtered2D[a]));
        ctx.lineTo(toX(slot.filtered2D[b]), toY(slot.filtered2D[b]));
        ctx.stroke();
      }
    }

    this._delegateEl.textContent = `${this.delegate}/${this.executionMode}`;
    this._fpsEl.textContent = `${this._camFps} fps`;
    this._metricsEl.textContent = `${this._videoResolution}→${this._workerInputResolution} · p95: ${this._intervalP95Ms.toFixed(0)}ms · Tespit: ${this._detectMsEma.toFixed(1)}ms`;

    const activeSlot = this._hands[this._pointerHandSide];
    const classification = activeSlot.visible ? activeSlot.classification : null;

    if (this._pinchMetricsEl) {
      if (classification?.pinchInfo) {
        const pi = classification.pinchInfo;
        this._pinchMetricsEl.textContent = `Pinch: ${pi.ratio.toFixed(2)} (${pi.source} 2D:${pi.pinch2D.toFixed(2)}/3D:${pi.pinch3D.toFixed(2)}) · Eşik: ${this.config.pinchCloseThreshold.toFixed(2)}/${this.config.pinchOpenThreshold.toFixed(2)}`;
      } else {
        this._pinchMetricsEl.textContent = `Pinch: — · Eşik: ${this.config.pinchCloseThreshold.toFixed(2)}/${this.config.pinchOpenThreshold.toFixed(2)}`;
      }
    }
    const activeGesture = this._zoomSM.active
      ? 'ZOOM'
      : classification
        ? classification.gesture
        : 'NONE';

    this._gestureBadgeEl.textContent = GESTURE_LABELS_TR[activeGesture] || activeGesture;
    this._gestureBadgeEl.classList.toggle('is-active', activeGesture !== 'NONE');

    for (const gesture of GESTURE_LIST) {
      const conf = classification ? classification.confidences[gesture] : 0;
      const pct = Math.round(conf * 100);
      const { row, fill, valEl } = this._confidenceBars[gesture];
      fill.style.width = `${pct}%`;
      valEl.textContent = `${pct}%`;
      row.classList.toggle('is-active', gesture === activeGesture);
    }

    const visibleCount = HAND_SLOTS.filter((s) => this._hands[s].visible).length;
    const handLabel =
      visibleCount === 0
        ? '—'
        : visibleCount === 2
          ? `2 el (${this._pointerHandSide === 'right' ? 'Sağ' : 'Sol'})`
          : this._pointerHandSide === 'right'
            ? 'Sağ'
            : 'Sol';
    let tail = 'K: İskelet · D: Gizle';
    if (this._zoomSM.active) {
      tail = '2-El Zoom';
    } else if (now < activeSlot.cooldownUntilMs) {
      tail = `Cooldown ${Math.ceil(activeSlot.cooldownUntilMs - now)}ms`;
    } else if (activeSlot.holdGesture) {
      tail = `Tut ${Math.round(activeSlot.holdProgress * 100)}%`;
    }
    this._debugStatusEl.textContent = `El: ${handLabel} · ${tail}`;
  }

  /* ------------------------------------------------------------------------ */
  /* Yardımcılar, Klavye ve Temizleme                                         */
  /* ------------------------------------------------------------------------ */

  _ndcToScreen(ndc) {
    const rect = this._domRect || this.domElement.getBoundingClientRect();
    return {
      x: rect.left + ((ndc.x + 1) / 2) * rect.width,
      y: rect.top + ((-ndc.y + 1) / 2) * rect.height
    };
  }

  _mapLandmarkToNDC(lm) {
    const mx = this.config.mirrorX ? 1 - lm.x : lm.x;
    const my = lm.y;
    const margin = (1 - this.config.roiSize) / 2;
    const u = clamp01((mx - margin) / this.config.roiSize);
    const v = clamp01((my - margin) / this.config.roiSize);
    return { x: u * 2 - 1, y: -(v * 2 - 1) };
  }

  _recordPointerHistory(ndc, now) {
    this._pointerHistory.push({ x: ndc.x, y: ndc.y, t: now });
    while (this._pointerHistory.length > 0 && now - this._pointerHistory[0].t > 300) {
      this._pointerHistory.shift();
    }
  }

  _getPointerFromHistory(targetMs) {
    if (this._pointerHistory.length === 0) {
      return { x: this.pointer.x, y: this.pointer.y };
    }
    let best = this._pointerHistory[0];
    for (const sample of this._pointerHistory) {
      if (sample.t <= targetMs) best = sample;
      else break;
    }
    return { x: best.x, y: best.y };
  }

  _findInteractiveButtonAt(px, py) {
    const el = document.elementFromPoint(px, py);
    if (!el) return null;
    const btn = el.closest('button:not(:disabled)');
    if (!btn || btn.hidden) return null;
    return btn;
  }

  _updateButtonHover(px, py) {
    const btn = this._zoomSM.active ? null : this._findInteractiveButtonAt(px, py);
    if (btn === this._hoveredButton) return;
    this._hoveredButton?.classList.remove('is-hand-hover');
    this._hoveredButton = btn;
    this._hoveredButton?.classList.add('is-hand-hover');
    this.isOverUI = Boolean(btn);
  }

  _clearButtonHover() {
    if (!this._hoveredButton) {
      this.isOverUI = false;
      return;
    }
    this._hoveredButton.classList.remove('is-hand-hover');
    this._hoveredButton = null;
    this.isOverUI = false;
  }

  _triggerFlash(label, now) {
    this._triggerFlashUntilMs = now + this.config.triggerFlashMs;
    this._lastTriggeredLabel = label;
  }

  _resetHandSlot(slot) {
    slot.visible = false;
    slot.handednessScore = 0;
    slot.lastWrist2D = null;
    slot.filtered2D = null;
    slot.classification = null;
    slot.isPinching = false;
    slot.isGrabbing = false;
    slot.holdGesture = null;
    slot.holdProgress = 0;
    slot.filter2D.reset();
  }

  _onAllHandsLost() {
    if (this._hadAnyHand) {
      this._hadAnyHand = false;
      emitSound('hand:lost');
    }
    this.isPointerActive = false;
    this._cursorVisible = false;
    this._singlePinching = false;
    this._holdingZoomBtn = null;
    this._holdingZoomRepeated = false;
    this._zoomSM.reset();
    this.isDragging = false;
    this._hasCursorPosition = false;
    this._pointerHistory = [];
    this._cursorEl.hidden = true;
    this._grabBadgeEl.hidden = true;
    this._clearButtonHover();
    this._clearSkeletonOverlay();
  }

  _handleKeyDown(event) {
    const tag = event.target?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || event.target?.isContentEditable) return;

    if (this.debugEnabled && (event.key === 'd' || event.key === 'D')) {
      this.toggleDebug();
    } else if (this.debugEnabled && (event.key === 'k' || event.key === 'K')) {
      this.toggleSkeleton();
    } else if (this.debugEnabled && (event.key === 'r' || event.key === 'R')) {
      this.startRecording();
    } else if (event.key === 'e' || event.key === 'E') {
      this.onExplode?.();
    } else if (event.key === 'c' || event.key === 'C') {
      this.startCalibration();
    } else if (event.key === 'Escape' || event.key === 'Backspace') {
      if (event.key === 'Backspace') event.preventDefault();
      if (this._calibActive) {
        this.cancelCalibration();
      } else {
        this.onBack?.();
      }
    }
  }

  _handleVisibilityChange() {
    if (this._disposed || !this.isRunning) return;
    if (document.hidden) {
      this._cancelScheduledFrame();
      if (this._cursorRafHandle !== null) {
        cancelAnimationFrame(this._cursorRafHandle);
        this._cursorRafHandle = null;
      }
      this._onAllHandsLost();
    } else {
      this._cursorLastRafMs = performance.now();
      this._scheduleNextFrame();
      this._scheduleCursorLoop();
    }
  }

  _stopStream() {
    if (this.stream) {
      for (const track of this.stream.getTracks()) track.stop();
      this.stream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
      this.video = null;
    }
  }

  dispose() {
    this._disposed = true;
    this.isRunning = false;
    this._cancelScheduledFrame();
    if (this._cursorRafHandle !== null) {
      cancelAnimationFrame(this._cursorRafHandle);
      this._cursorRafHandle = null;
    }

    // OrbitControls damping ayarını geri yükle
    if (this.controls) {
      this.controls.enableDamping = this._savedEnableDamping;
    }

    this._clearButtonHover();
    this._terminateWorker();
    this._stopStream();

    if (this.handLandmarker) {
      try {
        this.handLandmarker.close();
      } catch {
        // Sessizce geç
      }
      this.handLandmarker = null;
    }

    window.removeEventListener('keydown', this._handleKeyDown);
    window.removeEventListener('resize', this._handleResize);
    document.removeEventListener('visibilitychange', this._handleVisibilityChange);
    this.domElement.removeEventListener('pointerdown', this._cancelInertia);
    this.explodeButton?.removeEventListener('click', this._handleExplodeClick);
    this.collapseButton?.removeEventListener('click', this._handleCollapseClick);
    this.backButton?.removeEventListener('click', this._handleBackClick);

    this._skeletonCanvas?.remove();
    this._grabBadgeEl?.remove();
    this._calibBannerEl?.remove();
    this._cursorEl?.remove();
    this._debugEl?.remove();

    this.isPointerActive = false;
    this.isDragging = false;
    this.isOverUI = false;
  }
}
