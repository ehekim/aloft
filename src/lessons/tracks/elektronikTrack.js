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
import { mountInductorSpikeWidget } from '../widgets/temel/inductorSpikeWidget.js';
import { mountTransistorSwitchWidget } from '../widgets/elektronik/transistorSwitchWidget.js';
import { mountWiringDiagramWidget } from '../widgets/elektronik/wiringDiagramWidget.js';
import { mountLinearVsBuckWidget } from '../widgets/elektronik/linearVsBuckWidget.js';
import { mountAdcQuantWidget } from '../widgets/elektronik/adcQuantWidget.js';
import { mountSensorDividerWidget } from '../widgets/elektronik/sensorDividerWidget.js';
import { mountUltrasonicTimingWidget } from '../widgets/elektronik/ultrasonicTimingWidget.js';
import { mountNoiseAverageWidget } from '../widgets/elektronik/noiseAverageWidget.js';
import { mountHBridgeWidget } from '../widgets/elektronik/hBridgeWidget.js';
import { mountPwmDutyWidget } from '../widgets/elektronik/pwmDutyWidget.js';
import { mountServoPulseWidget } from '../widgets/elektronik/servoPulseWidget.js';
import { ELEKTRONIK_VISUALS } from '../visuals/elektronikVisuals.js';
import { ELEKTRONIK_VISUALS_3D } from '../visuals3d/elektronik3d.js';
import { mergeVisualEntries } from '../visuals/registry.js';

const LOADERS = {
  'el-1': () => import('../data/el-1.json'),
  'el-2': () => import('../data/el-2.json'),
  'el-3': () => import('../data/el-3.json'),
  'el-4': () => import('../data/el-4.json'),
  'el-5': () => import('../data/el-5.json'),
  'el-6': () => import('../data/el-6.json'),
  'ders-0': () => import('../data/ders-0.json'),
  'ders-1': () => import('../data/ders-1.json'),
  'ders-2': () => import('../data/ders-2.json'),
  'ders-3': () => import('../data/ders-3.json')
};

export const TRACK_ID = 'elektronik';
export const visuals = mergeVisualEntries(ELEKTRONIK_VISUALS, ELEKTRONIK_VISUALS_3D);
export const widgets = {
  ...LESSON_WIDGETS,
  calcPractice: mountCalcPracticeWidget,
  resistorColor: mountResistorColorWidget,
  rcCurve: mountRcCurveWidget,
  passiveTolerance: mountPassiveToleranceWidget,
  diodeIv: mountDiodeIvWidget,
  inductorSpike: mountInductorSpikeWidget,
  transistorSwitch: mountTransistorSwitchWidget,
  wiringDiagram: mountWiringDiagramWidget,
  linearVsBuck: mountLinearVsBuckWidget,
  adcQuant: mountAdcQuantWidget,
  sensorDivider: mountSensorDividerWidget,
  ultrasonicTiming: mountUltrasonicTimingWidget,
  noiseAverage: mountNoiseAverageWidget,
  hBridge: mountHBridgeWidget,
  pwmDuty: mountPwmDutyWidget,
  servoPulse: mountServoPulseWidget
};

export async function loadLesson(lessonId) {
  const loader = LOADERS[lessonId];
  if (!loader) {
    throw new Error(`Elektronik yolunda bilinmeyen ders: ${lessonId}`);
  }
  const mod = await loader();
  return mod.default || mod;
}
