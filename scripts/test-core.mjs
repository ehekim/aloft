/**
 * Aloft — Çekirdek Otomatik Testler
 *
 * 1) parts.json şeması: benzersiz id, geçerli çocuk ağacı, dolu Türkçe ad + açıklama
 * 2) ExplodeController durum makinesi: COLLAPSED -> EXPLODING -> EXPLODED -> COLLAPSING -> COLLAPSED + alt seviye
 * 3) localStorage anahtar taşıma (anatome.* -> aloft.*)
 * 4) FpsQualityMonitor adaptif histerezisi
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { ExplodeController, ExplodeState } from '../src/explode.js';
import {
  STORAGE_KEY,
  LEGACY_STORAGE_KEY,
  loadSoundConfig,
  resetSoundConfig
} from '../src/audio/soundConfig.js';
import { FpsQualityMonitor, QUALITY_CONFIG } from '../src/quality.js';

// 1) parts.json şema doğrulaması
const partsData = JSON.parse(fs.readFileSync('./src/data/parts.json', 'utf8'));
const seenIds = new Set();
let nodeCount = 0;

function validateNode(node, pathLabel) {
  assert.ok(node && typeof node === 'object', `Geçersiz düğüm: ${pathLabel}`);
  assert.ok(typeof node.id === 'string' && node.id.trim().length > 0, `Eksik id: ${pathLabel}`);
  assert.equal(seenIds.has(node.id), false, `Yinelenen id: ${node.id}`);
  seenIds.add(node.id);

  assert.ok(typeof node.ad === 'string' && node.ad.trim().length > 0, `Eksik ad: ${node.id}`);
  assert.ok(
    typeof node.aciklama === 'string' && node.aciklama.trim().length >= 10,
    `Eksik/kısa açıklama: ${node.id}`
  );
  assert.ok(Array.isArray(node.cocuklar), `cocuklar dizi olmalı: ${node.id}`);

  nodeCount += 1;
  for (const child of node.cocuklar) {
    validateNode(child, `${node.id}.${child?.id || '?'}`);
  }
}

validateNode(partsData, 'root');
assert.ok(nodeCount >= 18, 'Beklenen ESP32 parça sayısı >= 18');

// 2) ExplodeController durum makinesi
const partNodes = new Map();
for (const id of seenIds) {
  const g = new THREE.Group();
  g.name = id;
  partNodes.set(id, g);
}
const ctrl = new ExplodeController(partsData, partNodes);
assert.equal(ctrl.getCurrentState(), ExplodeState.COLLAPSED);

ctrl.explode();
assert.equal(ctrl.getCurrentState(), ExplodeState.EXPLODING);
for (let i = 0; i < 40; i++) ctrl.update(0.05);
assert.equal(ctrl.getCurrentState(), ExplodeState.EXPLODED);

ctrl.collapse();
assert.equal(ctrl.getCurrentState(), ExplodeState.COLLAPSING);
for (let i = 0; i < 40; i++) ctrl.update(0.05);
assert.equal(ctrl.getCurrentState(), ExplodeState.COLLAPSED);

// Alt seviye giriş/çıkış
assert.equal(ctrl.enterSubLevel('main_module'), true);
assert.equal(ctrl.getCurrentLevelId(), 'main_module');
assert.equal(ctrl.getCurrentState(), ExplodeState.EXPLODING);
assert.equal(ctrl.exitSubLevel(), true);
assert.equal(ctrl.getCurrentLevelId(), partsData.id);

// 3) localStorage taşıma (try/catch + eski anahtar temizleme)
const store = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  }
});
store.set(LEGACY_STORAGE_KEY, JSON.stringify({ musicGain: 0.37 }));
const loadedCfg = loadSoundConfig();
assert.equal(loadedCfg.musicGain, 0.37);
assert.equal(store.has(STORAGE_KEY), true);
assert.equal(store.has(LEGACY_STORAGE_KEY), false);
resetSoundConfig();

// 4) FpsQualityMonitor histerezisi
const qm = new FpsQualityMonitor({
  ...QUALITY_CONFIG,
  startupCooldownSec: 0,
  downgradeWindowSec: 1.0,
  upgradeStableSec: 10.0
});
const pump = (fps, sec) => {
  const n = Math.round(fps * sec);
  for (let i = 0; i < n; i++) qm.tick(1 / fps);
};
pump(35, 1.1);
assert.equal(qm.tierIndex, 1, 'Düşük FPS ilk kademe düşürmeli');
pump(49, 12.0);
assert.equal(qm.tierIndex, 1, 'Histerezis bandında değişmemeli');
pump(60, 10.5);
assert.equal(qm.tierIndex, 0, '10 sn stabil >=53 FPS tek kademe çıkmalı');

console.log('CORE_TESTS_PASSED', {
  partsValidated: nodeCount,
  explodeStates: Object.values(ExplodeState),
  migrationVerified: true,
  hysteresisVerified: true
});
