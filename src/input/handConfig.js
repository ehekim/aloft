/**
 * MediaPipe El Takibi v2 Yapılandırması
 *
 * Tüm eşik, süre, filtre ve görsel ayarlar tek yerde toplanmıştır.
 * Kendi kameranıza ve ortam ışığınıza göre değerleri buradan ayarlayabilirsiniz.
 */
export const HAND_CONFIG = {
  // --- Yerel MediaPipe varlıkları (CDN bağımlılığı yok) ---
  wasmPath: '/mediapipe/wasm',
  modelPath: '/mediapipe/hand_landmarker.task',

  // --- HandLandmarker ayarları (iki el, düşük güven eşikleri) ---
  numHands: 2,
  minHandDetectionConfidence: 0.4,
  minHandPresenceConfidence: 0.4,
  minTrackingConfidence: 0.4,

  // --- Kamera akışı (640x480, ideal 60fps / minimum 30fps) ---
  cameraWidth: 640,
  cameraHeight: 480,
  cameraFpsIdeal: 60,
  cameraFpsMin: 30,

  // --- Roller, aktif kamera bölgesi (ROI) ve aynalama ---
  roiSize: 0.7, // Ortadaki %70'lik bölge tüm ekrana eşlenir
  mirrorX: true,
  dominantHand: 'right', // İki el görünürken varsayılan imleç eli ('right' | 'left')
  invertHandednessForMirror: true, // Aynalı görüntüde fiziksel el etiketi eşleştirmesi

  // --- One Euro Filter (2D imleç ve iskelet; hızlı harekette düşük gecikme) ---
  oneEuroMinCutoff: 1.8, // Dururken titreme yok
  oneEuroBeta: 0.6, // Hızlı harekette gecikmeyi ciddi ölçüde azaltır
  oneEuroDCutoff: 1.0,

  // --- Kamera hızından bağımsız 60fps imleç yayı + hafif ileri tahmin ---
  cursorSpringOmega: 28, // Kritik sönümlemeli yay frekansı
  cursorPredictionMs: 40, // Hıza göre ileri tahmin (~30-50ms)
  cursorMaxPredOffsetNdc: 0.12, // Ani sıçramalarda taşmayı önleyen tavan

  // --- El kayıp zaman aşımı ---
  handLostTimeoutMs: 300,

  // --- 3B Metrik parmak açıklığı (worldLandmarks: açı + oran) ---
  fingerOpenAngleDeg: 152, // MCP-PIP-TIP 3B düz açı eşiği
  fingerClosedAngleDeg: 112,
  fingerOpenRatio3D: 1.32, // tip-bilek / PIP-bilek 3B oranı
  fingerClosedRatio3D: 1.04,
  thumbOpenAngleDeg: 154, // MCP-IP-TIP 3B başparmak açısı
  thumbClosedAngleDeg: 124,
  thumbPalmOpenRatio3D: 1.15, // başparmak ucu-serçe kökü / el boyutu (3B)
  thumbPalmClosedRatio3D: 0.78,

  // --- 3B PINCH (histerezisli + 85ms dondurma + orta nokta sürükleme) ---
  pinchCloseThreshold: 0.34, // dist3D(4,8) / dist3D(0,9)
  pinchOpenThreshold: 0.46, // Histerezis açılış eşiği
  pinchFreezeLookbackMs: 85, // Pinch başlarken imleci kısa süre öncesinde dondur
  pinchClickMaxMs: 550, // Kısa pinch tıklama süresi üst sınırı
  pinchClickMaxMoveNdc: 0.11, // Kısa pinch için izin verilen hareket
  pinchDragStartMoveNdc: 0.085, // Pinch orta noktası bu kadar kayınca orbit başlar
  pinchDragDelayMs: 140, // Hızlı pinch sıkışmasının sürükleme sayılmasını önler
  orbitSensitivityX: 2.8, // Yatay el hareketi -> azimut açısı çarpanı
  orbitSensitivityY: 2.1, // Dikey el hareketi -> polar açı çarpanı

  // --- İki el pinch yakınlaştırma (dolly) ---
  zoomSensitivity: 1.0, // Mesafe oranı üssü (aç = yakınlaş, kapa = uzaklaş)
  zoomSmoothing: 0.25, // Kamera mesafesi yumuşatma katsayısı
  zoomReleaseCooldownMs: 300, // İki el zoom bitince yanlış tek el tıklamayı önler

  // --- Tutma (Hold) jestleri ve geri davranışı (PEACE kaldırıldı) ---
  holdDurationMs: 600, // OPEN_PALM (Patlat) ve FIST (Topla) tutma süresi
  gestureCooldownMs: 800, // Jestler arası bekleme süresi
  triggerFlashMs: 380, // Tetiklenme görsel geri bildirim süresi
  emptyPinchBack: true, // El modunda boş alana kısa pinch = onBack

  // --- İmleç ve Debug paneli ---
  debugDefaultVisible: true,
  cursorSizePx: 28
};
