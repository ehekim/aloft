/**
 * Aloft — Tekil 3B Ders Görsel Motoru (src/lessons/visuals3d/engine3d.js)
 *
 * Tüm ders ekranı için YALNIZCA 1 WebGLRenderer kullanır:
 * - Kırık beyaz (#F2F0EB) ufuksuz stüdyo, yumuşak sis, blob gölge (gerçek gölge/post-processing yok)
 * - Sınırlı OrbitControls + hafif boşta sallanma + "Görünümü sıfırla"
 * - Bağlantı çizgili, çakışma yönetimli (greedy) SVG etiket katmanı
 * - İsteğe bağlı köşe 2B HUD grafiği (<canvas>)
 * - Yalnızca animasyon/etkileşim varken çizer (idle'da 0 kare, sekme/ekran dışında durur)
 * - Her unmount'ta geometri/materyal/doku eksiksiz dispose edilir
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { disposeObject3D, countSceneStats } from '../../devices/shared/primitives.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const BG_COLOR = 0xf2f0eb;

function makeBlobTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    grad.addColorStop(0, 'rgba(30, 30, 28, 0.20)');
    grad.addColorStop(0.55, 'rgba(30, 30, 28, 0.08)');
    grad.addColorStop(1, 'rgba(30, 30, 28, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createControlEl(desc, store, onChange) {
  if (desc.type === 'slider') {
    const wrap = document.createElement('label');
    wrap.className = 'lv-ctrl-field';
    const top = document.createElement('span');
    top.className = 'lv-ctrl-label';
    const nameEl = document.createElement('span');
    nameEl.textContent = desc.label;
    const valEl = document.createElement('strong');
    const curVal = Number(store.get()[desc.key] ?? desc.min ?? 0);
    const fmt = (v) => (typeof desc.format === 'function' ? desc.format(v) : String(v));
    valEl.textContent = fmt(curVal);
    top.append(nameEl, valEl);

    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(desc.min ?? 0);
    input.max = String(desc.max ?? 1);
    input.step = String(desc.step ?? 0.1);
    input.value = String(curVal);
    input.dataset.visualControl = 'slider';
    input.dataset.controlKey = desc.key;
    input.addEventListener('input', () => {
      const next = Number(input.value);
      valEl.textContent = fmt(next);
      store.set({ [desc.key]: next });
      onChange?.();
    });
    wrap.append(top, input);
    return {
      el: wrap,
      sync(state) {
        const v = Number(state[desc.key]);
        if (Number.isFinite(v)) {
          input.value = String(v);
          valEl.textContent = fmt(v);
        }
      }
    };
  }

  if (desc.type === 'toggle') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'lv-ctrl-toggle';
    btn.dataset.visualControl = 'toggle';
    btn.dataset.controlKey = desc.key;
    const updateBtn = (on) => {
      btn.classList.toggle('is-on', Boolean(on));
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.textContent = typeof desc.format === 'function' ? desc.format(Boolean(on)) : desc.label;
    };
    updateBtn(Boolean(store.get()[desc.key]));
    btn.addEventListener('click', () => {
      const next = !store.get()[desc.key];
      updateBtn(next);
      store.set({ [desc.key]: next });
      onChange?.();
    });
    return {
      el: btn,
      sync(state) {
        updateBtn(Boolean(state[desc.key]));
      }
    };
  }

  if (desc.type === 'segmented') {
    const group = document.createElement('div');
    group.className = 'lv-ctrl-seg';
    const buttons = new Map();
    const curVal = store.get()[desc.key];
    for (const opt of desc.options || []) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `lv-ctrl-seg-btn${opt.value === curVal ? ' is-active' : ''}`;
      btn.textContent = opt.label;
      btn.dataset.visualControl = 'segmented';
      btn.dataset.controlKey = desc.key;
      btn.addEventListener('click', () => {
        store.set({ [desc.key]: opt.value });
        onChange?.();
      });
      group.appendChild(btn);
      buttons.set(opt.value, btn);
    }
    return {
      el: group,
      sync(state) {
        const val = state[desc.key];
        for (const [optVal, btn] of buttons) {
          btn.classList.toggle('is-active', optVal === val);
        }
      }
    };
  }

  return null;
}

export class Visual3DEngine {
  constructor({ reducedMotion = false } = {}) {
    this._reducedMotion = Boolean(reducedMotion);
    this._hidden = typeof document !== 'undefined' ? Boolean(document.hidden) : false;
    this._inView = true;
    this._contextLost = false;
    this._rafId = 0;
    this._lastTs = 0;
    this._elapsed = 0;
    this._dirty = false;
    this._dragging = false;
    this._dampingActive = false;
    this._active = null;
    this._activeHost = null;
    this._activeHud = null;
    this._storeUnsub = null;
    this._ctrlSyncs = [];
    this._labelNodes = [];
    this._projVec = new THREE.Vector3();

    this._frameCount = 0;
    this._avgFrameMs = 0;
    this._lastFrameMs = 0;
    this._avgCpuUpdateMs = 0;
    this._lastStats = { triangles: 0, drawCalls: 0 };

    // Tek WebGLRenderer (ders ekranı boyunca paylaşılır)
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance'
    });
    this.renderer.setClearColor(BG_COLOR, 1);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = false;
    this.renderer.domElement.className = 'lv-canvas-3d';
    this._webglContextsCreated = 1;

    this._onContextLost = (ev) => {
      ev.preventDefault();
      this._contextLost = true;
      this._cancelRaf();
      this._publishPerf('context_lost');
    };
    this._onContextRestored = () => {
      this._contextLost = false;
      this._markDirty();
    };
    this.renderer.domElement.addEventListener('webglcontextlost', this._onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this._onContextRestored);

    // Sahne: kırık beyaz zemin + ufuksuz sis + yumuşak stüdyo ışığı
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(BG_COLOR);
    this.scene.fog = new THREE.FogExp2(BG_COLOR, 0.042);

    const hemi = new THREE.HemisphereLight(0xffffff, 0xe8e4dc, 1.15);
    const key = new THREE.DirectionalLight(0xfffdf8, 0.98);
    key.position.set(5, 8, 6);
    const fill = new THREE.DirectionalLight(0xdce7f0, 0.52);
    fill.position.set(-6, 4, -5);
    this.scene.add(hemi, key, fill);

    // Ufuksuz mat zemin + paylaşılan radyal temas gölgesi
    const groundGeo = new THREE.CircleGeometry(36, 40);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshBasicMaterial({ color: BG_COLOR, fog: false });
    this._ground = new THREE.Mesh(groundGeo, groundMat);
    this._ground.position.y = -0.025;
    this.scene.add(this._ground);

    this._blobTex = makeBlobTexture();
    const blobGeo = new THREE.PlaneGeometry(5.6, 5.6);
    blobGeo.rotateX(-Math.PI / 2);
    const blobMat = new THREE.MeshBasicMaterial({
      map: this._blobTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.52
    });
    this._blob = new THREE.Mesh(blobGeo, blobMat);
    this._blob.position.y = -0.015;
    this.scene.add(this._blob);

    // Kamera + sınırlı OrbitControls
    this.camera = new THREE.PerspectiveCamera(36, 16 / 10, 0.05, 80);
    this.camera.position.set(4.2, 2.8, 5.4);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.minDistance = 2.0;
    this.controls.maxDistance = 12.0;
    this.controls.minPolarAngle = 0.25;
    this.controls.maxPolarAngle = Math.PI * 0.48;
    this._defaultCamPos = this.camera.position.clone();
    this._defaultTarget = new THREE.Vector3(0, 0.6, 0);

    this.controls.addEventListener('start', () => {
      this._dragging = true;
      this._markDirty();
    });
    this.controls.addEventListener('end', () => {
      this._dragging = false;
      this._dampingActive = true;
      this._markDirty();
    });
    this.controls.addEventListener('change', () => {
      if (this._active) this._dirty = true;
    });

    // Etiket SVG katmanı
    this._labelSvg = document.createElementNS(SVG_NS, 'svg');
    this._labelSvg.setAttribute('class', 'lv-label-layer');
    this._labelSvg.setAttribute('aria-hidden', 'true');

    // Köşe 2B HUD kartı
    this._hudCard = document.createElement('div');
    this._hudCard.className = 'lv-hud-card';
    this._hudCard.hidden = true;
    this._hudTitle = document.createElement('div');
    this._hudTitle.className = 'lv-hud-title';
    this._hudCanvas = document.createElement('canvas');
    this._hudCanvas.className = 'lv-hud-canvas';
    this._hudCanvas.width = 424;
    this._hudCanvas.height = 224;
    this._hudCard.append(this._hudTitle, this._hudCanvas);

    // ResizeObserver
    this._ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => this._resize())
        : null;

    this._onVisibility = () => {
      this._hidden = Boolean(document.hidden);
      this._syncLoop();
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this._onVisibility);
    }

    this._baselineGeos = this.renderer.info.memory.geometries;
    this._baselineTexs = this.renderer.info.memory.textures;
    this._publishPerf('idle');
  }

  isContextLost() {
    return this._contextLost;
  }

  setInView(inView) {
    this._inView = Boolean(inView);
    this._syncLoop();
  }

  resetView() {
    if (!this._active) return;
    this.camera.position.copy(this._defaultCamPos);
    this.controls.target.copy(this._defaultTarget);
    this.controls.update();
    this._markDirty();
  }

  mount({ id, factory, canvasHost, controlsEl, params, spec, store, onSummary }) {
    this.unmount();
    if (!factory || !canvasHost) return false;

    this._activeHost = canvasHost;
    canvasHost.innerHTML = '';
    canvasHost.append(this.renderer.domElement, this._labelSvg, this._hudCard);
    this._ro?.observe(canvasHost);

    // Kontrol ve durum kaynağını başlat (tek kaynak)
    const defaults = typeof factory.defaultState === 'function' ? factory.defaultState(params) : {};
    const initialMerged = { ...defaults, ...(params || {}) };
    if (store) {
      store.set(initialMerged);
    }

    const built = factory({
      params: params || {},
      spec: spec || {},
      store,
      getState: () => (store ? store.get() : initialMerged)
    });
    if (!built || !built.root) {
      return false;
    }

    this._active = {
      id,
      built,
      store,
      onSummary,
      animate: built.animate !== false,
      swayAmp: built.swayAmp ?? 0.04,
      labels: Array.isArray(built.labels) ? built.labels : [],
      hud: built.hud || null
    };

    // Sahneye ekle ve blob gölgeyi içeriğin yatay boyutuna uyarla
    this.scene.add(built.root);
    built.root.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(built.root);
    const size = new THREE.Vector3(3, 1.5, 3);
    const center = new THREE.Vector3(0, 0.7, 0);
    if (!box.isEmpty()) {
      box.getSize(size);
      box.getCenter(center);
    }
    const blobScale = Math.max(0.7, Math.min(2.2, Math.max(size.x, size.z) * 0.32));
    this._blob.scale.set(blobScale, 1, blobScale);
    this._blob.position.set(center.x, -0.015, center.z);
    this._blob.visible = built.showBlob !== false;

    // Kamera sınırlarını uygula
    const camCfg = built.camera || {};
    const pos = camCfg.position || [center.x + 3.8, center.y + 2.4, center.z + 5.2];
    const tgt = camCfg.target || [center.x, center.y, center.z];
    this._defaultCamPos.set(pos[0], pos[1], pos[2]);
    this._defaultTarget.set(tgt[0], tgt[1], tgt[2]);
    this.camera.position.copy(this._defaultCamPos);
    this.controls.target.copy(this._defaultTarget);
    this.controls.minDistance = camCfg.minDistance ?? 2.2;
    this.controls.maxDistance = camCfg.maxDistance ?? 11.5;
    this.controls.minPolarAngle = camCfg.minPolarAngle ?? 0.22;
    this.controls.maxPolarAngle = camCfg.maxPolarAngle ?? Math.PI * 0.48;
    this.controls.minAzimuthAngle = camCfg.minAzimuthAngle ?? -Infinity;
    this.controls.maxAzimuthAngle = camCfg.maxAzimuthAngle ?? Infinity;
    this.controls.update();

    // Kontrol sırasını oluştur
    if (controlsEl) {
      controlsEl.innerHTML = '';
      this._ctrlSyncs = [];
      for (const desc of built.controls || []) {
        const ctrl = createControlEl(desc, store, () => {
          this._markDirty();
        });
        if (ctrl) {
          controlsEl.appendChild(ctrl.el);
          this._ctrlSyncs.push(ctrl.sync);
        }
      }
      controlsEl.hidden = controlsEl.childElementCount === 0;
    }

    // Store değişikliklerini senkronla
    if (store) {
      this._storeUnsub = store.subscribe((st) => {
        for (const fn of this._ctrlSyncs) fn(st);
        this._emitSummary(st);
        this._markDirty();
      });
      this._emitSummary(store.get());
    } else {
      this._emitSummary(initialMerged);
    }

    // HUD kartı
    if (this._active.hud && typeof this._active.hud.draw === 'function') {
      this._hudTitle.textContent = this._active.hud.title || 'Grafik';
      this._hudCard.hidden = false;
      this._activeHud = this._active.hud;
    } else {
      this._hudCard.hidden = true;
      this._activeHud = null;
    }

    // Etiket SVG elemanlarını hazırla
    this._setupLabels(this._active.labels);

    // İstatistikleri ve ilk kareyi üret
    this._elapsed = 0;
    this._frameCount = 0;
    this._avgFrameMs = 0;
    this._avgCpuUpdateMs = 0;
    const stats = countSceneStats(built.root);
    this._lastStats.triangles = stats.triangles;
    this._resize();
    this._renderFrame(0.016);
    this._syncLoop();
    return true;
  }

  _emitSummary(st) {
    if (!this._active) return;
    const fn = this._active.built.readSummary;
    const txt = typeof fn === 'function' ? fn(st) : '';
    this._active.onSummary?.(txt);
  }

  _setupLabels(labels) {
    this._labelSvg.innerHTML = '';
    this._labelNodes = [];
    for (const def of labels) {
      const g = document.createElementNS(SVG_NS, 'g');
      const line = document.createElementNS(SVG_NS, 'line');
      line.setAttribute('stroke', def.color || '#6a6a62');
      line.setAttribute('stroke-width', '1.15');
      line.setAttribute('stroke-opacity', '0.72');
      const dot = document.createElementNS(SVG_NS, 'circle');
      dot.setAttribute('r', '3.2');
      dot.setAttribute('fill', def.color || '#2c6482');
      const rect = document.createElementNS(SVG_NS, 'rect');
      rect.setAttribute('rx', '6');
      rect.setAttribute('fill', 'rgba(250, 249, 246, 0.92)');
      rect.setAttribute('stroke', def.color || 'rgba(30,30,28,0.22)');
      rect.setAttribute('stroke-width', '1');
      const text = document.createElementNS(SVG_NS, 'text');
      text.setAttribute('font-size', '11');
      text.setAttribute('font-weight', '600');
      text.setAttribute('font-family', '-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif');
      text.setAttribute('fill', '#1e1e1c');
      text.textContent = def.text || '';
      g.append(line, dot, rect, text);
      this._labelSvg.appendChild(g);
      this._labelNodes.push({ def, g, line, dot, rect, text });
    }
  }

  _updateLabels(w, h, state) {
    if (this._labelNodes.length === 0 || w < 80 || h < 80) return;
    this._labelSvg.setAttribute('viewBox', `0 0 ${w} ${h}`);

    const cx = w * 0.5;
    const placedLeft = [];
    const placedRight = [];
    const hudReserveX = this._activeHud ? w - 246 : w;
    const hudReserveY = this._activeHud ? h - 138 : h;
    const pillH = 22;
    const gapY = 6;
    const items = [];

    for (const node of this._labelNodes) {
      const { def } = node;
      const rawTxt = typeof def.text === 'function' ? def.text(state) : def.text;
      if (!rawTxt) {
        node.g.setAttribute('opacity', '0');
        continue;
      }
      node.g.setAttribute('opacity', '1');
      node.text.textContent = rawTxt;

      const anchorRaw = typeof def.anchor === 'function' ? def.anchor(state) : def.anchor;
      if (!anchorRaw) {
        node.g.setAttribute('opacity', '0');
        continue;
      }
      this._projVec.set(anchorRaw[0], anchorRaw[1], anchorRaw[2]);
      this._projVec.project(this.camera);
      if (this._projVec.z < -1 || this._projVec.z > 1) {
        node.g.setAttribute('opacity', '0');
        continue;
      }
      const ax = (this._projVec.x * 0.5 + 0.5) * w;
      const ay = (-this._projVec.y * 0.5 + 0.5) * h;
      const side = def.side || (ax < cx ? 'left' : 'right');
      const estW = Math.min(200, Math.max(54, rawTxt.length * 6.3 + 16));
      items.push({ node, ax, ay, side, estW, rawTxt });
    }

    items.sort((a, b) => a.ay - b.ay);
    for (const it of items) {
      const list = it.side === 'left' ? placedLeft : placedRight;
      const padX = 12;
      let bx =
        it.side === 'left'
          ? Math.max(padX, Math.min(it.ax - it.estW - 22, w * 0.24 - it.estW * 0.2))
          : Math.min(w - it.estW - padX, Math.max(it.ax + 22, w * 0.76 - it.estW * 0.4));
      let by = Math.max(12, Math.min(h - pillH - 12, it.ay - pillH * 0.5));

      // HUD alanından kaçın
      if (this._activeHud && bx + it.estW > hudReserveX && by + pillH > hudReserveY) {
        by = Math.max(12, hudReserveY - pillH - 8);
      }

      // Greedy dikey çakışma çözümü
      for (let tries = 0; tries < 6; tries++) {
        const hit = list.find((p) => !(by + pillH + gapY < p.y || by > p.y + pillH + gapY));
        if (!hit) break;
        by = Math.min(h - pillH - 12, hit.y + pillH + gapY);
      }
      list.push({ x: bx, y: by });

      const anchorLineX = it.side === 'left' ? bx + it.estW : bx;
      const anchorLineY = by + pillH * 0.5;
      it.node.dot.setAttribute('cx', it.ax.toFixed(1));
      it.node.dot.setAttribute('cy', it.ay.toFixed(1));
      it.node.line.setAttribute('x1', it.ax.toFixed(1));
      it.node.line.setAttribute('y1', it.ay.toFixed(1));
      it.node.line.setAttribute('x2', anchorLineX.toFixed(1));
      it.node.line.setAttribute('y2', anchorLineY.toFixed(1));
      it.node.rect.setAttribute('x', bx.toFixed(1));
      it.node.rect.setAttribute('y', by.toFixed(1));
      it.node.rect.setAttribute('width', it.estW.toFixed(1));
      it.node.rect.setAttribute('height', String(pillH));
      it.node.text.setAttribute('x', (bx + it.estW * 0.5).toFixed(1));
      it.node.text.setAttribute('y', (by + 14.5).toFixed(1));
      it.node.text.setAttribute('text-anchor', 'middle');
    }
  }

  _resize() {
    if (!this._activeHost) return;
    const rect = this._activeHost.getBoundingClientRect();
    const w = Math.max(120, Math.floor(rect.width));
    const h = Math.max(120, Math.floor(rect.height));
    if (this.camera.aspect !== w / h) {
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    this.renderer.setSize(w, h, false);
    this._width = w;
    this._height = h;
    this._dirty = true;
  }

  _markDirty() {
    this._dirty = true;
    this._syncLoop();
  }

  _syncLoop() {
    const shouldRun =
      Boolean(this._active) &&
      !this._hidden &&
      this._inView &&
      !this._contextLost &&
      (this._active.animate || this._dragging || this._dampingActive || this._dirty);

    if (!shouldRun) {
      this._cancelRaf();
      this._publishPerf(
        !this._active
          ? 'idle'
          : this._hidden
            ? 'tab_hidden'
            : !this._inView
              ? 'offscreen'
              : this._contextLost
                ? 'context_lost'
                : 'idle_settled'
      );
      return;
    }

    if (!this._rafId) {
      this._lastTs = 0;
      this._rafId = requestAnimationFrame((ts) => this._step(ts));
      this._publishPerf('running');
    }
  }

  _cancelRaf() {
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = 0;
    }
    this._lastTs = 0;
  }

  _step(ts) {
    this._rafId = 0;
    if (!this._active || this._hidden || !this._inView || this._contextLost) {
      this._syncLoop();
      return;
    }
    const rawDt = this._lastTs > 0 ? (ts - this._lastTs) / 1000 : 0.016;
    this._lastTs = ts;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    this._renderFrame(dt);
    this._dirty = false;
    if (this._dampingActive && !this._dragging) {
      this._dampingActive = false;
    }
    this._syncLoop();
  }

  _renderFrame(dt) {
    if (!this._active) return;
    this._elapsed += dt;
    const state = this._active.store ? this._active.store.get() : {};

    const t0 = performance.now();
    // Hafif boşta sallanma (sürüklerken ve reduced-motion'da kapalı)
    if (!this._dragging && !this._reducedMotion && this._active.swayAmp > 0) {
      this._active.built.root.rotation.y = Math.sin(this._elapsed * 0.45) * this._active.swayAmp;
    }
    this._active.built.update?.(dt, state, this._elapsed);
    this.controls.update();
    const cpuUpdateMs = performance.now() - t0;

    this.renderer.render(this.scene, this.camera);
    const totalMs = performance.now() - t0;

    if (this._activeHud) {
      const ctx = this._hudCanvas.getContext('2d');
      if (ctx) {
        const hw = this._hudCanvas.width;
        const hh = this._hudCanvas.height;
        ctx.clearRect(0, 0, hw, hh);
        ctx.save();
        ctx.scale(2, 2);
        this._activeHud.draw(ctx, state, this._elapsed, hw / 2, hh / 2);
        ctx.restore();
      }
    }

    this._updateLabels(this._width || 640, this._height || 400, state);

    this._frameCount += 1;
    this._lastFrameMs = Number(totalMs.toFixed(3));
    const alpha = this._frameCount < 10 ? 1 / this._frameCount : 0.12;
    this._avgFrameMs = Number((this._avgFrameMs + (totalMs - this._avgFrameMs) * alpha).toFixed(3));
    this._avgCpuUpdateMs = Number(
      (this._avgCpuUpdateMs + (cpuUpdateMs - this._avgCpuUpdateMs) * alpha).toFixed(3)
    );
    this._lastStats.drawCalls = this.renderer.info.render.calls;
    this._publishPerf('running');
  }

  _publishPerf(reason) {
    if (typeof window === 'undefined') return;
    window.__aloftVisualPerf = {
      mode: '3d',
      activeId: this._active?.id || null,
      running: Boolean(this._rafId),
      pausedReason: this._rafId ? null : reason,
      frameCount: this._frameCount,
      lastFrameMs: this._lastFrameMs,
      avgFrameMs: this._avgFrameMs,
      cpuUpdateMs: this._avgCpuUpdateMs,
      drawCalls: this._lastStats.drawCalls,
      triangles: this._lastStats.triangles,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
      baselineGeometries: this._baselineGeos,
      baselineTextures: this._baselineTexs,
      webglContextsCreated: this._webglContextsCreated,
      contextLost: this._contextLost,
      reducedMotion: this._reducedMotion
    };
  }

  unmount() {
    this._cancelRaf();
    this._storeUnsub?.();
    this._storeUnsub = null;
    this._ctrlSyncs = [];
    if (this._activeHost) {
      this._ro?.unobserve(this._activeHost);
      this._activeHost = null;
    }
    if (this._active) {
      try {
        this._active.built.dispose?.();
      } catch {
        // Sessiz temizlik
      }
      this.scene.remove(this._active.built.root);
      disposeObject3D(this._active.built.root);
      this._active = null;
    }
    this._activeHud = null;
    this._hudCard.hidden = true;
    this._labelSvg.innerHTML = '';
    this._labelNodes = [];
    this.renderer.renderLists?.dispose?.();
    this._publishPerf('stopped');
  }

  dispose() {
    this.unmount();
    this._ro?.disconnect();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this._onVisibility);
    }
    this.renderer.domElement.removeEventListener('webglcontextlost', this._onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this._onContextRestored);
    this.controls.dispose();
    this._ground.geometry.dispose();
    this._ground.material.dispose();
    this._blob.geometry.dispose();
    this._blob.material.dispose();
    this._blobTex.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
