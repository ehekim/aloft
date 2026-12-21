/**
 * Aloft — Elektronik Yolu (M1–M6) ve ESP32 (Ders 0–3) Konuya Özel SVG Görselleri
 *
 * Her görsel:
 *  (a) Nesneyi veya iç kesiti çizer
 *  (b) Fiziksel çalışma mekanizmasını tek ortak rAF döngüsünde canlandırır
 *  (c) Kullanıcı kontrolüyle mevcut saf hesap fonksiyonlarını canlı günceller
 *
 * Tüm basitleştirilmiş modeller "Temsili" olarak etiketlenir; kaynaksız sayı gösterilmez.
 */

import { computeOhm } from '../widgets/waterOhmWidget.js';
import { computeToleranceBand } from '../widgets/elektronik/passiveToleranceWidget.js';
import { computeLedResistor, computeDiodeIvPoint } from '../widgets/elektronik/diodeIvWidget.js';
import { computeBjtSwitch } from '../widgets/elektronik/transistorSwitchWidget.js';
import { compareLinearVsBuck } from '../widgets/elektronik/linearVsBuckWidget.js';
import { computeLinearRegulator } from '../widgets/voltageRegulatorWidget.js';
import { computeAdcQuantization } from '../widgets/elektronik/adcQuantWidget.js';
import { computeSensorDividerCurve } from '../widgets/elektronik/sensorDividerWidget.js';
import { computeUltrasonicDistance } from '../widgets/elektronik/ultrasonicTimingWidget.js';
import { computeMovingAverage } from '../widgets/elektronik/noiseAverageWidget.js';
import { computePwmAverage } from '../widgets/elektronik/pwmDutyWidget.js';
import { evaluateHBridgeState } from '../widgets/elektronik/hBridgeWidget.js';
import { computeServoAngle } from '../widgets/elektronik/servoPulseWidget.js';
import { computeInductorSpike } from '../widgets/temel/inductorSpikeWidget.js';
import { encodeUartFrame } from '../widgets/uartTimingWidget.js';
import {
  VIS_PALETTE as P,
  svgEl,
  svgText,
  createSvgStage,
  drawReadout,
  drawBattery,
  drawResistor,
  drawCapacitor,
  drawInductor,
  drawDiode,
  drawLed,
  drawGround,
  drawSwitch,
  drawWirePath,
  drawHeatGlow,
  createDotRunner,
  makeSlider,
  makeToggle,
  makeSegmented
} from './primitives.js';

/* =========================== M1: PASİF ELEMANLAR =========================== */

function el1PassiveCutaways({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Direnç, kapasitör ve bobin iç kesitleri');
  let kind = 'resistor';

  const groupR = svgEl('g', {}, svg);
  svgEl('rect', { x: 140, y: 108, width: 360, height: 112, rx: 18, fill: P.amberSoft, stroke: P.amber, 'stroke-width': 2.2 }, groupR);
  svgEl('rect', { x: 190, y: 132, width: 260, height: 64, rx: 8, fill: '#E4D4B7', stroke: P.ink, 'stroke-width': 1.5 }, groupR);
  drawWirePath(groupR, 'M 190 150 L 230 150 L 230 182 L 280 182 L 280 146 L 340 146 L 340 182 L 400 182 L 400 150 L 450 150', P.ink, 3);
  svgText(groupR, 320, 94, 'Direnç kesiti: seramik gövde + film/helis iz (temsili)', { size: 12, anchor: 'middle', weight: 600 });
  const rDots = createDotRunner(groupR, [[80, 164], [560, 164]], 8, P.slate, 4);

  const groupC = svgEl('g', {}, svg);
  svgEl('rect', { x: 170, y: 88, width: 300, height: 148, rx: 12, fill: P.paper, stroke: P.slate, 'stroke-width': 2 }, groupC);
  svgEl('rect', { x: 205, y: 104, width: 22, height: 116, rx: 4, fill: P.slate }, groupC);
  svgEl('rect', { x: 413, y: 104, width: 22, height: 116, rx: 4, fill: P.metal }, groupC);
  svgEl('rect', { x: 230, y: 106, width: 180, height: 112, rx: 4, fill: P.amberSoft, opacity: 0.65 }, groupC);
  const cLines = [0, 1, 2, 3].map((i) =>
    svgEl('line', { x1: 236, y1: 122 + i * 26, x2: 404, y2: 122 + i * 26, stroke: P.amber, 'stroke-width': 2, 'stroke-dasharray': '6 4' }, groupC)
  );
  svgText(groupC, 320, 76, 'Kapasitör kesiti: iki plaka + dielektrik katman', { size: 12, anchor: 'middle', weight: 600 });

  const groupL = svgEl('g', {}, svg);
  svgEl('rect', { x: 175, y: 128, width: 290, height: 72, rx: 10, fill: P.stone, stroke: P.ink, 'stroke-width': 1.8 }, groupL);
  for (let i = 0; i < 6; i++) {
    svgEl('ellipse', { cx: 215 + i * 42, cy: 164, rx: 12, ry: 44, fill: 'none', stroke: P.amber, 'stroke-width': 4 }, groupL);
  }
  const lFlux = [0, 1].map((i) =>
    svgEl('ellipse', { cx: 320, cy: 164, rx: 175 + i * 26, ry: 60 + i * 16, fill: 'none', stroke: P.slate, 'stroke-width': 1.6, 'stroke-dasharray': '5 4' }, groupL)
  );
  svgText(groupL, 320, 82, 'Bobin kesiti: çekirdek + bakır sarım + manyetik akı', { size: 12, anchor: 'middle', weight: 600 });

  const ro = drawReadout(svg, 60, 274, 520, 56, 'Temel görev', '', P.slate);
  const sync = () => {
    groupR.setAttribute('opacity', kind === 'resistor' ? '1' : '0');
    groupC.setAttribute('opacity', kind === 'cap' ? '1' : '0');
    groupL.setAttribute('opacity', kind === 'ind' ? '1' : '0');
    ro.valueEl.textContent =
      kind === 'resistor'
        ? 'Direnç: akımı sınırlar, enerjiyi ısıya çevirir.'
        : kind === 'cap'
          ? 'Kapasitör: elektrik alanında yük depolar, gerilimi yumuşatır.'
          : 'Bobin: manyetik alanda enerji depolar, hızlı akım değişimine direnir.';
  };

  makeSegmented(controlsEl, {
    options: [
      { label: 'Direnç kesiti', value: 'resistor' },
      { label: 'Kapasitör kesiti', value: 'cap' },
      { label: 'Bobin kesiti', value: 'ind' }
    ],
    value: kind,
    onChange: (v) => { kind = v; sync(); requestRedraw(); }
  });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      rDots.update(t * 0.35, kind === 'resistor');
      cLines.forEach((l, i) => l.setAttribute('opacity', kind === 'cap' ? (0.35 + 0.55 * Math.abs(Math.sin(t * 1.4 + i * 0.2))).toFixed(2) : '0'));
      lFlux.forEach((f, i) => f.setAttribute('opacity', kind === 'ind' ? (0.28 + 0.5 * Math.abs(Math.sin(t * 1.8 + i))).toFixed(2) : '0'));
    }
  };
}

function el1CapDecoupling({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Elektrolitik polarite ve dekuplaj kapasitörü');
  let capType = 'ceramic';
  let reversed = false;

  svgEl('rect', { x: 90, y: 92, width: 170, height: 120, rx: 14, fill: P.paper, stroke: P.ink, 'stroke-width': 2 }, svg);
  const capShape = svgEl('circle', { cx: 175, cy: 152, r: 48, fill: P.amberSoft, stroke: P.amber, 'stroke-width': 2.5 }, svg);
  const polText = svgText(svg, 175, 156, 'Kutupsuz', { size: 11, anchor: 'middle', weight: 600 });
  const heat = drawHeatGlow(svg, 175, 152, 64, 54);

  // Dekuplaj dalgası (çip beslemesi)
  svgEl('rect', { x: 310, y: 92, width: 250, height: 120, rx: 10, fill: P.paper, stroke: P.line }, svg);
  svgText(svg, 435, 80, 'Çip besleme hattı (dalgalanma)', { size: 11.5, anchor: 'middle', fill: P.muted });
  const wave = svgEl('path', { d: '', fill: 'none', stroke: P.slate, 'stroke-width': 2.5 }, svg);
  const ro = drawReadout(svg, 60, 266, 520, 56, 'Polarite ve dekuplaj durumu', '', P.sage);

  const sync = () => {
    const isElec = capType === 'electrolytic';
    const danger = isElec && reversed;
    capShape.setAttribute('fill', danger ? P.coralSoft : isElec ? P.slateSoft : P.amberSoft);
    capShape.setAttribute('stroke', danger ? P.coral : isElec ? P.slate : P.amber);
    polText.textContent = !isElec ? 'Kutuplu değil' : reversed ? 'TERS (− / +)' : 'Doğru (+ / −)';
    ro.valueEl.textContent = danger
      ? 'Hata: elektrolitik ters bağlandı, kaçak akım ve ısınma riski'
      : isElec
        ? 'Elektrolitik (+/−) doğru bağlı · büyük yük deposu'
        : 'Seramik kutupsuz · yüksek frekans gürültüyü süzmeye uygundur';
    ro.valueEl.setAttribute('fill', danger ? P.coral : P.sage);
  };

  makeSegmented(controlsEl, {
    options: [
      { label: 'Seramik (kutupsuz)', value: 'ceramic' },
      { label: 'Elektrolitik (kutuplu)', value: 'electrolytic' }
    ],
    value: capType,
    onChange: (v) => { capType = v; sync(); requestRedraw(); }
  });
  makeToggle(controlsEl, { label: 'Ters bağla (hata testi)', checked: reversed, onChange: (v) => { reversed = v; sync(); requestRedraw(); } });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const danger = capType === 'electrolytic' && reversed;
      heat.setAttribute('opacity', danger ? (0.3 + Math.sin(t * 10) * 0.22).toFixed(2) : '0');
      const amp = danger ? 34 : capType === 'ceramic' ? 7 : 14;
      let d = '';
      for (let i = 0; i <= 50; i++) {
        const u = i / 50;
        const x = 324 + u * 222;
        const y = 152 - Math.sin(u * Math.PI * 6 - t * 3.5) * amp;
        d += `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)} `;
      }
      wave.setAttribute('d', d);
      wave.setAttribute('stroke', danger ? P.coral : P.slate);
    }
  };
}

function el1FerritePotFuse({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Ferrit boncuk, potansiyometre ve sigorta');
  let wiper = 0.5;
  let overload = false;

  // Potansiyometre sürgü
  svgText(svg, 190, 74, 'Potansiyometre (sürgü bölücü)', { size: 11.5, anchor: 'middle', weight: 600 });
  svgEl('rect', { x: 80, y: 98, width: 220, height: 34, rx: 8, fill: P.amberSoft, stroke: P.amber, 'stroke-width': 2 }, svg);
  const knob = svgEl('circle', { cx: 190, cy: 115, r: 11, fill: P.slate, stroke: '#fff', 'stroke-width': 2 }, svg);
  const wWire = drawWirePath(svg, 'M 190 126 L 190 180', P.slate, 2.4);

  // Ferrit boncuk
  svgText(svg, 465, 74, 'Ferrit boncuk (gürültü bastırma)', { size: 11.5, anchor: 'middle', weight: 600 });
  svgEl('rect', { x: 390, y: 98, width: 150, height: 34, rx: 14, fill: P.ink }, svg);
  const fLine = drawWirePath(svg, 'M 340 115 L 590 115', P.amber, 3);
  const fDots = createDotRunner(svg, [[340, 115], [590, 115]], 7, P.sage, 3.8);

  // Sigorta
  svgEl('rect', { x: 240, y: 204, width: 160, height: 42, rx: 12, fill: P.paper, stroke: P.line, 'stroke-width': 2 }, svg);
  const fuse = svgEl('line', { x1: 254, y1: 225, x2: 386, y2: 225, stroke: P.amber, 'stroke-width': 3.5 }, svg);
  const fHeat = drawHeatGlow(svg, 320, 225, 62, 26);
  svgText(svg, 320, 194, 'Sigorta koruması', { size: 11, anchor: 'middle', fill: P.muted });

  const ro = drawReadout(svg, 60, 274, 520, 56, 'Çıkış gerilimi ve koruma', '', P.slate);

  const sync = () => {
    const outV = wiper * 3.3;
    const kx = 92 + wiper * 196;
    knob.setAttribute('cx', kx.toFixed(1));
    wWire.setAttribute('d', `M ${kx.toFixed(1)} 126 L ${kx.toFixed(1)} 180`);
    ro.valueEl.textContent = overload
      ? 'Aşırı akım algılandı · sigorta eriyip devreyi kesiyor'
      : `Potansiyometre çıkışı: ${outV.toFixed(2)} V (3.3 V besleme) · ferrit aktif`;
    ro.valueEl.setAttribute('fill', overload ? P.coral : P.slate);
  };

  makeSlider(controlsEl, { label: 'Potansiyometre konumu', min: 0, max: 1, step: 0.05, value: wiper, format: (v) => `%${Math.round(v * 100)}`, onInput: (v) => { wiper = v; sync(); requestRedraw(); } });
  makeToggle(controlsEl, { label: 'Aşırı akım testi', checked: overload, onChange: (v) => { overload = v; sync(); requestRedraw(); } });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      fLine.setAttribute('opacity', '0.85');
      if (overload) {
        const p = (t * 0.5) % 1;
        const blown = p > 0.55;
        fHeat.setAttribute('opacity', blown ? '0.08' : (0.2 + p * 0.65).toFixed(2));
        fuse.setAttribute('stroke', blown ? P.stone : P.coral);
        fuse.setAttribute('stroke-dasharray', blown ? '18 28' : 'none');
        fDots.update(t * 1.2, !blown);
      } else {
        fHeat.setAttribute('opacity', '0');
        fuse.setAttribute('stroke', P.amber);
        fuse.setAttribute('stroke-dasharray', 'none');
        fDots.update(t * 0.35, true);
      }
    }
  };
}

function el1ResistorToleranceBand({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Direnç tolerans bandı');
  let tol = 5;
  let wiper = 0.5;

  svgEl('rect', { x: 80, y: 122, width: 480, height: 48, rx: 10, fill: P.paper, stroke: P.line, 'stroke-width': 1.8 }, svg);
  const band = svgEl('rect', { x: 240, y: 124, width: 160, height: 44, rx: 8, fill: P.amberSoft, stroke: P.amber, 'stroke-width': 2 }, svg);
  svgEl('line', { x1: 320, y1: 112, x2: 320, y2: 180, stroke: P.ink, 'stroke-width': 2, 'stroke-dasharray': '4 4' }, svg);
  const sampleDot = svgEl('circle', { cx: 320, cy: 146, r: 7, fill: P.slate }, svg);
  svgText(svg, 320, 96, '1000 Ω nominal değer aralığı', { size: 12.5, anchor: 'middle', weight: 600 });

  const ro = drawReadout(svg, 60, 224, 520, 64, 'Tolerans aralığı ve bölücü çıkışı', '', P.slate);

  const sync = () => {
    const info = computeToleranceBand(1000, tol, wiper, 3.3);
    const halfW = Math.min(220, (tol / 10) * 200);
    band.setAttribute('x', (320 - halfW).toFixed(1));
    band.setAttribute('width', (halfW * 2).toFixed(1));
    ro.valueEl.textContent = `±%${tol}: ${info.minOhm} Ω – ${info.maxOhm} Ω · Sürgü: ${info.potOutV.toFixed(2)} V`;
    return halfW;
  };

  makeSegmented(controlsEl, {
    options: [
      { label: '±%1 Metal film', value: 1 },
      { label: '±%5 Karbon film', value: 5 },
      { label: '±%10 Geniş tolerans', value: 10 }
    ],
    value: tol,
    onChange: (v) => { tol = v; sync(); requestRedraw(); }
  });
  makeSlider(controlsEl, { label: 'Örnek sürgü', min: 0, max: 1, step: 0.05, value: wiper, format: (v) => `%${Math.round(v * 100)}`, onInput: (v) => { wiper = v; sync(); requestRedraw(); } });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const halfW = Math.min(220, (tol / 10) * 200);
      sampleDot.setAttribute('cx', (320 + Math.sin(t * 1.9) * halfW * 0.88).toFixed(1));
    }
  };
}

/* =========================== M2: DİYOT VE LED =========================== */

function el2PnJunction({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'PN eklemi ileri ve ters kutuplama');
  let forward = true;

  svgEl('rect', { x: 96, y: 100, width: 224, height: 120, rx: 10, fill: P.amberSoft, stroke: P.amber, 'stroke-width': 2 }, svg);
  svgEl('rect', { x: 320, y: 100, width: 224, height: 120, rx: 10, fill: P.slateSoft, stroke: P.slate, 'stroke-width': 2 }, svg);
  svgText(svg, 178, 86, 'P bölgesi (boşluklar +)', { size: 12, fill: P.amber, anchor: 'middle', weight: 600 });
  svgText(svg, 462, 86, 'N bölgesi (elektronlar −)', { size: 12, fill: P.slate, anchor: 'middle', weight: 600 });

  const depZone = svgEl('rect', { x: 300, y: 102, width: 40, height: 116, fill: P.paper, opacity: 0.85, stroke: P.line, 'stroke-dasharray': '4 3' }, svg);
  const holes = Array.from({ length: 6 }, (_, i) => svgEl('circle', { cx: 140 + i * 24, cy: 136 + (i % 2) * 44, r: 7, fill: 'none', stroke: P.coral, 'stroke-width': 2.2 }, svg));
  const elecs = Array.from({ length: 6 }, (_, i) => svgEl('circle', { cx: 360 + i * 24, cy: 136 + (i % 2) * 44, r: 6.5, fill: P.slate }, svg));

  const ro = drawReadout(svg, 60, 260, 520, 56, 'Eklem durumu', '', P.sage);
  const sync = () => {
    depZone.setAttribute('x', forward ? '312' : '266');
    depZone.setAttribute('width', forward ? '16' : '108');
    ro.valueEl.textContent = forward
      ? 'İleri kutuplama: tükenme bölgesi daralır, taşıyıcılar akar (~0.6–0.7 V)'
      : 'Ters kutuplama: tükenme bölgesi genişler, akım kesilir';
    ro.valueEl.setAttribute('fill', forward ? P.sage : P.coral);
  };

  makeToggle(controlsEl, { label: 'İleri / Ters kutuplama', checked: forward, onChange: (v) => { forward = v; sync(); requestRedraw(); } });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const u = (t * 0.45) % 1;
      holes.forEach((h, i) => {
        const x = forward ? 120 + (((u + i / 6) % 1) * 320) : 135 + (i % 3) * 34 - Math.sin(t * 2 + i) * 3;
        h.setAttribute('cx', x.toFixed(1));
      });
      elecs.forEach((e, i) => {
        const x = forward ? 520 - (((u + i / 6) % 1) * 320) : 495 - (i % 3) * 34 + Math.sin(t * 2 + i) * 3;
        e.setAttribute('cx', x.toFixed(1));
      });
    }
  };
}

function el2LedPhotons({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'LED foton yayılımı ve akım sınırlama');
  let targetMa = 10;
  let vf = 2.0;

  drawWirePath(svg, 'M 90 120 L 550 120 L 550 220 L 90 220 Z', P.ink, 2.2);
  drawBattery(svg, 90, 170, '5 V');
  drawResistor(svg, 240, 120, 82, 'R_seri');
  const led = drawLed(svg, 430, 170, P.sage, 'LED');
  const photons = Array.from({ length: 6 }, () =>
    svgEl('circle', { cx: 430, cy: 170, r: 4.5, fill: P.amber, opacity: 0.7 }, svg)
  );
  const dots = createDotRunner(svg, [[90, 120], [550, 120], [550, 220], [90, 220]], 8, P.slate, 4);
  const ro = drawReadout(svg, 60, 268, 520, 56, 'Seri direnç hesabı R = (Vs − Vf) / I', '', P.sage);

  const sync = () => {
    const r = computeLedResistor(5, vf, targetMa);
    ro.valueEl.textContent = `R = ${r.resistanceOhm} Ω · P_direnç = ${(r.resistorPowerW * 1000).toFixed(1)} mW · Vf = ${vf.toFixed(1)} V`;
    const col = vf < 2.2 ? P.coral : vf < 2.8 ? P.sage : P.slate;
    led.body.setAttribute('fill', col);
    led.glow.setAttribute('fill', col);
    photons.forEach((p) => p.setAttribute('fill', col));
  };

  makeSegmented(controlsEl, {
    options: [
      { label: 'Kırmızı (2.0 V)', value: 2.0 },
      { label: 'Yeşil (2.5 V)', value: 2.5 },
      { label: 'Mavi (3.0 V)', value: 3.0 }
    ],
    value: vf,
    onChange: (v) => { vf = v; sync(); requestRedraw(); }
  });
  makeSlider(controlsEl, { label: 'Hedef akım', min: 2, max: 20, step: 1, value: targetMa, format: (v) => `${v} mA`, onInput: (v) => { targetMa = v; sync(); requestRedraw(); } });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      dots.update(t * (0.12 + targetMa * 0.03), true);
      photons.forEach((p, i) => {
        const u = (t * (0.4 + targetMa * 0.03) + i / photons.length) % 1;
        const ang = -2.3 + i * 0.42;
        p.setAttribute('cx', (430 + Math.cos(ang) * (18 + u * 62)).toFixed(1));
        p.setAttribute('cy', (170 + Math.sin(ang) * (18 + u * 62)).toFixed(1));
        p.setAttribute('opacity', Math.max(0, 1 - u).toFixed(2));
      });
    }
  };
}

function el2DiodeIvZener({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Diyot ve Zener I-V eğrisi');
  let vApp = 0.7;

  svgEl('rect', { x: 80, y: 54, width: 480, height: 196, rx: 10, fill: P.paper, stroke: P.line }, svg);
  svgEl('line', { x1: 320, y1: 60, x2: 320, y2: 244, stroke: P.line, 'stroke-width': 1.2 }, svg);
  svgEl('line', { x1: 90, y1: 162, x2: 550, y2: 162, stroke: P.line, 'stroke-width': 1.2 }, svg);
  svgEl('path', { d: 'M 96 232 Q 112 224 128 162 L 352 162 Q 368 160 390 70', fill: 'none', stroke: P.slate, 'stroke-width': 3 }, svg);
  const pt = svgEl('circle', { cx: 360, cy: 140, r: 6.5, fill: P.amber }, svg);
  svgText(svg, 535, 152, '+V', { size: 11, fill: P.muted, anchor: 'end' });
  svgText(svg, 98, 152, '−V (Zener)', { size: 11, fill: P.muted });

  const ro = drawReadout(svg, 80, 268, 480, 56, 'I-V çalışma noktası', '', P.slate);
  const sync = () => {
    const iVal = computeDiodeIvPoint(vApp, 0.7, 5.1);
    const x = 320 + Math.max(-220, Math.min(210, vApp * 38));
    const y = 162 - Math.max(-72, Math.min(88, iVal * 0.8));
    pt.setAttribute('cx', x.toFixed(1));
    pt.setAttribute('cy', y.toFixed(1));
    ro.valueEl.textContent = `V = ${vApp.toFixed(2)} V · Bağıl akım: ${iVal.toFixed(2)} mA (temsili Zener = 5.1 V)`;
  };

  makeSlider(controlsEl, { label: 'Gerilim (V)', min: -6, max: 1.2, step: 0.1, value: vApp, format: (v) => `${v.toFixed(1)} V`, onInput: (v) => { vApp = v; sync(); requestRedraw(); } });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      pt.setAttribute('r', (6 + Math.sin(t * 4) * 1.3).toFixed(1));
    }
  };
}

/* =========================== M3: TRANSİSTÖR =========================== */

function el3GpioLimit({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'ESP32 GPIO akım sınırı ve yük sürme');
  let useDriver = true;
  let loadMa = 250;

  svgEl('rect', { x: 64, y: 112, width: 120, height: 100, rx: 12, fill: P.paper, stroke: P.slate, 'stroke-width': 2 }, svg);
  svgText(svg, 124, 158, 'ESP32 GPIO', { size: 12, anchor: 'middle', weight: 600 });
  svgText(svg, 124, 178, 'maks 40 mA', { size: 10.5, fill: P.muted, anchor: 'middle' });
  const drv = svgEl('rect', { x: 256, y: 124, width: 120, height: 76, rx: 12, fill: P.sageSoft, stroke: P.sage, 'stroke-width': 2 }, svg);
  svgText(svg, 316, 166, 'Transistör / Sürücü', { size: 11, anchor: 'middle', weight: 600 });
  svgEl('rect', { x: 452, y: 118, width: 120, height: 88, rx: 12, fill: P.amberSoft, stroke: P.amber, 'stroke-width': 2 }, svg);
  svgText(svg, 512, 166, 'Motor / Röle', { size: 12, anchor: 'middle', weight: 600 });

  drawWirePath(svg, 'M 184 162 L 256 162 M 376 162 L 452 162', P.ink, 2.5);
  const pinHeat = drawHeatGlow(svg, 124, 162, 64, 52);
  const dots = createDotRunner(svg, [[184, 162], [452, 162]], 8, P.slate, 4.2);
  const ro = drawReadout(svg, 64, 258, 508, 58, 'Pin güvenliği (ESP32 datasheet)', '', P.sage);

  const sync = () => {
    drv.setAttribute('opacity', useDriver ? '1' : '0.16');
    const pinMa = useDriver ? Math.min(8, loadMa * 0.02) : loadMa;
    const danger = pinMa > 40;
    ro.valueEl.textContent = danger
      ? `Tehlike: GPIO doğrudan ${loadMa} mA çekiyor (sınır 40 mA)`
      : `Güvenli: GPIO ≈ ${pinMa.toFixed(1)} mA (önerilen sürekli ≤ ~12 mA)`;
    ro.valueEl.setAttribute('fill', danger ? P.coral : P.sage);
    return { danger };
  };

  makeToggle(controlsEl, { label: 'Transistör sürücü aktif', checked: useDriver, onChange: (v) => { useDriver = v; sync(); requestRedraw(); } });
  makeSlider(controlsEl, { label: 'Yük akımı', min: 10, max: 500, step: 10, value: loadMa, format: (v) => `${v} mA`, onInput: (v) => { loadMa = v; sync(); requestRedraw(); } });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const { danger } = sync();
      pinHeat.setAttribute('opacity', danger ? (0.3 + Math.sin(t * 10) * 0.22).toFixed(2) : '0');
      dots.update(t * (danger ? 1.2 : 0.32), true);
    }
  };
}

function el3BjtSwitch({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'BJT küçük taban akımı ile yük anahtarlama');
  let on = true;
  let loadMa = 120;

  drawWirePath(svg, 'M 80 180 L 260 180', P.slate, 2.5);
  drawWirePath(svg, 'M 330 70 L 330 160 M 330 200 L 330 250', P.amber, 3.2);
  svgEl('circle', { cx: 316, cy: 180, r: 34, fill: P.paper, stroke: P.ink, 'stroke-width': 2.2 }, svg);
  svgText(svg, 316, 185, 'BJT', { size: 12.5, anchor: 'middle', weight: 700 });
  drawGround(svg, 330, 250);
  svgText(svg, 80, 166, 'GPIO → Rb', { size: 11.5, fill: P.slate, weight: 600 });
  svgText(svg, 344, 84, 'Yük (I_C)', { size: 11.5, fill: P.amber, weight: 600 });

  const baseDots = createDotRunner(svg, [[80, 180], [282, 180]], 5, P.slate, 3.5);
  const loadDots = createDotRunner(svg, [[330, 70], [330, 250]], 8, P.amber, 4.8);
  const ro = drawReadout(svg, 60, 286, 520, 52, 'Taban-yük akım oranı (doyma, β ≈ 20)', '', P.sage);

  const sync = () => {
    const r = computeBjtSwitch(on ? 3.3 : 0, 5, loadMa, 'bjt', 20);
    ro.valueEl.textContent = on
      ? `Açık: I_base ≈ ${r.gpioCurrentMa.toFixed(1)} mA → yük ${loadMa} mA (Rb ≈ ${r.resistorOhm} Ω)`
      : 'Kapalı: taban akımı yok, yük devresi kesildi';
  };

  makeToggle(controlsEl, { label: 'GPIO kontrol (3.3 V)', checked: on, onChange: (v) => { on = v; sync(); requestRedraw(); } });
  makeSlider(controlsEl, { label: 'Yük akımı', min: 20, max: 300, step: 20, value: loadMa, format: (v) => `${v} mA`, onInput: (v) => { loadMa = v; sync(); requestRedraw(); } });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      baseDots.update(t * 0.35, on);
      loadDots.update(t * (0.2 + loadMa * 0.002), on);
    }
  };
}

function el3MosfetChannel({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'MOSFET kapı gerilimi ve kanal açılması');
  let vgs = 3.3;

  svgEl('rect', { x: 120, y: 120, width: 400, height: 112, rx: 12, fill: P.paper, stroke: P.ink, 'stroke-width': 2 }, svg);
  svgEl('rect', { x: 140, y: 120, width: 100, height: 48, rx: 6, fill: P.slateSoft, stroke: P.slate }, svg);
  svgEl('rect', { x: 400, y: 120, width: 100, height: 48, rx: 6, fill: P.slateSoft, stroke: P.slate }, svg);
  svgEl('rect', { x: 240, y: 92, width: 160, height: 18, rx: 4, fill: P.amber, stroke: P.ink, 'stroke-width': 1.5 }, svg);
  svgEl('rect', { x: 240, y: 110, width: 160, height: 10, fill: P.stone }, svg);
  const channel = svgEl('rect', { x: 240, y: 120, width: 160, height: 34, fill: P.sage, opacity: 0.6 }, svg);
  svgText(svg, 320, 82, 'Gate (Kapı) gerilimi', { size: 11.5, anchor: 'middle', fill: P.amber, weight: 600 });
  svgText(svg, 190, 148, 'Source', { size: 11, anchor: 'middle', weight: 600 });
  svgText(svg, 450, 148, 'Drain', { size: 11, anchor: 'middle', weight: 600 });

  const dots = createDotRunner(svg, [[190, 138], [450, 138]], 8, P.sage, 4.2);
  const ro = drawReadout(svg, 60, 268, 520, 56, 'Logic-level MOSFET durumu (temsili V_th ≈ 1.8 V)', '', P.sage);

  const sync = () => {
    const openNorm = Math.max(0, Math.min(1, (vgs - 1.8) / 2.2));
    channel.setAttribute('height', (openNorm * 38).toFixed(1));
    channel.setAttribute('opacity', (0.1 + openNorm * 0.65).toFixed(2));
    ro.valueEl.textContent =
      vgs < 1.8
        ? `V_GS = ${vgs.toFixed(1)} V · Kanal kapalı (kesimde)`
        : `V_GS = ${vgs.toFixed(1)} V · Kanal açık (%${Math.round(openNorm * 100)} iletim)`;
    ro.valueEl.setAttribute('fill', vgs < 1.8 ? P.coral : P.sage);
    return { openNorm };
  };

  makeSlider(controlsEl, { label: 'Kapı gerilimi (V_GS)', min: 0, max: 5, step: 0.2, value: vgs, format: (v) => `${v.toFixed(1)} V`, onInput: (v) => { vgs = v; sync(); requestRedraw(); } });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const { openNorm } = sync();
      dots.update(t * (0.15 + openNorm * 0.7), openNorm > 0.05);
    }
  };
}

function el3FlybackWiring({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Transistörle endüktif yük ve flyback diyodu');
  let flyback = true;
  let on = true;

  drawWirePath(svg, 'M 150 96 L 450 96 L 450 226 L 150 226', P.ink, 2.4);
  drawInductor(svg, 300, 96, 'Bobin / Röle');
  const fb = drawDiode(svg, 300, 152, 180, P.sage);
  const sw = drawSwitch(svg, 300, 226, on);
  drawGround(svg, 150, 226);
  const spike = svgText(svg, 462, 160, '', { size: 12.5, fill: P.coral, weight: 700 });
  const mainDots = createDotRunner(svg, [[150, 96], [450, 96], [450, 226], [150, 226]], 8, P.slate, 4);
  const dots = createDotRunner(svg, [[150, 96], [450, 96], [450, 152], [150, 152], [150, 96]], 7, P.sage, 4.2);

  const ro = drawReadout(svg, 60, 276, 520, 56, 'Anahtar kesilme tepkisi', '', P.sage);
  const sync = () => {
    const sp = computeInductorSpike(0.01, 0.5, 12, flyback);
    fb.setAttribute('opacity', flyback ? '1' : '0.16');
    sw.arm.setAttribute('x2', on ? '20' : '14');
    sw.arm.setAttribute('y2', on ? '0' : '-18');
    spike.textContent = !on && !flyback ? `Sıçrama ${sp.peakVoltageV.toFixed(0)} V` : '';
    ro.valueEl.textContent = on
      ? 'Yük enerjili · bobinde manyetik alan var'
      : flyback
        ? `Güvenli sönüm: diyot döngüsü (~${sp.peakVoltageV.toFixed(1)} V)`
        : `Diyot yok: anahtar üzerinde yüksek sıçrama (~${sp.peakVoltageV.toFixed(1)} V)`;
    ro.valueEl.setAttribute('fill', !on && !flyback ? P.coral : P.sage);
  };

  makeToggle(controlsEl, { label: 'Transistör iletimde', checked: on, onChange: (v) => { on = v; sync(); requestRedraw(); } });
  makeToggle(controlsEl, { label: 'Flyback diyot bağlı', checked: flyback, onChange: (v) => { flyback = v; sync(); requestRedraw(); } });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      mainDots.update(t * 0.36, on);
      dots.update(t * 0.48, !on && flyback);
    }
  };
}

/* =========================== M4: GÜÇ KAYNAKLARI =========================== */

function el4LinearHeat({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Doğrusal regülatör ısı kaybı');
  let vin = 9;
  let currentMa = 250;

  const halo = drawHeatGlow(svg, 320, 148, 125, 68);
  svgEl('rect', { x: 220, y: 104, width: 200, height: 88, rx: 14, fill: P.paper, stroke: P.ink, 'stroke-width': 2.2 }, svg);
  svgText(svg, 320, 142, 'Lineer Regülatör', { size: 13, anchor: 'middle', weight: 600 });
  svgText(svg, 320, 162, 'V_out = 3.3 V', { size: 11.5, fill: P.sage, anchor: 'middle', weight: 600 });
  const inBar = svgEl('rect', { x: 96, y: 118, width: 52, height: 74, rx: 6, fill: P.amber }, svg);
  const outBar = svgEl('rect', { x: 492, y: 148, width: 52, height: 44, rx: 6, fill: P.sage }, svg);
  svgText(svg, 122, 212, 'Giriş (Vin)', { size: 11, anchor: 'middle', fill: P.muted });
  svgText(svg, 518, 212, 'Çıkış (3.3 V)', { size: 11, anchor: 'middle', fill: P.muted });
  const dots = createDotRunner(svg, [[148, 148], [492, 148]], 8, P.amber, 4);

  const ro = drawReadout(svg, 60, 260, 520, 62, 'Isı kaybı P = (Vin − Vout) · I', '', P.coral);

  const sync = () => {
    const r = computeLinearRegulator(vin, 3.3, currentMa);
    const hIn = (vin / 12) * 90;
    inBar.setAttribute('y', (192 - hIn).toFixed(1));
    inBar.setAttribute('height', hIn.toFixed(1));
    outBar.setAttribute('y', (192 - (3.3 / 12) * 90).toFixed(1));
    outBar.setAttribute('height', ((3.3 / 12) * 90).toFixed(1));
    ro.valueEl.textContent = `Isı: ${r.heatW.toFixed(2)} W · Verim: %${r.efficiencyPct.toFixed(0)} · Düşüm: ${r.dropV.toFixed(1)} V`;
    return r;
  };

  makeSlider(controlsEl, { label: 'Giriş (Vin)', min: 4.5, max: 12, step: 0.5, value: vin, format: (v) => `${v.toFixed(1)} V`, onInput: (v) => { vin = v; sync(); requestRedraw(); } });
  makeSlider(controlsEl, { label: 'Yük akımı', min: 50, max: 500, step: 25, value: currentMa, format: (v) => `${v} mA`, onInput: (v) => { currentMa = v; sync(); requestRedraw(); } });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const r = sync();
      halo.setAttribute('opacity', Math.min(0.65, 0.1 + r.heatW * 0.18 + Math.sin(t * 4) * 0.05).toFixed(2));
      dots.update(t * Math.min(1, 0.15 + currentMa * 0.0012), true);
    }
  };
}

function el4BuckSwitching({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Anahtarlamalı buck dönüştürücü enerji paketleri');
  let duty = 0.35;

  drawWirePath(svg, 'M 80 120 L 560 120 M 360 120 L 360 220 M 460 120 L 460 220', P.ink, 2.4);
  drawSwitch(svg, 190, 120, true);
  drawDiode(svg, 270, 180, -90, P.slate);
  drawInductor(svg, 360, 120, 'Bobin (L)');
  drawCapacitor(svg, 460, 170, 'C', true);
  drawGround(svg, 460, 220);
  svgText(svg, 84, 108, 'Vin = 12 V', { size: 11.5, fill: P.amber, weight: 600 });
  svgText(svg, 560, 108, 'Vout', { size: 11.5, fill: P.sage, anchor: 'end', weight: 600 });
  const pkts = createDotRunner(svg, [[80, 120], [560, 120]], 8, P.sage, 5.2);
  const ro = drawReadout(svg, 60, 270, 520, 56, 'Buck yaklaşık çıkış Vout ≈ D · Vin', '', P.sage);

  const sync = () => {
    const vout = duty * 12;
    ro.valueEl.textContent = `Görev oranı (D): %${Math.round(duty * 100)} · Vout ≈ ${vout.toFixed(1)} V · Yüksek verimli paket aktarım`;
  };
  makeSlider(controlsEl, { label: 'Görev oranı (D)', min: 0.15, max: 0.85, step: 0.05, value: duty, format: (v) => `%${Math.round(v * 100)}`, onInput: (v) => { duty = v; sync(); requestRedraw(); } });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      pkts.update(t * (0.2 + duty * 0.45), true);
    }
  };
}

function el4LinearVsBuck({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Lineer regülatör ve buck verim karşılaştırması');
  let vin = 12;
  let iMa = 400;

  svgEl('rect', { x: 110, y: 74, width: 160, height: 158, rx: 10, fill: P.paper, stroke: P.line }, svg);
  svgEl('rect', { x: 370, y: 74, width: 160, height: 158, rx: 10, fill: P.paper, stroke: P.line }, svg);
  const barLin = svgEl('rect', { x: 146, y: 160, width: 88, height: 68, rx: 6, fill: P.coral }, svg);
  const barBuck = svgEl('rect', { x: 406, y: 92, width: 88, height: 136, rx: 6, fill: P.sage }, svg);
  svgText(svg, 190, 250, 'Lineer', { size: 12.5, anchor: 'middle', weight: 600 });
  svgText(svg, 450, 250, 'Buck (ör. %88)', { size: 12.5, anchor: 'middle', weight: 600 });
  const ro = drawReadout(svg, 60, 276, 520, 56, 'Isı kaybı ve giriş akımı kıyası (3.3 V çıkış)', '', P.slate);

  const sync = () => {
    const cmp = compareLinearVsBuck(vin, 3.3, iMa, 0.88);
    const hl = Math.max(16, (cmp.linear.effPct / 100) * 144);
    const hb = Math.max(16, (cmp.buck.effPct / 100) * 144);
    barLin.setAttribute('y', (228 - hl).toFixed(1));
    barLin.setAttribute('height', hl.toFixed(1));
    barBuck.setAttribute('y', (228 - hb).toFixed(1));
    barBuck.setAttribute('height', hb.toFixed(1));
    ro.valueEl.textContent = `Lineer ısı ${cmp.linear.heatW.toFixed(2)} W (%${cmp.linear.effPct.toFixed(0)}) · Buck ısı ${cmp.buck.heatW.toFixed(2)} W (%${cmp.buck.effPct.toFixed(0)})`;
  };

  makeSlider(controlsEl, { label: 'Giriş (Vin)', min: 5, max: 16, step: 0.5, value: vin, format: (v) => `${v.toFixed(1)} V`, onInput: (v) => { vin = v; sync(); requestRedraw(); } });
  makeSlider(controlsEl, { label: 'Çıkış akımı', min: 100, max: 800, step: 50, value: iMa, format: (v) => `${v} mA`, onInput: (v) => { iMa = v; sync(); requestRedraw(); } });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      barLin.setAttribute('opacity', (0.85 + Math.sin(t * 3) * 0.12).toFixed(2));
      barBuck.setAttribute('opacity', (0.85 + Math.cos(t * 2.2) * 0.1).toFixed(2));
    }
  };
}

function el4UsbBatterySafety({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'USB gücü, dekuplaj ve Li-ion güvenlik bandı');
  let soc = 0.5;

  svgEl('rect', { x: 80, y: 84, width: 480, height: 64, rx: 12, fill: P.paper, stroke: P.line, 'stroke-width': 2 }, svg);
  svgEl('rect', { x: 136, y: 92, width: 320, height: 48, rx: 8, fill: P.sageSoft }, svg);
  const needle = svgEl('rect', { x: 290, y: 76, width: 6, height: 80, rx: 3, fill: P.ink }, svg);
  svgText(svg, 110, 174, 'Aşırı deşarj riski', { size: 10.5, fill: P.coral, anchor: 'middle' });
  svgText(svg, 320, 174, 'Güvenli Li-ion bölgesi (~3.0–4.2 V, temsili)', { size: 11, fill: P.sage, anchor: 'middle', weight: 600 });
  svgText(svg, 530, 174, 'Aşırı şarj riski', { size: 10.5, fill: P.coral, anchor: 'middle' });

  const pulse = svgEl('circle', { cx: 320, cy: 224, r: 9, fill: P.slate }, svg);
  const ro = drawReadout(svg, 60, 260, 520, 62, 'Koruma devresi (BMS) durumu', '', P.sage);

  const sync = () => {
    const v = 2.6 + soc * 1.9;
    needle.setAttribute('x', (88 + soc * 460).toFixed(1));
    const danger = v < 3.0 || v > 4.22;
    ro.valueEl.textContent = danger
      ? `Hücre ${v.toFixed(2)} V · Koruma devresi (BMS) hattı keser`
      : `Hücre ${v.toFixed(2)} V · Normal çalışma aralığında`;
    ro.valueEl.setAttribute('fill', danger ? P.coral : P.sage);
    return { danger };
  };

  makeSlider(controlsEl, { label: 'Hücre gerilimi seviyesi', min: 0, max: 1, step: 0.05, value: soc, format: (v) => `${(2.6 + v * 1.9).toFixed(2)} V`, onInput: (v) => { soc = v; sync(); requestRedraw(); } });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const { danger } = sync();
      pulse.setAttribute('fill', danger ? P.coral : P.sage);
      pulse.setAttribute('r', (8 + Math.sin(t * 4) * 2.5).toFixed(1));
    }
  };
}

/* =========================== M5: SENSÖRLER (TİTİZ) =========================== */

function el5SensorChain({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Genel sensör ölçüm zinciri');
  let level = 0.6;
  const blocks = [
    ['Fiziksel', 'Isı / Işık'],
    ['Dönüştürücü', 'Sensör'],
    ['Elektrik', 'V / R / t'],
    ['Koşullandırma', 'Bölücü / RC'],
    ['ADC', 'Örnekleme'],
    ['Sayı', '0..4095']
  ];
  const rects = blocks.map(([t1, t2], i) => {
    const x = 36 + i * 96;
    const r = svgEl('rect', { x, y: 120, width: 84, height: 92, rx: 10, fill: P.paper, stroke: P.slate, 'stroke-width': 1.8 }, svg);
    svgText(svg, x + 42, 160, t1, { size: 10.5, anchor: 'middle', weight: 600 });
    svgText(svg, x + 42, 178, t2, { size: 9.5, fill: P.muted, anchor: 'middle' });
    if (i < 5) {
      drawWirePath(svg, `M ${x + 84} 166 L ${x + 96} 166`, P.ink, 2);
    }
    return r;
  });
  const dot = svgEl('circle', { cx: 60, cy: 104, r: 6.5, fill: P.amber }, svg);
  const ro = drawReadout(svg, 60, 260, 520, 56, 'Zincir çıktısı (temsili 12-bit ADC)', '', P.slate);

  const sync = () => {
    const v = level * 3.3;
    const code = Math.round(level * 4095);
    ro.valueEl.textContent = `Giriş: %${Math.round(level * 100)} → ${v.toFixed(2)} V → ADC kodu: ${code}`;
  };
  makeSlider(controlsEl, { label: 'Fiziksel büyüklük', min: 0, max: 1, step: 0.05, value: level, format: (v) => `%${Math.round(v * 100)}`, onInput: (v) => { level = v; sync(); requestRedraw(); } });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const idx = Math.floor((t * 1.4) % 6);
      rects.forEach((r, i) => {
        r.setAttribute('fill', i === idx ? P.amberSoft : P.paper);
        r.setAttribute('stroke', i === idx ? P.amber : P.slate);
      });
      dot.setAttribute('cx', String(78 + idx * 96));
    }
  };
}

function el5NtcLdrLm35Ds18b20({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'NTC, LDR, LM35 ve DS18B20 sensör türleri');
  let type = 'ntc';
  let val = 25;

  // Sol: sensör sembol kutusu + bölücü
  svgEl('rect', { x: 64, y: 80, width: 220, height: 156, rx: 14, fill: P.paper, stroke: P.slate, 'stroke-width': 2 }, svg);
  const titleTxt = svgText(svg, 174, 112, 'NTC Termistör', { size: 13.5, anchor: 'middle', weight: 700 });
  const subTxt = svgText(svg, 174, 134, 'Sıcaklık ↑ → Direnç ↓', { size: 11, fill: P.muted, anchor: 'middle' });
  const glyph = svgEl('circle', { cx: 174, cy: 184, r: 28, fill: P.amberSoft, stroke: P.amber, 'stroke-width': 2 }, svg);

  // Sağ: çubuk/veri göstergesi
  svgEl('rect', { x: 320, y: 80, width: 256, height: 156, rx: 14, fill: P.paper, stroke: P.line }, svg);
  const meterBg = svgEl('rect', { x: 348, y: 144, width: 200, height: 26, rx: 8, fill: P.bg, stroke: P.line }, svg);
  const meterFill = svgEl('rect', { x: 348, y: 144, width: 100, height: 26, rx: 8, fill: P.slate }, svg);
  const bitsG = svgEl('g', {}, svg);
  const bitRects = Array.from({ length: 8 }, (_, i) =>
    svgEl('rect', { x: 348 + i * 25, y: 142, width: 20, height: 30, rx: 4, fill: P.slateSoft, opacity: 0 }, bitsG)
  );
  const outNote = svgText(svg, 448, 206, '', { size: 11.5, anchor: 'middle', fill: P.ink, weight: 600 });
  const ro = drawReadout(svg, 64, 266, 512, 56, 'Çıkış (bölücü / analog / dijital)', '', P.slate);

  const sync = () => {
    const isDigital = type === 'ds18b20';
    meterBg.setAttribute('opacity', isDigital ? '0' : '1');
    meterFill.setAttribute('opacity', isDigital ? '0' : '1');
    bitRects.forEach((b) => b.setAttribute('opacity', isDigital ? '1' : '0'));

    if (type === 'ntc') {
      const res = computeSensorDividerCurve('ntc', val, 3.3, 10000);
      titleTxt.textContent = 'NTC Termistör (Analog)';
      subTxt.textContent = 'Sıcaklık ↑ → Direnç ↓';
      glyph.setAttribute('fill', P.coralSoft);
      meterFill.setAttribute('width', (Math.min(1, res.vOut / 3.3) * 200).toFixed(1));
      outNote.textContent = `R ≈ ${Math.round(res.rSensorOhm)} Ω`;
      ro.valueEl.textContent = `${val} °C → Bölücü çıkışı ≈ ${res.vOut.toFixed(2)} V → ADC: ${Math.round((res.vOut / 3.3) * 4095)}`;
    } else if (type === 'ldr') {
      const res = computeSensorDividerCurve('ldr', val, 3.3, 10000);
      titleTxt.textContent = 'LDR Foto Direnç (Analog)';
      subTxt.textContent = 'Işık ↑ → Direnç ↓';
      glyph.setAttribute('fill', P.amberSoft);
      meterFill.setAttribute('width', (Math.min(1, res.vOut / 3.3) * 200).toFixed(1));
      outNote.textContent = `R ≈ ${Math.round(res.rSensorOhm)} Ω`;
      ro.valueEl.textContent = `Işık %${val} → Bölücü çıkışı ≈ ${res.vOut.toFixed(2)} V`;
    } else if (type === 'lm35') {
      const mv = val * 10;
      titleTxt.textContent = 'LM35 Sıcaklık (Analog)';
      subTxt.textContent = '+10 mV / °C doğrusal çıkış';
      glyph.setAttribute('fill', P.sageSoft);
      meterFill.setAttribute('width', (Math.min(1, mv / 1000) * 200).toFixed(1));
      outNote.textContent = `${mv.toFixed(0)} mV`;
      ro.valueEl.textContent = `${val} °C → Doğrusal çıkış: ${mv.toFixed(0)} mV (0.${Math.round(mv / 10).toString().padStart(2, '0')} V)`;
    } else {
      titleTxt.textContent = 'DS18B20 (Dijital 1-Wire)';
      subTxt.textContent = 'Tek tel dijital bit çerçevesi';
      glyph.setAttribute('fill', P.slateSoft);
      outNote.textContent = '12-bit: 0.0625 °C adım';
      ro.valueEl.textContent = `${val} °C → Sayısal paket olarak tek hattan iletilir (gürültüye dayanıklı)`;
    }
  };

  makeSegmented(controlsEl, {
    options: [
      { label: 'NTC', value: 'ntc' },
      { label: 'LDR', value: 'ldr' },
      { label: 'LM35', value: 'lm35' },
      { label: 'DS18B20', value: 'ds18b20' }
    ],
    value: type,
    onChange: (v) => { type = v; sync(); requestRedraw(); }
  });
  makeSlider(controlsEl, { label: 'Giriş (sıcaklık / ışık)', min: 0, max: 100, step: 5, value: val, format: (v) => `${v}`, onInput: (v) => { val = v; sync(); requestRedraw(); } });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      if (type === 'ds18b20') {
        const shift = Math.floor(t * 4);
        bitRects.forEach((b, i) => {
          const high = ((val + i + shift) & 1) === 1;
          b.setAttribute('fill', high ? P.slate : P.stone);
        });
      } else {
        glyph.setAttribute('r', (26 + Math.sin(t * 3.2) * 2.6).toFixed(1));
      }
    }
  };
}

function el5UltrasonicSim({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Ultrasonik ses darbesi ve yankı süresi');
  let distCm = 60;

  // Sensör (sol)
  svgEl('rect', { x: 48, y: 112, width: 64, height: 112, rx: 10, fill: P.slate, stroke: P.ink, 'stroke-width': 2 }, svg);
  svgEl('circle', { cx: 112, cy: 142, r: 16, fill: P.metal, stroke: P.ink, 'stroke-width': 1.5 }, svg);
  svgEl('circle', { cx: 112, cy: 194, r: 16, fill: P.metal, stroke: P.ink, 'stroke-width': 1.5 }, svg);
  svgText(svg, 80, 96, 'Sensör (40 kHz)', { size: 10.5, anchor: 'middle', weight: 600 });

  // Engel (sağ, kaydırılabilir)
  const wall = svgEl('rect', { x: 380, y: 84, width: 22, height: 168, rx: 6, fill: P.amber, stroke: P.ink, 'stroke-width': 1.8 }, svg);
  const pulseOut = svgEl('path', { d: '', fill: 'none', stroke: P.slate, 'stroke-width': 3 }, svg);
  const pulseRet = svgEl('path', { d: '', fill: 'none', stroke: P.sage, 'stroke-width': 3 }, svg);
  const ro = drawReadout(svg, 60, 274, 520, 56, 'Mesafe = (süre × 343 m/s) / 2', '', P.slate);

  const sync = () => {
    const wallX = 180 + ((distCm - 10) / 190) * 390;
    wall.setAttribute('x', wallX.toFixed(1));
    const echoUs = Math.round(((2 * (distCm / 100)) / 343) * 1e6);
    const verify = computeUltrasonicDistance(echoUs);
    ro.valueEl.textContent = `Mesafe: ${verify.distanceCm.toFixed(1)} cm · Gidiş-dönüş ECHO: ${echoUs} µs`;
    return wallX;
  };

  makeSlider(controlsEl, { label: 'Engel uzaklığı', min: 10, max: 200, step: 5, value: distCm, format: (v) => `${v} cm`, onInput: (v) => { distCm = v; sync(); requestRedraw(); } });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const wallX = 180 + ((distCm - 10) / 190) * 390;
      const cycle = (t * 0.55) % 1;
      if (cycle < 0.5) {
        const u = cycle / 0.5;
        const x = 128 + u * (wallX - 134);
        pulseOut.setAttribute('d', `M ${x.toFixed(1)} 124 Q ${(x + 12).toFixed(1)} 142 ${x.toFixed(1)} 160`);
        pulseRet.setAttribute('d', '');
      } else {
        const u = (cycle - 0.5) / 0.5;
        const x = wallX - 8 - u * (wallX - 134);
        pulseOut.setAttribute('d', '');
        pulseRet.setAttribute('d', `M ${x.toFixed(1)} 176 Q ${(x - 12).toFixed(1)} 194 ${x.toFixed(1)} 212`);
      }
    }
  };
}

function el5PirHallImu({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'PIR hareket, Hall manyetik ve ivmeölçer');
  let mode = 'imu';
  let tilt = 0.4;

  const gBox = svgEl('rect', { x: 100, y: 74, width: 440, height: 164, rx: 14, fill: P.paper, stroke: P.line, 'stroke-width': 2 }, svg);
  const title = svgText(svg, 320, 102, '', { size: 13, anchor: 'middle', weight: 700 });
  const mover = svgEl('circle', { cx: 320, cy: 164, r: 22, fill: P.slate }, svg);
  const springL = drawWirePath(svg, 'M 140 164 L 298 164', P.amber, 2.5, true);
  const springR = drawWirePath(svg, 'M 342 164 L 500 164', P.amber, 2.5, true);
  const pulseRing = svgEl('circle', { cx: 320, cy: 164, r: 28, fill: 'none', stroke: P.slate, 'stroke-width': 2, opacity: '0.45' }, svg);
  const capBarL = svgEl('rect', { x: 118, y: 140, width: 10, height: 48, rx: 4, fill: P.slate, opacity: '0.5' }, svg);
  const capBarR = svgEl('rect', { x: 512, y: 140, width: 10, height: 48, rx: 4, fill: P.slate, opacity: '0.5' }, svg);
  const ro = drawReadout(svg, 60, 266, 520, 56, 'Sensör prensibi (temsili)', '', P.slate);

  const sync = () => {
    gBox.setAttribute('stroke', mode === 'pir' ? P.coral : mode === 'hall' ? P.amber : P.slate);
    springL.setAttribute('opacity', mode === 'imu' ? '1' : '0.15');
    springR.setAttribute('opacity', mode === 'imu' ? '1' : '0.15');
    capBarL.setAttribute('opacity', mode === 'imu' ? '0.85' : '0');
    capBarR.setAttribute('opacity', mode === 'imu' ? '0.85' : '0');
    pulseRing.setAttribute('stroke', mode === 'pir' ? P.coral : mode === 'hall' ? P.amber : P.slate);
    if (mode === 'pir') {
      title.textContent = 'PIR Hareket Sensörü — kızılötesi değişim';
      ro.valueEl.textContent = `Hareket seviyesi: %${Math.round(Math.abs(tilt) * 100)} · Sıcak cisim geçince çıkış değişir`;
    } else if (mode === 'hall') {
      title.textContent = 'Hall Etkisi — manyetik alan yakınlığı';
      ro.valueEl.textContent = `Mıknatıs yakınlığı: %${Math.round(Math.abs(tilt) * 100)} · Alan güçlenince çıkış değişir`;
    } else {
      title.textContent = 'İvmeölçer (MEMS) — yay-kütle kapasitif algılama';
      ro.valueEl.textContent = `Eğim: ${(tilt * 90).toFixed(0)}° · Kütle kaydıkça iki kenar kapasitesi değişir`;
    }
  };

  makeSegmented(controlsEl, {
    options: [
      { label: 'İvmeölçer (eğim)', value: 'imu' },
      { label: 'PIR (hareket)', value: 'pir' },
      { label: 'Hall (mıknatıs)', value: 'hall' }
    ],
    value: mode,
    onChange: (v) => { mode = v; sync(); requestRedraw(); }
  });
  makeSlider(controlsEl, { label: 'Eğim / yakınlık', min: -1, max: 1, step: 0.1, value: tilt, format: (v) => `${(v * 100).toFixed(0)}%`, onInput: (v) => { tilt = v; sync(); requestRedraw(); } });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const sway = Math.sin(t * 2.8) * (mode === 'pir' ? 42 : 24);
      const cx = Math.max(170, Math.min(470, 320 + tilt * 100 + sway));
      mover.setAttribute('cx', cx.toFixed(1));
      mover.setAttribute('fill', mode === 'pir' ? P.coral : mode === 'hall' ? P.amber : P.slate);
      springL.setAttribute('d', `M 140 164 L ${(cx - 22).toFixed(1)} 164`);
      springR.setAttribute('d', `M ${(cx + 22).toFixed(1)} 164 L 500 164`);
      const pulsePhase = (t * 1.1) % 1;
      pulseRing.setAttribute('cx', cx.toFixed(1));
      pulseRing.setAttribute('r', (24 + pulsePhase * 28).toFixed(1));
      pulseRing.setAttribute('opacity', ((1 - pulsePhase) * 0.55).toFixed(2));
      if (mode === 'imu') {
        const bias = (cx - 320) / 150;
        capBarL.setAttribute('fill', bias < 0 ? P.amber : P.slate);
        capBarR.setAttribute('fill', bias > 0 ? P.amber : P.slate);
      }
    }
  };
}

function el5Esp32AdcNotes({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'ESP32 ADC1 ve ADC2 Wi-Fi çakışması');
  let wifiOn = true;

  const adc1 = svgEl('rect', { x: 80, y: 100, width: 210, height: 120, rx: 14, fill: P.sageSoft, stroke: P.sage, 'stroke-width': 2.5 }, svg);
  svgText(svg, 185, 140, 'ADC1 (GPIO32–39)', { size: 13, anchor: 'middle', weight: 700 });
  svgText(svg, 185, 162, 'Wi-Fi ile güvenli', { size: 11.5, fill: P.sage, anchor: 'middle' });
  svgEl('line', { x1: 114, y1: 192, x2: 256, y2: 192, stroke: P.sage, 'stroke-width': 2, opacity: '0.35' }, svg);
  const adc1Dot = svgEl('circle', { cx: 114, cy: 192, r: 5.5, fill: P.sage }, svg);

  const adc2 = svgEl('rect', { x: 350, y: 100, width: 210, height: 120, rx: 14, fill: P.coralSoft, stroke: P.coral, 'stroke-width': 2.5 }, svg);
  svgText(svg, 455, 140, 'ADC2', { size: 13, anchor: 'middle', weight: 700 });
  const adc2Txt = svgText(svg, 455, 162, 'Wi-Fi ile çakışır', { size: 11.5, fill: P.coral, anchor: 'middle' });
  const adc2Track = svgEl('line', { x1: 384, y1: 192, x2: 526, y2: 192, stroke: P.coral, 'stroke-width': 2, opacity: '0.35' }, svg);
  const adc2Dot = svgEl('circle', { cx: 384, cy: 192, r: 5.5, fill: P.coral }, svg);
  const wifiArc1 = svgEl('path', { d: '', fill: 'none', stroke: P.coral, 'stroke-width': 2.2, 'stroke-linecap': 'round' }, svg);
  const wifiArc2 = svgEl('path', { d: '', fill: 'none', stroke: P.coral, 'stroke-width': 2.2, 'stroke-linecap': 'round' }, svg);
  const ro = drawReadout(svg, 80, 256, 480, 58, 'ESP32 12-bit SAR ADC notu (Espressif docs)', '', P.sage);

  const sync = () => {
    adc2.setAttribute('fill', wifiOn ? P.coralSoft : P.sageSoft);
    adc2.setAttribute('stroke', wifiOn ? P.coral : P.sage);
    adc2Txt.textContent = wifiOn ? 'Wi-Fi ile çakışır' : 'Wi-Fi kapalı: kullanılabilir';
    adc2Txt.setAttribute('fill', wifiOn ? P.coral : P.sage);
    adc2Track.setAttribute('stroke', wifiOn ? P.coral : P.sage);
    adc2Dot.setAttribute('fill', wifiOn ? P.coral : P.sage);
    wifiArc1.setAttribute('opacity', wifiOn ? '0.85' : '0');
    wifiArc2.setAttribute('opacity', wifiOn ? '0.65' : '0');
    ro.valueEl.textContent = wifiOn
      ? 'Wi-Fi açık: analog sensörleri ADC1 (GPIO32–39) pinlerine bağlayın'
      : 'Wi-Fi kapalı: hem ADC1 hem ADC2 okunabilir (uçlarda doğrusallık düşer)';
  };
  makeToggle(controlsEl, { label: 'Wi-Fi açık', checked: wifiOn, onChange: (v) => { wifiOn = v; sync(); requestRedraw(); } });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const p1 = (t * 0.75) % 1;
      adc1Dot.setAttribute('cx', (114 + p1 * 142).toFixed(1));
      adc1.setAttribute('opacity', (0.9 + Math.sin(t * 2.8) * 0.08).toFixed(2));
      if (wifiOn) {
        const w1 = (t * 1.1) % 1;
        const r1 = 16 + w1 * 34;
        const r2 = 16 + ((w1 + 0.5) % 1) * 34;
        wifiArc1.setAttribute('d', `M ${(455 - r1 * 0.72).toFixed(1)} ${(92 - r1 * 0.35).toFixed(1)} Q 455 ${(92 - r1).toFixed(1)} ${(455 + r1 * 0.72).toFixed(1)} ${(92 - r1 * 0.35).toFixed(1)}`);
        wifiArc1.setAttribute('opacity', ((1 - w1) * 0.9).toFixed(2));
        const w2 = (w1 + 0.5) % 1;
        wifiArc2.setAttribute('d', `M ${(455 - r2 * 0.72).toFixed(1)} ${(92 - r2 * 0.35).toFixed(1)} Q 455 ${(92 - r2).toFixed(1)} ${(455 + r2 * 0.72).toFixed(1)} ${(92 - r2 * 0.35).toFixed(1)}`);
        wifiArc2.setAttribute('opacity', ((1 - w2) * 0.9).toFixed(2));
        adc2Dot.setAttribute('cx', (455 + Math.sin(t * 9) * 18).toFixed(1));
        adc2.setAttribute('opacity', (0.72 + Math.sin(t * 6) * 0.16).toFixed(2));
      } else {
        const p2 = (t * 0.75) % 1;
        adc2Dot.setAttribute('cx', (384 + p2 * 142).toFixed(1));
        adc2.setAttribute('opacity', '0.94');
      }
    }
  };
}

function el5AdcQuantization({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'ADC kuantalama basamakları ve V/LSB');
  let bits = 3;

  svgEl('rect', { x: 70, y: 66, width: 500, height: 176, rx: 10, fill: P.paper, stroke: P.line }, svg);
  const stairPath = svgEl('path', { d: '', fill: 'none', stroke: P.slate, 'stroke-width': 2.6 }, svg);
  const idealLine = svgEl('line', { x1: 86, y1: 226, x2: 554, y2: 82, stroke: P.amber, 'stroke-width': 1.8, 'stroke-dasharray': '5 4' }, svg);
  const dot = svgEl('circle', { cx: 200, cy: 150, r: 5.5, fill: P.coral }, svg);
  const ro = drawReadout(svg, 70, 266, 500, 56, 'Kuantalama adımı (V/LSB)', '', P.slate);

  const sync = () => {
    const levels = Math.min(32, Math.pow(2, bits));
    let d = '';
    for (let i = 0; i < levels; i++) {
      const x0 = 86 + (i / levels) * 468;
      const x1 = 86 + ((i + 1) / levels) * 468;
      const y = 226 - (i / levels) * 144;
      d += `${i === 0 ? 'M' : 'L'} ${x0.toFixed(1)} ${y.toFixed(1)} L ${x1.toFixed(1)} ${y.toFixed(1)} `;
    }
    stairPath.setAttribute('d', d);
    const q = computeAdcQuantization(1.65, 3.3, bits);
    ro.valueEl.textContent = `${bits}-bit (${Math.pow(2, bits)} seviye) · 1 LSB = ${q.lsbMv.toFixed(2)} mV · 1.65 V → kod ${q.code}`;
    idealLine.setAttribute('opacity', '0.8');
  };

  makeSegmented(controlsEl, {
    options: [
      { label: '2-bit', value: 2 },
      { label: '3-bit', value: 3 },
      { label: '4-bit', value: 4 },
      { label: '12-bit (ESP32)', value: 12 }
    ],
    value: bits,
    onChange: (v) => { bits = v; sync(); requestRedraw(); }
  });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const u = (t * 0.25) % 1;
      const lv = Math.min(32, Math.pow(2, bits));
      const qi = Math.floor(u * lv);
      dot.setAttribute('cx', (86 + u * 468).toFixed(1));
      dot.setAttribute('cy', (226 - (qi / lv) * 144).toFixed(1));
    }
  };
}

function el5NoiseMovingAvg({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Gürültülü sinyal ve hareketli ortalama');
  let win = 4;

  svgEl('rect', { x: 64, y: 66, width: 512, height: 176, rx: 10, fill: P.paper, stroke: P.line }, svg);
  const rawPath = svgEl('path', { d: '', fill: 'none', stroke: P.slateSoft, 'stroke-width': 2 }, svg);
  const avgPath = svgEl('path', { d: '', fill: 'none', stroke: P.sage, 'stroke-width': 3 }, svg);
  const ro = drawReadout(svg, 64, 266, 512, 56, 'Hareketli ortalama süzgeci', '', P.sage);

  const renderWave = (phase = 0) => {
    const raw = [];
    for (let i = 0; i < 40; i++) {
      raw.push(50 + Math.sin(i * 0.25 + phase) * 20 + Math.sin(i * 1.9 + phase * 3) * 14);
    }
    const avg = computeMovingAverage(raw, win);
    let dr = '';
    let da = '';
    for (let i = 0; i < raw.length; i++) {
      const x = 80 + (i / (raw.length - 1)) * 480;
      dr += `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${(224 - raw[i] * 1.45).toFixed(1)} `;
      da += `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${(224 - avg[i] * 1.45).toFixed(1)} `;
    }
    rawPath.setAttribute('d', dr);
    avgPath.setAttribute('d', da);
    ro.valueEl.textContent = `Pencere N = ${win} örnek · Açık mavi: ham gürültülü · Yeşil: ortalaması alınmış`;
  };

  makeSlider(controlsEl, { label: 'Ortalama penceresi (N)', min: 1, max: 10, step: 1, value: win, format: (v) => `${v} örnek`, onInput: (v) => { win = v; renderWave(0); requestRedraw(); } });
  renderWave(0);
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      renderWave(t * 1.3);
    }
  };
}

function el5CalibrationOffset({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Sensör ofset ve kazanç kalibrasyonu');
  let offset = 12;

  svgEl('rect', { x: 80, y: 66, width: 480, height: 176, rx: 10, fill: P.paper, stroke: P.line }, svg);
  svgEl('line', { x1: 96, y1: 226, x2: 544, y2: 82, stroke: P.sage, 'stroke-width': 2.6 }, svg);
  const rawLine = svgEl('line', { x1: 96, y1: 210, x2: 544, y2: 66, stroke: P.coral, 'stroke-width': 2.6, 'stroke-dasharray': '6 4' }, svg);
  const dot = svgEl('circle', { cx: 320, cy: 154, r: 6, fill: P.slate }, svg);
  const ro = drawReadout(svg, 80, 266, 480, 56, 'Kalibrasyon kıyası (yeşil: ideal, kırmızı: ham)', '', P.slate);

  const sync = () => {
    rawLine.setAttribute('y1', (226 - offset * 1.6).toFixed(1));
    rawLine.setAttribute('y2', (82 - offset * 1.6).toFixed(1));
    ro.valueEl.textContent = `Ofset hatası: ${offset > 0 ? '+' : ''}${offset} birim · Yazılımda y_kalibre = y_ham − ofset`;
  };
  makeSlider(controlsEl, { label: 'Sıfır noktası kayması', min: -20, max: 25, step: 1, value: offset, format: (v) => `${v > 0 ? '+' : ''}${v}`, onInput: (v) => { offset = v; sync(); requestRedraw(); } });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const u = (t * 0.28) % 1;
      dot.setAttribute('cx', (96 + u * 448).toFixed(1));
      dot.setAttribute('cy', (226 - u * 144).toFixed(1));
    }
  };
}

function el5Adc1Wiring({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'ESP32 ADC1 bölücü bağlantı şeması');
  let active = true;

  drawWirePath(svg, 'M 150 70 L 150 236 M 150 152 L 360 152', P.ink, 2.4);
  drawResistor(svg, 150, 108, 48, 'R_sabit', { vertical: true });
  drawResistor(svg, 150, 198, 48, 'Sensör', { vertical: true });
  drawGround(svg, 150, 236);
  svgEl('rect', { x: 360, y: 100, width: 190, height: 112, rx: 14, fill: P.paper, stroke: P.slate, 'stroke-width': 2.2 }, svg);
  svgText(svg, 455, 148, 'ESP32 ADC1', { size: 13, anchor: 'middle', weight: 700 });
  svgText(svg, 455, 170, 'GPIO34 (≤ 3.3 V)', { size: 11, fill: P.sage, anchor: 'middle' });
  const dots = createDotRunner(svg, [[150, 70], [150, 152], [360, 152]], 7, P.sage, 4.2);
  const ro = drawReadout(svg, 60, 274, 520, 52, 'Bağlantı notu', 'Bölücü gerilimi her koşulda 3.3 V altında kalmalı.', P.sage);
  makeToggle(controlsEl, { label: 'Sinyal akışını göster', checked: active, onChange: (v) => { active = v; ro.valueEl.textContent = v ? 'Ölçüm sinyali ADC1 pinine ulaşıyor.' : 'Sinyal durduruldu.'; requestRedraw(); } });
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      dots.update(t * 0.4, active);
    }
  };
}

/* =========================== M6: AKTÜATÖRLER =========================== */

function el6DcMotorInside({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'DC motor içi: manyetik alan ve tork');
  let voltage = 6;

  svgEl('rect', { x: 110, y: 100, width: 64, height: 120, rx: 10, fill: P.coralSoft, stroke: P.coral, 'stroke-width': 2 }, svg);
  svgEl('rect', { x: 466, y: 100, width: 64, height: 120, rx: 10, fill: P.slateSoft, stroke: P.slate, 'stroke-width': 2 }, svg);
  svgText(svg, 142, 164, 'N', { size: 22, anchor: 'middle', fill: P.coral, weight: 700 });
  svgText(svg, 498, 164, 'S', { size: 22, anchor: 'middle', fill: P.slate, weight: 700 });
  [0, 1, 2].map((i) => svgEl('line', { x1: 180, y1: 126 + i * 34, x2: 460, y2: 126 + i * 34, stroke: P.line, 'stroke-width': 1.6, 'stroke-dasharray': '6 5' }, svg));

  const rotorG = svgEl('g', { transform: 'translate(320,160)' }, svg);
  svgEl('circle', { cx: 0, cy: 0, r: 58, fill: P.paper, stroke: P.ink, 'stroke-width': 2.2 }, rotorG);
  svgEl('rect', { x: -46, y: -12, width: 92, height: 24, rx: 6, fill: P.amberSoft, stroke: P.amber, 'stroke-width': 2.5 }, rotorG);
  svgEl('circle', { cx: 0, cy: 0, r: 9, fill: P.ink }, rotorG);

  const ro = drawReadout(svg, 60, 266, 520, 56, 'Motor durumu (kalkışta geri EMF sıfır)', '', P.slate);
  const sync = () => {
    ro.valueEl.textContent = `Uygulanan: ${voltage.toFixed(1)} V · ${Math.abs(voltage) < 0.2 ? 'Duruyor' : voltage > 0 ? 'İleri dönüş (tork > 0)' : 'Ters dönüş (kutup ters)'}`;
  };
  makeSlider(controlsEl, { label: 'Motor gerilimi', min: -12, max: 12, step: 1, value: voltage, format: (v) => `${v} V`, onInput: (v) => { voltage = v; sync(); requestRedraw(); } });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const deg = (t * voltage * 24) % 360;
      rotorG.setAttribute('transform', `translate(320,160) rotate(${deg.toFixed(1)})`);
    }
  };
}

function el6CommonGroundPower({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Ayrı motor beslemesi ve ortak toprak');
  let commonGnd = true;

  svgEl('rect', { x: 64, y: 100, width: 150, height: 100, rx: 12, fill: P.paper, stroke: P.slate, 'stroke-width': 2 }, svg);
  svgText(svg, 139, 154, 'ESP32 (3.3 V)', { size: 12, anchor: 'middle', weight: 700 });
  svgEl('rect', { x: 426, y: 100, width: 150, height: 100, rx: 12, fill: P.amberSoft, stroke: P.amber, 'stroke-width': 2 }, svg);
  svgText(svg, 501, 154, 'Motor + Sürücü', { size: 12, anchor: 'middle', weight: 700 });
  drawWirePath(svg, 'M 214 134 L 426 134', P.slate, 2.4);
  svgText(svg, 320, 124, 'Sinyal (PWM / Yön)', { size: 10.5, fill: P.slate, anchor: 'middle' });
  const gndWire = drawWirePath(svg, 'M 139 200 L 139 236 L 501 236 L 501 200', P.sage, 3);
  const gndDots = createDotRunner(svg, [[501, 200], [501, 236], [139, 236], [139, 200]], 7, P.sage, 4);
  const ro = drawReadout(svg, 64, 274, 512, 56, 'Referans hattı', '', P.sage);

  const sync = () => {
    gndWire.setAttribute('stroke', commonGnd ? P.sage : P.coral);
    gndWire.setAttribute('stroke-dasharray', commonGnd ? 'none' : '8 10');
    ro.valueEl.textContent = commonGnd
      ? 'Ortak GND bağlı: iki kaynak aynı 0 V referansını paylaşır'
      : 'Hata: ortak GND kopuk, kontrol sinyali kararsızlaşır';
    ro.valueEl.setAttribute('fill', commonGnd ? P.sage : P.coral);
  };
  makeToggle(controlsEl, { label: 'Ortak GND bağlı', checked: commonGnd, onChange: (v) => { commonGnd = v; sync(); requestRedraw(); } });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      gndDots.update(t * 0.4, commonGnd);
    }
  };
}

function el6PwmMotor({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'PWM görev oranı ve ortalama gerilim');
  let duty = 50;

  svgEl('rect', { x: 64, y: 74, width: 512, height: 146, rx: 10, fill: P.paper, stroke: P.line }, svg);
  const wave = svgEl('path', { d: '', fill: 'none', stroke: P.slate, 'stroke-width': 2.8 }, svg);
  const avgLine = svgEl('line', { x1: 72, y1: 147, x2: 568, y2: 147, stroke: P.amber, 'stroke-width': 2.2, 'stroke-dasharray': '6 4' }, svg);
  const cursor = svgEl('circle', { cx: 100, cy: 140, r: 5.5, fill: P.sage }, svg);
  const ro = drawReadout(svg, 64, 256, 512, 58, 'Ortalama gerilim (12 V besleme)', '', P.slate);

  const sync = () => {
    const p = computePwmAverage(12, duty);
    let d = '';
    const cyc = 4;
    const cw = 496 / cyc;
    for (let i = 0; i < cyc; i++) {
      const x0 = 72 + i * cw;
      const xOn = x0 + (duty / 100) * cw;
      const x1 = x0 + cw;
      d += `${i === 0 ? 'M' : 'L'} ${x0.toFixed(1)} 200 L ${x0.toFixed(1)} 94 L ${xOn.toFixed(1)} 94 L ${xOn.toFixed(1)} 200 L ${x1.toFixed(1)} 200 `;
    }
    wave.setAttribute('d', d);
    const yAvg = 200 - (duty / 100) * 106;
    avgLine.setAttribute('y1', yAvg.toFixed(1));
    avgLine.setAttribute('y2', yAvg.toFixed(1));
    ro.valueEl.textContent = `Görev oranı (Duty): %${duty} · V_ort ≈ ${p.vAvg.toFixed(2)} V`;
  };
  makeSlider(controlsEl, { label: 'Görev oranı (Duty)', min: 5, max: 95, step: 5, value: duty, format: (v) => `%${v}`, onInput: (v) => { duty = v; sync(); requestRedraw(); } });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const u = (t * 0.35) % 1;
      const local = (u * 4) % 1;
      cursor.setAttribute('cx', (72 + u * 496).toFixed(1));
      cursor.setAttribute('cy', local < duty / 100 ? '94' : '200');
    }
  };
}

function el6HBridgeSwitches({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, '4 anahtarlı H-köprü yön ve kısa devre');
  let state = 'forward';

  drawWirePath(svg, 'M 180 74 L 460 74 M 180 230 L 460 230 M 180 74 L 180 230 M 460 74 L 460 230 M 180 152 L 460 152', P.ink, 2.2);
  svgEl('circle', { cx: 320, cy: 152, r: 28, fill: P.amberSoft, stroke: P.amber, 'stroke-width': 2.2 }, svg);
  svgText(svg, 320, 157, 'M', { size: 16, anchor: 'middle', weight: 700 });
  const s1 = svgEl('rect', { x: 164, y: 98, width: 32, height: 26, rx: 6, fill: P.paper, stroke: P.line }, svg);
  const s2 = svgEl('rect', { x: 444, y: 98, width: 32, height: 26, rx: 6, fill: P.paper, stroke: P.line }, svg);
  const s3 = svgEl('rect', { x: 164, y: 180, width: 32, height: 26, rx: 6, fill: P.paper, stroke: P.line }, svg);
  const s4 = svgEl('rect', { x: 444, y: 180, width: 32, height: 26, rx: 6, fill: P.paper, stroke: P.line }, svg);
  const dots = createDotRunner(svg, [[180, 74], [180, 152], [460, 152], [460, 230]], 8, P.sage, 4.4);
  const ro = drawReadout(svg, 60, 268, 520, 56, 'H-köprü durumu', '', P.sage);

  const sync = () => {
    const res = evaluateHBridgeState(state);
    [
      [s1, res.switches.s1],
      [s2, res.switches.s2],
      [s3, res.switches.s3],
      [s4, res.switches.s4]
    ].forEach(([el, on]) => {
      el.setAttribute('fill', on ? (res.safe ? P.sage : P.coral) : P.paper);
    });
    ro.valueEl.textContent = `${res.direction} · ${res.detail}`;
    ro.valueEl.setAttribute('fill', res.safe ? P.sage : P.coral);
    return res;
  };

  makeSegmented(controlsEl, {
    options: [
      { label: 'İleri', value: 'forward' },
      { label: 'Geri', value: 'reverse' },
      { label: 'Serbest', value: 'coast' },
      { label: 'Kısa devre', value: 'shoot_through' }
    ],
    value: state,
    onChange: (v) => { state = v; sync(); requestRedraw(); }
  });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      dots.update(t * (state === 'reverse' ? -0.45 : 0.45), state === 'forward' || state === 'reverse');
    }
  };
}

function el6ServoStep({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, '50 Hz servo darbe genişliği ve step motor');
  let mode = 'servo';
  let pulseMs = 1.5;

  const armG = svgEl('g', { transform: 'translate(170,164)' }, svg);
  svgEl('circle', { cx: 0, cy: 0, r: 54, fill: P.paper, stroke: P.slate, 'stroke-width': 2 }, armG);
  svgEl('rect', { x: -10, y: -86, width: 20, height: 92, rx: 10, fill: P.amber, stroke: P.ink, 'stroke-width': 1.5 }, armG);

  svgEl('rect', { x: 290, y: 106, width: 274, height: 112, rx: 10, fill: P.paper, stroke: P.line }, svg);
  const pulseRect = svgEl('rect', { x: 318, y: 136, width: 90, height: 50, rx: 5, fill: P.slate }, svg);
  svgText(svg, 427, 206, '20 ms periyot (50 Hz)', { size: 11, fill: P.muted, anchor: 'middle' });
  const ro = drawReadout(svg, 60, 266, 520, 56, 'Servo açısı / step adımı', '', P.slate);

  const sync = () => {
    if (mode === 'servo') {
      const sv = computeServoAngle(pulseMs, 20);
      pulseRect.setAttribute('width', (20 + (pulseMs - 1) * 80).toFixed(1));
      ro.valueEl.textContent = `Darbe: ${pulseMs.toFixed(2)} ms · Açı: ${sv.angleDeg.toFixed(0)}° (duty %${sv.dutyPct.toFixed(1)})`;
    } else {
      ro.valueEl.textContent = 'Step motor: 4 bobin sırayla enerjilenerek kesin adımlarla döner';
    }
  };
  makeSegmented(controlsEl, {
    options: [
      { label: 'Servo (50 Hz)', value: 'servo' },
      { label: 'Step motor', value: 'step' }
    ],
    value: mode,
    onChange: (v) => { mode = v; sync(); requestRedraw(); }
  });
  makeSlider(controlsEl, { label: 'Servo darbe süresi', min: 1.0, max: 2.0, step: 0.1, value: pulseMs, format: (v) => `${v.toFixed(1)} ms`, onInput: (v) => { pulseMs = v; sync(); requestRedraw(); } });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      if (mode === 'servo') {
        const sv = computeServoAngle(pulseMs, 20);
        const deg = -90 + sv.angleDeg + Math.sin(t * 2.2) * 3;
        armG.setAttribute('transform', `translate(170,164) rotate(${deg.toFixed(1)})`);
      } else {
        const deg = Math.floor(t * 2) * 45;
        armG.setAttribute('transform', `translate(170,164) rotate(${deg})`);
      }
    }
  };
}

/* =========================== ESP32 (DERS 0–3) =========================== */

function d0AtomFlow({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'İletkende serbest elektron akışı');
  let v = 5;
  svgEl('rect', { x: 80, y: 120, width: 480, height: 84, rx: 16, fill: P.paper, stroke: P.slate, 'stroke-width': 2.2 }, svg);
  const dots = createDotRunner(svg, [[92, 162], [548, 162]], 12, P.slate, 5.2);
  const ro = drawReadout(svg, 80, 248, 480, 56, 'Akım (I) sürüklenme hızı', '', P.slate);
  const sync = () => {
    const m = computeOhm(v, 330);
    ro.valueEl.textContent = `${v.toFixed(1)} V / 330 Ω ≈ ${m.currentMa.toFixed(1)} mA`;
  };
  makeSlider(controlsEl, { label: 'Gerilim', min: 1, max: 12, step: 0.5, value: v, format: (x) => `${x.toFixed(1)} V`, onInput: (x) => { v = x; sync(); requestRedraw(); } });
  sync();
  canvasEl.appendChild(svg);
  return { tick: (t) => dots.update(t * (0.08 + v * 0.06), true) };
}

function d1CpuCycle({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Mikrodenetleyici Fetch-Decode-Execute döngüsü');
  let speed = 1;
  const blocks = [
    ['Flash', 'Kalıcı kod'],
    ['Fetch', 'Komutu al'],
    ['Decode', 'Çöz'],
    ['Execute', 'Çalıştır'],
    ['GPIO', 'Çıkış / LED']
  ];
  const rects = blocks.map(([a, b], i) => {
    const x = 52 + i * 112;
    const r = svgEl('rect', { x, y: 118, width: 92, height: 96, rx: 12, fill: P.paper, stroke: P.slate, 'stroke-width': 2 }, svg);
    svgText(svg, x + 46, 160, a, { size: 12, anchor: 'middle', weight: 700 });
    svgText(svg, x + 46, 180, b, { size: 10, fill: P.muted, anchor: 'middle' });
    if (i < 4) drawWirePath(svg, `M ${x + 92} 166 L ${x + 112} 166`, P.ink, 2);
    return r;
  });
  const ro = drawReadout(svg, 60, 260, 520, 56, 'Komut döngüsü', 'Elektrik kesilse de program Flash bellekte kalır.', P.slate);
  makeSlider(controlsEl, { label: 'Saat hızı', min: 0.5, max: 3, step: 0.5, value: speed, format: (x) => `${x.toFixed(1)}×`, onInput: (x) => { speed = x; requestRedraw(); } });
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const idx = Math.floor(t * speed * 1.3) % 5;
      rects.forEach((r, i) => {
        r.setAttribute('fill', i === idx ? P.amberSoft : P.paper);
        r.setAttribute('stroke', i === idx ? P.amber : P.slate);
      });
      ro.valueEl.textContent = `Aşama ${idx + 1}/5: ${blocks[idx][0]} (${blocks[idx][1]})`;
    }
  };
}

function d1ClockWave({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Kare dalga saat sinyali');
  let freq = 2;
  svgEl('rect', { x: 64, y: 74, width: 512, height: 152, rx: 10, fill: P.paper, stroke: P.line }, svg);
  const path = svgEl('path', { d: '', fill: 'none', stroke: P.slate, 'stroke-width': 2.8 }, svg);
  const cursor = svgEl('circle', { cx: 80, cy: 100, r: 6, fill: P.amber }, svg);
  const ro = drawReadout(svg, 64, 258, 512, 56, 'Saat temposu', '', P.slate);
  const draw = (ph = 0) => {
    let d = '';
    const n = Math.round(freq * 4);
    const w = 496 / n;
    for (let i = 0; i < n; i++) {
      const x0 = 72 + i * w;
      d += `${i === 0 ? 'M' : 'L'} ${x0.toFixed(1)} 200 L ${x0.toFixed(1)} 102 L ${(x0 + w / 2).toFixed(1)} 102 L ${(x0 + w / 2).toFixed(1)} 200 L ${(x0 + w).toFixed(1)} 200 `;
    }
    path.setAttribute('d', d);
    const u = ph % 1;
    cursor.setAttribute('cx', (72 + u * 496).toFixed(1));
    cursor.setAttribute('cy', ((u * n) % 1) < 0.5 ? '102' : '200');
    ro.valueEl.textContent = `Frekans çarpanı: ${freq.toFixed(1)}× (${n} darbe ekranda)`;
  };
  makeSlider(controlsEl, { label: 'Tempo', min: 1, max: 3, step: 0.5, value: freq, format: (x) => `${x.toFixed(1)}×`, onInput: (x) => { freq = x; draw(0); requestRedraw(); } });
  draw(0);
  canvasEl.appendChild(svg);
  return { tick: (t) => draw(t * 0.25) };
}

function d1MemoryGpio({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Bellek bitleri ve GPIO LED çıkışı');
  const bits = [1, 0, 1, 0];
  const leds = bits.map((_, i) => drawLed(svg, 152 + i * 112, 168, P.sage, `GPIO ${i + 1}`));
  const ro = drawReadout(svg, 80, 260, 480, 56, 'Bellek → GPIO durumu', '1010', P.sage);
  const sync = () => {
    leds.forEach((l, i) => {
      l.body.setAttribute('fill', bits[i] ? P.sage : P.stone);
      l.glow.setAttribute('opacity', bits[i] ? '0.28' : '0');
    });
    ro.valueEl.textContent = `Register bitleri: [${bits.join(' ')}] → Aktif LED: ${bits.filter(Boolean).length}`;
  };
  [0, 1, 2, 3].forEach((i) => {
    makeToggle(controlsEl, {
      label: `Bit ${i + 1}`,
      checked: Boolean(bits[i]),
      onChange: (v) => { bits[i] = v ? 1 : 0; sync(); requestRedraw(); }
    });
  });
  sync();
  canvasEl.appendChild(svg);
  return {
    tick(t) {
      leds.forEach((l, i) => {
        if (bits[i]) l.glow.setAttribute('opacity', (0.2 + Math.sin(t * 3 + i) * 0.1).toFixed(2));
      });
    }
  };
}

function d2UartFrame({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'UART 8N1 çerçeve diyagramı');
  let ch = 'A';
  const rects = Array.from({ length: 10 }, (_, i) =>
    svgEl('rect', { x: 64 + i * 52, y: 112, width: 46, height: 108, rx: 6, fill: P.paper, stroke: P.line }, svg)
  );
  const cursor = svgEl('rect', { x: 64, y: 104, width: 46, height: 124, rx: 6, fill: 'none', stroke: P.amber, 'stroke-width': 2.5 }, svg);
  const ro = drawReadout(svg, 64, 256, 512, 56, 'UART 115200 baud (8N1)', '', P.slate);
  const sync = () => {
    const f = encodeUartFrame(ch);
    f.frameBits.forEach((b, i) => {
      rects[i].setAttribute('fill', i === 0 ? P.coralSoft : i === 9 ? P.sageSoft : b ? P.slate : P.paper);
    });
    ro.valueEl.textContent = `'${f.char}' (ASCII ${f.ascii}) · Start(0) + 8 bit + Stop(1) · bit ≈ ${f.bitDurationUs} µs`;
  };
  makeSegmented(controlsEl, {
    options: ['A', 'B', 'K', '1'].map((c) => ({ label: `'${c}'`, value: c })),
    value: ch,
    onChange: (c) => { ch = c; sync(); requestRedraw(); }
  });
  sync();
  canvasEl.appendChild(svg);
  return {
    tick(t) {
      const idx = Math.floor(t * 2.2) % 10;
      cursor.setAttribute('x', String(64 + idx * 52));
    }
  };
}

function d2WirelessMod({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Kablosuz taşıyıcı dalga ve modülasyon');
  let modOn = true;
  svgEl('rect', { x: 64, y: 78, width: 512, height: 150, rx: 10, fill: P.paper, stroke: P.line }, svg);
  const wave = svgEl('path', { d: '', fill: 'none', stroke: P.slate, 'stroke-width': 2.5 }, svg);
  const ro = drawReadout(svg, 64, 258, 512, 56, 'Radyo yayılımı', 'Veri taşıyıcı dalgaya bindirildi', P.slate);
  makeToggle(controlsEl, { label: 'Veri modülasyonu aktif', checked: modOn, onChange: (v) => { modOn = v; ro.valueEl.textContent = v ? 'Veri taşıyıcı dalgaya bindirildi' : 'Sadece boş taşıyıcı dalga'; requestRedraw(); } });
  canvasEl.appendChild(svg);
  return {
    tick(t) {
      let d = '';
      for (let i = 0; i <= 90; i++) {
        const u = i / 90;
        const env = modOn ? (0.45 + 0.55 * (Math.sin(u * Math.PI * 4 - t * 2) > 0 ? 1 : 0.25)) : 1;
        const y = 153 - Math.sin(u * Math.PI * 22 - t * 5) * 48 * env;
        d += `${i === 0 ? 'M' : 'L'} ${(76 + u * 488).toFixed(1)} ${y.toFixed(1)} `;
      }
      wave.setAttribute('d', d);
    }
  };
}

function d3SystemChain({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'ESP32 uçtan uca güç, veri ve GPIO yolu');
  let pathKind = 'power';
  const blocks = ['USB 5 V', 'Regülatör / UART', 'ESP32 Modül', 'LED / Pin'];
  const rects = blocks.map((b, i) => {
    const x = 48 + i * 144;
    const r = svgEl('rect', { x, y: 120, width: 112, height: 84, rx: 12, fill: P.paper, stroke: P.slate, 'stroke-width': 2 }, svg);
    svgText(svg, x + 56, 166, b, { size: 11.5, anchor: 'middle', weight: 600 });
    if (i < 3) drawWirePath(svg, `M ${x + 112} 162 L ${x + 144} 162`, P.ink, 2.2);
    return r;
  });
  const dots = createDotRunner(svg, [[104, 162], [536, 162]], 8, P.amber, 4.8);
  const ro = drawReadout(svg, 60, 260, 520, 56, 'Aktif yol', '', P.amber);
  const sync = () => {
    const c = pathKind === 'power' ? P.amber : pathKind === 'data' ? P.slate : P.sage;
    dots.dots.forEach((d) => d.setAttribute('fill', c));
    ro.valueEl.textContent = pathKind === 'power' ? 'Güç yolu: 5 V → 3.3 V → modül' : pathKind === 'data' ? 'Veri yolu: USB → UART → Flash' : 'GPIO yolu: İşlemci → direnç → LED';
    ro.valueEl.setAttribute('fill', c);
  };
  makeSegmented(controlsEl, {
    options: [
      { label: 'Güç', value: 'power' },
      { label: 'Veri', value: 'data' },
      { label: 'GPIO', value: 'gpio' }
    ],
    value: pathKind,
    onChange: (v) => { pathKind = v; sync(); requestRedraw(); }
  });
  sync();
  canvasEl.appendChild(svg);
  return {
    tick(t) {
      dots.update(t * 0.38, true);
      const hi = Math.floor(t * 1.4) % 4;
      rects.forEach((r, i) => r.setAttribute('stroke-width', i === hi ? '3' : '1.8'));
    }
  };
}

export const ELEKTRONIK_VISUALS = {
  el1_passive_cutaways: el1PassiveCutaways,
  el1_cap_decoupling: el1CapDecoupling,
  el1_ferrite_pot_fuse: el1FerritePotFuse,
  el1_resistor_tolerance_band: el1ResistorToleranceBand,
  el2_pn_junction: el2PnJunction,
  el2_led_photons: el2LedPhotons,
  el2_diode_iv_zener: el2DiodeIvZener,
  el3_gpio_limit: el3GpioLimit,
  el3_bjt_switch: el3BjtSwitch,
  el3_mosfet_channel: el3MosfetChannel,
  el3_flyback_wiring: el3FlybackWiring,
  el4_linear_heat: el4LinearHeat,
  el4_buck_switching: el4BuckSwitching,
  el4_linear_vs_buck: el4LinearVsBuck,
  el4_usb_battery_safety: el4UsbBatterySafety,
  el5_sensor_chain: el5SensorChain,
  el5_ntc_ldr_lm35_ds18b20: el5NtcLdrLm35Ds18b20,
  el5_ultrasonic_sim: el5UltrasonicSim,
  el5_pir_hall_imu: el5PirHallImu,
  el5_esp32_adc_notes: el5Esp32AdcNotes,
  el5_adc_quantization: el5AdcQuantization,
  el5_noise_moving_avg: el5NoiseMovingAvg,
  el5_calibration_offset: el5CalibrationOffset,
  el5_adc1_wiring: el5Adc1Wiring,
  el6_dc_motor_inside: el6DcMotorInside,
  el6_common_ground_power: el6CommonGroundPower,
  el6_pwm_motor: el6PwmMotor,
  el6_hbridge_switches: el6HBridgeSwitches,
  el6_servo_step: el6ServoStep,
  d0_atom_flow: d0AtomFlow,
  d1_cpu_cycle: d1CpuCycle,
  d1_clock_wave: d1ClockWave,
  d1_memory_gpio: d1MemoryGpio,
  d2_uart_frame: d2UartFrame,
  d2_wireless_mod: d2WirelessMod,
  d3_system_chain: d3SystemChain
};
