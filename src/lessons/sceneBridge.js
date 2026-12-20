/**
 * Aloft — Dersler 3B Sahne Köprüsü (yalnızca "Kartta Bul" bölümünde çalışır)
 *
 * Komutlar: focus, highlight, setExplode, showPath, reassemble, reset.
 * Sinyal yolu görselleştirmesi temiz dispose edilir; sahne estetiğini bozmaz.
 */

import * as THREE from 'three';

const PATH_COLORS = {
  power: 0xd97706, // sıcak kehribar (güç)
  data: 0x2c6482, // stüdyo mavisi (veri)
  gpio: 0x2f855a // yumuşak yeşil (GPIO)
};

export class LessonSceneBridge {
  constructor({ scene, partNodes, explodeController, sceneCtx, frameCurrentLevel }) {
    this.scene = scene;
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
  }

  setHighlightCallback(fn) {
    this._onExternalHighlight = fn;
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

    // Alt seviye parçasıysa ilgili ebeveyn seviyeye in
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

    // Kök seviye parçasıysa köke dön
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
    if (!this._pathGroup.visible || !this._curve || this._beads.length === 0) return;
    this._pathTime = (this._pathTime + Math.min(dt, 0.05) * 0.42) % 1;
    const count = this._beads.length;
    for (let i = 0; i < count; i++) {
      const u = (this._pathTime + i / count) % 1;
      const p = this._curve.getPointAt(u);
      this._beads[i].position.copy(p);
    }
  }

  dispose() {
    this.clearPath();
    if (this._reassembleTimer) {
      clearTimeout(this._reassembleTimer);
      this._reassembleTimer = null;
    }
    this.scene.remove(this._pathGroup);
  }
}
