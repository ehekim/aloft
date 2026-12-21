/**
 * Aloft — Dersler 3B Sahne Köprüsü ve Örnekleme Kancası
 *
 * Soyut adımlarda tam ESP32 kartını gizler; `kisa_ornekleme` adımlarında
 * yalnızca belirtilen parça veya mini grup yumuşakça stüdyoya gelir.
 * Çıkışta tüm görünürlük ve dönüşüm değerleri eksiksiz geri yüklenir.
 */

import * as THREE from 'three';

const PATH_COLORS = {
  power: 0xd97706, // sıcak kehribar (güç)
  data: 0x2c6482, // stüdyo mavisi (veri)
  gpio: 0x2f855a // yumuşak yeşil (GPIO)
};

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

export class LessonSceneBridge {
  constructor({ scene, rootGroup, partNodes, explodeController, sceneCtx, frameCurrentLevel }) {
    this.scene = scene;
    this.rootGroup = rootGroup || null;
    this.partNodes = partNodes;
    this.explodeController = explodeController;
    this.sceneCtx = sceneCtx;
    this.frameCurrentLevel = frameCurrentLevel;

    this._pathGroup = new THREE.Group();
    this._pathGroup.name = '__lesson_signal_path__';
    this._pathGroup.visible = false;
    this.scene.add(this._pathGroup);

    this._tubeMesh = null;
    this._beads = [];
    this._curve = null;
    this._pathTime = 0;
    this._reassembleTimer = null;
    this._highlightedId = null;
    this._onExternalHighlight = null;

    // Örnekleme durumu ve geri alınabilir görünürlük anlık görüntüsü
    this._visibilitySnapshot = null;
    this._sampleActive = false;
    this._sampledPartIds = [];
    this._entryTween = null;
  }

  setHighlightCallback(fn) {
    this._onExternalHighlight = fn;
  }

  /**
   * Aktif cihaz değiştiğinde köprü hedefini günceller (visibility snapshot sıfırlanır).
   */
  setSceneTarget({ rootGroup, partNodes, explodeController }) {
    this._clearEntryTween();
    this.clearPath();
    this.highlight(null);
    this._visibilitySnapshot = null;
    this._sampleActive = false;
    this._sampledPartIds = [];
    this.rootGroup = rootGroup || null;
    this.partNodes = partNodes || new Map();
    this.explodeController = explodeController || this.explodeController;
  }

  _snapshotBoardVisibility() {
    if (!this.rootGroup || this._visibilitySnapshot) return;
    const snap = new Map();
    this.rootGroup.traverse((obj) => {
      snap.set(obj, obj.visible);
    });
    this._visibilitySnapshot = snap;
  }

  _restoreVisibilityFromSnapshot() {
    if (!this.rootGroup || !this._visibilitySnapshot) return;
    this._visibilitySnapshot.forEach((origVisible, obj) => {
      obj.visible = origVisible;
    });
  }

  _clearEntryTween() {
    if (!this._entryTween) return;
    const { obj, baseScale, baseY } = this._entryTween;
    if (obj) {
      obj.scale.copy(baseScale);
      obj.position.y = baseY;
    }
    this._entryTween = null;
  }

  /**
   * Soyut bloklarda ESP32 modelini tamamen gizler.
   */
  hideBoard() {
    this._clearEntryTween();
    this.clearPath();
    this.highlight(null);
    this._snapshotBoardVisibility();
    if (this.rootGroup) {
      this.rootGroup.visible = false;
    }
    this._sampleActive = false;
    this._sampledPartIds = [];
  }

  /**
   * Derslerden çıkıldığında veya tam kart gerektiğinde tüm modeli eski haline getirir.
   */
  restoreFullBoard() {
    this._clearEntryTween();
    this.clearPath();
    this.highlight(null);
    this._restoreVisibilityFromSnapshot();
    this._visibilitySnapshot = null;
    if (this.rootGroup) {
      this.rootGroup.visible = true;
    }
    this._sampleActive = false;
    this._sampledPartIds = [];
  }

  /**
   * `kisa_ornekleme` adımlarında ilgili parça veya mini grubu yumuşakça sahneye getirir.
   */
  enterSample(ornekleme = {}) {
    this._clearEntryTween();
    this.clearPath();
    this._snapshotBoardVisibility();

    const mod = ornekleme.mod || 'single';
    const partIds = Array.isArray(ornekleme.partIds) ? ornekleme.partIds : [];
    const focusId = ornekleme.focusId || partIds[0] || null;

    // İzin verilen düğümleri izole etmeden önce tüm kartı temiz başlangıç konumuna çek
    if (this.explodeController) {
      this.explodeController.jumpToLevel(this.explodeController.rootId);
      if (ornekleme.explode) {
        this.explodeController.explode(this.explodeController.rootId);
      } else {
        this.explodeController.collapse(this.explodeController.rootId);
      }
    }

    if (mod === 'board') {
      this._restoreVisibilityFromSnapshot();
      if (this.rootGroup) this.rootGroup.visible = true;
      this._sampleActive = true;
      this._sampledPartIds = partIds.slice();
      if (ornekleme.reassemble) {
        this.reassemble();
      } else {
        this.frameCurrentLevel?.();
      }
      return;
    }

    // single / mini izolasyonu
    if (this.rootGroup) {
      const keepObjects = new Set();
      keepObjects.add(this.rootGroup);

      for (const pid of partIds) {
        const node = this.partNodes.get(pid);
        if (!node) continue;
        // Atalar (rootGroup'a kadar) görünür olmalı
        let p = node;
        while (p && p !== this.rootGroup) {
          keepObjects.add(p);
          p = p.parent;
        }
        // Düğümün kendi alt çocukları görünür olmalı
        node.traverse((child) => keepObjects.add(child));
      }

      // Doğrudan atanmış gövde mesh'lerini (ör. modül alt plakası) koru
      for (const obj of Array.from(keepObjects)) {
        if (obj === this.rootGroup) continue;
        for (const child of obj.children || []) {
          if (child.isMesh && !child.userData?.partId) {
            keepObjects.add(child);
          }
        }
      }

      this.rootGroup.traverse((obj) => {
        obj.visible = keepObjects.has(obj);
      });
      this.rootGroup.visible = true;
    }

    this._sampleActive = true;
    this._sampledPartIds = partIds.slice();

    const targetObj = focusId ? this.partNodes.get(focusId) : null;
    if (targetObj) {
      this._entryTween = {
        obj: targetObj,
        baseScale: targetObj.scale.clone(),
        baseY: targetObj.position.y,
        elapsed: 0,
        duration: 0.38
      };
      targetObj.scale.copy(this._entryTween.baseScale).multiplyScalar(0.88);
      targetObj.position.y = this._entryTween.baseY - 0.14;
      this.highlight(focusId);

      // Odak kutusunu tüm görünür örnek grubundan hesapla
      const box = new THREE.Box3();
      for (const pid of partIds) {
        const o = this.partNodes.get(pid);
        if (!o) continue;
        o.updateWorldMatrix(true, true);
        box.expandByObject(o);
      }
      if (!box.isEmpty()) {
        this.sceneCtx.frameBoundingBox(box, { fillRatio: 0.5 });
      } else {
        this.sceneCtx.focusOnObject(targetObj, 0.52);
      }
    }

    if (ornekleme.showPath && Array.isArray(ornekleme.showPath.partIds)) {
      this.showPath(ornekleme.showPath);
    }
  }

  exitSample() {
    this.hideBoard();
  }

  getSampleState() {
    return {
      esp32Visible: Boolean(this.rootGroup?.visible),
      sampleActive: this._sampleActive,
      sampledPartIds: this._sampledPartIds.slice()
    };
  }

  /**
   * Bir komutu veya komut listesini sırayla uygular.
   */
  runCommands(commands = []) {
    if (!Array.isArray(commands)) return;
    for (const cmd of commands) {
      if (!cmd || typeof cmd !== 'object') continue;
      if (cmd.cmd === 'focus') this.focus(cmd.partId);
      else if (cmd.cmd === 'highlight') this.highlight(cmd.partId);
      else if (cmd.cmd === 'setExplode') this.setExplode(cmd.mode, cmd.levelId);
      else if (cmd.cmd === 'showPath') this.showPath(cmd);
      else if (cmd.cmd === 'clearPath') this.clearPath();
      else if (cmd.cmd === 'reassemble') this.reassemble(cmd.order);
      else if (cmd.cmd === 'reset') this.reset();
    }
  }

  _ensurePartAccessible(partId) {
    if (!partId || !this.explodeController) return;
    const partData = this.explodeController.getPartData(partId);
    if (!partData) return;

    const subParents = ['main_module', 'usb_port', 'status_led'];
    for (const parentId of subParents) {
      const pData = this.explodeController.getPartData(parentId);
      if (pData && Array.isArray(pData.cocuklar) && pData.cocuklar.some((c) => c.id === partId)) {
        const stack = this.explodeController.getLevelStack();
        if (stack[stack.length - 1] !== parentId) {
          this.explodeController.jumpToLevel(this.explodeController.rootId);
          this.explodeController.enterSubLevel(parentId);
        }
        return;
      }
    }

    if (this.explodeController.getLevelStack().length > 1) {
      this.explodeController.jumpToLevel(this.explodeController.rootId);
    }
  }

  focus(partId) {
    this._ensurePartAccessible(partId);
    const obj = this.partNodes.get(partId);
    if (!obj) return;
    this.highlight(partId);
    this.sceneCtx.focusOnObject(obj, 0.56);
  }

  highlight(partId) {
    this._highlightedId = partId || null;
    const obj = partId ? this.partNodes.get(partId) : null;
    this.sceneCtx.setHoveredPart(obj || null);
    this._onExternalHighlight?.(this._highlightedId);
  }

  setExplode(mode = 'exploded', levelId = null) {
    if (!this.explodeController) return;
    const targetLevel = levelId || this.explodeController.rootId;
    if (targetLevel === this.explodeController.rootId) {
      if (this.explodeController.getLevelStack().length > 1) {
        this.explodeController.jumpToLevel(this.explodeController.rootId);
      }
    }
    if (mode === 'exploded') this.explodeController.explode(targetLevel);
    else this.explodeController.collapse(targetLevel);
    this.frameCurrentLevel?.();
  }

  clearPath() {
    if (this._tubeMesh) {
      this._pathGroup.remove(this._tubeMesh);
      this._tubeMesh.geometry?.dispose?.();
      this._tubeMesh.material?.dispose?.();
      this._tubeMesh = null;
    }
    for (const b of this._beads) {
      this._pathGroup.remove(b);
      b.geometry?.dispose?.();
      b.material?.dispose?.();
    }
    this._beads = [];
    this._curve = null;
    this._pathGroup.visible = false;
  }

  showPath({ kind = 'power', partIds = [] } = {}) {
    this.clearPath();
    if (!Array.isArray(partIds) || partIds.length < 2) return;

    const pts = [];
    const box = new THREE.Box3();
    const center = new THREE.Vector3();
    for (const id of partIds) {
      const obj = this.partNodes.get(id);
      if (!obj) continue;
      obj.updateWorldMatrix(true, true);
      box.setFromObject(obj);
      if (box.isEmpty()) obj.getWorldPosition(center);
      else box.getCenter(center);
      pts.push(new THREE.Vector3(center.x, center.y + 0.14, center.z));
    }
    if (pts.length < 2) return;

    this._curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.35);
    const color = PATH_COLORS[kind] ?? PATH_COLORS.power;

    const tubeGeo = new THREE.TubeGeometry(this._curve, 48, 0.022, 8, false);
    const tubeMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.72,
      depthWrite: false
    });
    this._tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
    this._tubeMesh.renderOrder = 5;
    this._pathGroup.add(this._tubeMesh);

    const beadGeo = new THREE.SphereGeometry(0.055, 12, 12);
    const beadCount = 3;
    for (let i = 0; i < beadCount; i++) {
      const beadMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.95,
        depthWrite: false
      });
      const bead = new THREE.Mesh(beadGeo.clone(), beadMat);
      bead.renderOrder = 6;
      this._pathGroup.add(bead);
      this._beads.push(bead);
    }
    beadGeo.dispose();

    this._pathTime = 0;
    this._pathGroup.visible = true;
  }

  reassemble() {
    this.clearPath();
    if (this._reassembleTimer) {
      clearTimeout(this._reassembleTimer);
      this._reassembleTimer = null;
    }
    this.explodeController.jumpToLevel(this.explodeController.rootId);
    this.explodeController.collapse(this.explodeController.rootId);
    this.frameCurrentLevel?.();
    this.highlight(null);
  }

  reset() {
    this.clearPath();
    if (this._reassembleTimer) {
      clearTimeout(this._reassembleTimer);
      this._reassembleTimer = null;
    }
    this.explodeController.jumpToLevel(this.explodeController.rootId);
    this.explodeController.collapse(this.explodeController.rootId);
    this.highlight(null);
    this.frameCurrentLevel?.({ useDefaultAngle: true });
  }

  update(dt) {
    const safeDt = Math.min(dt, 0.05);

    if (this._entryTween) {
      const tw = this._entryTween;
      tw.elapsed += safeDt;
      const p = Math.min(1, tw.elapsed / tw.duration);
      const e = easeOutCubic(p);
      tw.obj.scale.copy(tw.baseScale).multiplyScalar(0.88 + 0.12 * e);
      tw.obj.position.y = tw.baseY - 0.14 * (1 - e);
      if (p >= 1) {
        tw.obj.scale.copy(tw.baseScale);
        tw.obj.position.y = tw.baseY;
        this._entryTween = null;
      }
    }

    if (!this._pathGroup.visible || !this._curve || this._beads.length === 0) return;
    this._pathTime = (this._pathTime + safeDt * 0.42) % 1;
    const count = this._beads.length;
    for (let i = 0; i < count; i++) {
      const u = (this._pathTime + i / count) % 1;
      const p = this._curve.getPointAt(u);
      this._beads[i].position.copy(p);
    }
  }

  dispose() {
    this.restoreFullBoard();
    this.clearPath();
    if (this._reassembleTimer) {
      clearTimeout(this._reassembleTimer);
      this._reassembleTimer = null;
    }
    this.scene.remove(this._pathGroup);
  }
}
