/**
 * Aloft — ESP32 Patlatma Regresyon Snapshot Betiği
 *
 * Taşımadan önce ve sonra tüm seviyelerdeki hedef konum ve dönüşleri
 * 1e-6 toleransla karşılaştırmak için JSON olarak kaydeder.
 */

import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { ExplodeController } from '../src/explode.js';

const partsData = JSON.parse(fs.readFileSync('./src/data/parts.json', 'utf8'));

function buildDummyNodes(node, map) {
  const g = new THREE.Group();
  g.name = node.id;
  map.set(node.id, g);
  for (const child of node.cocuklar || []) {
    const cg = buildDummyNodes(child, map);
    g.add(cg);
  }
  return g;
}

const partNodes = new Map();
buildDummyNodes(partsData, partNodes);

// Rastgele olmayan deterministik başlangıç ofsetleri (gerçek model hiyerarşisini simüle eder)
let idx = 1;
for (const [id, node] of partNodes.entries()) {
  if (id === partsData.id) continue;
  node.position.set(Number((idx * 0.11).toFixed(3)), Number((idx * 0.03).toFixed(3)), Number(((idx % 5) * -0.09).toFixed(3)));
  node.rotation.set(0, Number(((idx % 3) * 0.05).toFixed(3)), 0);
  idx += 1;
}

const ctrl = new ExplodeController(partsData, partNodes);
const snapshot = {};

const captureLevel = (levelId, mode) => {
  const out = {};
  for (const [id, node] of partNodes.entries()) {
    out[id] = {
      pos: [Number(node.position.x.toFixed(7)), Number(node.position.y.toFixed(7)), Number(node.position.z.toFixed(7))],
      rot: [Number(node.rotation.x.toFixed(7)), Number(node.rotation.y.toFixed(7)), Number(node.rotation.z.toFixed(7))]
    };
  }
  snapshot[`${levelId}:${mode}`] = out;
};

const levelIds = ['esp32_devkit', 'main_module', 'usb_port', 'status_led'];
for (const lid of levelIds) {
  captureLevel(lid, 'collapsed');
  ctrl.explode(lid);
  for (let i = 0; i < 60; i++) ctrl.update(0.05);
  // Hedef konumları bob etkisi olmadan doğrudan rest + dir*distance ile de kaydet
  const lvl = ctrl.levels.get(lid);
  const targets = {};
  for (const item of lvl.items) {
    const tPos = item.restPosition.clone().addScaledVector(item.dir, item.distance);
    targets[item.id] = {
      pos: [Number(tPos.x.toFixed(7)), Number(tPos.y.toFixed(7)), Number(tPos.z.toFixed(7))],
      rot: [Number(item.restRotation.x.toFixed(7)), Number(item.restRotation.y.toFixed(7)), Number(item.restRotation.z.toFixed(7))],
      distance: item.distance,
      collapseOrder: item.collapseOrder
    };
  }
  snapshot[`${lid}:targets`] = targets;
  ctrl.collapse(lid);
  for (let i = 0; i < 60; i++) ctrl.update(0.05);
}

const outPath = path.resolve('./scripts/fixtures/esp32-explode-snapshot.json');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(snapshot, null, 2) + '\n', 'utf8');
console.log('ESP32_SNAPSHOT_SAVED', outPath, Object.keys(snapshot).length, 'entries');
