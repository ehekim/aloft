import * as THREE from 'three';
import { emitSound } from './audio/events.js';
import { HOVER_CONFIG } from './config/appConfig.js';

/**
 * Patlatma durum makinesi sabitleri.
 */
export const ExplodeState = Object.freeze({
  COLLAPSED: 'COLLAPSED',
  EXPLODING: 'EXPLODING',
  EXPLODED: 'EXPLODED',
  COLLAPSING: 'COLLAPSING'
});

/**
 * Her parça için merkezden dışa yön vektörü, patlama mesafesi ve
 * toplama (collapse) sırasındaki kademeli oturma sırası (`collapseOrder`).
 * Gerçek `.glb` modellerde eşleşmeyen düğümler için radyal geri dönüş vektörü hesaplanır.
 */
const EXPLODE_PRESETS = {
  // Kök seviye (esp32_devkit)
  pcb_board: { dir: [0, -1, 0], distance: 0.35, collapseOrder: 0 },
  pin_header_left: { dir: [-0.96, -0.28, 0], distance: 1.3, collapseOrder: 1 },
  pin_header_right: { dir: [0.96, -0.28, 0], distance: 1.3, collapseOrder: 2 },
  usb_port: { dir: [0, 0.35, 0.94], distance: 1.45, collapseOrder: 3 },
  voltage_regulator: { dir: [-0.75, 0.65, 0.25], distance: 1.25, collapseOrder: 4 },
  usb_uart: { dir: [0, 1, 0.15], distance: 1.05, collapseOrder: 5 },
  en_button: { dir: [-0.65, 0.7, 0.35], distance: 1.15, collapseOrder: 6 },
  boot_button: { dir: [0.65, 0.7, 0.35], distance: 1.15, collapseOrder: 7 },
  status_led: { dir: [0.7, 0.72, 0.05], distance: 0.95, collapseOrder: 8 },
  passive_smd: { dir: [-0.45, 0.85, 0.25], distance: 0.88, collapseOrder: 8 },
  main_module: { dir: [0, 0.85, -0.52], distance: 1.55, collapseOrder: 9 },

  // Durum LED'leri alt seviyesi (status_led)
  pwr_led: { dir: [-0.85, 0.52, 0], distance: 0.36, collapseOrder: 0 },
  gpio2_led: { dir: [0.85, 0.52, 0], distance: 0.36, collapseOrder: 1 },

  // Ana modül alt seviyesi (main_module)
  esp32_soc: { dir: [0, 0.9, 0.42], distance: 0.56, collapseOrder: 0 },
  flash_chip: { dir: [-0.75, 0.66, -0.05], distance: 0.64, collapseOrder: 1 },
  crystal_40mhz: { dir: [0.78, 0.62, -0.05], distance: 0.62, collapseOrder: 2 },
  pcb_antenna: { dir: [0, 0.32, -0.95], distance: 0.7, collapseOrder: 3 },
  shield_can: { dir: [0, 1, 0], distance: 1.15, collapseOrder: 4 },

  // Micro-USB alt seviyesi (usb_port)
  usb_tongue: { dir: [0, 0.25, -0.97], distance: 0.4, collapseOrder: 0 },
  usb_shell: { dir: [0, 0.85, 0.52], distance: 0.62, collapseOrder: 1 }
};

const EXPLODE_ITEM_DURATION = 0.85;
const EXPLODE_STAGGER_STEP = 0.03;
const COLLAPSE_ITEM_DURATION = 0.55;
const COLLAPSE_STAGGER_STEP = 0.065;

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Hiyerarşik patlatma / toplama animasyonlarını ve durum makinesini yönetir.
 */
export class ExplodeController {
  /**
   * @param {object} partsData - `src/data/parts.json` kök düğümü
   * @param {Map<string, THREE.Object3D>} partNodes - parça id -> Three.js düğümü
   * @param {Object} [callbacks]
   * @param {((state: string, levelId: string) => void) | null} [callbacks.onStateChange]
   * @param {((levelStack: string[]) => void) | null} [callbacks.onLevelChange]
   */
  constructor(
    partsData,
    partNodes,
    { onStateChange = null, onLevelChange = null, explodePresets = null } = {}
  ) {
    this.partsData = partsData;
    this.partNodes = partNodes;
    this.onStateChange = onStateChange;
    this.onLevelChange = onLevelChange;
    this.explodePresets = explodePresets || EXPLODE_PRESETS;

    /** @type {Map<string, object>} */
    this.partsById = new Map();
    /** @type {Map<string, { state: string, elapsed: number, items: Array<object>, bobAmp: number }>} */
    this.levels = new Map();

    this.rootId = partsData.id;
    /** @type {string[]} */
    this.levelStack = [this.rootId];
    this.floatTime = 0;
    this._hoveredPartId = null;
    /** @type {Set<string>} */
    this._neighborPartIds = new Set();

    this._indexAndRegisterLevels(partsData, 0);
  }

  /**
   * Hover edilen parça ve isabet alanı içindeki komşular için süzülme sakinleşmesini ayarlar.
   * @param {string | null} hoveredId
   * @param {Iterable<string>} [neighborIds=[]]
   */
  setHoverCalm(hoveredId, neighborIds = []) {
    this._hoveredPartId = hoveredId || null;
    this._neighborPartIds = new Set(neighborIds || []);
  }

  /**
   * Ortam temas gölgesi için aktif seviyenin patlama oranı, yayılım yarıçapı ve ortalama yüksekliğini döner.
   */
  getExpansionMetrics() {
    const level = this.levels.get(this.getCurrentLevelId());
    if (!level || level.items.length === 0) {
      return { ratio: 0, maxRadius: 2.5, avgElevation: 0 };
    }
    let sumP = 0;
    let sumElev = 0;
    let maxR = 0;
    for (const item of level.items) {
      sumP += item.progress;
      const pos = item.object3D.position;
      const r = Math.hypot(pos.x, pos.z);
      if (r > maxR) maxR = r;
      sumElev += Math.max(0, pos.y - item.restPosition.y);
    }
    const count = level.items.length;
    return {
      ratio: sumP / count,
      maxRadius: Math.max(1.2, maxR),
      avgElevation: sumElev / count
    };
  }

  _indexAndRegisterLevels(node, depth) {
    if (!node || !node.id) return;
    this.partsById.set(node.id, node);

    const children = Array.isArray(node.cocuklar) ? node.cocuklar : [];
    if (children.length === 0) return;

    const items = [];
    children.forEach((child, index) => {
      const object3D = this.partNodes.get(child.id);
      if (object3D) {
        const preset = this.explodePresets[child.id];
        let dir;
        let distance;
        let collapseOrder;

        if (preset) {
          dir = new THREE.Vector3(preset.dir[0], preset.dir[1], preset.dir[2]).normalize();
          distance = preset.distance;
          collapseOrder = preset.collapseOrder;
        } else {
          // Bilinmeyen GLB node'ları için merkezden dışa radyal vektör hesapla
          dir = object3D.position.clone();
          if (dir.lengthSq() < 0.0001) {
            dir.set(0, 1, 0);
          } else {
            dir.normalize();
          }
          distance = depth === 0 ? 1.0 : 0.55;
          collapseOrder = index;
        }

        const baseBobAmp = depth === 0 ? 0.12 : 0.06;
        const localBox = new THREE.Box3().setFromObject(object3D);
        let maxBobAmp = baseBobAmp;
        if (!localBox.isEmpty()) {
          const size = localBox.getSize(new THREE.Vector3());
          const diag = size.length();
          if (diag > 0.001) {
            maxBobAmp = Math.max(
              HOVER_CONFIG.minBobAmpFloor,
              Math.min(baseBobAmp, diag * HOVER_CONFIG.maxBobRatioOfPartSize)
            );
          }
        }

        items.push({
          id: child.id,
          object3D,
          restPosition: object3D.position.clone(),
          restRotation: object3D.rotation.clone(),
          dir,
          distance,
          explodeDelay: index * EXPLODE_STAGGER_STEP,
          collapseOrder,
          collapseDelay: collapseOrder * COLLAPSE_STAGGER_STEP,
          progress: 0,
          animStartProgress: 0,
          phase: index * 1.17 + depth * 2.3,
          bobDamp: 1,
          hoverCalmScale: 1,
          maxBobAmp
        });
      }

      this._indexAndRegisterLevels(child, depth + 1);
    });

    this.levels.set(node.id, {
      state: ExplodeState.COLLAPSED,
      elapsed: 0,
      items,
      bobAmp: depth === 0 ? 0.12 : 0.06
    });
  }

  getAllPartIds() {
    return new Set(this.partsById.keys());
  }

  isLevelExpanded(levelId = this.getCurrentLevelId()) {
    const level = this.levels.get(levelId);
    if (!level) return false;
    return level.state === ExplodeState.EXPLODED || level.state === ExplodeState.EXPLODING;
  }

  /**
   * Belirtilen seviyenin hedef durumdaki (toplanmış veya patlatılmış) dünya koordinatı
   * bounding box'ını sahne dönüşümlerini değiştirmeden hesaplar.
   * @param {string} [levelId]
   * @param {boolean} [expanded=false]
   * @returns {THREE.Box3}
   */
  getTargetBoundingBox(levelId = this.getCurrentLevelId(), expanded = false) {
    const targetBox = new THREE.Box3();
    const parentNode = this.partNodes.get(levelId);
    const level = this.levels.get(levelId);
    if (!parentNode) return targetBox;

    parentNode.updateWorldMatrix(true, true);

    // Doğrudan parentNode altındaki sabit mesh'leri (örn. module_substrate) dahil et
    for (const child of parentNode.children) {
      if (child.isMesh) {
        const meshBox = new THREE.Box3().setFromObject(child);
        if (!meshBox.isEmpty()) {
          targetBox.union(meshBox);
        }
      }
    }

    if (!level) {
      return targetBox.isEmpty() ? new THREE.Box3().setFromObject(parentNode) : targetBox;
    }

    const identity = new THREE.Matrix4();
    const currentWorldPos = new THREE.Vector3();
    const targetLocalPos = new THREE.Vector3();
    const targetWorldPos = new THREE.Vector3();
    const deltaWorld = new THREE.Vector3();

    for (const item of level.items) {
      const itemBox = new THREE.Box3().setFromObject(item.object3D);
      if (itemBox.isEmpty()) continue;

      const parentMatrix = item.object3D.parent ? item.object3D.parent.matrixWorld : identity;
      currentWorldPos.copy(item.object3D.position).applyMatrix4(parentMatrix);

      targetLocalPos.copy(item.restPosition);
      if (expanded) {
        targetLocalPos.addScaledVector(item.dir, item.distance);
      }
      targetWorldPos.copy(targetLocalPos).applyMatrix4(parentMatrix);

      deltaWorld.subVectors(targetWorldPos, currentWorldPos);
      itemBox.translate(deltaWorld);

      if (expanded) {
        itemBox.min.y -= level.bobAmp;
        itemBox.max.y += level.bobAmp;
      }

      targetBox.union(itemBox);
    }

    return targetBox;
  }

  getCurrentLevelId() {
    return this.levelStack[this.levelStack.length - 1];
  }

  getLevelStack() {
    return [...this.levelStack];
  }

  getCurrentState() {
    const level = this.levels.get(this.getCurrentLevelId());
    return level ? level.state : ExplodeState.COLLAPSED;
  }

  getPartData(partId) {
    return this.partsById.get(partId) || null;
  }

  hasChildren(partId) {
    const data = this.partsById.get(partId);
    return Boolean(data && Array.isArray(data.cocuklar) && data.cocuklar.length > 0);
  }

  getActivePartIds() {
    const level = this.levels.get(this.getCurrentLevelId());
    return level ? level.items.map((item) => item.id) : [];
  }

  getActivePartObjects() {
    const level = this.levels.get(this.getCurrentLevelId());
    return level ? level.items.map((item) => item.object3D) : [];
  }

  /**
   * Belirtilen seviyeyi patlatma durumuna geçirir.
   * @param {string} [levelId]
   */
  explode(levelId = this.getCurrentLevelId()) {
    const level = this.levels.get(levelId);
    if (!level) return;
    if (level.state === ExplodeState.EXPLODED || level.state === ExplodeState.EXPLODING) return;

    level.state = ExplodeState.EXPLODING;
    level.elapsed = 0;
    for (const item of level.items) {
      item.animStartProgress = item.progress;
    }

    if (levelId === this.getCurrentLevelId()) {
      this.onStateChange?.(level.state, levelId);
      emitSound('state', { state: level.state });
    }
  }

  /**
   * Belirtilen seviyeyi kademeli (stagger) olarak toplama durumuna geçirir.
   * @param {string} [levelId]
   */
  collapse(levelId = this.getCurrentLevelId()) {
    const level = this.levels.get(levelId);
    if (!level) return;
    if (level.state === ExplodeState.COLLAPSED || level.state === ExplodeState.COLLAPSING) return;

    level.state = ExplodeState.COLLAPSING;
    level.elapsed = 0;
    for (const item of level.items) {
      item.animStartProgress = item.progress;
    }

    if (levelId === this.getCurrentLevelId()) {
      this.onStateChange?.(level.state, levelId);
      emitSound('state', { state: level.state });
    }
  }

  /**
   * Çocukları olan bir parçanın alt seviyesine girip onu kendi içinde patlatır.
   * @param {string} partId
   * @returns {boolean} Geçiş yapıldıysa true
   */
  enterSubLevel(partId) {
    if (!partId || !this.hasChildren(partId)) return false;
    if (partId === this.getCurrentLevelId()) return false;
    if (!this.levels.has(partId)) return false;

    const prevState = this.levels.get(partId)?.state;
    this.levelStack.push(partId);
    this.explode(partId);
    const nextState = this.levels.get(partId)?.state;
    this.onLevelChange?.(this.getLevelStack());
    // this.explode durum değiştiğinde zaten onStateChange + emitSound çağırır
    if (prevState === nextState) {
      this.onStateChange?.(this.getCurrentState(), partId);
      emitSound('state', { state: this.getCurrentState() });
    }
    return true;
  }

  /**
   * Alt seviyeyi toplayarak bir üst seviyeye döner.
   * @returns {boolean} Çıkış yapıldıysa true
   */
  exitSubLevel() {
    if (this.levelStack.length <= 1) return false;

    const exitedId = this.levelStack.pop();
    this.collapse(exitedId);

    const newLevelId = this.getCurrentLevelId();
    this.onLevelChange?.(this.getLevelStack());
    this.onStateChange?.(this.getCurrentState(), newLevelId);
    emitSound('state', { state: this.getCurrentState() });
    return true;
  }

  /**
   * Breadcrumb üzerinden belirli bir üst seviyeye doğrudan dönüş yapar.
   * @param {string} targetLevelId
   * @returns {boolean}
   */
  jumpToLevel(targetLevelId) {
    const idx = this.levelStack.indexOf(targetLevelId);
    if (idx === -1 || idx === this.levelStack.length - 1) return false;

    while (this.levelStack.length - 1 > idx) {
      const exitedId = this.levelStack.pop();
      this.collapse(exitedId);
    }

    this.onLevelChange?.(this.getLevelStack());
    this.onStateChange?.(this.getCurrentState(), this.getCurrentLevelId());
    emitSound('state', { state: this.getCurrentState() });
    return true;
  }

  /**
   * Tıklanan parçaya göre alt seviyeye girer veya üst seviyeye döner.
   * @param {string | null} partId
   * @returns {'entered' | 'exited' | 'none'}
   */
  handleSelect(partId) {
    const currentId = this.getCurrentLevelId();

    if (partId && this.hasChildren(partId) && partId !== currentId) {
      return this.enterSubLevel(partId) ? 'entered' : 'none';
    }

    if (this.levelStack.length > 1 && (partId === null || partId === currentId)) {
      return this.exitSubLevel() ? 'exited' : 'none';
    }

    return 'none';
  }

  /**
   * Tüm seviyelerin animasyon ve süzülme hareketini her karede günceller.
   * (Çıkılan alt seviyelerin yumuşakça toplanmaya devam etmesi için tüm seviyeler işlenir.)
   * @param {number} dt - Saniye cinsinden kare süresi
   */
  update(dt) {
    this.floatTime += dt;
    const currentLevelId = this.getCurrentLevelId();
    const bobLerp = 1 - Math.exp(-8 * dt);

    for (const [levelId, level] of this.levels.entries()) {
      const prevState = level.state;

      if (level.state === ExplodeState.EXPLODING) {
        level.elapsed += dt;
        let allDone = true;

        for (const item of level.items) {
          const localTime = level.elapsed - item.explodeDelay;
          if (localTime <= 0) {
            item.progress = item.animStartProgress;
            allDone = false;
            continue;
          }
          const prevProgress = item.progress;
          const t = Math.min(localTime / EXPLODE_ITEM_DURATION, 1);
          item.progress = item.animStartProgress + (1 - item.animStartProgress) * easeOutCubic(t);
          if (prevProgress <= 0.02 && item.progress > 0.02)
            emitSound('part:detach', {
              id: item.id,
              ekranX: Math.max(0, Math.min(1, 0.5 + item.object3D.position.x * 0.25))
            });
          if (t < 1) allDone = false;
        }

        if (allDone) {
          level.state = ExplodeState.EXPLODED;
        }
      } else if (level.state === ExplodeState.COLLAPSING) {
        level.elapsed += dt;
        let allDone = true;

        for (const item of level.items) {
          const localTime = level.elapsed - item.collapseDelay;
          if (localTime <= 0) {
            item.progress = item.animStartProgress;
            allDone = false;
            continue;
          }
          const prevProgress = item.progress;
          const t = Math.min(localTime / COLLAPSE_ITEM_DURATION, 1);
          item.progress = item.animStartProgress * (1 - easeInOutCubic(t));
          if (prevProgress > 0 && item.progress <= 0)
            emitSound('part:snap', {
              id: item.id,
              ekranX: Math.max(0, Math.min(1, 0.5 + item.object3D.position.x * 0.25))
            });
          if (t < 1) allDone = false;
        }

        if (allDone) {
          level.state = ExplodeState.COLLAPSED;
        }
      }

      if (level.state !== prevState && levelId === currentLevelId) {
        this.onStateChange?.(level.state, levelId);
        emitSound('state', { state: level.state });
      }

      // Pozisyon ve sinüsoidal havada süzülme uygulaması
      const calmTau = Math.max(0.01, HOVER_CONFIG.bobCalmDurationMs / 3000);
      const calmLerp = 1 - Math.exp(-dt / calmTau);
      for (const item of level.items) {
        const isFocused = this.levelStack.length > 1 && this.levelStack.includes(item.id);
        const targetBobDamp = isFocused ? 0 : 1;
        item.bobDamp += (targetBobDamp - item.bobDamp) * bobLerp;

        let targetCalm = 1;
        if (this._hoveredPartId === item.id) {
          targetCalm = HOVER_CONFIG.hoverBobScale;
        } else if (this._neighborPartIds.has(item.id)) {
          targetCalm = HOVER_CONFIG.neighborBobScale;
        }
        item.hoverCalmScale += (targetCalm - item.hoverCalmScale) * calmLerp;

        const p = item.progress;
        if (level.state === ExplodeState.COLLAPSED && p <= 0.0001) {
          item.object3D.position.copy(item.restPosition);
          item.object3D.rotation.copy(item.restRotation);
          continue;
        }

        const floatWeight = p * p * item.bobDamp * item.hoverCalmScale;
        const bobAmp = item.maxBobAmp ?? level.bobAmp;
        const bobY = Math.sin(this.floatTime * 1.55 + item.phase) * bobAmp * floatWeight;
        const rotX = Math.sin(this.floatTime * 0.9 + item.phase) * 0.045 * floatWeight;
        const rotZ = Math.cos(this.floatTime * 0.8 + item.phase * 1.3) * 0.038 * floatWeight;

        item.object3D.position.copy(item.restPosition).addScaledVector(item.dir, item.distance * p);
        item.object3D.position.y += bobY;

        item.object3D.rotation.set(
          item.restRotation.x + rotX,
          item.restRotation.y,
          item.restRotation.z + rotZ
        );
      }
    }
  }
}
