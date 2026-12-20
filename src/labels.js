import * as THREE from 'three';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { HOVER_CONFIG } from './config/appConfig.js';

// VR world-space etiket boyutları (referans 0.70 m mesafede ~2.2 cm başlık yüksekliği)
const VR_REF_DIST_M = 0.7;
const VR_CARD_WIDTH_M = 0.3;
const VR_CARD_HEIGHT_M = 0.132;
const VR_CANVAS_W = 640;
const VR_CANVAS_H = 280;
const VR_TITLE_FONT_PX = 48; // 48 / 280 * 0.132 m ≈ 0.0226 m (~2.26 cm)

/**
 * Verilen mesafede VR etiketinin fiziksel genişlik, yükseklik ve başlık yazı boyutunu hesaplar.
 */
export function computeVRLabelMetrics(distanceMeters = VR_REF_DIST_M, labelScaleMultiplier = 1.0) {
  const scale = THREE.MathUtils.clamp(distanceMeters / VR_REF_DIST_M, 0.75, 2.4);
  const mult = THREE.MathUtils.clamp(
    Number.isFinite(Number(labelScaleMultiplier)) ? Number(labelScaleMultiplier) : 1.0,
    0.8,
    1.5
  );
  const cardWidthM = VR_CARD_WIDTH_M * scale * mult;
  const cardHeightM = VR_CARD_HEIGHT_M * scale * mult;
  const titleHeightM = (VR_TITLE_FONT_PX / VR_CANVAS_H) * cardHeightM;
  return { scale, mult, cardWidthM, cardHeightM, titleHeightM };
}

function wrapCanvasText(ctx, text, maxWidth) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * CSS2DRenderer (masaüstü) ve world-space Sprite (WebXR/VR) tabanlı
 * hover bilgi kartı yöneticisi.
 */
export class LabelManager {
  /**
   * @param {HTMLElement} container
   * @param {THREE.Scene} scene
   */
  constructor(container, scene) {
    this.container = container;
    this.scene = scene;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.labelRenderer = new CSS2DRenderer();
    this.labelRenderer.setSize(width, height);
    this.labelRenderer.domElement.style.position = 'absolute';
    this.labelRenderer.domElement.style.inset = '0';
    this.labelRenderer.domElement.style.pointerEvents = 'none';
    this.labelRenderer.domElement.style.zIndex = '10';
    container.appendChild(this.labelRenderer.domElement);

    // Tekil yeniden kullanılabilir etiket DOM yapısı
    this.rootEl = document.createElement('div');
    this.rootEl.className = 'part-label';
    this.rootEl.dataset.visible = 'false';

    const dotEl = document.createElement('span');
    dotEl.className = 'part-label-dot';

    const svgNS = 'http://www.w3.org/2000/svg';
    const leaderSvg = document.createElementNS(svgNS, 'svg');
    leaderSvg.setAttribute('class', 'part-label-leader');
    leaderSvg.setAttribute('width', '84');
    leaderSvg.setAttribute('height', '56');
    leaderSvg.setAttribute('viewBox', '0 0 84 56');
    const polyline = document.createElementNS(svgNS, 'polyline');
    polyline.setAttribute('points', '1,55 34,12 83,12');
    leaderSvg.appendChild(polyline);

    const cardEl = document.createElement('div');
    cardEl.className = 'part-label-card';
    this.cardEl = cardEl;

    this.titleEl = document.createElement('div');
    this.titleEl.className = 'part-label-title';

    this.descEl = document.createElement('div');
    this.descEl.className = 'part-label-desc';

    this.badgeEl = document.createElement('span');
    this.badgeEl.className = 'part-label-badge';
    this.badgeEl.textContent = 'Alt seviyeyi aç · Tıkla';
    this.badgeEl.hidden = true;

    cardEl.append(this.titleEl, this.descEl, this.badgeEl);
    this.rootEl.append(dotEl, leaderSvg, cardEl);

    this.cssObject = new CSS2DObject(this.rootEl);
    this.cssObject.visible = false;
    this.scene.add(this.cssObject);

    this.activeObject = null;
    this.xrMode = false;
    this.xrLabelScale = 1.0;
    this._hiding = false;
    this._hideTimer = null;
    this._vrOpacity = 0;
    this._viewportWidth = width;
    this._viewportHeight = height;
    this._smoothAnchor = new THREE.Vector3();
    this._hasSmoothAnchor = false;
    this._box = new THREE.Box3();
    this._center = new THREE.Vector3();
    this._anchor = new THREE.Vector3();
    this._ndc = new THREE.Vector3();
    this._cardPos = new THREE.Vector3();
    this._camWorldPos = new THREE.Vector3();

    // --- WebXR / VR World-Space Bilgi Kartı (Sprite + İnce Çizgi) ---
    this.vrGroup = new THREE.Group();
    this.vrGroup.name = '__vr_label_group__';
    this.vrGroup.visible = false;

    this._vrCanvas = document.createElement('canvas');
    this._vrCanvas.width = VR_CANVAS_W;
    this._vrCanvas.height = VR_CANVAS_H;
    this._vrCtx = this._vrCanvas.getContext('2d');
    this._vrTexture = new THREE.CanvasTexture(this._vrCanvas);
    this._vrTexture.colorSpace = THREE.SRGBColorSpace;

    const spriteMat = new THREE.SpriteMaterial({
      map: this._vrTexture,
      transparent: true,
      depthTest: false,
      depthWrite: false
    });
    this._vrSprite = new THREE.Sprite(spriteMat);
    this._vrSprite.renderOrder = 999;

    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.08, 0)
    ]);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x2c3e50,
      transparent: true,
      opacity: 0.65,
      depthTest: false
    });
    this._vrLine = new THREE.Line(lineGeo, lineMat);
    this._vrLine.renderOrder = 998;

    this.vrGroup.add(this._vrLine, this._vrSprite);
    this.scene.add(this.vrGroup);

    // Faz 3 (en kötü senaryo) için toplu world-space etiket grubu
    this.vrBulkGroup = new THREE.Group();
    this.vrBulkGroup.name = '__vr_bulk_labels__';
    this.vrBulkGroup.visible = false;
    this._vrBulkItems = [];
    this.scene.add(this.vrBulkGroup);
  }

  /**
   * XR benchmark Faz 3 için aktif tüm parçaların world-space kartlarını aynı anda gösterir.
   * @param {Array<{ partData: object, object3D: THREE.Object3D, hasChildren?: boolean }>} entries
   * @param {THREE.Camera} camera
   */
  showAllXRLabels(entries, camera) {
    this.clearAllXRLabels();
    if (!Array.isArray(entries) || entries.length === 0) return;

    camera?.getWorldPosition?.(this._camWorldPos);
    const box = new THREE.Box3();
    const center = new THREE.Vector3();

    for (const entry of entries) {
      if (!entry?.partData || !entry?.object3D) continue;
      entry.object3D.updateWorldMatrix(true, true);
      box.setFromObject(entry.object3D);
      if (box.isEmpty()) continue;
      box.getCenter(center);

      const canvas = document.createElement('canvas');
      canvas.width = VR_CANVAS_W;
      canvas.height = VR_CANVAS_H;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const prevCtx = this._vrCtx;
        const prevTex = this._vrTexture;
        this._vrCtx = ctx;
        this._vrTexture = { needsUpdate: false };
        this._drawVRCard(entry.partData, Boolean(entry.hasChildren));
        this._vrCtx = prevCtx;
        this._vrTexture = prevTex;
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        depthTest: false,
        depthWrite: false
      });
      const sprite = new THREE.Sprite(mat);
      const anchor = new THREE.Vector3(center.x, box.max.y, center.z);
      const dist = camera ? this._camWorldPos.distanceTo(anchor) : VR_REF_DIST_M;
      const metrics = computeVRLabelMetrics(dist, this.xrLabelScale);
      sprite.position.set(anchor.x, anchor.y + 0.045 + metrics.cardHeightM * 0.45, anchor.z);
      sprite.scale.set(metrics.cardWidthM * 0.85, metrics.cardHeightM * 0.85, 1);
      sprite.renderOrder = 995;

      this.vrBulkGroup.add(sprite);
      this._vrBulkItems.push({ sprite, tex, mat });
    }

    this.vrBulkGroup.visible = true;
  }

  /**
   * Toplu world-space etiketleri ve GPU dokularını temizler.
   */
  clearAllXRLabels() {
    for (const item of this._vrBulkItems) {
      this.vrBulkGroup.remove(item.sprite);
      item.tex?.dispose?.();
      item.mat?.dispose?.();
    }
    this._vrBulkItems = [];
    if (this.vrBulkGroup) this.vrBulkGroup.visible = false;
  }

  /**
   * XR world-space etiket modunu açar/kapatır.
   * @param {boolean} active
   */
  setXRMode(active) {
    this.xrMode = Boolean(active);
    if (this.xrMode) {
      this.labelRenderer.domElement.style.display = 'none';
      this.cssObject.visible = false;
      this.vrGroup.visible = Boolean(this.activeObject);
    } else {
      this.vrGroup.visible = false;
      this.labelRenderer.domElement.style.display = '';
      if (this.activeObject) {
        this.cssObject.visible = true;
      }
    }
  }

  _drawVRCard(partData, hasChildren) {
    const ctx = this._vrCtx;
    if (!ctx) return;
    const w = VR_CANVAS_W;
    const h = VR_CANVAS_H;
    ctx.clearRect(0, 0, w, h);

    // Yarı saydam kırık beyaz yuvarlatılmış kart
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.strokeStyle = 'rgba(30, 30, 28, 0.18)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(10, 10, w - 20, h - 20, 28);
    ctx.fill();
    ctx.stroke();

    // Başlık (~2.26 cm @ 0.70 m)
    ctx.fillStyle = '#1e1e1c';
    ctx.font = `600 ${VR_TITLE_FONT_PX}px "Segoe UI", system-ui, sans-serif`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(partData.ad || '', 36, 32, w - 72);

    // Açıklama (en fazla 3 satır)
    ctx.fillStyle = '#3f3f3b';
    ctx.font = '400 28px "Segoe UI", system-ui, sans-serif';
    const lines = wrapCanvasText(ctx, partData.aciklama || '', w - 72).slice(0, 3);
    lines.forEach((ln, idx) => {
      ctx.fillText(ln, 36, 100 + idx * 36);
    });

    if (hasChildren) {
      ctx.fillStyle = 'rgba(59, 126, 161, 0.16)';
      ctx.beginPath();
      ctx.roundRect(36, h - 62, 232, 36, 18);
      ctx.fill();
      ctx.fillStyle = '#1f5c7d';
      ctx.font = '600 20px "Segoe UI", system-ui, sans-serif';
      ctx.fillText('Alt seviye · Pinch', 56, h - 54);
    }

    this._vrTexture.needsUpdate = true;
  }

  /**
   * Bilgi kartını belirtilen parça üzerinde gösterir.
   * @param {{ ad: string, aciklama: string }} partData
   * @param {THREE.Object3D} targetObject
   * @param {boolean} hasChildren
   */
  show(partData, targetObject, hasChildren = false) {
    if (!partData || !targetObject) {
      this.hide();
      return;
    }

    if (this._hideTimer) {
      clearTimeout(this._hideTimer);
      this._hideTimer = null;
    }
    this._hiding = false;
    if (this.activeObject !== targetObject) {
      this._hasSmoothAnchor = false;
    }

    this.activeObject = targetObject;
    this.titleEl.textContent = partData.ad;
    this.descEl.textContent = partData.aciklama;
    this.badgeEl.hidden = !hasChildren;

    if (this.xrMode) {
      this._drawVRCard(partData, hasChildren);
      this._vrOpacity = 1;
      this._vrSprite.material.opacity = 1;
      this._vrLine.material.opacity = 0.65;
      this.vrGroup.visible = true;
      this.cssObject.visible = false;
    } else {
      this.cssObject.visible = true;
      this.vrGroup.visible = false;
      this.rootEl.dataset.visible = 'true';
    }
  }

  /**
   * Bilgi kartını 250 ms yumuşak solmayla gizler.
   * @param {{ immediate?: boolean }} [opts]
   */
  hide({ immediate = false } = {}) {
    if (this._hideTimer) {
      clearTimeout(this._hideTimer);
      this._hideTimer = null;
    }

    if (immediate) {
      this.activeObject = null;
      this._hiding = false;
      this._hasSmoothAnchor = false;
      this._vrOpacity = 0;
      this.rootEl.dataset.visible = 'false';
      this.cssObject.visible = false;
      this.vrGroup.visible = false;
      return;
    }

    if (!this.activeObject) return;
    this._hiding = true;
    this.rootEl.dataset.visible = 'false';

    if (!this.xrMode) {
      const fadeMs = Number(HOVER_CONFIG.labelFadeOutMs ?? 250);
      this._hideTimer = setTimeout(() => {
        this._hideTimer = null;
        if (this._hiding) {
          this.activeObject = null;
          this._hasSmoothAnchor = false;
          this.cssObject.visible = false;
          this._hiding = false;
        }
      }, fadeMs);
    }
  }

  /**
   * Her karede düşük geçiren filtreli bağlantı noktasını günceller.
   * Ekran kenarına taşmayı önler; XR modunda CSS2DRenderer atlanır.
   * @param {THREE.Camera} camera
   * @param {number} [dt=1/60]
   */
  update(camera, dt = 1 / 60) {
    const safeDt = Math.min(Math.max(dt, 0), 0.05);

    if (this.xrMode && this._hiding) {
      const fadeSec = Math.max(0.05, Number(HOVER_CONFIG.labelFadeOutMs ?? 250) / 1000);
      this._vrOpacity = Math.max(0, this._vrOpacity - safeDt / fadeSec);
      this._vrSprite.material.opacity = this._vrOpacity;
      this._vrLine.material.opacity = 0.65 * this._vrOpacity;
      if (this._vrOpacity <= 0.001) {
        this.vrGroup.visible = false;
        this.activeObject = null;
        this._hasSmoothAnchor = false;
        this._hiding = false;
        return;
      }
    }

    if (this.activeObject) {
      this.activeObject.updateWorldMatrix(true, true);
      this._box.setFromObject(this.activeObject);

      if (!this._box.isEmpty()) {
        this._box.getCenter(this._center);
        this._anchor.set(this._center.x, this._box.max.y, this._center.z);

        // Bağlantı noktasını düşük geçiren filtreyle sabitle
        if (!this._hasSmoothAnchor) {
          this._smoothAnchor.copy(this._anchor);
          this._hasSmoothAnchor = true;
        } else {
          const alpha = 1 - Math.exp(-Number(HOVER_CONFIG.labelAnchorSmoothHz ?? 10) * safeDt);
          this._smoothAnchor.lerp(this._anchor, alpha);
        }

        if (this.xrMode) {
          camera.getWorldPosition(this._camWorldPos);
          const dist = this._camWorldPos.distanceTo(this._smoothAnchor);
          const metrics = computeVRLabelMetrics(dist, this.xrLabelScale);

          this._cardPos.set(
            this._smoothAnchor.x,
            this._smoothAnchor.y + 0.08 * metrics.scale + metrics.cardHeightM * 0.5,
            this._smoothAnchor.z
          );
          this._vrSprite.position.copy(this._cardPos);
          this._vrSprite.scale.set(metrics.cardWidthM, metrics.cardHeightM, 1);

          const posAttr = this._vrLine.geometry.getAttribute('position');
          posAttr.setXYZ(0, this._smoothAnchor.x, this._smoothAnchor.y, this._smoothAnchor.z);
          posAttr.setXYZ(
            1,
            this._cardPos.x,
            this._cardPos.y - metrics.cardHeightM * 0.45,
            this._cardPos.z
          );
          posAttr.needsUpdate = true;
          this.vrGroup.visible = true;
          return;
        }

        this.cssObject.position.copy(this._smoothAnchor);

        // Ekranın sağ kenarına yakınsa kartı sola çevir ve kenara taşmayı engelle
        this._ndc.copy(this._smoothAnchor).project(camera);
        const flipLeft = this._ndc.x > 0.32;
        this.rootEl.classList.toggle('flip-left', flipLeft);

        const vw = this._viewportWidth || window.innerWidth;
        const vh = this._viewportHeight || window.innerHeight;
        const margin = Number(HOVER_CONFIG.labelViewportMarginPx ?? 14);
        const sx = (this._ndc.x * 0.5 + 0.5) * vw;
        const sy = (-this._ndc.y * 0.5 + 0.5) * vh;
        const cardW = this.cardEl?.offsetWidth || 272;
        const cardH = this.cardEl?.offsetHeight || 104;
        const offsetX = 82;
        const offsetY = 26;

        let shiftX = 0;
        if (!flipLeft) {
          const rightEdge = sx + offsetX + cardW;
          const leftEdge = sx + offsetX;
          if (rightEdge > vw - margin) shiftX = vw - margin - rightEdge;
          else if (leftEdge < margin) shiftX = margin - leftEdge;
        } else {
          const leftEdge = sx - offsetX - cardW;
          const rightEdge = sx - offsetX;
          if (leftEdge < margin) shiftX = -(margin - leftEdge);
          else if (rightEdge > vw - margin) shiftX = rightEdge - (vw - margin);
        }

        let shiftY = 0;
        const topEdge = sy - offsetY - cardH;
        const bottomEdge = sy - offsetY;
        if (topEdge < margin) shiftY = -(margin - topEdge);
        else if (bottomEdge > vh - margin) shiftY = bottomEdge - (vh - margin);

        this.rootEl.style.setProperty('--card-shift-x', `${Math.round(shiftX)}px`);
        this.rootEl.style.setProperty('--card-shift-y', `${Math.round(shiftY)}px`);
      }
    }

    if (!this.xrMode) {
      this.labelRenderer.render(this.scene, camera);
    }
  }

  /**
   * XR etiket boyut çarpanını ayarlar (0.8..1.5, varsayılan 1.0).
   */
  setXRLabelScale(mult = 1.0) {
    this.xrLabelScale = THREE.MathUtils.clamp(
      Number.isFinite(Number(mult)) ? Number(mult) : 1.0,
      0.8,
      1.5
    );
    return this.xrLabelScale;
  }

  resize(width, height) {
    if (width <= 0 || height <= 0) return;
    this._viewportWidth = width;
    this._viewportHeight = height;
    this.labelRenderer.setSize(width, height);
  }

  dispose() {
    if (this._hideTimer) {
      clearTimeout(this._hideTimer);
      this._hideTimer = null;
    }
    this.clearAllXRLabels();
    this.scene.remove(this.vrBulkGroup);
    this.scene.remove(this.cssObject);
    this.scene.remove(this.vrGroup);
    this._vrTexture?.dispose?.();
    this._vrSprite?.material?.dispose?.();
    this._vrLine?.geometry?.dispose?.();
    this._vrLine?.material?.dispose?.();
    if (this.labelRenderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.labelRenderer.domElement);
    }
  }
}
