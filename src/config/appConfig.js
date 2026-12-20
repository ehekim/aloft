/**
 * Aloft — Merkezi Uygulama Yapılandırması
 *
 * Sihirli sayılar (kadraj oranı, zoom adımları, bildirim süreleri, açılış geçişi)
 * ve URL bayrakları (`?debug=1`, `?bench=1`, `?scale=`) tek yerde tutulur.
 */

export const APP_CONFIG = {
  // Açılış ve seviye geçişlerinde modelin ekranda kaplayacağı oran (0..1)
  frameFillRatio: 0.6,

  // HUD + / - butonlarının tek adım zoom çarpanları
  zoomInFactor: 0.8,
  zoomOutFactor: 1.25,

  // Tekerlek hız normalleştirme paydası (px)
  wheelSpeedNormPx: 180,

  // Alt sınır zoom koruması (parçaların içine girmeyi önler)
  minZoomRadiusFactor: 0.85,
  minZoomFloor: 0.95,

  // Kısa toast bildirim varsayılan süresi (ms)
  toastDurationMs: 3200,
  toastFadeMs: 240,

  // Açılış yükleme ekranı yumuşak kaybolma süresi (ms)
  splashFadeMs: 360,

  // Masaüstü ?bench=1 otomatik başlangıç geri sayımı (sn)
  benchCountdownSec: 3,

  // Maksimum kare süresi sınırı (animasyon sıçramalarını önler, sn)
  maxFrameDtSec: 0.05
};

/**
 * Küçük parça hover kararlılığı, histerezis ve etiket yumuşatma eşikleri.
 * Mouse, el takibi ve WebXR girdilerinin tamamı bu ortak değerleri kullanır.
 */
export const HOVER_CONFIG = {
  // Minimum isabet yakalama yarıçapları
  mouseMinRadiusPx: 30,
  handMinRadiusPx: 40,
  xrMinAngleDeg: 2.5,

  // Histerezis: bırakma yarıçapı = R * 1.6, bırakma gecikmesi = 350 ms
  releaseRadiusMultiplier: 1.6,
  releaseDelayMs: 350,

  // Yeni aday geçiş koşulu: mevcut hedeften en az %25 daha yakın ve 120 ms stabil
  switchCloserRatio: 0.75,
  switchHoldMs: 120,

  // Bu oranı aşan parçalar büyük kabul edilir ve klasik raycast davranışı korunur
  largePartRadiusMultiplier: 1.15,

  // Hover sakinleşmesi (bob genliği): hedef %5, komşular %60, ~200 ms yumuşak geçiş
  hoverBobScale: 0.05,
  neighborBobScale: 0.6,
  bobCalmDurationMs: 200,

  // Çok küçük parçalarda süzülme genliği üst sınırı (parça yerel diyagonaline göre)
  maxBobRatioOfPartSize: 0.14,
  minBobAmpFloor: 0.015,

  // Bilgi kartı bağlantı noktası düşük geçiren filtre, kaybolma ve ekran kenar boşluğu
  labelAnchorSmoothHz: 10,
  labelFadeOutMs: 250,
  labelViewportMarginPx: 14
};

/**
 * Ortam derinliği yapılandırması (kırık beyaz #F2F0EB paleti korunur).
 * Varyantlar: ?env=a (zemin+temas+gradyan), ?env=b (a+toz, varsayılan), ?env=c (b+silik halkalar)
 */
export const ENV_CONFIG = {
  bgColorHex: '#F2F0EB',
  zenithColorHex: '#E3E5E7',
  defaultVariant: 'b',

  // Ufuksuz zemin + aynı renkte mesafe sisi
  desktopFogNear: 18,
  desktopFogFar: 62,
  xrFogNear: 6,
  xrFogFar: 22,

  // Toz zerrecikleri (düşük kalitede yarıya iner)
  dustCountFull: 150,
  dustCountLow: 75,
  dustDesktopMinM: 1,
  dustDesktopMaxM: 30,
  dustXrMinM: 1,
  dustXrMaxM: 15,

  // Masaüstü hafif fare parallax'ı (XR'da kapalı)
  parallaxMaxDeg: 1.5,
  parallaxSmoothHz: 5,

  // Varyant C silik zemin halkaları (en fazla <= 0.06)
  ringMaxOpacity: 0.055,

  // Gradyan banding önleme gürültüsü
  ditherStrength: 1.5 / 255
};

/**
 * URL sorgu dizgesinden `?env=a|b|c` varyantını okur (varsayılan: 'b').
 */
export function parseEnvVariant(
  search = typeof window !== 'undefined' ? window.location.search : ''
) {
  try {
    const params = new URLSearchParams(search || '');
    const raw = (params.get('env') || '').trim().toLowerCase();
    if (raw === 'a' || raw === 'b' || raw === 'c') return raw;
  } catch {
    // Varsayılana düş
  }
  return ENV_CONFIG.defaultVariant;
}

/**
 * URL sorgusunda `?debug=1` olup olmadığını kontrol eder.
 * Varsayılan olarak geliştirici/debug panelleri ve kısayolları (D, T, P, K, R) kapalıdır.
 */
export function isDebugEnabled(
  search = typeof window !== 'undefined' ? window.location.search : ''
) {
  try {
    const params = new URLSearchParams(search || '');
    return params.get('debug') === '1' || params.get('debug') === 'true';
  } catch {
    return false;
  }
}

/**
 * URL sorgu dizgesinden `?bench=1` ve `?scale=0.7|0.85|1.0` değerlerini okur.
 * `qrcode-generator` bağımlılığını açılışta yüklememek için burada tanımlıdır.
 */
export function parseBenchmarkUrlParams(search = '') {
  const params = new URLSearchParams(search || '');
  const benchRaw = params.get('bench');
  const autoBench = benchRaw === '1' || benchRaw === 'true';

  const scaleRaw = params.get('scale');
  let framebufferScale = 0.85;
  let scaleExplicit = false;
  if (scaleRaw !== null && scaleRaw !== '') {
    const parsed = Number(scaleRaw);
    if (Number.isFinite(parsed)) {
      const clamped = Math.max(0.4, Math.min(1.25, parsed));
      framebufferScale = Math.round(clamped * 100) / 100;
      scaleExplicit = true;
    }
  }

  return { autoBench, framebufferScale, scaleExplicit };
}

export {
  TUNE_DEFAULTS,
  TUNE_BOUNDS,
  parseTuneParams,
  toXRHandOverrides,
  formatActiveTuneSummary,
  buildTuneUrl
} from './tuneConfig.js';
