/**
 * Aloft — Görsel Kütüphanesi Birim Testleri (scripts/test-visuals.mjs)
 *
 * - stage3D.js içinde _buildQuizCalm / quizCalm yer tutucu kalmadığını doğrular
 * - Tüm 56 görsel fabrikasını (Temel Elektrik + Elektronik/ESP32) hafif DOM/SVG shim ile
 *   mount -> tick(0) -> tick(0.6) -> control event -> dispose yaşam döngüsünden geçirir
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TEMEL_VISUALS } from '../src/lessons/visuals/temelVisuals.js';
import { ELEKTRONIK_VISUALS } from '../src/lessons/visuals/elektronikVisuals.js';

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

const origDocument = globalThis.document;
globalThis.document = {
  hidden: false,
  createElement: (tag) => makeFakeEl(tag),
  createElementNS: (_ns, tag) => makeFakeEl(tag),
  addEventListener() {},
  removeEventListener() {}
};

try {
  // 1. stage3D.js içinde quizCalm kalmadığını doğrula
  const stageSrc = fs.readFileSync('./src/lessons/stage3D.js', 'utf8');
  assert.equal(stageSrc.includes('_buildQuizCalm'), false, '_buildQuizCalm tamamen kaldırılmalı');
  assert.equal(stageSrc.includes("kind = 'quizCalm'"), false, 'Varsayılan quizCalm kaldırılmalı');

  const registries = [
    ['temel', TEMEL_VISUALS],
    ['elektronik', ELEKTRONIK_VISUALS]
  ];

  let totalTested = 0;
  let controlsFound = 0;

  for (const [label, reg] of registries) {
    for (const [id, factory] of Object.entries(reg)) {
      totalTested += 1;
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

      assert.ok(canvasEl.children.length > 0, `${label}.${id}: SVG/Canvas çıktısı boş`);
      assert.equal(typeof inst?.tick, 'function', `${label}.${id}: tick() animasyon fonksiyonu zorunlu`);

      inst.tick(0, 0);
      inst.tick(0.65, 0.016);
      inst.tick(1.4, 0.016);

      // Etkileşim kontrolleri mevcut ve tetiklenebilir olmalı
      const ctrls = controlsEl.querySelectorAll().filter((n) => n.dataset?.visualControl);
      assert.ok(ctrls.length > 0, `${label}.${id}: en az 1 kullanıcı kontrolü (data-visual-control) olmalı`);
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
      assert.ok(redraws >= 1, `${label}.${id}: kontrol değişimi requestRedraw tetiklemeli`);
      inst.tick(0.2, 0.016);
      inst.dispose?.();
    }
  }

  console.log('VISUALS_UNIT_TESTS_PASSED', {
    temelVisuals: Object.keys(TEMEL_VISUALS).length,
    elektronikVisuals: Object.keys(ELEKTRONIK_VISUALS).length,
    totalTested,
    controlsFound,
    quizCalmRemoved: true
  });
} finally {
  globalThis.document = origDocument;
}
