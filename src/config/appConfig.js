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
