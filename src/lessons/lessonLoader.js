/**
 * Aloft — Ders Verisi Lazy Yükleyici
 *
 * Katalog hafiftir; her dersin JSON içeriği yalnızca seçildiğinde ayrı chunk olarak yüklenir.
 */

import catalog from './catalog.json';

const LOADERS = {
  'ders-0': () => import('./data/ders-0.json'),
  'ders-1': () => import('./data/ders-1.json'),
  'ders-2': () => import('./data/ders-2.json'),
  'ders-3': () => import('./data/ders-3.json')
};

const cache = new Map();

export function getLessonCatalog() {
  return catalog.dersler || [];
}

export async function loadLesson(lessonId) {
  if (cache.has(lessonId)) return cache.get(lessonId);
  const loader = LOADERS[lessonId];
  if (!loader) {
    throw new Error(`Bilinmeyen ders id: ${lessonId}`);
  }
  const mod = await loader();
  const data = mod.default || mod;
  cache.set(lessonId, data);
  return data;
}
