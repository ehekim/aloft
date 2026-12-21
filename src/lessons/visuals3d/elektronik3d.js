/**
 * Aloft — Elektronik (M1–M6) ve ESP32 (Ders 0–3) 3B Görselleri (src/lessons/visuals3d/elektronik3d.js)
 *
 * 36 görsel ID'sinin tamamını gerçek 3B bileşen modelleri, fiziksel mekanizma
 * animasyonları, çakışmasız dış etiketler ve senkron 2B köşe HUD grafikleriyle
 * üretir. Eski el3_gpio_limit ve d2_regulator_heat etiket çakışmaları tamamen giderildi.
 */

import * as THREE from 'three';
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
  C3D,
  addEdges,
  makeMat,
  createRoundedBox,
  createCylinderPart,
  createIcPackage,
  createWireCurve,
  createElectronFlow,
  createFieldRings,
  createFieldArrows,
  createHeatGlowSprite,
  createWaveRings,
  createAtomLattice,
  createResistor3D,
  createCapacitor3D,
  createInductor3D,
  createDiode3D,
  createTransistor3D,
  createRegulator3D,
  createDcMotorCutaway3D,
  createHBridge3D,
  createSensor3D,
  createBattery3D,
  createServo3D,
  createStepper3D,
  createBarMeter3D
} from './components3d.js';

function drawHudAxis(ctx, w, h) {
  ctx.strokeStyle = 'rgba(30,30,28,0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(12, h - 16);
  ctx.lineTo(w - 12, h - 16);
  ctx.moveTo(12, 12);
  ctx.lineTo(12, h - 16);
  ctx.stroke();
}

/* =========================== M1: PASİF ELEMANLAR =========================== */

function el1PassiveCutaways3d() {
  const root = new THREE.Group();
  const res = createResistor3D({ cutaway: true, length: 2.2, radius: 0.44 });
  res.group.position.set(0, 1.0, 0);
  const cap = createCapacitor3D({ kind: 'plates' });
  cap.group.position.set(0, 1.0, 0);
  const ind = createInductor3D({ turns: 7, radius: 0.45, length: 2.1, core: true });
  ind.group.position.set(0, 1.0, 0);
  const flow = createElectronFlow([[-2.1, 1.0, 0], [2.1, 1.0, 0]], 12, C3D.slate, 0.06);
  const rings = createFieldRings(4, 0.72, C3D.amber);
  rings.group.position.set(0, 1.0, 0);
  root.add(res.group, cap.group, ind.group, flow.mesh, rings.group);

  return {
    root,
    camera: { position: [1.5, 2.05, 5.0], target: [0, 1.0, 0] },
    controls: [
      {
        type: 'segmented',
        key: 'kind',
        label: 'Eleman',
        options: [
          { label: 'Direnç kesiti', value: 'resistor' },
          { label: 'Kapasitör kesiti', value: 'capacitor' },
          { label: 'Bobin kesiti', value: 'inductor' }
        ]
      }
    ],
    labels: [
      {
        anchor: [0, 1.62, 0],
        text: (st) =>
          st.kind === 'capacitor' ? 'Plakalar + dielektrik' : st.kind === 'inductor' ? 'Bakır sarım + nüve' : 'Seramik + film helis',
        side: 'left'
      }
    ],
    readSummary: (st) =>
      st.kind === 'capacitor'
        ? 'Kapasitör: enerjiyi elektrik alanında depolar'
        : st.kind === 'inductor'
          ? 'Bobin: enerjiyi manyetik alanında depolar'
          : 'Direnç: akımı sınırlar, enerjiyi ısıya çevirir',
    update(dt, st, t) {
      const k = st.kind || 'resistor';
      res.group.visible = k === 'resistor';
      cap.group.visible = k === 'capacitor';
      ind.group.visible = k === 'inductor';
      rings.group.visible = k === 'inductor';
      if (k === 'inductor') rings.update(t, 0.9, 'x');
      flow.update(dt, k === 'capacitor' ? Math.cos(t * 2.5) * 0.45 : 0.4);
    }
  };
}
el1PassiveCutaways3d.defaultState = () => ({ kind: 'resistor' });

function el1CapDecoupling3d() {
  const root = new THREE.Group();
  const ic = createIcPackage(1.5, 0.34, 1.2, { icDark: makeMat(C3D.dark), metal: makeMat(C3D.metal, { metalness: 0.8 }) }, { pinsPerSide: 5 });
  ic.position.set(1.0, 0.55, 0);
  const capCer = createCapacitor3D({ kind: 'ceramic' });
  capCer.group.position.set(-1.15, 0.95, 0);
  const capEl = createCapacitor3D({ kind: 'electrolytic' });
  capEl.group.position.set(-1.15, 0.95, 0);
  const glow = createHeatGlowSprite(C3D.coral, 1.8);
  glow.sprite.position.set(-1.15, 0.95, 0);
  const rail = createWireCurve([[-2.3, 0.55, 0.8], [1.0, 0.55, 0.8]], 0.036, C3D.amber);
  const flow = createElectronFlow([[-2.3, 0.55, 0.8], [1.0, 0.55, 0.8]], 10, C3D.amber, 0.056);
  root.add(ic, capCer.group, capEl.group, glow.sprite, rail, flow.mesh);

  return {
    root,
    camera: { position: [0.8, 2.25, 5.2], target: [-0.05, 0.8, 0] },
    controls: [
      {
        type: 'segmented',
        key: 'kind',
        label: 'Tür',
        options: [
          { label: 'Seramik (kutupsuz)', value: 'ceramic' },
          { label: 'Elektrolitik (kutuplu)', value: 'electro' },
          { label: 'Ters polarite (hata)', value: 'reverse' }
        ]
      }
    ],
    labels: [
      { anchor: [-1.15, 1.58, 0], text: (st) => (st.kind === 'ceramic' ? 'Seramik (kutupsuz)' : 'Elektrolitik (+/−)'), color: '#2c6482', side: 'left' },
      { anchor: [1.0, 0.95, 0], text: 'Beslenen çip', color: '#2f855a', side: 'right' }
    ],
    hud: {
      title: 'Besleme dalgalanması',
      draw(ctx, st, t, w, h) {
        drawHudAxis(ctx, w, h);
        const amp = st.kind === 'ceramic' ? 6 : st.kind === 'electro' ? 12 : 28;
        ctx.strokeStyle = st.kind === 'reverse' ? '#b85c38' : '#2c6482';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let x = 14; x < w - 12; x += 3) {
          const y = h / 2 + Math.sin(x * 0.14 - t * 4) * amp;
          if (x === 14) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    },
    readSummary: (st) =>
      st.kind === 'reverse'
        ? 'Ters polarite: kaçak akım ve hasar riski'
        : st.kind === 'electro'
          ? 'Elektrolitik: büyük kapasite, polarite (+/−) kritik'
          : 'Seramik: kutupsuz, yüksek frekans gürültüsünü süzer',
    update(dt, st, t) {
      const k = st.kind || 'ceramic';
      capCer.group.visible = k === 'ceramic';
      capEl.group.visible = k !== 'ceramic';
      capEl.group.rotation.y = k === 'reverse' ? Math.PI : 0;
      glow.setIntensity(k === 'reverse' ? 0.55 + Math.sin(t * 9) * 0.3 : 0);
      flow.update(dt, k === 'reverse' ? 1.2 : 0.35);
    }
  };
}
el1CapDecoupling3d.defaultState = () => ({ kind: 'ceramic' });

function el1FerritePotFuse3d() {
  const root = new THREE.Group();
  // Potansiyometre gövdesi ve döner sürgü
  const potBody = createCylinderPart(0.55, 0.55, 0.35, 22, makeMat(C3D.slate));
  potBody.position.set(-1.55, 0.65, 0);
  addEdges(potBody);
  const potKnob = createCylinderPart(0.24, 0.28, 0.36, 18, makeMat(C3D.paper));
  potKnob.position.set(-1.55, 1.0, 0);
  const pointer = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.38), makeMat(C3D.amber));
  pointer.position.set(0, 0.2, 0.1);
  potKnob.add(pointer);

  // Ferrit boncuk
  const ferrite = createCylinderPart(0.22, 0.22, 0.88, 18, makeMat(C3D.dark));
  ferrite.rotation.z = Math.PI / 2;
  ferrite.position.set(0.15, 0.8, 0);
  addEdges(ferrite);
  const fWire = createWireCurve([[-0.55, 0.8, 0], [0.85, 0.8, 0]], 0.036, C3D.copper);
  const fGlow = createHeatGlowSprite(C3D.slate, 1.3);
  fGlow.sprite.position.set(0.15, 0.8, 0);

  // Sigorta
  const fuse = createCylinderPart(0.16, 0.16, 0.9, 16, makeMat(0xffffff, { transparent: true, opacity: 0.45 }));
  fuse.rotation.z = Math.PI / 2;
  fuse.position.set(1.75, 0.8, 0);
  addEdges(fuse);
  const fuseWire = createWireCurve([[1.32, 0.8, 0], [2.18, 0.8, 0]], 0.025, C3D.amber);
  const fuseHeat = createHeatGlowSprite(C3D.coral, 1.5);
  fuseHeat.sprite.position.set(1.75, 0.8, 0);

  root.add(potBody, potKnob, ferrite, fWire, fGlow.sprite, fuse, fuseWire, fuseHeat.sprite);

  return {
    root,
    camera: { position: [0.3, 2.2, 5.6], target: [0.05, 0.82, 0] },
    controls: [
      { type: 'slider', key: 'pot', label: 'Pot konumu', min: 0, max: 1, step: 0.05, format: (v) => `%${Math.round(v * 100)}` },
      { type: 'toggle', key: 'overcurrent', label: 'Aşırı akım', format: (on) => (on ? 'Aşırı akım (sigorta attı)' : 'Normal akım') }
    ],
    labels: [
      { anchor: [-1.55, 1.3, 0], text: 'Potansiyometre', color: '#2c6482', side: 'left' },
      { anchor: [0.15, 1.15, 0], text: 'Ferrit boncuk', color: '#2c6482', side: 'left' },
      { anchor: [1.75, 1.15, 0], text: 'Sigorta', color: '#b85c38', side: 'right' }
    ],
    readSummary: (st) =>
      st.overcurrent
        ? 'Sigorta teli eriyerek devreyi güvenle açtı'
        : `Pot çıkışı: ${(3.3 * Number(st.pot ?? 0.5)).toFixed(2)} V (3.3 V besleme) · Ferrit aktif`,
    update(_dt, st, t) {
      potKnob.rotation.y = (Number(st.pot ?? 0.5) - 0.5) * Math.PI * 1.4;
      fGlow.setIntensity(0.25 + 0.15 * Math.sin(t * 3));
      fuseWire.visible = !st.overcurrent;
      fuseHeat.setIntensity(st.overcurrent ? 0.5 + 0.35 * Math.sin(t * 8) : 0);
    }
  };
}
el1FerritePotFuse3d.defaultState = () => ({ pot: 0.5, overcurrent: false });

function el1ResistorToleranceBand3d() {
  const root = new THREE.Group();
  const base = createRoundedBox(3.8, 0.24, 1.3, 0.06, makeMat(C3D.paper));
  base.position.y = 0.22;
  addEdges(base);
  const bandMat = makeMat(C3D.amberSoft, { roughness: 0.4 });
  const band = createRoundedBox(1.8, 0.42, 0.9, 0.04, bandMat);
  band.position.y = 0.56;
  addEdges(band, C3D.amber, 0.4);
  const sampleDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 16, 14),
    makeMat(C3D.slate, { emissive: C3D.slate, emissiveIntensity: 0.25 })
  );
  sampleDot.position.y = 0.95;
  root.add(base, band, sampleDot);

  return {
    root,
    camera: { position: [0.3, 2.2, 5.2], target: [0, 0.72, 0] },
    controls: [
      {
        type: 'segmented',
        key: 'tol',
        label: 'Tolerans',
        options: [
          { label: '±%1 Metal film', value: 1 },
          { label: '±%5 Karbon', value: 5 },
          { label: '±%10 Geniş', value: 10 }
        ]
      },
      { type: 'slider', key: 'pot', label: 'Örnek sürgü', min: 0.1, max: 0.9, step: 0.05, format: (v) => `%${Math.round(v * 100)}` }
    ],
    labels: [
      { anchor: [0, 1.25, 0], text: 'Nominal 1000 Ω bandı', color: '#d97706', side: 'left' }
    ],
    readSummary: (st) => {
      const c = computeToleranceBand(1000, st.tol ?? 5, st.pot ?? 0.5, 3.3);
      return `±%${st.tol ?? 5}: ${c.minOhm} Ω – ${c.maxOhm} Ω · Sürgü: ${c.potOutV.toFixed(2)} V`;
    },
    update(_dt, st, t) {
      const tol = Number(st.tol ?? 5);
      band.scale.x = tol === 1 ? 0.35 : tol === 5 ? 0.95 : 1.55;
      const sx = ((Number(st.pot ?? 0.5) - 0.5) * 1.45) + Math.sin(t * 2.2) * 0.14 * (tol / 5);
      sampleDot.position.x = sx;
    }
  };
}
el1ResistorToleranceBand3d.defaultState = () => ({ tol: 5, pot: 0.5 });

/* =========================== M2: DİYOT & LED =========================== */

function el2PnJunction3d() {
  const root = new THREE.Group();
  const pn = createDiode3D({ kind: 'pn' });
  pn.group.position.set(0, 0.95, 0);
  root.add(pn.group);
  const flow = createElectronFlow([[-1.8, 0.95, 0.18], [1.8, 0.95, 0.18]], 12, C3D.sage, 0.058);
  const eField = createFieldArrows(3, C3D.amber, 0.5);
  eField.group.position.set(0, 1.55, 0);
  root.add(flow.mesh, eField.group);

  return {
    root,
    camera: { position: [0.4, 2.0, 4.9], target: [0, 0.95, 0] },
    controls: [
      {
        type: 'segmented',
        key: 'bias',
        label: 'Polarma',
        options: [
          { label: 'İleri polarma', value: 'forward' },
          { label: 'Ters polarma', value: 'reverse' }
        ]
      }
    ],
    labels: [
      { anchor: [-0.8, 1.38, 0], text: 'P bölgesi (oyuk)', color: '#b85c38', side: 'left' },
      { anchor: [0.8, 1.38, 0], text: 'N bölgesi (elektron)', color: '#2c6482', side: 'right' },
      { anchor: [0, 0.45, 0], text: 'Tüketim bölgesi', color: '#d97706', side: 'right' }
    ],
    readSummary: (st) =>
      st.bias === 'reverse'
        ? 'Ters polarma: engel bölgesi genişler, akım kesilir'
        : 'İleri polarma: engel daralır, taşıyıcılar geçer',
    update(dt, st) {
      const fwd = (st.bias || 'forward') === 'forward';
      pn.depletion.scale.x = fwd ? 0.55 : 1.75;
      eField.setStrength(fwd ? 0.45 : -1.0);
      flow.update(dt, fwd ? 0.5 : 0, fwd);
    }
  };
}
el2PnJunction3d.defaultState = () => ({ bias: 'forward' });

function el2DiodeIvZener3d() {
  const root = new THREE.Group();
  const diode = createDiode3D({ kind: 'rectifier' });
  diode.group.position.set(-0.9, 1.0, 0);
  const zener = createDiode3D({ kind: 'zener' });
  zener.group.position.set(1.0, 1.0, 0);
  const flow = createElectronFlow([[-2.2, 1.0, 0], [2.2, 1.0, 0]], 10, C3D.sage, 0.056);
  root.add(diode.group, zener.group, flow.mesh);

  return {
    root,
    camera: { position: [0.2, 1.85, 5.2], target: [0, 0.98, 0] },
    controls: [
      { type: 'slider', key: 'vd', label: 'Diyot gerilimi', min: -1, max: 1.2, step: 0.05, format: (v) => `${v.toFixed(2)} V` }
    ],
    labels: [
      { anchor: [-0.9, 1.35, 0], text: 'Doğrultucu diyot', color: '#2c6482', side: 'left' },
      { anchor: [1.0, 1.35, 0], text: 'Zener koruma', color: '#d97706', side: 'right' }
    ],
    hud: {
      title: 'I-V eğrisi (temsili)',
      draw(ctx, st, _t, w, h) {
        drawHudAxis(ctx, w, h);
        ctx.strokeStyle = '#2c6482';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i <= 40; i++) {
          const v = -1 + (i / 40) * 2.2;
          const cur = computeDiodeIvPoint(v, 0.7);
          const x = 14 + (i / 40) * (w - 28);
          const y = h - 18 - Math.min(1, cur / 40) * (h - 32);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        const vd = Number(st.vd ?? 0.7);
        const cur = computeDiodeIvPoint(vd, 0.7);
        const mx = 14 + ((vd + 1) / 2.2) * (w - 28);
        const my = h - 18 - Math.min(1, cur / 40) * (h - 32);
        ctx.fillStyle = '#d97706';
        ctx.beginPath();
        ctx.arc(mx, my, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    readSummary: (st) => {
      const vd = Number(st.vd ?? 0.7);
      const cur = computeDiodeIvPoint(vd, 0.7);
      return `V_d = ${vd.toFixed(2)} V · I ≈ ${cur.toFixed(1)} mA (eşik ≈ 0.7 V)`;
    },
    update(dt, st) {
      const cur = computeDiodeIvPoint(st.vd ?? 0.7, 0.7);
      flow.update(dt, Math.min(1.3, cur / 20), cur > 0.4);
    }
  };
}
el2DiodeIvZener3d.defaultState = () => ({ vd: 0.7 });

function el2LedPhotons3d() {
  const root = new THREE.Group();
  const res = createResistor3D({ length: 1.25 });
  res.group.position.set(-1.35, 1.0, 0);
  const led = createDiode3D({ kind: 'led', color: C3D.sage });
  led.group.position.set(0.95, 0.9, 0);
  const waves = createWaveRings(4, C3D.sage, 1.3);
  waves.group.position.set(0.95, 1.25, 0);
  waves.group.rotation.z = Math.PI / 2;
  const flow = createElectronFlow([[-2.3, 1.0, 0], [0.95, 1.0, 0]], 10, C3D.amber, 0.056);
  root.add(res.group, led.group, waves.group, flow.mesh);

  return {
    root,
    camera: { position: [0.4, 2.05, 5.1], target: [0.0, 0.95, 0] },
    controls: [
      { type: 'slider', key: 'vs', label: 'Besleme (Vs)', min: 3.3, max: 12, step: 0.1, format: (v) => `${v.toFixed(1)} V` },
      { type: 'slider', key: 'iMa', label: 'Hedef akım', min: 5, max: 20, step: 1, format: (v) => `${v} mA` }
    ],
    labels: [
      { anchor: [-1.35, 1.38, 0], text: 'Seri direnç R', color: '#d97706', side: 'left' },
      { anchor: [0.95, 1.55, 0], text: 'LED foton yayımı', color: '#2f855a', side: 'right' }
    ],
    readSummary: (st) => {
      const r = computeLedResistor(st.vs ?? 5, 2.0, st.iMa ?? 15);
      return `R = (Vs − Vf) / I = ${r.resistanceOhm.toFixed(0)} Ω · ${st.iMa ?? 15} mA`;
    },
    update(dt, st, t) {
      const k = Number(st.iMa ?? 15) / 20;
      led.domeMat.emissiveIntensity = 0.25 + k * 0.85;
      led.glow.setIntensity(0.2 + k * 0.72);
      waves.update(t, k > 0.15);
      flow.update(dt, 0.15 + k * 0.55);
    }
  };
}
el2LedPhotons3d.defaultState = () => ({ vs: 5, iMa: 15 });

/* =========================== M3: TRANSİSTÖR =========================== */

function el3GpioLimit3d() {
  const root = new THREE.Group();
  const mcu = createRoundedBox(1.25, 0.95, 0.95, 0.08, makeMat(C3D.paper));
  mcu.position.set(-2.0, 0.75, 0);
  addEdges(mcu, C3D.slate, 0.45);
  const drv = createTransistor3D({ kind: 'to92' });
  drv.group.position.set(0, 0.12, 0);
  const motor = createDcMotorCutaway3D();
  motor.group.scale.setScalar(0.62);
  motor.group.position.set(1.95, 0.18, 0);
  const pinHeat = createHeatGlowSprite(C3D.coral, 1.8);
  pinHeat.sprite.position.set(-2.0, 0.85, 0);

  // Tel ve akım noktalarını etiketlerin alt hizasında tut (sıfır çakışma)
  const w1 = createWireCurve([[-1.35, 0.42, 0.55], [-0.2, 0.42, 0.55]], 0.032, C3D.sage);
  const w2 = createWireCurve([[0.22, 0.42, 0.55], [1.45, 0.42, 0.55]], 0.032, C3D.amber);
  const f1 = createElectronFlow([[-1.35, 0.42, 0.55], [-0.2, 0.42, 0.55]], 5, C3D.sage, 0.05);
  const f2 = createElectronFlow([[0.22, 0.42, 0.55], [1.45, 0.42, 0.55]], 6, C3D.amber, 0.05);
  root.add(mcu, drv.group, motor.group, pinHeat.sprite, w1, w2, f1.mesh, f2.mesh);

  return {
    root,
    camera: { position: [0.2, 2.25, 5.8], target: [0.0, 0.85, 0] },
    controls: [
      { type: 'toggle', key: 'driver', label: 'Sürücü', format: (on) => (on ? 'Transistör sürücü aktif' : 'Doğrudan GPIO (hata)') },
      { type: 'slider', key: 'loadMa', label: 'Yük akımı', min: 10, max: 500, step: 10, format: (v) => `${v} mA` }
    ],
    labels: [
      { anchor: [-2.0, 1.38, 0], text: 'ESP32 GPIO (maks 40 mA)', color: '#2c6482', side: 'left' },
      { anchor: [0, 1.35, 0], text: 'Transistör sürücü', color: '#2f855a', side: 'left' },
      { anchor: [1.95, 1.38, 0], text: 'Motor / Röle yükü', color: '#d97706', side: 'right' }
    ],
    readSummary: (st) => {
      const lm = Number(st.loadMa ?? 250);
      const pinMa = st.driver ? Math.min(8, lm * 0.02) : lm;
      return pinMa > 40
        ? `Tehlike: GPIO ${pinMa} mA çekiyor (sınır 40 mA)`
        : `Güvenli: GPIO ≈ ${pinMa.toFixed(1)} mA · Yük ${lm} mA`;
    },
    update(dt, st, t) {
      const lm = Number(st.loadMa ?? 250);
      const pinMa = st.driver ? Math.min(8, lm * 0.02) : lm;
      const danger = pinMa > 40;
      drv.group.visible = Boolean(st.driver);
      pinHeat.setIntensity(danger ? 0.55 + 0.3 * Math.sin(t * 9) : 0);
      motor.rotor.rotation.x += dt * (lm / 100) * 2.5;
      f1.update(dt, st.driver ? 0.2 : 1.3);
      f2.update(dt, Math.min(1.5, lm / 200));
    }
  };
}
el3GpioLimit3d.defaultState = () => ({ driver: true, loadMa: 250 });

function el3BjtSwitch3d() {
  const root = new THREE.Group();
  const q = createTransistor3D({ kind: 'to92' });
  q.group.position.set(0, 0.2, 0);
  const resB = createResistor3D({ length: 0.95, radius: 0.16 });
  resB.group.position.set(-1.35, 0.72, 0);
  const fBase = createElectronFlow([[-2.2, 0.72, 0], [-0.2, 0.72, 0]], 6, C3D.sage, 0.045);
  const fCol = createElectronFlow([[0.22, 2.0, 0], [0.22, 0.3, 0]], 9, C3D.amber, 0.068);
  root.add(q.group, resB.group, fBase.mesh, fCol.mesh);

  return {
    root,
    camera: { position: [0.5, 1.9, 4.9], target: [-0.1, 0.92, 0] },
    controls: [
      { type: 'toggle', key: 'gate', label: 'GPIO (3.3 V)', format: (on) => (on ? 'GPIO HIGH (3.3 V)' : 'GPIO LOW (0 V)') },
      { type: 'slider', key: 'loadMa', label: 'Yük akımı', min: 20, max: 300, step: 10, format: (v) => `${v} mA` }
    ],
    labels: [
      { anchor: [-1.35, 1.05, 0], text: 'Taban direnci (R_B)', color: '#2f855a', side: 'left' },
      { anchor: [0.22, 1.85, 0], text: 'Kollektör yük akımı (I_C)', color: '#d97706', side: 'right' }
    ],
    readSummary: (st) => {
      const c = computeBjtSwitch(3.3, 12, st.loadMa ?? 120, 'bjt', 20);
      return st.gate
        ? `Açık · I_B = ${c.gpioCurrentMa.toFixed(1)} mA → I_C = ${st.loadMa ?? 120} mA (R_B ≈ ${c.resistorOhm} Ω)`
        : 'Kapalı · Taban akımı yok, yük enerjisiz';
    },
    update(dt, st) {
      const on = Boolean(st.gate);
      fBase.update(dt, on ? 0.25 : 0, on);
      fCol.update(dt, on ? Math.min(1.4, (st.loadMa ?? 120) / 140) : 0, on);
    }
  };
}
el3BjtSwitch3d.defaultState = () => ({ gate: true, loadMa: 120 });

function el3MosfetChannel3d() {
  const root = new THREE.Group();
  const mos = createTransistor3D({ kind: 'mosfet_cutaway' });
  mos.group.position.set(0, 0.25, 0);
  const eArrows = createFieldArrows(4, C3D.amber, 0.42);
  eArrows.group.rotation.z = -Math.PI / 2;
  eArrows.group.position.set(0, 1.15, 0);
  const fCh = createElectronFlow([[-1.0, 0.54, 0.72], [1.0, 0.54, 0.72]], 10, C3D.sage, 0.056);
  root.add(mos.group, eArrows.group, fCh.mesh);

  return {
    root,
    camera: { position: [0.4, 2.1, 4.9], target: [0, 0.78, 0] },
    controls: [
      { type: 'slider', key: 'vgs', label: 'Kapı gerilimi (V_GS)', min: 0, max: 5, step: 0.1, format: (v) => `${v.toFixed(1)} V` }
    ],
    labels: [
      { anchor: [0, 1.32, 0], text: 'Kapı (Gate) alanı', color: '#d97706', side: 'left' },
      { anchor: [-0.95, 0.95, 0.3], text: 'Source', color: '#2c6482', side: 'left' },
      { anchor: [0.95, 0.95, 0.3], text: 'Drain', color: '#2c6482', side: 'right' }
    ],
    readSummary: (st) => {
      const vgs = Number(st.vgs ?? 3.3);
      const open = Math.max(0, Math.min(1, (vgs - 1.8) / 2.2));
      return open > 0.05
        ? `V_GS = ${vgs.toFixed(1)} V · İletim kanalı açık (%${Math.round(open * 100)})`
        : `V_GS = ${vgs.toFixed(1)} V · Eşik altında (kanal kapalı)`;
    },
    update(dt, st) {
      const vgs = Number(st.vgs ?? 3.3);
      const open = Math.max(0, Math.min(1, (vgs - 1.8) / 2.2));
      mos.channelMat.opacity = 0.08 + open * 0.78;
      mos.channelMat.emissiveIntensity = open * 0.65;
      eArrows.setStrength(vgs / 5);
      fCh.update(dt, open * 0.9, open > 0.05);
    }
  };
}
el3MosfetChannel3d.defaultState = () => ({ vgs: 3.3 });

function el3FlybackWiring3d() {
  const root = new THREE.Group();
  const coil = createInductor3D({ turns: 7, radius: 0.36, length: 1.65 });
  coil.group.position.set(0, 1.38, 0);
  const diode = createDiode3D({ kind: 'rectifier' });
  diode.group.position.set(0, 0.55, 0);
  const glow = createHeatGlowSprite(C3D.coral, 1.8);
  glow.sprite.position.set(1.3, 0.9, 0);
  const mainLoop = createElectronFlow([[-1.5, 1.38, 0], [1.5, 1.38, 0], [1.5, 0.25, 0], [-1.5, 0.25, 0]], 12, C3D.amber, 0.055);
  const flyLoop = createElectronFlow([[-0.9, 1.38, 0.2], [0.9, 1.38, 0.2], [0.9, 0.55, 0.2], [-0.9, 0.55, 0.2]], 10, C3D.sage, 0.055);
  root.add(coil.group, diode.group, glow.sprite, mainLoop.mesh, flyLoop.mesh);

  return {
    root,
    camera: { position: [0.3, 2.0, 5.1], target: [0, 0.95, 0] },
    controls: [
      { type: 'toggle', key: 'on', label: 'Anahtar', format: (on) => (on ? 'Transistör iletimde' : 'Anahtar kesildi') },
      { type: 'toggle', key: 'flyback', label: 'Flyback diyot', format: (on) => (on ? 'Flyback diyot bağlı' : 'Flyback yok (hata)') }
    ],
    labels: [
      { anchor: [0, 1.8, 0], text: 'Röle / bobin yükü', color: '#d97706', side: 'left' },
      { anchor: [0, 0.25, 0], text: 'Ters paralel flyback diyot', color: '#2f855a', side: 'right' }
    ],
    readSummary: (st) => {
      const c = computeInductorSpike(0.02, 1, 100e-6, Boolean(st.flyback), 12);
      return st.on
        ? 'Bobin enerjili · Manyetik alan hazır'
        : `Anahtar kesildi · Tepe: ${c.peakVoltageV.toFixed(1)} V (${st.flyback ? 'korumalı' : 'sıçrama riski'})`;
    },
    update(dt, st, t) {
      diode.group.visible = Boolean(st.flyback);
      mainLoop.update(dt, st.on ? 0.5 : 0, Boolean(st.on));
      flyLoop.update(dt, !st.on && st.flyback ? 0.65 : 0, Boolean(!st.on && st.flyback));
      glow.setIntensity(!st.on && !st.flyback ? 0.6 + 0.35 * Math.sin(t * 10) : 0);
    }
  };
}
el3FlybackWiring3d.defaultState = () => ({ on: true, flyback: true });

/* =========================== M4: GÜÇ KAYNAKLARI =========================== */

function el4LinearHeat3d() {
  const root = new THREE.Group();
  const reg = createRegulator3D();
  reg.group.position.set(0, 0.2, 0);
  // Akış telleri ön kenardan geçerek SOT-223 etiketinden tamamen uzak durur
  const inPts = [[-2.3, 0.42, 0.72], [-0.42, 0.42, 0.72]];
  const outPts = [[0.42, 0.42, 0.72], [2.3, 0.42, 0.72]];
  root.add(reg.group, createWireCurve(inPts, 0.036, C3D.amber), createWireCurve(outPts, 0.036, C3D.sage));
  const fIn = createElectronFlow(inPts, 6, C3D.amber, 0.056);
  const fOut = createElectronFlow(outPts, 6, C3D.sage, 0.056);
  root.add(fIn.mesh, fOut.mesh);

  return {
    root,
    camera: { position: [0.4, 2.45, 5.2], target: [0, 0.55, 0] },
    controls: [
      { type: 'slider', key: 'vin', label: 'Giriş (Vin)', min: 4.5, max: 12, step: 0.5, format: (v) => `${v.toFixed(1)} V` },
      { type: 'slider', key: 'iMa', label: 'Yük akımı', min: 50, max: 600, step: 50, format: (v) => `${v} mA` }
    ],
    labels: [
      { anchor: [0, 1.05, -0.25], text: 'SOT-223 regülatör gövdesi (ısı)', color: '#b85c38', side: 'left' },
      { anchor: [-1.5, 0.65, 0.72], text: 'Vin girişi', color: '#d97706', side: 'left' },
      { anchor: [1.5, 0.65, 0.72], text: '3.3 V çıkış', color: '#2f855a', side: 'right' }
    ],
    readSummary: (st) => {
      const r = computeLinearRegulator(st.vin ?? 9, 3.3, st.iMa ?? 250);
      return `Isı: ${r.heatW.toFixed(2)} W · Verim: %${r.efficiencyPct.toFixed(0)} · Düşüm: ${r.dropV.toFixed(1)} V`;
    },
    update(dt, st, t) {
      const r = computeLinearRegulator(st.vin ?? 9, 3.3, st.iMa ?? 250);
      const heatK = Math.min(1, r.heatW / 2.6);
      reg.glow.setIntensity(heatK * (0.85 + 0.15 * Math.sin(t * 5)));
      reg.bodyMat.emissiveIntensity = heatK * 0.85;
      fIn.update(dt, (st.iMa ?? 250) / 420);
      fOut.update(dt, (st.iMa ?? 250) / 420);
    }
  };
}
el4LinearHeat3d.defaultState = () => ({ vin: 9, iMa: 250 });

function el4BuckSwitching3d() {
  const root = new THREE.Group();
  const sw = createTransistor3D({ kind: 'to92' });
  sw.group.position.set(-1.35, 0.15, 0);
  const coil = createInductor3D({ turns: 6, radius: 0.34, length: 1.3 });
  coil.group.position.set(0.35, 0.82, 0);
  const cap = createCapacitor3D({ kind: 'electrolytic' });
  cap.group.scale.setScalar(0.68);
  cap.group.position.set(1.7, 0.6, 0);
  const rings = createFieldRings(3, 0.6, C3D.sage);
  rings.group.position.set(0.35, 0.82, 0);
  const packets = createElectronFlow([[-2.1, 0.82, 0.45], [2.1, 0.82, 0.45]], 10, C3D.sage, 0.068);
  root.add(sw.group, coil.group, cap.group, rings.group, packets.mesh);

  return {
    root,
    camera: { position: [0.3, 2.0, 5.4], target: [0.1, 0.72, 0] },
    controls: [
      { type: 'slider', key: 'duty', label: 'Görev oranı', min: 15, max: 85, step: 5, format: (v) => `%${v}` }
    ],
    labels: [
      { anchor: [-1.35, 1.3, 0], text: 'Anahtar (PWM)', color: '#d97706', side: 'left' },
      { anchor: [0.35, 1.35, 0], text: 'Bobin enerji paketi', color: '#2f855a', side: 'right' }
    ],
    readSummary: (st) => `Görev oranı: %${st.duty ?? 30} · V_out ≈ ${(12 * (st.duty ?? 30) / 100).toFixed(2)} V (12 V girişten)`,
    update(dt, st, t) {
      const d = Number(st.duty ?? 30) / 100;
      const pulseOn = (t * 2) % 1 < d;
      rings.update(t, pulseOn ? 0.95 : 0.35, 'x');
      packets.update(dt, 0.2 + d * 0.65);
    }
  };
}
el4BuckSwitching3d.defaultState = () => ({ duty: 30 });

function el4LinearVsBuck3d() {
  const root = new THREE.Group();
  const barLin = createBarMeter3D(C3D.coral, 1.9);
  barLin.group.position.set(-0.9, 0, 0);
  const barBuck = createBarMeter3D(C3D.sage, 1.9);
  barBuck.group.position.set(0.9, 0, 0);
  const reg = createRegulator3D();
  reg.group.scale.setScalar(0.55);
  reg.group.position.set(-0.9, 0, -1.2);
  const coil = createInductor3D({ turns: 5, radius: 0.26, length: 1.0 });
  coil.group.position.set(0.9, 0.35, -1.2);
  root.add(barLin.group, barBuck.group, reg.group, coil.group);

  return {
    root,
    camera: { position: [0.4, 2.25, 5.2], target: [0, 0.85, -0.3] },
    controls: [
      { type: 'slider', key: 'vin', label: 'Giriş (Vin)', min: 5, max: 12, step: 0.5, format: (v) => `${v.toFixed(1)} V` },
      { type: 'slider', key: 'iMa', label: 'Yük akımı', min: 100, max: 800, step: 50, format: (v) => `${v} mA` }
    ],
    labels: [
      { anchor: [-0.9, 1.65, 0], text: 'Lineer ısı kaybı', color: '#b85c38', side: 'left' },
      { anchor: [0.9, 1.65, 0], text: 'Buck ısı kaybı', color: '#2f855a', side: 'right' }
    ],
    readSummary: (st) => {
      const c = compareLinearVsBuck(st.vin ?? 12, 3.3, st.iMa ?? 500, 0.88);
      return `Lineer ısı: ${c.linear.heatW.toFixed(2)} W · Buck ısı: ${c.buck.heatW.toFixed(2)} W`;
    },
    update(_dt, st, t) {
      const c = compareLinearVsBuck(st.vin ?? 12, 3.3, st.iMa ?? 500, 0.88);
      const bob = Math.sin(t * 2.4) * 0.02;
      barLin.setLevel(c.linear.heatW / 6 + bob);
      barBuck.setLevel(c.buck.heatW / 6 + 0.08 - bob);
      reg.glow.setIntensity(Math.min(1, c.linear.heatW / 5));
    }
  };
}
el4LinearVsBuck3d.defaultState = () => ({ vin: 12, iMa: 500 });

function el4UsbBatterySafety3d() {
  const root = new THREE.Group();
  const usb = createRoundedBox(1.1, 0.5, 0.9, 0.06, makeMat(C3D.metal, { metalness: 0.72 }));
  usb.position.set(-1.35, 0.7, 0);
  addEdges(usb);
  const batt = createBattery3D('Li');
  batt.group.position.set(1.35, 0, 0);
  const flow = createElectronFlow([[-1.35, 0.95, 0.55], [1.35, 0.95, 0.55]], 8, C3D.sage, 0.06);
  root.add(usb, batt.group, flow.mesh);

  return {
    root,
    camera: { position: [0.2, 2.0, 5.2], target: [0, 0.78, 0] },
    controls: [
      {
        type: 'segmented',
        key: 'src',
        label: 'Kaynak',
        options: [
          { label: 'USB (5 V)', value: 'usb' },
          { label: 'Batarya (koruma şart)', value: 'li' }
        ]
      }
    ],
    labels: [
      { anchor: [-1.35, 1.15, 0], text: 'USB 5 V besleme', color: '#2c6482', side: 'left' },
      { anchor: [1.35, 1.55, 0], text: 'Batarya + koruma devresi', color: '#d97706', side: 'right' }
    ],
    readSummary: (st) =>
      st.src === 'li'
        ? 'Lityum pillerde aşırı şarj ve kısa devre koruması gereklidir'
        : 'USB portu genellikle 5 V sağlar; kart üstü regülatör 3.3 V üretir',
    update(dt, st) {
      flow.setColor(st.src === 'li' ? C3D.amber : C3D.sage);
      flow.update(dt, 0.35);
    }
  };
}
el4UsbBatterySafety3d.defaultState = () => ({ src: 'usb' });

/* =========================== M5: SENSÖRLER =========================== */

function el5SensorChain3d() {
  const names = ['Fiziksel', 'Dönüştürücü', 'Elektrik', 'Koşullandırma', 'ADC', 'Sayı'];
  const root = new THREE.Group();
  const blocks = names.map((n, i) => {
    const x = (i - 2.5) * 0.96;
    const mat = makeMat(C3D.paper, { roughness: 0.45 });
    const b = createRoundedBox(0.76, 0.62, 0.72, 0.06, mat);
    b.position.set(x, 0.92, 0);
    addEdges(b);
    root.add(b);
    return { x, mat, n };
  });
  const flow = createElectronFlow([[-2.4, 0.92, 0.5], [2.4, 0.92, 0.5]], 12, C3D.slate, 0.058);
  root.add(flow.mesh);

  return {
    root,
    camera: { position: [0.3, 2.35, 6.2], target: [0, 0.85, 0] },
    controls: [
      { type: 'slider', key: 'val', label: 'Fiziksel büyüklük', min: 0, max: 100, step: 5, format: (v) => `%${v}` }
    ],
    labels: [
      { anchor: [-2.4, 1.42, 0], text: 'Fiziksel etki', color: '#d97706', side: 'left' },
      { anchor: [0, 1.42, 0], text: 'Dönüştürücü → Koşullandırma', color: '#2c6482', side: 'left' },
      { anchor: [2.4, 1.42, 0], text: 'ADC → Sayısal değer', color: '#2f855a', side: 'right' }
    ],
    readSummary: (st) => {
      const p = Number(st.val ?? 60) / 100;
      return `Giriş: %${Math.round(p * 100)} → ${(p * 3.3).toFixed(2)} V → ADC kodu: ${Math.round(p * 4095)}`;
    },
    update(dt, st, t) {
      const idx = Math.floor((t * 1.4) % blocks.length);
      blocks.forEach((b, i) => {
        b.mat.color.setHex(i === idx ? C3D.amberSoft : C3D.paper);
      });
      flow.update(dt, 0.15 + (Number(st.val ?? 60) / 100) * 0.6);
    }
  };
}
el5SensorChain3d.defaultState = () => ({ val: 60 });

function el5NtcLdrLm35Ds18b203d() {
  const root = new THREE.Group();
  const ntc = createSensor3D('ntc');
  const ldr = createSensor3D('ldr');
  const lm = createSensor3D('lm35');
  const ds = createSensor3D('ds18b20');
  ntc.group.position.set(0, 0.15, 0);
  ldr.group.position.set(0, 0.15, 0);
  lm.group.position.set(0, 0.15, 0);
  ds.group.position.set(0, 0.15, 0);
  const bar = createBarMeter3D(C3D.slate, 1.7);
  bar.group.position.set(1.55, 0, 0);
  root.add(ntc.group, ldr.group, lm.group, ds.group, bar.group);

  return {
    root,
    camera: { position: [0.4, 2.0, 4.9], target: [0.25, 0.85, 0] },
    controls: [
      {
        type: 'segmented',
        key: 'sensor',
        label: 'Sensör',
        options: [
          { label: 'NTC', value: 'ntc' },
          { label: 'LDR', value: 'ldr' },
          { label: 'LM35', value: 'lm35' },
          { label: 'DS18B20', value: 'ds18b20' }
        ]
      },
      { type: 'slider', key: 'input', label: 'Sıcaklık / ışık', min: 0, max: 100, step: 5, format: (v) => `${v}` }
    ],
    labels: [
      { anchor: [0, 1.38, 0], text: (st) => `${String(st.sensor || 'ntc').toUpperCase()} sensör`, color: '#2c6482', side: 'left' },
      { anchor: [1.55, 1.35, 0], text: 'Çıkış seviyesi', color: '#2f855a', side: 'right' }
    ],
    readSummary: (st) => {
      const k = st.sensor || 'ntc';
      const val = Number(st.input ?? 35);
      if (k === 'ntc' || k === 'ldr') {
        const c = computeSensorDividerCurve(k, val, 3.3, 10000);
        return `${k.toUpperCase()}: R = ${Math.round(c.rSensorOhm)} Ω · Bölücü çıkışı: ${c.vOut.toFixed(2)} V`;
      }
      return k === 'lm35'
        ? `LM35: ${val} °C → ${(val * 10).toFixed(0)} mV analog çıkış`
        : `DS18B20: ${val} °C → dijital 1-Wire paket`;
    },
    update(_dt, st, t) {
      const k = st.sensor || 'ntc';
      ntc.group.visible = k === 'ntc';
      ldr.group.visible = k === 'ldr';
      lm.group.visible = k === 'lm35';
      ds.group.visible = k === 'ds18b20';
      const val = Number(st.input ?? 35);
      bar.setLevel(Math.max(0.1, val / 100) + Math.sin(t * 2.5) * 0.03);
    }
  };
}
el5NtcLdrLm35Ds18b203d.defaultState = () => ({ sensor: 'ntc', input: 35 });

function el5PirHallImu3d() {
  const root = new THREE.Group();
  const pir = createSensor3D('pir');
  const hall = createSensor3D('hall');
  const imu = createSensor3D('imu');
  const waves = createWaveRings(4, C3D.coral, 1.3);
  waves.group.position.set(0, 0.72, 0);
  waves.group.rotation.z = Math.PI / 2;
  const magnet = createRoundedBox(0.55, 0.35, 0.32, 0.04, makeMat(C3D.coral));
  magnet.position.set(1.2, 0.7, 0);
  addEdges(magnet);
  root.add(pir.group, hall.group, imu.group, waves.group, magnet);

  return {
    root,
    camera: { position: [0.6, 2.25, 4.9], target: [0, 0.62, 0] },
    controls: [
      {
        type: 'segmented',
        key: 'kind',
        label: 'Sensör',
        options: [
          { label: 'İvmeölçer (IMU)', value: 'imu' },
          { label: 'PIR (hareket)', value: 'pir' },
          { label: 'Hall (mıknatıs)', value: 'hall' }
        ]
      },
      { type: 'slider', key: 'tilt', label: 'Eğim / yakınlık', min: -1, max: 1, step: 0.1, format: (v) => `%${Math.round(v * 100)}` }
    ],
    labels: [
      { anchor: [0, 1.25, 0], text: (st) => (st.kind === 'pir' ? 'PIR Fresnel kubbesi' : st.kind === 'hall' ? 'Hall algılayıcı' : 'MEMS yay-kütle'), color: '#2c6482', side: 'left' }
    ],
    readSummary: (st) => {
      const k = st.kind || 'imu';
      const v = Number(st.tilt ?? 0.4);
      return k === 'pir'
        ? `PIR hareket değişimi: %${Math.round(Math.abs(v) * 100)}`
        : k === 'hall'
          ? `Hall manyetik yakınlık: %${Math.round(Math.abs(v) * 100)}`
          : `IMU eğimi: ${(v * 90).toFixed(0)}° (iç kütle kayar)`;
    },
    update(_dt, st, t) {
      const k = st.kind || 'imu';
      const v = Number(st.tilt ?? 0.4);
      pir.group.visible = k === 'pir';
      hall.group.visible = k === 'hall';
      imu.group.visible = k === 'imu';
      magnet.visible = k === 'hall';
      waves.update(t, k === 'pir');
      if (k === 'imu') {
        imu.group.rotation.z = v * 0.45 + Math.sin(t * 2.5) * 0.08;
        imu.mass.position.x = v * 0.25 + Math.sin(t * 3.1) * 0.12;
      } else if (k === 'hall') {
        magnet.position.x = 1.45 - Math.abs(v) * 0.8 + Math.sin(t * 2.6) * 0.15;
      }
    }
  };
}
el5PirHallImu3d.defaultState = () => ({ kind: 'imu', tilt: 0.4 });

function el5Esp32AdcNotes3d() {
  const root = new THREE.Group();
  const adc1 = createRoundedBox(1.5, 0.95, 0.72, 0.08, makeMat(C3D.sageSoft));
  adc1.position.set(-1.15, 0.85, 0);
  addEdges(adc1, C3D.sage, 0.55);
  const adc2Mat = makeMat(C3D.coralSoft);
  const adc2 = createRoundedBox(1.5, 0.95, 0.72, 0.08, adc2Mat);
  adc2.position.set(1.15, 0.85, 0);
  addEdges(adc2, C3D.coral, 0.55);
  const wifiWaves = createWaveRings(4, C3D.coral, 1.1);
  wifiWaves.group.position.set(1.15, 1.55, 0);
  wifiWaves.group.rotation.z = Math.PI / 2;
  const okFlow = createElectronFlow([[-1.85, 0.85, 0.46], [-0.45, 0.85, 0.46]], 5, C3D.sage, 0.06);
  root.add(adc1, adc2, wifiWaves.group, okFlow.mesh);

  return {
    root,
    camera: { position: [0.3, 2.05, 5.2], target: [0, 0.9, 0] },
    controls: [
      { type: 'toggle', key: 'wifi', label: 'Wi-Fi', format: (on) => (on ? 'Wi-Fi açık' : 'Wi-Fi kapalı') }
    ],
    labels: [
      { anchor: [-1.15, 1.48, 0], text: 'ADC1 (GPIO32–39): güvenli', color: '#2f855a', side: 'left' },
      { anchor: [1.15, 1.48, 0], text: (st) => (st.wifi ? 'ADC2: Wi-Fi ile çakışır' : 'ADC2: kullanılabilir'), color: '#b85c38', side: 'right' }
    ],
    readSummary: (st) =>
      st.wifi
        ? 'Wi-Fi açık: analog sensörleri ADC1 (GPIO32–39) pinlerine bağlayın'
        : 'Wi-Fi kapalı: ADC1 ve ADC2 birlikte okunabilir',
    update(dt, st, t) {
      const wOn = Boolean(st.wifi);
      adc2Mat.color.setHex(wOn ? C3D.coralSoft : C3D.sageSoft);
      wifiWaves.update(t, wOn);
      okFlow.update(dt, 0.45);
    }
  };
}
el5Esp32AdcNotes3d.defaultState = () => ({ wifi: true });

function el5AdcQuantization3d() {
  const root = new THREE.Group();
  const barGroup = new THREE.Group();
  const bars = [];
  for (let i = 0; i < 8; i++) {
    const bm = createBarMeter3D(C3D.slate, 1.6);
    bm.group.position.set((i - 3.5) * 0.56, 0, 0);
    barGroup.add(bm.group);
    bars.push(bm);
  }
  const probe = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 14, 12),
    makeMat(C3D.coral, { emissive: C3D.coral, emissiveIntensity: 0.35 })
  );
  root.add(barGroup, probe);

  return {
    root,
    camera: { position: [0.4, 2.2, 5.4], target: [0, 0.85, 0] },
    controls: [
      {
        type: 'segmented',
        key: 'bits',
        label: 'Çözünürlük',
        options: [
          { label: '2-bit', value: 2 },
          { label: '3-bit', value: 3 },
          { label: '4-bit', value: 4 },
          { label: '12-bit', value: 12 }
        ]
      }
    ],
    labels: [
      { anchor: [0, 1.85, 0], text: 'Kuantalama basamakları (V/LSB)', color: '#2c6482', side: 'left' }
    ],
    readSummary: (st) => {
      const q = computeAdcQuantization(1.65, 3.3, st.bits ?? 3);
      return `${st.bits ?? 3}-bit (${q.levels} seviye) · 1 LSB = ${q.lsbMv.toFixed(2)} mV · 1.65 V → kod ${q.code}`;
    },
    update(_dt, st, t) {
      const bits = Number(st.bits ?? 3);
      const levels = Math.min(8, Math.pow(2, bits));
      bars.forEach((b, i) => {
        const q = Math.floor((i / 8) * levels) / Math.max(1, levels - 1);
        b.setLevel(Math.max(0.08, q));
      });
      const u = (t * 0.45) % 1;
      probe.position.set((u - 0.5) * 3.9, 0.25 + u * 1.45, 0.48);
    }
  };
}
el5AdcQuantization3d.defaultState = () => ({ bits: 3 });

function el5UltrasonicSim3d() {
  const root = new THREE.Group();
  const sensor = createSensor3D('hcsr04');
  sensor.group.position.set(-1.95, 0.12, 0);
  sensor.group.rotation.y = Math.PI / 2;
  const obstacle = createRoundedBox(0.28, 1.55, 1.45, 0.06, makeMat(C3D.amber, { roughness: 0.42 }));
  obstacle.position.set(1.2, 0.85, 0);
  addEdges(obstacle);
  const pulse = new THREE.Mesh(
    new THREE.RingGeometry(0.14, 0.2, 24),
    new THREE.MeshBasicMaterial({ color: C3D.sage, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
  );
  pulse.rotation.y = Math.PI / 2;
  root.add(sensor.group, obstacle, pulse);

  return {
    root,
    camera: { position: [0.3, 2.0, 5.5], target: [0.0, 0.88, 0] },
    controls: [
      { type: 'slider', key: 'distCm', label: 'Engel uzaklığı', min: 10, max: 200, step: 5, format: (v) => `${v} cm` }
    ],
    labels: [
      { anchor: [-1.95, 1.38, 0], text: 'HC-SR04 (TX/RX)', color: '#2c6482', side: 'left' },
      { anchor: [1.2, 1.72, 0], text: 'Engel (yankı)', color: '#d97706', side: 'right' }
    ],
    readSummary: (st) => {
      const distCm = Number(st.distCm ?? 60);
      const echoUs = Math.round((distCm / 100) * 2 * 1e6 / 343);
      const c = computeUltrasonicDistance(echoUs, 343);
      return `Mesafe: ${(c.distanceM * 100).toFixed(1)} cm · Gidiş-dönüş ECHO: ${echoUs} µs`;
    },
    update(_dt, st, t) {
      const distCm = Number(st.distCm ?? 60);
      const obsX = -0.7 + (distCm / 200) * 2.9;
      obstacle.position.x = obsX;
      const cycle = (t * 0.9) % 1;
      const forward = cycle < 0.5;
      const u = forward ? cycle * 2 : 1 - (cycle - 0.5) * 2;
      pulse.position.set(-1.55 + u * (obsX - -1.55 - 0.16), 0.88, 0);
      pulse.material.color.setHex(forward ? C3D.sage : C3D.coral);
      pulse.scale.setScalar(0.85 + u * 0.75);
    }
  };
}
el5UltrasonicSim3d.defaultState = () => ({ distCm: 60 });

function el5NoiseMovingAvg3d() {
  const raw = [48, 56, 44, 62, 50, 58, 43, 55, 63, 47, 52, 60];
  const root = new THREE.Group();
  const rawBars = raw.map((v, i) => {
    const bm = createBarMeter3D(C3D.slateSoft, 1.5);
    bm.group.scale.set(0.55, 1, 0.55);
    bm.group.position.set((i - 5.5) * 0.42, 0, -0.35);
    bm.setLevel(v / 70);
    root.add(bm.group);
    return bm;
  });
  const avgBars = raw.map((_v, i) => {
    const bm = createBarMeter3D(C3D.sage, 1.5);
    bm.group.scale.set(0.55, 1, 0.55);
    bm.group.position.set((i - 5.5) * 0.42, 0, 0.35);
    root.add(bm.group);
    return bm;
  });

  return {
    root,
    camera: { position: [0.4, 2.35, 5.8], target: [0, 0.78, 0] },
    controls: [
      { type: 'slider', key: 'win', label: 'Ortalama penceresi', min: 1, max: 8, step: 1, format: (v) => `${v} örnek` }
    ],
    labels: [
      { anchor: [-1.5, 1.35, -0.35], text: 'Ham gürültülü ölçüm', color: '#2c6482', side: 'left' },
      { anchor: [1.5, 1.35, 0.35], text: 'Hareketli ortalama', color: '#2f855a', side: 'right' }
    ],
    readSummary: (st) => `Pencere N = ${st.win ?? 4} örnek · Gürültü yumuşatıldı`,
    update(_dt, st, t) {
      const wSize = Number(st.win ?? 4);
      const noisy = raw.map((v, i) => v + Math.sin(t * 2.5 + i * 1.4) * 5);
      const smooth = computeMovingAverage(noisy, wSize);
      rawBars.forEach((b, i) => b.setLevel(noisy[i] / 72));
      avgBars.forEach((b, i) => b.setLevel(smooth[i] / 72));
    }
  };
}
el5NoiseMovingAvg3d.defaultState = () => ({ win: 4 });

function el5Adc1Wiring3d() {
  const root = new THREE.Group();
  const rTop = createResistor3D({ length: 1.0, radius: 0.2 });
  rTop.group.rotation.z = Math.PI / 2;
  rTop.group.position.set(-1.0, 2.02, 0);
  const sens = createSensor3D('ntc');
  sens.group.position.set(-1.0, 0.15, 0);
  const esp = createRoundedBox(1.5, 1.15, 0.75, 0.08, makeMat(C3D.paper));
  esp.position.set(1.3, 0.85, 0);
  addEdges(esp, C3D.slate, 0.45);
  const wire = createWireCurve([[-1.0, 1.1, 0], [0.55, 1.1, 0]], 0.036, C3D.sage);
  const flow = createElectronFlow([[-1.0, 1.1, 0], [0.55, 1.1, 0]], 6, C3D.sage, 0.056);
  root.add(rTop.group, sens.group, esp, wire, flow.mesh);

  return {
    root,
    camera: { position: [0.3, 2.0, 5.2], target: [0.1, 0.95, 0] },
    controls: [
      { type: 'toggle', key: 'active', label: 'Sinyal akışı', format: (on) => (on ? 'Ölçüm aktif' : 'Beklemede') }
    ],
    labels: [
      { anchor: [-1.0, 1.95, 0], text: 'R_sabit (3.3 V)', color: '#d97706', side: 'left' },
      { anchor: [1.3, 1.5, 0], text: 'ESP32 ADC1 (≤ 3.3 V)', color: '#2f855a', side: 'right' }
    ],
    readSummary: (st) =>
      st.active
        ? 'Gerilim bölücü çıkışı ADC1 (GPIO34) pininde okunuyor (≤ 3.3 V)'
        : 'Bağlantı beklemede · Wi-Fi açıkken ADC1 güvenlidir',
    update(dt, st) {
      flow.update(dt, st.active ? 0.5 : 0, Boolean(st.active));
    }
  };
}
el5Adc1Wiring3d.defaultState = () => ({ active: true });

function el5CalibrationOffset3d() {
  const root = new THREE.Group();
  const idealBar = createBarMeter3D(C3D.sage, 1.5);
  idealBar.group.position.set(-0.9, 0, 0);
  const rawBar = createBarMeter3D(C3D.coral, 1.5);
  rawBar.group.position.set(0.9, 0, 0);
  root.add(idealBar.group, rawBar.group);

  return {
    root,
    camera: { position: [0.3, 2.0, 4.8], target: [0, 0.85, 0] },
    controls: [
      { type: 'slider', key: 'offset', label: 'Sıfır kayması', min: -30, max: 30, step: 2, format: (v) => `${v >= 0 ? '+' : ''}${v}` }
    ],
    labels: [
      { anchor: [-0.9, 1.45, 0], text: 'Kalibreli değer', color: '#2f855a', side: 'left' },
      { anchor: [0.9, 1.45, 0], text: 'Ham sensör ölçümü', color: '#b85c38', side: 'right' }
    ],
    readSummary: (st) => {
      const o = Number(st.offset ?? 12);
      return `Ofset hatası: ${o >= 0 ? '+' : ''}${o} birim · y_kalibre = y_ham − (${o})`;
    },
    update(_dt, st, t) {
      const o = Number(st.offset ?? 12);
      const bob = Math.sin(t * 2.2) * 0.03;
      idealBar.setLevel(0.62 + bob);
      rawBar.setLevel(Math.max(0.1, 0.62 + o / 60 + bob));
    }
  };
}
el5CalibrationOffset3d.defaultState = () => ({ offset: 12 });

/* =========================== M6: AKTÜATÖRLER =========================== */

function el6DcMotorInside3d() {
  const root = new THREE.Group();
  const motor = createDcMotorCutaway3D();
  motor.group.position.set(0, 0.15, 0);
  root.add(motor.group);

  return {
    root,
    camera: { position: [3.2, 2.3, 3.6], target: [0, 0.98, 0] },
    controls: [
      { type: 'slider', key: 'v', label: 'Motor gerilimi', min: -12, max: 12, step: 1, format: (v) => `${v} V` }
    ],
    labels: [
      { anchor: [0, 1.4, -0.62], text: 'Stator (N mıknatıs)', color: '#b85c38', side: 'left' },
      { anchor: [0, 1.4, 0.62], text: 'Stator (S mıknatıs)', color: '#2c6482', side: 'right' },
      { anchor: [1.1, 1.0, 0], text: 'Dönen rotor mili', color: '#d97706', side: 'right' }
    ],
    readSummary: (st) => {
      const v = Number(st.v ?? 6);
      return `Uygulanan: ${v.toFixed(1)} V · ${v === 0 ? 'Durdu' : v > 0 ? 'İleri dönüş' : 'Geri dönüş'}`;
    },
    update(dt, st) {
      motor.rotor.rotation.x += dt * (Number(st.v ?? 6) / 6) * 3.8;
    }
  };
}
el6DcMotorInside3d.defaultState = () => ({ v: 6 });

function el6CommonGroundPower3d() {
  const root = new THREE.Group();
  const esp = createRoundedBox(1.4, 0.95, 0.8, 0.08, makeMat(C3D.paper));
  esp.position.set(-1.55, 0.8, 0);
  addEdges(esp, C3D.slate, 0.45);
  const drv = createRoundedBox(1.4, 0.95, 0.8, 0.08, makeMat(C3D.amberSoft));
  drv.position.set(1.55, 0.8, 0);
  addEdges(drv, C3D.amber, 0.45);
  const sig = createWireCurve([[-0.85, 1.05, 0], [0.85, 1.05, 0]], 0.032, C3D.slate);
  const gnd = createWireCurve([[-0.85, 0.45, 0], [0.85, 0.45, 0]], 0.04, C3D.sage);
  const fSig = createElectronFlow([[-0.85, 1.05, 0], [0.85, 1.05, 0]], 5, C3D.slate, 0.05);
  const fGnd = createElectronFlow([[0.85, 0.45, 0], [-0.85, 0.45, 0]], 5, C3D.sage, 0.055);
  root.add(esp, drv, sig, gnd, fSig.mesh, fGnd.mesh);

  return {
    root,
    camera: { position: [0.3, 2.0, 5.2], target: [0, 0.78, 0] },
    controls: [
      { type: 'toggle', key: 'gndOk', label: 'Ortak GND', format: (on) => (on ? 'Ortak GND bağlı' : 'Ortak GND kopuk (hata)') }
    ],
    labels: [
      { anchor: [-1.55, 1.38, 0], text: 'ESP32 (3.3 V)', color: '#2c6482', side: 'left' },
      { anchor: [1.55, 1.38, 0], text: 'Motor sürücü (ayrı besleme)', color: '#d97706', side: 'right' },
      { anchor: [0, 0.35, 0], text: 'Ortak 0 V (GND)', color: '#2f855a', side: 'right' }
    ],
    readSummary: (st) =>
      st.gndOk
        ? 'Ortak GND bağlı: iki kaynak aynı 0 V referansını paylaşır'
        : 'Hata: ortak GND kopuk, kontrol sinyali referanssız kalır',
    update(dt, st) {
      gnd.visible = Boolean(st.gndOk);
      fSig.update(dt, st.gndOk ? 0.55 : 0.1);
      fGnd.update(dt, st.gndOk ? 0.55 : 0, Boolean(st.gndOk));
    }
  };
}
el6CommonGroundPower3d.defaultState = () => ({ gndOk: true });

function el6ServoStep3d() {
  const root = new THREE.Group();
  const servo = createServo3D();
  servo.group.position.set(0, 0.1, 0);
  const stepM = createStepper3D();
  stepM.group.position.set(0, 0.1, 0);
  root.add(servo.group, stepM.group);

  return {
    root,
    camera: { position: [0.5, 2.35, 4.9], target: [0, 0.85, 0] },
    controls: [
      {
        type: 'segmented',
        key: 'kind',
        label: 'Motor',
        options: [
          { label: 'Servo (50 Hz)', value: 'servo' },
          { label: 'Step motor', value: 'step' }
        ]
      },
      { type: 'slider', key: 'pulseMs', label: 'Darbe süresi', min: 1.0, max: 2.0, step: 0.05, format: (v) => `${v.toFixed(2)} ms` }
    ],
    labels: [
      { anchor: [0.35, 1.35, 0], text: (st) => (st.kind === 'step' ? 'Adım rotor mili' : 'Servo kolu (0–180°)'), color: '#d97706', side: 'right' }
    ],
    readSummary: (st) => {
      const s = computeServoAngle(st.pulseMs ?? 1.5, 20);
      return st.kind === 'step'
        ? `Step motor · Adım hızı: ${Number(st.pulseMs ?? 1.5).toFixed(2)}×`
        : `Darbe: ${Number(st.pulseMs ?? 1.5).toFixed(2)} ms · Açı: ${s.angleDeg.toFixed(0)}° (duty %${s.dutyPct.toFixed(1)})`;
    },
    update(dt, st, t) {
      const isStep = st.kind === 'step';
      servo.group.visible = !isStep;
      stepM.group.visible = isStep;
      if (isStep) {
        const stepIdx = Math.floor(t * (Number(st.pulseMs ?? 1.5) * 1.4));
        stepM.rotor.rotation.y = stepIdx * (Math.PI / 6);
      } else {
        const s = computeServoAngle(st.pulseMs ?? 1.5, 20);
        const targetRad = ((s.angleDeg - 90) * Math.PI) / 180;
        servo.hornPivot.rotation.y += (targetRad - servo.hornPivot.rotation.y) * Math.min(1, dt * 8);
      }
    }
  };
}
el6ServoStep3d.defaultState = () => ({ kind: 'servo', pulseMs: 1.5 });

function el6PwmMotor3d() {
  const root = new THREE.Group();
  const motor = createDcMotorCutaway3D();
  motor.group.scale.setScalar(0.86);
  motor.group.position.set(-0.6, 0.15, 0);
  const vBar = createBarMeter3D(C3D.amber, 1.6);
  vBar.group.position.set(1.3, 0, -0.35);
  root.add(motor.group, vBar.group);

  return {
    root,
    camera: { position: [1.8, 2.2, 4.9], target: [0.1, 0.9, 0] },
    controls: [
      { type: 'slider', key: 'duty', label: 'Görev oranı (Duty)', min: 0, max: 100, step: 5, format: (v) => `%${v}` }
    ],
    labels: [
      { anchor: [-0.6, 1.7, 0], text: 'DC motor kesiti', color: '#2c6482', side: 'left' },
      { anchor: [1.5, 1.35, 0], text: 'Ortalama gerilim (V_ort)', color: '#d97706', side: 'right' }
    ],
    hud: {
      title: 'PWM kare dalga',
      draw(ctx, st, t, w, h) {
        drawHudAxis(ctx, w, h);
        const d = Number(st.duty ?? 50) / 100;
        ctx.strokeStyle = '#2c6482';
        ctx.lineWidth = 2;
        ctx.beginPath();
        const cycles = 4;
        const pw = (w - 26) / cycles;
        for (let i = 0; i < cycles; i++) {
          const x0 = 14 + i * pw - ((t * 25) % pw);
          ctx.moveTo(x0, h - 22);
          ctx.lineTo(x0, 22);
          ctx.lineTo(x0 + pw * d, 22);
          ctx.lineTo(x0 + pw * d, h - 22);
          ctx.lineTo(x0 + pw, h - 22);
        }
        ctx.stroke();
      }
    },
    readSummary: (st) => {
      const p = computePwmAverage(12, st.duty ?? 50);
      return `Duty: %${st.duty ?? 50} · V_ort = ${p.vAvg.toFixed(2)} V (12 V besleme)`;
    },
    update(dt, st) {
      const d = Number(st.duty ?? 50) / 100;
      vBar.setLevel(Math.max(0.06, d));
      motor.rotor.rotation.x += dt * d * 5.2;
    }
  };
}
el6PwmMotor3d.defaultState = () => ({ duty: 50 });

function el6HBridgeSwitches3d() {
  const root = new THREE.Group();
  const hb = createHBridge3D();
  hb.group.position.set(0, 0.15, 0);
  const heat = createHeatGlowSprite(C3D.coral, 2.3);
  heat.sprite.position.set(0, 1.0, 0);
  root.add(hb.group, heat.sprite);

  return {
    root,
    camera: { position: [0.3, 2.15, 5.4], target: [0, 1.0, 0] },
    controls: [
      {
        type: 'segmented',
        key: 'mode',
        label: 'Yön',
        options: [
          { label: 'İleri', value: 'forward' },
          { label: 'Geri', value: 'reverse' },
          { label: 'Serbest', value: 'coast' },
          { label: 'Kısa devre', value: 'shoot' }
        ]
      }
    ],
    labels: [
      { anchor: [-1.45, 1.7, 0], text: 'S1 / S3 kolu', color: '#2f855a', side: 'left' },
      { anchor: [1.45, 1.7, 0], text: 'S2 / S4 kolu', color: '#2f855a', side: 'right' }
    ],
    readSummary: (st) => {
      const s = evaluateHBridgeState(st.mode || 'forward');
      return s.safe ? s.direction : `${s.direction} — aynı koldaki anahtarlar kapalı`;
    },
    update(dt, st, t) {
      const m = st.mode || 'forward';
      const active =
        m === 'forward' ? ['s1', 's4'] : m === 'reverse' ? ['s2', 's3'] : m === 'shoot' ? ['s1', 's3', 's2', 's4'] : [];
      for (const key of ['s1', 's2', 's3', 's4']) {
        const isOn = active.includes(key);
        hb.switches[key].mat.color.setHex(isOn ? (m === 'shoot' ? C3D.coral : C3D.sage) : C3D.paper);
      }
      if (m === 'forward') hb.rotor.rotation.x += dt * 4.2;
      else if (m === 'reverse') hb.rotor.rotation.x -= dt * 4.2;
      heat.setIntensity(m === 'shoot' ? 0.65 + 0.3 * Math.sin(t * 10) : 0);
    }
  };
}
el6HBridgeSwitches3d.defaultState = () => ({ mode: 'forward' });

/* =========================== ESP32 DERS 0–3 =========================== */

function d0AtomFlow3d() {
  const root = new THREE.Group();
  const lattice = createAtomLattice({ cols: 4, rows: 2, layers: 2 });
  root.add(lattice.group);
  return {
    root,
    camera: { position: [0.6, 2.25, 5.0], target: [0, 0.8, 0] },
    controls: [
      { type: 'slider', key: 'v', label: 'Gerilim', min: 0, max: 12, step: 0.5, format: (v) => `${v.toFixed(1)} V` }
    ],
    labels: [{ anchor: [0, 1.5, 0], text: 'İletken içinde elektron sürüklenmesi', color: '#2c6482', side: 'left' }],
    readSummary: (st) => `Gerilim: ${Number(st.v ?? 5).toFixed(1)} V · Elektron hızı gerilimle artar`,
    update(_dt, st, t) {
      lattice.update(t, Number(st.v ?? 5) / 5, true);
    }
  };
}
d0AtomFlow3d.defaultState = () => ({ v: 5 });

function d1CpuCycle3d() {
  const names = ['Bellek', 'Komut', 'CPU', 'Çıkış'];
  const root = new THREE.Group();
  const blocks = names.map((_n, i) => {
    const x = (i - 1.5) * 1.15;
    const mat = makeMat(C3D.paper);
    const b = createRoundedBox(0.86, 0.68, 0.82, 0.06, mat);
    b.position.set(x, 0.85, 0);
    addEdges(b);
    root.add(b);
    return { mat };
  });
  const flow = createElectronFlow([[-1.8, 0.85, 0.55], [1.8, 0.85, 0.55]], 8, C3D.slate, 0.058);
  root.add(flow.mesh);
  return {
    root,
    camera: { position: [0.3, 2.15, 5.6], target: [0, 0.85, 0] },
    controls: [
      { type: 'slider', key: 'hz', label: 'Saat hızı', min: 0.5, max: 4, step: 0.5, format: (v) => `${v.toFixed(1)}×` }
    ],
    labels: [
      { anchor: [-1.72, 1.38, 0], text: 'Bellek', color: '#2c6482', side: 'left' },
      { anchor: [0.58, 1.38, 0], text: 'CPU işleme', color: '#d97706', side: 'right' }
    ],
    readSummary: (st) => `Getir → Çöz → Çalıştır · Hız: ${Number(st.hz ?? 1.5).toFixed(1)}×`,
    update(dt, st, t) {
      const hz = Number(st.hz ?? 1.5);
      const idx = Math.floor((t * hz * 1.5) % blocks.length);
      blocks.forEach((b, i) => b.mat.color.setHex(i === idx ? C3D.amberSoft : C3D.paper));
      flow.update(dt, 0.25 * hz);
    }
  };
}
d1CpuCycle3d.defaultState = () => ({ hz: 1.5 });

function d1ClockWave3d() {
  const root = new THREE.Group();
  const xtal = createCylinderPart(0.38, 0.38, 0.85, 18, makeMat(C3D.metal, { metalness: 0.78 }));
  xtal.rotation.z = Math.PI / 2;
  xtal.position.set(0, 0.95, 0);
  addEdges(xtal);
  const pulse = createWaveRings(4, C3D.slate, 1.4);
  pulse.group.position.set(0, 0.95, 0);
  root.add(xtal, pulse.group);
  return {
    root,
    camera: { position: [0.3, 1.95, 4.9], target: [0, 0.95, 0] },
    controls: [
      { type: 'slider', key: 'hz', label: 'Saat ritmi', min: 0.5, max: 4, step: 0.5, format: (v) => `${v.toFixed(1)} Hz` }
    ],
    labels: [{ anchor: [0, 1.45, 0], text: 'Kristal osilatör (40 MHz temsili)', color: '#2c6482', side: 'left' }],
    hud: {
      title: 'Kare saat dalgası',
      draw(ctx, st, t, w, h) {
        drawHudAxis(ctx, w, h);
        const f = Number(st.hz ?? 1.5);
        ctx.strokeStyle = '#2c6482';
        ctx.lineWidth = 2;
        ctx.beginPath();
        const pw = (w - 28) / (2 + f);
        for (let i = 0; i < 6; i++) {
          const x0 = 14 + i * pw - ((t * 28 * f) % pw);
          ctx.moveTo(x0, h - 22);
          ctx.lineTo(x0, 24);
          ctx.lineTo(x0 + pw / 2, 24);
          ctx.lineTo(x0 + pw / 2, h - 22);
          ctx.lineTo(x0 + pw, h - 22);
        }
        ctx.stroke();
      }
    },
    readSummary: (st) => `Saat ritmi: ${Number(st.hz ?? 1.5).toFixed(1)} Hz (temsili yavaşlatılmış)`,
    update(_dt, st, t) {
      pulse.update(t * Number(st.hz ?? 1.5), true);
    }
  };
}
d1ClockWave3d.defaultState = () => ({ hz: 1.5 });

function d1MemoryGpio3d() {
  const root = new THREE.Group();
  const leds = [0, 1, 2, 3].map((i) => {
    const l = createDiode3D({ kind: 'led', color: C3D.sage });
    l.group.position.set((i - 1.5) * 1.15, 0.72, 0);
    root.add(l.group);
    return l;
  });
  return {
    root,
    camera: { position: [0.3, 1.9, 5.2], target: [0, 0.85, 0] },
    controls: [
      { type: 'toggle', key: 'b0', label: 'Bit 1' },
      { type: 'toggle', key: 'b1', label: 'Bit 2' },
      { type: 'toggle', key: 'b2', label: 'Bit 3' },
      { type: 'toggle', key: 'b3', label: 'Bit 4' }
    ],
    labels: [
      { anchor: [-1.72, 1.35, 0], text: 'GPIO bit çıkışı (0/1)', color: '#2f855a', side: 'left' }
    ],
    readSummary: (st) => {
      const bits = [st.b0, st.b1, st.b2, st.b3].map((v) => (v ? 1 : 0));
      return `Register bitleri: [${bits.join(' ')}] · Aktif LED: ${bits.filter(Boolean).length}`;
    },
    update(_dt, st, t) {
      const bits = [st.b0, st.b1, st.b2, st.b3];
      leds.forEach((l, i) => {
        const on = Boolean(bits[i]);
        const pulse = on ? 0.65 + 0.25 * Math.sin(t * 3 + i) : 0.05;
        l.domeMat.emissiveIntensity = pulse;
        l.glow.setIntensity(on ? pulse : 0);
      });
    }
  };
}
d1MemoryGpio3d.defaultState = () => ({ b0: true, b1: false, b2: true, b3: false });

function d2UartFrame3d() {
  const root = new THREE.Group();
  const blocks = Array.from({ length: 10 }, (_v, i) => {
    const mat = makeMat(C3D.paper);
    const b = createRoundedBox(0.42, 0.9, 0.56, 0.04, mat);
    b.position.set((i - 4.5) * 0.52, 0.9, 0);
    addEdges(b);
    root.add(b);
    return { b, mat };
  });
  return {
    root,
    camera: { position: [0.3, 2.0, 6.2], target: [0, 0.85, 0] },
    controls: [
      {
        type: 'segmented',
        key: 'ch',
        label: 'Karakter',
        options: [
          { label: "'A'", value: 'A' },
          { label: "'B'", value: 'B' },
          { label: "'K'", value: 'K' },
          { label: "'5'", value: '5' }
        ]
      }
    ],
    labels: [
      { anchor: [-2.34, 1.48, 0], text: 'Start(0)', color: '#b85c38', side: 'left' },
      { anchor: [2.34, 1.48, 0], text: 'Stop(1)', color: '#2f855a', side: 'right' }
    ],
    readSummary: (st) => {
      const ch = st.ch || 'A';
      const u = encodeUartFrame(ch, 115200);
      return `'${ch}' (ASCII ${ch.charCodeAt(0)}) · 8N1 · 1 bit = ${u.bitDurationUs.toFixed(2)} µs`;
    },
    update(_dt, st, t) {
      const bits = encodeUartFrame(st.ch || 'A', 115200).frameBits;
      const scan = Math.floor((t * 3.0) % 10);
      blocks.forEach((bl, i) => {
        const bit = bits[i];
        bl.mat.color.setHex(
          i === scan ? C3D.amberSoft : i === 0 ? C3D.coralSoft : i === 9 ? C3D.sageSoft : bit ? C3D.slate : C3D.paper
        );
        bl.b.scale.y = bit ? 1.12 : 0.65;
      });
    }
  };
}
d2UartFrame3d.defaultState = () => ({ ch: 'A' });

function d2WirelessMod3d() {
  const root = new THREE.Group();
  const ant = createCylinderPart(0.05, 0.07, 1.8, 12, makeMat(C3D.metal, { metalness: 0.8 }));
  ant.position.set(-1.35, 0.95, 0);
  const waves = createWaveRings(5, C3D.slate, 1.6);
  waves.group.position.set(-1.25, 1.55, 0);
  root.add(ant, waves.group);
  return {
    root,
    camera: { position: [0.3, 1.9, 5.2], target: [-0.2, 1.0, 0] },
    controls: [
      { type: 'toggle', key: 'mod', label: 'Modülasyon', format: (on) => (on ? 'Veri modülasyonu aktif' : 'Sadece taşıyıcı') }
    ],
    labels: [
      { anchor: [-1.35, 1.95, 0], text: 'PCB anten (2.4 GHz)', color: '#2c6482', side: 'left' }
    ],
    hud: {
      title: 'Taşıyıcı + veri',
      draw(ctx, st, t, w, h) {
        drawHudAxis(ctx, w, h);
        ctx.strokeStyle = '#2c6482';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let x = 14; x < w - 12; x += 2) {
          const u = (x - 14) / (w - 26);
          const env = st.mod ? 0.55 + 0.45 * Math.sin(u * Math.PI * 3 - t * 2) : 0.85;
          const y = h / 2 - Math.sin(u * Math.PI * 22 - t * 5) * 28 * env;
          if (x === 14) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    },
    readSummary: (st) =>
      st.mod ? 'Veri taşıyıcı dalgaya bindirildi' : 'Sadece boş taşıyıcı dalga yayınlanıyor',
    update(_dt, st, t) {
      waves.update(t * (st.mod ? 1.2 : 0.8), true);
    }
  };
}
d2WirelessMod3d.defaultState = () => ({ mod: true });

function d3SystemChain3d() {
  const names = ['USB 5 V', 'Regülatör 3.3 V', 'Çip / CPU', 'GPIO Çıkışı'];
  const root = new THREE.Group();
  const nodes = names.map((_n, i) => {
    const x = (i - 1.5) * 1.32;
    const mat = makeMat(C3D.paper);
    const b = createRoundedBox(0.95, 0.72, 0.85, 0.07, mat);
    b.position.set(x, 0.85, 0);
    addEdges(b);
    root.add(b);
    return { mat };
  });
  const flow = createElectronFlow([[-2.1, 0.85, 0.55], [2.1, 0.85, 0.55]], 10, C3D.amber, 0.06);
  root.add(flow.mesh);
  return {
    root,
    camera: { position: [0.3, 2.2, 5.8], target: [0, 0.85, 0] },
    controls: [
      {
        type: 'segmented',
        key: 'path',
        label: 'Yol',
        options: [
          { label: 'Güç yolu', value: 'power' },
          { label: 'Veri yolu', value: 'data' },
          { label: 'GPIO çıkışı', value: 'gpio' }
        ]
      }
    ],
    labels: [
      { anchor: [-1.98, 1.4, 0], text: 'USB / Giriş', color: '#d97706', side: 'left' },
      { anchor: [1.98, 1.4, 0], text: 'Çıkış / LED', color: '#2f855a', side: 'right' }
    ],
    readSummary: (st) =>
      st.path === 'data'
        ? 'Veri yolu: USB → UART köprü → ESP32'
        : st.path === 'gpio'
          ? 'GPIO çıkışı: CPU → pin sürücü → LED / yük'
          : 'Güç yolu: USB 5 V → regülatör → 3.3 V çip',
    update(dt, st, t) {
      const p = st.path || 'power';
      const col = p === 'data' ? C3D.slate : p === 'gpio' ? C3D.sage : C3D.amber;
      flow.setColor(col);
      flow.update(dt, 0.45);
      const idx = Math.floor((t * 1.6) % nodes.length);
      nodes.forEach((n, i) => n.mat.color.setHex(i === idx ? C3D.amberSoft : C3D.paper));
    }
  };
}
d3SystemChain3d.defaultState = () => ({ path: 'power' });

export const ELEKTRONIK_VISUALS_3D = {
  el1_passive_cutaways: el1PassiveCutaways3d,
  el1_cap_decoupling: el1CapDecoupling3d,
  el1_ferrite_pot_fuse: el1FerritePotFuse3d,
  el1_resistor_tolerance_band: el1ResistorToleranceBand3d,
  el2_pn_junction: el2PnJunction3d,
  el2_diode_iv_zener: el2DiodeIvZener3d,
  el2_led_photons: el2LedPhotons3d,
  el3_gpio_limit: el3GpioLimit3d,
  el3_bjt_switch: el3BjtSwitch3d,
  el3_mosfet_channel: el3MosfetChannel3d,
  el3_flyback_wiring: el3FlybackWiring3d,
  el4_linear_heat: el4LinearHeat3d,
  el4_buck_switching: el4BuckSwitching3d,
  el4_linear_vs_buck: el4LinearVsBuck3d,
  el4_usb_battery_safety: el4UsbBatterySafety3d,
  el5_sensor_chain: el5SensorChain3d,
  el5_ntc_ldr_lm35_ds18b20: el5NtcLdrLm35Ds18b203d,
  el5_pir_hall_imu: el5PirHallImu3d,
  el5_esp32_adc_notes: el5Esp32AdcNotes3d,
  el5_adc_quantization: el5AdcQuantization3d,
  el5_ultrasonic_sim: el5UltrasonicSim3d,
  el5_noise_moving_avg: el5NoiseMovingAvg3d,
  el5_adc1_wiring: el5Adc1Wiring3d,
  el5_calibration_offset: el5CalibrationOffset3d,
  el6_dc_motor_inside: el6DcMotorInside3d,
  el6_common_ground_power: el6CommonGroundPower3d,
  el6_servo_step: el6ServoStep3d,
  el6_pwm_motor: el6PwmMotor3d,
  el6_hbridge_switches: el6HBridgeSwitches3d,
  d0_atom_flow: d0AtomFlow3d,
  d1_cpu_cycle: d1CpuCycle3d,
  d1_clock_wave: d1ClockWave3d,
  d1_memory_gpio: d1MemoryGpio3d,
  d2_uart_frame: d2UartFrame3d,
  d2_wireless_mod: d2WirelessMod3d,
  d3_system_chain: d3SystemChain3d
};
