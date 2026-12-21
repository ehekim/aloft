/**
 * Aloft — Temel Elektrik Yolu Widget Kayıt Defteri (11 yeni + calcPractice + paylaşılanlar)
 */

import { mountAtomFlowWidget } from '../atomFlowWidget.js';
import { mountWaterOhmWidget } from '../waterOhmWidget.js';
import { mountSimpleCircuitWidget } from '../simpleCircuitWidget.js';
import { mountMiniQuizWidget } from '../miniQuizWidget.js';
import { mountCalcPracticeWidget } from './calcPracticeWidget.js';
import { mountSiPrefixWidget } from './siPrefixWidget.js';
import { mountMultimeterFaultWidget } from './multimeterFaultWidget.js';
import { mountResistorColorWidget } from './resistorColorWidget.js';
import { mountPowerHeatWidget } from './powerHeatWidget.js';
import { mountKclKvlWidget } from './kclKvlWidget.js';
import { mountLoadedDividerWidget } from './loadedDividerWidget.js';
import { mountBatteryInternalRWidget } from './batteryInternalRWidget.js';
import { mountRcCurveWidget } from './rcCurveWidget.js';
import { mountInductorSpikeWidget } from './inductorSpikeWidget.js';
import { mountAcSineWidget } from './acSineWidget.js';
import { mountRcFilterWidget } from './rcFilterWidget.js';

export const TEMEL_WIDGETS = {
  atomFlow: mountAtomFlowWidget,
  waterOhm: mountWaterOhmWidget,
  simpleCircuit: mountSimpleCircuitWidget,
  miniQuiz: mountMiniQuizWidget,
  calcPractice: mountCalcPracticeWidget,
  siPrefix: mountSiPrefixWidget,
  multimeterFault: mountMultimeterFaultWidget,
  resistorColor: mountResistorColorWidget,
  powerHeat: mountPowerHeatWidget,
  kclKvl: mountKclKvlWidget,
  loadedDivider: mountLoadedDividerWidget,
  batteryInternalR: mountBatteryInternalRWidget,
  rcCurve: mountRcCurveWidget,
  inductorSpike: mountInductorSpikeWidget,
  acSine: mountAcSineWidget,
  rcFilter: mountRcFilterWidget
};
