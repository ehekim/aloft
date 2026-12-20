/**
 * Aloft — 11 İnteraktif Eğitim Widget'ı Kayıt Defteri
 */

import { mountAtomFlowWidget } from './atomFlowWidget.js';
import { mountWaterOhmWidget } from './waterOhmWidget.js';
import { mountSimpleCircuitWidget } from './simpleCircuitWidget.js';
import { mountComputerKitchenWidget } from './computerKitchenWidget.js';
import { mountSquareWaveWidget } from './squareWaveWidget.js';
import { mountMemoryGpioWidget } from './memoryGpioWidget.js';
import { mountVoltageRegulatorWidget } from './voltageRegulatorWidget.js';
import { mountUartTimingWidget } from './uartTimingWidget.js';
import { mountWirelessWaveWidget } from './wirelessWaveWidget.js';
import { mountSignalPathWidget } from './signalPathWidget.js';
import { mountMiniQuizWidget } from './miniQuizWidget.js';

export const LESSON_WIDGETS = {
  atomFlow: mountAtomFlowWidget,
  waterOhm: mountWaterOhmWidget,
  simpleCircuit: mountSimpleCircuitWidget,
  computerKitchen: mountComputerKitchenWidget,
  squareWave: mountSquareWaveWidget,
  memoryGpio: mountMemoryGpioWidget,
  voltageRegulator: mountVoltageRegulatorWidget,
  uartTiming: mountUartTimingWidget,
  wirelessWave: mountWirelessWaveWidget,
  signalPath: mountSignalPathWidget,
  miniQuiz: mountMiniQuizWidget
};
