/**
 * MediaPipe El Takibi ve Jest Yapılandırması
 *
 * Tüm eşik, süre, filtre ve görsel ayarlar tek yerde toplanmıştır.
 * Kendi kameranıza ve ortam ışığınıza göre değerleri buradan ince ayar yapabilirsiniz.
 */
export const HAND_CONFIG = {
  // --- Yerel MediaPipe varlıkları (CDN bağımlılığı yok) ---
  wasmPath: '/mediapipe/wasm',
  modelPath: '/mediapipe/hand_landmarker.task',

  // --- HandLandmarker ayarları ---
  numHands: 1,
  minHandDetectionConfidence: 0.6,
  minHandPresenceConfidence: 0.6,
  minTrackingConfidence: 0.55,

  // --- Kamera akışı ---
  cameraWidth: 640,
  cameraHeight: 480,
  cameraFps: 30,

  // --- Aktif kamera bölgesi (ROI) ve aynalama ---
  // Ortadaki %70'lik bölge ([0.15, 0.85]) tüm ekrana eşlenir; kenarlara kolay ulaşılır.
  roiSize: 0.7,
  mirrorX: true,

  // --- One Euro Filter (tüm 21 landmark için 2D yumuşatma; z kullanılmaz) ---
  oneEuroMinCutoff: 1.4, // Düşük değer = sabitken daha pürüzsüz (gecikme artar)
  oneEuroBeta: 0.015, // Yüksek değer = hızlı harekette daha az gecikme
  oneEuroDCutoff: 1.0, // Hız türevi kesim frekansı

  // --- El kayıp zaman aşımı ---
  handLostTimeoutMs: 300,

  // --- Parmak açık/kapalı oranları (2D: uç-bilek / PIP-bilek) ---
  fingerOpenRatio: 1.18,
  fingerClosedRatio: 1.02,
  thumbOpenRatio: 1.12,
  thumbClosedRatio: 0.98,
  thumbPalmOpenRatio: 1.18, // Başparmak ucu-serçe kökü / IP-serçe kökü
  thumbPalmClosedRatio: 0.96,

  // --- PINCH (histerezisli + 100ms öncesi dondurma + tıklama vs Orbit sürükleme) ---
  pinchCloseThreshold: 0.32, // dist2D(4,8) / handSize(0,9) bu değerin altına inince PINCH başlar
  pinchOpenThreshold: 0.44, // Bu değerin üstüne çıkınca PINCH biter (histerezis)
  pinchMinIndexRatio: 0.88, // Çok sıkı yumruğun (FIST) PINCH sanılmasını önler
  pinchFreezeLookbackMs: 100, // Pinch başlarken imleç ~100ms önceki konumda dondurulur
  pinchClickMaxMs: 400, // Kısa pinch süresi üst sınırı (onSelect)
  pinchClickMaxMoveNdc: 0.08, // Kısa pinch sırasında izin verilen maksimum hareket
  pinchDragStartMoveNdc: 0.045, // Bu eşik aşılınca OrbitControls döndürmeye geçer
  orbitSensitivityX: 2.8, // Yatay el hareketi -> azimut açısı çarpanı
  orbitSensitivityY: 2.1, // Dikey el hareketi -> polar açı çarpanı

  // --- Tutma (Hold) jestleri ve bekleme süresi (Cooldown) ---
  holdDurationMs: 600, // OPEN_PALM, FIST, PEACE için sabit tutma süresi
  gestureCooldownMs: 800, // Jest tetiklendikten sonra yanlış tekrar tetiklemeyi önler
  triggerFlashMs: 380, // Tetiklenme görsel geri bildirim süresi

  // --- İmleç ve Debug paneli ---
  debugDefaultVisible: true,
  cursorSizePx: 28
};
