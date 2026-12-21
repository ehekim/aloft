/**
 * Aloft — Elektronik Yolu Lazy Paketi (M1–M7)
 *
 * Elektronik modülleri, mevcut Mikrodenetleyici (ESP32) serisi (ders-0..3)
 * ve ilgili widget'lar yalnızca bu yol açıldığında yüklenir.
 */

import { LESSON_WIDGETS } from '../widgets/index.js';
import { mountCalcPracticeWidget } from '../widgets/temel/calcPracticeWidget.js';
import { mountResistorColorWidget } from '../widgets/temel/resistorColorWidget.js';
import { mountRcCurveWidget } from '../widgets/temel/rcCurveWidget.js';
import { mountPassiveToleranceWidget } from '../widgets/elektronik/passiveToleranceWidget.js';
import { mountDiodeIvWidget } from '../widgets/elektronik/diodeIvWidget.js';

const LOADERS = {
  'el-1': () => import('../data/el-1.json'),
  'el-2': () => import('../data/el-2.json'),
  'ders-0': () => import('../data/ders-0.json'),
  'ders-1': () => import('../data/ders-1.json'),
  'ders-2': () => import('../data/ders-2.json'),
  'ders-3': () => import('../data/ders-3.json')
};

export const TRACK_ID = 'elektronik';
export const widgets = {
  ...LESSON_WIDGETS,
  calcPractice: mountCalcPracticeWidget,
  resistorColor: mountResistorColorWidget,
  rcCurve: mountRcCurveWidget,
  passiveTolerance: mountPassiveToleranceWidget,
  diodeIv: mountDiodeIvWidget
};

export async function loadLesson(lessonId) {
  const loader = LOADERS[lessonId];
  if (!loader) {
    throw new Error(`Elektronik yolunda bilinmeyen ders: ${lessonId}`);
  }
  const mod = await loader();
  return mod.default || mod;
}
