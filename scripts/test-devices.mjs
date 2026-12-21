/**
 * Aloft — Cihaz Sistemi Birim ve Regresyon Testleri (scripts/test-devices.mjs)
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { ExplodeController } from '../src/explode.js';
import { HoverStabilizer } from '../src/hover/hoverStabilizer.js';
import { MATERIAL_PROFILES } from '../src/audio/soundConfig.js';
import { DEVICE_CATALOG, parseDeviceParam } from '../src/devices/deviceRegistry.js';
import { countSceneStats, disposeObject3D } from '../src/devices/shared/primitives.js';
import {
  mixDifferentialDrive,
  evaluateRobotObstacle,
  evaluateRadioLink
} from '../src/devices/howItWorks/scenarioMath.js';
import { HOW_IT_WORKS_DATA } from '../src/devices/howItWorks/tourData.js';
import { CALC_TEMPLATES } from '../src/lessons/calc/generators.js';

const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/u;

function flattenParts(node, out = []) {
  out.push(node);
  for (const child of node.cocuklar || []) {
    flattenParts(child, out);
  }
  return out;
}

function buildDummyNodes(node, map) {
  const g = new THREE.Group();
  g.name = node.id;
  map.set(node.id, g);
  for (const child of node.cocuklar || []) {
    g.add(buildDummyNodes(child, map));
  }
  return g;
}

function readJson(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function assertCalmText(str, ctx) {
  assert.equal(str.includes('!'), false, `Ünlem yasak (${ctx}): ${str}`);
  assert.equal(EMOJI_RE.test(str), false, `Emoji yasak (${ctx}): ${str}`);
}

async function run() {
  // 1. parseDeviceParam doğrulaması
  for (const d of DEVICE_CATALOG) {
    assert.equal(parseDeviceParam(`?device=${d.id}`), d.id, `Geçerli ?device=${d.id}`);
  }
  assert.equal(parseDeviceParam('?device=bilinmeyen'), 'esp32');
  assert.equal(parseDeviceParam('?device=../../etc'), 'esp32');
  assert.equal(parseDeviceParam(''), 'esp32');

  // 2. ESP32 patlatma regresyon snapshot kontrolü (tolerans 1e-6)
  const espParts = readJson('./src/devices/esp32/parts.json');
  const espExplode = readJson('./src/devices/esp32/explode.json');
  const espSnap = readJson('./scripts/fixtures/esp32-explode-snapshot.json');
  const espNodes = new Map();
  buildDummyNodes(espParts, espNodes);
  let idx = 1;
  for (const [id, node] of espNodes.entries()) {
    if (id === espParts.id) continue;
    node.position.set(
      Number((idx * 0.11).toFixed(3)),
      Number((idx * 0.03).toFixed(3)),
      Number(((idx % 5) * -0.09).toFixed(3))
    );
    node.rotation.set(0, Number(((idx % 3) * 0.05).toFixed(3)), 0);
    idx++;
  }
  const espCtrl = new ExplodeController(espParts, espNodes, { explodePresets: espExplode });
  let maxDiff = 0;
  for (const lid of ['esp32_devkit', 'main_module', 'usb_port', 'status_led']) {
    const col = espSnap[`${lid}:collapsed`];
    for (const [id, v] of Object.entries(col)) {
      const p = espNodes.get(id).position;
      maxDiff = Math.max(
        maxDiff,
        Math.abs(p.x - v.pos[0]),
        Math.abs(p.y - v.pos[1]),
        Math.abs(p.z - v.pos[2])
      );
    }
    const lvl = espCtrl.levels.get(lid);
    const tgt = espSnap[`${lid}:targets`];
    for (const item of lvl.items) {
      const tPos = item.restPosition.clone().addScaledVector(item.dir, item.distance);
      const v = tgt[item.id];
      maxDiff = Math.max(
        maxDiff,
        Math.abs(tPos.x - v.pos[0]),
        Math.abs(tPos.y - v.pos[1]),
        Math.abs(tPos.z - v.pos[2]),
        Math.abs(item.distance - v.distance),
        Math.abs(item.collapseOrder - v.collapseOrder)
      );
    }
  }
  assert.ok(maxDiff <= 1e-6, `ESP32 snapshot sapması yüksek: ${maxDiff}`);

  // 3. Ders ID kümesi (tracks.json)
  const tracksData = readJson('./src/lessons/tracks.json');
  const validLessonIds = new Set();
  for (const track of tracksData.yollar || []) {
    for (const l of track.dersler || []) validLessonIds.add(l.id);
    for (const m of track.moduller || []) {
      if (m.id) validLessonIds.add(m.id);
      for (const l of m.dersler || []) validLessonIds.add(l.id);
    }
  }
  const validDeviceIds = new Set(DEVICE_CATALOG.map((d) => d.id));
  const validCalcIds = new Set(CALC_TEMPLATES);

  // 4. Tüm 5 cihaz şeması, dil kuralları, bütçe, state machine, hover & dispose
  const statsReport = {};
  const deviceIds = ['esp32', 'rc-car', 'rc-remote', 'car-remote', 'robot'];
  for (const devId of deviceIds) {
    const dir = `./src/devices/${devId}`;
    const device = readJson(`${dir}/device.json`);
    const parts = readJson(`${dir}/parts.json`);
    const explode = readJson(`${dir}/explode.json`);
    const map = readJson(`${dir}/partLessonMap.json`);
    const paths = readJson(`${dir}/signalPaths.json`);

    assert.equal(device.id, devId);
    assert.equal(parts.id, device.rootId);
    assertCalmText(device.ad, `${devId}.device.ad`);
    assertCalmText(device.aciklama, `${devId}.device.aciklama`);

    const allParts = flattenParts(parts);
    const idSet = new Set(allParts.map((p) => p.id));
    for (const p of allParts) {
      assertCalmText(p.ad, `${devId}.${p.id}.ad`);
      assertCalmText(p.aciklama, `${devId}.${p.id}.aciklama`);
      if (p.id !== device.rootId) {
        assert.ok(explode[p.id], `${devId}: ${p.id} için explode preset eksik`);
      }
      if (p.crossDeviceId) {
        assert.ok(validDeviceIds.has(p.crossDeviceId), `${devId}.${p.id}: geçersiz crossDeviceId`);
      }
    }

    for (const [partId, entry] of Object.entries(map)) {
      assert.ok(idSet.has(partId), `${devId}.partLessonMap: bilinmeyen parça ${partId}`);
      assert.ok(
        validLessonIds.has(entry.lessonId),
        `${devId}.partLessonMap.${partId}: geçersiz lessonId ${entry.lessonId}`
      );
    }

    for (const pathObj of paths.paths || []) {
      assert.ok(Array.isArray(pathObj.steps) && pathObj.steps.length > 0);
      for (const s of pathObj.steps) {
        assertCalmText(s.label, `${devId}.${pathObj.id}.label`);
        assertCalmText(s.desc, `${devId}.${pathObj.id}.desc`);
      }
    }

    // How-It-Works veri bütünlüğü
    const hiw = HOW_IT_WORKS_DATA[devId];
    assert.ok(hiw, `${devId} için HOW_IT_WORKS_DATA eksik`);
    assert.ok(hiw.steps.length >= 5 && hiw.steps.length <= 6);
    assert.equal(hiw.quizzes.length, 3);
    assert.ok(validCalcIds.has(hiw.calcTemplateId), `${devId}: geçersiz calcTemplateId`);
    for (const st of hiw.steps) {
      assertCalmText(st.title, `${devId}.hiw.step.title`);
      assertCalmText(st.body, `${devId}.hiw.step.body`);
      assertCalmText(st.why, `${devId}.hiw.step.why`);
    }

    // Model inşası + üçgen/mesh bütçesi + explode state machine + dispose
    let rootGroup;
    let partNodes;
    if (devId === 'esp32') {
      partNodes = new Map();
      rootGroup = buildDummyNodes(parts, partNodes);
      statsReport[devId] = { skippedNodeBuild: true, parts: allParts.length };
    } else {
      const idxSrc = fs.readFileSync(`${dir}/index.js`, 'utf8');
      for (const m of idxSrc.matchAll(/profil:\s*'([^']+)'/g)) {
        assert.ok(MATERIAL_PROFILES[m[1]], `${devId}: geçersiz ses profili ${m[1]}`);
      }
      const mod = await import(`../src/devices/${devId}/buildModel.js`);
      const built = await mod.buildModel(parts);
      rootGroup = built.rootGroup;
      partNodes = built.partNodes;
      const stats = countSceneStats(rootGroup);
      statsReport[devId] = { ...stats, parts: allParts.length };
      const maxTris = devId === 'car-remote' ? 35000 : 20000;
      assert.ok(stats.triangles <= maxTris, `${devId} üçgen bütçesi aşıldı: ${stats.triangles}`);
      assert.ok(stats.meshes <= 120, `${devId} mesh bütçesi aşıldı: ${stats.meshes}`);
      if (devId === 'robot') {
        const brain = allParts.find((p) => p.id === 'rob_brain');
        assert.equal(brain?.crossDeviceId, 'esp32');
      }
      if (devId === 'car-remote') {
        assert.equal(allParts.find((p) => p.id === 'pair_remote')?.crossDeviceId, 'rc-remote');
        assert.equal(allParts.find((p) => p.id === 'pair_car')?.crossDeviceId, 'rc-car');
      }
    }

    const ctrl = new ExplodeController(parts, partNodes, { explodePresets: explode });
    assert.equal(ctrl.getCurrentState(), 'COLLAPSED');
    ctrl.explode(device.rootId);
    assert.equal(ctrl.getCurrentState(), 'EXPLODING');
    for (let i = 0; i < 60; i++) ctrl.update(0.05);
    assert.equal(ctrl.getCurrentState(), 'EXPLODED');
    ctrl.collapse(device.rootId);
    assert.equal(ctrl.getCurrentState(), 'COLLAPSING');
    for (let i = 0; i < 60; i++) ctrl.update(0.05);
    assert.equal(ctrl.getCurrentState(), 'COLLAPSED');

    const hs = new HoverStabilizer();
    hs.reset();
    disposeObject3D(rootGroup);
  }

  // 5. cihazda_gor bütünlük kontrolü
  let cihazdaGorCount = 0;
  for (const fn of ['el-2.json', 'el-3.json', 'el-4.json', 'el-5.json', 'el-6.json']) {
    const lesson = readJson(`./src/lessons/data/${fn}`);
    assert.ok(Array.isArray(lesson.cihazda_gor) && lesson.cihazda_gor.length > 0, `${fn}: cihazda_gor eksik`);
    for (const item of lesson.cihazda_gor) {
      assert.ok(validDeviceIds.has(item.deviceId), `${fn}: geçersiz deviceId ${item.deviceId}`);
      cihazdaGorCount++;
    }
  }

  // 6. scenarioMath birim testleri
  assert.deepEqual(
    mixDifferentialDrive(0, 0),
    { x: 0, y: 0, left: 0, right: 0, maneuver: 'Duruyor' }
  );
  const fwd = mixDifferentialDrive(0, 1);
  assert.equal(fwd.left, 1);
  assert.equal(fwd.right, 1);
  assert.equal(fwd.maneuver, 'İleri');
  const pivotR = mixDifferentialDrive(1, 0);
  assert.equal(pivotR.left, 1);
  assert.equal(pivotR.right, -1);
  assert.equal(pivotR.maneuver, 'Yerinde sağa dönüş');
  const clampCheck = mixDifferentialDrive(5, -5);
  assert.equal(clampCheck.x, 1);
  assert.equal(clampCheck.y, -1);

  const obsClear = evaluateRobotObstacle(80, 25, 343);
  assert.equal(obsClear.blocked, false);
  assert.equal(obsClear.decision, 'cruise');
  assert.ok(obsClear.echoUs > 4500 && obsClear.echoUs < 4800);
  const obsHit = evaluateRobotObstacle(15, 25, 343);
  assert.equal(obsHit.blocked, true);
  assert.equal(obsHit.decision, 'stop_and_turn');
  assert.ok(obsHit.left > 0 && obsHit.right < 0);

  const radOk = evaluateRadioLink(0.8, 0.8, 0, false);
  assert.equal(radOk.failsafe, false);
  assert.equal(radOk.deliveredPct, 100);
  const radDrop = evaluateRadioLink(0.8, -0.4, 95, false);
  assert.equal(radDrop.failsafe, true);
  assert.equal(radDrop.outLeft, 0);
  assert.equal(radDrop.outRight, 0);
  const radCut = evaluateRadioLink(1, 1, 0, true);
  assert.equal(radCut.failsafe, true);

  console.log('DEVICES_TESTS_PASSED', {
    devices: deviceIds.length,
    esp32MaxDiff: maxDiff,
    cihazdaGorCount,
    stats: statsReport
  });
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
