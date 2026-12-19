import * as THREE from 'three';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { HAND_CONFIG } from './handConfig.js';

// MediaPipe 21 el eklemi bağlantı çizgileri (iskelet çizimi için)
const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4], // Başparmak
  [0, 5], [5, 6], [6, 7], [7, 8], // İşaret
  [0, 9], [9, 10], [10, 11], [11, 12], // Orta
  [0, 13], [13, 14], [14, 15], [15, 16], // Yüzük
  [0, 17], [17, 18], [18, 19], [19, 20], // Serçe
  [5, 9], [9, 13], [13, 17] // Avuç içi kemeri
];

const GESTURE_LIST = ['POINT', 'PINCH', 'OPEN_PALM', 'FIST', 'PEACE'];

const GESTURE_LABELS_TR = {
  NONE: 'Beklemede',
  POINT: 'İşaret (Hover)',
  PINCH: 'Pinch (Seç / Döndür)',
  OPEN_PALM: 'Açık Avuç (Patlat)',
  FIST: 'Yumruk (Topla)',
  PEACE: 'Barış (Geri)'
};

function clamp01(value) {
  return Math.min(1, Math.max(0, value));
}

function dist2D(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function scoreOpen(ratio, closed, open) {
  if (open === closed) return ratio >= open ? 1 : 0;
  return clamp01((ratio - closed) / (open - closed));
}

/* -------------------------------------------------------------------------- */
/* One Euro Filter (2D yumuşatma — z ekseni kasıtlı olarak kullanılmaz)       */
/* -------------------------------------------------------------------------- */

function smoothingFactor(teSec, cutoffHz) {
  const r = 2 * Math.PI * cutoffHz * teSec;
  return r / (r + 1);
}

function exponentialSmoothing(alpha, current, previous) {
  return alpha * current + (1 - alpha) * previous;
}

export class OneEuroFilter {
  constructor(minCutoff = 1.4, beta = 0.015, dCutoff = 1.0) {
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

  filter(landmarks, timestampMs) {
    return landmarks.map((lm, i) => ({
      x: this.filtersX[i].filter(lm.x, timestampMs),
      y: this.filtersY[i].filter(lm.y, timestampMs)
    }));
  }

  reset() {
    for (let i = 0; i < this.filtersX.length; i++) {
      this.filtersX[i].reset();
      this.filtersY[i].reset();
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Saf 2D Jest Sınıflandırıcı (birim testlerde doğrudan kullanılabilir)       */
/* -------------------------------------------------------------------------- */

/**
 * 21 adet 2D el landmark noktasından parmak açıklıklarını ve tüm jestlerin
 * anlık güven değerlerini ([0..1]) hesaplar. z değeri kullanılmaz.
 *
 * @param {Array<{x: number, y: number}>} lm
 * @param {boolean} [wasPinching=false] - Önceki karedeki pinch durumu (histerezis için)
 * @param {typeof HAND_CONFIG} [cfg=HAND_CONFIG]
 */
export function classifyHand2D(lm, wasPinching = false, cfg = HAND_CONFIG) {
  const wrist = lm[0];
  const handSize = Math.max(dist2D(wrist, lm[9]), 1e-5);

  // Parmak açık/kapalı oranı: uç-bilek / PIP-bilek (2D)
  const indexRatio = dist2D(lm[8], wrist) / Math.max(dist2D(lm[6], wrist), 1e-5);
  const middleRatio = dist2D(lm[12], wrist) / Math.max(dist2D(lm[10], wrist), 1e-5);
  const ringRatio = dist2D(lm[16], wrist) / Math.max(dist2D(lm[14], wrist), 1e-5);
  const pinkyRatio = dist2D(lm[20], wrist) / Math.max(dist2D(lm[18], wrist), 1e-5);

  // Başparmak: bilek oranı + serçe köküne göre avuç dışı açılım oranı
  const thumbWristRatio = dist2D(lm[4], wrist) / Math.max(dist2D(lm[3], wrist), 1e-5);
  const thumbPalmRatio = dist2D(lm[4], lm[17]) / Math.max(dist2D(lm[2], lm[17]), 1e-5);

  // Sürekli açıklık skorları (0 = kapalı, 1 = açık)
  const tWrist = scoreOpen(thumbWristRatio, cfg.thumbClosedRatio, cfg.thumbOpenRatio);
  const tPalm = scoreOpen(thumbPalmRatio, cfg.thumbPalmClosedRatio, cfg.thumbPalmOpenRatio);
  const t = Math.min(tWrist, tPalm);
  const i = scoreOpen(indexRatio, cfg.fingerClosedRatio, cfg.fingerOpenRatio);
  const m = scoreOpen(middleRatio, cfg.fingerClosedRatio, cfg.fingerOpenRatio);
  const r = scoreOpen(ringRatio, cfg.fingerClosedRatio, cfg.fingerOpenRatio);
  const p = scoreOpen(pinkyRatio, cfg.fingerClosedRatio, cfg.fingerOpenRatio);

  // Pinch oranı ve sıkı yumruk koruması
  const pinchRatio = dist2D(lm[4], lm[8]) / handSize;
  const isFistShape =
    indexRatio < cfg.pinchMinIndexRatio || (i < 0.25 && m < 0.28 && r < 0.28 && p < 0.28);

  let isPinching;
  if (wasPinching) {
    isPinching = pinchRatio <= cfg.pinchOpenThreshold;
  } else {
    isPinching = pinchRatio < cfg.pinchCloseThreshold && !isFistShape;
  }

  // Her jest için [0..1] anlık güven değerleri
  const pinchRange = Math.max(cfg.pinchOpenThreshold - cfg.pinchCloseThreshold, 0.05);
  const pinchRaw = clamp01(1 - (pinchRatio - cfg.pinchCloseThreshold) / (pinchRange * 1.6));
  const pinchConf = isFistShape && !wasPinching ? pinchRaw * 0.2 : pinchRaw;

  const openPalmConf = clamp01((t + i + m + r + p) / 5) * Math.min(i, m, r, p) ** 0.5;
  const fistConf = clamp01(
    (((1 - i) + (1 - m) + (1 - r) + (1 - p)) / 4) *
      (0.7 + 0.3 * (1 - t)) *
      (1 - Math.max(i, m, r, p) * 0.85)
  );
  const peaceConf = clamp01(Math.min(i, m) * (1 - Math.max(r, p) * 0.92));
  const pointConf = clamp01(i * (1 - Math.max(m, r, p) * 0.92) * (1 - pinchConf * 0.7));

  const confidences = {
    POINT: pointConf,
    PINCH: isPinching ? Math.max(pinchConf, 0.72) : pinchConf,
    OPEN_PALM: openPalmConf,
    FIST: fistConf,
    PEACE: peaceConf
  };

  // Baskın jest seçimi (öncelik sırası)
  let gesture = 'NONE';
  if (isPinching) {
    gesture = 'PINCH';
  } else if (i < 0.32 && m < 0.32 && r < 0.32 && p < 0.32 && t < 0.55) {
    gesture = 'FIST';
  } else if (t > 0.55 && i > 0.6 && m > 0.6 && r > 0.6 && p > 0.6) {
    gesture = 'OPEN_PALM';
  } else if (i > 0.6 && m > 0.6 && r < 0.38 && p < 0.38) {
    gesture = 'PEACE';
  } else if (i > 0.6 && m < 0.38 && r < 0.38 && p < 0.38) {
    gesture = 'POINT';
  }

  return {
    gesture,
    isPinching,
    pinchRatio,
    fingerRatios: {
      thumb: Number(thumbPalmRatio.toFixed(2)),
      index: Number(indexRatio.toFixed(2)),
      middle: Number(middleRatio.toFixed(2)),
      ring: Number(ringRatio.toFixed(2)),
      pinky: Number(pinkyRatio.toFixed(2))
    },
    confidences
  };
}

/* -------------------------------------------------------------------------- */
/* HandInput Adaptörü (MouseInput ile birebir aynı arayüz)                    */
/* -------------------------------------------------------------------------- */

export class HandInput {
  /**
   * @param {HTMLElement} domElement - Etkileşimin hedef canvas elementi
   * @param {Object} [options]
   * @param {import('three/examples/jsm/controls/OrbitControls.js').OrbitControls | null} [options.controls]
   * @param {(() => string) | null} [options.getExplodeState] - Patlatma durumunu döndürür
   * @param {HTMLElement | null} [options.explodeButton]
   * @param {HTMLElement | null} [options.collapseButton]
   * @param {HTMLElement | null} [options.backButton]
   * @param {typeof HAND_CONFIG} [options.config]
   */
  constructor(
    domElement,
    {
      controls = null,
      getExplodeState = null,
      explodeButton = null,
      collapseButton = null,
      backButton = null,
      config = HAND_CONFIG
    } = {}
  ) {
    this.domElement = domElement;
    this.controls = controls;
    this.getExplodeState = getExplodeState;
    this.explodeButton = explodeButton;
    this.collapseButton = collapseButton;
    this.backButton = backButton;
    this.config = config;

    // --- Ortak Girdi Arayüzü (MouseInput ile birebir aynı) ---
    this.pointer = { x: 0, y: 0 };
    this.isPointerActive = false;
    this.isDragging = false;
    this.onSelect = null;
    this.onExplode = null;
    this.onCollapse = null;
    this.onBack = null;

    // Durum bilgisi
    this.delegate = 'GPU';
    this.isRunning = false;
    this._disposed = false;

    // MediaPipe & video
    this.handLandmarker = null;
    this.video = null;
    this.stream = null;
    this._rvfcHandle = null;
    this._rafHandle = null;
    this._lastVideoTime = -1;
    this._lastTimestampMs = 0;

    // Filtre ve imleç geçmişi
    this._landmarkFilter = new LandmarkFilter2D(21, config);
    this._pointerHistory = [];
    this._lastHandSeenMs = 0;

    // Pinch durumu
    this._isPinching = false;
    this._pinchStartMs = 0;
    this._pinchStartHandNdc = { x: 0, y: 0 };
    this._pinchLastHandNdc = { x: 0, y: 0 };
    this._pinchMaxMove = 0;
    this._frozenPointer = { x: 0, y: 0 };

    // OrbitControls döndürme için yeniden kullanılabilir Three.js vektörleri
    this._orbitOffset = new THREE.Vector3();
    this._orbitSpherical = new THREE.Spherical();

    // Hold jest ve cooldown durumu
    this._holdGesture = null;
    this._holdStartMs = 0;
    this._holdProgress = 0;
    this._cooldownUntilMs = 0;
    this._triggerFlashUntilMs = 0;
    this._lastTriggeredLabel = '';

    // FPS sayacı
    this._fpsSamples = [];
    this._fps = 0;

    // Görsel öğeler (ekran imleci + sağ alt debug paneli)
    this._debugVisible = config.debugDefaultVisible;
    this._createCursorUI();
    this._createDebugUI();

    // Olay dinleyicileri
    this._handleKeyDown = this._handleKeyDown.bind(this);
    this._handleVisibilityChange = this._handleVisibilityChange.bind(this);
    this._handleExplodeClick = () => this.onExplode?.();
    this._handleCollapseClick = () => this.onCollapse?.();
    this._handleBackClick = () => this.onBack?.();

    window.addEventListener('keydown', this._handleKeyDown);
    document.addEventListener('visibilitychange', this._handleVisibilityChange);
    this.explodeButton?.addEventListener('click', this._handleExplodeClick);
    this.collapseButton?.addEventListener('click', this._handleCollapseClick);
    this.backButton?.addEventListener('click', this._handleBackClick);
  }

  /* ------------------------------------------------------------------------ */
  /* Başlatma (Yerel WASM + Model, GPU -> CPU fallback, Webcam)               */
  /* ------------------------------------------------------------------------ */

  async start() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Tarayıcınız kamera erişimini (getUserMedia) desteklemiyor.');
    }

    // 1. Kamera iznini ve akışını al
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: this.config.cameraWidth },
          height: { ideal: this.config.cameraHeight },
          frameRate: { ideal: this.config.cameraFps },
          facingMode: 'user'
        },
        audio: false
      });
    } catch (err) {
      if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
        throw new Error('Kamera izni reddedildi — fare moduna dönüldü.');
      }
      if (err && (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError')) {
        throw new Error('Kamera bulunamadı — fare moduna dönüldü.');
      }
      throw new Error('Kamera başlatılamadı — fare moduna dönüldü.');
    }

    if (this._disposed) {
      this._stopStream();
      return;
    }

    // 2. Gizli video elementini başlat
    this.video = document.createElement('video');
    this.video.srcObject = this.stream;
    this.video.playsInline = true;
    this.video.muted = true;
    await this.video.play();

    // 3. Yerel WASM + HandLandmarker (önce GPU, hata verirse otomatik CPU)
    const vision = await FilesetResolver.forVisionTasks(this.config.wasmPath);
    const createOptions = (delegate) => ({
      baseOptions: {
        modelAssetPath: this.config.modelPath,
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

    if (this._disposed) {
      this.dispose();
      return;
    }

    this._delegateEl.textContent = this.delegate;
    this.isRunning = true;
    this._scheduleNextFrame();
  }

  /* ------------------------------------------------------------------------ */
  /* Görsel İmleç ve Debug Paneli DOM Yapıları                                */
  /* ------------------------------------------------------------------------ */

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
    this._progressCircle.setAttribute('cx', '22');
    this._progressCircle.setAttribute('cy', '22');
    this._progressCircle.setAttribute('r', String(radius));
    this._progressCircle.setAttribute('stroke-dasharray', String(this._ringCircumference));
    this._progressCircle.setAttribute('stroke-dashoffset', String(this._ringCircumference));
    progressSvg.appendChild(this._progressCircle);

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
    this._delegateEl.textContent = this.delegate;
    this._fpsEl = document.createElement('span');
    this._fpsEl.textContent = '0 fps';
    meta.append(this._delegateEl, ' · ', this._fpsEl);

    header.append(this._gestureBadgeEl, meta);

    // Aynalı kamera önizleme + el iskeleti canvas'ı
    this._debugCanvas = document.createElement('canvas');
    this._debugCanvas.className = 'hand-debug-canvas';
    this._debugCanvas.width = 240;
    this._debugCanvas.height = 180;
    this._debugCtx = this._debugCanvas.getContext('2d');

    // Her jestin anlık güven çubukları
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

    this._debugStatusEl = document.createElement('div');
    this._debugStatusEl.className = 'hand-debug-status';
    this._debugStatusEl.textContent = 'Pinch oranı: — · D: Gizle';

    this._debugEl.append(header, this._debugCanvas, barsWrap, this._debugStatusEl);
    document.body.appendChild(this._debugEl);
  }

  toggleDebug(force) {
    this._debugVisible = typeof force === 'boolean' ? force : !this._debugVisible;
    this._debugEl.hidden = !this._debugVisible;
  }

  /* ------------------------------------------------------------------------ */
  /* Tespit Döngüsü (yalnızca yeni video karesi geldiğinde çalışır)           */
  /* ------------------------------------------------------------------------ */

  _scheduleNextFrame() {
    if (this._disposed || !this.isRunning || !this.video) return;
    if (document.hidden) return;

    if (typeof this.video.requestVideoFrameCallback === 'function') {
      this._rvfcHandle = this.video.requestVideoFrameCallback(() => {
        this._rvfcHandle = null;
        this._processVideoFrame();
        this._scheduleNextFrame();
      });
    } else {
      this._rafHandle = requestAnimationFrame(() => {
        this._rafHandle = null;
        if (this.video && this.video.currentTime !== this._lastVideoTime) {
          this._lastVideoTime = this.video.currentTime;
          this._processVideoFrame();
        }
        this._scheduleNextFrame();
      });
    }
  }

  _cancelScheduledFrame() {
    if (this._rvfcHandle !== null && this.video && typeof this.video.cancelVideoFrameCallback === 'function') {
      this.video.cancelVideoFrameCallback(this._rvfcHandle);
      this._rvfcHandle = null;
    }
    if (this._rafHandle !== null) {
      cancelAnimationFrame(this._rafHandle);
      this._rafHandle = null;
    }
  }

  _processVideoFrame() {
    if (this._disposed || !this.isRunning || !this.handLandmarker || !this.video) return;
    if (this.video.readyState < 2 || document.hidden) return;

    const now = Math.max(performance.now(), this._lastTimestampMs + 1);
    this._lastTimestampMs = now;

    // FPS hesapla
    this._fpsSamples.push(now);
    while (this._fpsSamples.length > 0 && now - this._fpsSamples[0] > 1000) {
      this._fpsSamples.shift();
    }
    this._fps = this._fpsSamples.length;

    const result = this.handLandmarker.detectForVideo(this.video, now);
    const hasHand = result && result.landmarks && result.landmarks.length > 0;

    if (!hasHand) {
      if (now - this._lastHandSeenMs > this.config.handLostTimeoutMs) {
        this._onHandLost();
      }
      this._renderDebug(null, null, now);
      return;
    }

    this._lastHandSeenMs = now;

    // Tüm 21 landmark'a 2D One Euro Filter uygula (z kullanılmaz)
    const filtered = this._landmarkFilter.filter(result.landmarks[0], now);

    // İşaret parmağı ucu (landmark 8) -> ortadaki %70 bölge + ayna -> NDC
    const rawHandNdc = this._mapLandmarkToNDC(filtered[8]);
    this._recordPointerHistory(rawHandNdc, now);

    // 2D jest sınıflandırması
    const classification = classifyHand2D(filtered, this._isPinching, this.config);

    // Pinch (seçim / OrbitControls döndürme + 100ms öncesi dondurma)
    this._updatePinchState(classification.isPinching, rawHandNdc, now);

    // Hover imleci (pinch sırasında dondurulmuş kalır)
    if (!this._isPinching) {
      this.pointer.x = rawHandNdc.x;
      this.pointer.y = rawHandNdc.y;
    }
    this.isPointerActive = true;

    // Hold jestleri (OPEN_PALM / FIST / PEACE)
    this._updateHoldGestures(classification.gesture, now);

    // Ekran halkasını ve debug panelini güncelle
    this._renderCursor(classification.gesture, now);
    this._renderDebug(filtered, classification, now);
  }

  _mapLandmarkToNDC(lm) {
    const mx = this.config.mirrorX ? 1 - lm.x : lm.x;
    const my = lm.y;
    const margin = (1 - this.config.roiSize) / 2;

    const u = clamp01((mx - margin) / this.config.roiSize);
    const v = clamp01((my - margin) / this.config.roiSize);

    return {
      x: u * 2 - 1,
      y: -(v * 2 - 1)
    };
  }

  _recordPointerHistory(ndc, now) {
    this._pointerHistory.push({ x: ndc.x, y: ndc.y, t: now });
    while (this._pointerHistory.length > 0 && now - this._pointerHistory[0].t > 350) {
      this._pointerHistory.shift();
    }
  }

  _getPointerFromHistory(targetMs) {
    if (this._pointerHistory.length === 0) {
      return { x: this.pointer.x, y: this.pointer.y };
    }
    let best = this._pointerHistory[0];
    for (const sample of this._pointerHistory) {
      if (sample.t <= targetMs) {
        best = sample;
      } else {
        break;
      }
    }
    return { x: best.x, y: best.y };
  }

  _updatePinchState(isPinching, rawHandNdc, now) {
    const wasPinching = this._isPinching;
    this._isPinching = isPinching;

    // Pinch başlangıcı: imleci ~100ms önceki konumda dondur
    if (!wasPinching && isPinching) {
      this._frozenPointer = this._getPointerFromHistory(now - this.config.pinchFreezeLookbackMs);
      this.pointer.x = this._frozenPointer.x;
      this.pointer.y = this._frozenPointer.y;

      this._pinchStartMs = now;
      this._pinchStartHandNdc = { x: rawHandNdc.x, y: rawHandNdc.y };
      this._pinchLastHandNdc = { x: rawHandNdc.x, y: rawHandNdc.y };
      this._pinchMaxMove = 0;
      this.isDragging = false;
      return;
    }

    // Pinch devam ediyor: az hareket = dondurulmuş tık; sürükleme = OrbitControls döndür
    if (wasPinching && isPinching) {
      const moveFromStart = Math.hypot(
        rawHandNdc.x - this._pinchStartHandNdc.x,
        rawHandNdc.y - this._pinchStartHandNdc.y
      );
      if (moveFromStart > this._pinchMaxMove) {
        this._pinchMaxMove = moveFromStart;
      }

      if (!this.isDragging && moveFromStart > this.config.pinchDragStartMoveNdc) {
        this.isDragging = true;
        this.controls?.dispatchEvent({ type: 'start' });
      }

      if (this.isDragging) {
        const dx = rawHandNdc.x - this._pinchLastHandNdc.x;
        const dy = rawHandNdc.y - this._pinchLastHandNdc.y;
        this._rotateOrbitControls(dx, dy);
      } else {
        this.pointer.x = this._frozenPointer.x;
        this.pointer.y = this._frozenPointer.y;
      }

      this._pinchLastHandNdc = { x: rawHandNdc.x, y: rawHandNdc.y };
      return;
    }

    // Pinch bitti: kısa ve az hareketliyse onSelect tetikle
    if (wasPinching && !isPinching) {
      const durationMs = now - this._pinchStartMs;
      const wasClick =
        !this.isDragging &&
        durationMs < this.config.pinchClickMaxMs &&
        this._pinchMaxMove < this.config.pinchClickMaxMoveNdc;

      if (wasClick) {
        this._triggerFlash('SELECT', now);
        this.onSelect?.({ x: this._frozenPointer.x, y: this._frozenPointer.y });
      }

      this.isDragging = false;
      this._pinchMaxMove = 0;
    }
  }

  _rotateOrbitControls(deltaNdcX, deltaNdcY) {
    const controls = this.controls;
    if (!controls || !controls.object) return;

    // Fare ile sürükleme devam ediyorsa el döndürmesiyle çakışma
    if (controls._pointers && controls._pointers.length > 0) return;

    const camera = controls.object;
    this._orbitOffset.copy(camera.position).sub(controls.target);
    this._orbitSpherical.setFromVector3(this._orbitOffset);

    this._orbitSpherical.theta -= deltaNdcX * this.config.orbitSensitivityX;
    this._orbitSpherical.phi += deltaNdcY * this.config.orbitSensitivityY;
    this._orbitSpherical.phi = Math.max(
      controls.minPolarAngle + 0.01,
      Math.min(controls.maxPolarAngle - 0.01, this._orbitSpherical.phi)
    );
    this._orbitSpherical.makeSafe();

    this._orbitOffset.setFromSpherical(this._orbitSpherical);
    camera.position.copy(controls.target).add(this._orbitOffset);
    camera.lookAt(controls.target);
    controls.update();
  }

  _updateHoldGestures(gesture, now) {
    if (this._isPinching || now < this._cooldownUntilMs) {
      this._holdGesture = null;
      this._holdProgress = 0;
      return;
    }

    const explodeState = this.getExplodeState ? this.getExplodeState() : null;
    const isEligible =
      (gesture === 'OPEN_PALM' && (explodeState === null || explodeState === 'COLLAPSED')) ||
      (gesture === 'FIST' && (explodeState === null || explodeState === 'EXPLODED')) ||
      gesture === 'PEACE';

    if (!isEligible) {
      this._holdGesture = null;
      this._holdProgress = 0;
      return;
    }

    if (this._holdGesture !== gesture) {
      this._holdGesture = gesture;
      this._holdStartMs = now;
      this._holdProgress = 0;
      return;
    }

    this._holdProgress = clamp01((now - this._holdStartMs) / this.config.holdDurationMs);

    if (this._holdProgress >= 1) {
      this._cooldownUntilMs = now + this.config.gestureCooldownMs;
      this._holdGesture = null;
      this._holdProgress = 0;
      this._triggerFlash(gesture, now);

      if (gesture === 'OPEN_PALM') {
        this.onExplode?.();
      } else if (gesture === 'FIST') {
        this.onCollapse?.();
      } else if (gesture === 'PEACE') {
        this.onBack?.();
      }
    }
  }

  _triggerFlash(label, now) {
    this._triggerFlashUntilMs = now + this.config.triggerFlashMs;
    this._lastTriggeredLabel = label;
  }

  _onHandLost() {
    this.isPointerActive = false;
    this._isPinching = false;
    this.isDragging = false;
    this._holdGesture = null;
    this._holdProgress = 0;
    this._landmarkFilter.reset();
    this._pointerHistory = [];
    this._cursorEl.hidden = true;
  }

  /* ------------------------------------------------------------------------ */
  /* İmleç ve Debug Paneli Çizimi                                             */
  /* ------------------------------------------------------------------------ */

  _renderCursor(gesture, now) {
    const rect = this.domElement.getBoundingClientRect();
    const px = rect.left + ((this.pointer.x + 1) / 2) * rect.width;
    const py = rect.top + ((-this.pointer.y + 1) / 2) * rect.height;

    this._cursorEl.hidden = false;
    this._cursorEl.style.transform = `translate3d(${px}px, ${py}px, 0)`;
    this._cursorEl.classList.toggle('is-pinching', this._isPinching);
    this._cursorEl.classList.toggle('is-dragging', this.isDragging);
    this._cursorEl.classList.toggle('is-triggered', now < this._triggerFlashUntilMs);

    const dashOffset = this._ringCircumference * (1 - this._holdProgress);
    this._progressCircle.setAttribute('stroke-dashoffset', String(dashOffset));

    if (now < this._triggerFlashUntilMs && this._lastTriggeredLabel) {
      this._cursorLabelEl.textContent = `✓ ${this._lastTriggeredLabel}`;
    } else if (this._holdGesture) {
      this._cursorLabelEl.textContent = GESTURE_LABELS_TR[this._holdGesture] || this._holdGesture;
    } else if (this.isDragging) {
      this._cursorLabelEl.textContent = 'Döndürülüyor';
    } else if (gesture === 'POINT' || gesture === 'NONE') {
      this._cursorLabelEl.textContent = '';
    } else {
      this._cursorLabelEl.textContent = GESTURE_LABELS_TR[gesture] || '';
    }
  }

  _renderDebug(landmarks, classification, now) {
    if (!this._debugVisible || !this._debugCtx || !this.video) return;

    const ctx = this._debugCtx;
    const w = this._debugCanvas.width;
    const h = this._debugCanvas.height;

    ctx.clearRect(0, 0, w, h);

    // Aynalı video karesini çiz
    ctx.save();
    if (this.config.mirrorX) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(this.video, 0, 0, w, h);
    ctx.restore();

    // Ortadaki %70 aktif ROI çerçevesi
    const margin = (1 - this.config.roiSize) / 2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(margin * w, margin * h, this.config.roiSize * w, this.config.roiSize * h);
    ctx.setLineDash([]);

    // El iskeletini ve 21 eklem noktasını çiz
    if (landmarks) {
      const toX = (lm) => (this.config.mirrorX ? 1 - lm.x : lm.x) * w;
      const toY = (lm) => lm.y * h;

      ctx.strokeStyle = this._isPinching ? '#e63946' : '#3b7ea1';
      ctx.lineWidth = 2;
      for (const [a, b] of HAND_CONNECTIONS) {
        ctx.beginPath();
        ctx.moveTo(toX(landmarks[a]), toY(landmarks[a]));
        ctx.lineTo(toX(landmarks[b]), toY(landmarks[b]));
        ctx.stroke();
      }

      for (let i = 0; i < landmarks.length; i++) {
        ctx.beginPath();
        ctx.arc(toX(landmarks[i]), toY(landmarks[i]), i === 8 || i === 4 ? 4 : 2.5, 0, Math.PI * 2);
        ctx.fillStyle = i === 8 ? '#2ecc71' : i === 4 ? '#f59e0b' : '#ffffff';
        ctx.fill();
      }
    }

    // Üst bilgi + FPS
    this._fpsEl.textContent = `${this._fps} fps`;

    const activeGesture = classification ? classification.gesture : 'NONE';
    this._gestureBadgeEl.textContent = GESTURE_LABELS_TR[activeGesture] || activeGesture;
    this._gestureBadgeEl.classList.toggle('is-active', activeGesture !== 'NONE');

    // Tüm jestlerin anlık güven çubuklarını güncelle
    for (const gesture of GESTURE_LIST) {
      const conf = classification ? classification.confidences[gesture] : 0;
      const pct = Math.round(conf * 100);
      const { row, fill, valEl } = this._confidenceBars[gesture];
      fill.style.width = `${pct}%`;
      valEl.textContent = `${pct}%`;
      row.classList.toggle('is-active', gesture === activeGesture);
    }

    // Alt durum satırı (pinch oranı, hold, cooldown)
    const pinchText = classification ? classification.pinchRatio.toFixed(2) : '—';
    let stateText = 'D: Gizle';
    if (now < this._cooldownUntilMs) {
      const rem = Math.ceil(this._cooldownUntilMs - now);
      stateText = `Cooldown ${rem}ms`;
    } else if (this._holdGesture) {
      stateText = `Tutuluyor ${Math.round(this._holdProgress * 100)}%`;
    }
    this._debugStatusEl.textContent = `Pinch: ${pinchText} · ${stateText}`;
  }

  /* ------------------------------------------------------------------------ */
  /* Klavye, Sekme Görünürlüğü ve Temizleme                                   */
  /* ------------------------------------------------------------------------ */

  _handleKeyDown(event) {
    const tag = event.target?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || event.target?.isContentEditable) return;

    if (event.key === 'd' || event.key === 'D') {
      this.toggleDebug();
    } else if (event.key === 'e' || event.key === 'E') {
      this.onExplode?.();
    } else if (event.key === 'c' || event.key === 'C') {
      this.onCollapse?.();
    } else if (event.key === 'Escape' || event.key === 'Backspace') {
      if (event.key === 'Backspace') event.preventDefault();
      this.onBack?.();
    }
  }

  _handleVisibilityChange() {
    if (this._disposed || !this.isRunning) return;

    if (document.hidden) {
      this._cancelScheduledFrame();
      this._onHandLost();
    } else {
      this._lastHandSeenMs = performance.now();
      this._scheduleNextFrame();
    }
  }

  _stopStream() {
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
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
    this._stopStream();

    if (this.handLandmarker) {
      try {
        this.handLandmarker.close();
      } catch {
        // Kapatma sırasında hata olursa sessizce geç
      }
      this.handLandmarker = null;
    }

    window.removeEventListener('keydown', this._handleKeyDown);
    document.removeEventListener('visibilitychange', this._handleVisibilityChange);
    this.explodeButton?.removeEventListener('click', this._handleExplodeClick);
    this.collapseButton?.removeEventListener('click', this._handleCollapseClick);
    this.backButton?.removeEventListener('click', this._handleBackClick);

    this._cursorEl?.remove();
    this._debugEl?.remove();

    this.isPointerActive = false;
    this.isDragging = false;
  }
}
