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

const GESTURE_LIST = ['POINT', 'PINCH', 'OPEN_PALM', 'FIST'];

const GESTURE_LABELS_TR = {
  NONE: 'Beklemede',
  POINT: 'İşaret (Hover)',
  PINCH: 'Pinch (Seç / Döndür)',
  OPEN_PALM: 'Açık Avuç (Patlat)',
  FIST: 'Yumruk (Topla)',
  ZOOM: 'İki El Zoom'
};

const HAND_SLOTS = ['right', 'left'];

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

/* -------------------------------------------------------------------------- */
/* One Euro Filter (2D yumuşatma — imleç ve iskelet çizimi için)              */
/* -------------------------------------------------------------------------- */

function smoothingFactor(teSec, cutoffHz) {
  const r = 2 * Math.PI * cutoffHz * teSec;
  return r / (r + 1);
}

function exponentialSmoothing(alpha, current, previous) {
  return alpha * current + (1 - alpha) * previous;
}

export class OneEuroFilter {
  constructor(minCutoff = 1.8, beta = 0.06, dCutoff = 1.0) {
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
/* Saf 3B Metrik Jest Sınıflandırıcı (result.worldLandmarks)                  */
/* Avuç içi, el sırtı ve eğik açılarda rotasyondan bağımsız çalışır.          */
/* -------------------------------------------------------------------------- */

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

/**
 * 21 adet metrik 3B world landmark noktasından parmak açıklıklarını ve
 * tüm jestlerin anlık güven değerlerini ([0..1]) hesaplar.
 *
 * @param {Array<{x: number, y: number, z?: number}>} lm
 * @param {boolean} [wasPinching=false]
 * @param {typeof HAND_CONFIG} [cfg=HAND_CONFIG]
 */
export function classifyHand3D(lm, wasPinching = false, cfg = HAND_CONFIG) {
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

  // 3B metrik pinch oranı (yumruk korumalı + histerezisli)
  const pinchRatio = dist3D(lm[4], lm[8]) / handSize3D;
  const isFistShape = i < 0.28 && m < 0.28 && r < 0.28 && p < 0.28;

  let isPinching;
  if (wasPinching) {
    isPinching = pinchRatio <= cfg.pinchOpenThreshold;
  } else {
    isPinching = pinchRatio < cfg.pinchCloseThreshold && !isFistShape;
  }

  // Anlık güven değerleri ([0..1])
  const pinchRange = Math.max(cfg.pinchOpenThreshold - cfg.pinchCloseThreshold, 0.05);
  const pinchRaw = clamp01(1 - (pinchRatio - cfg.pinchCloseThreshold) / (pinchRange * 1.6));
  const pinchConf = isFistShape && !wasPinching ? pinchRaw * 0.2 : pinchRaw;

  const openPalmConf = clamp01(((t + i + m + r + p) / 5) * Math.min(i, m, r, p) ** 0.5);
  const fistConf = clamp01(
    (((1 - i) + (1 - m) + (1 - r) + (1 - p)) / 4) *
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

  // Baskın jest seçimi (öncelik sırası)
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
    pinchMidNdc: { x: 0, y: 0 },
    classification: null,
    isPinching: false,
    lastActivePointPinchMs: -Infinity,
    holdGesture: null,
    holdStartMs: 0,
    holdProgress: 0,
    cooldownUntilMs: 0
  };
}

/* -------------------------------------------------------------------------- */
/* HandInput v2 Adaptörü (MouseInput ile birebir aynı arayüz)                 */
/* -------------------------------------------------------------------------- */

export class HandInput {
  /**
   * @param {HTMLElement} domElement - Etkileşimin hedef canvas elementi
   * @param {Object} [options]
   * @param {import('three/examples/jsm/controls/OrbitControls.js').OrbitControls | null} [options.controls]
   * @param {(() => string) | null} [options.getExplodeState]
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
    this.isOverUI = false;
    this.onSelect = null;
    this.onExplode = null;
    this.onCollapse = null;
    this.onBack = null;

    // Durum bilgisi
    this.delegate = 'GPU';
    this.executionMode = 'Main'; // Ölçüm sonrası Worker gerekirse 'Worker' olur
    this.isRunning = false;
    this._disposed = false;

    // MediaPipe & video
    this.handLandmarker = null;
    this.video = null;
    this.stream = null;
    this._rvfcHandle = null;
    this._detectRafHandle = null;
    this._cursorRafHandle = null;
    this._lastVideoTime = -1;
    this._lastTimestampMs = 0;

    // Her el için ayrı filtre, jest durumu ve cooldown
    this._hands = {
      right: createHandSlot('right', config),
      left: createHandSlot('left', config)
    };
    this._pointerHandSide = config.dominantHand;

    // 60fps kritik sönümlemeli yay + ileri tahmin imleç durumu
    this._cursorTarget = { x: 0, y: 0 };
    this._cursorTargetVel = { x: 0, y: 0 };
    this._prevRawTarget = null;
    this._prevRawTargetMs = 0;
    this._cursorVel = { x: 0, y: 0 };
    this._cursorLastRafMs = 0;
    this._pointerHistory = [];
    this._hasCursorPosition = false;
    this._cursorVisible = false;

    // Tek el pinch (dondurma + orta nokta sürükleme vs tıklama)
    this._singlePinching = false;
    this._pinchStartMs = 0;
    this._pinchStartMidNdc = { x: 0, y: 0 };
    this._pinchLastMidNdc = { x: 0, y: 0 };
    this._pinchMaxMove = 0;
    this._frozenPointer = { x: 0, y: 0 };

    // İki el pinch zoom
    this._isTwoHandZooming = false;
    this._zoomStartDist = 0;
    this._zoomStartCamDist = 0;
    this._zoomCurrentCamDist = 0;
    this._zoomReleaseUntilMs = 0;

    // OrbitControls döndürme için yeniden kullanılabilir Three.js vektörleri
    this._orbitOffset = new THREE.Vector3();
    this._orbitSpherical = new THREE.Spherical();

    // HTML buton hover
    this._hoveredButton = null;

    // Tetiklenme flaşı
    this._triggerFlashUntilMs = 0;
    this._lastTriggeredLabel = '';

    // Performans ve gecikme telemetrisi
    this._camFpsSamples = [];
    this._camFps = 0;
    this._detectMsEma = 0;
    this._frameToCursorMsEma = 0;
    this._pendingFrameCaptureMs = null;
    this._detectSamples = [];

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
  /* Başlatma (Yerel WASM + Model, GPU -> CPU fallback, 640x480 30/60fps)     */
  /* ------------------------------------------------------------------------ */

  async start() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Tarayıcınız kamera erişimini (getUserMedia) desteklemiyor.');
    }

    // 1. Kamera akışı (640x480, ideal 60fps / min 30fps — daha yüksek çözünürlük isteme)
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

    // 2. Gizli video elementi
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

    this._delegateEl.textContent = `${this.delegate}/${this.executionMode}`;
    this.isRunning = true;
    this._cursorLastRafMs = performance.now();
    this._scheduleNextFrame();
    this._scheduleCursorLoop();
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
    this._delegateEl.textContent = `${this.delegate}/${this.executionMode}`;
    this._fpsEl = document.createElement('span');
    this._fpsEl.textContent = '0 fps';
    meta.append(this._delegateEl, ' · ', this._fpsEl);

    header.append(this._gestureBadgeEl, meta);

    // Ölçüm satırı: tespit süresi (ms) ve kare->imleç gecikmesi (ms)
    this._metricsEl = document.createElement('div');
    this._metricsEl.className = 'hand-debug-metrics';
    this._metricsEl.textContent = 'Tespit: — ms · Gecikme: — ms';

    // Aynalı kamera önizleme + iki el iskeleti canvas'ı
    this._debugCanvas = document.createElement('canvas');
    this._debugCanvas.className = 'hand-debug-canvas';
    this._debugCanvas.width = 240;
    this._debugCanvas.height = 180;
    this._debugCtx = this._debugCanvas.getContext('2d');

    // Aktif elin anlık jest güven çubukları (PEACE kaldırıldı)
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
    this._debugStatusEl.textContent = 'El: — · Pinch: — · D: Gizle';

    this._debugEl.append(
      header,
      this._metricsEl,
      this._debugCanvas,
      barsWrap,
      this._debugStatusEl
    );
    document.body.appendChild(this._debugEl);
  }

  toggleDebug(force) {
    this._debugVisible = typeof force === 'boolean' ? force : !this._debugVisible;
    this._debugEl.hidden = !this._debugVisible;
  }

  /* ------------------------------------------------------------------------ */
  /* Tespit Döngüsü (yalnızca yeni video karesi geldiğinde)                   */
  /* ------------------------------------------------------------------------ */

  _scheduleNextFrame() {
    if (this._disposed || !this.isRunning || !this.video || document.hidden) return;

    if (typeof this.video.requestVideoFrameCallback === 'function') {
      this._rvfcHandle = this.video.requestVideoFrameCallback(() => {
        this._rvfcHandle = null;
        this._processVideoFrame();
        this._scheduleNextFrame();
      });
    } else {
      this._detectRafHandle = requestAnimationFrame(() => {
        this._detectRafHandle = null;
        if (this.video && this.video.currentTime !== this._lastVideoTime) {
          this._lastVideoTime = this.video.currentTime;
          this._processVideoFrame();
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

  _processVideoFrame() {
    if (this._disposed || !this.isRunning || !this.handLandmarker || !this.video) return;
    if (this.video.readyState < 2 || document.hidden) return;

    const frameStartMs = performance.now();
    const timestampMs = Math.max(frameStartMs, this._lastTimestampMs + 1);
    this._lastTimestampMs = timestampMs;

    // Gerçek kamera FPS
    this._camFpsSamples.push(timestampMs);
    while (this._camFpsSamples.length > 0 && timestampMs - this._camFpsSamples[0] > 1000) {
      this._camFpsSamples.shift();
    }
    this._camFps = this._camFpsSamples.length;

    // Tespit süresini ölç
    const t0 = performance.now();
    const result = this.handLandmarker.detectForVideo(this.video, timestampMs);
    const detectMs = performance.now() - t0;

    this._detectMsEma = this._detectMsEma === 0 ? detectMs : this._detectMsEma * 0.8 + detectMs * 0.2;
    this._detectSamples.push(detectMs);
    if (this._detectSamples.length > 60) this._detectSamples.shift();
    this._pendingFrameCaptureMs = frameStartMs;

    // Test/ölçüm erişimi
    window.__handTelemetry = {
      delegate: this.delegate,
      executionMode: this.executionMode,
      camFps: this._camFps,
      detectMs: Number(this._detectMsEma.toFixed(2)),
      frameToCursorMs: Number(this._frameToCursorMsEma.toFixed(2)),
      avgDetectMs: Number(
        (this._detectSamples.reduce((a, b) => a + b, 0) / this._detectSamples.length).toFixed(2)
      ),
      maxDetectMs: Number(Math.max(...this._detectSamples).toFixed(2))
    };

    this._handleDetectionResult(result, timestampMs);
  }

  /* ------------------------------------------------------------------------ */
  /* İki El Eşleştirme, Roller, Zoom ve Jest İşleme                           */
  /* ------------------------------------------------------------------------ */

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

    // Belirsiz etiketli elleri en yakın önceki bilek konumuna göre eşleştir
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

  _handleDetectionResult(result, now) {
    const assigned = this._assignDetectionsToSlots(result);

    for (const side of HAND_SLOTS) {
      const slot = this._hands[side];
      const det = assigned[side];

      if (!det) {
        if (slot.visible && now - slot.lastSeenMs > this.config.handLostTimeoutMs) {
          this._resetHandSlot(slot);
        }
        continue;
      }

      slot.visible = true;
      slot.lastSeenMs = now;
      slot.handednessScore = det.score;
      slot.lastWrist2D = { x: det.wrist2D.x, y: det.wrist2D.y };

      // 2D landmark'lara el bazlı One Euro Filter uygula (imleç ve iskelet çizimi)
      const filtered2D = slot.filter2D.filter(det.lm2D, now);
      slot.filtered2D = filtered2D;
      slot.rawCursorNdc = this._mapLandmarkToNDC(filtered2D[8]);
      slot.pinchMidNdc = this._mapLandmarkToNDC({
        x: (filtered2D[4].x + filtered2D[8].x) * 0.5,
        y: (filtered2D[4].y + filtered2D[8].y) * 0.5
      });

      // Jest sınıflandırmasını 3B worldLandmarks ile yap
      const classification = classifyHand3D(det.lm3D, slot.isPinching, this.config);
      slot.classification = classification;
      slot.isPinching = classification.isPinching;

      if (classification.gesture === 'POINT' || classification.gesture === 'PINCH') {
        slot.lastActivePointPinchMs = now;
      }
    }

    const activeSides = HAND_SLOTS.filter((side) => this._hands[side].visible);
    if (activeSides.length === 0) {
      this._onAllHandsLost();
      if (this._debugVisible) this._renderDebug(now);
      return;
    }

    // İki el aynı anda PINCH -> yakınlaştırma (dolly)
    const rightSlot = this._hands.right;
    const leftSlot = this._hands.left;
    const bothPinching =
      rightSlot.visible && leftSlot.visible && rightSlot.isPinching && leftSlot.isPinching;

    if (bothPinching) {
      this._updateTwoHandZoom(rightSlot.pinchMidNdc, leftSlot.pinchMidNdc, now);
      if (this._debugVisible) this._renderDebug(now);
      return;
    }

    if (this._isTwoHandZooming) {
      this._isTwoHandZooming = false;
      this._zoomReleaseUntilMs = now + this.config.zoomReleaseCooldownMs;
      this._singlePinching = false;
      this.isDragging = false;
    }

    // Aktif imleç elini seç (sıçrama yok: 60fps yay yumuşakça geçer)
    let chosenSide;
    if (activeSides.length === 1) {
      chosenSide = activeSides[0];
    } else {
      const bothConfident =
        rightSlot.handednessScore >= 0.6 && leftSlot.handednessScore >= 0.6;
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
      this.isDragging = false;
      this._prevRawTarget = null;
    }

    const pointerSlot = this._hands[this._pointerHandSide];

    // Hedef imleç hızını güncelle (60fps ileri tahmin için)
    const target = pointerSlot.rawCursorNdc;
    if (this._prevRawTarget) {
      const dtSec = Math.max((now - this._prevRawTargetMs) / 1000, 1 / 120);
      this._cursorTargetVel.x = (target.x - this._prevRawTarget.x) / dtSec;
      this._cursorTargetVel.y = (target.y - this._prevRawTarget.y) / dtSec;
    } else {
      this._cursorTargetVel.x = 0;
      this._cursorTargetVel.y = 0;
    }
    this._prevRawTarget = { x: target.x, y: target.y };
    this._prevRawTargetMs = now;
    this._cursorTarget.x = target.x;
    this._cursorTarget.y = target.y;

    if (!this._hasCursorPosition) {
      this.pointer.x = target.x;
      this.pointer.y = target.y;
      this._hasCursorPosition = true;
    }

    // Tek el pinch (dondurma + orta nokta sürükleme vs kısa tıklama)
    this._updateSinglePinch(pointerSlot, now);
    this.isPointerActive = true;
    this._cursorVisible = true;

    // Hold jestleri (her elin kendi hold ve cooldown durumu)
    for (const side of activeSides) {
      const slot = this._hands[side];
      this._updateHoldGestureForSlot(slot, now);
    }

    // Debug paneli yalnızca açıkken çizilir
    if (this._debugVisible) {
      this._renderDebug(now);
    }
  }

  _updateTwoHandZoom(rightMid, leftMid, now) {
    const controls = this.controls;
    if (!controls || !controls.object) return;

    const handDist = Math.max(Math.hypot(rightMid.x - leftMid.x, rightMid.y - leftMid.y), 0.05);
    const camera = controls.object;

    if (!this._isTwoHandZooming) {
      this._isTwoHandZooming = true;
      this._singlePinching = false;
      this.isDragging = false;
      this.isPointerActive = false;
      this._cursorVisible = false;
      this._clearButtonHover();
      this._hands.right.holdGesture = null;
      this._hands.right.holdProgress = 0;
      this._hands.left.holdGesture = null;
      this._hands.left.holdProgress = 0;

      this._zoomStartDist = handDist;
      this._zoomStartCamDist = camera.position.distanceTo(controls.target);
      this._zoomCurrentCamDist = this._zoomStartCamDist;
      controls.dispatchEvent({ type: 'start' });
      return;
    }

    const ratio = this._zoomStartDist / handDist;
    const rawTargetDist = this._zoomStartCamDist * Math.pow(ratio, this.config.zoomSensitivity);
    const targetDist = clamp(rawTargetDist, controls.minDistance, controls.maxDistance);

    this._zoomCurrentCamDist += (targetDist - this._zoomCurrentCamDist) * this.config.zoomSmoothing;

    this._orbitOffset.copy(camera.position).sub(controls.target);
    if (this._orbitOffset.lengthSq() < 1e-6) {
      this._orbitOffset.set(0, 0, 1);
    }
    this._orbitOffset.normalize().multiplyScalar(this._zoomCurrentCamDist);
    camera.position.copy(controls.target).add(this._orbitOffset);
    camera.lookAt(controls.target);
    controls.update();

    this._triggerFlashUntilMs = Math.max(this._triggerFlashUntilMs, now + 80);
  }

  _updateSinglePinch(slot, now) {
    const isPinching = slot.isPinching && now >= this._zoomReleaseUntilMs;
    const wasPinching = this._singlePinching;
    const midNdc = slot.pinchMidNdc;
    this._singlePinching = isPinching;

    // Pinch başlangıcı: ekrandaki 60fps imleç geçmişinden ~85ms önceki konumda dondur
    if (!wasPinching && isPinching) {
      this._frozenPointer = this._getPointerFromHistory(now - this.config.pinchFreezeLookbackMs);
      this.pointer.x = this._frozenPointer.x;
      this.pointer.y = this._frozenPointer.y;
      this._cursorVel.x = 0;
      this._cursorVel.y = 0;

      this._pinchStartMs = now;
      this._pinchStartMidNdc = { x: midNdc.x, y: midNdc.y };
      this._pinchLastMidNdc = { x: midNdc.x, y: midNdc.y };
      this._pinchMaxMove = 0;
      this.isDragging = false;
      return;
    }

    // Pinch devam ediyor: sürükleme yalnızca orta nokta eşiği + minimum süre aşılınca başlar
    if (wasPinching && isPinching) {
      const moveFromStart = Math.hypot(
        midNdc.x - this._pinchStartMidNdc.x,
        midNdc.y - this._pinchStartMidNdc.y
      );
      if (moveFromStart > this._pinchMaxMove) {
        this._pinchMaxMove = moveFromStart;
      }

      const elapsedMs = now - this._pinchStartMs;
      if (
        !this.isDragging &&
        elapsedMs >= this.config.pinchDragDelayMs &&
        moveFromStart > this.config.pinchDragStartMoveNdc
      ) {
        this.isDragging = true;
        this.controls?.dispatchEvent({ type: 'start' });
      }

      if (this.isDragging) {
        const dx = midNdc.x - this._pinchLastMidNdc.x;
        const dy = midNdc.y - this._pinchLastMidNdc.y;
        this._rotateOrbitControls(dx, dy);
      } else {
        this.pointer.x = this._frozenPointer.x;
        this.pointer.y = this._frozenPointer.y;
      }

      this._pinchLastMidNdc = { x: midNdc.x, y: midNdc.y };
      return;
    }

    // Pinch bitti: kısa ve az hareketliyse önce HTML butonu kontrol et, yoksa 3D onSelect
    if (wasPinching && !isPinching) {
      const durationMs = now - this._pinchStartMs;
      const wasClick =
        !this.isDragging &&
        durationMs < this.config.pinchClickMaxMs &&
        this._pinchMaxMove < this.config.pinchClickMaxMoveNdc;

      if (wasClick) {
        const screen = this._ndcToScreen(this._frozenPointer);
        const btn = this._findInteractiveButtonAt(screen.x, screen.y);
        if (btn) {
          this._triggerFlash('TIKLANDI', now);
          btn.click();
        } else {
          this._triggerFlash('SEÇİM', now);
          this.onSelect?.({ x: this._frozenPointer.x, y: this._frozenPointer.y });
        }
      }

      this.isDragging = false;
      this._pinchMaxMove = 0;
    }
  }

  _rotateOrbitControls(deltaNdcX, deltaNdcY) {
    const controls = this.controls;
    if (!controls || !controls.object) return;

    // Fare sürüklemesi devam ediyorsa el döndürmesiyle çakışma
    if (controls._pointers && controls._pointers.length > 0) return;

    const camera = controls.object;
    this._orbitOffset.copy(camera.position).sub(controls.target);
    this._orbitSpherical.setFromVector3(this._orbitOffset);

    this._orbitSpherical.theta -= deltaNdcX * this.config.orbitSensitivityX;
    this._orbitSpherical.phi += deltaNdcY * this.config.orbitSensitivityY;
    this._orbitSpherical.phi = clamp(
      this._orbitSpherical.phi,
      controls.minPolarAngle + 0.01,
      controls.maxPolarAngle - 0.01
    );
    this._orbitSpherical.makeSafe();

    this._orbitOffset.setFromSpherical(this._orbitSpherical);
    camera.position.copy(controls.target).add(this._orbitOffset);
    camera.lookAt(controls.target);
    controls.update();
  }

  _updateHoldGestureForSlot(slot, now) {
    const gesture = slot.classification?.gesture || 'NONE';

    if (slot.isPinching || this._isTwoHandZooming || now < slot.cooldownUntilMs) {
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
      slot.holdStartMs = now;
      slot.holdProgress = 0;
      return;
    }

    slot.holdProgress = clamp01((now - slot.holdStartMs) / this.config.holdDurationMs);

    if (slot.holdProgress >= 1) {
      slot.cooldownUntilMs = now + this.config.gestureCooldownMs;
      slot.holdGesture = null;
      slot.holdProgress = 0;
      this._triggerFlash(gesture === 'OPEN_PALM' ? 'PATLAT' : 'TOPLA', now);

      if (gesture === 'OPEN_PALM') {
        this.onExplode?.();
      } else if (gesture === 'FIST') {
        this.onCollapse?.();
      }
    }
  }

  /* ------------------------------------------------------------------------ */
  /* 60fps İmleç Döngüsü (kamera hızından bağımsız yay + ileri tahmin)        */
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

    if (!this._cursorVisible || this._isTwoHandZooming) {
      this._cursorEl.hidden = true;
      this._clearButtonHover();
      return;
    }

    // Pinch sırasında imleç dondurulmuş kalır
    if (!this._singlePinching) {
      const predSec = this.config.cursorPredictionMs / 1000;
      const predX = clamp(
        this._cursorTargetVel.x * predSec,
        -this.config.cursorMaxPredOffsetNdc,
        this.config.cursorMaxPredOffsetNdc
      );
      const predY = clamp(
        this._cursorTargetVel.y * predSec,
        -this.config.cursorMaxPredOffsetNdc,
        this.config.cursorMaxPredOffsetNdc
      );

      const goalX = clamp(this._cursorTarget.x + predX, -1, 1);
      const goalY = clamp(this._cursorTarget.y + predY, -1, 1);

      // Kritik sönümlemeli yay integrasyonu
      const omega = this.config.cursorSpringOmega;
      const expTerm = Math.exp(-omega * dtSec);

      const stepAxis = (pos, vel, goal) => {
        const offset = pos - goal;
        const temp = (vel + omega * offset) * dtSec;
        const newVel = (vel - omega * temp) * expTerm;
        const newPos = goal + (offset + temp) * expTerm;
        return [newPos, newVel];
      };

      [this.pointer.x, this._cursorVel.x] = stepAxis(this.pointer.x, this._cursorVel.x, goalX);
      [this.pointer.y, this._cursorVel.y] = stepAxis(this.pointer.y, this._cursorVel.y, goalY);
    }

    this._recordPointerHistory(this.pointer, now);

    // Kare -> imleç gecikmesi ölçümü
    if (this._pendingFrameCaptureMs !== null) {
      const latency = now - this._pendingFrameCaptureMs;
      this._frameToCursorMsEma =
        this._frameToCursorMsEma === 0
          ? latency
          : this._frameToCursorMsEma * 0.8 + latency * 0.2;
      this._pendingFrameCaptureMs = null;
    }

    // Ekran konumunu çiz + HTML buton hover vurgusunu güncelle
    const screen = this._ndcToScreen(this.pointer);
    this._updateButtonHover(screen.x, screen.y);

    const activeSlot = this._hands[this._pointerHandSide];
    const activeGesture = activeSlot.classification?.gesture || 'NONE';

    this._cursorEl.hidden = false;
    this._cursorEl.style.transform = `translate3d(${screen.x}px, ${screen.y}px, 0)`;
    this._cursorEl.classList.toggle('is-pinching', this._singlePinching);
    this._cursorEl.classList.toggle('is-dragging', this.isDragging);
    this._cursorEl.classList.toggle('is-triggered', now < this._triggerFlashUntilMs);
    this._cursorEl.classList.toggle('is-over-ui', this.isOverUI);

    // Hold halkası: görünür herhangi bir elin en yüksek progress değeri
    const holdSlot =
      this._hands.right.holdProgress >= this._hands.left.holdProgress
        ? this._hands.right
        : this._hands.left;
    const dashOffset = this._ringCircumference * (1 - holdSlot.holdProgress);
    this._progressCircle.setAttribute('stroke-dashoffset', String(dashOffset));

    if (now < this._triggerFlashUntilMs && this._lastTriggeredLabel) {
      this._cursorLabelEl.textContent = `✓ ${this._lastTriggeredLabel}`;
    } else if (holdSlot.holdGesture) {
      this._cursorLabelEl.textContent = GESTURE_LABELS_TR[holdSlot.holdGesture] || holdSlot.holdGesture;
    } else if (this.isDragging) {
      this._cursorLabelEl.textContent = 'Döndürülüyor';
    } else if (activeGesture === 'POINT' || activeGesture === 'NONE') {
      this._cursorLabelEl.textContent = '';
    } else {
      this._cursorLabelEl.textContent = GESTURE_LABELS_TR[activeGesture] || '';
    }
  }

  _ndcToScreen(ndc) {
    const rect = this.domElement.getBoundingClientRect();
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

    return {
      x: u * 2 - 1,
      y: -(v * 2 - 1)
    };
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
      if (sample.t <= targetMs) {
        best = sample;
      } else {
        break;
      }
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
    const btn = this._isTwoHandZooming ? null : this._findInteractiveButtonAt(px, py);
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
    slot.holdGesture = null;
    slot.holdProgress = 0;
    slot.filter2D.reset();
  }

  _onAllHandsLost() {
    this.isPointerActive = false;
    this._cursorVisible = false;
    this._singlePinching = false;
    this._isTwoHandZooming = false;
    this.isDragging = false;
    this._hasCursorPosition = false;
    this._prevRawTarget = null;
    this._pointerHistory = [];
    this._cursorEl.hidden = true;
    this._clearButtonHover();
  }

  /* ------------------------------------------------------------------------ */
  /* Debug Paneli Çizimi (yalnızca panel açıkken çalışır)                     */
  /* ------------------------------------------------------------------------ */

  _renderDebug(now) {
    if (!this._debugVisible || !this._debugCtx || !this.video) return;

    const ctx = this._debugCtx;
    const w = this._debugCanvas.width;
    const h = this._debugCanvas.height;

    ctx.clearRect(0, 0, w, h);

    // Aynalı video karesi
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

    // Görünür tüm ellerin iskeletlerini çiz
    const toX = (lm) => (this.config.mirrorX ? 1 - lm.x : lm.x) * w;
    const toY = (lm) => lm.y * h;

    for (const side of HAND_SLOTS) {
      const slot = this._hands[side];
      if (!slot.visible || !slot.filtered2D) continue;

      const isPointerHand = side === this._pointerHandSide;
      ctx.strokeStyle = slot.isPinching ? '#e63946' : isPointerHand ? '#3b7ea1' : '#f59e0b';
      ctx.lineWidth = isPointerHand ? 2 : 1.5;

      for (const [a, b] of HAND_CONNECTIONS) {
        ctx.beginPath();
        ctx.moveTo(toX(slot.filtered2D[a]), toY(slot.filtered2D[a]));
        ctx.lineTo(toX(slot.filtered2D[b]), toY(slot.filtered2D[b]));
        ctx.stroke();
      }

      for (let i = 0; i < slot.filtered2D.length; i++) {
        ctx.beginPath();
        ctx.arc(
          toX(slot.filtered2D[i]),
          toY(slot.filtered2D[i]),
          i === 8 || i === 4 ? 3.8 : 2.2,
          0,
          Math.PI * 2
        );
        ctx.fillStyle = i === 8 ? '#2ecc71' : i === 4 ? '#f59e0b' : '#ffffff';
        ctx.fill();
      }
    }

    // Üst bilgi + kamera gerçek FPS + ölçüm ms değerleri
    this._delegateEl.textContent = `${this.delegate}/${this.executionMode}`;
    this._fpsEl.textContent = `${this._camFps} fps`;
    this._metricsEl.textContent = `Tespit: ${this._detectMsEma.toFixed(1)} ms · Gecikme: ${this._frameToCursorMsEma.toFixed(1)} ms`;

    const activeSlot = this._hands[this._pointerHandSide];
    const classification = activeSlot.visible ? activeSlot.classification : null;
    const activeGesture = this._isTwoHandZooming
      ? 'ZOOM'
      : classification
        ? classification.gesture
        : 'NONE';

    this._gestureBadgeEl.textContent = GESTURE_LABELS_TR[activeGesture] || activeGesture;
    this._gestureBadgeEl.classList.toggle('is-active', activeGesture !== 'NONE');

    // Aktif elin jest güven çubukları (PEACE yok)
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
          ? `2 el (${this._pointerHandSide === 'right' ? 'Sağ' : 'Sol'} imleç)`
          : this._pointerHandSide === 'right'
            ? 'Sağ'
            : 'Sol';
    const pinchText = classification ? classification.pinchRatio.toFixed(2) : '—';
    let tail = 'D: Gizle';
    if (this._isTwoHandZooming) {
      tail = '2-El Zoom';
    } else if (now < activeSlot.cooldownUntilMs) {
      tail = `Cooldown ${Math.ceil(activeSlot.cooldownUntilMs - now)}ms`;
    } else if (activeSlot.holdGesture) {
      tail = `Tut ${Math.round(activeSlot.holdProgress * 100)}%`;
    }
    this._debugStatusEl.textContent = `El: ${handLabel} · Pinch: ${pinchText} · ${tail}`;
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
      this._onAllHandsLost();
    } else {
      this._cursorLastRafMs = performance.now();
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
    if (this._cursorRafHandle !== null) {
      cancelAnimationFrame(this._cursorRafHandle);
      this._cursorRafHandle = null;
    }
    this._clearButtonHover();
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
    document.removeEventListener('visibilitychange', this._handleVisibilityChange);
    this.explodeButton?.removeEventListener('click', this._handleExplodeClick);
    this.collapseButton?.removeEventListener('click', this._handleCollapseClick);
    this.backButton?.removeEventListener('click', this._handleBackClick);

    this._cursorEl?.remove();
    this._debugEl?.remove();

    this.isPointerActive = false;
    this.isDragging = false;
    this.isOverUI = false;
  }
}
