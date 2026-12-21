/**
 * Aloft — Ortak Prosedürel 3B Model Yardımcıları (src/devices/shared/primitives.js)
 *
 * Kırık beyaz stüdyo estetiğine uygun, hafif üçgen bütçeli, tekrarlayan parçalarda
 * `InstancedMesh` kullanan ve tam dispose edilebilen malzeme/geometri fabrikaları.
 */

import * as THREE from 'three';

/**
 * Stüdyo PBR malzeme paleti (cihaz başına oluşturulur ve disposeObject3D ile temizlenir).
 */
export function createStudioMaterials() {
  return {
    shellLight: new THREE.MeshStandardMaterial({ color: 0xdedad2, roughness: 0.48, metalness: 0.04 }),
    shellDark: new THREE.MeshStandardMaterial({ color: 0x2c3036, roughness: 0.52, metalness: 0.08 }),
    shellAccent: new THREE.MeshStandardMaterial({ color: 0x2c6482, roughness: 0.44, metalness: 0.1 }),
    chassis: new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.62, metalness: 0.15 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.92, metalness: 0.02 }),
    rim: new THREE.MeshStandardMaterial({ color: 0xc8ccd2, roughness: 0.34, metalness: 0.55 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xb4bcc4, roughness: 0.3, metalness: 0.8 }),
    copper: new THREE.MeshStandardMaterial({ color: 0xb87333, roughness: 0.34, metalness: 0.78 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.28, metalness: 0.85 }),
    icDark: new THREE.MeshStandardMaterial({ color: 0x1f2226, roughness: 0.45, metalness: 0.12 }),
    pcbGreen: new THREE.MeshStandardMaterial({ color: 0x1f5a44, roughness: 0.52, metalness: 0.08 }),
    pcbDark: new THREE.MeshStandardMaterial({ color: 0x22272c, roughness: 0.5, metalness: 0.1 }),
    pcbBlue: new THREE.MeshStandardMaterial({ color: 0x214c70, roughness: 0.48, metalness: 0.1 }),
    batteryCell: new THREE.MeshStandardMaterial({ color: 0xc97a16, roughness: 0.38, metalness: 0.28 }),
    batteryHolder: new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.68, metalness: 0.05 }),
    ledGreen: new THREE.MeshStandardMaterial({
      color: 0x34a853,
      emissive: 0x22883e,
      emissiveIntensity: 0.35,
      roughness: 0.25
    }),
    ledAmber: new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: 0xb45309,
      emissiveIntensity: 0.3,
      roughness: 0.25
    }),
    heatsink: new THREE.MeshStandardMaterial({ color: 0x8f98a2, roughness: 0.32, metalness: 0.82 })
  };
}

/**
 * Yuvarlatılmış dikdörtgen prizma (ExtrudeGeometry, hafif segment).
 */
export function createRoundedBox(w, h, d, radius = 0.08, mat) {
  const r = Math.min(radius, w * 0.4, d * 0.4);
  const hw = w / 2;
  const hd = d / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: h,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: Math.min(0.025, h * 0.16),
    bevelThickness: Math.min(0.025, h * 0.16)
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -h / 2, 0);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function createCylinderPart(radiusTop, radiusBottom, height, radialSegments, mat) {
  const geo = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radialSegments);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Jant + lastik + `InstancedMesh` dişli blokları olan tekerlek grubu.
 */
export function createWheel(radius = 0.56, width = 0.34, mats, { treadCount = 14 } = {}) {
  const group = new THREE.Group();
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 24);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, mats.rubber);
  tire.castShadow = true;
  tire.receiveShadow = true;
  group.add(tire);

  const rimGeo = new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width + 0.03, 18);
  rimGeo.rotateZ(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, mats.rim);
  group.add(rim);

  const hubGeo = new THREE.CylinderGeometry(radius * 0.18, radius * 0.18, width + 0.08, 12);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, mats.shellAccent);
  group.add(hub);

  // Tekrarlayan jant kolları (InstancedMesh)
  const spokeGeo = new THREE.BoxGeometry(width + 0.05, radius * 0.5, radius * 0.09);
  const spokes = new THREE.InstancedMesh(spokeGeo, mats.shellDark, 5);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    dummy.position.set(0, Math.sin(a) * radius * 0.28, Math.cos(a) * radius * 0.28);
    dummy.rotation.set(-a, 0, 0);
    dummy.updateMatrix();
    spokes.setMatrixAt(i, dummy.matrix);
  }
  spokes.instanceMatrix.needsUpdate = true;
  group.add(spokes);

  // Tekrarlayan lastik dişleri (InstancedMesh)
  const lugGeo = new THREE.BoxGeometry(width * 0.92, 0.05, 0.09);
  const lugs = new THREE.InstancedMesh(lugGeo, mats.rubber, treadCount);
  for (let i = 0; i < treadCount; i++) {
    const a = (i / treadCount) * Math.PI * 2;
    dummy.position.set(0, Math.sin(a) * (radius + 0.015), Math.cos(a) * (radius + 0.015));
    dummy.rotation.set(-a + Math.PI / 2, 0, 0);
    dummy.updateMatrix();
    lugs.setMatrixAt(i, dummy.matrix);
  }
  lugs.instanceMatrix.needsUpdate = true;
  group.add(lugs);

  return group;
}

export function createGearbox(w = 0.56, h = 0.4, d = 0.65, mats) {
  const g = new THREE.Group();
  const housing = createRoundedBox(w, h, d, 0.05, mats.shellAccent);
  g.add(housing);
  const shaftGeo = new THREE.CylinderGeometry(0.06, 0.06, w + 0.28, 12);
  shaftGeo.rotateZ(Math.PI / 2);
  const shaft = new THREE.Mesh(shaftGeo, mats.metal);
  g.add(shaft);
  return g;
}

export function createParametricPcb(w, h, d, { baseColor = '#1f5a44', label = 'ALOFT', subLabel = 'TEMSILI' } = {}) {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.5, metalness: 0.08 });
  const board = createRoundedBox(w, h, d, Math.min(0.06, w * 0.08), baseMat);
  g.add(board);

  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext?.('2d');
    if (ctx) {
      ctx.fillStyle = baseColor;
      ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo(28, 40 + i * 32);
        ctx.lineTo(100 + i * 16, 40 + i * 32);
        ctx.lineTo(100 + i * 16, 180);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(245,244,240,0.88)';
      ctx.font = 'bold 28px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, 128, 118);
      ctx.font = '18px sans-serif';
      ctx.fillStyle = 'rgba(245,244,240,0.65)';
      ctx.fillText(subLabel, 128, 148);
      ctx.strokeStyle = '#d4af37';
      ctx.lineWidth = 6;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(28 + i * 48, 232, 7, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const silkGeo = new THREE.PlaneGeometry(w * 0.94, d * 0.94);
    silkGeo.rotateX(-Math.PI / 2);
    const silkMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.52, metalness: 0.05 });
    const silk = new THREE.Mesh(silkGeo, silkMat);
    silk.position.y = h / 2 + 0.028;
    g.add(silk);
  }
  return g;
}

export function createIcPackage(w = 0.42, h = 0.1, d = 0.42, mats, { pinsPerSide = 4 } = {}) {
  const g = new THREE.Group();
  const body = createRoundedBox(w, h, d, 0.02, mats.icDark);
  g.add(body);

  const pinGeo = new THREE.BoxGeometry(0.03, 0.03, 0.09);
  const totalPins = pinsPerSide * 2;
  const pins = new THREE.InstancedMesh(pinGeo, mats.metal, totalPins);
  const dummy = new THREE.Object3D();
  let idx = 0;
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < pinsPerSide; i++) {
      const frac = pinsPerSide === 1 ? 0 : i / (pinsPerSide - 1) - 0.5;
      dummy.position.set(frac * w * 0.72, -h * 0.25, side * (d / 2 + 0.03));
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      pins.setMatrixAt(idx++, dummy.matrix);
    }
  }
  pins.instanceMatrix.needsUpdate = true;
  g.add(pins);
  return g;
}

export function createAntennaWire(height = 1.15, mats) {
  const g = new THREE.Group();
  const rod = createCylinderPart(0.028, 0.036, height, 10, mats.metal);
  rod.position.y = height / 2;
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), mats.shellAccent);
  tip.position.y = height;
  g.add(rod, tip);
  return g;
}

export function createCableTube(points, radius = 0.032, mat, segments = 20) {
  const vectors = points.map((p) => (p instanceof THREE.Vector3 ? p : new THREE.Vector3(p[0], p[1], p[2])));
  const curve = new THREE.CatmullRomCurve3(vectors);
  const geo = new THREE.TubeGeometry(curve, segments, radius, 8, false);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}

export function createBatteryPack(cellCount = 2, mats) {
  const holderW = 0.58 * cellCount + 0.16;
  const holder = createRoundedBox(holderW, 0.36, 1.38, 0.06, mats.batteryHolder);

  const cellsGroup = new THREE.Group();
  const cellGeo = new THREE.CylinderGeometry(0.22, 0.22, 1.18, 16);
  cellGeo.rotateX(Math.PI / 2);
  const cells = new THREE.InstancedMesh(cellGeo, mats.batteryCell, cellCount);
  const capGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.06, 10);
  capGeo.rotateX(Math.PI / 2);
  const caps = new THREE.InstancedMesh(capGeo, mats.metal, cellCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < cellCount; i++) {
    const x = (i - (cellCount - 1) / 2) * 0.52;
    dummy.position.set(x, 0.04, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    cells.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, 0.04, -0.61);
    dummy.updateMatrix();
    caps.setMatrixAt(i, dummy.matrix);
  }
  cells.instanceMatrix.needsUpdate = true;
  caps.instanceMatrix.needsUpdate = true;
  cellsGroup.add(cells, caps);

  return { holder, cellsGroup };
}

export function createTactButton(mats) {
  const g = new THREE.Group();
  const base = createRoundedBox(0.28, 0.1, 0.28, 0.03, mats.shellDark);
  const cap = createCylinderPart(0.09, 0.09, 0.12, 14, mats.shellAccent);
  cap.position.y = 0.1;
  g.add(base, cap);
  return g;
}

export function createSlideSwitch(mats) {
  const g = new THREE.Group();
  const body = createRoundedBox(0.36, 0.14, 0.2, 0.03, mats.metal);
  const slider = createRoundedBox(0.14, 0.16, 0.14, 0.02, mats.shellDark);
  slider.position.set(0.06, 0.1, 0);
  g.add(body, slider);
  return g;
}

export function createLedPart(colorMat, mats) {
  const g = new THREE.Group();
  const base = createCylinderPart(0.08, 0.085, 0.06, 12, mats.metal);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), colorMat);
  dome.position.y = 0.06;
  g.add(base, dome);
  return g;
}

export function createJoystickSubParts(mats) {
  const gimbal = createRoundedBox(0.72, 0.34, 0.72, 0.06, mats.shellDark);
  const potX = createCylinderPart(0.16, 0.16, 0.24, 14, mats.shellAccent);
  potX.rotation.z = Math.PI / 2;
  const potY = createCylinderPart(0.16, 0.16, 0.24, 14, mats.shellAccent);
  potY.rotation.x = Math.PI / 2;
  const spring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 8, 18), mats.metal);
  spring.rotation.x = Math.PI / 2;

  const stick = new THREE.Group();
  const shaft = createCylinderPart(0.06, 0.07, 0.56, 12, mats.metal);
  shaft.position.y = 0.28;
  const cap = createCylinderPart(0.34, 0.26, 0.16, 20, mats.rubber);
  cap.position.y = 0.58;
  stick.add(shaft, cap);

  return { gimbal, potX, potY, spring, stick };
}

/**
 * Bir Object3D altındaki tüm geometri, materyal ve dokuları serbest bırakır.
 */
export function disposeObject3D(root) {
  if (!root) return;
  const geos = new Set();
  const mats = new Set();
  const texs = new Set();

  root.traverse((obj) => {
    if (obj.geometry) geos.add(obj.geometry);
    if (obj.material) {
      const list = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of list) {
        if (!m) continue;
        mats.add(m);
        for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) {
          if (m[key] && typeof m[key].dispose === 'function') texs.add(m[key]);
        }
      }
    }
  });

  for (const t of texs) t.dispose();
  for (const m of mats) m.dispose?.();
  for (const g of geos) g.dispose?.();
}

/**
 * Üçgen (InstancedMesh dahil) ve mesh sayısını bütçe doğrulaması için hesaplar.
 */
export function countSceneStats(root) {
  let triangles = 0;
  let meshes = 0;
  if (!root) return { triangles: 0, meshes: 0 };

  root.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    meshes += 1;
    const geo = obj.geometry;
    const baseTris = geo.index
      ? geo.index.count / 3
      : (geo.attributes?.position?.count || 0) / 3;
    const count = obj.isInstancedMesh ? obj.count : 1;
    triangles += baseTris * count;
  });

  return { triangles: Math.round(triangles), meshes };
}
