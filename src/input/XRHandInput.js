/**
 * Aloft — WebXR (Meta Quest 3 El Takibi + Kontrolcü) Girdi Adaptörü
 *
 * Mevcut MouseInput / HandInput arayüzünü birebir uygular:
 * { pointer: {x, y}, isPointerActive, isDragging, isOverUI, isXR: true,
 *   onSelect, onExplode, onCollapse, onBack, dispose }
 */

import * as THREE from 'three';
import { XRHandModelFactory } from 'three/examples/jsm/webxr/XRHandModelFactory.js';
import { XRControllerModelFactory } from 'three/examples/jsm/webxr/XRControllerModelFactory.js';
import { emitSound } from '../audio/events.js';

export const XR_HAND_CONFIG = {
  // Varsayılan seçim ve ışın modu (Quest 3 sistem seviyesinde filtrelenmiş yerel olaylar)
  selectionMode: 'native', // 'native' | 'joint'
  rayMode: 'targetRay', // 'targetRay' | 'index'

  // Yedek / benchmark karşılaştırması için pinch histerezis eşikleri (metre)
  pinchCloseMeters: 0.015, // 1.5 cm
  pinchOpenMeters: 0.03, // 3.0 cm
  shortPinchMaxMs: 450,
  shortPinchMaxMoveMeters: 0.025,
  selectCooldownMs: 0, // Opsiyonel ?cooldown= (ms), varsayılan 0 (bugünkü davranış)

  // Ölçekleme sınırları (masa üstü baz ölçeğine göre)
  minScaleFactor: 0.5,
  maxScaleFactor: 2.0,

  // Bırakma sonrası dönme ataleti
  inertiaDamping: 5.0,
  inertiaStopEps: 0.004,
  maxAngularVel: 6.0,

  // İki el patlat / topla jestleri
  spreadTriggerDeltaMeters: 0.14,
  spreadMinSpeedMps: 0.15,
  fistHoldMs: 600,
  gestureCooldownMs: 400,

  // Parmak ucu -> avuç içi mesafesi / el boyutu (wrist -> middle-finger-phalanx-proximal)
  // ve bükülme oranı (tip -> wrist / intermediate -> wrist)
  openPalmAvgRatio: 1.15,
  openPalmMinRatio: 0.95,
  openPalmAvgCurlRatio: 1.18,
  openPalmThumbRatio: 0.72,
  fistAvgRatio: 0.78,
  fistMaxRatio: 0.92,
  fistAvgCurlRatio: 1.05,

  // Masa üstü yerleştirme (~35 cm model, ~70 cm önde, göz hizasının biraz altında)
  tabletopSizeMeters: 0.35,
  tabletopPos: [0, 1.15, -0.7]
};

const XR_HAND_BONES = [
  ['wrist', 'thumb-metacarpal'],
  ['thumb-metacarpal', 'thumb-phalanx-proximal'],
  ['thumb-phalanx-proximal', 'thumb-phalanx-distal'],
  ['thumb-phalanx-distal', 'thumb-tip'],
  ['wrist', 'index-finger-metacarpal'],
  ['index-finger-metacarpal', 'index-finger-phalanx-proximal'],
  ['index-finger-phalanx-proximal', 'index-finger-phalanx-intermediate'],
  ['index-finger-phalanx-intermediate', 'index-finger-phalanx-distal'],
  ['index-finger-phalanx-distal', 'index-finger-tip'],
  ['wrist', 'middle-finger-metacarpal'],
  ['middle-finger-metacarpal', 'middle-finger-phalanx-proximal'],
  ['middle-finger-phalanx-proximal', 'middle-finger-phalanx-intermediate'],
  ['middle-finger-phalanx-intermediate', 'middle-finger-phalanx-distal'],
  ['middle-finger-phalanx-distal', 'middle-finger-tip'],
  ['wrist', 'ring-finger-metacarpal'],
  ['ring-finger-metacarpal', 'ring-finger-phalanx-proximal'],
  ['ring-finger-phalanx-proximal', 'ring-finger-phalanx-intermediate'],
  ['ring-finger-phalanx-intermediate', 'ring-finger-phalanx-distal'],
  ['ring-finger-phalanx-distal', 'ring-finger-tip'],
  ['wrist', 'pinky-finger-metacarpal'],
  ['pinky-finger-metacarpal', 'pinky-finger-phalanx-proximal'],
  ['pinky-finger-phalanx-proximal', 'pinky-finger-phalanx-intermediate'],
  ['pinky-finger-phalanx-intermediate', 'pinky-finger-phalanx-distal'],
  ['pinky-finger-phalanx-distal', 'pinky-finger-tip']
];

const FOUR_FINGERS = [
  { tip: 'index-finger-tip', inter: 'index-finger-phalanx-intermediate' },
  { tip: 'middle-finger-tip', inter: 'middle-finger-phalanx-intermediate' },
  { tip: 'ring-finger-tip', inter: 'ring-finger-phalanx-intermediate' },
  { tip: 'pinky-finger-tip', inter: 'pinky-finger-phalanx-intermediate' }
];

function getJointPos(joints, name) {
  if (!joints) return null;
  const j = joints instanceof Map ? joints.get(name) : joints[name];
  if (!j) return null;
  if (j.visible === false) return null;
  return j.position || null;
}

function getJointQuat(joints, name) {
  if (!joints) return null;
  const j = joints instanceof Map ? joints.get(name) : joints[name];
  if (!j || j.visible === false) return null;
  return j.quaternion || null;
}

function vecDist(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * thumb-tip ile index-finger-tip arasındaki metrik mesafeden histerezisli pinch durumu üretir.
 * Kapanış: ~1.5 cm, Açılış: ~3.0 cm.
 */
export function measureXRPinch(joints, wasPinching = false, cfg = XR_HAND_CONFIG) {
  const thumb = getJointPos(joints, 'thumb-tip');
  const index = getJointPos(joints, 'index-finger-tip');
  if (!thumb || !index) {
    return { isPinching: false, distanceMeters: Infinity, midpoint: null };
  }

  const distanceMeters = vecDist(thumb, index);
  const closeTh = Number(cfg.pinchCloseMeters ?? 0.015);
  const openTh = Number(cfg.pinchOpenMeters ?? 0.03);
  const isPinching = wasPinching ? distanceMeters <= openTh : distanceMeters < closeTh;

  return {
    isPinching,
    distanceMeters,
    midpoint: new THREE.Vector3(
      (thumb.x + index.x) * 0.5,
      (thumb.y + index.y) * 0.5,
      (thumb.z + index.z) * 0.5
    )
  };
}

/**
 * WebXR Hand Input Level 1 (25 eklem) spesifikasyonuna göre el pozunu sınıflandırır.
 * Gerçek MCP eklemi olarak `middle-finger-phalanx-proximal` kullanılır
 * (`middle-finger-metacarpal` bileğe yakın sabit tarak tabanıdır).
 * @returns {'OPEN_PALM' | 'FIST' | 'NEUTRAL'}
 */
export function classifyXRHandPose(joints, cfg = XR_HAND_CONFIG) {
  const wrist = getJointPos(joints, 'wrist');
  const midMcp =
    getJointPos(joints, 'middle-finger-phalanx-proximal') ||
    getJointPos(joints, 'middle-finger-metacarpal');
  if (!wrist || !midMcp) return 'NEUTRAL';

  const handSize = Math.max(vecDist(wrist, midMcp), 0.05);
  // Avuç merkezi: wrist ile orta parmak MCP (phalanx-proximal) orta noktası
  const palm = {
    x: (wrist.x + midMcp.x) * 0.5,
    y: (wrist.y + midMcp.y) * 0.5,
    z: (wrist.z + midMcp.z) * 0.5
  };

  let sumPalm = 0;
  let minPalm = Infinity;
  let maxPalm = -Infinity;
  let sumCurl = 0;
  let curlValid = 0;
  let valid = 0;

  for (const finger of FOUR_FINGERS) {
    const tip = getJointPos(joints, finger.tip);
    if (!tip) continue;
    const r = vecDist(tip, palm) / handSize;
    sumPalm += r;
    if (r < minPalm) minPalm = r;
    if (r > maxPalm) maxPalm = r;
    valid += 1;

    const inter = getJointPos(joints, finger.inter);
    if (inter) {
      const c = vecDist(tip, wrist) / Math.max(vecDist(inter, wrist), 0.02);
      sumCurl += c;
      curlValid += 1;
    }
  }

  if (valid < 3) return 'NEUTRAL';
  const avgPalm = sumPalm / valid;
  const avgCurl = curlValid > 0 ? sumCurl / curlValid : null;

  const thumbTip = getJointPos(joints, 'thumb-tip');
  const thumbPalmOk =
    !thumbTip || vecDist(thumbTip, palm) / handSize >= (cfg.openPalmThumbRatio ?? 0.72);

  if (
    avgPalm >= cfg.openPalmAvgRatio &&
    minPalm >= cfg.openPalmMinRatio &&
    thumbPalmOk &&
    (avgCurl === null || avgCurl >= (cfg.openPalmAvgCurlRatio ?? 1.18))
  ) {
    return 'OPEN_PALM';
  }
  if (
    avgPalm <= cfg.fistAvgRatio &&
    maxPalm <= cfg.fistMaxRatio &&
    (avgCurl === null || avgCurl <= (cfg.fistAvgCurlRatio ?? 1.05))
  ) {
    return 'FIST';
  }
  return 'NEUTRAL';
}

/**
 * İşaret parmağı ışını üretir. Kısa `distal -> tip` (~1.8 cm) eklem gürültüsünü
 * büyüttüğü için öncelikle `index-finger-phalanx-proximal -> index-finger-tip` (~6-7 cm)
 * doğrultusu kullanılır; yoksa `distal` eklemine düşülür.
 */
export function computeIndexRay(joints) {
  const base =
    getJointPos(joints, 'index-finger-phalanx-proximal') ||
    getJointPos(joints, 'index-finger-phalanx-distal');
  const tip = getJointPos(joints, 'index-finger-tip');
  if (!base || !tip) return null;

  const origin = new THREE.Vector3(tip.x, tip.y, tip.z);
  const dir = new THREE.Vector3(tip.x - base.x, tip.y - base.y, tip.z - base.z);
  if (dir.lengthSq() < 1e-8) return null;
  dir.normalize();
  return new THREE.Ray(origin, dir);
}

/**
 * Sol el avuç içinin kameraya (kullanıcıya) dönük olup olmadığını kontrol eder.
 * `vIndex = indexMcp - wrist`, `vPinky = pinkyMcp - wrist` vektörlerinin çapraz çarpımı
 * sol el avuç içinden dışarı doğru (+Z, kameraya) normal verir.
 */
export function isLeftPalmFacingCamera(joints, cameraPos, dotThreshold = 0.65) {
  if (!joints || !cameraPos) return false;
  const wrist = getJointPos(joints, 'wrist');
  const indexMcp =
    getJointPos(joints, 'index-finger-metacarpal') ||
    getJointPos(joints, 'index-finger-phalanx-proximal');
  const pinkyMcp =
    getJointPos(joints, 'pinky-finger-metacarpal') ||
    getJointPos(joints, 'pinky-finger-phalanx-proximal');
  if (!wrist || !indexMcp || !pinkyMcp) return false;

  const vIx = indexMcp.x - wrist.x;
  const vIy = indexMcp.y - wrist.y;
  const vIz = indexMcp.z - wrist.z;
  const vPx = pinkyMcp.x - wrist.x;
  const vPy = pinkyMcp.y - wrist.y;
  const vPz = pinkyMcp.z - wrist.z;

  const nx = vIy * vPz - vIz * vPy;
  const ny = vIz * vPx - vIx * vPz;
  const nz = vIx * vPy - vIy * vPx;
  const nLen = Math.hypot(nx, ny, nz);
  if (nLen < 1e-6) return false;

  const cx = (wrist.x + indexMcp.x + pinkyMcp.x) / 3;
  const cy = (wrist.y + indexMcp.y + pinkyMcp.y) / 3;
  const cz = (wrist.z + indexMcp.z + pinkyMcp.z) / 3;
  const tx = cameraPos.x - cx;
  const ty = cameraPos.y - cy;
  const tz = cameraPos.z - cz;
  const tLen = Math.hypot(tx, ty, tz);
  if (tLen < 1e-6) return false;

  const dot = (nx * tx + ny * ty + nz * tz) / (nLen * tLen);
  return dot >= dotThreshold;
}

/**
 * İki el açık avuç uzaklaştırma (= explode) ve birleştirme/yumruk (= collapse) takipçisi.
 */
export class XRTwoHandGestureTracker {
  constructor(cfg = XR_HAND_CONFIG) {
    this.cfg = cfg;
    this.cooldownUntilMs = 0;
    this.spreadStartDist = null;
    this.prevDist = null;
    this.prevTimeMs = null;
    this.fistStartMs = null;
    this.holdProgress = 0;
  }

  /**
   * @returns {{ action: 'explode' | 'collapse' | null, holdProgress: number }}
   */
  update({ poseA, posA, poseB, posB, pinchingAny = false, nowMs = 0 }) {
    if (nowMs < this.cooldownUntilMs || pinchingAny) {
      this.spreadStartDist = null;
      this.prevDist = null;
      this.prevTimeMs = nowMs;
      this.fistStartMs = null;
      this.holdProgress = 0;
      return { action: null, holdProgress: 0 };
    }

    const bothOpen = poseA === 'OPEN_PALM' && poseB === 'OPEN_PALM' && posA && posB;
    const bothFist = poseA === 'FIST' && poseB === 'FIST';

    if (bothOpen) {
      this.fistStartMs = null;
      this.holdProgress = 0;
      const dist = vecDist(posA, posB);

      if (this.spreadStartDist === null) {
        this.spreadStartDist = dist;
        this.prevDist = dist;
        this.prevTimeMs = nowMs;
        return { action: null, holdProgress: 0 };
      }

      const dtSec = Math.max((nowMs - (this.prevTimeMs ?? nowMs)) / 1000, 1 / 120);
      const speed = (dist - (this.prevDist ?? dist)) / dtSec;
      const delta = dist - this.spreadStartDist;

      this.prevDist = dist;
      this.prevTimeMs = nowMs;

      if (delta >= this.cfg.spreadTriggerDeltaMeters && speed >= this.cfg.spreadMinSpeedMps) {
        this.cooldownUntilMs = nowMs + this.cfg.gestureCooldownMs;
        this.spreadStartDist = null;
        return { action: 'explode', holdProgress: 1 };
      }
      if (delta <= -this.cfg.spreadTriggerDeltaMeters && speed <= -this.cfg.spreadMinSpeedMps) {
        this.cooldownUntilMs = nowMs + this.cfg.gestureCooldownMs;
        this.spreadStartDist = null;
        return { action: 'collapse', holdProgress: 1 };
      }
      return { action: null, holdProgress: 0 };
    }

    this.spreadStartDist = null;
    this.prevDist = null;

    if (bothFist) {
      if (this.fistStartMs === null) {
        this.fistStartMs = nowMs;
      }
      this.holdProgress = Math.min(1, (nowMs - this.fistStartMs) / this.cfg.fistHoldMs);
      if (this.holdProgress >= 1) {
        this.cooldownUntilMs = nowMs + this.cfg.gestureCooldownMs;
        this.fistStartMs = null;
        this.holdProgress = 0;
        return { action: 'collapse', holdProgress: 1 };
      }
      return { action: null, holdProgress: this.holdProgress };
    }

    this.fistStartMs = null;
    this.holdProgress = 0;
    return { action: null, holdProgress: 0 };
  }

  reset() {
    this.spreadStartDist = null;
    this.prevDist = null;
    this.fistStartMs = null;
    this.holdProgress = 0;
  }
}

/* -------------------------------------------------------------------------- */
/* XRHandInput Adaptörü                                                       */
/* -------------------------------------------------------------------------- */

export class XRHandInput {
  /**
   * @param {THREE.WebGLRenderer} renderer
   * @param {THREE.Scene} scene
   * @param {object} [opts]
   * @param {THREE.Object3D | null} [opts.modelRoot]
   * @param {number} [opts.baseScale=1]
   * @param {object} [opts.config]
   */
  constructor(renderer, scene, { modelRoot = null, baseScale = 1, config = XR_HAND_CONFIG } = {}) {
    this.renderer = renderer;
    this.scene = scene;
    this.modelRoot = modelRoot;
    this.baseScale = baseScale;
    this.config = { ...XR_HAND_CONFIG, ...(config || {}) };

    // Ortak Girdi Arayüzü
    this.pointer = { x: 0, y: 0 };
    this.isPointerActive = false;
    this.isDragging = false;
    this.isOverUI = false;
    this.isXR = true;

    this.onSelect = null;
    this.onExplode = null;
    this.onCollapse = null;
    this.onBack = null;
    this.onNativeSelectEvent = null;
    this.onTuneUiRayCheck = null;
    this.onBenchmarkUiRayCheck = null;
    this._lastSelectAtMs = -Infinity;
    this._handsVisible = true;

    this._activeRay = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, 0, -1));
    this._smoothRayDir = new THREE.Vector3(0, 0, -1);
    this._hasSmoothRay = false;
    this._handRayLine = null;
    this._hoverActive = false;
    this._sharedTemplates = [];
    this._gestureTracker = new XRTwoHandGestureTracker(config);
    this._disposed = false;

    // 72/90 fps sıcak döngü için yeniden kullanılabilir scratch nesneler (GC yükünü azaltır)
    this._tmpMid = new THREE.Vector3();
    this._tmpPan = new THREE.Vector3();
    this._tmpOrigin = new THREE.Vector3();
    this._tmpDir = new THREE.Vector3();
    this._tmpPos = new THREE.Vector3();
    this._tmpQuat = new THREE.Quaternion();
    this._tmpRay = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, 0, -1));

    // Tek el tutma + atalet durumu
    this._singleGrabHand = -1;
    this._singleGrabStartMs = 0;
    this._singleGrabStartPos = new THREE.Vector3();
    this._singleGrabMaxMove = 0;
    this._singlePrevQuat = new THREE.Quaternion();
    this._singlePrevPos = new THREE.Vector3();
    this._deltaQuat = new THREE.Quaternion();
    this._invPrevQuat = new THREE.Quaternion();
    this._angVelAxis = new THREE.Vector3(0, 1, 0);
    this._angVelRadPerSec = 0;
    this._stepQuat = new THREE.Quaternion();

    // İki el ölçek + taşıma
    this._twoHandActive = false;
    this._twoHandStartDist = 0.2;
    this._twoHandStartScale = baseScale;
    this._twoHandPrevMid = new THREE.Vector3();

    // Her el/kontrolcü için durum
    this._hands = [];
    this._handModels = [];
    this._controllers = [];
    this._controllerGrips = [];
    this._handLines = [];
    this._rayLines = [];
    this._handState = [
      { pinching: false, selecting: false, squeezing: false, connected: false, inputSource: null },
      { pinching: false, selecting: false, squeezing: false, connected: false, inputSource: null }
    ];

    this._handFactory = new XRHandModelFactory();
    this._ctrlFactory = new XRControllerModelFactory();
    const vendorProfilesPath =
      typeof window !== 'undefined' && window.location?.href
        ? new URL('./vendor/webxr-input-profiles', window.location.href).href
        : './vendor/webxr-input-profiles';
    this._ctrlFactory.setPath(vendorProfilesPath);

    this._listeners = [];
    this._initRig();
  }

  setModelRoot(root, baseScale = 1) {
    this.modelRoot = root;
    this.baseScale = baseScale;
  }

  getActiveRay() {
    return this.isPointerActive ? this._activeRay : null;
  }

  /**
   * Hover durumunda hedef ışınını hafif belirginleştirir (Aloft stüdyo estetiği).
   */
  setHoverActive(active) {
    const next = Boolean(active);
    if (this._hoverActive === next) return;
    this._hoverActive = next;
    const mat = this._handRayLine?.material;
    if (mat) {
      mat.color.setHex(next ? 0x2c6482 : 0x4a5568);
      mat.opacity = next ? 0.58 : 0.26;
    }
    for (const line of this._rayLines) {
      const lm = line?.material;
      if (lm) {
        lm.color.setHex(next ? 0x2c6482 : 0x4a5568);
        lm.opacity = next ? 0.58 : 0.28;
      }
    }
  }

  /**
   * Benchmark Faz 1/4 için el küreleri ve kemik çizgilerinin görünürlüğünü kontrol eder.
   */
  setHandsVisible(visible) {
    this._handsVisible = Boolean(visible);
    for (let i = 0; i < this._hands.length; i++) {
      this._hands[i].visible = this._handsVisible;
    }
    for (let i = 0; i < this._handModels.length; i++) {
      if (this._handModels[i]) this._handModels[i].visible = this._handsVisible;
    }
    for (let i = 0; i < this._handLines.length; i++) {
      if (!this._handsVisible) this._handLines[i].visible = false;
    }
    if (!this._handsVisible && this._handRayLine) {
      this._handRayLine.visible = false;
    }
  }

  isHandsVisible() {
    return this._handsVisible;
  }

  /**
   * Okul ayar modu (`?tune=1`) canlı parametre güncellemesi.
   * `pinchOpenMeters > pinchCloseMeters` histerezis şartı korunur.
   */
  applyTuneConfig(patch = {}) {
    if (!patch || typeof patch !== 'object') return this.config;
    const next = { ...this.config };
    if (patch.rayMode === 'targetRay' || patch.rayMode === 'index') {
      next.rayMode = patch.rayMode;
    }
    if (patch.selectionMode === 'native' || patch.selectionMode === 'joint') {
      next.selectionMode = patch.selectionMode;
    }
    if (Number.isFinite(patch.selectCooldownMs) && patch.selectCooldownMs >= 0) {
      next.selectCooldownMs = Math.round(patch.selectCooldownMs);
    }
    const closeM = Number.isFinite(patch.pinchCloseMeters)
      ? patch.pinchCloseMeters
      : next.pinchCloseMeters;
    const openM = Number.isFinite(patch.pinchOpenMeters)
      ? patch.pinchOpenMeters
      : next.pinchOpenMeters;
    if (openM > closeM && closeM > 0) {
      next.pinchCloseMeters = closeM;
      next.pinchOpenMeters = openM;
    }
    this.config = next;
    this._gestureTracker.cfg = next;
    return this.config;
  }

  /**
   * VR ayar paneli için anlık sol/sağ el bulunma durumu ve sol avuç yönelimi.
   */
  getHandTrackingStatus(cameraPos = null) {
    let leftIdx = -1;
    let rightIdx = -1;
    for (let i = 0; i < 2; i++) {
      const h = this._handState[i]?.inputSource?.handedness;
      if (h === 'left') leftIdx = i;
      else if (h === 'right') rightIdx = i;
    }
    if (leftIdx === -1) leftIdx = rightIdx === 0 ? 1 : 0;
    if (rightIdx === -1) rightIdx = leftIdx === 1 ? 0 : 1;

    const isHandPresent = (idx) => {
      if (idx < 0 || idx > 1) return false;
      const hand = this._hands[idx];
      const st = this._handState[idx];
      const hasWrist = Boolean(hand?.joints && getJointPos(hand.joints, 'wrist'));
      return hasWrist || Boolean(st?.connected && st?.inputSource?.hand);
    };

    const leftFound = isHandPresent(leftIdx);
    const rightFound = isHandPresent(rightIdx);
    const leftJoints = leftFound ? this._hands[leftIdx]?.joints : null;
    const leftPalmFacing =
      leftFound &&
      !this._handState[leftIdx]?.pinching &&
      !this._handState[leftIdx]?.selecting &&
      Boolean(cameraPos) &&
      isLeftPalmFacingCamera(leftJoints, cameraPos);

    return { leftFound, rightFound, leftPalmFacing };
  }

  getControllerTargetRay(index = 1) {
    const ctrl = this._controllers[index];
    if (!ctrl) return null;
    this._tmpOrigin.set(0, 0, 0);
    this._tmpDir.set(0, 0, -1);
    ctrl.getWorldPosition(this._tmpOrigin);
    ctrl.getWorldQuaternion(this._tmpQuat);
    this._tmpDir.applyQuaternion(this._tmpQuat).normalize();
    return new THREE.Ray(this._tmpOrigin.clone(), this._tmpDir.clone());
  }

  /**
   * 15 sn el hassasiyet testi için anlık özel pinch ve iki ışın örneği döndürür.
   */
  getPrecisionFrameSample() {
    const hand = this._hands[1]?.joints ? this._hands[1] : this._hands[0];
    const handIdx = hand === this._hands[1] ? 1 : 0;
    const pinchRes = hand?.joints
      ? measureXRPinch(hand.joints, this._handState[handIdx].pinching, this.config)
      : { isPinching: false, distanceMeters: Infinity, midpoint: null };
    const indexRay = hand?.joints ? computeIndexRay(hand.joints) : null;
    const targetRay = this.getControllerTargetRay(handIdx);
    return {
      customPinching: pinchRes.isPinching,
      pinchDistMeters: Number.isFinite(pinchRes.distanceMeters) ? pinchRes.distanceMeters : null,
      indexRay,
      targetRay
    };
  }

  _initRig() {
    const rayGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -1.6)
    ]);
    const rayMat = new THREE.LineBasicMaterial({
      color: 0x4a5568,
      transparent: true,
      opacity: 0.28
    });
    const boneMat = new THREE.LineBasicMaterial({
      color: 0x6b7280,
      transparent: true,
      opacity: 0.24
    });
    this._sharedTemplates.push(rayGeo, rayMat, boneMat);

    // El takibi için ince, nötr hedefleme ışını (hover'da hafif belirginleşir)
    const handRayGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -1.2)
    ]);
    const handRayMat = new THREE.LineBasicMaterial({
      color: 0x4a5568,
      transparent: true,
      opacity: 0.26
    });
    this._handRayLine = new THREE.Line(handRayGeo, handRayMat);
    this._handRayLine.name = 'xr_hand_aim_ray';
    this._handRayLine.frustumCulled = false;
    this._handRayLine.visible = false;
    this.scene.add(this._handRayLine);

    for (let i = 0; i < 2; i++) {
      const state = this._handState[i];

      // Kontrolcü + ince ışın
      const ctrl = this.renderer.xr.getController(i);
      const rayLine = new THREE.Line(rayGeo.clone(), rayMat.clone());
      rayLine.name = `xr_ray_${i}`;
      rayLine.visible = false;
      ctrl.add(rayLine);
      this.scene.add(ctrl);
      this._controllers.push(ctrl);
      this._rayLines.push(rayLine);

      const onConnected = (ev) => {
        state.connected = true;
        state.inputSource = ev.data || null;
        rayLine.visible = Boolean(ev.data && !ev.data.hand);
      };
      const onDisconnected = () => {
        state.connected = false;
        state.inputSource = null;
        state.selecting = false;
        state.squeezing = false;
        state.pinching = false;
        rayLine.visible = false;
      };
      const onSelectStart = () => {
        state.selecting = true;
        this.pulseHaptic(0.25, 22, i);
        this.onNativeSelectEvent?.('selectstart', i);
      };
      const onSelectEnd = () => {
        state.selecting = false;
        this.onNativeSelectEvent?.('selectend', i);
      };
      const onSelect = () => {
        this.onNativeSelectEvent?.('select', i);
      };
      const onSqueezeStart = () => {
        state.squeezing = true;
      };
      const onSqueezeEnd = () => {
        state.squeezing = false;
      };

      ctrl.addEventListener('connected', onConnected);
      ctrl.addEventListener('disconnected', onDisconnected);
      ctrl.addEventListener('selectstart', onSelectStart);
      ctrl.addEventListener('selectend', onSelectEnd);
      ctrl.addEventListener('select', onSelect);
      ctrl.addEventListener('squeezestart', onSqueezeStart);
      ctrl.addEventListener('squeezeend', onSqueezeEnd);
      this._listeners.push(
        () => ctrl.removeEventListener('connected', onConnected),
        () => ctrl.removeEventListener('disconnected', onDisconnected),
        () => ctrl.removeEventListener('selectstart', onSelectStart),
        () => ctrl.removeEventListener('selectend', onSelectEnd),
        () => ctrl.removeEventListener('select', onSelect),
        () => ctrl.removeEventListener('squeezestart', onSqueezeStart),
        () => ctrl.removeEventListener('squeezeend', onSqueezeEnd)
      );

      // Kontrolcü 3B modeli (grip) — oturumlar arası tek örnek (birikme önleme)
      const grip = this.renderer.xr.getControllerGrip(i);
      if (!grip.userData._aloftCtrlModel) {
        const ctrlModel = this._ctrlFactory.createControllerModel(grip);
        grip.add(ctrlModel);
        grip.userData._aloftCtrlModel = ctrlModel;
      }
      this.scene.add(grip);
      this._controllerGrips.push(grip);

      // XRHand eklem küreleri (XRHandModelFactory 'spheres') + ince kemik çizgileri
      const hand = this.renderer.xr.getHand(i);
      const applyHandMeshStyle = (model) => {
        // Kırık beyaz Aloft stüdyo estetiğine uyumlu ince, yarı saydam, gölgesiz eklem küreleri
        const mesh = model?.motionController?.handMesh;
        if (mesh && mesh.material) {
          mesh.material.color.setHex(0xd9d6ce);
          mesh.material.roughness = 0.65;
          mesh.material.metalness = 0.04;
          mesh.material.transparent = true;
          mesh.material.opacity = 0.45;
          mesh.castShadow = false;
          mesh.receiveShadow = false;
        }
      };

      let handModel = hand.userData._aloftHandModel || null;
      if (!handModel) {
        handModel = this._handFactory.createHandModel(hand, 'spheres');
        hand.add(handModel);
        hand.userData._aloftHandModel = handModel;
      }
      handModel.visible = this._handsVisible;
      applyHandMeshStyle(handModel);

      const onHandConnected = () => applyHandMeshStyle(handModel);
      hand.addEventListener('connected', onHandConnected);
      this._listeners.push(() => hand.removeEventListener('connected', onHandConnected));
      this.scene.add(hand);
      this._hands.push(hand);
      this._handModels.push(handModel);

      const bonePositions = new Float32Array(XR_HAND_BONES.length * 2 * 3);
      const boneGeo = new THREE.BufferGeometry();
      boneGeo.setAttribute('position', new THREE.BufferAttribute(bonePositions, 3));
      const boneLines = new THREE.LineSegments(boneGeo, boneMat.clone());
      boneLines.frustumCulled = false;
      boneLines.visible = false;
      this.scene.add(boneLines);
      this._handLines.push(boneLines);
    }
  }

  /**
   * Varsa kontrolcü titreşimi (haptic) tetikler.
   */
  pulseHaptic(intensity = 0.25, durationMs = 25, index = -1) {
    const targets = index >= 0 ? [index] : [0, 1];
    for (const i of targets) {
      const gp = this._handState[i]?.inputSource?.gamepad;
      if (!gp) continue;
      try {
        if (gp.hapticActuators && gp.hapticActuators[0]) {
          gp.hapticActuators[0].pulse(intensity, durationMs);
        } else if (gp.vibrationActuator && gp.vibrationActuator.playEffect) {
          gp.vibrationActuator.playEffect('dual-rumble', {
            duration: durationMs,
            strongMagnitude: intensity,
            weakMagnitude: intensity * 0.5
          });
        }
      } catch {
        // Desteklenmeyen haptic sessizce atlanır
      }
    }
  }

  _updateBoneLines(index) {
    const hand = this._hands[index];
    const line = this._handLines[index];
    if (!hand || !line || !hand.joints) {
      if (line) line.visible = false;
      return;
    }

    const posAttr = line.geometry.getAttribute('position');
    const arr = posAttr.array;
    let anyVisible = false;
    let ptr = 0;

    for (const [aName, bName] of XR_HAND_BONES) {
      const pa = getJointPos(hand.joints, aName);
      const pb = getJointPos(hand.joints, bName);
      if (pa && pb) {
        arr[ptr++] = pa.x;
        arr[ptr++] = pa.y;
        arr[ptr++] = pa.z;
        arr[ptr++] = pb.x;
        arr[ptr++] = pb.y;
        arr[ptr++] = pb.z;
        anyVisible = true;
      } else {
        arr[ptr++] = 0;
        arr[ptr++] = 0;
        arr[ptr++] = 0;
        arr[ptr++] = 0;
        arr[ptr++] = 0;
        arr[ptr++] = 0;
      }
    }

    line.visible = anyVisible;
    if (anyVisible) posAttr.needsUpdate = true;
  }

  _getPointerRayForIndex(index) {
    const st = this._handState[index];
    const hand = this._hands[index];
    const ctrl = this._controllers[index];

    // Varsayılan: omuzdan türetilen targetRaySpace (yorgunluk ve titreme en az)
    if (this.config.rayMode !== 'index' && ctrl && st?.connected) {
      this._tmpOrigin.set(0, 0, 0);
      this._tmpDir.set(0, 0, -1);
      ctrl.getWorldPosition(this._tmpOrigin);
      ctrl.getWorldQuaternion(this._tmpQuat);
      this._tmpDir.applyQuaternion(this._tmpQuat).normalize();
      this._tmpRay.origin.copy(this._tmpOrigin);
      this._tmpRay.direction.copy(this._tmpDir);
      return this._tmpRay;
    }

    if (hand?.joints) {
      const ray = computeIndexRay(hand.joints);
      if (ray) return ray;
    }

    if (ctrl && st?.connected) {
      this._tmpOrigin.set(0, 0, 0);
      this._tmpDir.set(0, 0, -1);
      ctrl.getWorldPosition(this._tmpOrigin);
      ctrl.getWorldQuaternion(this._tmpQuat);
      this._tmpDir.applyQuaternion(this._tmpQuat).normalize();
      this._tmpRay.origin.copy(this._tmpOrigin);
      this._tmpRay.direction.copy(this._tmpDir);
      return this._tmpRay;
    }
    return null;
  }

  _getGrabPose(index) {
    const hand = this._hands[index];
    const ctrl = this._controllers[index];
    const st = this._handState[index];
    const wristPos = hand?.joints ? getJointPos(hand.joints, 'wrist') : null;
    const wristQuat = hand?.joints ? getJointQuat(hand.joints, 'wrist') : null;
    const pinchRes = hand?.joints
      ? measureXRPinch(hand.joints, st.pinching, this.config)
      : { isPinching: false, distanceMeters: Infinity, midpoint: null };

    // Varsayılan: Quest 3 yerel selectstart/selectend olayları (sistem filtreli)
    const useNative = this.config.selectionMode !== 'joint' && st.connected;
    const isPinching = useNative ? st.selecting : pinchRes.isPinching;
    const isGrabbing = useNative ? st.selecting || st.squeezing : pinchRes.isPinching;

    if (wristPos && wristQuat) {
      return {
        grabbing: isGrabbing,
        pinching: isPinching,
        pos: pinchRes.midpoint
          ? pinchRes.midpoint.clone()
          : new THREE.Vector3(wristPos.x, wristPos.y, wristPos.z),
        quat: new THREE.Quaternion(wristQuat.x, wristQuat.y, wristQuat.z, wristQuat.w),
        isHand: true
      };
    }

    if (ctrl && st.connected) {
      this._tmpPos.set(0, 0, 0);
      this._tmpQuat.set(0, 0, 0, 1);
      ctrl.getWorldPosition(this._tmpPos);
      ctrl.getWorldQuaternion(this._tmpQuat);
      return {
        grabbing: st.selecting || st.squeezing,
        pinching: st.selecting,
        pos: this._tmpPos.clone(),
        quat: this._tmpQuat.clone(),
        isHand: false
      };
    }
    return { grabbing: false, pinching: false, pos: null, quat: null, isHand: false };
  }

  /**
   * Her XR karesinde çağrılır.
   * @param {number} dtSec
   */
  update(dtSec) {
    if (this._disposed) return;
    const nowMs = performance.now();

    const g0 = this._getGrabPose(0);
    const g1 = this._getGrabPose(1);
    this._handState[0].pinching = g0.pinching;
    this._handState[1].pinching = g1.pinching;

    // Kemik çizgilerini güncelle
    if (this._handsVisible) {
      this._updateBoneLines(0);
      this._updateBoneLines(1);
    } else {
      this._handLines[0].visible = false;
      this._handLines[1].visible = false;
    }

    // İmleç ışını (targetRaySpace öncelikli, yoksa işaret parmağı ışını)
    const ray1 = this._getPointerRayForIndex(1);
    const ray0 = ray1 ? null : this._getPointerRayForIndex(0);
    const ray = ray1 || ray0;
    const activeIdx = ray1 ? 1 : ray0 ? 0 : -1;
    const activeIsNativeTargetRay =
      activeIdx >= 0 &&
      this.config.rayMode !== 'index' &&
      Boolean(this._handState[activeIdx].connected);
    const hasHandJoints =
      activeIdx >= 0 && Boolean(this._hands[activeIdx]?.joints);

    if (ray) {
      if (!activeIsNativeTargetRay && hasHandJoints) {
        if (!this._hasSmoothRay) {
          this._smoothRayDir.copy(ray.direction);
          this._hasSmoothRay = true;
        } else {
          this._smoothRayDir.lerp(ray.direction, 0.45).normalize();
        }
        this._activeRay.origin.copy(ray.origin);
        this._activeRay.direction.copy(this._smoothRayDir);
      } else {
        this._hasSmoothRay = false;
        this._activeRay.copy(ray);
      }
      this.isPointerActive = true;

      // El takibi görünür hedef ışını (tut-çevir / ölçekleme sırasında gizli)
      if (this._handRayLine) {
        if (hasHandJoints && this._handsVisible && !this.isDragging) {
          const posAttr = this._handRayLine.geometry.getAttribute('position');
          const o = this._activeRay.origin;
          const d = this._activeRay.direction;
          const len = 1.2;
          posAttr.setXYZ(0, o.x, o.y, o.z);
          posAttr.setXYZ(1, o.x + d.x * len, o.y + d.y * len, o.z + d.z * len);
          posAttr.needsUpdate = true;
          this._handRayLine.visible = true;
        } else {
          this._handRayLine.visible = false;
        }
      }

      this._rayLines[1].visible = Boolean(
        this._handState[1].connected && !this._handState[1].inputSource?.hand
      );
      this._rayLines[0].visible = Boolean(
        this._handState[0].connected && !this._handState[0].inputSource?.hand
      );
    } else {
      this.isPointerActive = false;
      this._hasSmoothRay = false;
      if (this._handRayLine) this._handRayLine.visible = false;
    }

    // İki el pinch -> ölçek (0.5x..2.0x) + taşıma
    if (g0.grabbing && g1.grabbing && g0.pos && g1.pos && this.modelRoot) {
      this._gestureTracker.reset();
      const dist = Math.max(g0.pos.distanceTo(g1.pos), 0.04);
      this._tmpMid.copy(g0.pos).add(g1.pos).multiplyScalar(0.5);

      if (!this._twoHandActive) {
        this._twoHandActive = true;
        this._singleGrabHand = -1;
        this._angVelRadPerSec = 0;
        this.isDragging = true;
        this._twoHandStartDist = dist;
        this._twoHandStartScale = this.modelRoot.scale.x;
        this._twoHandPrevMid.copy(this._tmpMid);
        emitSound('grab:start', { eller: 2 });
      } else {
        const ratio = dist / this._twoHandStartDist;
        const targetScale = THREE.MathUtils.clamp(
          this._twoHandStartScale * ratio,
          this.baseScale * this.config.minScaleFactor,
          this.baseScale * this.config.maxScaleFactor
        );
        const scaleDelta = Math.abs(targetScale - this.modelRoot.scale.x);
        this.modelRoot.scale.setScalar(targetScale);
        if (scaleDelta > 0.002) {
          emitSound('zoom:delta', { hiz: Math.min(1, scaleDelta * 25) });
        }

        this._tmpPan.copy(this._tmpMid).sub(this._twoHandPrevMid);
        this.modelRoot.position.add(this._tmpPan);
        this._twoHandPrevMid.copy(this._tmpMid);
      }
      return;
    }

    if (this._twoHandActive) {
      this._twoHandActive = false;
      this.isDragging = false;
      this._gestureTracker.reset();
      this._gestureTracker.cooldownUntilMs = Math.max(
        this._gestureTracker.cooldownUntilMs,
        nowMs + this.config.gestureCooldownMs
      );
      emitSound('grab:end', { eller: 2 });
    }

    // Tek el pinch / select -> kısa tık = onSelect; tut-çevir = delta rotasyon + atalet
    const grabIdx = g0.grabbing ? 0 : g1.grabbing ? 1 : -1;
    const grabPose = grabIdx === 0 ? g0 : grabIdx === 1 ? g1 : null;

    if (grabIdx !== -1 && grabPose?.pos && grabPose?.quat) {
      this._gestureTracker.reset();
      if (this._singleGrabHand !== grabIdx) {
        this._singleGrabHand = grabIdx;
        this._angVelRadPerSec = 0;
        this._singleGrabStartMs = nowMs;
        this._singleGrabStartPos.copy(grabPose.pos);
        this._singleGrabMaxMove = 0;
        this._singlePrevQuat.copy(grabPose.quat);
        this._singlePrevPos.copy(grabPose.pos);
        this.isDragging = false;
      } else {
        const moved = grabPose.pos.distanceTo(this._singleGrabStartPos);
        if (moved > this._singleGrabMaxMove) this._singleGrabMaxMove = moved;

        if (
          !this.isDragging &&
          (moved > this.config.shortPinchMaxMoveMeters ||
            nowMs - this._singleGrabStartMs > this.config.shortPinchMaxMs)
        ) {
          this.isDragging = true;
          emitSound('grab:start', { eller: 1 });
        }

        if (this.isDragging && this.modelRoot) {
          this._invPrevQuat.copy(this._singlePrevQuat).invert();
          this._deltaQuat.copy(grabPose.quat).multiply(this._invPrevQuat);
          this.modelRoot.quaternion.premultiply(this._deltaQuat);

          // Atalet için açısal hız
          const angle = 2 * Math.acos(THREE.MathUtils.clamp(Math.abs(this._deltaQuat.w), 0, 1));
          if (angle > 1e-4 && dtSec > 1e-4) {
            const s = Math.sqrt(Math.max(1 - this._deltaQuat.w * this._deltaQuat.w, 1e-8));
            const sign = this._deltaQuat.w >= 0 ? 1 : -1;
            this._angVelAxis
              .set(
                (this._deltaQuat.x / s) * sign,
                (this._deltaQuat.y / s) * sign,
                (this._deltaQuat.z / s) * sign
              )
              .normalize();
            this._angVelRadPerSec = Math.min(angle / dtSec, this.config.maxAngularVel);
          }
        }
        this._singlePrevQuat.copy(grabPose.quat);
        this._singlePrevPos.copy(grabPose.pos);
      }
      return;
    }

    if (this._singleGrabHand !== -1) {
      const durationMs = nowMs - this._singleGrabStartMs;
      const wasShort =
        !this.isDragging &&
        durationMs < this.config.shortPinchMaxMs &&
        this._singleGrabMaxMove < this.config.shortPinchMaxMoveMeters;
      const releasedIdx = this._singleGrabHand;

      if (this.isDragging) {
        this._gestureTracker.reset();
        this._gestureTracker.cooldownUntilMs = Math.max(
          this._gestureTracker.cooldownUntilMs,
          nowMs + this.config.gestureCooldownMs
        );
        emitSound('grab:end', { eller: 1 });
      }
      this._singleGrabHand = -1;
      this.isDragging = false;

      if (wasShort) {
        this._angVelRadPerSec = 0;
        const clickRay = this._getPointerRayForIndex(releasedIdx) || this._activeRay;
        this.pulseHaptic(0.3, 28, releasedIdx);
        if (this.onTuneUiRayCheck?.(clickRay.clone())) {
          return;
        }
        if (this.onBenchmarkUiRayCheck?.(clickRay.clone())) {
          return;
        }
        const cooldownMs = Number(this.config.selectCooldownMs ?? 0);
        if (cooldownMs > 0 && nowMs - this._lastSelectAtMs < cooldownMs) {
          return;
        }
        this._lastSelectAtMs = nowMs;
        this.onSelect?.(clickRay.clone());
      }
    }

    // Bırakınca açısal hız atalet sönümü
    if (this.modelRoot && this._angVelRadPerSec > this.config.inertiaStopEps) {
      this._stepQuat.setFromAxisAngle(this._angVelAxis, this._angVelRadPerSec * dtSec);
      this.modelRoot.quaternion.premultiply(this._stepQuat);
      this._angVelRadPerSec *= Math.exp(-this.config.inertiaDamping * dtSec);
      if (this._angVelRadPerSec <= this.config.inertiaStopEps) {
        this._angVelRadPerSec = 0;
      }
    }

    // İki el patlat / topla (açık avuç uzaklaştırma / birleştirme veya yumruk)
    const pose0 = classifyXRHandPose(this._hands[0]?.joints, this.config);
    const pose1 = classifyXRHandPose(this._hands[1]?.joints, this.config);
    const p0 = getJointPos(this._hands[0]?.joints, 'wrist');
    const p1 = getJointPos(this._hands[1]?.joints, 'wrist');

    const gRes = this._gestureTracker.update({
      poseA: pose0,
      posA: p0,
      poseB: pose1,
      posB: p1,
      pinchingAny: g0.grabbing || g1.grabbing,
      nowMs
    });

    if (gRes.holdProgress > 0) {
      emitSound('hold:progress', { jest: 'FIST', progress: gRes.holdProgress });
    }
    if (gRes.action === 'explode') {
      this.onExplode?.();
    } else if (gRes.action === 'collapse') {
      this.onCollapse?.();
    }
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    for (const off of this._listeners) {
      try {
        off();
      } catch {
        // Yok say
      }
    }
    this._listeners = [];

    if (this._handRayLine) {
      this._handRayLine.geometry?.dispose?.();
      this._handRayLine.material?.dispose?.();
      this.scene.remove(this._handRayLine);
      this._handRayLine = null;
    }
    for (const tpl of this._sharedTemplates) {
      tpl?.dispose?.();
    }
    this._sharedTemplates = [];
    for (const line of this._rayLines) {
      line.geometry?.dispose?.();
      line.material?.dispose?.();
      line.parent?.remove(line);
    }
    for (const line of this._handLines) {
      line.geometry?.dispose?.();
      line.material?.dispose?.();
      this.scene.remove(line);
    }
    for (const ctrl of this._controllers) {
      this.scene.remove(ctrl);
    }
    for (const grip of this._controllerGrips) {
      this.scene.remove(grip);
    }
    for (const hand of this._hands) {
      this.scene.remove(hand);
    }
    this._rayLines = [];
    this._handLines = [];
    this._controllers = [];
    this._controllerGrips = [];
    this._hands = [];
    this._handModels = [];
    this.isPointerActive = false;
    this.isDragging = false;
  }
}
