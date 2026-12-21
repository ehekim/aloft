/**
 * Aloft — Görsel Kütüphanesi (3B + 2B Yedek) ve Tek Durum Kaynağı Birim Testleri
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createStepStore } from '../src/lessons/stepStateStore.js';
import { countSceneStats, disposeObject3D } from '../src/devices/shared/primitives.js';
import { TEMEL_VISUALS } from '../src/lessons/visuals/temelVisuals.js';
import { ELEKTRONIK_VISUALS } from '../src/lessons/visuals/elektronikVisuals.js';
import { TEMEL_VISUALS_3D } from '../src/lessons/visuals3d/temel3d.js';
import { ELEKTRONIK_VISUALS_3D } from '../src/lessons/visuals3d/elektronik3d.js';

function makeFakeEl(tag = 'div') {
  const listeners = new Map();
  const children = [];
  const attrs = new Map();
  const classSet = new Set();
  const el = {
    tagName: String(tag).toUpperCase(),
    children,
    style: {},
    dataset: {},
    textContent: '',
    value: '',
    checked: false,
    type: '',
    hidden: false,
    width: 128,
    height: 128,
    getContext() {
      return {
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        font: '',
        textAlign: '',
        fillRect() {},
        strokeRect() {},
        fillText() {},
        beginPath() {},
        moveTo() {},
        lineTo() {},
        arc() {},
        stroke() {},
        fill() {},
        createRadialGradient() {
          return { addColorStop() {} };
        }
      };
    },
    classList: {
      add: (c) => classSet.add(c),
      remove: (c) => classSet.delete(c),
      toggle: (c, force) => {
        const next = force === undefined ? !classSet.has(c) : Boolean(force);
        if (next) classSet.add(c);
        else classSet.delete(c);
      },
      contains: (c) => classSet.has(c)
    },
    set className(v) {
      classSet.clear();
      String(v || '')
        .split(/\s+/)
        .filter(Boolean)
        .forEach((c) => classSet.add(c));
    },
    get className() {
      return Array.from(classSet).join(' ');
    },
    setAttribute(k, v) {
      attrs.set(k, String(v));
    },
    getAttribute(k) {
      return attrs.get(k) ?? null;
    },
    appendChild(child) {
      children.push(child);
      return child;
    },
    append(...nodes) {
      for (const n of nodes) children.push(n);
    },
    addEventListener(ev, fn) {
      if (!listeners.has(ev)) listeners.set(ev, []);
      listeners.get(ev).push(fn);
    },
    dispatchEvent(ev) {
      for (const fn of listeners.get(ev) || []) fn({ target: el });
    },
    querySelectorAll() {
      const found = [];
      const walk = (node) => {
        for (const ch of node.children || []) {
          found.push(ch);
          walk(ch);
        }
      };
      walk(el);
      return found;
    },
    remove() {}
  };
  return el;
}

// 1. Tek durum kaynağı (StepStore) testi
{
  const st = createStepStore({ voltageV: 5, ohm: 330 });
  let hits = 0;
  let lastVal = null;
  const unsub = st.subscribe((s) => {
    hits += 1;
    lastVal = s.voltageV;
  });
  st.set({ voltageV: 9 });
  assert.equal(st.get().voltageV, 9);
  assert.equal(hits, 1);
  assert.equal(lastVal, 9);
  st.set({ voltageV: 9 });
  assert.equal(hits, 1, 'Aynı değerde gereksiz bildirim olmamalı');
  st.reset();
  assert.equal(st.get().voltageV, 5);
  unsub();
  st.set({ voltageV: 12 });
  assert.equal(hits, 2);
}

const origDocument = globalThis.document;
globalThis.document = {
  hidden: false,
  createElement: (tag) => makeFakeEl(tag),
  createElementNS: (_ns, tag) => makeFakeEl(tag),
  addEventListener() {},
  removeEventListener() {}
};

try {
  // 2. stage3D.js içinde quizCalm kalmadığını doğrula
  const stageSrc = fs.readFileSync('./src/lessons/stage3D.js', 'utf8');
  assert.equal(stageSrc.includes('_buildQuizCalm'), false, '_buildQuizCalm tamamen kaldırılmalı');
  assert.equal(stageSrc.includes("kind = 'quizCalm'"), false, 'Varsayılan quizCalm kaldırılmalı');

  // 3. 3B görsel fabrikaları bütçe + yaşam döngüsü testi
  const registries3d = [
    ['temel3d', TEMEL_VISUALS_3D],
    ['elektronik3d', ELEKTRONIK_VISUALS_3D]
  ];
  let total3d = 0;
  let maxTris = 0;
  let maxMeshes = 0;

  for (const [label, reg] of registries3d) {
    for (const [id, factory] of Object.entries(reg)) {
      total3d += 1;
      const defaults = typeof factory.defaultState === 'function' ? factory.defaultState({}) : {};
      const store = createStepStore(defaults);
      const built = factory({
        params: {},
        spec: {},
        store,
        getState: () => store.get()
      });
      assert.ok(built?.root, `${label}.${id}: root Object3D zorunlu`);
      assert.equal(typeof built.update, 'function', `${label}.${id}: update() zorunlu`);
      assert.ok(Array.isArray(built.controls) && built.controls.length > 0, `${label}.${id}: en az 1 kontrol zorunlu`);
      assert.equal(typeof built.readSummary, 'function', `${label}.${id}: readSummary() zorunlu`);

      built.update(0.016, store.get(), 0);
      built.update(0.016, store.get(), 0.65);
      const sum = built.readSummary(store.get());
      assert.ok(typeof sum === 'string' && sum.length > 0, `${label}.${id}: özet metni boş olamaz`);

      const stats = countSceneStats(built.root);
      if (stats.triangles > maxTris) maxTris = stats.triangles;
      if (stats.meshes > maxMeshes) maxMeshes = stats.meshes;
      assert.ok(stats.triangles <= 20000, `${label}.${id}: üçgen bütçesi aşıldı (${stats.triangles})`);
      assert.ok(stats.meshes <= 150, `${label}.${id}: mesh bütçesi aşıldı (${stats.meshes})`);

      built.dispose?.();
      disposeObject3D(built.root);
    }
  }

  // 4. 2B SVG yedek fabrikaları testi
  const registries2d = [
    ['temel', TEMEL_VISUALS],
    ['elektronik', ELEKTRONIK_VISUALS]
  ];
  let total2d = 0;
  let controlsFound = 0;
  for (const [label, reg] of registries2d) {
    for (const [id, factory] of Object.entries(reg)) {
      total2d += 1;
      const canvasEl = makeFakeEl('div');
      const controlsEl = makeFakeEl('div');
      let redraws = 0;
      const inst = factory({
        canvasEl,
        controlsEl,
        params: {},
        spec: {},
        reducedMotion: false,
        requestRedraw: () => {
          redraws += 1;
        }
      });
      assert.ok(canvasEl.children.length > 0, `${label}.${id}: SVG çıktısı boş`);
      assert.equal(typeof inst?.tick, 'function', `${label}.${id}: tick() zorunlu`);
      inst.tick(0, 0);
      inst.tick(0.65, 0.016);
      const ctrls = controlsEl.querySelectorAll().filter((n) => n.dataset?.visualControl);
      assert.ok(ctrls.length > 0, `${label}.${id}: kontrol eksik`);
      controlsFound += ctrls.length;
      const first = ctrls[0];
      if (first.type === 'range') {
        const min = Number(first.getAttribute('min') || 0);
        const max = Number(first.getAttribute('max') || 10);
        first.value = String(min + (max - min) * 0.78);
        first.dispatchEvent('input');
      } else {
        first.dispatchEvent('click');
      }
      assert.ok(redraws >= 1, `${label}.${id}: requestRedraw tetiklenmeli`);
      inst.dispose?.();
    }
  }

  console.log('VISUALS_UNIT_TESTS_PASSED', {
    stepStoreVerified: true,
    threeDVisuals: total3d,
    maxTriangles: maxTris,
    maxMeshes,
    svgFallbacks: total2d,
    svgControlsFound: controlsFound,
    quizCalmRemoved: true
  });
} finally {
  globalThis.document = origDocument;
}
