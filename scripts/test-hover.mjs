/**
 * Aloft — Hover Kararlılığı Birim Testleri
 *
 * 1) Titreyen imleçle küçük parçada hedefin sapmaması
 * 2) Histerezis: R yakalama, 1.6R bırakma, 350 ms gecikme, dönüşte iptal
 * 3) Geçiş koşulu: %25 daha yakın + 120 ms stabil
 * 4) Büyük parçada klasik raycast davranışının korunması
 * 5) El (40 px) ve XR açısal (2.5° / 4.0°) modları
 * 6) ExplodeController hover sakinleşmesi (%5 hedef, %60 komşu) ve küçük parça bob sınırı
 */

import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createHoverState, stepHoverState } from '../src/hover/hoverStabilizer.js';
import { HOVER_CONFIG } from '../src/config/appConfig.js';
import { ExplodeController } from '../src/explode.js';

// 1) Titreyen imleçle küçük parçada hedef sapmaması
{
  let st = createHoverState();
  // Küçük parça A (20 px) imlece 18 px, B ise 20 px -> ilk yakalama A
  let res = stepHoverState(st, {
    mode: 'mouse',
    pointerActive: true,
    candidates: [
      { id: 'led', dist: 18, partRadius: 8, depth: 5 },
      { id: 'btn', dist: 20, partRadius: 10, depth: 5 }
    ],
    raycastHitId: null,
    nowMs: 0
  });
  assert.equal(res.hoveredId, 'led');
  st = res.nextState;

  // Titreşim: B bazen 16 px (sadece %11-20 daha yakın, >= %25 değil) ve A 22..40 px (1.6R=48 içinde)
  for (let i = 1; i <= 20; i++) {
    const t = i * 40;
    const distA = i % 2 === 0 ? 22 : 34; // <= 48 px (1.6R)
    const distB = i % 2 === 0 ? 18 : 28; // >= distA * 0.75 (değilse bile 120ms kalmıyor)
    res = stepHoverState(st, {
      mode: 'mouse',
      pointerActive: true,
      candidates: [
        { id: 'led', dist: distA, partRadius: 8, depth: 5 },
        { id: 'btn', dist: distB, partRadius: 10, depth: 5 }
      ],
      raycastHitId: null,
      nowMs: t
    });
    assert.equal(res.hoveredId, 'led', `t=${t}ms'de titreyen imleçle hedef sapmamalı`);
    st = res.nextState;
  }
}

// 2) Bırakma histerezisi: 1.6R (48 px) içinde kalır, dışında 350 ms bekler, dönerse iptal olur
{
  let st = createHoverState();
  let res = stepHoverState(st, {
    mode: 'mouse',
    pointerActive: true,
    candidates: [{ id: 'led', dist: 10, partRadius: 8, depth: 5 }],
    nowMs: 0
  });
  assert.equal(res.hoveredId, 'led');
  st = res.nextState;

  // 45 px <= 48 px (1.6 * 30): süresiz kilitli kalır
  res = stepHoverState(st, {
    mode: 'mouse',
    pointerActive: true,
    candidates: [{ id: 'led', dist: 45, partRadius: 8, depth: 5 }],
    nowMs: 2000
  });
  assert.equal(res.hoveredId, 'led');
  st = res.nextState;

  // 60 px > 48 px: 200 ms boyunca hâlâ kilitli (gecikme 350 ms)
  res = stepHoverState(st, {
    mode: 'mouse',
    pointerActive: true,
    candidates: [{ id: 'led', dist: 60, partRadius: 8, depth: 5 }],
    nowMs: 2010
  });
  assert.equal(res.hoveredId, 'led');
  st = res.nextState;

  res = stepHoverState(st, {
    mode: 'mouse',
    pointerActive: true,
    candidates: [{ id: 'led', dist: 60, partRadius: 8, depth: 5 }],
    nowMs: 2210
  });
  assert.equal(res.hoveredId, 'led');
  st = res.nextState;

  // 350 ms dolmadan geri girerse iptal olur
  res = stepHoverState(st, {
    mode: 'mouse',
    pointerActive: true,
    candidates: [{ id: 'led', dist: 35, partRadius: 8, depth: 5 }],
    nowMs: 2250
  });
  assert.equal(res.hoveredId, 'led');
  assert.equal(res.nextState.releaseStartMs, null);
  st = res.nextState;

  // Tekrar çık ve >= 350 ms kal -> bırak
  res = stepHoverState(st, {
    mode: 'mouse',
    pointerActive: true,
    candidates: [{ id: 'led', dist: 70, partRadius: 8, depth: 5 }],
    nowMs: 3000
  });
  assert.equal(res.hoveredId, 'led');
  st = res.nextState;

  res = stepHoverState(st, {
    mode: 'mouse',
    pointerActive: true,
    candidates: [{ id: 'led', dist: 70, partRadius: 8, depth: 5 }],
    nowMs: 3360
  });
  assert.equal(res.hoveredId, null);
}

// 3) Geçiş koşulu: >= %25 daha yakın VE >= 120 ms stabil
{
  let st = createHoverState();
  let res = stepHoverState(st, {
    mode: 'mouse',
    pointerActive: true,
    candidates: [
      { id: 'led', dist: 20, partRadius: 8, depth: 5 },
      { id: 'btn', dist: 24, partRadius: 10, depth: 5 }
    ],
    nowMs: 0
  });
  assert.equal(res.hoveredId, 'led');
  st = res.nextState;

  // B sadece %20 daha yakın (16 vs 20) -> 300 ms kalsa da geçilmez
  for (const t of [100, 250, 400]) {
    res = stepHoverState(st, {
      mode: 'mouse',
      pointerActive: true,
      candidates: [
        { id: 'led', dist: 20, partRadius: 8, depth: 5 },
        { id: 'btn', dist: 16, partRadius: 10, depth: 5 }
      ],
      nowMs: t
    });
    assert.equal(res.hoveredId, 'led');
    st = res.nextState;
  }

  // B %50 daha yakın (10 vs 20), 60 ms -> henüz geçme
  res = stepHoverState(st, {
    mode: 'mouse',
    pointerActive: true,
    candidates: [
      { id: 'led', dist: 20, partRadius: 8, depth: 5 },
      { id: 'btn', dist: 10, partRadius: 10, depth: 5 }
    ],
    nowMs: 500
  });
  assert.equal(res.hoveredId, 'led');
  assert.equal(res.pendingSwitchId, 'btn');
  st = res.nextState;

  res = stepHoverState(st, {
    mode: 'mouse',
    pointerActive: true,
    candidates: [
      { id: 'led', dist: 20, partRadius: 8, depth: 5 },
      { id: 'btn', dist: 10, partRadius: 10, depth: 5 }
    ],
    nowMs: 560
  });
  assert.equal(res.hoveredId, 'led');
  st = res.nextState;

  // 120 ms doldu -> btn'ye geç
  res = stepHoverState(st, {
    mode: 'mouse',
    pointerActive: true,
    candidates: [
      { id: 'led', dist: 20, partRadius: 8, depth: 5 },
      { id: 'btn', dist: 10, partRadius: 10, depth: 5 }
    ],
    nowMs: 630
  });
  assert.equal(res.hoveredId, 'btn');
  assert.deepEqual(res.neighborIds, ['led']);
}

// 4) Büyük parça eski raycast davranışını korur
{
  const st = createHoverState();
  const res = stepHoverState(st, {
    mode: 'mouse',
    pointerActive: true,
    candidates: [{ id: 'pcb_board', dist: 120, partRadius: 180, depth: 6 }],
    raycastHitId: 'pcb_board',
    raycastHitDepth: 5.5,
    nowMs: 0
  });
  assert.equal(res.hoveredId, 'pcb_board');

  // Raycast yoksa büyük parça merkez dışı yakalanmaz
  const resMiss = stepHoverState(createHoverState(), {
    mode: 'mouse',
    pointerActive: true,
    candidates: [{ id: 'pcb_board', dist: 25, partRadius: 180, depth: 6 }],
    raycastHitId: null,
    nowMs: 0
  });
  assert.equal(resMiss.hoveredId, null);
}

// 5) El (40 px) ve XR açısal (2.5° / 4.0°) modları
{
  const handRes = stepHoverState(createHoverState(), {
    mode: 'hand',
    pointerActive: true,
    candidates: [{ id: 'crystal', dist: 38, partRadius: 6, depth: 5 }],
    nowMs: 0
  });
  assert.equal(handRes.hoveredId, 'crystal', 'El modunda 40 px yakalama çalışmalı');

  let xrSt = createHoverState();
  let xrRes = stepHoverState(xrSt, {
    mode: 'xr',
    pointerActive: true,
    candidates: [{ id: 'led', dist: 2.3, partRadius: 0.6, depth: 0.7 }],
    nowMs: 0
  });
  assert.equal(xrRes.hoveredId, 'led', 'XR modunda 2.5° yakalama çalışmalı');
  xrSt = xrRes.nextState;

  xrRes = stepHoverState(xrSt, {
    mode: 'xr',
    pointerActive: true,
    candidates: [{ id: 'led', dist: 3.8, partRadius: 0.6, depth: 0.7 }],
    nowMs: 500
  });
  assert.equal(xrRes.hoveredId, 'led', 'XR modunda 1.6 * 2.5° = 4.0° içinde kilitli kalmalı');
}

// 6) ExplodeController bob üst sınırı & hover sakinleşmesi (%5 / %60)
{
  const fakeParts = {
    id: 'root',
    ad: 'Root',
    aciklama: 'Kök düğüm açıklaması',
    cocuklar: [
      { id: 'tiny', ad: 'Tiny', aciklama: 'Küçük parça açıklaması', cocuklar: [] },
      { id: 'neighbor', ad: 'Neighbor', aciklama: 'Komşu parça açıklaması', cocuklar: [] }
    ]
  };
  const nodes = new Map();
  const rootG = new THREE.Group();
  const tinyG = new THREE.Group();
  tinyG.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial()));
  const neighG = new THREE.Group();
  neighG.add(new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.0, 1.0), new THREE.MeshBasicMaterial()));
  rootG.add(tinyG, neighG);
  nodes.set('root', rootG);
  nodes.set('tiny', tinyG);
  nodes.set('neighbor', neighG);

  const ec = new ExplodeController(fakeParts, nodes);
  const items = ec.levels.get('root').items;
  const tinyItem = items.find((i) => i.id === 'tiny');
  const neighItem = items.find((i) => i.id === 'neighbor');
  assert.ok(
    tinyItem.maxBobAmp < neighItem.maxBobAmp,
    'Küçük parçanın süzülme genliği üst sınırı boyutuna göre sınırlandırılmalı'
  );

  ec.explode();
  for (let i = 0; i < 30; i++) ec.update(0.05);
  ec.setHoverCalm('tiny', ['neighbor']);
  for (let i = 0; i < 20; i++) ec.update(0.025); // 500 ms

  assert.ok(
    Math.abs(tinyItem.hoverCalmScale - HOVER_CONFIG.hoverBobScale) < 0.03,
    'Hover edilen parça %5 süzülme genliğine inmeli'
  );
  assert.ok(
    Math.abs(neighItem.hoverCalmScale - HOVER_CONFIG.neighborBobScale) < 0.03,
    'Komşu parça %60 süzülme genliğine inmeli'
  );

  ec.setHoverCalm(null, []);
  for (let i = 0; i < 25; i++) ec.update(0.03);
  assert.ok(tinyItem.hoverCalmScale > 0.95, 'Hover bırakılınca eski genliğe yumuşakça dönmeli');
}

console.log('HOVER_TESTS_PASSED', {
  mouseMinPx: HOVER_CONFIG.mouseMinRadiusPx,
  handMinPx: HOVER_CONFIG.handMinRadiusPx,
  xrMinDeg: HOVER_CONFIG.xrMinAngleDeg,
  releaseMult: HOVER_CONFIG.releaseRadiusMultiplier,
  releaseDelayMs: HOVER_CONFIG.releaseDelayMs,
  switchCloserRatio: HOVER_CONFIG.switchCloserRatio,
  switchHoldMs: HOVER_CONFIG.switchHoldMs
});
