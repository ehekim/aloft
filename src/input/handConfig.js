/**
 * MediaPipe El Takibi Yapılandırması
 *
 * Tüm yerel dosya yolları, kamera ayarları, One-Euro filtre parametreleri,
 * aktif alan sınırları ve jest eşikleri tek yerde toplanmıştır.
 */
export const HAND_CONFIG = {
  // --- Yerel MediaPipe varlıkları (CDN bağımlılığı yok) ---
  // Sabit sürüm: @mediapipe/tasks-vision@1.5.0
  wasmPath: './mediapipe/wasm',
  modelPath: './mediapipe/hand_landmarker.task',

  // --- HandLandmarker ---
  numHands: 2,
  minHandDetectionConfidence: 0.45,
  minHandPresenceConfidence: 0.45,
  minTrackingConfidence: 0.45,

  // --- Kamera & Worker hız sınırı ---
  cameraIdeal: { width: 320, height: 240, fps: 30 },
  cameraFallback: { width: 480, height: 360, fps: 30 },
  detectHzActive: 28,
  detectHzIdle: 12,
  workerInitTimeoutMs: 8000,

  // --- Aktif alan haritalama (active box) ---
  activeBoxMin: 0.175,
  activeBoxMax: 0.825,
  mirrorX: true,

  // --- Roller ---
  dominantHand: 'right',
  invertHandednessForMirror: true,

  // --- One-Euro Filter ---
  cursorOneEuro: { minCutoff: 1.6, beta: 0.55, dCutoff: 1.0 },
  orbitOneEuro: { minCutoff: 2.0, beta: 0.7, dCutoff: 1.0 },
  zoomOneEuro: { minCutoff: 1.4, beta: 0.4, dCutoff: 1.0 },

  // --- Ölçekten bağımsız pinch (dist(4,8) / dist(0,9), histerezisli) ---
  pinchCloseThreshold: 0.32,
  pinchOpenThreshold: 0.45,

  // --- Parmak açık/kapalı oranları (uç-bilek / PIP-bilek) ---
  fingerOpenRatio: 1.15,
  fingerClosedRatio: 1.06,
  thumbOpenRatio: 0.58,

  // --- Döndürme (Orbit) + atalet ---
  pinchClickMaxMs: 380,
  pinchDragStartNdc: 0.055,
  orbitFullScreenDeg: 180,
  orbitInertiaDamping: 6.0,
  orbitInertiaStopEps: 0.004,
  orbitMaxAngularVel: 6.0,

  // --- Yakınlaştırma (iki el pinch + tek el V-işareti) ---
  zoomMinFactor: 0.5,
  zoomMaxFactor: 2.5,
  twoHandZoomSmoothing: 0.32,
  singleHandZoomDeadzone: 0.035,
  singleHandZoomRate: 2.2,

  // --- Patlat / Topla & Cooldown ---
  holdDurationMs: 300,
  gestureCooldownMs: 400,
  handLostTimeoutMs: 320,
  emptyPinchBack: true
};
