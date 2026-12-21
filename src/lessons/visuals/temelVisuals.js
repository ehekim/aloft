/**
 * Aloft — Temel Elektrik (E1–E5) Konuya Özel SVG Görsel ve Animasyon Kütüphanesi
 *
 * Her görsel:
 *  (a) Nesneyi/kesiti çizer
 *  (b) Fiziksel mekanizmayı tek ortak rAF döngüsünde canlandırır
 *  (c) Kullanıcı kontrolüyle (kaydırıcı/anahtar/sekme) mevcut saf hesapları canlı günceller
 */

import { computeOhm } from '../widgets/waterOhmWidget.js';
import { convertSiPrefix } from '../widgets/temel/siPrefixWidget.js';
import { evaluateMultimeterWiring } from '../widgets/temel/multimeterFaultWidget.js';
import { decodeResistorBands, combineResistors } from '../widgets/temel/resistorColorWidget.js';
import { evaluateResistorPower } from '../widgets/temel/powerHeatWidget.js';
import { solveKclKvlCircuit } from '../widgets/temel/kclKvlWidget.js';
import { computeLoadedDivider } from '../widgets/temel/loadedDividerWidget.js';
import { computeBatterySag } from '../widgets/temel/batteryInternalRWidget.js';
import { computeRcResponse } from '../widgets/temel/rcCurveWidget.js';
import { computeInductorSpike } from '../widgets/temel/inductorSpikeWidget.js';
import { computeAcSineMetrics } from '../widgets/temel/acSineWidget.js';
import { computeRcLowPass } from '../widgets/temel/rcFilterWidget.js';
import {
  VIS_PALETTE as P,
  svgEl,
  svgText,
  createSvgStage,
  drawReadout,
  drawBattery,
  drawResistor,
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

/* =========================== E1: BÜYÜKLÜKLER & GÜVENLİK =========================== */

function e1AtomConductor({ canvasEl, controlsEl, params, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Atom, serbest elektron ve iletken/yalıtkan kıyası');
  let mode = params.mode === 'insulator' ? 'insulator' : 'conductor';
  let voltageV = 5;

  // Üst: Atom ve yörüngeler
  const atomG = svgEl('g', { transform: 'translate(145,112)' }, svg);
  svgEl('circle', { cx: 0, cy: 0, r: 58, fill: 'none', stroke: P.line, 'stroke-width': 1.5, 'stroke-dasharray': '4 4' }, atomG);
  svgEl('circle', { cx: 0, cy: 0, r: 34, fill: 'none', stroke: P.slateSoft, 'stroke-width': 1.4 }, atomG);
  svgEl('circle', { cx: 0, cy: 0, r: 16, fill: P.amber }, atomG);
  svgText(atomG, 0, 4, '+', { size: 15, fill: '#fff', anchor: 'middle', weight: 700 });
  const orbE1 = svgEl('circle', { cx: 34, cy: 0, r: 5, fill: P.slate }, atomG);
  const orbE2 = svgEl('circle', { cx: -58, cy: 0, r: 5.5, fill: P.sage }, atomG);
  svgText(svg, 145, 194, 'Çekirdek (+) ve değerlik elektronları (−)', { size: 11, fill: P.muted, anchor: 'middle' });

  // Alt: Malzeme kesiti (iletken vs yalıtkan)
  svgText(svg, 320, 226, 'Malzeme içi kesit (temsili)', { size: 11.5, fill: P.ink, anchor: 'middle', weight: 600 });
  const bar = svgEl('rect', { x: 80, y: 242, width: 480, height: 68, rx: 14, fill: P.paper, stroke: P.slate, 'stroke-width': 2 }, svg);
  const cores = [];
  for (let i = 0; i < 6; i++) {
    const cx = 128 + i * 76;
    const c = svgEl('circle', { cx, cy: 276, r: 11, fill: P.amberSoft, stroke: P.amber, 'stroke-width': 1.5 }, svg);
    svgText(svg, cx, 280, '+', { size: 11, fill: P.amber, anchor: 'middle', weight: 700 });
    cores.push(c);
  }
  const electrons = [];
  for (let i = 0; i < 14; i++) {
    electrons.push({
      el: svgEl('circle', { cx: 100 + i * 32, cy: 256 + (i % 3) * 20, r: 4.5, fill: P.slate }, svg),
      row: i % 3,
      seed: i / 14
    });
  }

  const roMode = drawReadout(svg, 330, 56, 230, 52, 'Malzeme davranışı', 'Serbest elektronlar akar', P.sage);
  const roField = drawReadout(svg, 330, 122, 230, 52, 'Elektrik alanı / sürüklenme', '5.0 V · Hızlı akış', P.slate);
  svgText(svg, 80, 334, 'Elektron akışı (− → +)', { size: 10.5, fill: P.slate });
  svgText(svg, 560, 334, 'Klasik akım (+ → −) ters yönde', { size: 10.5, fill: P.muted, anchor: 'end' });

  const syncLabels = () => {
    const isCond = mode === 'conductor';
    bar.setAttribute('stroke', isCond ? P.slate : P.stone);
    roMode.valueEl.textContent = isCond ? 'İletken: serbest yük akar' : 'Yalıtkan: elektron bağlı';
    roMode.valueEl.setAttribute('fill', isCond ? P.sage : P.coral);
    roField.valueEl.textContent = isCond
      ? `${voltageV.toFixed(1)} V · Sürüklenme var`
      : `${voltageV.toFixed(1)} V · Akış yok`;
  };

  makeSegmented(controlsEl, {
    options: [
      { label: 'İletken (bakır)', value: 'conductor' },
      { label: 'Yalıtkan (plastik)', value: 'insulator' }
    ],
    value: mode,
    onChange: (v) => {
      mode = v;
      syncLabels();
      requestRedraw();
    }
  });
  makeSlider(controlsEl, {
    label: 'Uygulanan gerilim',
    min: 0,
    max: 12,
    step: 0.5,
    value: voltageV,
    format: (v) => `${v.toFixed(1)} V`,
    onInput: (v) => {
      voltageV = v;
      syncLabels();
      requestRedraw();
    }
  });
  syncLabels();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const a1 = t * 1.9;
      orbE1.setAttribute('cx', (Math.cos(a1) * 34).toFixed(1));
      orbE1.setAttribute('cy', (Math.sin(a1) * 34).toFixed(1));
      const a2 = -t * 1.1;
      orbE2.setAttribute('cx', (Math.cos(a2) * 58).toFixed(1));
      orbE2.setAttribute('cy', (Math.sin(a2) * 58).toFixed(1));

      const isCond = mode === 'conductor';
      const drift = isCond ? voltageV * 0.085 : 0;
      for (let i = 0; i < electrons.length; i++) {
        const item = electrons[i];
        if (isCond) {
          const u = ((item.seed + t * drift) % 1 + 1) % 1;
          const x = 96 + u * 448;
          const y = 256 + item.row * 20 + Math.sin(t * 4 + i * 1.3) * 3;
          item.el.setAttribute('cx', x.toFixed(1));
          item.el.setAttribute('cy', y.toFixed(1));
          item.el.setAttribute('fill', P.slate);
        } else {
          const homeX = 128 + (i % 6) * 76 + Math.cos(t * 5 + i) * 3.5;
          const homeY = 276 + (i < 6 ? -16 : i < 12 ? 16 : 0) + Math.sin(t * 5 + i) * 3.5;
          item.el.setAttribute('cx', homeX.toFixed(1));
          item.el.setAttribute('cy', homeY.toFixed(1));
          item.el.setAttribute('fill', P.coral);
        }
      }
    }
  };
}

function e1ViPower({ canvasEl, controlsEl, params, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Gerilim, akım, direnç ve güç benzetmesi');
  let voltageV = Number(params.voltageV ?? 5);
  let resistanceOhm = Number(params.resistanceOhm ?? 330);

  // Su deposu (gerilim) + vana (direnç)
  svgEl('rect', { x: 46, y: 80, width: 88, height: 150, rx: 8, fill: P.paper, stroke: P.slate, 'stroke-width': 2 }, svg);
  const waterRect = svgEl('rect', { x: 50, y: 150, width: 80, height: 76, rx: 4, fill: P.slateSoft, opacity: 0.85 }, svg);
  svgText(svg, 90, 68, 'Basınç (V)', { size: 11.5, anchor: 'middle', fill: P.slate, weight: 600 });
  svgEl('rect', { x: 134, y: 184, width: 224, height: 34, rx: 6, fill: P.paper, stroke: P.line, 'stroke-width': 1.8 }, svg);
  const gateTop = svgEl('rect', { x: 230, y: 184, width: 32, height: 10, rx: 2, fill: P.amber }, svg);
  const gateBot = svgEl('rect', { x: 230, y: 208, width: 32, height: 10, rx: 2, fill: P.amber }, svg);
  svgText(svg, 246, 174, 'Daralma (R)', { size: 11, anchor: 'middle', fill: P.amber, weight: 600 });
  const waterDots = createDotRunner(
    svg,
    [
      [138, 201],
      [352, 201]
    ],
    8,
    P.slate,
    4.5
  );

  // Eşdeğer elektrik devresi
  svgText(svg, 495, 68, 'Elektrik devresi', { size: 11.5, anchor: 'middle', fill: P.ink, weight: 600 });
  drawWirePath(svg, 'M 420 110 L 570 110 L 570 230 L 420 230 Z', P.ink, 2.2);
  drawBattery(svg, 420, 170, 'V');
  const res = drawResistor(svg, 495, 110, 76, 'R');
  const elecDots = createDotRunner(
    svg,
    [
      [420, 110],
      [570, 110],
      [570, 230],
      [420, 230],
      [420, 110]
    ],
    10,
    P.amber,
    3.6
  );

  const roV = drawReadout(svg, 46, 268, 130, 56, 'Gerilim (V)', '5.0 V', P.slate);
  const roR = drawReadout(svg, 190, 268, 130, 56, 'Direnç (R)', '330 Ω', P.amber);
  const roI = drawReadout(svg, 334, 268, 130, 56, 'Akım (I = V/R)', '15.15 mA', P.sage);
  const roP = drawReadout(svg, 478, 268, 120, 56, 'Güç (P = V·I)', '75.8 mW', P.coral);

  const sync = () => {
    const resObj = computeOhm(voltageV, resistanceOhm);
    const levelH = Math.max(18, (voltageV / 12) * 138);
    waterRect.setAttribute('y', (226 - levelH).toFixed(1));
    waterRect.setAttribute('height', levelH.toFixed(1));
    const choke = Math.min(13.5, Math.max(2, (resistanceOhm / 2000) * 13.5));
    gateTop.setAttribute('height', choke.toFixed(1));
    gateBot.setAttribute('y', (218 - choke).toFixed(1));
    gateBot.setAttribute('height', choke.toFixed(1));
    res.body.setAttribute('fill', resObj.powerW > 0.25 ? P.coralSoft : P.amberSoft);

    roV.valueEl.textContent = `${voltageV.toFixed(1)} V`;
    roR.valueEl.textContent = `${resistanceOhm} Ω`;
    roI.valueEl.textContent = `${resObj.currentMa.toFixed(2)} mA`;
    roP.valueEl.textContent =
      resObj.powerW >= 1 ? `${resObj.powerW.toFixed(2)} W` : `${(resObj.powerW * 1000).toFixed(1)} mW`;
    return resObj;
  };

  makeSlider(controlsEl, {
    label: 'Gerilim (V)',
    min: 1,
    max: 12,
    step: 0.5,
    value: voltageV,
    format: (v) => `${v.toFixed(1)} V`,
    onInput: (v) => {
      voltageV = v;
      sync();
      requestRedraw();
    }
  });
  makeSlider(controlsEl, {
    label: 'Direnç (R)',
    min: 100,
    max: 2000,
    step: 50,
    value: resistanceOhm,
    format: (v) => `${v} Ω`,
    onInput: (v) => {
      resistanceOhm = v;
      sync();
      requestRedraw();
    }
  });

  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const m = computeOhm(voltageV, resistanceOhm);
      const spd = Math.min(1.15, Math.max(0.08, m.currentMa * 0.018));
      waterDots.update(t * spd, true);
      elecDots.update(t * spd * 0.6, true);
    }
  };
}

function e1DcAc({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'DC ve AC akış yönü kıyası');
  let mode = 'both';
  let freqHz = 1.2;

  svgText(svg, 56, 56, 'Doğru Akım (DC) — sabit yön', { size: 12.5, fill: P.amber, weight: 600 });
  svgEl('rect', { x: 56, y: 72, width: 250, height: 84, rx: 10, fill: P.paper, stroke: P.line }, svg);
  drawWirePath(svg, 'M 72 114 L 290 114', P.amber, 2.5);
  const dcDots = createDotRunner(
    svg,
    [
      [72, 114],
      [290, 114]
    ],
    7,
    P.amber,
    5
  );
  const dcPlot = svgEl('path', { d: 'M 334 100 L 584 100', fill: 'none', stroke: P.amber, 'stroke-width': 2.8 }, svg);
  svgEl('line', { x1: 334, y1: 126, x2: 584, y2: 126, stroke: P.line, 'stroke-width': 1, 'stroke-dasharray': '4 4' }, svg);
  const dcCursor = svgEl('circle', { cx: 334, cy: 100, r: 5, fill: P.amber }, svg);

  svgText(svg, 56, 206, 'Alternatif Akım (AC) — periyodik yön değişimi', { size: 12.5, fill: P.slate, weight: 600 });
  svgEl('rect', { x: 56, y: 222, width: 250, height: 84, rx: 10, fill: P.paper, stroke: P.line }, svg);
  drawWirePath(svg, 'M 72 264 L 290 264', P.slate, 2.5);
  const acDots = [];
  for (let i = 0; i < 7; i++) {
    acDots.push(svgEl('circle', { cx: 92 + i * 28, cy: 264, r: 5, fill: P.slate }, svg));
  }
  svgEl('line', { x1: 334, y1: 264, x2: 584, y2: 264, stroke: P.line, 'stroke-width': 1, 'stroke-dasharray': '4 4' }, svg);
  const acWave = svgEl('path', { d: '', fill: 'none', stroke: P.slate, 'stroke-width': 2.8 }, svg);
  const acCursor = svgEl('circle', { cx: 334, cy: 264, r: 5, fill: P.slate }, svg);

  const ro = drawReadout(svg, 56, 318, 528, 30, '', 'DC sabit kutuplu pil/USB; AC priz/sinyal gibi ileri-geri salınır.', P.ink);
  ro.valueEl.setAttribute('font-size', '11.5');
  ro.valueEl.setAttribute('y', '337');

  const rebuildWave = (phase = 0) => {
    let d = '';
    for (let i = 0; i <= 60; i++) {
      const u = i / 60;
      const x = 334 + u * 250;
      const y = 264 - Math.sin(u * Math.PI * 2 * (freqHz * 1.5) - phase) * 32;
      d += `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)} `;
    }
    acWave.setAttribute('d', d);
  };

  makeSegmented(controlsEl, {
    options: [
      { label: 'Birlikte göster', value: 'both' },
      { label: 'Sadece DC', value: 'dc' },
      { label: 'Sadece AC', value: 'ac' }
    ],
    value: mode,
    onChange: (v) => {
      mode = v;
      dcPlot.setAttribute('opacity', v === 'ac' ? '0.2' : '1');
      acWave.setAttribute('opacity', v === 'dc' ? '0.2' : '1');
      requestRedraw();
    }
  });
  makeSlider(controlsEl, {
    label: 'AC frekans hızı',
    min: 0.5,
    max: 3,
    step: 0.1,
    value: freqHz,
    format: (v) => `${v.toFixed(1)}×`,
    onInput: (v) => {
      freqHz = v;
      rebuildWave(0);
      requestRedraw();
    }
  });

  rebuildWave(0);
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      dcDots.update(t * 0.35, mode !== 'ac');
      const u = (t * 0.3) % 1;
      dcCursor.setAttribute('cx', (334 + u * 250).toFixed(1));
      const osc = Math.sin(t * Math.PI * 2 * freqHz * 0.6);
      rebuildWave(t * Math.PI * 2 * freqHz * 0.6);
      for (let i = 0; i < acDots.length; i++) {
        acDots[i].setAttribute('opacity', mode === 'dc' ? '0.15' : '1');
        acDots[i].setAttribute('cx', (92 + i * 28 + osc * 16).toFixed(1));
      }
      const cy = 264 - Math.sin(u * Math.PI * 2 * (freqHz * 1.5) - t * Math.PI * 2 * freqHz * 0.6) * 32;
      acCursor.setAttribute('cx', (334 + u * 250).toFixed(1));
      acCursor.setAttribute('cy', cy.toFixed(1));
    }
  };
}

function e1SiScale({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'SI önek merdiveni ve ölçek dönüşümü');
  const prefixes = [
    { key: 'M', name: 'Mega (10⁶)', exp: 6 },
    { key: 'k', name: 'kilo (10³)', exp: 3 },
    { key: '', name: 'Temel (10⁰)', exp: 0 },
    { key: 'm', name: 'mili (10⁻³)', exp: -3 },
    { key: 'u', name: 'mikro (10⁻⁶)', exp: -6 },
    { key: 'n', name: 'nano (10⁻⁹)', exp: -9 }
  ];
  let activeIdx = 1; // k
  let baseVal = 2.2;

  const bars = [];
  const barLabels = [];
  prefixes.forEach((pf, i) => {
    const x = 60 + i * 88;
    const h = 44 + (prefixes.length - 1 - i) * 28;
    const r = svgEl(
      'rect',
      { x, y: 248 - h, width: 66, height: h, rx: 8, fill: P.paper, stroke: P.line, 'stroke-width': 1.5 },
      svg
    );
    svgText(svg, x + 33, 268, pf.key === 'u' ? 'µ' : pf.key || '1', {
      size: 16,
      anchor: 'middle',
      weight: 700
    });
    svgText(svg, x + 33, 286, pf.name.split(' ')[0], { size: 10.5, fill: P.muted, anchor: 'middle' });
    const vl = svgText(svg, x + 33, 240 - h, '', { size: 10.5, fill: P.slate, anchor: 'middle', weight: 600 });
    bars.push(r);
    barLabels.push(vl);
  });

  const pulse = svgEl('circle', { cx: 180, cy: 200, r: 6, fill: P.amber }, svg);
  const ro = drawReadout(svg, 60, 300, 520, 46, 'Eşdeğer büyüklük (temel birim cinsinden)', '', P.slate);

  const sync = () => {
    const pf = prefixes[activeIdx];
    const conv = convertSiPrefix(baseVal, pf.key, '');
    bars.forEach((b, i) => {
      b.setAttribute('fill', i === activeIdx ? P.amberSoft : P.paper);
      b.setAttribute('stroke', i === activeIdx ? P.amber : P.line);
      const local = convertSiPrefix(baseVal, pf.key, prefixes[i].key);
      const fmt =
        Math.abs(local.result) >= 1e5 || (Math.abs(local.result) > 0 && Math.abs(local.result) < 0.001)
          ? local.result.toExponential(1)
          : String(Number(local.result.toPrecision(3)));
      barLabels[i].textContent = fmt;
    });
    const sym = pf.key === 'u' ? 'µ' : pf.key;
    ro.valueEl.textContent = `${baseVal} ${sym} = ${conv.siValue} (temel birim, çarpan ×${conv.factor})`;
  };

  makeSegmented(controlsEl, {
    options: prefixes.map((p, i) => ({ label: p.key === 'u' ? 'µ' : p.key || '1', value: i })),
    value: activeIdx,
    onChange: (idx) => {
      activeIdx = idx;
      sync();
      requestRedraw();
    }
  });
  makeSlider(controlsEl, {
    label: 'Ölçü değeri',
    min: 0.5,
    max: 10,
    step: 0.1,
    value: baseVal,
    format: (v) => v.toFixed(1),
    onInput: (v) => {
      baseVal = v;
      sync();
      requestRedraw();
    }
  });

  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const targetX = 93 + activeIdx * 88;
      const bounce = Math.sin(t * 3.6) * 5;
      pulse.setAttribute('cx', String(targetX));
      pulse.setAttribute('cy', (34 + bounce).toFixed(1));
    }
  };
}

function e1MultimeterFuse({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Multimetre bağlantısı ve sigorta erimesi');
  let mode = 'volt_parallel';
  const vSource = 5;
  const rLoad = 100;

  drawWirePath(svg, 'M 110 110 L 380 110 L 380 250 L 110 250 Z', P.ink, 2.4);
  drawBattery(svg, 110, 180, '5 V');
  drawResistor(svg, 380, 180, 68, 'Yük 100 Ω');

  // Sigorta teli kesiti
  svgEl('rect', { x: 185, y: 94, width: 70, height: 32, rx: 8, fill: P.paper, stroke: P.line, 'stroke-width': 2 }, svg);
  const fuseWire = svgEl('line', { x1: 193, y1: 110, x2: 247, y2: 110, stroke: P.amber, 'stroke-width': 3.5 }, svg);
  svgText(svg, 220, 84, 'Sigorta teli', { size: 11, fill: P.muted, anchor: 'middle' });
  const heat = drawHeatGlow(svg, 220, 110, 42, 24);

  // Multimetre gövdesi
  svgEl('rect', { x: 465, y: 100, width: 124, height: 150, rx: 14, fill: P.paper, stroke: P.slate, 'stroke-width': 2 }, svg);
  svgEl('rect', { x: 482, y: 118, width: 90, height: 38, rx: 6, fill: P.bg, stroke: P.line }, svg);
  const mmRead = svgText(svg, 527, 143, '5.00 V', { size: 15, fill: P.slate, anchor: 'middle', weight: 700 });
  svgText(svg, 527, 200, 'Multimetre', { size: 11.5, fill: P.ink, anchor: 'middle', weight: 600 });
  const probePath = drawWirePath(svg, 'M 465 140 L 380 140 M 465 220 L 380 220', P.coral, 2.2, true);
  const loopDots = createDotRunner(
    svg,
    [
      [110, 110],
      [380, 110],
      [380, 250],
      [110, 250],
      [110, 110]
    ],
    10,
    P.slate,
    4
  );

  const roStatus = drawReadout(svg, 60, 286, 520, 56, 'Ölçüm sonucu', '', P.sage);

  const MODE_ARGS = {
    volt_parallel: ['voltmeter', 'parallel'],
    amp_series: ['ammeter', 'series'],
    ammeter_parallel: ['ammeter', 'parallel'],
    voltmeter_series: ['voltmeter', 'series']
  };

  const sync = () => {
    const [mArg, wArg] = MODE_ARGS[mode] || ['voltmeter', 'parallel'];
    const res = evaluateMultimeterWiring(mArg, wArg, vSource, rLoad);
    const bad = mode === 'ammeter_parallel';
    const warn = mode === 'voltmeter_series';
    mmRead.textContent = bad ? 'KISA DEV.' : warn ? '0.00 A' : res.reading;
    mmRead.setAttribute('fill', bad ? P.coral : warn ? P.amber : P.sage);
    probePath.setAttribute(
      'd',
      bad
        ? 'M 465 130 L 320 110 M 465 228 L 320 250'
        : warn
          ? 'M 465 130 L 290 110 M 465 220 L 350 110'
          : 'M 465 140 L 408 140 M 465 220 L 408 220'
    );
    roStatus.valueEl.textContent = res.title;
    roStatus.valueEl.setAttribute('fill', bad ? P.coral : warn ? P.amber : P.sage);
    return { bad, warn };
  };

  makeSegmented(controlsEl, {
    options: [
      { label: 'Voltmetre paralel (doğru)', value: 'volt_parallel' },
      { label: 'Ampermetre seri (doğru)', value: 'amp_series' },
      { label: 'Ampermetre paralel (hata)', value: 'ammeter_parallel' },
      { label: 'Voltmetre seri (hata)', value: 'voltmeter_series' }
    ],
    value: mode,
    onChange: (v) => {
      mode = v;
      sync();
      requestRedraw();
    }
  });

  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const bad = mode === 'ammeter_parallel';
      const warn = mode === 'voltmeter_series';
      if (bad) {
        const phase = (t * 0.45) % 1;
        const blown = phase > 0.55;
        heat.setAttribute('opacity', blown ? '0.08' : (0.18 + phase * 0.65).toFixed(2));
        fuseWire.setAttribute('stroke', blown ? P.stone : P.coral);
        fuseWire.setAttribute('stroke-dasharray', blown ? '12 22' : 'none');
        loopDots.update(t * 1.4, !blown);
      } else {
        heat.setAttribute('opacity', '0');
        fuseWire.setAttribute('stroke', P.amber);
        fuseWire.setAttribute('stroke-dasharray', 'none');
        loopDots.update(t * (warn ? 0.03 : 0.35), !warn);
      }
    }
  };
}

/* =========================== E2: DİRENÇ & OHM KANUNU =========================== */

function e2ResistorCrossSection({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Direnç iç kesiti: özdirenç, uzunluk, kesit ve ısı');
  let lengthFactor = 1.0;
  let areaFactor = 1.0;
  let rhoIdx = 0;
  const materials = [
    { name: 'Karbon film', rho: 1.8, color: '#D8C39E' },
    { name: 'Bakır (düşük ρ)', rho: 0.35, color: '#E6B89C' },
    { name: 'Nikrom (yüksek ρ)', rho: 3.4, color: '#C7CDD4' }
  ];

  const heatBg = drawHeatGlow(svg, 320, 152, 190, 68);
  const body = svgEl('rect', { x: 160, y: 112, width: 320, height: 80, rx: 14, fill: materials[0].color, stroke: P.ink, 'stroke-width': 2 }, svg);
  const atoms = [];
  for (let i = 0; i < 12; i++) {
    atoms.push(svgEl('circle', { cx: 200 + (i % 6) * 48, cy: 134 + Math.floor(i / 6) * 34, r: 6.5, fill: P.amber, opacity: 0.8 }, svg));
  }
  const electrons = [];
  for (let i = 0; i < 10; i++) {
    electrons.push({
      el: svgEl('circle', { cx: 180, cy: 150, r: 4.5, fill: P.slate }, svg),
      seed: i / 10
    });
  }

  const roR = drawReadout(svg, 60, 272, 250, 56, 'Bağıl direnç (R = ρ · L / A)', '1.80×', P.amber);
  const roHeat = drawReadout(svg, 330, 272, 250, 56, 'Çarpışma ve ısı eğilimi', 'Orta düzey', P.coral);

  const sync = () => {
    const mat = materials[rhoIdx];
    const w = 180 + lengthFactor * 180;
    const h = 42 + areaFactor * 60;
    const x = 320 - w / 2;
    const y = 152 - h / 2;
    body.setAttribute('x', x.toFixed(1));
    body.setAttribute('y', y.toFixed(1));
    body.setAttribute('width', w.toFixed(1));
    body.setAttribute('height', h.toFixed(1));
    body.setAttribute('fill', mat.color);

    const relR = (mat.rho * lengthFactor) / areaFactor;
    roR.valueEl.textContent = `${relR.toFixed(2)}× (${mat.name})`;
    roHeat.valueEl.textContent =
      relR > 3 ? 'Yüksek çarpışma · daha çok ısı' : relR > 1.2 ? 'Orta düzey çarpışma' : 'Az çarpışma · düşük direnç';
    heatBg.setAttribute('rx', (w * 0.56).toFixed(1));
    heatBg.setAttribute('ry', (h * 0.85).toFixed(1));
    return { x, y, w, h, relR };
  };

  makeSegmented(controlsEl, {
    options: materials.map((m, i) => ({ label: m.name.split(' ')[0], value: i })),
    value: rhoIdx,
    onChange: (i) => {
      rhoIdx = i;
      sync();
      requestRedraw();
    }
  });
  makeSlider(controlsEl, {
    label: 'Uzunluk (L)',
    min: 0.5,
    max: 1.5,
    step: 0.1,
    value: lengthFactor,
    format: (v) => `${v.toFixed(1)}×`,
    onInput: (v) => {
      lengthFactor = v;
      sync();
      requestRedraw();
    }
  });
  makeSlider(controlsEl, {
    label: 'Kesit alanı (A)',
    min: 0.5,
    max: 1.5,
    step: 0.1,
    value: areaFactor,
    format: (v) => `${v.toFixed(1)}×`,
    onInput: (v) => {
      areaFactor = v;
      sync();
      requestRedraw();
    }
  });

  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const { x, y, w, h, relR } = sync();
      const speed = Math.max(0.08, Math.min(0.9, 0.55 / Math.sqrt(relR)));
      heatBg.setAttribute('opacity', Math.min(0.45, 0.08 + relR * 0.08 + Math.sin(t * 3) * 0.04).toFixed(2));
      atoms.forEach((a, i) => {
        const cx = x + 26 + ((i % 6) / 5) * (w - 52);
        const cy = y + 18 + (Math.floor(i / 6) === 0 ? h * 0.18 : h * 0.58);
        a.setAttribute('cx', (cx + Math.sin(t * 6 + i) * Math.min(3, relR * 0.7)).toFixed(1));
        a.setAttribute('cy', (cy + Math.cos(t * 5 + i) * Math.min(3, relR * 0.7)).toFixed(1));
      });
      electrons.forEach((e, i) => {
        const u = ((e.seed + t * speed) % 1 + 1) % 1;
        e.el.setAttribute('cx', (x + 12 + u * (w - 24)).toFixed(1));
        e.el.setAttribute('cy', (y + h * 0.5 + Math.sin(t * 7 + i * 1.9) * (h * 0.25)).toFixed(1));
      });
    }
  };
}

function e2ResistorColorSeries({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Direnç renk kodu ve seri/paralel birleştirme');
  let mode = 'parallel';
  let band1 = 'brown';
  const bandOptions = [
    { label: 'Kahve (1 kΩ)', value: 'brown' },
    { label: 'Kırmızı (2 kΩ)', value: 'red' },
    { label: 'Turuncu (3 kΩ)', value: 'orange' },
    { label: 'Sarı (4 kΩ)', value: 'yellow' }
  ];

  // Üst: Renk bantlı direnç
  const bGroup = svgEl('g', { transform: 'translate(320,84)' }, svg);
  svgEl('line', { x1: -180, y1: 0, x2: 180, y2: 0, stroke: P.ink, 'stroke-width': 3 }, bGroup);
  svgEl('rect', { x: -105, y: -32, width: 210, height: 64, rx: 16, fill: P.amberSoft, stroke: P.amber, 'stroke-width': 2 }, bGroup);
  const bRects = [0, 1, 2, 3].map((i) =>
    svgEl('rect', { x: -72 + i * 42, y: -31, width: 16, height: 62, fill: P.ink }, bGroup)
  );

  // Alt: Seri veya paralel devre
  const wireSeries = drawWirePath(svg, 'M 90 220 L 550 220', P.slate, 2.5);
  const wireParallel = drawWirePath(svg, 'M 90 220 L 210 220 L 210 184 L 430 184 L 430 220 L 550 220 M 210 220 L 210 256 L 430 256 L 430 220', P.slate, 2.5);
  const serDots = createDotRunner(svg, [[90, 220], [550, 220]], 8, P.amber, 4.2);
  const parTopDots = createDotRunner(svg, [[210, 220], [210, 184], [430, 184], [430, 220]], 5, P.sage, 4);
  const parBotDots = createDotRunner(svg, [[210, 220], [210, 256], [430, 256], [430, 220]], 5, P.sage, 4);

  const roVal = drawReadout(svg, 60, 286, 250, 56, 'Tek direnç (renk kodu)', '1.0 kΩ ±%5', P.amber);
  const roEq = drawReadout(svg, 330, 286, 250, 56, 'İki özdeş direnç eşdeğeri', '500 Ω (paralel)', P.sage);

  const sync = () => {
    const info = decodeResistorBands(band1, 'black', 'red', 'gold');
    info.colors.forEach((c, i) => bRects[i].setAttribute('fill', c));
    const eq = combineResistors(info.resistanceOhm, info.resistanceOhm, mode);
    const isPar = mode === 'parallel';
    wireSeries.setAttribute('opacity', isPar ? '0.12' : '1');
    wireParallel.setAttribute('opacity', isPar ? '1' : '0.12');
    roVal.valueEl.textContent = `${(info.resistanceOhm / 1000).toFixed(1)} kΩ ±%${info.tolerancePct}`;
    roEq.valueEl.textContent =
      eq >= 1000 ? `${(eq / 1000).toFixed(2)} kΩ (${isPar ? 'paralel' : 'seri'})` : `${eq} Ω (${isPar ? 'paralel' : 'seri'})`;
  };

  makeSegmented(controlsEl, { options: bandOptions, value: band1, onChange: (v) => { band1 = v; sync(); requestRedraw(); } });
  makeSegmented(controlsEl, {
    options: [
      { label: 'Paralel', value: 'parallel' },
      { label: 'Seri', value: 'series' }
    ],
    value: mode,
    onChange: (v) => { mode = v; sync(); requestRedraw(); }
  });

  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const isPar = mode === 'parallel';
      serDots.update(t * 0.35, !isPar);
      parTopDots.update(t * 0.42, isPar);
      parBotDots.update(t * 0.42 + 0.1, isPar);
    }
  };
}

function e2PowerHeat({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Dirençte güç kaybı, ısınma ve kılıf seçimi');
  let vIn = 5;
  let rOhm = 100;

  const halo = drawHeatGlow(svg, 320, 152, 120, 62);
  const res = drawResistor(svg, 320, 152, 180, '¼ W (0.25 W) Direnç');
  const waves = [0, 1, 2].map((i) =>
    svgEl('path', { d: `M ${260 + i * 60} 112 Q ${252 + i * 60} 96 ${260 + i * 60} 82 T ${260 + i * 60} 58`, fill: 'none', stroke: P.coral, 'stroke-width': 2.2, opacity: 0.4 }, svg)
  );
  const dots = createDotRunner(svg, [[120, 152], [520, 152]], 9, P.slate, 4.2);

  const roP = drawReadout(svg, 60, 260, 250, 56, 'Harcanan güç (P = V² / R)', '0.25 W', P.coral);
  const roS = drawReadout(svg, 330, 260, 250, 56, '¼ W kılıf durumu', 'Sınırda', P.amber);

  const sync = () => {
    const ev = evaluateResistorPower(vIn, rOhm, 0.25);
    roP.valueEl.textContent = `${ev.powerW.toFixed(3)} W (%${Math.round(ev.ratioPct)})`;
    roS.valueEl.textContent = ev.label;
    const col = ev.status === 'over' ? P.coral : ev.status === 'warn' ? P.amber : P.sage;
    roS.valueEl.setAttribute('fill', col);
    res.body.setAttribute('stroke', col);
    return ev;
  };

  makeSlider(controlsEl, { label: 'Gerilim', min: 1, max: 12, step: 0.5, value: vIn, format: (v) => `${v.toFixed(1)} V`, onInput: (v) => { vIn = v; sync(); requestRedraw(); } });
  makeSlider(controlsEl, { label: 'Direnç', min: 47, max: 1000, step: 10, value: rOhm, format: (v) => `${v} Ω`, onInput: (v) => { rOhm = v; sync(); requestRedraw(); } });

  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const ev = sync();
      const heatNorm = Math.min(1.5, ev.ratioPct / 100);
      halo.setAttribute('opacity', Math.min(0.62, 0.08 + heatNorm * 0.35 + Math.sin(t * 4) * 0.05).toFixed(2));
      dots.update(t * Math.min(1.1, 0.14 + ev.currentA * 6), true);
      waves.forEach((w, i) => {
        const shift = Math.sin(t * 4.5 + i * 1.4) * 5;
        w.setAttribute('transform', `translate(0,${shift.toFixed(1)})`);
        w.setAttribute('opacity', heatNorm > 0.4 ? Math.min(0.95, heatNorm * 0.65).toFixed(2) : '0.12');
      });
    }
  };
}

function e2LedFault({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Dirençli ve dirençsiz LED karşılaştırması');
  let hasResistor = true;
  let rOhm = 330;

  drawWirePath(svg, 'M 110 92 L 530 92 L 530 232 L 110 232 Z', P.ink, 2.4);
  drawBattery(svg, 110, 162, '5 V');
  const res = drawResistor(svg, 290, 92, 86, 'Seri R');
  const led = drawLed(svg, 468, 162, P.sage, '');
  svgText(svg, 468, 204, 'LED (Vf ≈ 2.0 V)', { size: 11, anchor: 'middle', fill: P.ink, weight: 600 });
  const heat = drawHeatGlow(svg, 468, 162, 52, 52);
  const dots = createDotRunner(
    svg,
    [[110, 92], [530, 92], [530, 232], [110, 232], [110, 92]],
    10,
    P.sage,
    4
  );

  const roI = drawReadout(svg, 60, 276, 250, 56, 'LED akımı (I)', '9.1 mA', P.sage);
  const roState = drawReadout(svg, 330, 276, 250, 56, 'Durum', 'Güvenli çalışma', P.sage);

  const sync = () => {
    const effR = hasResistor ? rOhm : 5;
    const iMa = Math.max(0, ((5 - 2.0) / effR) * 1000);
    const over = iMa > 25;
    res.group.setAttribute('opacity', hasResistor ? '1' : '0.15');
    led.body.setAttribute('fill', over ? P.coral : P.sage);
    led.glow.setAttribute('fill', over ? P.coral : P.sage);
    roI.valueEl.textContent = over ? `${iMa.toFixed(0)} mA (aşırı)` : `${iMa.toFixed(1)} mA`;
    roI.valueEl.setAttribute('fill', over ? P.coral : P.sage);
    roState.valueEl.textContent = over ? 'Aşırı akım / LED yanar' : 'Güvenli parlaklık';
    roState.valueEl.setAttribute('fill', over ? P.coral : P.sage);
    return { iMa, over };
  };

  makeToggle(controlsEl, { label: 'Seri direnç takılı', checked: hasResistor, onChange: (v) => { hasResistor = v; sync(); requestRedraw(); } });
  makeSlider(controlsEl, { label: 'Seri direnç', min: 100, max: 1000, step: 50, value: rOhm, format: (v) => `${v} Ω`, onInput: (v) => { rOhm = v; sync(); requestRedraw(); } });

  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const { iMa, over } = sync();
      const spd = over ? 1.25 : Math.min(0.65, iMa * 0.028);
      dots.update(t * spd, true);
      led.glow.setAttribute('opacity', (over ? 0.35 + Math.sin(t * 14) * 0.2 : 0.16 + Math.sin(t * 3) * 0.06).toFixed(2));
      heat.setAttribute('opacity', over ? (0.3 + Math.sin(t * 10) * 0.18).toFixed(2) : '0');
    }
  };
}

/* =========================== E3: DEVRE KANUNLARI =========================== */

function e3KclNode({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'KCL düğüm akım bölünmesi');
  let r1 = 200;
  let r2 = 300;
  const vIn = 9;

  drawWirePath(svg, 'M 70 154 L 250 154 M 250 154 L 250 96 L 560 96 M 250 154 L 250 212 L 560 212', P.ink, 2.5);
  svgEl('circle', { cx: 250, cy: 154, r: 9, fill: P.amber, stroke: '#fff', 'stroke-width': 2 }, svg);
  svgText(svg, 232, 138, 'Düğüm', { size: 11.5, fill: P.amber, anchor: 'end', weight: 600 });
  drawResistor(svg, 410, 96, 86, 'R1');
  drawResistor(svg, 410, 212, 86, 'R2');

  const dIn = createDotRunner(svg, [[70, 154], [250, 154]], 6, P.slate, 4.5);
  const d1 = createDotRunner(svg, [[250, 154], [250, 96], [560, 96]], 6, P.sage, 4);
  const d2 = createDotRunner(svg, [[250, 154], [250, 212], [560, 212]], 6, P.amber, 4);

  const roIn = drawReadout(svg, 60, 274, 164, 56, 'Giren akım (I)', '', P.slate);
  const ro1 = drawReadout(svg, 238, 274, 164, 56, 'Üst kol (I₁)', '', P.sage);
  const ro2 = drawReadout(svg, 416, 274, 164, 56, 'Alt kol (I₂)', '', P.amber);

  const sync = () => {
    const s = solveKclKvlCircuit(vIn, 100, r1, r2);
    roIn.valueEl.textContent = `${(s.iTotal * 1000).toFixed(1)} mA`;
    ro1.valueEl.textContent = `${(s.i1 * 1000).toFixed(1)} mA`;
    ro2.valueEl.textContent = `${(s.i2 * 1000).toFixed(1)} mA`;
    return s;
  };

  makeSlider(controlsEl, { label: 'R1 (üst kol)', min: 100, max: 1000, step: 50, value: r1, format: (v) => `${v} Ω`, onInput: (v) => { r1 = v; sync(); requestRedraw(); } });
  makeSlider(controlsEl, { label: 'R2 (alt kol)', min: 100, max: 1000, step: 50, value: r2, format: (v) => `${v} Ω`, onInput: (v) => { r2 = v; sync(); requestRedraw(); } });

  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const s = sync();
      dIn.update(t * (0.2 + s.iTotal * 8), true);
      d1.update(t * (0.14 + s.i1 * 9), true);
      d2.update(t * (0.14 + s.i2 * 9), true);
    }
  };
}

function e3KvlLoop({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'KVL kapalı çevre gerilim dengesi');
  let vSource = 9;
  let rSeries = 150;

  drawWirePath(svg, 'M 100 92 L 540 92 L 540 218 L 100 218 Z', P.ink, 2.4);
  drawBattery(svg, 100, 155, 'V kaynak');
  drawResistor(svg, 280, 92, 86, 'Rs');
  drawResistor(svg, 460, 92, 86, 'Ryük (220 Ω)');
  const loopDot = svgEl('circle', { cx: 100, cy: 92, r: 6, fill: P.slate }, svg);

  // Gerilim merdiveni çubukları
  const barS = svgEl('rect', { x: 160, y: 266, width: 140, height: 22, rx: 5, fill: P.amber }, svg);
  const barL = svgEl('rect', { x: 302, y: 266, width: 180, height: 22, rx: 5, fill: P.sage }, svg);
  svgText(svg, 320, 256, 'ΣV_düşüm = V_kaynak', { size: 11.5, anchor: 'middle', fill: P.ink, weight: 600 });
  const ro = drawReadout(svg, 60, 298, 520, 44, 'KVL çevre dengesi', '', P.slate);

  const sync = () => {
    const s = solveKclKvlCircuit(vSource, rSeries, 220, 1e9);
    const totalW = 320;
    const wS = Math.max(20, (s.vSeries / vSource) * totalW);
    const wL = Math.max(20, totalW - wS);
    barS.setAttribute('width', wS.toFixed(1));
    barL.setAttribute('x', (160 + wS + 2).toFixed(1));
    barL.setAttribute('width', wL.toFixed(1));
    ro.valueEl.textContent = `+${vSource.toFixed(1)} V − ${s.vSeries.toFixed(2)} V − ${s.vNode.toFixed(2)} V = 0 V`;
  };

  makeSlider(controlsEl, { label: 'Kaynak gerilimi', min: 3, max: 12, step: 0.5, value: vSource, format: (v) => `${v.toFixed(1)} V`, onInput: (v) => { vSource = v; sync(); requestRedraw(); } });
  makeSlider(controlsEl, { label: 'Seri direnç (Rs)', min: 50, max: 500, step: 25, value: rSeries, format: (v) => `${v} Ω`, onInput: (v) => { rSeries = v; sync(); requestRedraw(); } });

  sync();
  canvasEl.appendChild(svg);

  const pts = [[100, 92], [540, 92], [540, 218], [100, 218], [100, 92]];
  const runner = createDotRunner(svg, pts, 5, P.slate, 4);
  return {
    tick(t) {
      runner.update(t * 0.25, true);
      const u = (t * 0.25) % 1;
      const x = u < 0.35 ? 100 + (u / 0.35) * 440 : u < 0.5 ? 540 : u < 0.85 ? 540 - ((u - 0.5) / 0.35) * 440 : 100;
      const y = u < 0.35 ? 92 : u < 0.5 ? 92 + ((u - 0.35) / 0.15) * 126 : u < 0.85 ? 218 : 218 - ((u - 0.85) / 0.15) * 126;
      loopDot.setAttribute('cx', x.toFixed(1));
      loopDot.setAttribute('cy', y.toFixed(1));
    }
  };
}

function e3LoadedDivider({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Gerilim bölücü ve yük etkisi');
  let rLoad = 10000;
  const rTop = 1000;
  const rBot = 1000;

  drawWirePath(svg, 'M 190 56 L 190 248 M 190 152 L 380 152 L 380 248', P.ink, 2.4);
  drawResistor(svg, 190, 102, 54, 'R1 1k', { vertical: true });
  drawResistor(svg, 190, 202, 54, 'R2 1k', { vertical: true });
  drawResistor(svg, 380, 202, 54, 'Yük', { vertical: true });
  drawGround(svg, 190, 248);
  drawGround(svg, 380, 248);
  svgText(svg, 190, 42, 'Vin = 5.0 V', { size: 12, anchor: 'middle', fill: P.amber, weight: 600 });
  const dots = createDotRunner(svg, [[190, 56], [190, 152], [380, 152], [380, 248]], 7, P.slate, 4);

  // Çubuk kıyas
  svgEl('rect', { x: 470, y: 74, width: 42, height: 160, rx: 6, fill: P.paper, stroke: P.line }, svg);
  svgEl('rect', { x: 530, y: 74, width: 42, height: 160, rx: 6, fill: P.paper, stroke: P.line }, svg);
  const barUn = svgEl('rect', { x: 474, y: 154, width: 34, height: 80, rx: 4, fill: P.sage }, svg);
  const barLd = svgEl('rect', { x: 534, y: 158, width: 34, height: 76, rx: 4, fill: P.amber }, svg);
  svgText(svg, 491, 252, 'Yüksüz', { size: 10.5, anchor: 'middle', fill: P.muted });
  svgText(svg, 551, 252, 'Yüklü', { size: 10.5, anchor: 'middle', fill: P.muted });

  const ro = drawReadout(svg, 60, 286, 520, 52, 'Bölücü çıkış karşılaştırması', '', P.slate);

  const sync = () => {
    const res = computeLoadedDivider(5, rTop, rBot, rLoad);
    const hUn = (res.vUnloaded / 5) * 152;
    const hLd = (res.vLoaded / 5) * 152;
    barUn.setAttribute('y', (234 - hUn).toFixed(1));
    barUn.setAttribute('height', hUn.toFixed(1));
    barLd.setAttribute('y', (234 - hLd).toFixed(1));
    barLd.setAttribute('height', hLd.toFixed(1));
    barLd.setAttribute('fill', res.dropPct > 15 ? P.coral : P.amber);
    ro.valueEl.textContent = `Yüksüz: ${res.vUnloaded.toFixed(2)} V · Yüklü: ${res.vLoaded.toFixed(2)} V (−%${res.dropPct})`;
  };

  makeSlider(controlsEl, { label: 'Yük direnci', min: 200, max: 20000, step: 200, value: rLoad, format: (v) => (v >= 1000 ? `${(v / 1000).toFixed(1)} kΩ` : `${v} Ω`), onInput: (v) => { rLoad = v; sync(); requestRedraw(); } });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      dots.update(t * Math.min(1.0, 0.14 + 600 / rLoad), true);
    }
  };
}

function e3BatteryInternalR({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Pil iç direnci ve gerilim çökmesi');
  let rLoad = 10;
  const rInt = 1.5;

  // Pil kesit kutusu
  svgEl('rect', { x: 70, y: 88, width: 220, height: 140, rx: 14, fill: P.paper, stroke: P.ink, 'stroke-width': 2, 'stroke-dasharray': '6 4' }, svg);
  svgText(svg, 180, 76, 'Gerçek pil kesiti (E = 9 V, r_iç = 1.5 Ω)', { size: 11.5, fill: P.muted, anchor: 'middle' });
  drawBattery(svg, 128, 158, '9 V');
  drawResistor(svg, 224, 158, 60, 'r_iç');
  const intHeat = drawHeatGlow(svg, 224, 158, 44, 28);
  drawWirePath(svg, 'M 254 158 L 430 158 L 430 228 L 128 228 L 128 164', P.ink, 2.2);
  drawResistor(svg, 430, 194, 54, 'Yük');
  const dots = createDotRunner(svg, [[128, 158], [430, 158], [430, 228], [128, 228]], 9, P.amber, 4);

  const roV = drawReadout(svg, 470, 96, 130, 56, 'Uç gerilimi', '', P.sage);
  const roL = drawReadout(svg, 470, 168, 130, 56, 'İç ısı kaybı', '', P.coral);

  const sync = () => {
    const s = computeBatterySag(9, rInt, rLoad);
    roV.valueEl.textContent = `${s.vTerminal.toFixed(2)} V`;
    roL.valueEl.textContent = `${s.pLossW.toFixed(2)} W`;
    roV.valueEl.setAttribute('fill', s.vTerminal < 6 ? P.coral : P.sage);
    return s;
  };

  makeSlider(controlsEl, { label: 'Yük direnci', min: 1, max: 30, step: 0.5, value: rLoad, format: (v) => `${v.toFixed(1)} Ω`, onInput: (v) => { rLoad = v; sync(); requestRedraw(); } });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const s = sync();
      dots.update(t * Math.min(1.1, 0.15 + s.currentA * 0.18), true);
      intHeat.setAttribute('opacity', Math.min(0.65, s.pLossW * 0.04 + Math.sin(t * 4) * 0.05).toFixed(2));
    }
  };
}

/* =========================== E4: ENERJİ DEPOLAYANLAR =========================== */

function e4CapacitorField({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Kapasitör plakaları, elektrik alanı ve şarj eğrisi');
  let charging = true;
  let rOhm = 1000;

  // Plaka kesiti
  svgEl('rect', { x: 86, y: 74, width: 22, height: 152, rx: 4, fill: P.slate }, svg);
  svgEl('rect', { x: 206, y: 74, width: 22, height: 152, rx: 4, fill: P.metal }, svg);
  svgText(svg, 97, 62, '+Q', { size: 12, fill: P.coral, anchor: 'middle', weight: 700 });
  svgText(svg, 217, 62, '−Q', { size: 12, fill: P.slate, anchor: 'middle', weight: 700 });
  const fieldLines = [0, 1, 2, 3, 4].map((i) =>
    svgEl('line', { x1: 112, y1: 92 + i * 29, x2: 202, y2: 92 + i * 29, stroke: P.amber, 'stroke-width': 2.2, 'stroke-dasharray': '6 4' }, svg)
  );
  svgText(svg, 157, 250, 'Elektrik alanı (E)', { size: 11, fill: P.amber, anchor: 'middle', weight: 600 });

  // Şarj/deşarj eğrisi
  svgEl('rect', { x: 290, y: 74, width: 290, height: 152, rx: 10, fill: P.paper, stroke: P.line }, svg);
  const curve = svgEl('path', { d: '', fill: 'none', stroke: P.slate, 'stroke-width': 2.8 }, svg);
  const cursor = svgEl('circle', { cx: 300, cy: 210, r: 5.5, fill: P.amber }, svg);
  svgText(svg, 435, 250, 'Zaman (0 → 5τ)', { size: 11, fill: P.muted, anchor: 'middle' });

  const ro = drawReadout(svg, 60, 278, 520, 56, 'RC zaman sabiti ve gerilim', '', P.slate);

  const sync = () => {
    const resp = computeRcResponse(rOhm, 100e-6, 5);
    let d = '';
    for (let i = 0; i < resp.points.length; i++) {
      const pt = resp.points[i];
      const u = pt.tauMultiple / 5;
      const vNorm = charging ? pt.voltageV / 5 : 1 - pt.voltageV / 5;
      const x = 304 + u * 262;
      const y = 212 - vNorm * 120;
      d += `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)} `;
    }
    curve.setAttribute('d', d);
    ro.valueEl.textContent = `τ = R·C = ${(resp.tauS * 1000).toFixed(0)} ms · ${charging ? 'Şarj oluyor' : 'Deşarj oluyor'}`;
    return resp;
  };

  makeToggle(controlsEl, { label: 'Mod: Şarj / Deşarj', checked: charging, onChange: (v) => { charging = v; sync(); requestRedraw(); } });
  makeSlider(controlsEl, { label: 'R (100 µF ile)', min: 220, max: 4700, step: 110, value: rOhm, format: (v) => `${v} Ω`, onInput: (v) => { rOhm = v; sync(); requestRedraw(); } });

  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const u = (t * 0.25) % 1;
      const vNorm = charging ? 1 - Math.exp(-5 * u) : Math.exp(-5 * u);
      const x = 304 + u * 262;
      const y = 212 - vNorm * 120;
      cursor.setAttribute('cx', x.toFixed(1));
      cursor.setAttribute('cy', y.toFixed(1));
      fieldLines.forEach((ln) => ln.setAttribute('opacity', Math.max(0.08, vNorm).toFixed(2)));
    }
  };
}

function e4InductorFlux({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Bobin manyetik alanı ve geri EMF sıçraması');
  let flyback = true;
  let closed = true;

  drawWirePath(svg, 'M 100 100 L 540 100 L 540 218 L 100 218 Z', P.ink, 2.3);
  drawBattery(svg, 100, 159, '12 V');
  drawInductor(svg, 320, 100, 'Bobin (L)');
  const flux = [0, 1, 2].map((i) =>
    svgEl('ellipse', { cx: 320, cy: 100, rx: 68 + i * 24, ry: 22 + i * 14, fill: 'none', stroke: P.slate, 'stroke-width': 1.8, opacity: 0.45 }, svg)
  );
  const sw = drawSwitch(svg, 320, 218, closed);
  const fb = drawDiode(svg, 320, 152, 180, P.sage);
  const spike = svgText(svg, 460, 74, '', { size: 13, fill: P.coral, anchor: 'middle', weight: 700 });
  const dots = createDotRunner(svg, [[100, 100], [540, 100], [540, 218], [100, 218]], 8, P.amber, 4);

  const ro = drawReadout(svg, 60, 274, 520, 56, 'Anahtar açılma tepkisi', '', P.slate);

  const sync = () => {
    const sp = computeInductorSpike(0.01, 0.5, 12, flyback);
    fb.setAttribute('opacity', flyback ? '1' : '0.18');
    sw.arm.setAttribute('x2', closed ? '20' : '15');
    sw.arm.setAttribute('y2', closed ? '0' : '-18');
    sw.arm.setAttribute('stroke', closed ? P.sage : P.coral);
    spike.textContent = !closed && !flyback ? `Yüksek sıçrama (~${sp.peakVoltageV.toFixed(0)} V)` : !closed && flyback ? 'Flyback koruması aktif' : '';
    ro.valueEl.textContent = closed
      ? 'Akım geçiyor · manyetik alan depolanıyor'
      : flyback
        ? `Güvenli sönüm: tepe ${sp.peakVoltageV.toFixed(1)} V`
        : `Tehlikeli sıçrama: tepe ${sp.peakVoltageV.toFixed(1)} V`;
    ro.valueEl.setAttribute('fill', !closed && !flyback ? P.coral : P.sage);
    return sp;
  };

  makeToggle(controlsEl, { label: 'Anahtar kapalı', checked: closed, onChange: (v) => { closed = v; sync(); requestRedraw(); } });
  makeToggle(controlsEl, { label: 'Flyback diyot bağlı', checked: flyback, onChange: (v) => { flyback = v; sync(); requestRedraw(); } });

  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const mag = closed ? 0.65 + Math.sin(t * 2.5) * 0.15 : 0.12 + Math.abs(Math.sin(t * 6)) * 0.3;
      flux.forEach((f, i) => {
        f.setAttribute('opacity', Math.max(0.08, mag - i * 0.14).toFixed(2));
        f.setAttribute('stroke', !closed && !flyback ? P.coral : P.slate);
      });
      dots.update(t * (closed ? 0.35 : 0.12), closed || flyback);
    }
  };
}

function e4CapVsIndCompare({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Kapasitör ve bobin tepki kıyası');
  let tauScale = 1.0;

  svgEl('rect', { x: 60, y: 66, width: 240, height: 168, rx: 10, fill: P.paper, stroke: P.line }, svg);
  svgText(svg, 180, 56, 'Kapasitör — gerilim değişimine direnir', { size: 11.5, fill: P.slate, anchor: 'middle', weight: 600 });
  const cPath = svgEl('path', { d: '', fill: 'none', stroke: P.slate, 'stroke-width': 2.8 }, svg);
  const cDot = svgEl('circle', { cx: 80, cy: 210, r: 5, fill: P.slate }, svg);

  svgEl('rect', { x: 340, y: 66, width: 240, height: 168, rx: 10, fill: P.paper, stroke: P.line }, svg);
  svgText(svg, 460, 56, 'Bobin — akım değişimine direnir', { size: 11.5, fill: P.amber, anchor: 'middle', weight: 600 });
  const lPath = svgEl('path', { d: '', fill: 'none', stroke: P.amber, 'stroke-width': 2.8 }, svg);
  const lDot = svgEl('circle', { cx: 360, cy: 210, r: 5, fill: P.amber }, svg);

  const ro = drawReadout(svg, 60, 266, 520, 56, 'Özet', 'Kapasitör: τ = R·C · Bobin: τ = L/R', P.ink);

  const buildCurves = () => {
    let dc = '';
    let dl = '';
    for (let i = 0; i <= 40; i++) {
      const u = i / 40;
      const v = 1 - Math.exp((-5 * u) / tauScale);
      const x1 = 76 + u * 208;
      const x2 = 356 + u * 208;
      const y = 216 - v * 124;
      dc += `${i === 0 ? 'M' : 'L'} ${x1.toFixed(1)} ${y.toFixed(1)} `;
      dl += `${i === 0 ? 'M' : 'L'} ${x2.toFixed(1)} ${y.toFixed(1)} `;
    }
    cPath.setAttribute('d', dc);
    lPath.setAttribute('d', dl);
    ro.valueEl.textContent = `Zaman sabiti çarpanı: ${tauScale.toFixed(1)}× · 5τ ≈ tam yerleşme`;
  };

  makeSlider(controlsEl, { label: 'Zaman sabiti (τ)', min: 0.5, max: 2.0, step: 0.1, value: tauScale, format: (v) => `${v.toFixed(1)}×`, onInput: (v) => { tauScale = v; buildCurves(); requestRedraw(); } });
  buildCurves();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const u = (t * 0.25) % 1;
      const v = 1 - Math.exp((-5 * u) / tauScale);
      cDot.setAttribute('cx', (76 + u * 208).toFixed(1));
      cDot.setAttribute('cy', (216 - v * 124).toFixed(1));
      lDot.setAttribute('cx', (356 + u * 208).toFixed(1));
      lDot.setAttribute('cy', (216 - v * 124).toFixed(1));
    }
  };
}

/* =========================== E5: AC VE FREKANS =========================== */

function e5SinePhasor({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Sinüs dalgası, dönen fazör, tepe ve RMS');
  let freqHz = 50;
  let phaseDeg = 0;

  // Fazör çemberi
  svgEl('circle', { cx: 145, cy: 155, r: 76, fill: P.paper, stroke: P.line, 'stroke-width': 2 }, svg);
  const phasor = svgEl('line', { x1: 145, y1: 155, x2: 221, y2: 155, stroke: P.amber, 'stroke-width': 3 }, svg);
  const pDot = svgEl('circle', { cx: 221, cy: 155, r: 5.5, fill: P.amber }, svg);
  const proj = svgEl('line', { x1: 221, y1: 155, x2: 266, y2: 155, stroke: P.slateSoft, 'stroke-width': 1.6, 'stroke-dasharray': '4 4' }, svg);

  // Sinüs ekseni
  svgEl('rect', { x: 266, y: 66, width: 320, height: 178, rx: 10, fill: P.paper, stroke: P.line }, svg);
  svgEl('line', { x1: 266, y1: 155, x2: 586, y2: 155, stroke: P.line, 'stroke-width': 1 }, svg);
  svgEl('line', { x1: 266, y1: 101, x2: 586, y2: 101, stroke: P.sage, 'stroke-width': 1.2, 'stroke-dasharray': '5 4' }, svg);
  const wave = svgEl('path', { d: '', fill: 'none', stroke: P.slate, 'stroke-width': 2.6 }, svg);
  svgText(svg, 580, 96, 'RMS', { size: 10.5, fill: P.sage, anchor: 'end', weight: 600 });

  const ro = drawReadout(svg, 60, 274, 526, 56, 'AC dalga değerleri', '', P.slate);

  const sync = (angle = 0) => {
    const m = computeAcSineMetrics(230, freqHz, phaseDeg);
    const phiRad = (phaseDeg * Math.PI) / 180;
    let d = '';
    for (let i = 0; i <= 72; i++) {
      const u = i / 72;
      const x = 266 + u * 320;
      const y = 155 - Math.sin(u * Math.PI * 2 * (freqHz / 50) + phiRad - angle) * 76;
      d += `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)} `;
    }
    wave.setAttribute('d', d);
    ro.valueEl.textContent = `V_tepe = ${m.vPeak} V · V_rms = ${m.vRms} V · T = ${m.periodMs} ms · φ = ${phaseDeg}°`;
  };

  makeSlider(controlsEl, { label: 'Frekans', min: 25, max: 100, step: 5, value: freqHz, format: (v) => `${v} Hz`, onInput: (v) => { freqHz = v; sync(0); requestRedraw(); } });
  makeSlider(controlsEl, { label: 'Faz farkı (φ)', min: -90, max: 90, step: 15, value: phaseDeg, format: (v) => `${v}°`, onInput: (v) => { phaseDeg = v; sync(0); requestRedraw(); } });

  sync(0);
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const ang = t * 1.6 * (freqHz / 50);
      const px = 145 + Math.cos(-ang) * 76;
      const py = 155 + Math.sin(-ang) * 76;
      phasor.setAttribute('x2', px.toFixed(1));
      phasor.setAttribute('y2', py.toFixed(1));
      pDot.setAttribute('cx', px.toFixed(1));
      pDot.setAttribute('cy', py.toFixed(1));
      proj.setAttribute('x1', px.toFixed(1));
      proj.setAttribute('y1', py.toFixed(1));
      proj.setAttribute('y2', py.toFixed(1));
      sync(ang);
    }
  };
}

function e5ReactanceImpedance({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Reaktans: kapasitör ve bobinin frekansla davranışı');
  let freqHz = 500;

  svgEl('rect', { x: 64, y: 66, width: 512, height: 176, rx: 10, fill: P.paper, stroke: P.line }, svg);
  const xcPath = svgEl('path', { d: '', fill: 'none', stroke: P.slate, 'stroke-width': 2.6 }, svg);
  const xlPath = svgEl('path', { d: '', fill: 'none', stroke: P.amber, 'stroke-width': 2.6 }, svg);
  const marker = svgEl('line', { x1: 200, y1: 66, x2: 200, y2: 242, stroke: P.coral, 'stroke-width': 1.8, 'stroke-dasharray': '4 4' }, svg);
  const ro = drawReadout(svg, 64, 266, 512, 56, 'Frekansa bağlı tepki', '', P.slate);

  const drawGraph = () => {
    let dxc = '';
    let dxl = '';
    for (let i = 0; i <= 50; i++) {
      const f = 100 + (i / 50) * 1900;
      const xc = 1 / (2 * Math.PI * f * 1e-6);
      const xl = 2 * Math.PI * f * 0.1;
      const x = 64 + (i / 50) * 512;
      const yc = 236 - Math.min(160, (xc / 1600) * 160);
      const yl = 236 - Math.min(160, (xl / 1600) * 160);
      dxc += `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${yc.toFixed(1)} `;
      dxl += `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${yl.toFixed(1)} `;
    }
    xcPath.setAttribute('d', dxc);
    xlPath.setAttribute('d', dxl);
    const curX = 64 + ((freqHz - 100) / 1900) * 512;
    marker.setAttribute('x1', curX.toFixed(1));
    marker.setAttribute('x2', curX.toFixed(1));
    const xcNow = 1 / (2 * Math.PI * freqHz * 1e-6);
    const xlNow = 2 * Math.PI * freqHz * 0.1;
    ro.valueEl.textContent = `f = ${freqHz} Hz · X_C ≈ ${Math.round(xcNow)} Ω · X_L ≈ ${Math.round(xlNow)} Ω`;
  };

  makeSlider(controlsEl, { label: 'Frekans', min: 100, max: 2000, step: 50, value: freqHz, format: (v) => `${v} Hz`, onInput: (v) => { freqHz = v; drawGraph(); requestRedraw(); } });
  drawGraph();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      marker.setAttribute('opacity', (0.65 + Math.sin(t * 3.5) * 0.3).toFixed(2));
    }
  };
}

function e5RcLowPass({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'RC alçak geçiren süzgeç frekans yanıtı');
  let freqHz = 160;

  svgEl('rect', { x: 64, y: 66, width: 512, height: 176, rx: 10, fill: P.paper, stroke: P.line }, svg);
  const path = svgEl('path', { d: '', fill: 'none', stroke: P.slate, 'stroke-width': 2.8 }, svg);
  const dot = svgEl('circle', { cx: 200, cy: 120, r: 6, fill: P.amber }, svg);
  const ro = drawReadout(svg, 64, 266, 512, 56, 'RC alçak geçiren (1 kΩ, 1 µF)', '', P.slate);

  const sync = () => {
    let d = '';
    for (let i = 0; i <= 60; i++) {
      const f = 10 * Math.pow(100, i / 60);
      const r = computeRcLowPass(1000, 1e-6, f);
      const x = 64 + (i / 60) * 512;
      const y = 228 - Math.min(1, r.gain) * 144;
      d += `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)} `;
    }
    path.setAttribute('d', d);
    const now = computeRcLowPass(1000, 1e-6, freqHz);
    const u = Math.log10(freqHz / 10) / 2;
    dot.setAttribute('cx', (64 + u * 512).toFixed(1));
    dot.setAttribute('cy', (228 - now.gain * 144).toFixed(1));
    ro.valueEl.textContent = `f = ${freqHz} Hz · f_c ≈ ${now.fcHz.toFixed(1)} Hz · Kazanç: ${(now.gain * 100).toFixed(0)}% (${now.gainDb.toFixed(1)} dB)`;
  };

  makeSlider(controlsEl, { label: 'Giriş frekansı', min: 20, max: 1000, step: 10, value: freqHz, format: (v) => `${v} Hz`, onInput: (v) => { freqHz = v; sync(); requestRedraw(); } });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      dot.setAttribute('r', (5.5 + Math.sin(t * 4) * 1.4).toFixed(1));
    }
  };
}

function e5MainsGrounding({ canvasEl, controlsEl, requestRedraw }) {
  const svg = createSvgStage(640, 360, 'Şebeke faz, nötr ve topraklama kaçak akım yolu');
  let fault = false;
  let grounded = true;

  drawWirePath(svg, 'M 70 100 L 290 100', P.coral, 3);
  svgText(svg, 72, 88, 'Faz (L)', { size: 11.5, fill: P.coral, weight: 600 });
  drawWirePath(svg, 'M 70 190 L 290 190', P.slate, 3);
  svgText(svg, 72, 178, 'Nötr (N)', { size: 11.5, fill: P.slate, weight: 600 });
  svgEl('rect', { x: 290, y: 74, width: 170, height: 146, rx: 14, fill: P.paper, stroke: P.ink, 'stroke-width': 2.5 }, svg);
  svgText(svg, 375, 148, 'Metal Gövde', { size: 13, fill: P.ink, anchor: 'middle', weight: 600 });
  const peWire = drawWirePath(svg, 'M 460 198 L 548 198 L 548 242', P.sage, 3);
  drawGround(svg, 548, 242);
  svgText(svg, 548, 186, 'Toprak (PE)', { size: 11, fill: P.sage, anchor: 'middle', weight: 600 });

  const normalL = createDotRunner(svg, [[70, 100], [290, 100]], 5, P.amber, 3.8);
  const normalN = createDotRunner(svg, [[290, 190], [70, 190]], 5, P.slate, 3.8);
  const leakDots = createDotRunner(svg, [[290, 100], [460, 198], [548, 198], [548, 242]], 7, P.coral, 4.5);
  const ro = drawReadout(svg, 60, 286, 520, 52, 'Koruma durumu', '', P.sage);

  const sync = () => {
    peWire.setAttribute('opacity', grounded ? '1' : '0.15');
    if (!fault) {
      ro.valueEl.textContent = 'Normal çalışma · gövdede kaçak yok';
      ro.valueEl.setAttribute('fill', P.sage);
    } else if (grounded) {
      ro.valueEl.textContent = 'Kaçak akım toprağa akıyor · sigorta/RCD korur';
      ro.valueEl.setAttribute('fill', P.amber);
    } else {
      ro.valueEl.textContent = 'Tehlike: topraklama yok, metal gövde enerjili';
      ro.valueEl.setAttribute('fill', P.coral);
    }
  };

  makeToggle(controlsEl, { label: 'Gövdeye kaçak arızası', checked: fault, onChange: (v) => { fault = v; sync(); requestRedraw(); } });
  makeToggle(controlsEl, { label: 'Topraklama bağlı', checked: grounded, onChange: (v) => { grounded = v; sync(); requestRedraw(); } });
  sync();
  canvasEl.appendChild(svg);

  return {
    tick(t) {
      const osc = Math.sin(t * 2.8) * 0.14;
      normalL.update(osc, !fault);
      normalN.update(osc, !fault);
      leakDots.update(t * 0.65, fault && grounded);
    }
  };
}

export const TEMEL_VISUALS = {
  e1_atom_conductor: e1AtomConductor,
  e1_vi_power: e1ViPower,
  e1_dc_ac: e1DcAc,
  e1_si_scale: e1SiScale,
  e1_multimeter_fuse: e1MultimeterFuse,
  e2_resistor_cross_section: e2ResistorCrossSection,
  e2_resistor_color_series: e2ResistorColorSeries,
  e2_power_heat: e2PowerHeat,
  e2_led_fault: e2LedFault,
  e3_kcl_node: e3KclNode,
  e3_kvl_loop: e3KvlLoop,
  e3_loaded_divider: e3LoadedDivider,
  e3_battery_internal_r: e3BatteryInternalR,
  e4_capacitor_field: e4CapacitorField,
  e4_inductor_flux: e4InductorFlux,
  e4_cap_vs_ind_compare: e4CapVsIndCompare,
  e5_sine_phasor: e5SinePhasor,
  e5_reactance_impedance: e5ReactanceImpedance,
  e5_rc_lowpass: e5RcLowPass,
  e5_mains_grounding: e5MainsGrounding
};
