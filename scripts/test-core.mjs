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
  PART_MATERIAL_MAP,
  PART_SIZE_PITCH,
  MATERIAL_PROFILES,
  EFFECT_META,
  DEFAULT_SOUND_CONFIG,
  loadSoundConfig,
  resetSoundConfig
} from '../src/audio/soundConfig.js';
import { FpsQualityMonitor, QUALITY_CONFIG } from '../src/quality.js';
import { ENV_CONFIG, parseEnvVariant } from '../src/config/appConfig.js';
import {
  TUNE_DEFAULTS,
  parseTuneParams,
  buildTuneUrl
} from '../src/config/tuneConfig.js';
import { computeVRLabelMetrics } from '../src/labels.js';
import { HoverStabilizer } from '../src/hover/hoverStabilizer.js';
import { EnvironmentManager } from '../src/environment.js';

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

// 1b) parts.json metin temizliği ve sağ pin güç pini kontrolü
const emojiRe = /\p{Extended_Pictographic}/u;
const checkPartText = (n) => {
  const txt = `${n.ad} ${n.aciklama} ${n.katman1 || ''} ${n.katman2 || ''} ${n.katman3 || ''} ${n.dusun || ''}`;
  assert.equal(/!/.test(txt), false, `Parçada ünlem yasak: ${n.id}`);
  assert.equal(emojiRe.test(txt), false, `Parçada emoji yasak: ${n.id}`);
  if (n.id === 'pin_header_right') {
    const deep = `${n.aciklama} ${n.katman3 || ''}`;
    assert.ok(deep.includes('3V3') && deep.includes('GND'), 'Sağ pin header 3V3 ve GND içermeli');
  }
  for (const c of n.cocuklar || []) checkPartText(c);
};
checkPartText(partsData);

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

// 5) Ortam varyantları, toz yarıya indirme ve XR modu
assert.equal(parseEnvVariant(''), 'b');
assert.equal(parseEnvVariant('?env=a'), 'a');
assert.equal(parseEnvVariant('?env=c'), 'c');
assert.equal(parseEnvVariant('?env=invalid'), 'b');

const envScene = new THREE.Scene();
const envCam = new THREE.PerspectiveCamera();
const envMgr = new EnvironmentManager(envScene, envCam, { variant: 'b' });
assert.equal(envMgr.getVariant(), 'b');
assert.equal(envMgr._dustPoints.visible, true);
assert.equal(envMgr._ringsMesh.visible, false);
assert.equal(envMgr.getActiveDustCount(), ENV_CONFIG.dustCountFull);
envMgr.setLowQuality(true);
assert.equal(envMgr.getActiveDustCount(), ENV_CONFIG.dustCountLow);
envMgr.setVariant('a');
assert.equal(envMgr._dustPoints.visible, false);
assert.equal(envMgr._ringsMesh.visible, false);
envMgr.setVariant('c');
assert.equal(envMgr._dustPoints.visible, true);
assert.equal(envMgr._ringsMesh.visible, true);
assert.ok(envMgr._ringsMat.uniforms.uMaxOpacity.value <= 0.06);
envMgr.setXRMode(true);
assert.equal(envMgr._dustMat.uniforms.uMaxDist.value, ENV_CONFIG.dustXrMaxM);
envMgr.dispose();

// 6) Ses profilleri ve ölü kod temizliği doğrulaması
for (const id of ['pwr_led', 'gpio2_led', 'passive_smd']) {
  assert.ok(PART_MATERIAL_MAP[id], `PART_MATERIAL_MAP eksik: ${id}`);
  assert.ok(
    MATERIAL_PROFILES[PART_MATERIAL_MAP[id]],
    `MATERIAL_PROFILES tanımsız: ${id} -> ${PART_MATERIAL_MAP[id]}`
  );
  assert.ok(
    Number.isFinite(PART_SIZE_PITCH[id]) && PART_SIZE_PITCH[id] > 0,
    `PART_SIZE_PITCH geçersiz: ${id}`
  );
}
assert.equal(PART_MATERIAL_MAP.pwr_led, 'led');
assert.equal(PART_MATERIAL_MAP.gpio2_led, 'led');
assert.equal(PART_MATERIAL_MAP.passive_smd, 'plastik');

for (const id of seenIds) {
  assert.ok(PART_MATERIAL_MAP[id], `PART_MATERIAL_MAP eksik parça: ${id}`);
  assert.ok(
    MATERIAL_PROFILES[PART_MATERIAL_MAP[id]],
    `MATERIAL_PROFILES eksik profil: ${id} -> ${PART_MATERIAL_MAP[id]}`
  );
  assert.ok(
    Number.isFinite(PART_SIZE_PITCH[id]) && PART_SIZE_PITCH[id] > 0,
    `PART_SIZE_PITCH geçersiz parça: ${id}`
  );
}

assert.equal('handFound' in EFFECT_META, false, 'handFound EFFECT_META içinde olmamalı');
assert.equal('handLost' in EFFECT_META, false, 'handLost EFFECT_META içinde olmamalı');
assert.equal(
  'handFound' in DEFAULT_SOUND_CONFIG.effects,
  false,
  'handFound effects içinde olmamalı'
);
assert.equal(
  'handLost' in DEFAULT_SOUND_CONFIG.effects,
  false,
  'handLost effects içinde olmamalı'
);
assert.equal('handModeAutoOptimize' in QUALITY_CONFIG, false, 'handModeAutoOptimize kaldırılmalı');
assert.equal(typeof qm.setHandMode, 'undefined', 'setHandMode kaldırılmalı');

// 7) Okul ayar modu (?tune=1) parametre ayrıştırma, varsayılanlar ve yardımcı testleri
const defTune = parseTuneParams('');
assert.equal(defTune.tuneEnabled, false);
assert.equal(defTune.hasAnyOverride, false);
assert.deepEqual(defTune.ignored, []);
assert.equal(defTune.values.ray, 'target');
assert.equal(defTune.values.pinch, 'native');
assert.equal(defTune.values.pinchClose, 1.5);
assert.equal(defTune.values.pinchOpen, 3.0);
assert.equal(defTune.values.foveation, 1.0);
assert.equal(defTune.values.scale, 0.85);
assert.equal(defTune.values.label, 1.0);
assert.equal(defTune.values.hover, 1.0);
assert.equal(defTune.values.cooldown, 0);
assert.equal(defTune.values.hz, null);
assert.equal(defTune.values.ray, TUNE_DEFAULTS.ray);

const validTune = parseTuneParams(
  '?tune=1&ray=tip&pinch=metric&pinchClose=1.2&pinchOpen=2.6&foveation=0.5&scale=0.7&label=1.25&hover=1.5&cooldown=300&hz=90'
);
assert.equal(validTune.tuneEnabled, true);
assert.equal(validTune.hasAnyOverride, true);
assert.deepEqual(validTune.ignored, []);
assert.equal(validTune.values.ray, 'tip');
assert.equal(validTune.values.pinch, 'metric');
assert.equal(validTune.values.pinchClose, 1.2);
assert.equal(validTune.values.pinchOpen, 2.6);
assert.equal(validTune.values.foveation, 0.5);
assert.equal(validTune.values.scale, 0.7);
assert.equal(validTune.values.label, 1.25);
assert.equal(validTune.values.hover, 1.5);
assert.equal(validTune.values.cooldown, 300);
assert.equal(validTune.values.hz, 90);

const badTune = parseTuneParams(
  '?ray=laser&pinch=foo&pinchClose=-1&pinchOpen=99&foveation=2&scale=0.2&label=3&hover=0.5&cooldown=-50&hz=60'
);
assert.equal(badTune.hasAnyOverride, false);
assert.equal(badTune.ignored.length, 10);
assert.equal(badTune.values.ray, TUNE_DEFAULTS.ray);
assert.equal(badTune.values.pinch, TUNE_DEFAULTS.pinch);
assert.equal(badTune.values.pinchClose, TUNE_DEFAULTS.pinchClose);
assert.equal(badTune.values.pinchOpen, TUNE_DEFAULTS.pinchOpen);
assert.equal(badTune.values.foveation, TUNE_DEFAULTS.foveation);
assert.equal(badTune.values.scale, TUNE_DEFAULTS.scale);
assert.equal(badTune.values.label, TUNE_DEFAULTS.label);
assert.equal(badTune.values.hover, TUNE_DEFAULTS.hover);
assert.equal(badTune.values.cooldown, TUNE_DEFAULTS.cooldown);
assert.equal(badTune.values.hz, null);

// Histerezis çakışması (pinchOpen > pinchClose)
const hystBoth = parseTuneParams('?pinchClose=3.5&pinchOpen=2.0');
assert.equal(hystBoth.values.pinchClose, 1.5);
assert.equal(hystBoth.values.pinchOpen, 3.0);
const hystClose = parseTuneParams('?pinchClose=3.2');
assert.equal(hystClose.values.pinchClose, 1.5);
const hystOpen = parseTuneParams('?pinchOpen=1.2');
assert.equal(hystOpen.values.pinchOpen, 3.0);

// buildTuneUrl kısa round-trip testi
const builtDefUrl = new URL(buildTuneUrl(TUNE_DEFAULTS, 'https://ehekim.github.io/aloft/#hash'));
assert.equal(builtDefUrl.search, '?tune=1');
assert.equal(builtDefUrl.hash, '');
const roundTripUrl = buildTuneUrl(validTune.values, 'https://ehekim.github.io/aloft/');
const roundTrip = parseTuneParams(new URL(roundTripUrl).search);
assert.deepEqual(roundTrip.values, validTune.values);

// Label ölçek ve Hover açı çarpanı varsayılanı korumalı
const lm1 = computeVRLabelMetrics(0.7, 1.0);
const lm125 = computeVRLabelMetrics(0.7, 1.25);
assert.ok(Math.abs(lm125.cardWidthM / lm1.cardWidthM - 1.25) < 1e-6);
const hsTest = new HoverStabilizer();
assert.equal(hsTest.setXRMinAngleMultiplier(1.0), 2.5);
assert.equal(hsTest.setXRMinAngleMultiplier(1.5), 3.75);

console.log('CORE_TESTS_PASSED', {
  partsValidated: nodeCount,
  explodeStates: Object.values(ExplodeState),
  migrationVerified: true,
  hysteresisVerified: true,
  envVariantsVerified: true,
  soundProfilesVerified: true,
  deadCodeRemoved: true,
  tuneConfigVerified: true
});
