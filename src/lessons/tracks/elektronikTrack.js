/**
 * Aloft — Elektronik Yolu Lazy Paketi (Mikrodenetleyici / ESP32)
 *
 * Mevcut ders-0..ders-3 JSON dosyaları ve widget'ları yalnızca bu yol açıldığında yüklenir.
 */

import { LESSON_WIDGETS } from '../widgets/index.js';

const LOADERS = {
  'ders-0': () => import('../data/ders-0.json'),
  'ders-1': () => import('../data/ders-1.json'),
  'ders-2': () => import('../data/ders-2.json'),
  'ders-3': () => import('../data/ders-3.json')
};

export const TRACK_ID = 'elektronik';
export const widgets = LESSON_WIDGETS;

export async function loadLesson(lessonId) {
  const loader = LOADERS[lessonId];
  if (!loader) {
    throw new Error(`Elektronik yolunda bilinmeyen ders: ${lessonId}`);
  }
  const mod = await loader();
  return mod.default || mod;
}
