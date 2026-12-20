/**
 * Aloft — Ortak Hover Kararlılığı Modülü (Mouse / El Takibi / WebXR)
 *
 * Ekran-uzayı (masaüstü/el: px) ve açısal (XR: derece) yakalama,
 * histerezis (R yakalama / 1.6R bırakma / 350 ms gecikme / %25 daha yakın + 120 ms geçiş)
 * ve `?debug=1` için isabet yarıçaplarını çizen hafif 2D kaplama.
 */

import * as THREE from 'three';
import { HOVER_CONFIG } from '../config/appConfig.js';

/**
 * Saf hover durum makinesi başlangıç nesnesi.
 */
export function createHoverState() {
  return {
    currentId: null,
    releaseStartMs: null,
    pendingSwitchId: null,
    pendingSwitchStartMs: null
  };
}

function getMinRadiusForMode(mode, cfg) {
  if (mode === 'xr') return Number(cfg.xrMinAngleDeg ?? 2.5);
  if (mode === 'hand') return Number(cfg.handMinRadiusPx ?? 40);
  return Number(cfg.mouseMinRadiusPx ?? 30);
}

/**
 * Saf kararlı hover adım fonksiyonu (birim testlere doğrudan açıktır).
 *
 * @param {object} state - `createHoverState()` çıktısı
 * @param {object} frameInput
 * @param {'mouse' | 'hand' | 'xr'} frameInput.mode
 * @param {boolean} frameInput.pointerActive
 * @param {Array<{ id: string, dist: number, partRadius: number, depth?: number, screenX?: number, screenY?: number }>} frameInput.candidates
 * @param {string | null} [frameInput.raycastHitId=null]
 * @param {number} [frameInput.raycastHitDepth=Infinity]
 * @param {number} [frameInput.nowMs=0]
 * @param {object} [cfg=HOVER_CONFIG]
 */
export function stepHoverState(state, frameInput, cfg = HOVER_CONFIG) {
  const mode = frameInput?.mode || 'mouse';
  const pointerActive = Boolean(frameInput?.pointerActive);
  const candidates = Array.isArray(frameInput?.candidates) ? frameInput.candidates : [];
  const raycastHitId = frameInput?.raycastHitId ?? null;
  const raycastHitDepth = Number.isFinite(frameInput?.raycastHitDepth)
    ? frameInput.raycastHitDepth
    : Infinity;
  const nowMs = Number(frameInput?.nowMs ?? 0);

  const minR = getMinRadiusForMode(mode, cfg);
  const releaseMult = Number(cfg.releaseRadiusMultiplier ?? 1.6);
  const releaseR = minR * releaseMult;
  const releaseDelayMs = Number(cfg.releaseDelayMs ?? 350);
  const switchCloserRatio = Number(cfg.switchCloserRatio ?? 0.75);
  const switchHoldMs = Number(cfg.switchHoldMs ?? 120);
  const largeMult = Number(cfg.largePartRadiusMultiplier ?? 1.15);

  const nextState = {
    currentId: state?.currentId ?? null,
    releaseStartMs: state?.releaseStartMs ?? null,
    pendingSwitchId: state?.pendingSwitchId ?? null,
    pendingSwitchStartMs: state?.pendingSwitchStartMs ?? null
  };

  // Küçük parça ön planda yakalama alanında mı? (büyük parçanın üstündeki küçük parçalara öncelik)
  const enriched = candidates.map((c) => {
    const partRadius = Math.max(0, Number(c.partRadius || 0));
    const dist = Number.isFinite(c.dist) ? c.dist : Infinity;
    const depth = Number.isFinite(c.depth) ? c.depth : Infinity;
    const isLarge = partRadius >= minR * largeMult;
    const captureRadius = isLarge ? partRadius : Math.max(minR, partRadius);
    const releaseRadius = isLarge ? partRadius * releaseMult : releaseR;
    const directHit = c.id === raycastHitId;
    const inCapture = pointerActive && (isLarge ? directHit : dist <= minR || directHit);
    const inRelease =
      pointerActive && (isLarge ? directHit || dist <= releaseRadius : dist <= releaseRadius || directHit);
    return {
      ...c,
      partRadius,
      dist,
      depth,
      isLarge,
      captureRadius,
      releaseRadius,
      directHit,
      inCapture,
      inRelease,
      effDist: dist
    };
  });

  const hasFrontSmallCapture = enriched.some(
    (c) => !c.isLarge && c.inCapture && c.depth <= raycastHitDepth + 0.15
  );

  for (const c of enriched) {
    if (c.directHit && !c.isLarge) {
      c.effDist = 0;
    } else if (c.directHit && c.isLarge) {
      c.effDist = hasFrontSmallCapture ? minR * 1.05 : 0;
    } else {
      c.effDist = c.dist;
    }
  }

  const byId = new Map();
  for (const c of enriched) byId.set(c.id, c);

  const captureList = enriched
    .filter((c) => c.inCapture)
    .sort((a, b) => a.effDist - b.effDist || a.depth - b.depth);

  const pickBestOther = (excludeId) => captureList.find((c) => c.id !== excludeId) || null;

  const clearPendingSwitch = () => {
    nextState.pendingSwitchId = null;
    nextState.pendingSwitchStartMs = null;
  };

  if (nextState.currentId !== null) {
    const cur = byId.get(nextState.currentId);
    if (!cur) {
      // Aktif seviyeden kaldırılmış parça: anında bırak
      nextState.currentId = captureList[0]?.id ?? null;
      nextState.releaseStartMs = null;
      clearPendingSwitch();
    } else if (cur.inRelease) {
      nextState.releaseStartMs = null;
      const bestOther = pickBestOther(cur.id);
      const canSwitch =
        bestOther &&
        cur.effDist > 0 &&
        bestOther.effDist <= cur.effDist * switchCloserRatio;

      if (canSwitch) {
        if (nextState.pendingSwitchId === bestOther.id && nextState.pendingSwitchStartMs !== null) {
          if (nowMs - nextState.pendingSwitchStartMs >= switchHoldMs) {
            nextState.currentId = bestOther.id;
            clearPendingSwitch();
          }
        } else {
          nextState.pendingSwitchId = bestOther.id;
          nextState.pendingSwitchStartMs = nowMs;
        }
      } else {
        clearPendingSwitch();
      }
    } else {
      // Bırakma yarıçapının dışında: gecikme (350 ms) + yeni aday varsa 120 ms geçiş
      if (nextState.releaseStartMs === null) {
        nextState.releaseStartMs = nowMs;
      }

      const bestOther = pickBestOther(cur.id);
      if (bestOther) {
        if (nextState.pendingSwitchId === bestOther.id && nextState.pendingSwitchStartMs !== null) {
          if (nowMs - nextState.pendingSwitchStartMs >= switchHoldMs) {
            nextState.currentId = bestOther.id;
            nextState.releaseStartMs = null;
            clearPendingSwitch();
          }
        } else {
          nextState.pendingSwitchId = bestOther.id;
          nextState.pendingSwitchStartMs = nowMs;
        }
      } else {
        clearPendingSwitch();
      }

      if (
        nextState.currentId === cur.id &&
        nextState.releaseStartMs !== null &&
        nowMs - nextState.releaseStartMs >= releaseDelayMs
      ) {
        nextState.currentId = bestOther ? bestOther.id : null;
        nextState.releaseStartMs = null;
        clearPendingSwitch();
      }
    }
  } else {
    nextState.releaseStartMs = null;
    clearPendingSwitch();
    if (captureList.length > 0) {
      nextState.currentId = captureList[0].id;
    }
  }

  // Hover edilen parçanın çevresinde isabet alanı içindeki komşular (%60 sakinleşme)
  const neighborIds = [];
  if (nextState.currentId !== null && pointerActive) {
    for (const c of enriched) {
      if (c.id === nextState.currentId) continue;
      if (!c.isLarge && c.dist <= releaseR) {
        neighborIds.push(c.id);
      }
    }
  }

  return {
    nextState,
    hoveredId: nextState.currentId,
    neighborIds,
    pendingSwitchId: nextState.pendingSwitchId,
    minRadius: minR,
    releaseRadius: releaseR,
    debugCandidates: enriched
  };
}

/**
 * Three.js nesnelerini ekran-uzayı (px) veya XR açısal (derece) adaylara projekte edip
 * kararlı hover sonucunu üreten yardımcı sınıf.
 */
export class HoverStabilizer {
  constructor(config = HOVER_CONFIG) {
    this.config = config;
    this.state = createHoverState();
    this._box = new THREE.Box3();
    this._sphere = new THREE.Sphere();
    this._center = new THREE.Vector3();
    this._ndc = new THREE.Vector3();
    this._edge = new THREE.Vector3();
    this._camRight = new THREE.Vector3();
    this._camWorldPos = new THREE.Vector3();
    this._toCenter = new THREE.Vector3();
    this.lastResult = null;
  }

  reset() {
    this.state = createHoverState();
    this.lastResult = null;
  }

  /**
   * XR açısal hover yakalama yarıçapı çarpanını ayarlar (1.0..2.0, varsayılan 1.0).
   */
  setXRMinAngleMultiplier(mult = 1.0) {
    const clamped = THREE.MathUtils.clamp(
      Number.isFinite(Number(mult)) ? Number(mult) : 1.0,
      1.0,
      2.0
    );
    this.config = {
      ...this.config,
      xrMinAngleDeg: Number(HOVER_CONFIG.xrMinAngleDeg ?? 2.5) * clamped
    };
    return this.config.xrMinAngleDeg;
  }

  projectScreenCandidates(partIds, partNodes, camera, pointerNdc, viewportW, viewportH) {
    if (!partIds || !partNodes || !camera || viewportW <= 0 || viewportH <= 0) return [];
    const ptrX = (pointerNdc.x * 0.5 + 0.5) * viewportW;
    const ptrY = (-pointerNdc.y * 0.5 + 0.5) * viewportH;

    camera.updateMatrixWorld();
    camera.getWorldPosition(this._camWorldPos);
    this._camRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();

    const out = [];
    for (const id of partIds) {
      const obj = partNodes.get(id);
      if (!obj) continue;
      obj.updateWorldMatrix(true, true);
      this._box.setFromObject(obj);
      if (this._box.isEmpty()) continue;
      this._box.getBoundingSphere(this._sphere);
      this._center.copy(this._sphere.center);

      const depth = this._camWorldPos.distanceTo(this._center);
      this._ndc.copy(this._center).project(camera);
      if (this._ndc.z < -1 || this._ndc.z > 1) continue;

      const sx = (this._ndc.x * 0.5 + 0.5) * viewportW;
      const sy = (-this._ndc.y * 0.5 + 0.5) * viewportH;

      // Ekran-uzayı yaklaşık yarıçap (px)
      this._edge.copy(this._center).addScaledVector(this._camRight, this._sphere.radius);
      this._edge.project(camera);
      const ex = (this._edge.x * 0.5 + 0.5) * viewportW;
      const ey = (-this._edge.y * 0.5 + 0.5) * viewportH;
      const partRadiusPx = Math.hypot(ex - sx, ey - sy);

      const dx = sx - ptrX;
      const dy = sy - ptrY;
      out.push({
        id,
        dist: Math.hypot(dx, dy),
        partRadius: partRadiusPx,
        depth,
        screenX: sx,
        screenY: sy
      });
    }
    return out;
  }

  projectXRCandidates(partIds, partNodes, ray) {
    if (!partIds || !partNodes || !ray) return [];
    const out = [];
    const dir = ray.direction;
    for (const id of partIds) {
      const obj = partNodes.get(id);
      if (!obj) continue;
      obj.updateWorldMatrix(true, true);
      this._box.setFromObject(obj);
      if (this._box.isEmpty()) continue;
      this._box.getBoundingSphere(this._sphere);
      this._toCenter.subVectors(this._sphere.center, ray.origin);
      const distMeters = this._toCenter.length();
      if (distMeters < 1e-4) continue;

      this._toCenter.divideScalar(distMeters);
      const dot = THREE.MathUtils.clamp(dir.dot(this._toCenter), -1, 1);
      if (dot <= 0) continue;

      const angleDeg = THREE.MathUtils.radToDeg(Math.acos(dot));
      const angRadiusDeg = THREE.MathUtils.radToDeg(
        Math.asin(THREE.MathUtils.clamp(this._sphere.radius / distMeters, 0, 1))
      );

      out.push({
        id,
        dist: angleDeg,
        partRadius: angRadiusDeg,
        depth: distMeters
      });
    }
    return out;
  }

  update(frameInput) {
    const result = stepHoverState(this.state, frameInput, this.config);
    this.state = result.nextState;
    this.lastResult = result;
    return result;
  }
}

/**
 * `?debug=1` etkin olduğunda ekran-uzayı isabet yarıçaplarını (R ve 1.6R),
 * seçili hedefi ve bekleyen geçiş adayını çizen hafif 2D kaplama.
 */
export class HoverDebugOverlay {
  constructor(container) {
    this.container = container;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'hover-debug-overlay';
    this.canvas.style.position = 'absolute';
    this.canvas.style.inset = '0';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.pointerEvents = 'none';
    this.canvas.style.zIndex = '12';
    this.ctx = this.canvas.getContext('2d');
    this._width = 0;
    this._height = 0;
    this.resize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.canvas);
  }

  resize(width, height) {
    if (width <= 0 || height <= 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this._width = width;
    this._height = height;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  clear() {
    this.ctx?.clearRect(0, 0, this._width, this._height);
  }

  draw(result, pointerNdc, visible = true) {
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.clearRect(0, 0, this._width, this._height);
    if (!visible || !result) return;

    const candidates = result.debugCandidates || [];
    for (const c of candidates) {
      if (!Number.isFinite(c.screenX) || !Number.isFinite(c.screenY)) continue;
      const isTarget = c.id === result.hoveredId;
      const isPending = c.id === result.pendingSwitchId;

      ctx.save();
      ctx.beginPath();
      ctx.arc(c.screenX, c.screenY, c.isLarge ? Math.min(c.partRadius, 140) : result.minRadius, 0, Math.PI * 2);
      ctx.setLineDash(isTarget ? [] : [3, 4]);
      ctx.lineWidth = isTarget ? 1.8 : 1;
      ctx.strokeStyle = isTarget
        ? 'rgba(44, 100, 130, 0.9)'
        : isPending
          ? 'rgba(217, 119, 6, 0.85)'
          : c.inCapture
            ? 'rgba(44, 100, 130, 0.45)'
            : 'rgba(80, 80, 76, 0.22)';
      ctx.stroke();

      if (isTarget && !c.isLarge) {
        ctx.beginPath();
        ctx.arc(c.screenX, c.screenY, result.releaseRadius, 0, Math.PI * 2);
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(44, 100, 130, 0.42)';
        ctx.stroke();
      }

      if (isTarget || isPending || c.inCapture) {
        ctx.font = '10px ui-monospace, Menlo, Consolas, monospace';
        ctx.fillStyle = isTarget ? '#1f5c7d' : isPending ? '#b45309' : 'rgba(60,60,56,0.7)';
        ctx.fillText(`${c.id} (${c.dist.toFixed(0)}px)`, c.screenX + 6, c.screenY - 6);
      }
      ctx.restore();
    }

    if (pointerNdc) {
      const px = (pointerNdc.x * 0.5 + 0.5) * this._width;
      const py = (-pointerNdc.y * 0.5 + 0.5) * this._height;
      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(44, 100, 130, 0.85)';
      ctx.fill();
      ctx.restore();
    }
  }

  dispose() {
    this.canvas.remove();
  }
}
