/**
 * Aloft — 3B Ders Bileşen ve Fiziksel Gösterim Kütüphanesi (src/lessons/visuals3d/components3d.js)
 *
 * `src/devices/shared/primitives.js` fabrikalarını yeniden kullanarak kırık beyaz
 * stüdyo estetiğinde, kenar çizgili, hafif üçgen bütçeli gerçek elektronik bileşen
 * modelleri ve fiziksel akım/alan/ısı/dalga animasyon yardımcıları sağlar.
 */

import * as THREE from 'three';
import {
  createStudioMaterials,
  createRoundedBox,
  createCylinderPart,
  createCableTube,
  createIcPackage,
  createLedPart
} from '../../devices/shared/primitives.js';

export { createStudioMaterials, createRoundedBox, createCylinderPart, createCableTube, createIcPackage, createLedPart };

export const C3D = {
  bg: 0xf2f0eb,
  paper: 0xfaf9f6,
  ink: 0x222220,
  edge: 0x3b3d3a,
  slate: 0x2c6482,
  slateSoft: 0x8fb0c2,
  amber: 0xd97706,
  amberSoft: 0xf3d4a3,
  sage: 0x2f855a,
  sageSoft: 0xb7dec8,
  coral: 0xb85c38,
  coralSoft: 0xebc5b6,
  copper: 0xb87333,
  ceramic: 0xe3d6b8,
  metal: 0xb8bec6,
  dark: 0x2a2d32
};

export function addEdges(mesh, color = C3D.edge, opacity = 0.28, thresholdAngle = 24) {
  if (!mesh?.geometry) return null;
  const eg = new THREE.EdgesGeometry(mesh.geometry, thresholdAngle);
  const em = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity
  });
  const lines = new THREE.LineSegments(eg, em);
  lines.userData.isEdge = true;
  mesh.add(lines);
  return lines;
}

export function makeMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.5,
    metalness: opts.metalness ?? 0.08,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    transparent: Boolean(opts.transparent),
    opacity: opts.opacity ?? 1,
    depthWrite: opts.depthWrite ?? true,
    side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide
  });
}

export function createWireCurve(points, radius = 0.036, color = C3D.dark) {
  const mesh = createCableTube(points, radius, makeMat(color, { roughness: 0.45 }), 24);
  mesh.castShadow = false;
  return mesh;
}

export function createElectronFlow(points, count = 12, color = C3D.amber, radius = 0.055) {
  const vectors = points.map((p) => (p instanceof THREE.Vector3 ? p : new THREE.Vector3(p[0], p[1], p[2])));
  const curve = new THREE.CatmullRomCurve3(vectors);
  const geo = new THREE.SphereGeometry(radius, 10, 10);
  const mat = new THREE.MeshBasicMaterial({ color });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const dummy = new THREE.Object3D();
  const pt = new THREE.Vector3();
  let phase = 0;

  const place = (visible = true) => {
    mesh.visible = visible;
    if (!visible) return;
    for (let i = 0; i < count; i++) {
      let u = (phase + i / count) % 1;
      if (u < 0) u += 1;
      curve.getPointAt(u, pt);
      dummy.position.copy(pt);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  place(true);

  return {
    mesh,
    curve,
    setColor(hex) {
      mat.color.setHex(hex);
    },
    update(dt, speed = 0.35, visible = true) {
      if (!visible) {
        mesh.visible = false;
        return;
      }
      phase = (phase + dt * speed) % 1;
      if (phase < 0) phase += 1;
      place(true);
    }
  };
}

export function createFlowArrow(color = C3D.amber, scale = 1) {
  const g = new THREE.Group();
  const shaft = createCylinderPart(0.025 * scale, 0.025 * scale, 0.34 * scale, 8, makeMat(color));
  shaft.rotation.z = -Math.PI / 2;
  const head = new THREE.Mesh(
    new THREE.ConeGeometry(0.075 * scale, 0.16 * scale, 10),
    makeMat(color)
  );
  head.rotation.z = -Math.PI / 2;
  head.position.x = 0.22 * scale;
  g.add(shaft, head);
  return g;
}

export function createFieldRings(count = 4, radius = 0.65, color = C3D.slate) {
  const g = new THREE.Group();
  const rings = [];
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.45,
      depthWrite: false
    });
    const m = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.02, 8, 32), mat);
    g.add(m);
    rings.push({ mesh: m, mat, baseIdx: i });
  }
  return {
    group: g,
    update(t, strength = 1, axis = 'y') {
      const clamped = Math.max(0, Math.min(1.5, strength));
      g.visible = clamped > 0.03;
      for (const r of rings) {
        const phase = ((t * 0.45 + r.baseIdx / count) % 1);
        const s = 0.65 + phase * 0.72 * Math.max(0.5, clamped);
        r.mesh.scale.setScalar(s);
        r.mat.opacity = Math.max(0, (1 - phase) * 0.58 * Math.min(1, clamped));
        if (axis === 'x') r.mesh.rotation.set(0, Math.PI / 2, 0);
        else if (axis === 'z') r.mesh.rotation.set(0, 0, 0);
        else r.mesh.rotation.set(Math.PI / 2, 0, 0);
      }
    }
  };
}

export function createFieldArrows(count = 5, color = C3D.slate, length = 0.55) {
  const g = new THREE.Group();
  const arrows = [];
  for (let i = 0; i < count; i++) {
    const a = createFlowArrow(color, 0.72);
    a.position.z = (i - (count - 1) / 2) * 0.28;
    a.scale.set(length / 0.55, 0.85, 0.85);
    g.add(a);
    arrows.push(a);
  }
  return {
    group: g,
    setStrength(s) {
      g.visible = Math.abs(s) > 0.04;
      const dir = s >= 0 ? 0 : Math.PI;
      g.rotation.y = dir;
      const sc = 0.45 + Math.min(1, Math.abs(s)) * 0.7;
      for (const a of arrows) a.scale.set(sc, 0.82, 0.82);
    }
  };
}

let cachedGlowTex = null;
function getGlowTexture() {
  if (cachedGlowTex) return cachedGlowTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.42, 'rgba(255, 255, 255, 0.45)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  cachedGlowTex = new THREE.CanvasTexture(c);
  return cachedGlowTex;
}

export function createHeatGlowSprite(color = C3D.coral, size = 1.6) {
  const mat = new THREE.SpriteMaterial({
    map: getGlowTexture(),
    color,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(size, size, 1);
  return {
    sprite,
    setIntensity(v, baseSize = size) {
      const k = Math.max(0, Math.min(1, v));
      mat.opacity = k * 0.62;
      const s = baseSize * (0.75 + k * 0.5);
      sprite.scale.set(s, s, 1);
    },
    setColor(hex) {
      mat.color.setHex(hex);
    }
  };
}

export function createWaveRings(count = 4, color = C3D.slate, maxRadius = 2.1) {
  const g = new THREE.Group();
  const list = [];
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.21, 28), mat);
    ring.rotation.y = Math.PI / 2;
    g.add(ring);
    list.push({ ring, mat, idx: i });
  }
  return {
    group: g,
    update(t, active = true) {
      g.visible = active;
      if (!active) return;
      for (const r of list) {
        const p = (t * 0.55 + r.idx / count) % 1;
        const s = 0.7 + p * maxRadius * 3.2;
        r.ring.scale.setScalar(s);
        r.mat.opacity = (1 - p) * 0.55;
      }
    }
  };
}

export function createAtomLattice({ cols = 4, rows = 2, layers = 2 } = {}) {
  const g = new THREE.Group();
  const total = cols * rows * layers;
  const nGeo = new THREE.SphereGeometry(0.11, 10, 10);
  const nMat = makeMat(C3D.amber, { roughness: 0.42 });
  const nuclei = new THREE.InstancedMesh(nGeo, nMat, total);
  const dummy = new THREE.Object3D();
  const centers = [];
  let idx = 0;
  for (let x = 0; x < cols; x++) {
    for (let y = 0; y < rows; y++) {
      for (let z = 0; z < layers; z++) {
        const px = (x - (cols - 1) / 2) * 0.78;
        const py = (y - (rows - 1) / 2) * 0.68 + 0.72;
        const pz = (z - (layers - 1) / 2) * 0.68;
        dummy.position.set(px, py, pz);
        dummy.updateMatrix();
        nuclei.setMatrixAt(idx++, dummy.matrix);
        centers.push([px, py, pz]);
      }
    }
  }
  nuclei.instanceMatrix.needsUpdate = true;
  g.add(nuclei);

  const eGeo = new THREE.SphereGeometry(0.055, 8, 8);
  const eMat = new THREE.MeshBasicMaterial({ color: C3D.slate });
  const electrons = new THREE.InstancedMesh(eGeo, eMat, total);
  g.add(electrons);

  return {
    group: g,
    update(t, drift = 1, conductive = true) {
      for (let i = 0; i < total; i++) {
        const [cx, cy, cz] = centers[i];
        if (conductive) {
          const x = ((cx + 1.55 + t * drift * 0.9 + i * 0.13) % 3.1) - 1.55;
          dummy.position.set(x, cy + Math.sin(t * 2.4 + i) * 0.08, cz + Math.cos(t * 2 + i) * 0.07);
        } else {
          dummy.position.set(
            cx + Math.cos(t * 1.9 + i) * 0.19,
            cy + Math.sin(t * 1.9 + i) * 0.17,
            cz + Math.sin(t * 1.4 + i) * 0.06
          );
        }
        dummy.updateMatrix();
        electrons.setMatrixAt(i, dummy.matrix);
      }
      electrons.instanceMatrix.needsUpdate = true;
      eMat.color.setHex(conductive ? C3D.slate : C3D.coral);
    }
  };
}

export function createResistor3D({
  bands = [0x8b4513, 0x111111, 0xcc2222, 0xd4af37],
  length = 1.6,
  radius = 0.28,
  cutaway = false
} = {}) {
  const g = new THREE.Group();
  const leadGeo = new THREE.CylinderGeometry(0.036, 0.036, length + 1.25, 10);
  leadGeo.rotateZ(Math.PI / 2);
  const lead = new THREE.Mesh(leadGeo, makeMat(C3D.metal, { metalness: 0.78, roughness: 0.28 }));
  g.add(lead);

  const bodyMat = makeMat(C3D.ceramic, {
    roughness: 0.48,
    transparent: cutaway,
    opacity: cutaway ? 0.34 : 1,
    depthWrite: !cutaway
  });
  const bodyGeo = new THREE.CylinderGeometry(radius, radius, length, 22);
  bodyGeo.rotateZ(Math.PI / 2);
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  addEdges(body, C3D.edge, cutaway ? 0.38 : 0.2, 32);
  g.add(body);

  // Uç başlıklar
  const capGeo = new THREE.CylinderGeometry(radius * 1.12, radius * 1.06, length * 0.18, 20);
  capGeo.rotateZ(Math.PI / 2);
  const capL = new THREE.Mesh(capGeo, bodyMat);
  capL.position.x = -length * 0.44;
  const capR = new THREE.Mesh(capGeo, bodyMat);
  capR.position.x = length * 0.44;
  g.add(capL, capR);

  // Renk bantları
  const bandMeshes = [];
  if (!cutaway) {
    const xs = [-0.42, -0.18, 0.06, 0.42];
    for (let i = 0; i < 4; i++) {
      const bm = makeMat(bands[i] ?? 0x888888, { roughness: 0.35 });
      const bg = new THREE.CylinderGeometry(radius * 1.03, radius * 1.03, 0.12, 20);
      bg.rotateZ(Math.PI / 2);
      const b = new THREE.Mesh(bg, bm);
      b.position.x = xs[i] * length * 0.68;
      g.add(b);
      bandMeshes.push(b);
    }
  } else {
    // Kesit içi karbon/film helis iz
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const u = i / 40;
      const ang = u * Math.PI * 10;
      pts.push(new THREE.Vector3((u - 0.5) * length * 0.78, Math.sin(ang) * radius * 0.52, Math.cos(ang) * radius * 0.52));
    }
    g.add(createWireCurve(pts, 0.03, C3D.dark));
  }

  return { group: g, body, bodyMat, bandMeshes };
}

export function createCapacitor3D({ kind = 'plates' } = {}) {
  const g = new THREE.Group();
  if (kind === 'ceramic') {
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 0.18, 22),
      makeMat(0xd99b43, { roughness: 0.4 })
    );
    disc.rotation.x = Math.PI / 2;
    addEdges(disc);
    g.add(disc);
    const l1 = createCylinderPart(0.03, 0.03, 0.7, 8, makeMat(C3D.metal, { metalness: 0.8 }));
    l1.position.set(-0.2, -0.68, 0);
    const l2 = l1.clone();
    l2.position.x = 0.2;
    g.add(l1, l2);
    return { group: g };
  }
  if (kind === 'electrolytic') {
    const can = createCylinderPart(0.42, 0.42, 1.15, 22, makeMat(C3D.slate, { roughness: 0.36, metalness: 0.25 }));
    addEdges(can, C3D.edge, 0.22, 34);
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 1.12, 0.06),
      makeMat(C3D.paper)
    );
    stripe.position.set(0.32, 0, 0.26);
    const topVent = createCylinderPart(0.36, 0.36, 0.04, 18, makeMat(C3D.metal, { metalness: 0.75 }));
    topVent.position.y = 0.58;
    const l1 = createCylinderPart(0.032, 0.032, 0.55, 8, makeMat(C3D.metal, { metalness: 0.8 }));
    l1.position.set(-0.16, -0.84, 0);
    const l2 = createCylinderPart(0.032, 0.032, 0.42, 8, makeMat(C3D.metal, { metalness: 0.8 }));
    l2.position.set(0.16, -0.78, 0);
    g.add(can, stripe, topVent, l1, l2);
    return { group: g, can };
  }
  // Karşılıklı plakalar + dielektrik kesit
  const plateL = createRoundedBox(0.12, 1.28, 1.18, 0.02, makeMat(C3D.slate, { metalness: 0.4, roughness: 0.32 }));
  plateL.position.x = -0.46;
  addEdges(plateL);
  const plateR = createRoundedBox(0.12, 1.28, 1.18, 0.02, makeMat(C3D.amber, { metalness: 0.4, roughness: 0.32 }));
  plateR.position.x = 0.46;
  addEdges(plateR);
  const dielectric = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 1.16, 1.06),
    makeMat(0xdce6ee, { transparent: true, opacity: 0.28, depthWrite: false })
  );
  addEdges(dielectric, C3D.slate, 0.2);
  g.add(plateL, plateR, dielectric);
  return { group: g, plateL, plateR, dielectric };
}

export function createInductor3D({ turns = 7, radius = 0.42, length = 2.0, core = true } = {}) {
  const g = new THREE.Group();
  const pts = [];
  const segs = turns * 16;
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const a = u * turns * Math.PI * 2;
    pts.push(new THREE.Vector3((u - 0.5) * length, Math.sin(a) * radius, Math.cos(a) * radius));
  }
  const coil = createWireCurve(pts, 0.055, C3D.copper);
  g.add(coil);
  let coreMesh = null;
  if (core) {
    coreMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.55, radius * 0.55, length * 0.96, 18),
      makeMat(0x525860, { roughness: 0.42, metalness: 0.65 })
    );
    coreMesh.rotation.z = Math.PI / 2;
    addEdges(coreMesh, C3D.edge, 0.25, 34);
    g.add(coreMesh);
  }
  return { group: g, coil, coreMesh };
}

export function createDiode3D({ kind = 'rectifier', color = C3D.sage } = {}) {
  const g = new THREE.Group();
  if (kind === 'led') {
    const domeMat = makeMat(color, { emissive: color, emissiveIntensity: 0.35, roughness: 0.22, transparent: true, opacity: 0.88 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 14), domeMat);
    dome.position.y = 0.32;
    const cyl = createCylinderPart(0.32, 0.32, 0.44, 18, domeMat);
    cyl.position.y = 0.1;
    const rim = createCylinderPart(0.38, 0.38, 0.08, 18, domeMat);
    rim.position.y = -0.1;
    const l1 = createCylinderPart(0.03, 0.03, 0.52, 8, makeMat(C3D.metal, { metalness: 0.8 }));
    l1.position.set(-0.12, -0.38, 0);
    const l2 = createCylinderPart(0.03, 0.03, 0.42, 8, makeMat(C3D.metal, { metalness: 0.8 }));
    l2.position.set(0.12, -0.33, 0);
    const glow = createHeatGlowSprite(color, 1.5);
    glow.sprite.position.y = 0.28;
    g.add(dome, cyl, rim, l1, l2, glow.sprite);
    return { group: g, domeMat, glow };
  }
  if (kind === 'pn') {
    const pMat = makeMat(C3D.coralSoft, { roughness: 0.45 });
    const nMat = makeMat(C3D.slateSoft, { roughness: 0.45 });
    const pBlock = createRoundedBox(1.15, 0.72, 0.9, 0.05, pMat);
    pBlock.position.x = -0.68;
    addEdges(pBlock);
    const nBlock = createRoundedBox(1.15, 0.72, 0.9, 0.05, nMat);
    nBlock.position.x = 0.68;
    addEdges(nBlock);
    const dep = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.76, 0.94),
      makeMat(0xfaf9f6, { transparent: true, opacity: 0.65 })
    );
    addEdges(dep, C3D.amber, 0.45);
    g.add(pBlock, nBlock, dep);
    return { group: g, depletion: dep, pBlock, nBlock };
  }
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 1.1, 18),
    makeMat(kind === 'zener' ? C3D.amber : C3D.dark, { roughness: 0.4 })
  );
  body.rotation.z = Math.PI / 2;
  addEdges(body, C3D.edge, 0.28, 30);
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(0.25, 0.25, 0.16, 18),
    makeMat(kind === 'zener' ? C3D.dark : C3D.metal)
  );
  band.rotation.z = Math.PI / 2;
  band.position.x = 0.34;
  const lead = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, 2.1, 8),
    makeMat(C3D.metal, { metalness: 0.8 })
  );
  lead.rotation.z = Math.PI / 2;
  g.add(body, band, lead);
  return { group: g, body };
}

export function createTransistor3D({ kind = 'to92' } = {}) {
  const g = new THREE.Group();
  if (kind === 'mosfet_cutaway') {
    const sub = createRoundedBox(2.8, 0.56, 1.4, 0.06, makeMat(0xdfe6ec, { roughness: 0.6 }));
    sub.position.y = 0.28;
    addEdges(sub);
    const src = createRoundedBox(0.68, 0.36, 1.32, 0.04, makeMat(C3D.slate, { roughness: 0.4 }));
    src.position.set(-0.92, 0.64, 0);
    addEdges(src);
    const drn = createRoundedBox(0.68, 0.36, 1.32, 0.04, makeMat(C3D.slate, { roughness: 0.4 }));
    drn.position.set(0.92, 0.64, 0);
    addEdges(drn);
    const oxide = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.12, 1.24),
      makeMat(0xf5f3ee, { transparent: true, opacity: 0.72 })
    );
    oxide.position.y = 0.66;
    addEdges(oxide, C3D.muted || C3D.edge, 0.3);
    const gate = createRoundedBox(1.12, 0.18, 1.18, 0.03, makeMat(C3D.amber, { metalness: 0.35, roughness: 0.34 }));
    gate.position.y = 0.84;
    addEdges(gate);
    const channelMat = makeMat(C3D.sage, { emissive: C3D.sage, emissiveIntensity: 0.3, transparent: true, opacity: 0.1 });
    const channel = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.16, 1.16), channelMat);
    channel.position.y = 0.5;
    g.add(sub, src, drn, oxide, gate, channel);
    return { group: g, channel, channelMat, gate };
  }
  const head = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 0.62, 18, 1, false, 0, Math.PI * 1.45),
    makeMat(C3D.dark, { roughness: 0.44, doubleSide: true })
  );
  head.position.y = 0.78;
  addEdges(head, C3D.edge, 0.3, 30);
  const face = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.62, 0.1), makeMat(C3D.dark));
  face.position.set(0, 0.78, 0.12);
  const pinGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.56, 8);
  const pinMat = makeMat(C3D.metal, { metalness: 0.82, roughness: 0.25 });
  const p1 = new THREE.Mesh(pinGeo, pinMat);
  p1.position.set(-0.22, 0.28, 0);
  const p2 = new THREE.Mesh(pinGeo, pinMat);
  p2.position.set(0, 0.28, 0);
  const p3 = new THREE.Mesh(pinGeo, pinMat);
  p3.position.set(0.22, 0.28, 0);
  g.add(head, face, p1, p2, p3);
  return { group: g, head };
}

export function createRegulator3D() {
  const g = new THREE.Group();
  const pcb = createRoundedBox(2.6, 0.14, 1.8, 0.06, makeMat(0x235943, { roughness: 0.56 }));
  pcb.position.y = 0.07;
  addEdges(pcb);
  const bodyMat = makeMat(C3D.dark, { emissive: C3D.coral, emissiveIntensity: 0, roughness: 0.42 });
  const body = createRoundedBox(1.1, 0.34, 0.72, 0.04, bodyMat);
  body.position.y = 0.32;
  addEdges(body);
  const tab = createRoundedBox(0.56, 0.08, 0.36, 0.02, makeMat(C3D.metal, { metalness: 0.82, roughness: 0.25 }));
  tab.position.set(0, 0.2, -0.46);
  const pinGeo = new THREE.BoxGeometry(0.14, 0.06, 0.34);
  const pinMat = makeMat(C3D.metal, { metalness: 0.8 });
  for (const x of [-0.34, 0, 0.34]) {
    const pin = new THREE.Mesh(pinGeo, pinMat);
    pin.position.set(x, 0.18, 0.46);
    g.add(pin);
  }
  const glow = createHeatGlowSprite(C3D.coral, 2.2);
  glow.sprite.position.set(0, 0.75, 0);
  g.add(pcb, body, tab, glow.sprite);
  return { group: g, bodyMat, glow };
}

export function createDcMotorCutaway3D() {
  const g = new THREE.Group();
  // Yarım kesit dış gövde
  const shell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.86, 0.86, 1.5, 22, 1, true, Math.PI * 0.15, Math.PI * 1.1),
    makeMat(C3D.metal, { metalness: 0.55, roughness: 0.38, doubleSide: true })
  );
  shell.rotation.z = Math.PI / 2;
  shell.position.y = 0.96;
  addEdges(shell, C3D.edge, 0.25, 32);

  // N ve S sabit mıknatıslar
  const magN = createRoundedBox(1.15, 0.82, 0.26, 0.04, makeMat(C3D.coral, { roughness: 0.45 }));
  magN.position.set(0, 0.96, -0.58);
  addEdges(magN);
  const magS = createRoundedBox(1.15, 0.82, 0.26, 0.04, makeMat(C3D.slate, { roughness: 0.45 }));
  magS.position.set(0, 0.96, 0.58);
  addEdges(magS);

  // Dönen rotor + bakır sargı + mil
  const rotor = new THREE.Group();
  rotor.position.y = 0.96;
  const shaft = createCylinderPart(0.08, 0.08, 2.35, 14, makeMat(C3D.metal, { metalness: 0.85 }));
  shaft.rotation.z = Math.PI / 2;
  const arm = createRoundedBox(0.92, 0.52, 0.22, 0.05, makeMat(C3D.amber, { roughness: 0.35, metalness: 0.45 }));
  const coilBand = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.06, 8, 20),
    makeMat(C3D.copper, { metalness: 0.72, roughness: 0.32 })
  );
  coilBand.rotation.y = Math.PI / 2;
  rotor.add(shaft, arm, coilBand);

  g.add(shell, magN, magS, rotor);
  return { group: g, rotor };
}

export function createHBridge3D() {
  const g = new THREE.Group();
  const motor = createDcMotorCutaway3D();
  motor.group.scale.setScalar(0.62);
  motor.group.position.set(0, 0.34, 0);
  g.add(motor.group);

  const swGeo = new THREE.BoxGeometry(0.42, 0.42, 0.28);
  const positions = {
    s1: [-1.45, 1.38, 0],
    s2: [1.45, 1.38, 0],
    s3: [-1.45, 0.42, 0],
    s4: [1.45, 0.42, 0]
  };
  const switches = {};
  for (const [key, [x, y, z]] of Object.entries(positions)) {
    const mat = makeMat(C3D.paper, { roughness: 0.4 });
    const mesh = new THREE.Mesh(swGeo, mat);
    mesh.position.set(x, y, z);
    addEdges(mesh, C3D.edge, 0.4);
    g.add(mesh);
    switches[key] = { mesh, mat };
  }
  g.add(
    createWireCurve([[-1.45, 1.85, 0], [1.45, 1.85, 0]], 0.032, C3D.amber),
    createWireCurve([[-1.45, 0.04, 0], [1.45, 0.04, 0]], 0.032, C3D.dark),
    createWireCurve([[-1.45, 1.38, 0], [-1.45, 0.42, 0]], 0.03, C3D.dark),
    createWireCurve([[1.45, 1.38, 0], [1.45, 0.42, 0]], 0.03, C3D.dark),
    createWireCurve([[-1.45, 0.9, 0], [-0.55, 0.9, 0]], 0.035, C3D.slate),
    createWireCurve([[0.55, 0.9, 0], [1.45, 0.9, 0]], 0.035, C3D.slate)
  );
  return { group: g, switches, rotor: motor.rotor };
}

export function createSensor3D(kind = 'ntc') {
  const g = new THREE.Group();
  if (kind === 'hcsr04') {
    const pcb = createRoundedBox(1.8, 0.72, 0.14, 0.06, makeMat(0x214c70));
    pcb.position.y = 0.76;
    addEdges(pcb);
    const tx = createCylinderPart(0.28, 0.28, 0.36, 20, makeMat(C3D.metal, { metalness: 0.75 }));
    tx.rotation.x = Math.PI / 2;
    tx.position.set(-0.48, 0.76, 0.24);
    addEdges(tx, C3D.edge, 0.25, 34);
    const rx = tx.clone();
    rx.position.x = 0.48;
    g.add(pcb, tx, rx);
    return { group: g };
  }
  if (kind === 'pir') {
    const pcb = createRoundedBox(1.2, 0.14, 1.2, 0.05, makeMat(0x235943));
    pcb.position.y = 0.12;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.46, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      makeMat(0xf5f4f0, { roughness: 0.65, transparent: true, opacity: 0.85 })
    );
    dome.position.y = 0.18;
    addEdges(dome, C3D.edge, 0.16, 30);
    g.add(pcb, dome);
    return { group: g, dome };
  }
  if (kind === 'ldr') {
    const disc = createCylinderPart(0.44, 0.44, 0.16, 20, makeMat(0xd6a674, { roughness: 0.45 }));
    disc.position.y = 0.65;
    addEdges(disc);
    const zig = createWireCurve(
      [[-0.26, 0.74, -0.14], [0.26, 0.74, -0.14], [0.26, 0.74, 0], [-0.26, 0.74, 0], [-0.26, 0.74, 0.14], [0.26, 0.74, 0.14]],
      0.025,
      C3D.coral
    );
    g.add(disc, zig);
    return { group: g };
  }
  if (kind === 'imu') {
    const pcb = createRoundedBox(1.4, 0.14, 1.1, 0.05, makeMat(0x214c70));
    pcb.position.y = 0.14;
    addEdges(pcb);
    const frame = createRoundedBox(0.95, 0.4, 0.72, 0.04, makeMat(C3D.paper, { transparent: true, opacity: 0.4, depthWrite: false }));
    frame.position.y = 0.42;
    addEdges(frame, C3D.slate, 0.4);
    const mass = createRoundedBox(0.32, 0.2, 0.28, 0.03, makeMat(C3D.amber));
    mass.position.y = 0.42;
    g.add(pcb, frame, mass);
    return { group: g, mass };
  }
  if (kind === 'hall' || kind === 'lm35' || kind === 'ds18b20') {
    const tx = createTransistor3D({ kind: 'to92' });
    g.add(tx.group);
    return { group: g };
  }
  // NTC boncuk
  const bead = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 16, 14),
    makeMat(C3D.coral, { roughness: 0.35 })
  );
  bead.position.y = 0.85;
  addEdges(bead, C3D.edge, 0.15, 35);
  const l1 = createCylinderPart(0.025, 0.025, 0.65, 8, makeMat(C3D.metal, { metalness: 0.8 }));
  l1.position.set(-0.1, 0.4, 0);
  const l2 = l1.clone();
  l2.position.x = 0.1;
  g.add(bead, l1, l2);
  return { group: g, bead };
}

export function createBattery3D(label = '9V') {
  const g = new THREE.Group();
  const body = createRoundedBox(0.86, 1.35, 0.56, 0.06, makeMat(C3D.amber, { roughness: 0.38 }));
  body.position.y = 0.68;
  addEdges(body);
  const cap = createRoundedBox(0.86, 0.26, 0.56, 0.04, makeMat(C3D.dark));
  cap.position.y = 1.38;
  const plus = createCylinderPart(0.11, 0.11, 0.14, 14, makeMat(C3D.metal, { metalness: 0.82 }));
  plus.position.set(-0.2, 1.56, 0);
  const minus = createCylinderPart(0.13, 0.13, 0.14, 14, makeMat(C3D.metal, { metalness: 0.82 }));
  minus.position.set(0.2, 1.56, 0);
  g.add(body, cap, plus, minus);

  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#d97706';
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 42px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, 64, 72);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.68, 0.68),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    plane.position.set(0, 0.72, 0.3);
    g.add(plane);
  }
  return { group: g };
}

export function createMultimeter3D() {
  const g = new THREE.Group();
  const body = createRoundedBox(1.38, 2.05, 0.42, 0.1, makeMat(0xe6b422, { roughness: 0.42 }));
  body.position.y = 1.05;
  addEdges(body);

  const lcdCanvas = document.createElement('canvas');
  lcdCanvas.width = 256;
  lcdCanvas.height = 128;
  const lcdTex = new THREE.CanvasTexture(lcdCanvas);
  lcdTex.colorSpace = THREE.SRGBColorSpace;
  const lcd = new THREE.Mesh(
    new THREE.PlaneGeometry(1.02, 0.52),
    new THREE.MeshBasicMaterial({ map: lcdTex })
  );
  lcd.position.set(0, 1.62, 0.23);

  const dial = createCylinderPart(0.38, 0.38, 0.12, 20, makeMat(C3D.dark));
  dial.rotation.x = Math.PI / 2;
  dial.position.set(0, 0.86, 0.24);
  const knob = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.64, 0.08), makeMat(C3D.paper));
  knob.position.set(0, 0.86, 0.3);
  g.add(body, lcd, dial, knob);

  const updateLcd = (text, sub = '', warn = false) => {
    const ctx = lcdCanvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = warn ? '#f9dcd3' : '#d8e3da';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = warn ? '#b85c38' : '#2c6482';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 120);
    ctx.fillStyle = warn ? '#8c2f15' : '#1e1e1c';
    ctx.font = 'bold 40px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(text, 128, 68);
    if (sub) {
      ctx.font = '20px sans-serif';
      ctx.fillText(sub, 128, 102);
    }
    lcdTex.needsUpdate = true;
  };
  updateLcd('5.0 V');
  return { group: g, knob, updateLcd };
}

export function createServo3D() {
  const g = new THREE.Group();
  const body = createRoundedBox(1.4, 1.1, 0.68, 0.06, makeMat(C3D.slate, { roughness: 0.42 }));
  body.position.y = 0.56;
  addEdges(body);
  const hornPivot = new THREE.Group();
  hornPivot.position.set(0.32, 1.14, 0);
  const hub = createCylinderPart(0.18, 0.18, 0.16, 16, makeMat(C3D.paper));
  const arm = createRoundedBox(0.95, 0.1, 0.24, 0.04, makeMat(C3D.amber));
  arm.position.set(0.38, 0.08, 0);
  addEdges(arm);
  hornPivot.add(hub, arm);
  g.add(body, hornPivot);
  return { group: g, hornPivot };
}

export function createStepper3D() {
  const g = new THREE.Group();
  const body = createRoundedBox(1.18, 1.18, 1.0, 0.05, makeMat(C3D.dark));
  body.position.y = 0.6;
  addEdges(body);
  const shaft = createCylinderPart(0.09, 0.09, 0.85, 14, makeMat(C3D.metal, { metalness: 0.85 }));
  shaft.position.set(0, 1.38, 0);
  const pointer = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.14), makeMat(C3D.amber));
  pointer.position.set(0.28, 1.72, 0);
  const rotor = new THREE.Group();
  rotor.add(shaft, pointer);
  g.add(body, rotor);
  return { group: g, rotor };
}

export function createBarMeter3D(color = C3D.slate, maxH = 1.8) {
  const g = new THREE.Group();
  const base = createRoundedBox(0.56, 0.08, 0.56, 0.04, makeMat(C3D.paper));
  const barMat = makeMat(color, { roughness: 0.36 });
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1, 0.42), barMat);
  bar.position.y = 0.5;
  addEdges(bar);
  g.add(base, bar);
  return {
    group: g,
    setLevel(frac) {
      const f = Math.max(0.06, Math.min(1.2, frac));
      bar.scale.y = f * maxH;
      bar.position.y = 0.04 + (f * maxH) / 2;
    },
    setColor(hex) {
      barMat.color.setHex(hex);
    }
  };
}
