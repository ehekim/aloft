import * as THREE from 'three';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';

/**
 * CSS2DRenderer tabanlı hover bilgi kartı yöneticisi.
 * Etiket doğrudan sahneye eklenir (parça içine değil), böylece
 * parça `Box3` sınır hesaplamalarını etkilemez.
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

    this.titleEl = document.createElement('div');
    this.titleEl.className = 'part-label-title';

    this.descEl = document.createElement('div');
    this.descEl.className = 'part-label-desc';

    this.badgeEl = document.createElement('span');
    this.badgeEl.className = 'part-label-badge';
    this.badgeEl.textContent = 'Alt seviye · Tıkla';
    this.badgeEl.hidden = true;

    cardEl.append(this.titleEl, this.descEl, this.badgeEl);
    this.rootEl.append(dotEl, leaderSvg, cardEl);

    this.cssObject = new CSS2DObject(this.rootEl);
    this.cssObject.visible = false;
    this.scene.add(this.cssObject);

    this.activeObject = null;
    this._box = new THREE.Box3();
    this._center = new THREE.Vector3();
    this._anchor = new THREE.Vector3();
    this._ndc = new THREE.Vector3();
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

    this.activeObject = targetObject;
    this.titleEl.textContent = partData.ad;
    this.descEl.textContent = partData.aciklama;
    this.badgeEl.hidden = !hasChildren;
    this.cssObject.visible = true;
    this.rootEl.dataset.visible = 'true';
  }

  /**
   * Bilgi kartını yumuşakça gizler.
   */
  hide() {
    this.activeObject = null;
    this.rootEl.dataset.visible = 'false';
  }

  /**
   * Her karede bağlantı noktasını günceller ve CSS2D katmanını çizer.
   * @param {THREE.Camera} camera
   */
  update(camera) {
    if (this.activeObject) {
      this.activeObject.updateWorldMatrix(true, true);
      this._box.setFromObject(this.activeObject);

      if (!this._box.isEmpty()) {
        this._box.getCenter(this._center);
        this._anchor.set(this._center.x, this._box.max.y, this._center.z);
        this.cssObject.position.copy(this._anchor);

        // Ekranın sağ kenarına yakınsa kartı sola çevir
        this._ndc.copy(this._anchor).project(camera);
        this.rootEl.classList.toggle('flip-left', this._ndc.x > 0.32);
      }
    }

    this.labelRenderer.render(this.scene, camera);
  }

  resize(width, height) {
    if (width <= 0 || height <= 0) return;
    this.labelRenderer.setSize(width, height);
  }

  dispose() {
    this.scene.remove(this.cssObject);
    if (this.labelRenderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.labelRenderer.domElement);
    }
  }
}
