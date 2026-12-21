/**
 * Aloft — Temel Elektrik (E1–E5) 3B Görsel ve Animasyon Fabrikaları (src/lessons/visuals3d/temel3d.js)
 *
 * 20 konu görselinin tamamını gerçek 3B bileşen modelleri, fiziksel mekanizma
 * animasyonları, çakışmasız etiketler ve gerektiğinde 2B köşe HUD grafikleriyle
 * üretir. Tüm sayısal değerler mevcut saf hesap fonksiyonlarından gelir.
 */

import * as THREE from 'three';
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
  C3D,
  addEdges,
  makeMat,
  createRoundedBox,
  createCylinderPart,
  createWireCurve,
  createElectronFlow,
  createFlowArrow,
  createFieldRings,
  createFieldArrows,
  createHeatGlowSprite,
  createAtomLattice,
  createResistor3D,
  createCapacitor3D,
  createInductor3D,
  createDiode3D,
  createBattery3D,
  createMultimeter3D,
  createBarMeter3D
} from './components3d.js';

const BAND_HEX = {
  siyah: 0x1a1a1a,
  kahve: 0x7a421d,
  kirmizi: 0xc22a22,
  turuncu: 0xd97706,
  sari: 0xe6c322,
  yesil: 0x2f855a,
  mavi: 0x2c6482,
  mor: 0x6b46c1,
  gri: 0x7f858d,
  beyaz: 0xf4f4f0,
  altin: 0xd4af37
};

function drawHudGrid(ctx, w, h) {
  ctx.strokeStyle = 'rgba(30,30,28,0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(10, h / 2);
  ctx.lineTo(w - 10, h / 2);
  ctx.moveTo(10, h - 14);
  ctx.lineTo(w - 10, h - 14);
  ctx.stroke();
}

/* =========================== E1: BÜYÜKLÜKLER & GÜVENLİK =========================== */

function e1AtomConductor3d() {
  const root = new THREE.Group();
  const base = createRoundedBox(4.0, 0.14, 2.0, 0.08, makeMat(C3D.paper, { transparent: true, opacity: 0.72 }));
  base.position.y = 0.07;
  addEdges(base, C3D.edge, 0.18);
  root.add(base);

  const lattice = createAtomLattice({ cols: 4, rows: 2, layers: 2 });
  root.add(lattice.group);

  const eField = createFieldArrows(3, C3D.amber, 0.7);
  eField.group.position.set(0, 1.55, 0);
  root.add(eField.group);

  const eArrow = createFlowArrow(C3D.slate, 0.9);
  eArrow.position.set(0, 0.25, 0.88);
  eArrow.rotation.y = Math.PI;
  root.add(eArrow);

  const iArrow = createFlowArrow(C3D.amber, 0.9);
  iArrow.position.set(0, 0.25, -0.88);
  root.add(iArrow);

  return {
    root,
    camera: { position: [0.6, 2.35, 5.1], target: [0, 0.82, 0] },
    controls: [
      {
        type: 'segmented',
        key: 'mode',
        label: 'Malzeme',
        options: [
          { label: 'İletken (bakır)', value: 'conductor' },
          { label: 'Yalıtkan (plastik)', value: 'insulator' }
        ]
      },
      { type: 'slider', key: 'voltageV', label: 'Gerilim', min: 0, max: 12, step: 0.5, format: (v) => `${v.toFixed(1)} V` }
    ],
    labels: [
      { anchor: [-1.1, 1.15, 0], text: 'Atom çekirdeği (+)', color: '#d97706', side: 'left' },
      { anchor: [0.5, 0.35, 0.92], text: 'Elektron akışı (e⁻)', color: '#2c6482', side: 'right' },
      { anchor: [0.5, 0.35, -0.92], text: 'Konvansiyonel I (+→−)', color: '#d97706', side: 'right' },
      { anchor: [0, 1.58, 0], text: 'Elektrik alanı (E)', color: '#d97706', side: 'left' }
    ],
    readSummary: (st) => {
      const v = Number(st.voltageV ?? 5);
      const isCond = (st.mode || 'conductor') === 'conductor';
      return isCond
        ? `İletken · V = ${v.toFixed(1)} V · Serbest elektronlar alana ters sürüklenir`
        : `Yalıtkan · V = ${v.toFixed(1)} V · Bağlı elektronlar akım taşımaz`;
    },
    update(_dt, st, t) {
      const v = Number(st.voltageV ?? 5);
      const isCond = (st.mode || 'conductor') === 'conductor';
      lattice.update(t, isCond ? v / 5 : 0, isCond);
      eField.setStrength(v / 10);
      eArrow.visible = isCond && v > 0.1;
      iArrow.visible = isCond && v > 0.1;
    }
  };
}
e1AtomConductor3d.defaultState = (p) => ({
  mode: p?.mode === 'insulator' ? 'insulator' : 'conductor',
  voltageV: 5
});

function e1ViPower3d() {
  const root = new THREE.Group();
  const batt = createBattery3D('5V');
  batt.group.position.set(-1.95, 0, 0);
  root.add(batt.group);

  const res = createResistor3D({ bands: [BAND_HEX.turuncu, BAND_HEX.turuncu, BAND_HEX.kahve, BAND_HEX.altin] });
  res.group.position.set(0.35, 1.25, 0);
  root.add(res.group);

  const heat = createHeatGlowSprite(C3D.coral, 1.6);
  heat.sprite.position.set(0.35, 1.25, 0);
  root.add(heat.sprite);

  const loopPts = [
    [-1.95, 1.56, 0],
    [-1.95, 1.9, 0],
    [1.95, 1.9, 0],
    [1.95, 0.25, 0],
    [-1.95, 0.25, 0]
  ];
  root.add(createWireCurve(loopPts, 0.036, C3D.dark));
  const flow = createElectronFlow(loopPts, 14, C3D.amber, 0.06);
  root.add(flow.mesh);

  const pBar = createBarMeter3D(C3D.coral, 1.6);
  pBar.group.position.set(2.45, 0, 0);
  root.add(pBar.group);

  return {
    root,
    camera: { position: [0.6, 2.3, 5.8], target: [0.2, 0.95, 0] },
    controls: [
      { type: 'slider', key: 'voltageV', label: 'Gerilim (V)', min: 1, max: 12, step: 0.5, format: (v) => `${v.toFixed(1)} V` },
      { type: 'slider', key: 'ohm', label: 'Direnç (R)', min: 100, max: 2000, step: 50, format: (v) => `${Math.round(v)} Ω` }
    ],
    labels: [
      { anchor: [-1.95, 1.4, 0], text: 'Gerilim kaynağı (V)', color: '#d97706', side: 'left' },
      { anchor: [0.35, 1.55, 0], text: 'Direnç (R)', color: '#2c6482', side: 'left' },
      { anchor: [2.45, 1.3, 0], text: 'Güç (P = V·I)', color: '#b85c38', side: 'right' }
    ],
    hud: {
      title: 'I = V / R & P = V·I',
      draw(ctx, st, _t, w, h) {
        const resCalc = computeOhm(st.voltageV ?? 5, st.ohm ?? 330);
        const powerMw = resCalc.powerW * 1000;
        drawHudGrid(ctx, w, h);
        ctx.fillStyle = '#2c6482';
        ctx.font = 'bold 12px monospace';
        ctx.fillText(`I = ${resCalc.currentMa.toFixed(2)} mA`, 12, 26);
        ctx.fillStyle = '#b85c38';
        ctx.fillText(`P = ${powerMw.toFixed(1)} mW`, 12, 46);
        const bw = Math.min(w - 24, (resCalc.currentMa / 120) * (w - 24));
        ctx.fillStyle = 'rgba(44,100,130,0.22)';
        ctx.fillRect(12, 62, w - 24, 14);
        ctx.fillStyle = '#2c6482';
        ctx.fillRect(12, 62, Math.max(4, bw), 14);
        const pw = Math.min(w - 24, (powerMw / 1400) * (w - 24));
        ctx.fillStyle = 'rgba(184,92,56,0.22)';
        ctx.fillRect(12, 84, w - 24, 14);
        ctx.fillStyle = '#b85c38';
        ctx.fillRect(12, 84, Math.max(4, pw), 14);
      }
    },
    readSummary: (st) => {
      const c = computeOhm(st.voltageV ?? 5, st.ohm ?? 330);
      return `V = ${Number(st.voltageV ?? 5).toFixed(1)} V · R = ${Math.round(st.ohm ?? 330)} Ω · I = ${c.currentMa.toFixed(2)} mA · P = ${(c.powerW * 1000).toFixed(1)} mW`;
    },
    update(dt, st) {
      const c = computeOhm(st.voltageV ?? 5, st.ohm ?? 330);
      const powerMw = c.powerW * 1000;
      flow.update(dt, Math.min(1.6, Math.max(0.08, c.currentMa / 45)));
      pBar.setLevel(powerMw / 900);
      heat.setIntensity(Math.min(1, powerMw / 700));
    }
  };
}
e1ViPower3d.defaultState = () => ({ voltageV: 5, ohm: 330 });

function e1DcAc3d() {
  const root = new THREE.Group();
  const dcPts = [[-2.3, 1.38, 0], [2.3, 1.38, 0]];
  const acPts = [[-2.3, 0.56, 0], [2.3, 0.56, 0]];
  root.add(createWireCurve(dcPts, 0.055, C3D.amber), createWireCurve(acPts, 0.055, C3D.slate));
  const dcFlow = createElectronFlow(dcPts, 10, C3D.amber, 0.085);
  const acFlow = createElectronFlow(acPts, 10, C3D.slate, 0.085);
  root.add(dcFlow.mesh, acFlow.mesh);

  const dcArrow = createFlowArrow(C3D.amber, 0.9);
  dcArrow.position.set(0, 1.65, 0);
  root.add(dcArrow);

  const acArrow = createFlowArrow(C3D.slate, 0.9);
  acArrow.position.set(0, 0.85, 0);
  root.add(acArrow);

  return {
    root,
    camera: { position: [0.2, 2.0, 5.2], target: [0, 0.98, 0] },
    controls: [
      {
        type: 'segmented',
        key: 'show',
        label: 'Görünüm',
        options: [
          { label: 'Birlikte', value: 'both' },
          { label: 'Sadece DC', value: 'dc' },
          { label: 'Sadece AC', value: 'ac' }
        ]
      },
      { type: 'slider', key: 'freq', label: 'AC hızı', min: 0.4, max: 3, step: 0.2, format: (v) => `${v.toFixed(1)}×` }
    ],
    labels: [
      { anchor: [-1.4, 1.48, 0], text: 'DC: sabit yön', color: '#d97706', side: 'left' },
      { anchor: [-1.4, 0.65, 0], text: 'AC: ileri-geri salınım', color: '#2c6482', side: 'left' }
    ],
    hud: {
      title: 'DC / AC dalga formu',
      draw(ctx, st, t, w, h) {
        drawHudGrid(ctx, w, h);
        const f = Number(st.freq ?? 1.2);
        if (st.show !== 'ac') {
          ctx.strokeStyle = '#d97706';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(10, 32);
          ctx.lineTo(w - 10, 32);
          ctx.stroke();
        }
        if (st.show !== 'dc') {
          ctx.strokeStyle = '#2c6482';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          for (let x = 10; x <= w - 10; x += 3) {
            const u = (x - 10) / (w - 20);
            const y = h * 0.66 - Math.sin(u * Math.PI * 4 * f - t * 3.2) * 24;
            if (x === 10) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }
    },
    readSummary: (st) =>
      `Görünüm: ${st.show === 'dc' ? 'DC' : st.show === 'ac' ? 'AC' : 'DC + AC'} · AC hızı ${Number(st.freq ?? 1.2).toFixed(1)}×`,
    update(dt, st, t) {
      const f = Number(st.freq ?? 1.2);
      const showDc = st.show !== 'ac';
      const showAc = st.show !== 'dc';
      dcFlow.update(dt, 0.36, showDc);
      dcArrow.visible = showDc;
      const acV = Math.cos(t * 2.5 * f);
      acFlow.update(dt, acV * 0.55, showAc);
      acArrow.visible = showAc;
      acArrow.rotation.y = acV >= 0 ? 0 : Math.PI;
    }
  };
}
e1DcAc3d.defaultState = () => ({ show: 'both', freq: 1.2 });

function e1SiScale3d() {
  const units = [
    { key: 'M', label: 'Mega (10⁶)', h: 2.2 },
    { key: 'k', label: 'kilo (10³)', h: 1.72 },
    { key: '', label: 'Temel (10⁰)', h: 1.28 },
    { key: 'm', label: 'mili (10⁻³)', h: 0.92 },
    { key: 'u', label: 'mikro (10⁻⁶)', h: 0.62 },
    { key: 'n', label: 'nano (10⁻⁹)', h: 0.38 }
  ];
  const root = new THREE.Group();
  const cols = [];
  units.forEach((u, i) => {
    const x = (i - 2.5) * 0.88;
    const mat = makeMat(C3D.paper, { roughness: 0.45 });
    const mesh = createRoundedBox(0.62, u.h, 0.62, 0.05, mat);
    mesh.position.set(x, u.h / 2, 0);
    addEdges(mesh);
    root.add(mesh);
    cols.push({ ...u, mesh, mat, x });
  });
  const orb = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 16, 14),
    makeMat(C3D.amber, { emissive: C3D.amber, emissiveIntensity: 0.35 })
  );
  root.add(orb);

  return {
    root,
    camera: { position: [0.4, 2.35, 6.2], target: [0, 1.0, 0] },
    controls: [
      {
        type: 'segmented',
        key: 'prefix',
        label: 'Önek',
        options: units.map((u) => ({ label: u.key || '1', value: u.key }))
      },
      { type: 'slider', key: 'val', label: 'Değer', min: 1, max: 10, step: 0.2, format: (v) => v.toFixed(1) }
    ],
    labels: units.map((u, i) => ({
      anchor: [(i - 2.5) * 0.88, u.h + 0.12, 0],
      text: u.label,
      side: i < 3 ? 'left' : 'right'
    })),
    readSummary: (st) => {
      const p = st.prefix ?? 'k';
      const v = Number(st.val ?? 2.2);
      const r = convertSiPrefix(v, p === 'u' ? 'µ' : p, '');
      return `${v.toFixed(1)} ${p === 'u' ? 'µ' : p} = ${r.result} (temel birim)`;
    },
    update(_dt, st, t) {
      const activeKey = st.prefix ?? 'k';
      for (const c of cols) {
        const isOn = c.key === activeKey;
        c.mat.color.setHex(isOn ? C3D.slate : C3D.paper);
        if (isOn) {
          orb.position.set(c.x, c.h + 0.34 + Math.sin(t * 3.1) * 0.08, 0);
        }
      }
    }
  };
}
e1SiScale3d.defaultState = () => ({ prefix: 'k', val: 2.2 });

function e1MultimeterFuse3d() {
  const root = new THREE.Group();
  const batt = createBattery3D('5V');
  batt.group.position.set(-2.1, 0, 0);
  root.add(batt.group);

  const load = createResistor3D({ bands: [BAND_HEX.kahve, BAND_HEX.siyah, BAND_HEX.kahve, BAND_HEX.altin], length: 1.2 });
  load.group.position.set(0, 0.45, 0);
  root.add(load.group);

  // Cam sigorta tüpü
  const fuseTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 0.88, 16),
    makeMat(0xffffff, { transparent: true, opacity: 0.45 })
  );
  fuseTube.rotation.z = Math.PI / 2;
  fuseTube.position.set(-1.0, 1.55, 0);
  addEdges(fuseTube, C3D.edge, 0.3);
  const fuseWire = createWireCurve([[-1.42, 1.55, 0], [-0.58, 1.55, 0]], 0.024, C3D.copper);
  const fuseGlow = createHeatGlowSprite(C3D.coral, 1.5);
  fuseGlow.sprite.position.set(-1.0, 1.55, 0);
  root.add(fuseTube, fuseWire, fuseGlow.sprite);

  const meter = createMultimeter3D();
  meter.group.position.set(2.0, 0, 0);
  root.add(meter.group);

  const normalPts = [[-2.1, 1.55, 0], [-1.0, 1.55, 0], [0.8, 1.55, 0], [0.8, 0.45, 0], [-2.1, 0.45, 0]];
  root.add(createWireCurve(normalPts, 0.032, C3D.dark));
  const probes = createWireCurve([[0.8, 1.55, 0], [1.65, 1.15, 0.2]], 0.028, C3D.coral);
  const probesNeg = createWireCurve([[0.8, 0.45, 0], [1.65, 0.72, 0.2]], 0.028, C3D.slate);
  root.add(probes, probesNeg);
  const flow = createElectronFlow(normalPts, 14, C3D.amber, 0.055);
  root.add(flow.mesh);

  let lastKey = '';
  return {
    root,
    camera: { position: [0.3, 2.35, 6.2], target: [0.0, 0.95, 0] },
    controls: [
      {
        type: 'segmented',
        key: 'cfg',
        label: 'Bağlantı',
        options: [
          { label: 'Voltmetre paralel', value: 'v_par' },
          { label: 'Ampermetre seri', value: 'a_ser' },
          { label: 'Ampermetre paralel (hata)', value: 'a_par' },
          { label: 'Voltmetre seri (hata)', value: 'v_ser' }
        ]
      }
    ],
    labels: [
      { anchor: [-1.0, 1.82, 0], text: 'Sigorta teli', color: '#b85c38', side: 'left' },
      { anchor: [0, 0.78, 0], text: 'Yük (100 Ω)', color: '#2c6482', side: 'left' },
      { anchor: [2.0, 2.05, 0], text: 'Multimetre', color: '#d97706', side: 'right' }
    ],
    readSummary: (st) => {
      const [mode, wire] = parseMeterCfg(st.cfg);
      const r = evaluateMultimeterWiring(mode, wire, 5, 100);
      return `${r.title} · ${r.reading}`;
    },
    update(dt, st, t) {
      const [mode, wire] = parseMeterCfg(st.cfg);
      const r = evaluateMultimeterWiring(mode, wire, 5, 100);
      const isShort = r.status === 'fault' && mode === 'ammeter';
      const key = `${mode}_${wire}`;
      if (key !== lastKey) {
        lastKey = key;
        meter.updateLcd(isShort ? 'KISA DEV.' : r.reading, r.status === 'ok' ? 'DOĞRU' : 'HATA', r.status !== 'ok');
        meter.knob.rotation.z = mode === 'ammeter' ? -0.6 : 0.6;
        fuseWire.visible = !isShort;
      }
      fuseGlow.setIntensity(isShort ? 0.55 + Math.sin(t * 9) * 0.35 : 0);
      flow.setColor(isShort ? C3D.coral : C3D.amber);
      flow.update(dt, isShort ? 1.4 : mode === 'voltmeter' && wire === 'series' ? 0.04 : 0.35);
    }
  };
}
e1MultimeterFuse3d.defaultState = () => ({ cfg: 'v_par' });
function parseMeterCfg(cfg) {
  if (cfg === 'a_ser') return ['ammeter', 'series'];
  if (cfg === 'a_par') return ['ammeter', 'parallel'];
  if (cfg === 'v_ser') return ['voltmeter', 'series'];
  return ['voltmeter', 'parallel'];
}

/* =========================== E2: DİRENÇ & GÜÇ =========================== */

function e2ResistorCrossSection3d() {
  const root = new THREE.Group();
  const res = createResistor3D({ cutaway: true, length: 2.6, radius: 0.52 });
  res.group.position.set(0, 1.0, 0);
  root.add(res.group);
  const heat = createHeatGlowSprite(C3D.coral, 2.2);
  heat.sprite.position.set(0, 1.0, 0);
  root.add(heat.sprite);
  const flow = createElectronFlow([[-2.2, 1.0, 0], [2.2, 1.0, 0]], 16, C3D.slate, 0.068);
  root.add(flow.mesh);

  return {
    root,
    camera: { position: [0.3, 1.85, 4.9], target: [0, 1.0, 0] },
    controls: [
      { type: 'slider', key: 'len', label: 'Uzunluk (L)', min: 0.6, max: 1.5, step: 0.1, format: (v) => `${v.toFixed(1)}×` },
      { type: 'slider', key: 'area', label: 'Kesit alanı (A)', min: 0.6, max: 1.6, step: 0.1, format: (v) => `${v.toFixed(1)}×` }
    ],
    labels: [
      { anchor: [0, 1.6, 0], text: 'R = ρ · L / A (kesit)', color: '#2c6482', side: 'left' },
      { anchor: [1.5, 1.0, 0], text: 'Helis film yolu', color: '#d97706', side: 'right' }
    ],
    readSummary: (st) => {
      const len = Number(st.len ?? 1);
      const area = Number(st.area ?? 1);
      return `Bağıl direnç: ${(len / area).toFixed(2)}× (uzunluk ↑ direnç ↑, kesit ↑ direnç ↓)`;
    },
    update(dt, st) {
      const len = Number(st.len ?? 1);
      const area = Number(st.area ?? 1);
      const relR = len / area;
      res.group.scale.set(len, Math.sqrt(area), Math.sqrt(area));
      flow.update(dt, Math.max(0.08, 0.45 / relR));
      heat.setIntensity(Math.min(0.85, (relR - 0.35) * 0.45));
    }
  };
}
e2ResistorCrossSection3d.defaultState = () => ({ len: 1.0, area: 1.0 });

function e2ResistorColorSeries3d() {
  const root = new THREE.Group();
  const r1 = createResistor3D({ bands: [BAND_HEX.kahve, BAND_HEX.siyah, BAND_HEX.kirmizi, BAND_HEX.altin], length: 1.45 });
  r1.group.position.set(0, 1.38, 0);
  const r2 = createResistor3D({ bands: [BAND_HEX.kahve, BAND_HEX.siyah, BAND_HEX.kirmizi, BAND_HEX.altin], length: 1.45 });
  r2.group.position.set(0, 0.56, 0);
  root.add(r1.group, r2.group);

  const wireP = createWireCurve([[-1.8, 1.38, 0], [-1.8, 0.56, 0]], 0.032, C3D.dark);
  const wireP2 = createWireCurve([[1.8, 1.38, 0], [1.8, 0.56, 0]], 0.032, C3D.dark);
  root.add(wireP, wireP2);
  const flow1 = createElectronFlow([[-1.8, 1.38, 0], [1.8, 1.38, 0]], 8, C3D.slate, 0.055);
  const flow2 = createElectronFlow([[-1.8, 0.56, 0], [1.8, 0.56, 0]], 8, C3D.slate, 0.055);
  root.add(flow1.mesh, flow2.mesh);

  const bandMap = [
    ['kahve', 'siyah', 'kirmizi', 'altin'],
    ['kirmizi', 'kirmizi', 'kirmizi', 'altin'],
    ['turuncu', 'turuncu', 'kirmizi', 'altin'],
    ['sari', 'mor', 'kirmizi', 'altin']
  ];
  let lastIdx = -1;

  return {
    root,
    camera: { position: [0.3, 1.9, 5.2], target: [0, 0.96, 0] },
    controls: [
      {
        type: 'segmented',
        key: 'preset',
        label: 'Renk kodu',
        options: [
          { label: '1 kΩ', value: 0 },
          { label: '2.2 kΩ', value: 1 },
          { label: '3.3 kΩ', value: 2 },
          { label: '4.7 kΩ', value: 3 }
        ]
      },
      {
        type: 'segmented',
        key: 'conn',
        label: 'Bağlantı',
        options: [
          { label: 'Paralel', value: 'parallel' },
          { label: 'Seri', value: 'series' }
        ]
      }
    ],
    labels: [
      { anchor: [0, 1.72, 0], text: 'R1 (özdeş)', color: '#2c6482', side: 'left' },
      { anchor: [0, 0.22, 0], text: 'R2 (özdeş)', color: '#d97706', side: 'right' }
    ],
    readSummary: (st) => {
      const b = bandMap[st.preset ?? 0] || bandMap[0];
      const one = decodeResistorBands(b[0], b[1], b[2], b[3]).resistanceOhm;
      const eq = combineResistors(one, one, st.conn || 'parallel');
      return `Tek: ${(one / 1000).toFixed(1)} kΩ · ${st.conn === 'series' ? 'Seri' : 'Paralel'} eşdeğer: ${(eq / 1000).toFixed(2)} kΩ`;
    },
    update(dt, st) {
      const pIdx = st.preset ?? 0;
      if (pIdx !== lastIdx) {
        lastIdx = pIdx;
        const b = bandMap[pIdx] || bandMap[0];
        b.forEach((name, i) => {
          r1.bandMeshes[i]?.material?.color?.setHex(BAND_HEX[name]);
          r2.bandMeshes[i]?.material?.color?.setHex(BAND_HEX[name]);
        });
      }
      const isSer = st.conn === 'series';
      wireP.visible = !isSer;
      wireP2.visible = !isSer;
      r1.group.position.set(isSer ? -1.1 : 0, isSer ? 1.0 : 1.38, 0);
      r2.group.position.set(isSer ? 1.1 : 0, isSer ? 1.0 : 0.56, 0);
      flow1.update(dt, isSer ? 0.22 : 0.42);
      flow2.update(dt, isSer ? 0.22 : 0.42);
    }
  };
}
e2ResistorColorSeries3d.defaultState = () => ({ preset: 0, conn: 'parallel' });

function e2PowerHeat3d() {
  const root = new THREE.Group();
  const res = createResistor3D({ length: 2.0, radius: 0.36 });
  res.group.position.set(0, 1.0, 0);
  root.add(res.group);
  const heat = createHeatGlowSprite(C3D.coral, 2.5);
  heat.sprite.position.set(0, 1.05, 0);
  root.add(heat.sprite);
  const flow = createElectronFlow([[-2.2, 1.0, 0], [2.2, 1.0, 0]], 14, C3D.amber, 0.06);
  root.add(flow.mesh);
  const meter = createBarMeter3D(C3D.coral, 1.7);
  meter.group.position.set(2.35, 0, 0);
  root.add(meter.group);

  return {
    root,
    camera: { position: [0.5, 1.9, 5.2], target: [0.2, 0.96, 0] },
    controls: [
      { type: 'slider', key: 'voltageV', label: 'Gerilim', min: 1, max: 12, step: 0.5, format: (v) => `${v.toFixed(1)} V` },
      { type: 'slider', key: 'ohm', label: 'Direnç', min: 50, max: 1000, step: 50, format: (v) => `${Math.round(v)} Ω` }
    ],
    labels: [
      { anchor: [0, 1.48, 0], text: '¼ W (0.25 W) direnç', color: '#b85c38', side: 'left' },
      { anchor: [2.35, 1.35, 0], text: 'Güç / sınır oranı', color: '#b85c38', side: 'right' }
    ],
    readSummary: (st) => {
      const r = evaluateResistorPower(st.voltageV ?? 5, st.ohm ?? 100, 0.25);
      return `P = ${r.powerW.toFixed(3)} W (%${Math.round(r.ratioPct)}) · ${r.status === 'over' ? 'Aşırı ısınma riski' : 'Güvenli'}`;
    },
    update(dt, st, t) {
      const r = evaluateResistorPower(st.voltageV ?? 5, st.ohm ?? 100, 0.25);
      const ratio = r.ratioPct / 100;
      const pulse = r.status === 'over' ? 0.14 * Math.sin(t * 7) : 0;
      heat.setIntensity(Math.min(1, ratio * 0.72 + pulse));
      res.bodyMat.emissive.setHex(r.status === 'over' ? C3D.coral : 0x000000);
      res.bodyMat.emissiveIntensity = r.status === 'over' ? 0.35 + pulse : 0;
      meter.setLevel(Math.min(1.15, ratio * 0.85));
      flow.update(dt, Math.min(1.5, r.currentA * 6));
    }
  };
}
e2PowerHeat3d.defaultState = () => ({ voltageV: 5, ohm: 100 });

function e2LedFault3d() {
  const root = new THREE.Group();
  const batt = createBattery3D('5V');
  batt.group.position.set(-1.9, 0, 0);
  const res = createResistor3D({ length: 1.25 });
  res.group.position.set(-0.2, 1.56, 0);
  const led = createDiode3D({ kind: 'led', color: C3D.sage });
  led.group.position.set(1.7, 1.0, 0);
  root.add(batt.group, res.group, led.group);

  const pts = [[-1.9, 1.56, 0], [1.7, 1.56, 0], [1.7, 0.35, 0], [-1.9, 0.35, 0]];
  root.add(createWireCurve(pts, 0.032, C3D.dark));
  const flow = createElectronFlow(pts, 12, C3D.amber, 0.055);
  root.add(flow.mesh);

  return {
    root,
    camera: { position: [0.2, 2.0, 5.4], target: [0, 0.95, 0] },
    controls: [
      { type: 'toggle', key: 'hasR', label: 'Seri direnç takılı', format: (on) => (on ? 'Seri direnç takılı' : 'Dirençsiz (hata)') },
      { type: 'slider', key: 'ohm', label: 'Seri R', min: 100, max: 1000, step: 10, format: (v) => `${Math.round(v)} Ω` }
    ],
    labels: [
      { anchor: [-0.2, 1.85, 0], text: 'Akım sınırlama R', color: '#2c6482', side: 'left' },
      { anchor: [1.7, 1.55, 0], text: 'LED (Vf ≈ 2.0 V)', color: '#2f855a', side: 'right' }
    ],
    readSummary: (st) => {
      const iMa = st.hasR ? ((5 - 2) / Number(st.ohm ?? 330)) * 1000 : 120;
      return st.hasR
        ? `I ≈ ${iMa.toFixed(1)} mA · ${iMa > 20 ? 'Yüksek parlaklık' : 'Güvenli'}`
        : 'Dirençsiz: aşırı akım, LED hasar riski';
    },
    update(dt, st, t) {
      const ok = Boolean(st.hasR);
      res.group.visible = ok;
      const iMa = ok ? ((5 - 2) / Number(st.ohm ?? 330)) * 1000 : 120;
      const col = ok ? C3D.sage : C3D.coral;
      led.domeMat.color.setHex(col);
      led.domeMat.emissive.setHex(col);
      led.domeMat.emissiveIntensity = ok ? Math.min(1.0, iMa / 15) : 0.9 + Math.sin(t * 10) * 0.3;
      led.glow.setColor(col);
      led.glow.setIntensity(ok ? Math.min(0.85, iMa / 18) : 0.95);
      flow.update(dt, ok ? Math.min(0.9, iMa / 25) : 1.4);
    }
  };
}
e2LedFault3d.defaultState = () => ({ hasR: true, ohm: 330 });

/* =========================== E3: KCL / KVL & KAYNAKLAR =========================== */

function e3KclNode3d() {
  const root = new THREE.Group();
  const nodeSphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 18, 16),
    makeMat(C3D.amber, { roughness: 0.32, metalness: 0.45 })
  );
  nodeSphere.position.set(-0.6, 1.0, 0);
  root.add(nodeSphere);

  const r1 = createResistor3D({ length: 1.2 });
  r1.group.position.set(1.1, 1.45, 0);
  const r2 = createResistor3D({ length: 1.2 });
  r2.group.position.set(1.1, 0.55, 0);
  root.add(r1.group, r2.group);

  const inPts = [[-2.4, 1.0, 0], [-0.6, 1.0, 0]];
  const upPts = [[-0.6, 1.0, 0], [-0.1, 1.45, 0], [2.4, 1.45, 0]];
  const dnPts = [[-0.6, 1.0, 0], [-0.1, 0.55, 0], [2.4, 0.55, 0]];
  root.add(
    createWireCurve(inPts, 0.04, C3D.dark),
    createWireCurve(upPts, 0.032, C3D.sage),
    createWireCurve(dnPts, 0.032, C3D.amber)
  );
  const fIn = createElectronFlow(inPts, 7, C3D.slate, 0.068);
  const f1 = createElectronFlow(upPts, 9, C3D.sage, 0.056);
  const f2 = createElectronFlow(dnPts, 9, C3D.amber, 0.056);
  root.add(fIn.mesh, f1.mesh, f2.mesh);

  return {
    root,
    camera: { position: [0.3, 1.9, 5.4], target: [0.1, 1.0, 0] },
    controls: [
      { type: 'slider', key: 'r1', label: 'R1 (üst)', min: 100, max: 600, step: 20, format: (v) => `${Math.round(v)} Ω` },
      { type: 'slider', key: 'r2', label: 'R2 (alt)', min: 100, max: 600, step: 20, format: (v) => `${Math.round(v)} Ω` }
    ],
    labels: [
      { anchor: [-0.6, 1.28, 0], text: 'Düğüm: I = I₁ + I₂', color: '#d97706', side: 'left' },
      { anchor: [1.1, 1.75, 0], text: 'Üst kol (I₁)', color: '#2f855a', side: 'right' },
      { anchor: [1.1, 0.25, 0], text: 'Alt kol (I₂)', color: '#d97706', side: 'right' }
    ],
    readSummary: (st) => {
      const s = solveKclKvlCircuit(9, 100, st.r1 ?? 200, st.r2 ?? 300);
      return `I = ${(s.iTotal * 1000).toFixed(1)} mA = ${(s.i1 * 1000).toFixed(1)} mA + ${(s.i2 * 1000).toFixed(1)} mA`;
    },
    update(dt, st) {
      const s = solveKclKvlCircuit(9, 100, st.r1 ?? 200, st.r2 ?? 300);
      fIn.update(dt, (s.iTotal * 1000) / 80);
      f1.update(dt, (s.i1 * 1000) / 80);
      f2.update(dt, (s.i2 * 1000) / 80);
    }
  };
}
e3KclNode3d.defaultState = () => ({ r1: 200, r2: 300 });

function e3KvlLoop3d() {
  const root = new THREE.Group();
  const batt = createBattery3D('9V');
  batt.group.position.set(-2.0, 0, 0);
  const rs = createResistor3D({ length: 1.1 });
  rs.group.position.set(-0.3, 1.56, 0);
  const rl = createResistor3D({ length: 1.1 });
  rl.group.position.set(1.3, 1.56, 0);
  root.add(batt.group, rs.group, rl.group);

  const pts = [[-2.0, 1.56, 0], [2.1, 1.56, 0], [2.1, 0.3, 0], [-2.0, 0.3, 0]];
  root.add(createWireCurve(pts, 0.034, C3D.dark));
  const flow = createElectronFlow(pts, 14, C3D.slate, 0.056);
  root.add(flow.mesh);

  const b1 = createBarMeter3D(C3D.amber, 1.2);
  b1.group.position.set(-0.3, 0, 0.9);
  const b2 = createBarMeter3D(C3D.sage, 1.2);
  b2.group.position.set(1.3, 0, 0.9);
  root.add(b1.group, b2.group);

  return {
    root,
    camera: { position: [0.3, 2.2, 5.8], target: [0.1, 0.95, 0.2] },
    controls: [
      { type: 'slider', key: 'v', label: 'Kaynak', min: 3, max: 12, step: 0.5, format: (v) => `${v.toFixed(1)} V` },
      { type: 'slider', key: 'rs', label: 'Seri Rs', min: 50, max: 400, step: 25, format: (v) => `${Math.round(v)} Ω` }
    ],
    labels: [
      { anchor: [-2.0, 1.35, 0], text: 'V_kaynak', color: '#d97706', side: 'left' },
      { anchor: [-0.3, 1.85, 0], text: 'V_Rs', color: '#d97706', side: 'left' },
      { anchor: [1.3, 1.85, 0], text: 'V_yük', color: '#2f855a', side: 'right' }
    ],
    readSummary: (st) => {
      const s = solveKclKvlCircuit(st.v ?? 9, st.rs ?? 150, 220, 220);
      return `+${Number(st.v ?? 9).toFixed(1)} V − ${s.vSeries.toFixed(2)} V − ${s.vNode.toFixed(2)} V = 0 V`;
    },
    update(dt, st) {
      const v = Number(st.v ?? 9);
      const s = solveKclKvlCircuit(v, st.rs ?? 150, 220, 220);
      b1.setLevel(s.vSeries / Math.max(1, v));
      b2.setLevel(s.vNode / Math.max(1, v));
      flow.update(dt, (s.iTotal * 1000) / 100);
    }
  };
}
e3KvlLoop3d.defaultState = () => ({ v: 9, rs: 150 });

function e3LoadedDivider3d() {
  const root = new THREE.Group();
  const r1 = createResistor3D({ length: 1.05 });
  r1.group.rotation.z = Math.PI / 2;
  r1.group.position.set(-0.9, 1.75, 0);
  const r2 = createResistor3D({ length: 1.05 });
  r2.group.rotation.z = Math.PI / 2;
  r2.group.position.set(-0.9, 0.55, 0);
  const rLoad = createResistor3D({ length: 1.05 });
  rLoad.group.rotation.z = Math.PI / 2;
  rLoad.group.position.set(0.6, 0.55, 0);
  root.add(r1.group, r2.group, rLoad.group);
  root.add(createWireCurve([[-0.9, 1.15, 0], [0.6, 1.15, 0]], 0.032, C3D.slate));
  const flow = createElectronFlow([[-0.9, 2.35, 0], [-0.9, 0.02, 0]], 10, C3D.amber, 0.052);
  root.add(flow.mesh);

  const barIdeal = createBarMeter3D(C3D.sage, 1.7);
  barIdeal.group.position.set(1.55, 0, 0);
  const barLoad = createBarMeter3D(C3D.coral, 1.7);
  barLoad.group.position.set(2.3, 0, 0);
  root.add(barIdeal.group, barLoad.group);

  return {
    root,
    camera: { position: [0.6, 2.1, 5.8], target: [0.45, 1.05, 0] },
    controls: [
      { type: 'slider', key: 'rLoad', label: 'Yük direnci', min: 100, max: 10000, step: 100, format: (v) => (v >= 1000 ? `${(v / 1000).toFixed(1)} kΩ` : `${v} Ω`) }
    ],
    labels: [
      { anchor: [-0.9, 1.9, 0], text: 'R1 (1 kΩ)', color: '#2c6482', side: 'left' },
      { anchor: [-0.9, 0.65, 0], text: 'R2 (1 kΩ)', color: '#2c6482', side: 'left' },
      { anchor: [1.55, 1.35, 0], text: 'Yüksüz / Yüklü', color: '#b85c38', side: 'right' }
    ],
    readSummary: (st) => {
      const c = computeLoadedDivider(5, 1000, 1000, st.rLoad ?? 10000);
      return `Yüksüz: ${c.vUnloaded.toFixed(2)} V · Yüklü: ${c.vLoaded.toFixed(2)} V (−%${c.dropPct.toFixed(1)})`;
    },
    update(dt, st) {
      const c = computeLoadedDivider(5, 1000, 1000, st.rLoad ?? 10000);
      barIdeal.setLevel(c.vUnloaded / 5);
      barLoad.setLevel(c.vLoaded / 5);
      flow.update(dt, 0.25 + (1000 / Math.max(100, st.rLoad ?? 10000)) * 0.25);
    }
  };
}
e3LoadedDivider3d.defaultState = () => ({ rLoad: 10000 });

function e3BatteryInternalR3d() {
  const root = new THREE.Group();
  const caseBox = createRoundedBox(2.0, 1.5, 1.3, 0.1, makeMat(C3D.amberSoft, { transparent: true, opacity: 0.35, depthWrite: false }));
  caseBox.position.set(-0.9, 0.85, 0);
  addEdges(caseBox, C3D.amber, 0.5);
  const batt = createBattery3D('9V');
  batt.group.position.set(-1.35, 0.12, 0);
  batt.group.scale.setScalar(0.8);
  const rInt = createResistor3D({ length: 0.85, radius: 0.18 });
  rInt.group.position.set(-0.4, 1.1, 0);
  const heat = createHeatGlowSprite(C3D.coral, 1.3);
  heat.sprite.position.set(-0.4, 1.1, 0);
  const load = createResistor3D({ length: 1.1 });
  load.group.position.set(1.55, 0.8, 0);
  root.add(caseBox, batt.group, rInt.group, heat.sprite, load.group);

  const pts = [[-1.35, 1.38, 0], [1.55, 1.38, 0], [1.55, 0.25, 0], [-1.35, 0.25, 0]];
  root.add(createWireCurve(pts, 0.032, C3D.dark));
  const flow = createElectronFlow(pts, 12, C3D.amber, 0.055);
  root.add(flow.mesh);

  const vBar = createBarMeter3D(C3D.sage, 1.6);
  vBar.group.position.set(2.45, 0, 0);
  root.add(vBar.group);

  return {
    root,
    camera: { position: [0.3, 2.0, 5.6], target: [0.2, 0.9, 0] },
    controls: [
      { type: 'slider', key: 'rLoad', label: 'Yük direnci', min: 2, max: 30, step: 1, format: (v) => `${v} Ω` }
    ],
    labels: [
      { anchor: [-0.4, 1.38, 0], text: 'İç direnç (r_iç = 1.5 Ω)', color: '#b85c38', side: 'left' },
      { anchor: [1.55, 1.1, 0], text: 'Yük', color: '#2c6482', side: 'right' },
      { anchor: [2.45, 1.3, 0], text: 'Uç gerilimi', color: '#2f855a', side: 'right' }
    ],
    readSummary: (st) => {
      const c = computeBatterySag(9, 1.5, st.rLoad ?? 10);
      return `Uç gerilimi: ${c.vTerminal.toFixed(2)} V · İç ısı kaybı: ${c.pLossW.toFixed(2)} W`;
    },
    update(dt, st) {
      const c = computeBatterySag(9, 1.5, st.rLoad ?? 10);
      vBar.setLevel(c.vTerminal / 9);
      heat.setIntensity(Math.min(1, c.pLossW / 6));
      flow.update(dt, Math.min(1.5, c.currentA * 0.45));
    }
  };
}
e3BatteryInternalR3d.defaultState = () => ({ rLoad: 10 });

/* =========================== E4: KAPASİTÖR & BOBİN =========================== */

function e4CapacitorField3d() {
  const root = new THREE.Group();
  const cap = createCapacitor3D({ kind: 'plates' });
  cap.group.position.set(0, 1.0, 0);
  root.add(cap.group);
  const eField = createFieldArrows(5, C3D.slate, 0.72);
  eField.group.position.set(0, 1.0, 0);
  root.add(eField.group);

  const wireL = createWireCurve([[-2.2, 1.0, 0], [-0.52, 1.0, 0]], 0.036, C3D.slate);
  const wireR = createWireCurve([[0.52, 1.0, 0], [2.2, 1.0, 0]], 0.036, C3D.amber);
  root.add(wireL, wireR);
  const flowL = createElectronFlow([[-2.2, 1.0, 0], [-0.52, 1.0, 0]], 6, C3D.slate, 0.06);
  const flowR = createElectronFlow([[0.52, 1.0, 0], [2.2, 1.0, 0]], 6, C3D.amber, 0.06);
  root.add(flowL.mesh, flowR.mesh);

  return {
    root,
    camera: { position: [1.8, 2.0, 4.9], target: [0, 0.96, 0] },
    controls: [
      {
        type: 'segmented',
        key: 'mode',
        label: 'Durum',
        options: [
          { label: 'Şarj', value: 'charge' },
          { label: 'Deşarj', value: 'discharge' }
        ]
      }
    ],
    labels: [
      { anchor: [-0.46, 1.72, 0], text: 'İletken plaka (−)', color: '#2c6482', side: 'left' },
      { anchor: [0.46, 1.72, 0], text: 'İletken plaka (+)', color: '#d97706', side: 'right' },
      { anchor: [0, 1.0, 0.5], text: 'Elektrik alanı (E)', color: '#2c6482', side: 'right' }
    ],
    hud: {
      title: 'RC eğrisi (τ = R·C)',
      draw(ctx, st, t, w, h) {
        const res = computeRcResponse(1000, 100e-6, 5, st.mode || 'charge');
        drawHudGrid(ctx, w, h);
        ctx.strokeStyle = st.mode === 'discharge' ? '#b85c38' : '#2f855a';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        for (let i = 0; i < res.points.length; i++) {
          const x = 10 + (i / (res.points.length - 1)) * (w - 20);
          const y = h - 18 - (res.points[i].voltageV / 5) * (h - 32);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        const phase = (t * 0.35) % 1;
        const idx = Math.min(res.points.length - 1, Math.floor(phase * res.points.length));
        const px = 10 + phase * (w - 20);
        const py = h - 18 - (res.points[idx].voltageV / 5) * (h - 32);
        ctx.fillStyle = '#d97706';
        ctx.beginPath();
        ctx.arc(px, py, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    readSummary: (st) => {
      const r = computeRcResponse(1000, 100e-6, 5, st.mode || 'charge');
      return `${st.mode === 'discharge' ? 'Deşarj' : 'Şarj'} · τ = ${(r.tauS * 1000).toFixed(0)} ms · Elektrik alanında enerji`;
    },
    update(dt, st, t) {
      const phase = (t * 0.35) % 1;
      const chargeLevel = st.mode === 'discharge' ? Math.exp(-phase * 5) : 1 - Math.exp(-phase * 5);
      eField.setStrength(chargeLevel);
      const speed = (1 - phase) * (st.mode === 'discharge' ? -0.6 : 0.6);
      flowL.update(dt, speed, Math.abs(speed) > 0.03);
      flowR.update(dt, speed, Math.abs(speed) > 0.03);
    }
  };
}
e4CapacitorField3d.defaultState = () => ({ mode: 'charge' });

function e4InductorFlux3d() {
  const root = new THREE.Group();
  const ind = createInductor3D({ turns: 8, radius: 0.48, length: 2.2, core: true });
  ind.group.position.set(0, 1.0, 0);
  root.add(ind.group);

  const bRings = createFieldRings(5, 0.85, C3D.slate);
  bRings.group.position.set(0, 1.0, 0);
  root.add(bRings.group);

  const spikeGlow = createHeatGlowSprite(C3D.coral, 2.2);
  spikeGlow.sprite.position.set(1.4, 1.0, 0);
  root.add(spikeGlow.sprite);

  const flow = createElectronFlow([[-2.2, 1.0, 0], [2.2, 1.0, 0]], 12, C3D.amber, 0.058);
  root.add(flow.mesh);

  return {
    root,
    camera: { position: [1.6, 2.0, 5.1], target: [0, 0.96, 0] },
    controls: [
      { type: 'toggle', key: 'swOn', label: 'Anahtar', format: (on) => (on ? 'Anahtar kapalı' : 'Anahtar açık (kesildi)') },
      { type: 'toggle', key: 'flyback', label: 'Flyback diyot', format: (on) => (on ? 'Flyback takılı' : 'Flyback yok') }
    ],
    labels: [
      { anchor: [0, 1.65, 0], text: 'Manyetik alan halkaları (B)', color: '#2c6482', side: 'left' },
      { anchor: [1.4, 1.0, 0], text: 'Endüktif sıçrama', color: '#b85c38', side: 'right' }
    ],
    readSummary: (st) => {
      const c = computeInductorSpike(0.02, 1, 100e-6, Boolean(st.flyback), 12);
      return st.swOn
        ? 'Akım akıyor: bobinde manyetik alan depolanıyor'
        : `Anahtar kesildi · Tepe: ${c.peakVoltageV.toFixed(1)} V (${st.flyback ? 'sönümlendi' : 'korumasız'})`;
    },
    update(dt, st, t) {
      const on = Boolean(st.swOn);
      bRings.update(t, on ? 1.05 : 0.3 + 0.25 * Math.abs(Math.sin(t * 7)), 'x');
      spikeGlow.setIntensity(!on && !st.flyback ? 0.5 + Math.sin(t * 10) * 0.4 : 0);
      flow.update(dt, on ? 0.45 : st.flyback ? 0.22 : 0.04, on || st.flyback);
    }
  };
}
e4InductorFlux3d.defaultState = () => ({ swOn: true, flyback: true });

function e4CapVsIndCompare3d() {
  const root = new THREE.Group();
  const cap = createCapacitor3D({ kind: 'plates' });
  cap.group.scale.setScalar(0.8);
  cap.group.position.set(-1.5, 0.95, 0);
  const eField = createFieldArrows(3, C3D.sage, 0.52);
  eField.group.position.set(-1.5, 0.95, 0);

  const ind = createInductor3D({ turns: 6, radius: 0.36, length: 1.5 });
  ind.group.position.set(1.5, 0.95, 0);
  const bRings = createFieldRings(3, 0.65, C3D.amber);
  bRings.group.position.set(1.5, 0.95, 0);
  root.add(cap.group, eField.group, ind.group, bRings.group);

  return {
    root,
    camera: { position: [0.3, 2.1, 5.6], target: [0, 0.96, 0] },
    controls: [
      { type: 'toggle', key: 'pulse', label: 'Darbe ver', format: (on) => (on ? 'Gerilim aktif' : 'Darbe kesildi') }
    ],
    labels: [
      { anchor: [-1.5, 1.62, 0], text: 'Kapasitör: E alanında enerji', color: '#2f855a', side: 'left' },
      { anchor: [1.5, 1.62, 0], text: 'Bobin: B alanında enerji', color: '#d97706', side: 'right' }
    ],
    readSummary: (st) =>
      st.pulse
        ? 'Kapasitör gerilimi, bobin akımı tutarak ani değişime direnir'
        : 'Enerji boşalırken iki bileşen ters geçiş davranışı gösterir',
    update(_dt, st, t) {
      const k = st.pulse ? 0.6 + 0.4 * Math.sin(t * 2) : 0.25 + 0.2 * Math.cos(t * 3);
      eField.setStrength(k);
      bRings.update(t, 1.2 - k * 0.6, 'x');
    }
  };
}
e4CapVsIndCompare3d.defaultState = () => ({ pulse: true });

/* =========================== E5: AC, FİLTRE & GÜVENLİK =========================== */

function e5SinePhasor3d() {
  const root = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.15, 0.032, 10, 48),
    makeMat(C3D.slate, { transparent: true, opacity: 0.55 })
  );
  ring.position.set(0, 1.25, 0);
  root.add(ring);

  const pivot = new THREE.Group();
  pivot.position.set(0, 1.25, 0);
  const arm = createFlowArrow(C3D.amber, 2.2);
  arm.position.set(0.4, 0, 0);
  pivot.add(arm);
  root.add(pivot);

  const projDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 14, 14),
    makeMat(C3D.coral, { emissive: C3D.coral, emissiveIntensity: 0.35 })
  );
  root.add(projDot);

  return {
    root,
    camera: { position: [0.3, 1.8, 5.2], target: [0, 1.2, 0] },
    controls: [
      { type: 'slider', key: 'vPeak', label: 'Tepe gerilim', min: 5, max: 325, step: 5, format: (v) => `${v} V` },
      { type: 'slider', key: 'freqHz', label: 'Frekans', min: 1, max: 100, step: 1, format: (v) => `${v} Hz` }
    ],
    labels: [
      { anchor: [0, 2.5, 0], text: 'Dönen fazör (V_tepe)', color: '#d97706', side: 'left' },
      { anchor: [1.3, 1.25, 0], text: 'Anlık sinüs izdüşümü', color: '#b85c38', side: 'right' }
    ],
    hud: {
      title: 'Sinüs & RMS',
      draw(ctx, st, t, w, h) {
        const m = computeAcSineMetrics(st.vPeak ?? 325, st.freqHz ?? 50, 90);
        drawHudGrid(ctx, w, h);
        ctx.strokeStyle = '#2c6482';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        for (let x = 10; x <= w - 10; x += 3) {
          const u = (x - 10) / (w - 20);
          const y = h / 2 - Math.sin(u * Math.PI * 4 - t * 2.5) * 32;
          if (x === 10) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.fillStyle = '#d97706';
        ctx.font = 'bold 11px monospace';
        ctx.fillText(`V_rms ≈ ${m.vRms.toFixed(1)} V`, 12, 18);
      }
    },
    readSummary: (st) => {
      const m = computeAcSineMetrics(st.vPeak ?? 325, st.freqHz ?? 50, 90);
      return `V_tepe = ${st.vPeak ?? 325} V · V_rms = ${m.vRms.toFixed(1)} V · f = ${st.freqHz ?? 50} Hz`;
    },
    update(_dt, st, t) {
      const speed = 1.2 + (Number(st.freqHz ?? 50) / 100) * 2.5;
      const ang = t * speed;
      pivot.rotation.z = ang;
      projDot.position.set(1.42, 1.25 + Math.sin(ang) * 1.15, 0);
    }
  };
}
e5SinePhasor3d.defaultState = () => ({ vPeak: 325, freqHz: 50 });

function e5ReactanceImpedance3d() {
  const root = new THREE.Group();
  const cap = createCapacitor3D({ kind: 'ceramic' });
  cap.group.position.set(-1.35, 1.15, 0);
  const ind = createInductor3D({ turns: 6, radius: 0.34, length: 1.3 });
  ind.group.position.set(1.35, 1.15, 0);
  const barC = createBarMeter3D(C3D.slate, 1.6);
  barC.group.position.set(-1.35, 0, 1.0);
  const barL = createBarMeter3D(C3D.amber, 1.6);
  barL.group.position.set(1.35, 0, 1.0);
  root.add(cap.group, ind.group, barC.group, barL.group);

  return {
    root,
    camera: { position: [0.3, 2.25, 5.6], target: [0, 0.9, 0.2] },
    controls: [
      { type: 'slider', key: 'freqHz', label: 'Frekans', min: 100, max: 5000, step: 100, format: (v) => `${v} Hz` }
    ],
    labels: [
      { anchor: [-1.35, 1.72, 0], text: 'X_C = 1 / (2πfC)', color: '#2c6482', side: 'left' },
      { anchor: [1.35, 1.72, 0], text: 'X_L = 2πfL', color: '#d97706', side: 'right' }
    ],
    readSummary: (st) => {
      const f = Number(st.freqHz ?? 1000);
      const xc = 1 / (2 * Math.PI * f * 100e-9);
      const xl = 2 * Math.PI * f * 10e-3;
      return `f = ${f} Hz · X_C ≈ ${xc.toFixed(0)} Ω · X_L ≈ ${xl.toFixed(0)} Ω`;
    },
    update(_dt, st, t) {
      const f = Number(st.freqHz ?? 1000);
      const xc = Math.min(3000, 1 / (2 * Math.PI * f * 100e-9));
      const xl = Math.min(3000, 2 * Math.PI * f * 10e-3);
      barC.setLevel(xc / 2400 + Math.sin(t * 2.5) * 0.03);
      barL.setLevel(xl / 2400 + Math.cos(t * 2.5) * 0.03);
    }
  };
}
e5ReactanceImpedance3d.defaultState = () => ({ freqHz: 1000 });

function e5MainsGrounding3d() {
  const root = new THREE.Group();
  const chassis = createRoundedBox(1.8, 1.35, 1.4, 0.08, makeMat(C3D.metal, { metalness: 0.55, roughness: 0.35 }));
  chassis.position.set(0.7, 0.9, 0);
  addEdges(chassis);
  const rod = createCylinderPart(0.08, 0.06, 1.1, 12, makeMat(C3D.sage));
  rod.position.set(2.35, 0.1, 0);
  root.add(chassis, rod);

  const lPts = [[-2.3, 1.35, -0.3], [-0.2, 1.35, -0.3]];
  const nPts = [[-2.3, 0.85, -0.3], [-0.2, 0.85, -0.3]];
  const pePts = [[1.6, 0.45, 0], [2.35, 0.45, 0]];
  root.add(
    createWireCurve(lPts, 0.036, C3D.coral),
    createWireCurve(nPts, 0.036, C3D.slate),
    createWireCurve(pePts, 0.04, C3D.sage)
  );
  const flowL = createElectronFlow(lPts, 6, C3D.coral, 0.056);
  const flowN = createElectronFlow(nPts, 6, C3D.slate, 0.056);
  const flowPE = createElectronFlow(pePts, 6, C3D.sage, 0.065);
  const faultGlow = createHeatGlowSprite(C3D.coral, 1.9);
  faultGlow.sprite.position.set(0.7, 1.35, 0);
  root.add(flowL.mesh, flowN.mesh, flowPE.mesh, faultGlow.sprite);

  return {
    root,
    camera: { position: [0.4, 2.2, 5.8], target: [0.2, 0.85, 0] },
    controls: [
      { type: 'toggle', key: 'fault', label: 'Gövde kaçağı', format: (on) => (on ? 'Kaçak var' : 'Normal çalışma') },
      { type: 'toggle', key: 'peConnected', label: 'Toprak hattı', format: (on) => (on ? 'PE bağlı' : 'PE kopuk (tehlike)') }
    ],
    labels: [
      { anchor: [-1.4, 1.48, -0.3], text: 'Faz (L) / Nötr (N)', color: '#b85c38', side: 'left' },
      { anchor: [0.7, 1.65, 0], text: 'Metal gövde', color: '#2c6482', side: 'left' },
      { anchor: [2.35, 0.65, 0], text: 'Toprak (PE)', color: '#2f855a', side: 'right' }
    ],
    readSummary: (st) =>
      st.fault
        ? st.peConnected
          ? 'Kaçak akımı PE hattından toprağa güvenli yönlendirildi'
          : 'Tehlike: PE kopuk, gövde gerilim altında kalır'
        : 'Normal çalışma: akım Faz-Nötr döngüsünde',
    update(dt, st, t) {
      const ac = Math.cos(t * 3.0) * 0.45;
      flowL.update(dt, ac);
      flowN.update(dt, -ac);
      flowPE.update(dt, st.fault && st.peConnected ? 0.95 : 0, Boolean(st.fault && st.peConnected));
      faultGlow.setIntensity(st.fault && !st.peConnected ? 0.65 + Math.sin(t * 9) * 0.3 : 0);
    }
  };
}
e5MainsGrounding3d.defaultState = () => ({ fault: false, peConnected: true });

function e5RcLowpass3d() {
  const root = new THREE.Group();
  const res = createResistor3D({ length: 1.4 });
  res.group.position.set(-0.7, 1.35, 0);
  const cap = createCapacitor3D({ kind: 'ceramic' });
  cap.group.position.set(1.0, 0.72, 0);
  root.add(res.group, cap.group);

  const inPts = [[-2.3, 1.35, 0], [1.0, 1.35, 0]];
  const outPts = [[1.0, 1.35, 0], [2.3, 1.35, 0]];
  root.add(createWireCurve(inPts, 0.036, C3D.amber), createWireCurve(outPts, 0.036, C3D.sage));
  const fIn = createElectronFlow(inPts, 8, C3D.amber, 0.06);
  const fOut = createElectronFlow(outPts, 6, C3D.sage, 0.056);
  root.add(fIn.mesh, fOut.mesh);

  return {
    root,
    camera: { position: [0.3, 1.9, 5.4], target: [0, 1.0, 0] },
    controls: [
      { type: 'slider', key: 'freqHz', label: 'Giriş frekansı', min: 100, max: 10000, step: 100, format: (v) => `${v} Hz` }
    ],
    labels: [
      { anchor: [-0.7, 1.65, 0], text: 'R (1 kΩ)', color: '#d97706', side: 'left' },
      { anchor: [1.0, 0.25, 0], text: 'C (100 nF) → GND', color: '#2f855a', side: 'right' }
    ],
    hud: {
      title: 'RC alçak geçiren (Bode)',
      draw(ctx, st, _t, w, h) {
        const resCalc = computeRcLowPass(1000, 100e-9, st.freqHz ?? 1600);
        drawHudGrid(ctx, w, h);
        ctx.strokeStyle = '#2c6482';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i <= 50; i++) {
          const f = 100 * Math.pow(100, i / 50);
          const db = computeRcLowPass(1000, 100e-9, f).gainDb;
          const x = 10 + (i / 50) * (w - 20);
          const y = 16 + Math.min(1, Math.max(0, -db / 24)) * (h - 32);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.fillStyle = '#2f855a';
        ctx.font = 'bold 11px monospace';
        ctx.fillText(`f_c=${resCalc.fcHz.toFixed(0)}Hz  ${resCalc.gainDb.toFixed(1)}dB`, 12, h - 18);
      }
    },
    readSummary: (st) => {
      const r = computeRcLowPass(1000, 100e-9, st.freqHz ?? 1600);
      return `f = ${st.freqHz ?? 1600} Hz · Kesim f_c = ${r.fcHz.toFixed(0)} Hz · Kazanç: ${r.gainDb.toFixed(1)} dB`;
    },
    update(dt, st, t) {
      const r = computeRcLowPass(1000, 100e-9, st.freqHz ?? 1600);
      const osc = Math.cos(t * 3.0);
      fIn.update(dt, osc * 0.55);
      fOut.update(dt, osc * 0.55 * r.gain);
    }
  };
}
e5RcLowpass3d.defaultState = () => ({ freqHz: 1600 });

export const TEMEL_VISUALS_3D = {
  e1_atom_conductor: e1AtomConductor3d,
  e1_vi_power: e1ViPower3d,
  e1_dc_ac: e1DcAc3d,
  e1_si_scale: e1SiScale3d,
  e1_multimeter_fuse: e1MultimeterFuse3d,
  e2_resistor_cross_section: e2ResistorCrossSection3d,
  e2_resistor_color_series: e2ResistorColorSeries3d,
  e2_power_heat: e2PowerHeat3d,
  e2_led_fault: e2LedFault3d,
  e3_kcl_node: e3KclNode3d,
  e3_kvl_loop: e3KvlLoop3d,
  e3_loaded_divider: e3LoadedDivider3d,
  e3_battery_internal_r: e3BatteryInternalR3d,
  e4_capacitor_field: e4CapacitorField3d,
  e4_inductor_flux: e4InductorFlux3d,
  e4_cap_vs_ind_compare: e4CapVsIndCompare3d,
  e5_sine_phasor: e5SinePhasor3d,
  e5_reactance_impedance: e5ReactanceImpedance3d,
  e5_mains_grounding: e5MainsGrounding3d,
  e5_rc_lowpass: e5RcLowpass3d
};
