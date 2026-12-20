/**
 * Aloft — Okul Ayar Modu (URL Parametreleri ve Varsayılanlar)
 *
 * Tüm parametreler opsiyoneldir. Boş, geçersiz veya aralık dışı değerler
 * yok sayılır ve bugünkü varsayılan davranış korunur.
 */

export const TUNE_DEFAULTS = {
  tune: false,
  ray: 'target', // 'target' (targetRaySpace) | 'tip' (işaret ucu)
  pinch: 'native', // 'native' (selectstart/end) | 'metric' (eklem mesafesi)
  pinchClose: 1.5, // cm (0.015 m)
  pinchOpen: 3.0, // cm (0.030 m)
  foveation: 1.0, // 0..1
  scale: 0.85, // 0.7..1.0 (oturum öncesi framebuffer scale)
  label: 1.0, // 0.8..1.5 (XR etiket boyut çarpanı)
  hover: 1.0, // 1.0..2.0 (XR hover açısal yarıçap çarpanı)
  cooldown: 0, // ms (0..2000, XR seçim bekleme)
  hz: null // null (cihaz varsayılanı) | 72 | 90 | 120
};

export const TUNE_BOUNDS = {
  ray: ['target', 'tip'],
  pinch: ['native', 'metric'],
  pinchClose: { min: 0.5, max: 4.0 },
  pinchOpen: { min: 1.0, max: 8.0 },
  foveation: { min: 0, max: 1 },
  scale: { min: 0.7, max: 1.0 },
  label: { min: 0.8, max: 1.5 },
  hover: { min: 1.0, max: 2.0 },
  cooldown: { min: 0, max: 2000 },
  hz: [72, 90, 120]
};

function round2(n) {
  return Math.round(n * 100) / 100;
}

function parseBoundedNumber(raw, { min, max }, integer = false) {
  if (raw === null || raw === '') return { ok: false, value: null };
  const trimmed = String(raw).trim();
  if (trimmed === '') return { ok: false, value: null };
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < min || num > max) {
    return { ok: false, value: null };
  }
  return { ok: true, value: integer ? Math.round(num) : round2(num) };
}

/**
 * URL sorgu dizgesinden okul ayar modu parametrelerini ayrıştırır.
 * Geçersiz / aralık dışı değerler sessizce yok sayılır ve `ignored` içinde raporlanır.
 */
export function parseTuneParams(
  search = typeof window !== 'undefined' ? window.location.search : ''
) {
  const values = {
    ray: TUNE_DEFAULTS.ray,
    pinch: TUNE_DEFAULTS.pinch,
    pinchClose: TUNE_DEFAULTS.pinchClose,
    pinchOpen: TUNE_DEFAULTS.pinchOpen,
    foveation: TUNE_DEFAULTS.foveation,
    scale: TUNE_DEFAULTS.scale,
    label: TUNE_DEFAULTS.label,
    hover: TUNE_DEFAULTS.hover,
    cooldown: TUNE_DEFAULTS.cooldown,
    hz: TUNE_DEFAULTS.hz
  };
  const activeOverrides = {};
  const ignored = [];
  let tuneEnabled = false;

  try {
    const params = new URLSearchParams(search || '');
    const tuneRaw = (params.get('tune') || '').trim().toLowerCase();
    tuneEnabled = tuneRaw === '1' || tuneRaw === 'true';

    // ray=target|tip
    if (params.has('ray')) {
      const raw = (params.get('ray') || '').trim().toLowerCase();
      if (TUNE_BOUNDS.ray.includes(raw)) {
        values.ray = raw;
        if (raw !== TUNE_DEFAULTS.ray) activeOverrides.ray = raw;
      } else if (raw !== '') {
        ignored.push({ key: 'ray', raw });
      }
    }

    // pinch=native|metric
    if (params.has('pinch')) {
      const raw = (params.get('pinch') || '').trim().toLowerCase();
      if (TUNE_BOUNDS.pinch.includes(raw)) {
        values.pinch = raw;
        if (raw !== TUNE_DEFAULTS.pinch) activeOverrides.pinch = raw;
      } else if (raw !== '') {
        ignored.push({ key: 'pinch', raw });
      }
    }

    // pinchClose / pinchOpen (cm)
    let hasClose = false;
    let hasOpen = false;
    let closeRaw = '';
    let openRaw = '';
    if (params.has('pinchClose')) {
      closeRaw = (params.get('pinchClose') || '').trim();
      const res = parseBoundedNumber(closeRaw, TUNE_BOUNDS.pinchClose, false);
      if (res.ok) {
        values.pinchClose = res.value;
        hasClose = true;
      } else if (closeRaw !== '') {
        ignored.push({ key: 'pinchClose', raw: closeRaw });
      }
    }
    if (params.has('pinchOpen')) {
      openRaw = (params.get('pinchOpen') || '').trim();
      const res = parseBoundedNumber(openRaw, TUNE_BOUNDS.pinchOpen, false);
      if (res.ok) {
        values.pinchOpen = res.value;
        hasOpen = true;
      } else if (openRaw !== '') {
        ignored.push({ key: 'pinchOpen', raw: openRaw });
      }
    }

    // Histerezis tutarlılığı: pinchOpen > pinchClose
    if (values.pinchOpen <= values.pinchClose) {
      if (hasClose && hasOpen) {
        ignored.push({ key: 'pinchClose', raw: closeRaw });
        ignored.push({ key: 'pinchOpen', raw: openRaw });
        values.pinchClose = TUNE_DEFAULTS.pinchClose;
        values.pinchOpen = TUNE_DEFAULTS.pinchOpen;
        hasClose = false;
        hasOpen = false;
      } else if (hasClose) {
        ignored.push({ key: 'pinchClose', raw: closeRaw });
        values.pinchClose = TUNE_DEFAULTS.pinchClose;
        hasClose = false;
      } else if (hasOpen) {
        ignored.push({ key: 'pinchOpen', raw: openRaw });
        values.pinchOpen = TUNE_DEFAULTS.pinchOpen;
        hasOpen = false;
      }
    }
    if (hasClose && values.pinchClose !== TUNE_DEFAULTS.pinchClose) {
      activeOverrides.pinchClose = values.pinchClose;
    }
    if (hasOpen && values.pinchOpen !== TUNE_DEFAULTS.pinchOpen) {
      activeOverrides.pinchOpen = values.pinchOpen;
    }

    // Sayısal parametreler
    for (const [key, integer] of [
      ['foveation', false],
      ['scale', false],
      ['label', false],
      ['hover', false],
      ['cooldown', true]
    ]) {
      if (!params.has(key)) continue;
      const raw = (params.get(key) || '').trim();
      const res = parseBoundedNumber(raw, TUNE_BOUNDS[key], integer);
      if (res.ok) {
        values[key] = res.value;
        if (res.value !== TUNE_DEFAULTS[key]) activeOverrides[key] = res.value;
      } else if (raw !== '') {
        ignored.push({ key, raw });
      }
    }

    // hz=72|90|120
    if (params.has('hz')) {
      const raw = (params.get('hz') || '').trim();
      const num = Number(raw);
      if (raw !== '' && Number.isFinite(num) && TUNE_BOUNDS.hz.includes(num)) {
        values.hz = num;
        activeOverrides.hz = num;
      } else if (raw !== '') {
        ignored.push({ key: 'hz', raw });
      }
    }
  } catch {
    // Varsayılanlara düş
  }

  return {
    tuneEnabled,
    values,
    activeOverrides,
    ignored,
    hasAnyOverride: Object.keys(activeOverrides).length > 0
  };
}

/**
 * `tuneConfig` değerlerini `XRHandInput` config alanlarına dönüştürür.
 */
export function toXRHandOverrides(values = TUNE_DEFAULTS) {
  return {
    rayMode: values.ray === 'tip' ? 'index' : 'targetRay',
    selectionMode: values.pinch === 'metric' ? 'joint' : 'native',
    pinchCloseMeters: Number(values.pinchClose ?? TUNE_DEFAULTS.pinchClose) / 100,
    pinchOpenMeters: Number(values.pinchOpen ?? TUNE_DEFAULTS.pinchOpen) / 100,
    selectCooldownMs: Math.max(0, Math.round(Number(values.cooldown ?? TUNE_DEFAULTS.cooldown)))
  };
}

/**
 * Değiştirilmiş parametreleri tek satırlık kısa Türkçe/teknik özete çevirir.
 */
export function formatActiveTuneSummary(values = TUNE_DEFAULTS, activeOverrides = null) {
  const src = activeOverrides || {};
  const parts = [];
  const has = (k) =>
    activeOverrides ? Object.prototype.hasOwnProperty.call(src, k) : values[k] !== TUNE_DEFAULTS[k];

  if (has('ray')) parts.push(`ray=${values.ray}`);
  if (has('pinch')) parts.push(`pinch=${values.pinch}`);
  if (has('pinchClose') || has('pinchOpen')) {
    parts.push(`cm=${values.pinchClose}/${values.pinchOpen}`);
  }
  if (has('foveation')) parts.push(`fov=${values.foveation}`);
  if (has('scale')) parts.push(`scale=${values.scale}`);
  if (has('label')) parts.push(`label=${values.label}`);
  if (has('hover')) parts.push(`hover=${values.hover}`);
  if (has('cooldown')) parts.push(`cd=${values.cooldown}ms`);
  if (has('hz') && values.hz !== null) parts.push(`hz=${values.hz}`);

  return parts.length > 0 ? parts.join(' · ') : 'Varsayılanlar';
}

/**
 * Mevcut ayarlarla paylaşılabilecek kısa `?tune=1&...` URL'sini üretir.
 * QR kodunun kolay taranması için yalnızca varsayılandan farklı parametreler eklenir.
 */
export function buildTuneUrl(
  values = TUNE_DEFAULTS,
  baseHref = typeof window !== 'undefined' ? window.location.href : ''
) {
  const params = new URLSearchParams();
  params.set('tune', '1');

  for (const key of [
    'ray',
    'pinch',
    'pinchClose',
    'pinchOpen',
    'foveation',
    'scale',
    'label',
    'hover',
    'cooldown',
    'hz'
  ]) {
    const val = values[key];
    if (val === undefined || val === null) continue;
    if (val !== TUNE_DEFAULTS[key]) {
      params.set(key, String(val));
    }
  }

  if (!baseHref) {
    return `?${params.toString()}`;
  }
  const url = new URL(baseHref);
  url.hash = '';
  url.search = params.toString();
  return url.toString();
}
