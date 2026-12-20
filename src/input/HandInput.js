/**
 * Aloft — Hafif Webcam El Takibi Adaptörü (HandInput)
 *
 * MouseInput ile aynı Input sözleşmesini uygular:
 *   pointer {x, y}, isPointerActive, isDragging, isOverUI,
 *   onSelect, onExplode, onCollapse, onBack, start(), dispose()
 *
 * Özellikler:
 *  - Ayrı Web Worker + yerel MediaPipe varlıkları (dış istek yok)
 *  - In-flight frame drop ve 28 Hz / 12 Hz hız sınırı
 *  - Aktif alan haritalama (X/Y: 0.175..0.825) ve One-Euro Filter
 *  - Ölçekten bağımsız, histerezisli pinch
 *  - 1 el pinch orbit (+ atalet), 2 el pinch zoom & 1 el V-işareti zoom (0.5x–2.5x)
 *  - 300 ms OPEN_PALM/FIST (Patlat/Topla), 400 ms cooldown
 *  - Sade tek satır durum etiketi; iskelet/fps/worker ms yalnızca ?debug=1'de
 */

import { HAND_CONFIG } from './handConfig.js';
import {
  OneEuroFilter,
  activeBoxMap,
  normalizedPinch,
  classifyHandGesture,
  twoHandZoomDelta,
  singleHandZoomStep
} from './handMath.js';
import { emitSound } from '../audio/events.js';

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17]
];

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function makeHandSlot(cfg) {
  return {
    filterX: new OneEuroFilter(cfg.cursorOneEuro.minCutoff, cfg.cursorOneEuro.beta, cfg.cursorOneEuro.dCutoff),
    filterY: new OneEuroFilter(cfg.cursorOneEuro.minCutoff, cfg.cursorOneEuro.beta, cfg.cursorOneEuro.dCutoff),
    orbitX: new OneEuroFilter(cfg.orbitOneEuro.minCutoff, cfg.orbitOneEuro.beta, cfg.orbitOneEuro.dCutoff),
    orbitY: new OneEuroFilter(cfg.orbitOneEuro.minCutoff, cfg.orbitOneEuro.beta, cfg.orbitOneEuro.dCutoff),
    isPinching: false,
    gesture: 'NONE',
    pinchRatio: 1,
    ndcX: 0,
    ndcY: 0,
    orbitNdcX: 0,
    orbitNdcY: 0,
    lastSeenMs: 0,
    landmarks: null
  };
}

function resetSlotFilters(slot) {
  slot.filterX.reset();
  slot.filterY.reset();
  slot.orbitX.reset();
  slot.orbitY.reset();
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
      debugEnabled = false,
      onPerfSample = null
    } = {}
  ) {
    this.domElement = domElement;
    this.controls = controls;
    this.getExplodeState = getExplodeState;
    this.explodeButton = explodeButton;
    this.collapseButton = collapseButton;
    this.backButton = backButton;
    this.debugEnabled = Boolean(debugEnabled);
    this.onPerfSample = onPerfSample;

    this.cfg = HAND_CONFIG;

    // Ortak Input sözleşmesi
    this.pointer = { x: 0, y: 0 };
    this.isPointerActive = false;
    this.isDragging = false;
    this.isOverUI = false;
    this.onSelect = null;
    this.onExplode = null;
    this.onCollapse = null;
    this.onBack = null;

    this.delegate = 'GPU';
    this.executionMode = 'Worker';

    this._disposed = false;
    this._started = false;
    this._pausedForHidden = false;
    this._video = null;
    this._stream = null;
    this._worker = null;
    this._inFlight = false;
    this._frameId = 0;
    this._rvfcId = null;
    this._rafId = null;
    this._pumpRafId = null;
    this._lastVideoTime = -1;
    this._lastSendMs = 0;
    this._lastFrameMs = 0;
    this._camFps = 0;
    this._detectMs = 0;
    this._droppedFrames = 0;
    this._videoResolution = '320x240';

    this._prevEnableDamping = controls ? controls.enableDamping : false;
    if (this.controls) this.controls.enableDamping = false;

    this._slots = [makeHandSlot(this.cfg), makeHandSlot(this.cfg)];
    this._hasHand = false;
    this._lastAnyHandMs = 0;

    // Tek el pinch / orbit / atalet durumu
    this._pinchStart = null;
    this._orbitLast = null;
    this._velTheta = 0;
    this._velPhi = 0;
    this._lastTickMs = performance.now();

    // Zoom durumu (iki el pinch & tek el V-işareti)
    this._zoomFilter = new OneEuroFilter(
      this.cfg.zoomOneEuro.minCutoff,
      this.cfg.zoomOneEuro.beta,
      this.cfg.zoomOneEuro.dCutoff
    );
    this._twoHandZoom = null; // { startDist, baseCamDist, currentTarget }
    this._vZoom = null; // { anchorY, baseCamDist }
    this._zoomActive = false;

    // Hold jestleri (OPEN_PALM / FIST) ve cooldown
    this._holdGesture = null;
    this._holdStartMs = 0;
    this._cooldownUntilMs = 0;
    this._lastHoldEmitMs = 0;

    // UI hover vurgusu
    this._hoveredEl = null;

    // Görünüm durumları (perfBenchmark uyumlu)
    this._debugVisible = false;
    this._skeletonVisible = false;

    this._createDOM();

    this._onVisibilityChange = this._handleVisibilityChange.bind(this);
    this._onKeyDown = this._handleKeyDown.bind(this);
    this._onExplodeClick = () => this.onExplode?.();
    this._onCollapseClick = () => this.onCollapse?.();
    this._onBackClick = () => this.onBack?.();

    document.addEventListener('visibilitychange', this._onVisibilityChange);
    window.addEventListener('keydown', this._onKeyDown);
    this.explodeButton?.addEventListener('click', this._onExplodeClick);
    this.collapseButton?.addEventListener('click', this._onCollapseClick);
    this.backButton?.addEventListener('click', this._onBackClick);
  }

  _createDOM() {
    // İmleç halkası
    this._cursorEl = document.createElement('div');
    this._cursorEl.className = 'hand-cursor';
    this._cursorEl.hidden = true;
    this._cursorRingEl = document.createElement('div');
    this._cursorRingEl.className = 'hand-cursor-ring';
    this._cursorEl.appendChild(this._cursorRingEl);
    document.body.appendChild(this._cursorEl);

    // Sade tek satır durum göstergesi
    this._statusEl = document.createElement('div');
    this._statusEl.className = 'hand-status-pill';
    this._statusEl.textContent = 'El bekleniyor';
    document.body.appendChild(this._statusEl);

    // Debug paneli (yalnızca ?debug=1 ile oluşturulur)
    this._debugEl = null;
    this._debugCanvas = null;
    this._debugCtx = null;
    this._debugStatsEl = null;

    if (this.debugEnabled) {
      this._debugEl = document.createElement('div');
      this._debugEl.className = 'hand-debug';
      this._debugEl.hidden = true;

      const head = document.createElement('div');
      head.className = 'hand-debug-header';
      this._debugStatsEl = document.createElement('span');
      this._debugStatsEl.className = 'hand-debug-meta';
      head.appendChild(this._debugStatsEl);

      this._debugCanvas = document.createElement('canvas');
      this._debugCanvas.className = 'hand-debug-canvas';
      this._debugCanvas.width = 224;
      this._debugCanvas.height = 168;
      this._debugCtx = this._debugCanvas.getContext('2d');

      this._debugEl.append(head, this._debugCanvas);
      document.body.appendChild(this._debugEl);
    }
  }

  _setStatus(text) {
    if (this._statusEl && this._statusEl.textContent !== text) {
      this._statusEl.textContent = text;
    }
  }

  getPerfSnapshot() {
    return {
      delegate: this.delegate,
      executionMode: this.executionMode,
      camFps: this._camFps,
      detectMs: this._detectMs,
      intervalP95Ms: 0,
      droppedFrames: this._droppedFrames,
      videoResolution: this._videoResolution,
      workerInputResolution: this._videoResolution,
      lastProcessMs: 0,
      lastSkeletonMs: 0,
      debugVisible: this._debugVisible,
      skeletonVisible: this._skeletonVisible
    };
  }

  toggleDebug(force) {
    if (!this.debugEnabled || !this._debugEl) return;
    this._debugVisible = typeof force === 'boolean' ? force : !this._debugVisible;
    this._debugEl.hidden = !this._debugVisible;
  }

  toggleSkeleton(force) {
    if (!this.debugEnabled) return;
    this._skeletonVisible = typeof force === 'boolean' ? force : !this._skeletonVisible;
  }

  async _openCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Bu tarayıcıda kamera erişimi desteklenmiyor.');
    }
    const { cameraIdeal, cameraFallback } = this.cfg;
    const tries = [
      {
        video: {
          facingMode: 'user',
          width: { ideal: cameraIdeal.width },
          height: { ideal: cameraIdeal.height },
          frameRate: { ideal: cameraIdeal.fps, max: 30 }
        },
        audio: false
      },
      {
        video: {
          facingMode: 'user',
          width: { ideal: cameraFallback.width },
          height: { ideal: cameraFallback.height },
          frameRate: { ideal: cameraFallback.fps }
        },
        audio: false
      },
      { video: true, audio: false }
    ];

    let stream = null;
    let lastErr = null;
    for (const constraints of tries) {
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
        break;
      } catch (err) {
        lastErr = err;
        if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
          throw new Error('Kamera izni reddedildi — fare moduna dönüldü.', { cause: err });
        }
      }
    }
    if (!stream) {
      throw new Error(lastErr?.message || 'Kamera başlatılamadı — fare moduna dönüldü.');
    }

    const video = document.createElement('video');
    video.srcObject = stream;
    video.playsInline = true;
    video.muted = true;
    await video.play();

    // İlk kare hazır olana kadar kısa bekle
    if (video.readyState < 2) {
      await new Promise((resolve) => {
        const done = () => resolve();
        video.addEventListener('loadeddata', done, { once: true });
        setTimeout(done, 1500);
      });
    }

    this._stream = stream;
    this._video = video;
    this._videoResolution = `${video.videoWidth || cameraIdeal.width}x${video.videoHeight || cameraIdeal.height}`;
    this._lastVideoTime = -1;
  }

  _stopCamera() {
    if (this._video) {
      if (this._rvfcId !== null && typeof this._video.cancelVideoFrameCallback === 'function') {
        try {
          this._video.cancelVideoFrameCallback(this._rvfcId);
        } catch {
          // yok say
        }
      }
      this._video.srcObject = null;
      this._video = null;
    }
    this._rvfcId = null;

    if (this._stream) {
      for (const track of this._stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // yok say
        }
      }
      this._stream = null;
    }
  }

  _initWorker() {
    const wasmAbsUrl = new URL(this.cfg.wasmPath, window.location.href).href;
    const modelAbsUrl = new URL(this.cfg.modelPath, window.location.href).href;

    const worker = new Worker(new URL('./handWorker.js', import.meta.url), {
      type: 'module'
    });
    this._worker = worker;

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error('El takibi worker başlatma zaman aşımı.'));
      }, this.cfg.workerInitTimeoutMs);

      const onMessage = (event) => {
        const msg = event.data;
        if (!msg) return;
        if (msg.type === 'ready') {
          clearTimeout(timer);
          worker.removeEventListener('message', onMessage);
          worker.addEventListener('message', this._handleWorkerMessage);
          this.delegate = msg.delegate || 'CPU';
          resolve();
        } else if (msg.type === 'error') {
          clearTimeout(timer);
          worker.removeEventListener('message', onMessage);
          reject(new Error(msg.message || 'El takibi başlatılamadı.'));
        }
      };

      worker.addEventListener('message', onMessage);
      worker.postMessage({
        type: 'init',
        config: {
          wasmPath: wasmAbsUrl,
          modelPath: modelAbsUrl,
          numHands: this.cfg.numHands,
          minHandDetectionConfidence: this.cfg.minHandDetectionConfidence,
          minHandPresenceConfidence: this.cfg.minHandPresenceConfidence,
          minTrackingConfidence: this.cfg.minTrackingConfidence,
          debug: this.debugEnabled
        }
      });
    });
  }

  _terminateWorker() {
    if (!this._worker) return;
    try {
      this._worker.postMessage({ type: 'dispose' });
      this._worker.terminate();
    } catch {
      // yok say
    }
    this._worker = null;
    this._inFlight = false;
  }

  async start() {
    if (this._started || this._disposed) return;
    this._started = true;
    await Promise.all([this._openCamera(), this._initWorker()]);
    if (this._disposed) {
      this._stopCamera();
      this._terminateWorker();
      return;
    }
    this._startPumps();
    this._setStatus('El bekleniyor');
  }

  _startPumps() {
    if (this._disposed || document.hidden) return;
    this._startVideoPump();
    if (this._rafId === null) {
      this._lastTickMs = performance.now();
      this._rafId = requestAnimationFrame(this._tick);
    }
  }

  _stopPumps() {
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    if (this._pumpRafId !== null) {
      cancelAnimationFrame(this._pumpRafId);
      this._pumpRafId = null;
    }
    if (this._video && this._rvfcId !== null && typeof this._video.cancelVideoFrameCallback === 'function') {
      try {
        this._video.cancelVideoFrameCallback(this._rvfcId);
      } catch {
        // yok say
      }
    }
    this._rvfcId = null;
  }

  _startVideoPump() {
    if (!this._video) return;
    if (typeof this._video.requestVideoFrameCallback === 'function') {
      const onFrame = () => {
        if (this._disposed || this._pausedForHidden || !this._video) return;
        this._trySendFrame();
        if (this._video && typeof this._video.requestVideoFrameCallback === 'function') {
          this._rvfcId = this._video.requestVideoFrameCallback(onFrame);
        }
      };
      this._rvfcId = this._video.requestVideoFrameCallback(onFrame);
    } else {
      const poll = () => {
        if (this._disposed || this._pausedForHidden || !this._video) return;
        if (this._video.currentTime !== this._lastVideoTime) {
          this._lastVideoTime = this._video.currentTime;
          this._trySendFrame();
        }
        this._pumpRafId = requestAnimationFrame(poll);
      };
      this._pumpRafId = requestAnimationFrame(poll);
    }
  }

  _trySendFrame() {
    const video = this._video;
    if (!video || !this._worker || video.readyState < 2 || !video.videoWidth) return;

    const now = performance.now();
    const targetHz = this._hasHand ? this.cfg.detectHzActive : this.cfg.detectHzIdle;
    const minIntervalMs = 1000 / Math.max(targetHz, 1);

    if (this._inFlight || now - this._lastSendMs < minIntervalMs) {
      this._droppedFrames += 1;
      return;
    }

    this._inFlight = true;
    this._lastSendMs = now;
    const fid = ++this._frameId;

    createImageBitmap(video)
      .then((bitmap) => {
        if (this._disposed || this._pausedForHidden || !this._worker) {
          bitmap.close();
          this._inFlight = false;
          return;
        }
        this._worker.postMessage(
          { type: 'frame', bitmap, timestampMs: now, frameId: fid },
          [bitmap]
        );
      })
      .catch(() => {
        this._inFlight = false;
      });
  }

  _handleWorkerMessage = (event) => {
    const msg = event.data;
    if (!msg) return;
    if (msg.type === 'frame-error') {
      this._inFlight = false;
      return;
    }
    if (msg.type !== 'result') return;
    this._inFlight = false;

    const now = performance.now();
    if (this._lastFrameMs > 0) {
      const instFps = 1000 / Math.max(now - this._lastFrameMs, 1);
      this._camFps = this._camFps > 0 ? this._camFps * 0.7 + instFps * 0.3 : instFps;
    }
    this._lastFrameMs = now;
    this._detectMs = Number(msg.detectMs) || 0;

    window.__handTelemetry = {
      delegate: this.delegate,
      executionMode: this.executionMode,
      camFps: Math.round(this._camFps * 10) / 10,
      detectMs: Math.round(this._detectMs * 10) / 10,
      droppedFrames: this._droppedFrames
    };

    this.onPerfSample?.({
      detectMs: this._detectMs,
      camFps: this._camFps,
      processMs: 0,
      skeletonMs: 0
    });

    this._processHands(msg.landmarks || [], msg.handednesses || [], now);
    if (this.debugEnabled && this._debugVisible) {
      this._renderDebug(msg.landmarks || []);
    }
  };

  _pickDominantIndex(landmarksList, handednesses) {
    if (landmarksList.length <= 1) return 0;
    const want = this.cfg.dominantHand === 'left' ? 'Left' : 'Right';
    for (let i = 0; i < handednesses.length; i++) {
      const raw = handednesses[i]?.[0]?.categoryName;
      if (!raw) continue;
      const effective = this.cfg.invertHandednessForMirror
        ? raw === 'Left'
          ? 'Right'
          : 'Left'
        : raw;
      if (effective === want) return i;
    }
    return 0;
  }

  _processHands(landmarksList, handednesses, nowMs) {
    const aspect =
      this._video && this._video.videoHeight > 0
        ? this._video.videoWidth / this._video.videoHeight
        : 4 / 3;

    if (!landmarksList.length) {
      if (this._hasHand && nowMs - this._lastAnyHandMs > this.cfg.handLostTimeoutMs) {
        this._clearHandState(true);
      }
      return;
    }

    if (!this._hasHand) {
      this._hasHand = true;
      emitSound('hand:found', { count: landmarksList.length });
    }
    this._lastAnyHandMs = nowMs;

    const domIdx = this._pickDominantIndex(landmarksList, handednesses);
    const ordered = landmarksList.map((lm, i) => ({ lm, isDom: i === domIdx }));
    ordered.sort((a, b) => (a.isDom === b.isDom ? 0 : a.isDom ? -1 : 1));

    const activeCount = Math.min(ordered.length, 2);
    for (let i = 0; i < activeCount; i++) {
      const slot = this._slots[i];
      const lm = ordered[i].lm;
      const cls = classifyHandGesture(lm, slot.isPinching, this.cfg, aspect);
      const pinch = normalizedPinch(lm, slot.isPinching, this.cfg, aspect);

      const mapped = activeBoxMap(lm[8].x, lm[8].y, this.cfg);
      const midX = (lm[4].x + lm[8].x) * 0.5;
      const midY = (lm[4].y + lm[8].y) * 0.5;
      const mappedMid = activeBoxMap(midX, midY, this.cfg);

      slot.ndcX = slot.filterX.filter(mapped.ndcX, nowMs);
      slot.ndcY = slot.filterY.filter(mapped.ndcY, nowMs);
      slot.orbitNdcX = slot.orbitX.filter(mappedMid.ndcX, nowMs);
      slot.orbitNdcY = slot.orbitY.filter(mappedMid.ndcY, nowMs);
      slot.isPinching = cls.isPinching;
      slot.gesture = cls.gesture;
      slot.pinchRatio = pinch.ratio;
      slot.lastSeenMs = nowMs;
      slot.landmarks = lm;
    }
    if (activeCount < 2) {
      this._slots[1].landmarks = null;
      this._slots[1].isPinching = false;
      this._slots[1].gesture = 'NONE';
    }

    const dom = this._slots[0];
    const sec = this._slots[1];

    // 1) İki el pinch zoom
    if (activeCount === 2 && dom.isPinching && sec.isPinching) {
      this._releasePinchOrbit();
      this._vZoom = null;
      this._resetHold();
      this.isPointerActive = false;
      this._cursorEl.hidden = true;

      const rawDist = Math.hypot(dom.orbitNdcX - sec.orbitNdcX, dom.orbitNdcY - sec.orbitNdcY);
      const filtDist = this._zoomFilter.filter(rawDist, nowMs);

      if (!this._twoHandZoom && this.controls) {
        const baseCamDist = this.controls.object.position.distanceTo(this.controls.target);
        this._twoHandZoom = { startDist: Math.max(filtDist, 0.04), baseCamDist };
        this._zoomActive = true;
        emitSound('grab:start', { eller: 2 });
      } else if (this._twoHandZoom && this.controls) {
        const { targetDist } = twoHandZoomDelta({
          startDist: this._twoHandZoom.startDist,
          currentDist: filtDist,
          baseCamDist: this._twoHandZoom.baseCamDist,
          minZoom: this.cfg.zoomMinFactor,
          maxZoom: this.cfg.zoomMaxFactor,
          minDistance: this.controls.minDistance,
          maxDistance: this.controls.maxDistance
        });
        this._applyCameraDistance(targetDist, this.cfg.twoHandZoomSmoothing);
        emitSound('zoom:delta', { hiz: Math.abs(filtDist - this._twoHandZoom.startDist) });
      }
      this._setStatus('Yakınlaştır');
      return;
    }

    if (this._twoHandZoom) {
      this._twoHandZoom = null;
      this._zoomFilter.reset();
      this._zoomActive = false;
      this._cooldownUntilMs = Math.max(this._cooldownUntilMs, nowMs + this.cfg.gestureCooldownMs);
      emitSound('grab:end', { eller: 2 });
    }

    // 2) Tek el V-işareti dikey zoom
    if (dom.gesture === 'V_ZOOM' && !this.isDragging && this.controls) {
      this._pinchStart = null;
      this._resetHold();
      this.isPointerActive = false;
      this._cursorEl.hidden = true;

      if (!this._vZoom) {
        const baseCamDist = this.controls.object.position.distanceTo(this.controls.target);
        this._vZoom = {
          anchorY: dom.landmarks[8].y,
          baseCamDist,
          lastMs: nowMs
        };
        this._zoomActive = true;
      } else {
        const dtSec = Math.min((nowMs - this._vZoom.lastMs) / 1000, 0.08);
        this._vZoom.lastMs = nowMs;
        const mult = singleHandZoomStep({
          currentY: dom.landmarks[8].y,
          anchorY: this._vZoom.anchorY,
          deadzone: this.cfg.singleHandZoomDeadzone,
          rate: this.cfg.singleHandZoomRate,
          dtSec
        });
        if (mult !== 1) {
          const curDist = this.controls.object.position.distanceTo(this.controls.target);
          const loDist = Math.max(this.controls.minDistance, this._vZoom.baseCamDist / this.cfg.zoomMaxFactor);
          const hiDist = Math.min(this.controls.maxDistance, this._vZoom.baseCamDist / this.cfg.zoomMinFactor);
          const nextDist = clamp(curDist * mult, Math.min(loDist, hiDist), Math.max(loDist, hiDist));
          this._applyCameraDistance(nextDist, 0.55);
          emitSound('zoom:delta', { hiz: Math.abs(1 - mult) * 4 });
        }
      }
      this._setStatus('Yakınlaştır');
      return;
    }

    if (this._vZoom) {
      this._vZoom = null;
      this._zoomActive = false;
      this._cooldownUntilMs = Math.max(this._cooldownUntilMs, nowMs + this.cfg.gestureCooldownMs);
    }

    // İmleç güncellemesi
    this.pointer.x = dom.ndcX;
    this.pointer.y = dom.ndcY;
    this.isPointerActive = !this.isDragging;
    this._updateCursorUI(dom);

    // 3) Tek el pinch -> kısa tıklama veya orbit döndürme
    if (dom.isPinching) {
      this._resetHold();
      if (!this._pinchStart) {
        this._pinchStart = {
          ms: nowMs,
          ndcX: dom.orbitNdcX,
          ndcY: dom.orbitNdcY,
          cursorX: dom.ndcX,
          cursorY: dom.ndcY
        };
        this._orbitLast = { x: dom.orbitNdcX, y: dom.orbitNdcY };
        this._velTheta = 0;
        this._velPhi = 0;
      } else {
        const moved = Math.hypot(
          dom.orbitNdcX - this._pinchStart.ndcX,
          dom.orbitNdcY - this._pinchStart.ndcY
        );
        if (!this.isDragging && moved >= this.cfg.pinchDragStartNdc) {
          this.isDragging = true;
          this.isPointerActive = false;
          emitSound('grab:start', { eller: 1 });
        }
        if (this.isDragging && this.controls) {
          const dx = dom.orbitNdcX - this._orbitLast.x;
          const dy = dom.orbitNdcY - this._orbitLast.y;
          this._orbitLast = { x: dom.orbitNdcX, y: dom.orbitNdcY };
          const scaleRad = ((this.cfg.orbitFullScreenDeg * Math.PI) / 180) * 0.5;
          const dTheta = -dx * scaleRad;
          const dPhi = dy * scaleRad;
          this._rotateCameraBy(dTheta, dPhi);
          const dtSec = Math.max(1 / 60, (nowMs - this._lastTickMs) / 1000);
          this._velTheta = clamp(dTheta / dtSec, -this.cfg.orbitMaxAngularVel, this.cfg.orbitMaxAngularVel);
          this._velPhi = clamp(dPhi / dtSec, -this.cfg.orbitMaxAngularVel, this.cfg.orbitMaxAngularVel);
          this._setStatus('Döndür');
          return;
        }
      }
      this._setStatus('Tutuldu');
      return;
    }

    // Pinch bırakıldıysa: kısa ise seç / buton tıkla, uzunsa orbit bitir
    if (this._pinchStart) {
      const heldMs = nowMs - this._pinchStart.ms;
      const wasDrag = this.isDragging;
      const clickPos = { x: this._pinchStart.cursorX, y: this._pinchStart.cursorY };
      this._pinchStart = null;
      this._orbitLast = null;

      if (wasDrag) {
        this.isDragging = false;
        this._cooldownUntilMs = Math.max(this._cooldownUntilMs, nowMs + this.cfg.gestureCooldownMs);
        emitSound('grab:end', { eller: 1 });
      } else if (heldMs <= this.cfg.pinchClickMaxMs) {
        if (this._hoveredEl) {
          emitSound('ui:click', { id: this._hoveredEl.id || 'hand-btn' });
          this._hoveredEl.click();
        } else {
          this.onSelect?.(clickPos);
        }
        this._cooldownUntilMs = Math.max(this._cooldownUntilMs, nowMs + 160);
      }
    }

    // 4) OPEN_PALM (Patlat) / FIST (Topla) hold jestleri
    if (nowMs >= this._cooldownUntilMs && (dom.gesture === 'OPEN_PALM' || dom.gesture === 'FIST')) {
      if (this._holdGesture !== dom.gesture) {
        this._holdGesture = dom.gesture;
        this._holdStartMs = nowMs;
      }
      const elapsed = nowMs - this._holdStartMs;
      const progress = clamp(elapsed / this.cfg.holdDurationMs, 0, 1);
      if (nowMs - this._lastHoldEmitMs > 90) {
        this._lastHoldEmitMs = nowMs;
        emitSound('hold:progress', { jest: dom.gesture, progress });
      }
      this._setStatus(dom.gesture === 'OPEN_PALM' ? 'Patlat...' : 'Topla...');

      if (elapsed >= this.cfg.holdDurationMs) {
        const expState = this.getExplodeState?.();
        if (dom.gesture === 'OPEN_PALM' && expState !== 'EXPLODED' && expState !== 'EXPLODING') {
          this.onExplode?.();
        } else if (dom.gesture === 'FIST' && expState !== 'COLLAPSED' && expState !== 'COLLAPSING') {
          this.onCollapse?.();
        }
        this._resetHold();
        this._cooldownUntilMs = nowMs + this.cfg.gestureCooldownMs;
      }
      return;
    }

    this._resetHold();
    this._setStatus('Hazır');
  }

  _resetHold() {
    this._holdGesture = null;
    this._holdStartMs = 0;
  }

  _releasePinchOrbit() {
    if (this.isDragging) {
      emitSound('grab:end', { eller: 1 });
    }
    this.isDragging = false;
    this._pinchStart = null;
    this._orbitLast = null;
  }

  _clearHandState(emitLost = false) {
    if (emitLost && this._hasHand) {
      emitSound('hand:lost');
    }
    this._hasHand = false;
    this._releasePinchOrbit();
    this._twoHandZoom = null;
    this._vZoom = null;
    this._zoomActive = false;
    this._resetHold();
    this.isPointerActive = false;
    this._setHoveredElement(null);
    this._cursorEl.hidden = true;
    for (const s of this._slots) {
      resetSlotFilters(s);
      s.isPinching = false;
      s.gesture = 'NONE';
      s.landmarks = null;
    }
    this._zoomFilter.reset();
    this._setStatus('El bekleniyor');
  }

  _updateCursorUI(slot) {
    const px = ((slot.ndcX + 1) * 0.5) * window.innerWidth;
    const py = ((1 - slot.ndcY) * 0.5) * window.innerHeight;
    this._cursorEl.hidden = false;
    this._cursorEl.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
    this._cursorEl.classList.toggle('is-pinching', slot.isPinching);
    this._cursorEl.classList.toggle('is-dragging', this.isDragging);

    // Buton hover kontrolü
    const el = document.elementFromPoint(px, py);
    const btn = el?.closest?.('button:not(:disabled)');
    this._setHoveredElement(btn || null);
    this.isOverUI = Boolean(btn);
    this._cursorEl.classList.toggle('is-over-ui', this.isOverUI);
  }

  _setHoveredElement(el) {
    if (this._hoveredEl === el) return;
    this._hoveredEl?.classList?.remove('is-hand-hover');
    this._hoveredEl = el;
    this._hoveredEl?.classList?.add('is-hand-hover');
  }

  _rotateCameraBy(dTheta, dPhi) {
    if (!this.controls) return;
    const cam = this.controls.object;
    const target = this.controls.target;
    const offset = cam.position.clone().sub(target);
    const radius = Math.max(offset.length(), 0.01);

    let theta = Math.atan2(offset.x, offset.z) + dTheta;
    let phi = Math.acos(clamp(offset.y / radius, -1, 1)) - dPhi;
    phi = clamp(phi, 0.12, Math.PI - 0.12);

    offset.x = radius * Math.sin(phi) * Math.sin(theta);
    offset.y = radius * Math.cos(phi);
    offset.z = radius * Math.sin(phi) * Math.cos(theta);
    cam.position.copy(target).add(offset);
    cam.lookAt(target);
    this.controls.update();
  }

  _applyCameraDistance(targetDist, smoothing = 0.32) {
    if (!this.controls) return;
    const cam = this.controls.object;
    const target = this.controls.target;
    const dir = cam.position.clone().sub(target);
    const curDist = Math.max(dir.length(), 0.01);
    dir.divideScalar(curDist);
    const nextDist = curDist + (targetDist - curDist) * clamp(smoothing, 0.05, 1);
    cam.position.copy(target).addScaledVector(dir, nextDist);
    this.controls.update();
  }

  _tick = () => {
    if (this._disposed || this._pausedForHidden) return;
    const now = performance.now();
    const dt = Math.min((now - this._lastTickMs) / 1000, 0.05);
    this._lastTickMs = now;

    // Orbit atalet sönümlemesi
    if (!this.isDragging && !this._zoomActive && this.controls) {
      const mag = Math.hypot(this._velTheta, this._velPhi);
      if (mag > this.cfg.orbitInertiaStopEps) {
        this._rotateCameraBy(this._velTheta * dt, this._velPhi * dt);
        const decay = Math.exp(-this.cfg.orbitInertiaDamping * dt);
        this._velTheta *= decay;
        this._velPhi *= decay;
      } else {
        this._velTheta = 0;
        this._velPhi = 0;
      }
    }

    this._rafId = requestAnimationFrame(this._tick);
  };

  _renderDebug(landmarksList) {
    const ctx = this._debugCtx;
    if (!ctx || !this._debugCanvas) return;
    const w = this._debugCanvas.width;
    const h = this._debugCanvas.height;
    ctx.clearRect(0, 0, w, h);

    if (this._video && this._video.readyState >= 2) {
      ctx.save();
      ctx.scale(-1, 1);
      ctx.drawImage(this._video, -w, 0, w, h);
      ctx.restore();
    }

    if (this._skeletonVisible) {
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1.5;
      for (const lm of landmarksList) {
        for (const [a, b] of HAND_CONNECTIONS) {
          ctx.beginPath();
          ctx.moveTo((1 - lm[a].x) * w, lm[a].y * h);
          ctx.lineTo((1 - lm[b].x) * w, lm[b].y * h);
          ctx.stroke();
        }
        ctx.fillStyle = '#3b7ea1';
        for (const p of lm) {
          ctx.beginPath();
          ctx.arc((1 - p.x) * w, p.y * h, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    if (this._debugStatsEl) {
      this._debugStatsEl.textContent = `${this.delegate} · ${Math.round(this._camFps)} fps · ${this._detectMs.toFixed(1)} ms`;
    }
  }

  _handleVisibilityChange() {
    if (this._disposed) return;
    if (document.hidden) {
      this._pausedForHidden = true;
      this._stopPumps();
      this._clearHandState(false);
      this._stopCamera();
      this._terminateWorker();
    } else if (this._pausedForHidden) {
      this._pausedForHidden = false;
      Promise.all([this._openCamera(), this._initWorker()])
        .then(() => {
          if (!this._disposed && !document.hidden) {
            this._startPumps();
          }
        })
        .catch(() => {
          this._setStatus('Kamera yenilenemedi');
        });
    }
  }

  _handleKeyDown(ev) {
    if (!this.debugEnabled) return;
    const tag = ev.target?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || ev.target?.isContentEditable) return;
    if (ev.key === 'd' || ev.key === 'D') {
      this.toggleDebug();
    } else if (ev.key === 'k' || ev.key === 'K') {
      this.toggleSkeleton();
    }
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this._stopPumps();
    this._clearHandState(false);
    this._stopCamera();
    this._terminateWorker();

    if (this.controls) {
      this.controls.enableDamping = this._prevEnableDamping;
    }

    document.removeEventListener('visibilitychange', this._onVisibilityChange);
    window.removeEventListener('keydown', this._onKeyDown);
    this.explodeButton?.removeEventListener('click', this._onExplodeClick);
    this.collapseButton?.removeEventListener('click', this._onCollapseClick);
    this.backButton?.removeEventListener('click', this._onBackClick);

    this._cursorEl?.remove();
    this._statusEl?.remove();
    this._debugEl?.remove();
  }
}
