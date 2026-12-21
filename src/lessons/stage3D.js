/**
 * Aloft — Dersler 3B Soyut Stüdyo Sahnesi
 *
 * Kırık beyaz (#F2F0EB) Aloft Gerçekliği içinde kavramları yalın, sakin ve
 * mimari 3B grafiklerle anlatır. Örnekleme adımlarında gizlenir; geçişlerde
 * tüm geometri ve materyaller eksiksiz dispose edilir.
 */

import * as THREE from 'three';

const PALETTE = {
  ink: 0x1e1e1c,
  slate: 0x2c6482,
  slateSoft: 0x8fb0c2,
  amber: 0xd97706,
  sage: 0x2f855a,
  coral: 0xb85c38,
  stone: 0xd8d5ce,
  paper: 0xfaf9f6,
  metal: 0xb8bec6
};

const PATH_COLORS = {
  power: PALETTE.amber,
  data: PALETTE.slate,
  gpio: PALETTE.sage
};

function makeMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.55,
    metalness: opts.metalness ?? 0.08,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: Boolean(opts.transparent),
    opacity: opts.opacity ?? 1,
    depthWrite: opts.depthWrite ?? true
  });
}

function disposeGroup(group) {
  if (!group) return;
  group.traverse((obj) => {
    if (obj.geometry?.dispose) obj.geometry.dispose();
    if (Array.isArray(obj.material)) {
      for (const m of obj.material) m?.dispose?.();
    } else if (obj.material?.dispose) {
      obj.material.dispose();
    }
  });
  while (group.children.length > 0) {
    group.remove(group.children[0]);
  }
}

export class LessonStage3D {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = '__lesson_stage_3d__';
    this.group.position.set(0, 0.25, 0);
    this.group.visible = false;
    this.scene.add(this.group);

    this._content = new THREE.Group();
    this.group.add(this._content);

    this._kind = null;
    this._params = {};
    this._time = 0;
    this._animTick = null;
    this._reducedMotion = false;
    try {
      this._reducedMotion = Boolean(
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      );
    } catch {
      this._reducedMotion = false;
    }
  }

  getKind() {
    return this._kind;
  }

  setVisible(visible) {
    this.group.visible = Boolean(visible);
  }

  isVisible() {
    return this.group.visible;
  }

  getBoundingBox() {
    this.group.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(this._content);
    if (box.isEmpty()) {
      box.setFromCenterAndSize(
        new THREE.Vector3(0, 0.45, 0),
        new THREE.Vector3(3.6, 1.8, 1.8)
      );
    }
    return box;
  }

  setScene(kind = 'quizCalm', params = {}) {
    const nextKind = kind || 'quizCalm';
    this._params = { ...params };
    if (this._kind === nextKind && this._content.children.length > 0) {
      this._rebuild(nextKind);
      return;
    }
    this._kind = nextKind;
    this._time = 0;
    this._rebuild(nextKind);
  }

  updateParams(params = {}) {
    this._params = { ...this._params, ...params };
    if (this._kind === 'signalPath' && params.kindParam) {
      this._rebuild('signalPath');
    } else if (this._kind === 'uartTiming' && params.frameBits) {
      this._rebuild('uartTiming');
    } else if (this._kind === 'memoryGpio' && Array.isArray(params.bits)) {
      this._rebuild('memoryGpio');
    }
  }

  _rebuild(kind) {
    disposeGroup(this._content);
    this._animTick = null;

    switch (kind) {
      case 'atomFlow':
        this._buildAtomFlow();
        break;
      case 'acWave':
        this._buildAcWave();
        break;
      case 'rcCharge':
        this._buildRcCharge();
        break;
      case 'inductorCoil':
        this._buildInductorCoil();
        break;
      case 'dividerNodes':
        this._buildDividerNodes();
        break;
      case 'waterOhm':
        this._buildWaterOhm();
        break;
      case 'simpleCircuit':
        this._buildSimpleCircuit();
        break;
      case 'computerKitchen':
        this._buildComputerKitchen();
        break;
      case 'squareWave':
        this._buildSquareWave();
        break;
      case 'memoryGpio':
        this._buildMemoryGpio();
        break;
      case 'voltageRegulator':
        this._buildVoltageRegulator();
        break;
      case 'uartTiming':
        this._buildUartTiming();
        break;
      case 'wirelessWave':
        this._buildWirelessWave();
        break;
      case 'signalPath':
        this._buildSignalPath();
        break;
      default:
        this._buildQuizCalm();
        break;
    }
  }

  _buildPlinth(width = 4.2, depth = 1.6) {
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(width, 0.08, depth),
      makeMat(PALETTE.paper, { roughness: 0.9, metalness: 0.02 })
    );
    base.position.y = -0.04;
    this._content.add(base);
    return base;
  }

  _buildAtomFlow() {
    this._buildPlinth(4.4, 1.8);

    // İletken boru (sol → sağ)
    const pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 3.6, 24),
      makeMat(PALETTE.slateSoft, { transparent: true, opacity: 0.28, roughness: 0.35 })
    );
    pipe.rotation.z = Math.PI / 2;
    pipe.position.y = 0.52;
    this._content.add(pipe);

    // Atom çekirdeği ve yörüngeler (üstte merkezde)
    const nucleus = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 24, 24),
      makeMat(PALETTE.amber, { roughness: 0.4 })
    );
    nucleus.position.set(0, 1.25, 0);
    this._content.add(nucleus);

    const ring1 = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.015, 10, 48),
      makeMat(PALETTE.slate, { roughness: 0.4 })
    );
    ring1.position.copy(nucleus.position);
    ring1.rotation.x = Math.PI * 0.35;
    this._content.add(ring1);

    const ring2 = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.014, 10, 48),
      makeMat(PALETTE.stone, { roughness: 0.5 })
    );
    ring2.position.copy(nucleus.position);
    ring2.rotation.y = Math.PI * 0.25;
    ring2.rotation.x = Math.PI * 0.6;
    this._content.add(ring2);

    // Akan elektron küreleri
    const electrons = [];
    for (let i = 0; i < 10; i++) {
      const e = new THREE.Mesh(
        new THREE.SphereGeometry(0.068, 16, 16),
        makeMat(PALETTE.slate, {
          emissive: PALETTE.slate,
          emissiveIntensity: 0.25,
          roughness: 0.25
        })
      );
      e.position.y = 0.52;
      this._content.add(e);
      electrons.push(e);
    }

    // Yalıtkan bloklar (dış kenarlarda)
    const insGeo = new THREE.BoxGeometry(0.32, 0.62, 0.62);
    const insMat = makeMat(PALETTE.stone, { roughness: 0.85 });
    for (const sx of [-1.92, 1.92]) {
      const blk = new THREE.Mesh(insGeo, insMat);
      blk.position.set(sx, 0.52, 0);
      this._content.add(blk);
    }

    this._animTick = (t) => {
      ring1.rotation.z = t * 0.7;
      ring2.rotation.x = Math.PI * 0.6 + t * 0.45;
      for (let i = 0; i < electrons.length; i++) {
        const u = ((t * 0.28 + i / electrons.length) % 1 + 1) % 1;
        electrons[i].position.x = -1.65 + u * 3.3;
        electrons[i].position.z = Math.sin(t * 2 + i) * 0.06;
      }
    };
  }

  _buildWaterOhm() {
    this._buildPlinth(4.4, 1.7);

    // Su deposu (gerilim)
    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 1.35, 28),
      makeMat(PALETTE.slateSoft, { transparent: true, opacity: 0.28, roughness: 0.25 })
    );
    tank.position.set(-1.35, 0.68, 0);
    this._content.add(tank);

    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(0.49, 0.49, 1.0, 24),
      makeMat(PALETTE.slate, { transparent: true, opacity: 0.68, roughness: 0.2 })
    );
    water.position.set(-1.35, 0.52, 0);
    this._content.add(water);

    // Daralma valfi (direnç)
    const valve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.85, 20),
      makeMat(PALETTE.amber, { roughness: 0.45 })
    );
    valve.rotation.z = Math.PI / 2;
    valve.position.set(0.0, 0.48, 0);
    this._content.add(valve);

    // Çıkış borusu
    const pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.19, 0.19, 2.4, 24),
      makeMat(PALETTE.stone, { transparent: true, opacity: 0.45, roughness: 0.4 })
    );
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(0.35, 0.48, 0);
    this._content.add(pipe);

    const beads = [];
    for (let i = 0; i < 8; i++) {
      const b = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 12, 12),
        makeMat(PALETTE.slate, { emissive: PALETTE.slate, emissiveIntensity: 0.22 })
      );
      b.position.y = 0.48;
      this._content.add(b);
      beads.push(b);
    }

    this._animTick = (t) => {
      const v = Math.max(1, Math.min(12, Number(this._params.voltageV ?? 5)));
      const r = Math.max(100, Math.min(2000, Number(this._params.resistanceOhm ?? 330)));
      const levelNorm = v / 12;
      water.scale.y = Math.max(0.18, levelNorm * 1.15);
      water.position.y = 0.04 + (water.scale.y * 0.5);

      const valveRadius = Math.max(0.45, 1.18 - (r / 2000) * 0.65);
      valve.scale.set(1, valveRadius, valveRadius);

      const speed = Math.max(0.12, Math.min(1.1, (v / r) * 28));
      for (let i = 0; i < beads.length; i++) {
        const u = ((t * speed + i / beads.length) % 1 + 1) % 1;
        beads[i].position.x = -0.82 + u * 2.55;
      }
    };
  }

  _buildSimpleCircuit() {
    this._buildPlinth(4.2, 2.2);

    const loopPts = [
      new THREE.Vector3(-1.45, 0.22, -0.68),
      new THREE.Vector3(1.45, 0.22, -0.68),
      new THREE.Vector3(1.45, 0.22, 0.68),
      new THREE.Vector3(-1.45, 0.22, 0.68)
    ];
    const curve = new THREE.CatmullRomCurve3(loopPts, true, 'catmullrom', 0.08);
    const wire = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 64, 0.036, 10, true),
      makeMat(PALETTE.slate, { roughness: 0.45 })
    );
    this._content.add(wire);

    // Kaynak silindiri
    const battery = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.72, 24),
      makeMat(PALETTE.ink, { roughness: 0.4, metalness: 0.3 })
    );
    battery.position.set(-1.45, 0.36, 0);
    this._content.add(battery);

    // Direnç
    const resistor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.13, 0.56, 20),
      makeMat(PALETTE.amber, { roughness: 0.55 })
    );
    resistor.rotation.z = Math.PI / 2;
    resistor.position.set(0, 0.24, -0.68);
    this._content.add(resistor);

    // LED kubbe
    const ledMat = makeMat(PALETTE.amber, {
      emissive: PALETTE.amber,
      emissiveIntensity: 0.6,
      roughness: 0.2
    });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 24), ledMat);
    led.position.set(1.45, 0.42, 0);
    this._content.add(led);

    // Anahtar kolu
    const lever = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.06, 0.09),
      makeMat(PALETTE.metal, { metalness: 0.65, roughness: 0.3 })
    );
    lever.position.set(0, 0.26, 0.68);
    this._content.add(lever);

    const beads = [];
    for (let i = 0; i < 6; i++) {
      const b = new THREE.Mesh(
        new THREE.SphereGeometry(0.052, 10, 10),
        makeMat(PALETTE.amber, { emissive: PALETTE.amber, emissiveIntensity: 0.45 })
      );
      this._content.add(b);
      beads.push(b);
    }

    this._animTick = (t) => {
      const closed = this._params.switchClosed !== false;
      const r = Math.max(50, Number(this._params.resistanceOhm ?? 330));
      const glow = closed ? Math.max(0.25, Math.min(1.5, 420 / r)) : 0.02;
      ledMat.emissiveIntensity = glow * (0.9 + 0.1 * Math.sin(t * 3));
      lever.rotation.z = closed ? 0 : 0.45;

      const speed = closed ? Math.min(0.6, 120 / r) : 0;
      for (let i = 0; i < beads.length; i++) {
        beads[i].visible = closed;
        if (closed) {
          const u = ((t * speed + i / beads.length) % 1 + 1) % 1;
          beads[i].position.copy(curve.getPointAt(u));
        }
      }
    };
  }

  _buildComputerKitchen() {
    this._buildPlinth(4.4, 1.9);

    const blocks = [
      { x: -1.45, h: 0.85, color: PALETTE.ink }, // İşlemci (Aşçı)
      { x: -0.48, h: 0.5, color: PALETTE.slate }, // RAM (Tezgah)
      { x: 0.48, h: 0.72, color: PALETTE.amber }, // Flash (Tarif defteri)
      { x: 1.45, h: 0.6, color: PALETTE.sage } // GPIO (Servis)
    ];

    const cubes = [];
    for (const def of blocks) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, def.h, 0.78),
        makeMat(def.color, { roughness: 0.42, metalness: 0.12 })
      );
      mesh.position.set(def.x, def.h / 2, 0);
      this._content.add(mesh);
      cubes.push(mesh);
    }

    const railCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.45, 1.05, 0),
      new THREE.Vector3(-0.48, 1.18, 0),
      new THREE.Vector3(0.48, 1.18, 0),
      new THREE.Vector3(1.45, 1.05, 0)
    ]);
    const rail = new THREE.Mesh(
      new THREE.TubeGeometry(railCurve, 40, 0.024, 8, false),
      makeMat(PALETTE.slateSoft, { transparent: true, opacity: 0.65 })
    );
    this._content.add(rail);

    const pulse = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 16, 16),
      makeMat(PALETTE.amber, { emissive: PALETTE.amber, emissiveIntensity: 0.55 })
    );
    this._content.add(pulse);

    this._animTick = (t) => {
      const u = (t * 0.28) % 1;
      pulse.position.copy(railCurve.getPointAt(u));
      cubes.forEach((c, idx) => {
        c.position.y = blocks[idx].h / 2 + Math.sin(t * 1.6 + idx * 1.1) * 0.03;
      });
    };
  }

  _buildSquareWave() {
    this._buildPlinth(4.4, 1.5);

    const pts = [];
    const cycles = 6;
    const width = 3.6;
    for (let i = 0; i < cycles; i++) {
      const x0 = -width / 2 + (i / cycles) * width;
      const xMid = x0 + width / (cycles * 2);
      const x1 = x0 + width / cycles;
      pts.push(new THREE.Vector3(x0, 0.26, 0));
      pts.push(new THREE.Vector3(x0, 0.96, 0));
      pts.push(new THREE.Vector3(xMid, 0.96, 0));
      pts.push(new THREE.Vector3(xMid, 0.26, 0));
      pts.push(new THREE.Vector3(x1, 0.26, 0));
    }

    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
    const lineMat = new THREE.LineBasicMaterial({ color: PALETTE.slate });
    const wave = new THREE.Line(lineGeo, lineMat);
    this._content.add(wave);

    const cursor = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 16, 16),
      makeMat(PALETTE.amber, { emissive: PALETTE.amber, emissiveIntensity: 0.45 })
    );
    this._content.add(cursor);

    this._animTick = (t) => {
      const freq = Math.max(0.5, Math.min(4, Number(this._params.frequency ?? 1.5)));
      const u = ((t * 0.22 * freq) % 1 + 1) % 1;
      const x = -width / 2 + u * width;
      const high = Math.floor(u * cycles * 2) % 2 === 0;
      cursor.position.set(x, high ? 0.96 : 0.26, 0);
    };
  }

  _buildMemoryGpio() {
    this._buildPlinth(4.0, 1.8);
    const bits = Array.isArray(this._params.bits) ? this._params.bits : [1, 0, 1, 0];

    const leds = [];
    for (let i = 0; i < 4; i++) {
      const x = -1.2 + i * 0.8;
      const on = Boolean(bits[i]);

      const cell = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.34, 0.46),
        makeMat(on ? PALETTE.slate : PALETTE.stone, { roughness: 0.45 })
      );
      cell.position.set(x, 0.2, -0.35);
      this._content.add(cell);

      const domeMat = makeMat(on ? PALETTE.sage : 0xc8c5be, {
        emissive: on ? PALETTE.sage : 0x000000,
        emissiveIntensity: on ? 0.65 : 0,
        roughness: 0.22
      });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.18, 20, 20), domeMat);
      dome.position.set(x, 0.32, 0.42);
      this._content.add(dome);
      leds.push({ domeMat, on });

      const trace = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.04, 0.56),
        makeMat(on ? PALETTE.sage : PALETTE.stone, { roughness: 0.45 })
      );
      trace.position.set(x, 0.06, 0.04);
      this._content.add(trace);
    }

    this._animTick = (t) => {
      leds.forEach((item, i) => {
        if (item.on) {
          item.domeMat.emissiveIntensity = 0.55 + Math.sin(t * 2.5 + i) * 0.12;
        }
      });
    };
  }

  _buildVoltageRegulator() {
    this._buildPlinth(4.2, 1.7);

    // 5V giriş sütunu
    const inPillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 1.25, 24),
      makeMat(PALETTE.amber, { roughness: 0.42 })
    );
    inPillar.position.set(-1.35, 0.62, 0);
    this._content.add(inPillar);

    // Regülatör gövdesi
    const regBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.58, 0.72),
      makeMat(PALETTE.ink, { roughness: 0.45, metalness: 0.2 })
    );
    regBox.position.set(0, 0.36, 0);
    this._content.add(regBox);

    // Isı halkası
    const heatHaloMat = makeMat(PALETTE.coral, {
      transparent: true,
      opacity: 0.24,
      emissive: PALETTE.coral,
      emissiveIntensity: 0.4,
      depthWrite: false
    });
    const heatHalo = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.035, 12, 40), heatHaloMat);
    heatHalo.rotation.x = Math.PI / 2;
    heatHalo.position.set(0, 0.76, 0);
    this._content.add(heatHalo);

    // 3.3V çıkış sütunu
    const outPillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.82, 24),
      makeMat(PALETTE.sage, { roughness: 0.42 })
    );
    outPillar.position.set(1.35, 0.41, 0);
    this._content.add(outPillar);

    this._animTick = (t) => {
      const vin = Math.max(4, Math.min(12, Number(this._params.vin ?? 5)));
      const dropNorm = Math.min(1, (vin - 3.3) / 8.7);
      inPillar.scale.y = 0.75 + dropNorm * 0.75;
      inPillar.position.y = 0.625 * inPillar.scale.y;
      heatHalo.scale.setScalar(0.95 + Math.sin(t * 2.2) * 0.06 + dropNorm * 0.25);
      heatHaloMat.opacity = 0.16 + dropNorm * 0.4;
    };
  }

  _buildUartTiming() {
    this._buildPlinth(4.4, 1.5);
    const frameBits =
      Array.isArray(this._params.frameBits) && this._params.frameBits.length === 10
        ? this._params.frameBits
        : [0, 1, 0, 0, 0, 0, 0, 1, 0, 1];

    const bars = [];
    for (let i = 0; i < frameBits.length; i++) {
      const high = Boolean(frameBits[i]);
      const h = high ? 0.78 : 0.22;
      const color = i === 0 ? PALETTE.coral : i === 9 ? PALETTE.sage : PALETTE.slate;
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, h, 0.32),
        makeMat(color, { roughness: 0.42 })
      );
      bar.position.set(-1.62 + i * 0.36, h / 2, 0);
      this._content.add(bar);
      bars.push(bar);
    }

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 16, 16),
      makeMat(PALETTE.amber, { emissive: PALETTE.amber, emissiveIntensity: 0.5 })
    );
    head.position.y = 1.05;
    this._content.add(head);

    this._animTick = (t) => {
      const u = (t * 0.3) % 1;
      head.position.x = -1.62 + u * 3.24;
    };
  }

  _buildWirelessWave() {
    this._buildPlinth(4.2, 1.8);

    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.065, 1.25, 18),
      makeMat(PALETTE.ink, { metalness: 0.45, roughness: 0.35 })
    );
    mast.position.set(-1.25, 0.62, 0);
    this._content.add(mast);

    const rings = [];
    for (let i = 0; i < 4; i++) {
      const mat = makeMat(PALETTE.slate, {
        transparent: true,
        opacity: 0.45,
        depthWrite: false
      });
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.018, 10, 40), mat);
      r.position.set(-1.25, 1.02, 0);
      r.rotation.y = Math.PI / 2;
      this._content.add(r);
      rings.push({ mesh: r, mat });
    }

    // Alıcı anten çubuğu
    const rxMast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.065, 1.1, 18),
      makeMat(PALETTE.slate, { metalness: 0.35, roughness: 0.4 })
    );
    rxMast.position.set(1.35, 0.55, 0);
    this._content.add(rxMast);

    this._animTick = (t) => {
      rings.forEach((ring, i) => {
        const u = ((t * 0.42 + i / rings.length) % 1 + 1) % 1;
        ring.mesh.position.x = -1.18 + u * 2.48;
        ring.mesh.scale.setScalar(0.55 + u * 1.15);
        ring.mat.opacity = Math.max(0, (1 - u) * 0.55);
      });
    };
  }

  _buildSignalPath() {
    this._buildPlinth(4.5, 1.6);
    const kind = this._params.kindParam || 'power';
    const color = PATH_COLORS[kind] ?? PALETTE.amber;

    const xs = [-1.5, -0.5, 0.5, 1.5];
    const pts = [];
    xs.forEach((x, idx) => {
      const h = 0.48 + (idx === 1 || idx === 2 ? 0.14 : 0);
      const pillar = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, h, 0.58),
        makeMat(idx === 3 ? color : PALETTE.paper, {
          roughness: 0.4,
          emissive: idx === 3 ? color : 0x000000,
          emissiveIntensity: idx === 3 ? 0.28 : 0
        })
      );
      pillar.position.set(x, h / 2, 0);
      this._content.add(pillar);
      pts.push(new THREE.Vector3(x, h + 0.18, 0));
    });

    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.35);
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 48, 0.03, 10, false),
      makeMat(color, { transparent: true, opacity: 0.72, depthWrite: false })
    );
    this._content.add(tube);

    const beads = [];
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(
        new THREE.SphereGeometry(0.075, 14, 14),
        makeMat(color, { emissive: color, emissiveIntensity: 0.55 })
      );
      this._content.add(b);
      beads.push(b);
    }

    this._animTick = (t) => {
      for (let i = 0; i < beads.length; i++) {
        const u = ((t * 0.38 + i / beads.length) % 1 + 1) % 1;
        beads[i].position.copy(curve.getPointAt(u));
      }
    };
  }

  _buildAcWave() {
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const u = i / 40;
      pts.push(new THREE.Vector3(-1.8 + u * 3.6, 0.5 + Math.sin(u * Math.PI * 4) * 0.45, 0));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const wave = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 64, 0.045, 10, false),
      makeMat(PALETTE.slate, { roughness: 0.35 })
    );
    const axis = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 3.8, 10),
      makeMat(PALETTE.stone, { roughness: 0.6 })
    );
    axis.rotation.z = Math.PI / 2;
    axis.position.y = 0.5;
    const marker = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 16, 16),
      makeMat(PALETTE.amber, { emissive: PALETTE.amber, emissiveIntensity: 0.35 })
    );
    this._content.add(axis, wave, marker);
    this._animTick = (t) => {
      const u = (t * 0.25) % 1;
      marker.position.copy(curve.getPointAt(u));
    };
  }

  _buildRcCharge() {
    const plateGeo = new THREE.BoxGeometry(0.12, 1.15, 0.95);
    const leftP = new THREE.Mesh(plateGeo, makeMat(PALETTE.slate, { roughness: 0.38 }));
    const rightP = new THREE.Mesh(plateGeo, makeMat(PALETTE.metal, { metalness: 0.45, roughness: 0.3 }));
    leftP.position.set(-0.55, 0.6, 0);
    rightP.position.set(0.55, 0.6, 0);
    const fill = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.95, 0.72),
      makeMat(PALETTE.slateSoft, { transparent: true, opacity: 0.55 })
    );
    fill.position.set(0, 0.6, 0);
    this._content.add(leftP, rightP, fill);
    this._animTick = (t) => {
      const p = 0.25 + 0.75 * (1 - Math.exp(-((t * 0.6) % 4)));
      fill.scale.y = p;
      fill.position.y = 0.12 + p * 0.48;
    };
  }

  _buildInductorCoil() {
    const rings = [];
    for (let i = 0; i < 6; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.45, 0.055, 12, 32),
        makeMat(PALETTE.amber, { roughness: 0.35, metalness: 0.25 })
      );
      ring.rotation.y = Math.PI / 2;
      ring.position.set(-0.9 + i * 0.36, 0.55, 0);
      this._content.add(ring);
      rings.push(ring);
    }
    const flux = new THREE.Mesh(
      new THREE.TorusGeometry(0.72, 0.018, 10, 48),
      makeMat(PALETTE.slate, { transparent: true, opacity: 0.45 })
    );
    flux.rotation.x = Math.PI / 2;
    flux.position.set(0, 0.55, 0);
    this._content.add(flux);
    this._animTick = (t) => {
      const s = 0.92 + Math.sin(t * 2.0) * 0.12;
      flux.scale.setScalar(s);
    };
  }

  _buildDividerNodes() {
    const heights = [1.05, 0.62, 0.34];
    const bars = [];
    heights.forEach((h, idx) => {
      const b = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, h, 0.5),
        makeMat(idx === 1 ? PALETTE.slate : PALETTE.paper, { roughness: 0.42 })
      );
      b.position.set(-1.1 + idx * 1.1, h / 2, 0);
      this._content.add(b);
      bars.push(b);
    });
    this._animTick = (t) => {
      bars[1].scale.y = 0.92 + Math.sin(t * 1.6) * 0.08;
    };
  }

  _buildQuizCalm() {
    const mat1 = makeMat(PALETTE.slate, { transparent: true, opacity: 0.42, roughness: 0.4 });
    const mat2 = makeMat(PALETTE.stone, { transparent: true, opacity: 0.58, roughness: 0.5 });

    const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.018, 12, 64), mat1);
    r1.rotation.x = Math.PI / 2;
    r1.position.y = 0.45;
    this._content.add(r1);

    const r2 = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.014, 12, 64), mat2);
    r2.rotation.x = Math.PI / 2;
    r2.position.y = 0.32;
    this._content.add(r2);

    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 24, 24),
      makeMat(PALETTE.slateSoft, { roughness: 0.35 })
    );
    core.position.y = 0.45;
    this._content.add(core);

    this._animTick = (t) => {
      r1.scale.setScalar(0.96 + Math.sin(t * 1.1) * 0.04);
      r2.scale.setScalar(1.0 + Math.cos(t * 0.8) * 0.03);
      core.position.y = 0.45 + Math.sin(t * 1.4) * 0.05;
    };
  }

  update(dt) {
    if (!this.group.visible || this._reducedMotion || !this._animTick) return;
    this._time += Math.min(dt, 0.05);
    this._animTick(this._time);
  }

  dispose() {
    disposeGroup(this._content);
    this.scene.remove(this.group);
  }
}
