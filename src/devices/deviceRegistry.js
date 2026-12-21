/**
 * Aloft — Cihaz Kataloğu, URL Parametre Ayrıştırıcı ve Lazy Yükleyici
 *
 * Her cihaz paketi yalnızca seçildiğinde ayrı dinamik chunk olarak yüklenir.
 */

export const DEFAULT_DEVICE_ID = 'esp32';

export const DEVICE_CATALOG = Object.freeze([
  {
    id: 'esp32',
    ad: 'ESP32 DevKit',
    kisaAd: 'ESP32',
    altBaslik: 'Mikrodenetleyici geliştirme kartı (temsili)'
  },
  {
    id: 'rc-car',
    ad: 'RC Araba',
    kisaAd: 'RC Araba',
    altBaslik: 'İki motorlu tank tipi, alıcılı (temsili)'
  },
  {
    id: 'rc-remote',
    ad: 'RC Kumanda',
    kisaAd: 'Kumanda',
    altBaslik: 'Çift joystick ve 2.4 GHz verici (temsili)'
  },
  {
    id: 'car-remote',
    ad: 'Araba + Kumanda',
    kisaAd: 'Araba + Kumanda',
    altBaslik: 'Eşleştirilmiş görünüm ve radyo yolu (temsili)'
  },
  {
    id: 'robot',
    ad: 'Engelden Kaçan Robot',
    kisaAd: 'Robot',
    altBaslik: 'Ultrasonik sensörlü, ESP32 beyinli (temsili)'
  }
]);

const VALID_IDS = new Set(DEVICE_CATALOG.map((d) => d.id));

const LOADERS = {
  esp32: () => import('./esp32/index.js'),
  'rc-car': () => import('./rc-car/index.js'),
  'rc-remote': () => import('./rc-remote/index.js'),
  'car-remote': () => import('./car-remote/index.js'),
  robot: () => import('./robot/index.js')
};

export function parseDeviceParam(search = '') {
  try {
    const params = new URLSearchParams(search || '');
    const raw = (params.get('device') || '').trim().toLowerCase();
    return Object.prototype.hasOwnProperty.call(LOADERS, raw) && VALID_IDS.has(raw)
      ? raw
      : DEFAULT_DEVICE_ID;
  } catch {
    return DEFAULT_DEVICE_ID;
  }
}

export function getDeviceCatalogEntry(deviceId) {
  return DEVICE_CATALOG.find((d) => d.id === deviceId) || DEVICE_CATALOG[0];
}

export async function loadDevicePackage(deviceId) {
  const safeId = VALID_IDS.has(deviceId) ? deviceId : DEFAULT_DEVICE_ID;
  const loader = LOADERS[safeId];
  if (!loader) {
    throw new Error(`Bilinmeyen cihaz id: ${safeId}`);
  }
  const mod = await loader();
  return mod.default || mod;
}
