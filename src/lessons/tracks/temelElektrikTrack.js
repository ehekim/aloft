/**
 * Aloft — Temel Elektrik Yolu Lazy Paketi (E1–E5)
 *
 * Tüm E1–E5 JSON içerikleri ve 11 yeni widget (+ calcPractice) yalnızca bu yol açıldığında yüklenir.
 */

import { TEMEL_WIDGETS } from '../widgets/temel/index.js';
import { TEMEL_VISUALS } from '../visuals/temelVisuals.js';
import { TEMEL_VISUALS_3D } from '../visuals3d/temel3d.js';
import { mergeVisualEntries } from '../visuals/registry.js';

const LOADERS = {
  e1: () => import('../data/temel-e1.json'),
  e2: () => import('../data/temel-e2.json'),
  e3: () => import('../data/temel-e3.json'),
  e4: () => import('../data/temel-e4.json'),
  e5: () => import('../data/temel-e5.json')
};

export const TRACK_ID = 'temel-elektrik';
export const widgets = TEMEL_WIDGETS;
export const visuals = mergeVisualEntries(TEMEL_VISUALS, TEMEL_VISUALS_3D);

export async function loadLesson(lessonId) {
  const loader = LOADERS[lessonId];
  if (!loader) {
    throw new Error(`Temel Elektrik yolunda bilinmeyen ders: ${lessonId}`);
  }
  const mod = await loader();
  return mod.default || mod;
}
