/**
 * Aloft — Ses sistemi yapılandırması ve malzeme profilleri.
 *
 * Tüm eşikler, filtre aralıkları, reverb/ducking parametreleri ve efekt ayarları
 * tek yerde toplanır. localStorage üzerinde güvenli (try/catch) saklanır.
 */

export const STORAGE_KEY = 'aloft.soundConfig.v1';
export const LEGACY_STORAGE_KEY = 'anatome.soundConfig.v1';

export const ATTRIBUTION_TEXT =
  '1h-002 | Lo-Fi Space Ambient — Forgotten Dawn — https://forgottendawn-main.bandcamp.com — CC BY 4.0 — Değişiklik: yeniden kodlandı (sıkıştırıldı, Ogg Opus ~48 kbps)';

/**
 * parts.json'a dokunmadan parça id -> malzeme profili eşlemesi.
 */
export const PART_MATERIAL_MAP = {
  esp32_devkit: 'pcb',
  pcb_board: 'pcb',
  main_module: 'shield_can',
  shield_can: 'shield_can',
  esp32_soc: 'pcb',
  flash_chip: 'plastik',
  crystal_40mhz: 'metal_pin',
  pcb_antenna: 'pcb',
  usb_uart: 'plastik',
  voltage_regulator: 'plastik',
  usb_port: 'usb_shell',
  usb_shell: 'usb_shell',
  usb_tongue: 'plastik',
  boot_button: 'buton',
  en_button: 'buton',
  status_led: 'led',
  pwr_led: 'led',
  gpio2_led: 'led',
  passive_smd: 'plastik',
  pin_header_left: 'metal_pin',
  pin_header_right: 'metal_pin'
};

/**
 * Parça boyutuna göre gövde perdesi çarpanı (büyük parça = daha tok/pes).
 */
export const PART_SIZE_PITCH = {
  esp32_devkit: 0.78,
  pcb_board: 0.75,
  main_module: 0.85,
  shield_can: 0.88,
  esp32_soc: 1.05,
  flash_chip: 1.15,
  crystal_40mhz: 1.25,
  pcb_antenna: 1.08,
  usb_uart: 1.12,
  voltage_regulator: 1.18,
  usb_port: 0.92,
  usb_shell: 0.95,
  usb_tongue: 1.22,
  boot_button: 1.28,
  en_button: 1.28,
  status_led: 1.38,
  pwr_led: 1.42,
  gpio2_led: 1.44,
  passive_smd: 1.32,
  pin_header_left: 1.0,
  pin_header_right: 1.0
};

/**
 * 3 katmanlı sentez için malzeme akustik profilleri:
 *  - transientFreq / transientQ / transientDur / transientGain: katman 1 ("tik")
 *  - bodyFreq / bodyEndFreq / bodyDur / bodyGain / bodyType: katman 2 ("tok")
 *  - ringFreqs / ringDur / ringGain: katman 3 (harmonik olmayan metal kısmi tonları)
 *  - doubleTransient: butonlar için tact-switch çift transient tıkı
 */
export const MATERIAL_PROFILES = {
  metal_pin: {
    transientFreq: 4800,
    transientQ: 3.4,
    transientDur: 0.0022,
    transientGain: 0.85,
    bodyFreq: 310,
    bodyEndFreq: 185,
    bodyDur: 0.032,
    bodyGain: 0.25,
    bodyType: 'sine',
    ringFreqs: [2480, 3910, 5630],
    ringDur: 0.045,
    ringGain: 0.22,
    doubleTransient: false
  },
  pcb: {
    transientFreq: 1650,
    transientQ: 1.4,
    transientDur: 0.0028,
    transientGain: 0.6,
    bodyFreq: 138,
    bodyEndFreq: 86,
    bodyDur: 0.068,
    bodyGain: 0.62,
    bodyType: 'triangle',
    ringFreqs: [720, 1185],
    ringDur: 0.022,
    ringGain: 0.04,
    doubleTransient: false
  },
  usb_shell: {
    transientFreq: 3600,
    transientQ: 2.6,
    transientDur: 0.0026,
    transientGain: 0.82,
    bodyFreq: 245,
    bodyEndFreq: 140,
    bodyDur: 0.052,
    bodyGain: 0.45,
    bodyType: 'sine',
    ringFreqs: [1480, 2390, 3670],
    ringDur: 0.085,
    ringGain: 0.26,
    doubleTransient: false
  },
  shield_can: {
    transientFreq: 2900,
    transientQ: 2.2,
    transientDur: 0.0024,
    transientGain: 0.72,
    bodyFreq: 215,
    bodyEndFreq: 145,
    bodyDur: 0.072,
    bodyGain: 0.56,
    bodyType: 'sine',
    ringFreqs: [985, 1690, 2610],
    ringDur: 0.11,
    ringGain: 0.3,
    doubleTransient: false
  },
  plastik: {
    transientFreq: 2300,
    transientQ: 1.8,
    transientDur: 0.002,
    transientGain: 0.58,
    bodyFreq: 185,
    bodyEndFreq: 112,
    bodyDur: 0.044,
    bodyGain: 0.42,
    bodyType: 'triangle',
    ringFreqs: [1340, 2110],
    ringDur: 0.02,
    ringGain: 0.05,
    doubleTransient: false
  },
  buton: {
    transientFreq: 4200,
    transientQ: 2.8,
    transientDur: 0.0018,
    transientGain: 0.9,
    bodyFreq: 290,
    bodyEndFreq: 165,
    bodyDur: 0.028,
    bodyGain: 0.36,
    bodyType: 'triangle',
    ringFreqs: [2150, 3420],
    ringDur: 0.028,
    ringGain: 0.14,
    doubleTransient: true,
    doubleGapSec: 0.019
  },
  led: {
    transientFreq: 5600,
    transientQ: 3.8,
    transientDur: 0.0015,
    transientGain: 0.65,
    bodyFreq: 420,
    bodyEndFreq: 260,
    bodyDur: 0.026,
    bodyGain: 0.18,
    bodyType: 'sine',
    ringFreqs: [3180, 4910, 6720],
    ringDur: 0.055,
    ringGain: 0.24,
    doubleTransient: false
  },
  kaucuk: {
    transientFreq: 780,
    transientQ: 1.1,
    transientDur: 0.0032,
    transientGain: 0.38,
    bodyFreq: 105,
    bodyEndFreq: 68,
    bodyDur: 0.058,
    bodyGain: 0.56,
    bodyType: 'sine',
    ringFreqs: [410],
    ringDur: 0.015,
    ringGain: 0.02,
    doubleTransient: false
  }
};

/**
 * Dinamik yüklenen cihazların ses malzeme ve perde eşlemelerini kaydeder.
 * @param {Record<string, { profil: string, perde?: number }>} entries
 */
export function registerDeviceSoundMaterials(entries = {}) {
  for (const [partId, cfg] of Object.entries(entries || {})) {
    if (!cfg || !cfg.profil || !MATERIAL_PROFILES[cfg.profil]) continue;
    PART_MATERIAL_MAP[partId] = cfg.profil;
    if (Number.isFinite(cfg.perde) && cfg.perde > 0) {
      PART_SIZE_PITCH[partId] = cfg.perde;
    }
  }
}

export const EFFECT_META = {
  hover: { label: 'Hover Detent' },
  select: { label: 'Seç / Alt Seviye' },
  back: { label: 'Geri' },
  explodeUnlock: { label: 'Patlatma Kilit Açma + Hava' },
  partDetach: { label: 'Parça Ayrılma' },
  pinRake: { label: 'Pin Tarak (Rake)' },
  partSnap: { label: 'Parça Oturma (Snap)' },
  zoomTick: { label: 'Zoom Dişli Tık' },
  grab: { label: 'Tutma / Bırakma' },
  holdTick: { label: 'Jest Dolum Çıtırtısı' },
  uiClick: { label: 'Arayüz Tık' }
};

export const DEFAULT_SOUND_CONFIG = {
  muted: false,
  masterGain: 0.85,
  musicGain: 0.25,
  sfxGain: 0.82,
  maxConcurrentVoices: 6,
  pitchJitter: 0.03,
  music: {
    url: './audio/ambient.ogg',
    randomStart: true,
    fadeInSec: 4.0,
    fadeOutSec: 0.45,
    collapsedCutoffHz: 1800,
    explodedCutoffHz: 12000,
    collapsedReverbSend: 0.14,
    explodedReverbSend: 0.42,
    transitionSec: 1.7,
    zoomCutoffOffsetHz: 1200,
    zoomReverbOffset: 0.08
  },
  reverb: {
    decaySec: 4.0,
    dampingHz: 3200,
    returnGain: 0.55,
    sfxSend: 0.2
  },
  ducking: {
    amountDb: 2.5,
    attackSec: 0.15,
    releaseSec: 0.6
  },
  effects: {
    hover: { gain: 0.14, pitch: 1.0, decay: 0.7, brightness: 1.05 },
    select: { gain: 0.34, pitch: 1.0, decay: 1.0, brightness: 1.0 },
    back: { gain: 0.24, pitch: 0.92, decay: 0.85, brightness: 0.92 },
    explodeUnlock: { gain: 0.36, pitch: 1.0, decay: 1.0, brightness: 1.0 },
    partDetach: { gain: 0.28, pitch: 1.0, decay: 0.95, brightness: 1.0 },
    pinRake: { gain: 0.24, pitch: 1.08, decay: 0.85, brightness: 1.12 },
    partSnap: { gain: 0.34, pitch: 0.96, decay: 1.0, brightness: 0.9 },
    zoomTick: { gain: 0.16, pitch: 1.05, decay: 0.65, brightness: 1.05 },
    grab: { gain: 0.24, pitch: 0.98, decay: 0.85, brightness: 0.95 },
    holdTick: { gain: 0.15, pitch: 1.0, decay: 0.6, brightness: 1.0 },
    uiClick: { gain: 0.24, pitch: 1.02, decay: 0.75, brightness: 1.0 }
  }
};

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function deepClone(obj) {
  if (Array.isArray(obj)) return obj.map(deepClone);
  if (isPlainObject(obj)) {
    const out = {};
    for (const key of Object.keys(obj)) {
      out[key] = deepClone(obj[key]);
    }
    return out;
  }
  return obj;
}

function deepMerge(target, source) {
  if (!isPlainObject(source)) return target;
  for (const key of Object.keys(source)) {
    const sVal = source[key];
    if (isPlainObject(target[key]) && isPlainObject(sVal)) {
      deepMerge(target[key], sVal);
    } else if (typeof target[key] === typeof sVal) {
      if (typeof sVal === 'number' && !Number.isFinite(sVal)) continue;
      target[key] = sVal;
    }
  }
  return target;
}

export function createDefaultSoundConfig() {
  return deepClone(DEFAULT_SOUND_CONFIG);
}

export function loadSoundConfig() {
  const cfg = createDefaultSoundConfig();
  try {
    if (typeof localStorage !== 'undefined') {
      let raw = localStorage.getItem(STORAGE_KEY);
      let migratedFromLegacy = false;
      if (!raw) {
        raw = localStorage.getItem(LEGACY_STORAGE_KEY);
        migratedFromLegacy = Boolean(raw);
      }
      if (raw) {
        const parsed = JSON.parse(raw);
        deepMerge(cfg, parsed);
        if (cfg.music?.url === '/audio/ambient.ogg') {
          cfg.music.url = './audio/ambient.ogg';
        }
        if (migratedFromLegacy) {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
          localStorage.removeItem(LEGACY_STORAGE_KEY);
        }
      }
    }
  } catch {
    // localStorage erişilemiyor veya bozuk JSON; varsayılanlar kullanılır.
  }
  return cfg;
}

export function saveSoundConfig(config) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function resetSoundConfig() {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    }
  } catch {
    // Yok say
  }
  return createDefaultSoundConfig();
}
