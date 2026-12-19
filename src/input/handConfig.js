/**
 * MediaPipe El Takibi v3 Yapılandırması
 *
 * Tüm eşik, süre, filtre, atalet ve görsel ayarlar tek yerde toplanmıştır.
 * Kendi kameranıza ve ortam ışığınıza göre değerleri buradan ince ayar yapabilirsiniz.
 */
export const HAND_CONFIG = {
  // --- Yerel MediaPipe varlıkları (CDN bağımlılığı yok) ---
  wasmPath: '/mediapipe/wasm',
  modelPath: '/mediapipe/hand_landmarker.task',

  // --- HandLandmarker ayarları ---
  numHands: 2,
  minHandDetectionConfidence: 0.4,
  minHandPresenceConfidence: 0.4,
  minTrackingConfidence: 0.4,

  // --- Web Worker (ana thread render döngüsünü bloklamaz) ---
  useWorker: true,
  workerInitTimeoutMs: 8000,

  // --- Kamera akışı (640x480, ideal 60fps / minimum 30fps) ---
  cameraWidth: 640,
  cameraHeight: 480,
  cameraFpsIdeal: 60,
  cameraFpsMin: 30,

  // --- Roller, aktif kamera bölgesi (ROI) ve aynalama ---
  roiSize: 0.7, // Ortadaki %70'lik bölge tüm ekrana eşlenir
  mirrorX: true,
  dominantHand: 'right', // İki el görünürken varsayılan imleç eli ('right' | 'left')
  invertHandednessForMirror: true,

  // --- Tek kademeli yumuşatma: One Euro Filter (videoTimeMs ile) + sınırlı ekstrapolasyon ---
  oneEuroMinCutoff: 1.8, // Dururken titreme yok
  oneEuroBeta: 0.6, // Hızlı harekette gecikmeyi azaltır
  oneEuroDCutoff: 1.0,
  cursorExtrapGain: 0.45, // 0 yapılırsa ileri ekstrapolasyon tamamen kapanır
  cursorMaxExtrapMs: 35, // Ekstrapolasyon için üst süre sınırı (ms)
  cursorMaxExtrapOffsetNdc: 0.06, // Gürültü/sıçramaya karşı taşma tavanı (NDC)

  // --- El kayıp zaman aşımı ---
  handLostTimeoutMs: 300,

  // --- 3B Metrik parmak açıklığı (worldLandmarks: açı + oran) ---
  fingerOpenAngleDeg: 152,
  fingerClosedAngleDeg: 112,
  fingerOpenRatio3D: 1.32,
  fingerClosedRatio3D: 1.04,
  thumbOpenAngleDeg: 154,
  thumbClosedAngleDeg: 124,
  thumbPalmOpenRatio3D: 1.15,
  thumbPalmClosedRatio3D: 0.78,

  // --- 3B PINCH (histerezisli + 85ms dondurma) ---
  pinchCloseThreshold: 0.34,
  pinchOpenThreshold: 0.46,
  pinchFreezeLookbackMs: 85,
  pinchClickMaxMs: 550,
  pinchClickMaxMoveNdc: 0.11,
  pinchDragStartMoveNdc: 0.075, // Pinch orta noktası bu kadar kayınca doğrudan döndürme başlar
  pinchDragDelayMs: 120, // Hızlı pinch sıkışmasının sürükleme sayılmasını önler

  // --- Doğrudan 1:1 Trackball Manipülasyonu + Atalet (OrbitControls damping devredışı) ---
  orbitFullScreenDeg: 180, // Ekran genişliği kadar el hareketi = ~180° dönüş
  orbitInertiaDamping: 5.5, // Bırakınca açısal hız sönüm katsayısı (1/sn)
  orbitInertiaStopEps: 0.004, // Bu hızın altında (rad/sn) dönme durur
  orbitMaxAngularVel: 6.5, // Ani sıçramalara karşı maksimum açısal hız (rad/sn)

  // --- İki el yakınlaştırma (PINCH veya FIST) + hafif pan ---
  twoHandZoomHoldMs: 150, // İki el bu kadar tutarsa zoom başlar
  twoHandZoomGraceMs: 200, // Tek el bırakınca bu kadar toleransla aktif kalır
  zoomSensitivity: 1.15, // Eller arası mesafe oranı üssü (aç=yakınlaş, kapa=uzaklaş)
  zoomSmoothing: 0.28, // Kamera mesafesi yumuşatma katsayısı
  twoHandPanSensitivity: 0.45, // İki el orta nokta hareketi -> hafif pan çarpanı
  zoomReleaseCooldownMs: 280, // Zoom sonrası yanlış tek el tıklamayı önler

  // --- + / - butonlarında basılı tutarak sürekli yakınlaşma/uzaklaşma ---
  buttonHoldRepeatDelayMs: 250, // Bu süreyi geçerse sürekli dolly başlar
  buttonZoomRatePerSec: 0.85, // Sürekli zoom hızı (1/sn üstel çarpan)

  // --- Tutma (Hold) jestleri ve geri davranışı ---
  holdDurationMs: 600, // OPEN_PALM (Patlat) ve FIST (Topla) tutma süresi
  gestureCooldownMs: 800,
  triggerFlashMs: 380,
  emptyPinchBack: true, // Boş alana kısa pinch = onBack

  // --- Ekran iskeleti, debug paneli ve 5s kayıt ---
  skeletonOverlayDefaultVisible: true, // K tuşuyla aç/kapa
  debugDefaultVisible: true, // D tuşuyla aç/kapa (sol alt)
  recordDurationMs: 5000, // R tuşuyla 5 saniyelik zamanlama kaydı
  cursorSizePx: 28
};
