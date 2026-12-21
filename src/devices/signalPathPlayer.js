/**
 * Aloft — 3B Sinyal Yolu Animasyonu (SignalPathPlayer)
 *
 * Parça merkezleri arasında ince tüp + akan darbe küreleri çizer.
 * `kind: "radio"` segmentleri kesikli yay (dashed line) olarak gösterilir.
 * `prefers-reduced-motion` aktifse animasyon yerine statik çizgi gösterir.
 */

import * as THREE from 'three';

const SEGMENT_COLORS = {
  power: 0xc2711f,
  data: 0x2c6482,
  signal: 0x2c6482,
  radio: 0x5c4ea6,
  mechanical: 0x3b7a57,
  sensor: 0x2f7d7d
};

export class SignalPathPlayer {
  constructor({ scene, rootEl = document.body } = {}) {
    this.scene = scene;
    this.rootEl = rootEl;

    this.group = new THREE.Group();
    this.group.name = '__signal_path_player__';
    this.group.visible = false;
    this.scene?.add(this.group);

    this._path = null;
    this._partNodes = null;
    this._segmentObjs = [];
    this._activeStep = 0;
    this._playing = false;
    this._active = false;
    this._phase = 0;
    this._stepElapsed = 0;
    this._reducedMotion = false;
    try {
      this._reducedMotion = Boolean(
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      );
    } catch {
      this._reducedMotion = false;
    }

    this._barEl = null;
    this._titleEl = null;
    this._descEl = null;
    this._counterEl = null;
    this._playBtn = null;
    this._buildBar();
  }

  _buildBar() {
    if (typeof document === 'undefined' || !this.rootEl) return;
    const bar = document.createElement('div');
    bar.className = 'signal-bar';
    bar.hidden = true;
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Sinyal yolu');

    const textWrap = document.createElement('div');
    textWrap.className = 'signal-bar-text';
    this._titleEl = document.createElement('div');
    this._titleEl.className = 'signal-bar-title';
    this._descEl = document.createElement('div');
    this._descEl.className = 'signal-bar-desc';
    textWrap.append(this._titleEl, this._descEl);

    const controls = document.createElement('div');
    controls.className = 'signal-bar-controls';
    this._counterEl = document.createElement('span');
    this._counterEl.className = 'signal-bar-counter';

    const btnPrev = document.createElement('button');
    btnPrev.type = 'button';
    btnPrev.className = 'signal-bar-btn';
    btnPrev.textContent = 'Önceki';
    btnPrev.addEventListener('click', () => this.prev());

    this._playBtn = document.createElement('button');
    this._playBtn.type = 'button';
    this._playBtn.className = 'signal-bar-btn';
    this._playBtn.textContent = 'Duraklat';
    this._playBtn.addEventListener('click', () => this.togglePlay());

    const btnNext = document.createElement('button');
    btnNext.type = 'button';
    btnNext.className = 'signal-bar-btn';
    btnNext.textContent = 'Sonraki';
    btnNext.addEventListener('click', () => this.next());

    const btnClose = document.createElement('button');
    btnClose.type = 'button';
    btnClose.className = 'signal-bar-btn';
    btnClose.textContent = 'Kapat';
    btnClose.addEventListener('click', () => this.stop());

    controls.append(this._counterEl, btnPrev, this._playBtn, btnNext, btnClose);
    bar.append(textWrap, controls);
    this.rootEl.appendChild(bar);
    this._barEl = bar;
  }

  isActive() {
    return this._active;
  }

  start(pathDef, partNodes, options = {}) {
    this._clearMeshes();
    if (!pathDef || !Array.isArray(pathDef.steps) || pathDef.steps.length === 0) {
      this.stop();
      return;
    }
    this._path = pathDef;
    this._partNodes = partNodes || new Map();
    this._activeStep = Math.max(0, Math.min(options.step || 0, pathDef.steps.length - 1));
    this._playing = options.autoPlay !== false && !this._reducedMotion;
    this._active = true;
    this._phase = 0;
    this._stepElapsed = 0;
    this.group.visible = true;

    this._rebuildGeometry();
    this._renderBar(options.hideBar === true);
  }

  setStep(index) {
    if (!this._path) return;
    const len = this._path.steps.length;
    this._activeStep = ((index % len) + len) % len;
    this._stepElapsed = 0;
    this._updateSegmentHighlight();
    this._renderBar(this._barEl?.hidden === true);
  }

  next() {
    if (!this._path) return;
    this.setStep(this._activeStep + 1);
  }

  prev() {
    if (!this._path) return;
    this.setStep(this._activeStep - 1);
  }

  togglePlay() {
    this._playing = !this._playing;
    if (this._playBtn) {
      this._playBtn.textContent = this._playing ? 'Duraklat' : 'Oynat';
    }
  }

  stop() {
    this._active = false;
    this._playing = false;
    this._path = null;
    this._clearMeshes();
    this.group.visible = false;
    if (this._barEl) this._barEl.hidden = true;
  }

  _getNodeWorldCenter(id) {
    const obj = this._partNodes?.get(id);
    if (!obj) return null;
    obj.updateWorldMatrix(true, false);
    const box = new THREE.Box3().setFromObject(obj);
    if (box.isEmpty()) {
      const p = new THREE.Vector3();
      obj.getWorldPosition(p);
      return p;
    }
    const c = new THREE.Vector3();
    box.getCenter(c);
    return c;
  }

  _rebuildGeometry() {
    this._clearMeshes();
    if (!this._path) return;

    const steps = this._path.steps;
    for (let i = 0; i < steps.length; i++) {
      const step = steps[i];
      const pA = this._getNodeWorldCenter(step.from);
      const pB = this._getNodeWorldCenter(step.to);
      if (!pA || !pB || pA.distanceTo(pB) < 1e-4) continue;

      const kind = step.kind || 'data';
      const color = SEGMENT_COLORS[kind] || SEGMENT_COLORS.data;
      const mid = new THREE.Vector3().addVectors(pA, pB).multiplyScalar(0.5);
      const dist = pA.distanceTo(pB);
      mid.y += kind === 'radio' ? Math.max(0.45, dist * 0.32) : Math.min(0.28, dist * 0.14);

      const curve = new THREE.QuadraticBezierCurve3(pA, mid, pB);
      let lineObj;
      let lineMat;

      if (kind === 'radio') {
        const pts = curve.getPoints(36);
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        lineMat = new THREE.LineDashedMaterial({
          color,
          transparent: true,
          opacity: 0.45,
          dashSize: 0.16,
          gapSize: 0.11,
          depthTest: false
        });
        lineObj = new THREE.Line(geo, lineMat);
        lineObj.computeLineDistances();
      } else {
        const geo = new THREE.TubeGeometry(curve, 24, 0.018, 6, false);
        lineMat = new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.42,
          depthTest: false
        });
        lineObj = new THREE.Mesh(geo, lineMat);
      }
      lineObj.renderOrder = 25;
      this.group.add(lineObj);

      const beadGeo = new THREE.SphereGeometry(kind === 'radio' ? 0.048 : 0.042, 10, 8);
      const beadMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.9,
        depthTest: false
      });
      const bead = new THREE.Mesh(beadGeo, beadMat);
      bead.renderOrder = 26;
      bead.position.copy(curve.getPointAt(0.5));
      this.group.add(bead);

      this._segmentObjs.push({ stepIndex: i, kind, curve, lineObj, lineMat, bead, beadMat });
    }

    this._updateSegmentHighlight();
  }

  _updateSegmentHighlight() {
    for (const seg of this._segmentObjs) {
      const isCurrent = seg.stepIndex === this._activeStep;
      const isPast = seg.stepIndex < this._activeStep;
      seg.lineMat.opacity = isCurrent ? 0.96 : isPast ? 0.52 : 0.2;
      seg.bead.visible = isCurrent;
      seg.beadMat.opacity = isCurrent ? 0.98 : 0;
    }
  }

  _renderBar(hideBar = false) {
    if (!this._barEl || !this._path) return;
    if (hideBar) {
      this._barEl.hidden = true;
      return;
    }
    const step = this._path.steps[this._activeStep];
    this._barEl.hidden = false;
    if (this._titleEl) {
      this._titleEl.textContent = step?.label || this._path.ad || 'Sinyal yolu';
    }
    if (this._descEl) {
      this._descEl.textContent = step?.desc || '';
    }
    if (this._counterEl) {
      this._counterEl.textContent = `${this._activeStep + 1} / ${this._path.steps.length}`;
    }
    if (this._playBtn) {
      this._playBtn.textContent = this._playing ? 'Duraklat' : 'Oynat';
    }
  }

  update(dt, partNodes) {
    if (!this._active || !this._path) return;
    if (partNodes && partNodes !== this._partNodes) {
      this._partNodes = partNodes;
    }
    const safeDt = Math.min(Math.max(dt || 0, 0), 0.05);

    if (this._reducedMotion) {
      for (const seg of this._segmentObjs) {
        if (seg.stepIndex === this._activeStep) {
          seg.bead.position.copy(seg.curve.getPointAt(0.5));
        }
      }
      return;
    }

    this._phase = (this._phase + safeDt * 0.85) % 1;
    for (const seg of this._segmentObjs) {
      if (seg.stepIndex !== this._activeStep) continue;
      seg.bead.position.copy(seg.curve.getPointAt(this._phase));
    }

    if (this._playing) {
      this._stepElapsed += safeDt;
      if (this._stepElapsed >= 2.6) {
        this._stepElapsed = 0;
        this.next();
      }
    }
  }

  _clearMeshes() {
    for (const seg of this._segmentObjs) {
      this.group.remove(seg.lineObj);
      this.group.remove(seg.bead);
      seg.lineObj.geometry?.dispose?.();
      seg.lineMat?.dispose?.();
      seg.bead.geometry?.dispose?.();
      seg.beadMat?.dispose?.();
    }
    this._segmentObjs = [];
  }

  dispose() {
    this.stop();
    if (this.scene) {
      this.scene.remove(this.group);
    }
    this._barEl?.remove?.();
    this._barEl = null;
  }
}
