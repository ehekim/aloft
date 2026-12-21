/**
 * Aloft — Ana Giriş ve Sahne Orkestrasyonu
 *
 * Ağır modüller ihtiyaç anında dinamik import edilir:
 *  - XRHandInput / VRButton: yalnızca WebXR destekleniyorsa
 *  - AutoBenchmark / VRBenchUI: yalnızca ?bench=1, B tuşu veya XR oturumunda
 *  - PerfBenchmark / SoundPanel: yalnızca ?debug=1 ile
 */

import * as THREE from 'three';
import './style.css';
import { createScene } from './scene.js';
import { ExplodeController } from './explode.js';
import { LabelManager } from './labels.js';
import { MouseInput } from './input/MouseInput.js';
import { HoverStabilizer, HoverDebugOverlay } from './hover/hoverStabilizer.js';
import { emitSound } from './audio/events.js';
import { registerDeviceSoundMaterials } from './audio/soundConfig.js';
import {
  APP_CONFIG,
  HOVER_CONFIG,
  isDebugEnabled,
  parseBenchmarkUrlParams,
  parseEnvVariant,
  parseTuneParams,
  toXRHandOverrides,
  formatActiveTuneSummary
} from './config/appConfig.js';
import { createHudController } from './app/hudController.js';
import { createPartsDrawer } from './app/partsDrawer.js';
import { createAudioController } from './app/audioController.js';
import {
  DEVICE_CATALOG,
  parseDeviceParam,
  loadDevicePackage
} from './devices/deviceRegistry.js';
import { disposeObject3D, countSceneStats } from './devices/shared/primitives.js';

function isWebGLAvailable() {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext && (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    );
  } catch {
    return false;
  }
}

async function init() {
  const debugEnabled = isDebugEnabled();
  const benchParams = parseBenchmarkUrlParams(window.location.search);
  const envVariant = parseEnvVariant(window.location.search);
  const tuneParams = parseTuneParams(window.location.search);
  const liveTuneValues = { ...tuneParams.values };
  if (tuneParams.tuneEnabled || tuneParams.hasAnyOverride || tuneParams.ignored.length > 0) {
    console.info('[Aloft Tune] Aktif ayarlar:', formatActiveTuneSummary(liveTuneValues), {
      tune: tuneParams.tuneEnabled,
      values: liveTuneValues,
      ignored: tuneParams.ignored
    });
  }
  const hud = createHudController({ debugEnabled });
  const container = document.getElementById('app');

  if (!isWebGLAvailable()) {
    hud.showFatalError(
      'Tarayıcınızda WebGL kullanılamıyor. Donanım hızlandırmayı açıp sayfayı yenileyin.'
    );
    return;
  }

  hud.setSplashProgress(20);

  // Cihaz paketini ve 3B modeli createScene'den ÖNCE yükle ki canvas DOM'a
  // girdiğinde tüm HUD dinleyicileri aynı tick içinde senkron bağlanmış olsun.
  const initialDeviceId = parseDeviceParam(window.location.search);
  let activeDevicePkg = await loadDevicePackage(initialDeviceId);
  let partsData = activeDevicePkg.partsData;
  let activePartLessonMap = activeDevicePkg.partLessonMap || {};
  registerDeviceSoundMaterials(activeDevicePkg.soundMaterials || {});
  let builtModel = await activeDevicePkg.buildModel(partsData);
  let rootGroup = builtModel.rootGroup;
  let partNodes = builtModel.partNodes;
  let animHooks = builtModel.animHooks || null;
  hud.setSplashProgress(50);

  let sceneCtx;
  try {
    sceneCtx = createScene(container, {
      framebufferScale: benchParams.framebufferScale,
      foveation: liveTuneValues.foveation,
      envVariant
    });
  } catch {
    hud.showFatalError('3B sahne başlatılamadı. Lütfen tarayıcınızı güncelleyip tekrar deneyin.');
    return;
  }

  const audio = createAudioController({ debugEnabled, showToast: hud.showToast });

  const handleWheelSound = (event) => {
    const speed = Math.min(1, Math.abs(event.deltaY) / APP_CONFIG.wheelSpeedNormPx);
    if (speed > 0.01) emitSound('zoom:delta', { hiz: speed });
  };
  sceneCtx.renderer.domElement.addEventListener('wheel', handleWheelSound, { passive: true });

  sceneCtx.scene.add(rootGroup);
  hud.setSplashProgress(85);

  const labels = new LabelManager(container, sceneCtx.scene);
  labels.setXRLabelScale(liveTuneValues.label);
  const hoverStabilizer = new HoverStabilizer(HOVER_CONFIG);
  hoverStabilizer.setXRMinAngleMultiplier(liveTuneValues.hover);
  const hoverDebugOverlay = debugEnabled ? new HoverDebugOverlay(container) : null;
  const {
    btnTabExplore,
    btnLessons,
    btnHowItWorks,
    btnSignalPath,
    btnPartsToggle,
    btnPartsClose,
    partsDrawerEl,
    partsTreeEl,
    partsCountEl,
    btnExplode,
    btnResetView,
    btnBack,
    btnZoomIn,
    btnZoomOut,
    partLessonLinkEl
  } = hud.elements;

  const _zoomOffset = new THREE.Vector3();
  const zoomCameraBy = (factor) => {
    const controls = sceneCtx.controls;
    const camera = controls.object;
    _zoomOffset.copy(camera.position).sub(controls.target);
    const currentDist = _zoomOffset.length();
    if (currentDist < 1e-5) return;
    const nextDist = THREE.MathUtils.clamp(
      currentDist * factor,
      controls.minDistance,
      controls.maxDistance
    );
    controls.dispatchEvent({ type: 'start' });
    _zoomOffset.normalize().multiplyScalar(nextDist);
    camera.position.copy(controls.target).add(_zoomOffset);
    camera.lookAt(controls.target);
    controls.update();
  };

  const handleZoomIn = () => {
    emitSound('ui:click', { id: 'zoom-in' });
    emitSound('zoom:delta', { hiz: 0.45 });
    zoomCameraBy(APP_CONFIG.zoomInFactor);
  };
  const handleZoomOut = () => {
    emitSound('ui:click', { id: 'zoom-out' });
    emitSound('zoom:delta', { hiz: 0.45 });
    zoomCameraBy(APP_CONFIG.zoomOutFactor);
  };
  btnZoomIn?.addEventListener('click', handleZoomIn);
  btnZoomOut?.addEventListener('click', handleZoomOut);

  // Hiyerarşik ebeveyn haritası (parça ağacından iç parçalara doğrudan erişim için)
  const parentById = new Map();
  const buildParentMap = (node, parentId = null) => {
    if (parentId) parentById.set(node.id, parentId);
    for (const child of node.cocuklar || []) {
      buildParentMap(child, node.id);
    }
  };
  buildParentMap(partsData);

  let explodeController;
  let lastHoveredId = null;
  let focusedPartId = null;
  let treeHoveredId = null;
  let partsDrawer = null;
  let signalPathPlayer = null;
  let howItWorksPanel = null;
  /** @type {Array<{ deviceId: string, label: string, partLabel?: string }>} */
  const deviceReturnStack = [];

  const publishDeviceState = () => {
    const stats = countSceneStats(rootGroup);
    window.__aloftDeviceState = {
      deviceId: activeDevicePkg.id,
      rootId: partsData.id,
      partCount: explodeController?.getAllPartIds().size || 0,
      triangles: stats.triangles,
      meshes: stats.meshes,
      geometries: sceneCtx.renderer.info?.memory?.geometries || 0,
      returnDepth: deviceReturnStack.length
    };
    if (!lessonController?.isOpen) {
      const deviceLabel =
        activeDevicePkg.device?.kisaAd || activeDevicePkg.device?.ad || '';
      document.title = deviceLabel ? `Aloft · ${deviceLabel}` : 'Aloft';
    }
  };

  const getBreadcrumbPrefix = () => {
    const out = [];
    for (const item of deviceReturnStack) {
      out.push({ label: item.label, returnable: true, deviceId: item.deviceId });
      if (item.partLabel) {
        out.push({ label: item.partLabel, returnable: false });
      }
    }
    return out;
  };

  const refreshHUD = () => {
    hud.updateExplodeHUD(
      explodeController,
      (levelId) => {
        focusedPartId = null;
        explodeController.jumpToLevel(levelId);
        frameCurrentLevel();
      },
      {
        focusedPartId,
        devicePrefix: getBreadcrumbPrefix(),
        rootShortName: activeDevicePkg.device?.kisaAd || null,
        onJumpDevice: () => {
          const prev = deviceReturnStack.pop();
          if (prev) switchDevice(prev.deviceId, { pushReturn: false });
        },
        onClearFocus: () => {
          focusedPartId = null;
          lastHoveredId = null;
          labels.hide();
          sceneCtx.setHoveredPart(null);
          frameCurrentLevel();
          refreshHUD();
        }
      }
    );
    partsDrawer?.setActivePart(
      focusedPartId || treeHoveredId || lastHoveredId,
      explodeController.getCurrentLevelId()
    );
    if (btnSignalPath) {
      const hasPaths = (activeDevicePkg.signalPaths?.paths || []).length > 0;
      btnSignalPath.hidden = !hasPaths;
    }
  };

  const frameCurrentLevel = ({ immediate = false, useDefaultAngle = false } = {}) => {
    if (sceneCtx.renderer.xr.isPresenting) return;
    const currentId = explodeController.getCurrentLevelId();
    const isExpanded = explodeController.isLevelExpanded(currentId);
    const box = explodeController.getTargetBoundingBox(currentId, isExpanded);
    sceneCtx.frameBoundingBox(box, {
      fillRatio: activeDevicePkg.device?.kameraFillRatio || APP_CONFIG.frameFillRatio,
      immediate,
      useDefaultAngle
    });
    if (!box.isEmpty()) {
      const sphere = box.getBoundingSphere(new THREE.Sphere());
      sceneCtx.controls.minDistance = Math.max(
        sphere.radius * APP_CONFIG.minZoomRadiusFactor,
        APP_CONFIG.minZoomFloor
      );
    }
  };

  let activePartIdSet = new Set();
  const refreshActivePartIds = () => {
    activePartIdSet = new Set(explodeController.getActivePartIds());
  };

  const createExplodeForActiveDevice = () =>
    new ExplodeController(partsData, partNodes, {
      explodePresets: activeDevicePkg.explodePresets || null,
      onStateChange: (state) => {
        refreshHUD();
        audio.setSceneState(state);
      },
      onLevelChange: () => {
        lastHoveredId = null;
        hoverStabilizer.reset();
        hoverDebugOverlay?.clear();
        explodeController.setHoverCalm(null, []);
        refreshActivePartIds();
        labels.hide({ immediate: true });
        sceneCtx.setHoveredPart(null);
        refreshHUD();
      }
    });

  explodeController = createExplodeForActiveDevice();
  refreshActivePartIds();

  frameCurrentLevel({ immediate: true, useDefaultAngle: true });
  refreshHUD();

  // Raycast çözümleme
  const raycaster = new THREE.Raycaster();
  const pointerVec = new THREE.Vector2();
  let allPartIds = explodeController.getAllPartIds();

  function resolveRaycastHit(pointer, mode = 'hover') {
    rootGroup.updateMatrixWorld(true);
    sceneCtx.camera.updateMatrixWorld();

    if (pointer instanceof THREE.Ray) {
      raycaster.ray.copy(pointer);
    } else {
      pointerVec.set(pointer.x, pointer.y);
      raycaster.setFromCamera(pointerVec, sceneCtx.camera);
    }

    const intersects = raycaster.intersectObjects([rootGroup], true);
    if (intersects.length === 0) return { id: null, depth: Infinity };

    const currentLevelId = explodeController.getCurrentLevelId();
    const isSubLevel = explodeController.getLevelStack().length > 1;

    let cur = intersects[0].object;
    while (cur) {
      if (cur.name && allPartIds.has(cur.name)) {
        if (activePartIdSet.has(cur.name)) {
          return { id: cur.name, depth: intersects[0].distance };
        }
        if (mode === 'select' && isSubLevel && cur.name === currentLevelId) {
          return { id: currentLevelId, depth: intersects[0].distance };
        }
      }
      cur = cur.parent;
    }
    return { id: null, depth: Infinity };
  }

  let inputMode = 'mouse';
  let xrSessionSeq = 0;

  const handleBackAction = () => {
    if (hud.hasOpenPopover()) {
      hud.closeAllPopovers();
      return;
    }
    if (focusedPartId) {
      focusedPartId = null;
      lastHoveredId = null;
      labels.hide();
      sceneCtx.setHoveredPart(null);
      emitSound('back');
      frameCurrentLevel();
      refreshHUD();
      return;
    }
    if (explodeController.exitSubLevel()) {
      emitSound('back');
      frameCurrentLevel();
      return;
    }
    if (deviceReturnStack.length > 0) {
      const prev = deviceReturnStack.pop();
      emitSound('back');
      switchDevice(prev.deviceId, { pushReturn: false });
    }
  };

  let switchSeq = 0;
  const switchDevice = async (nextDeviceId, { pushReturn = false, partLabel = null } = {}) => {
    const mySeq = ++switchSeq;
    const prevId = activeDevicePkg.id;
    const prevLabel = activeDevicePkg.device?.kisaAd || prevId;
    if (nextDeviceId === prevId && !pushReturn) return;

    howItWorksPanel?.close();
    signalPathPlayer?.stop();
    labels.hide({ immediate: true });
    sceneCtx.setHoveredPart(null);
    hoverStabilizer.reset();
    hoverDebugOverlay?.clear();
    hud.updatePartLessonLink(null);

    let nextPkg;
    try {
      nextPkg = await loadDevicePackage(nextDeviceId);
    } catch {
      hud.showToast('Cihaz modeli yüklenemedi.');
      return;
    }
    if (mySeq !== switchSeq) return;

    if (pushReturn) {
      deviceReturnStack.push({ deviceId: prevId, label: prevLabel, partLabel });
    }

    // Eski cihazın tüm GPU kaynaklarını temizle
    sceneCtx.scene.remove(rootGroup);
    disposeObject3D(rootGroup);

    activeDevicePkg = nextPkg;
    partsData = nextPkg.partsData;
    activePartLessonMap = nextPkg.partLessonMap || {};
    registerDeviceSoundMaterials(nextPkg.soundMaterials || {});
    builtModel = await nextPkg.buildModel(partsData);
    rootGroup = builtModel.rootGroup;
    partNodes = builtModel.partNodes;
    animHooks = builtModel.animHooks || null;
    sceneCtx.scene.add(rootGroup);

    parentById.clear();
    buildParentMap(partsData);
    focusedPartId = null;
    lastHoveredId = null;
    treeHoveredId = null;
    explodeController = createExplodeForActiveDevice();
    allPartIds = explodeController.getAllPartIds();
    refreshActivePartIds();
    partsDrawer?.setPartsData(partsData);
    lessonController?.setSceneTarget?.({ rootGroup, partNodes, explodeController });

    hud.renderDevicePicker(DEVICE_CATALOG, activeDevicePkg.id, (id) => {
      deviceReturnStack.length = 0;
      switchDevice(id, { pushReturn: false });
    });
    frameCurrentLevel({ immediate: true, useDefaultAngle: true });
    refreshHUD();
    publishDeviceState();
  };

  hud.renderDevicePicker(DEVICE_CATALOG, activeDevicePkg.id, (id) => {
    deviceReturnStack.length = 0;
    switchDevice(id, { pushReturn: false });
  });
  publishDeviceState();

  const handleExplodeToggle = () => {
    hud.dismissInvite();
    emitSound('ui:click', { id: 'explode-toggle' });
    if (explodeController.isLevelExpanded(explodeController.getCurrentLevelId())) {
      explodeController.collapse();
    } else {
      explodeController.explode();
    }
    frameCurrentLevel();
  };

  const handleResetView = () => {
    hud.dismissInvite();
    focusedPartId = null;
    treeHoveredId = null;
    clearHoverState();
    emitSound('ui:click', { id: 'reset-view' });
    frameCurrentLevel({ useDefaultAngle: true });
    refreshHUD();
  };

  btnExplode?.addEventListener('click', handleExplodeToggle);
  btnResetView?.addEventListener('click', handleResetView);

  const navigateToPartLevel = (levelId) => {
    if (explodeController.getCurrentLevelId() === levelId) return;
    const stack = explodeController.getLevelStack();
    if (stack.includes(levelId)) {
      explodeController.jumpToLevel(levelId);
      return;
    }
    explodeController.jumpToLevel(partsData.id);
    const chain = [];
    let cur = levelId;
    while (cur && cur !== partsData.id) {
      chain.unshift(cur);
      cur = parentById.get(cur);
    }
    for (const stepId of chain) {
      explodeController.enterSubLevel(stepId);
    }
  };

  const selectPartFromTree = (partId) => {
    hud.dismissInvite();
    if (partId === partsData.id) {
      focusedPartId = null;
      explodeController.jumpToLevel(partsData.id);
      frameCurrentLevel({ useDefaultAngle: true });
      refreshHUD();
      return;
    }
    if (explodeController.hasChildren(partId)) {
      focusedPartId = null;
      navigateToPartLevel(partId);
      emitSound('select', { id: partId });
      frameCurrentLevel();
      const obj = partNodes.get(partId);
      const info = explodeController.getPartData(partId);
      if (obj && info) {
        sceneCtx.setHoveredPart(obj);
        labels.show(info, obj, true);
      }
      refreshHUD();
      return;
    }
    const parentId = parentById.get(partId) || partsData.id;
    navigateToPartLevel(parentId);
    focusedPartId = partId;
    const obj = partNodes.get(partId);
    const info = explodeController.getPartData(partId);
    if (obj && info) {
      sceneCtx.setHoveredPart(obj);
      labels.show(info, obj, false);
      sceneCtx.focusOnObject(obj);
      hud.updatePartLessonLink(activePartLessonMap[partId] || null);
    }
    emitSound('select', { id: partId });
    refreshHUD();
  };

  partsDrawer = createPartsDrawer({
    drawerEl: partsDrawerEl,
    treeEl: partsTreeEl,
    countEl: partsCountEl,
    toggleBtn: btnPartsToggle,
    closeBtn: btnPartsClose,
    partsData,
    onHoverPart: (partId) => {
      treeHoveredId = partId;
      if (partId) hud.dismissInvite();
    },
    onSelectPart: selectPartFromTree
  });

  const bindInputCallbacks = (adapter) => {
    adapter.onExplode = () => {
      hud.dismissInvite();
      explodeController.explode();
      frameCurrentLevel();
    };
    adapter.onCollapse = () => {
      hud.dismissInvite();
      explodeController.collapse();
      frameCurrentLevel();
    };
    adapter.onBack = handleBackAction;
    adapter.onSelect = (pointer) => {
      hud.dismissInvite();
      focusedPartId = null;
      const hitId =
        lastHoveredId && activePartIdSet.has(lastHoveredId)
          ? lastHoveredId
          : resolveRaycastHit(pointer, 'select').id;
      if (inputMode === 'xr' && hitId === null) {
        if (explodeController.exitSubLevel()) {
          emitSound('back');
          frameCurrentLevel();
        }
        return;
      }
      const hitInfo = hitId ? explodeController.getPartData(hitId) : null;
      if (hitInfo?.crossDeviceId && inputMode !== 'xr') {
        emitSound('select', { id: hitId });
        switchDevice(hitInfo.crossDeviceId, { pushReturn: true, partLabel: hitInfo.ad });
        return;
      }
      const action = explodeController.handleSelect(hitId);
      if (action === 'entered') {
        emitSound('select', { id: hitId });
        frameCurrentLevel();
      } else if (action === 'exited') {
        emitSound('back');
        frameCurrentLevel();
      }
    };
  };

  const createMouseAdapter = () => {
    const adapter = new MouseInput(sceneCtx.renderer.domElement, {
      explodeButton: null,
      collapseButton: null,
      backButton: btnBack
    });
    bindInputCallbacks(adapter);
    return adapter;
  };

  let activeInput = createMouseAdapter();

  const clearHoverState = () => {
    lastHoveredId = null;
    hoverStabilizer.reset();
    hoverDebugOverlay?.clear();
    explodeController.setHoverCalm(null, []);
    sceneCtx.setHoveredPart(null);
    labels.hide({ immediate: true });
    sceneCtx.renderer.domElement.style.cursor = 'grab';
  };

  // Lazy-loaded modüller
  let perfBenchmark = null;
  let autoBenchmark = null;
  let vrBenchUI = null;
  let vrTuneUI = null;
  let vrButton = null;
  let lessonController = null;
  let frameCount = 0;

  const applyXRTargetFrameRate = async (session, targetHz) => {
    if (!session || !targetHz || typeof session.updateTargetFrameRate !== 'function') return;
    const supported = session.supportedFrameRates;
    if (supported && !Array.from(supported).includes(targetHz)) return;
    try {
      await session.updateTargetFrameRate(targetHz);
    } catch {
      // Cihaz istenen Hz değerini desteklemiyorsa sessizce atla
    }
  };

  const publishLoopState = () => {
    window.__aloftLoopState = {
      running: loopRunning,
      suspendedByLessons: false,
      frameCount
    };
  };

  const ensureLessonController = async () => {
    if (lessonController) return lessonController;
    const { LessonController } = await import('./lessons/lessonController.js');
    lessonController = new LessonController({
      scene: sceneCtx.scene,
      rootGroup,
      partNodes,
      explodeController,
      sceneCtx,
      frameCurrentLevel,
      onRequestResize: () => handleResize(),
      onClose: () => {
        hud.setActiveTab('explore');
        if (!sceneCtx.renderer.xr.isPresenting) {
          hud.setHudHidden(false);
        }
      },
      onOpenDevice: (deviceId) => {
        deviceReturnStack.length = 0;
        switchDevice(deviceId, { pushReturn: false });
      }
    });
    return lessonController;
  };

  const openLessons = async (opts = {}) => {
    if (sceneCtx.renderer.xr.isPresenting) return;
    hud.dismissInvite();
    audio.handleFirstGesture();
    audio.closePopovers();
    hud.closeAllPopovers();
    partsDrawer?.close({ restoreFocus: false });
    hud.updatePartLessonLink(null);
    labels.hide();
    sceneCtx.setHoveredPart(null);
    const lc = await ensureLessonController();
    hud.setActiveTab('lessons');
    hud.setHudHidden(true);
    await lc.open(opts);
  };

  const handleExploreTabClick = () => {
    if (lessonController?.isOpen) {
      lessonController.close();
    }
    hud.setActiveTab('explore');
  };

  const handleSignalPathClick = async () => {
    if (inputMode === 'xr' || lessonController?.isOpen) return;
    const paths = activeDevicePkg.signalPaths?.paths || [];
    if (paths.length === 0) return;
    if (!signalPathPlayer) {
      const { SignalPathPlayer } = await import('./devices/signalPathPlayer.js');
      signalPathPlayer = new SignalPathPlayer({ scene: sceneCtx.scene });
    }
    if (signalPathPlayer.isActive()) {
      signalPathPlayer.stop();
    } else {
      signalPathPlayer.start(paths[0], partNodes);
    }
  };

  const handleHowItWorksClick = async () => {
    if (inputMode === 'xr' || lessonController?.isOpen) return;
    hud.dismissInvite();
    audio.closePopovers();
    hud.closeAllPopovers();
    if (!howItWorksPanel) {
      const { HowItWorksPanel } = await import('./devices/howItWorks/howItWorksPanel.js');
      howItWorksPanel = new HowItWorksPanel({
        getContext: () => ({
          devicePkg: activeDevicePkg,
          explodeController,
          partNodes,
          sceneCtx,
          animHooks,
          frameCurrentLevel,
          startSignalPath: async (pathObj) => {
            if (!signalPathPlayer) {
              const { SignalPathPlayer } = await import('./devices/signalPathPlayer.js');
              signalPathPlayer = new SignalPathPlayer({ scene: sceneCtx.scene });
            }
            signalPathPlayer.start(pathObj, partNodes);
          },
          stopSignalPath: () => signalPathPlayer?.stop()
        })
      });
    }
    howItWorksPanel.toggle();
  };

  btnSignalPath?.addEventListener('click', handleSignalPathClick);
  btnHowItWorks?.addEventListener('click', handleHowItWorksClick);

  const handleLessonsBtnClick = () => {
    howItWorksPanel?.close();
    signalPathPlayer?.stop();
    openLessons({});
  };

  const handlePartLessonLinkClick = () => {
    const lessonId = partLessonLinkEl?.dataset?.lessonId;
    const bridgeStepId = partLessonLinkEl?.dataset?.bridgeStepId || null;
    if (!lessonId) return;
    openLessons({ lessonId, stepId: bridgeStepId });
  };

  btnTabExplore?.addEventListener('click', handleExploreTabClick);
  btnLessons?.addEventListener('click', handleLessonsBtnClick);
  partLessonLinkEl?.addEventListener('click', handlePartLessonLinkClick);

  const ensurePerfBenchmark = async () => {
    if (!debugEnabled) return null;
    if (perfBenchmark) return perfBenchmark;
    const { PerfBenchmark } = await import('./perfBenchmark.js');
    perfBenchmark = new PerfBenchmark({
      setBenchmarkQuality: (override) => sceneCtx.setBenchmarkQuality(override),
      getGpuInfo: () => sceneCtx.getGpuInfo()
    });
    return perfBenchmark;
  };

  const ensureAutoBenchmark = async ({ withVRUI = false } = {}) => {
    if (withVRUI && !vrBenchUI) {
      const { VRBenchUI } = await import('./benchmark/vrBenchUI.js');
      vrBenchUI = new VRBenchUI(sceneCtx.scene);
    }
    if (!autoBenchmark) {
      const { AutoBenchmark } = await import('./benchmark/autoBenchmark.js');
      autoBenchmark = new AutoBenchmark({
        sceneCtx,
        explodeController,
        labels,
        vrBenchUI,
        getInputMode: () => inputMode,
        getActiveInput: () => activeInput,
        getXRSession: () => sceneCtx.renderer.xr.getSession(),
        getActiveLabelEntries: () =>
          explodeController.getActivePartIds().map((id) => ({
            partData: explodeController.getPartData(id),
            object3D: partNodes.get(id),
            hasChildren: explodeController.hasChildren(id)
          }))
      });
    } else if (vrBenchUI && !autoBenchmark.vrBenchUI) {
      autoBenchmark.vrBenchUI = vrBenchUI;
    }
    return autoBenchmark;
  };

  const handleModeKeyDown = async (event) => {
    const tag = event.target?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || event.target?.isContentEditable) return;
    audio.handleFirstGesture();

    if (event.key === 'm' || event.key === 'M') {
      audio.toggleMute();
    } else if (event.key === 'r' || event.key === 'R') {
      if (inputMode !== 'xr' && !lessonController?.isOpen) {
        handleResetView();
      }
    } else if (debugEnabled && (event.key === 't' || event.key === 'T')) {
      audio.toggleSoundPanel();
    } else if (event.key === 'b' || event.key === 'B') {
      if (inputMode !== 'xr') {
        const ab = await ensureAutoBenchmark();
        if (ab && !ab.running) ab.start('desktop');
      }
    } else if (debugEnabled && (event.key === 'p' || event.key === 'P')) {
      const pb = await ensurePerfBenchmark();
      if (pb && !pb.running) pb.start();
    } else if (event.key === 'Escape') {
      if (autoBenchmark?.running) autoBenchmark.cancel();
      else if (perfBenchmark?.running) perfBenchmark.cancel();
    }
  };

  window.addEventListener('keydown', handleModeKeyDown);

  // WebXR desteği varsa VRButton ve XR modüllerini dinamik yükle
  let savedDesktopTransform = null;
  let xrModuleRef = null;
  let lastShownXRReportTs = null;

  const handleXRSessionStart = async () => {
    const mySeq = ++xrSessionSeq;

    // Geri sayım aşamasında running henüz false olabileceğinden koşulsuz iptal et
    lessonController?.close();
    autoBenchmark?.cancel();
    if (perfBenchmark?.running) perfBenchmark.cancel();
    audio.closePopovers();
    hud.setHudHidden(true);

    activeInput?.dispose?.();
    activeInput = null;
    inputMode = 'xr';

    savedDesktopTransform = {
      position: rootGroup.position.clone(),
      quaternion: rootGroup.quaternion.clone(),
      scale: rootGroup.scale.clone()
    };

    const { XRHandInput, XR_HAND_CONFIG } = xrModuleRef || (await import('./input/XRHandInput.js'));
    if (mySeq !== xrSessionSeq || !sceneCtx.renderer.xr.isPresenting) return;
    xrModuleRef = { XRHandInput, XR_HAND_CONFIG };

    const box = explodeController.getTargetBoundingBox(explodeController.rootId, false);
    const size = new THREE.Vector3();
    box.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z, 0.1);
    const baseScale = XR_HAND_CONFIG.tabletopSizeMeters / maxDim;
    rootGroup.scale.setScalar(baseScale);
    rootGroup.position.set(
      XR_HAND_CONFIG.tabletopPos[0],
      XR_HAND_CONFIG.tabletopPos[1],
      XR_HAND_CONFIG.tabletopPos[2]
    );
    rootGroup.quaternion.identity();

    sceneCtx.setXRMode(true);
    labels.setXRMode(true);

    const ab = await ensureAutoBenchmark({ withVRUI: true });
    if (mySeq !== xrSessionSeq || !sceneCtx.renderer.xr.isPresenting) return;
    vrBenchUI?.setSessionActive(true);

    const xrInput = new XRHandInput(sceneCtx.renderer, sceneCtx.scene, {
      modelRoot: rootGroup,
      baseScale,
      config: { ...XR_HAND_CONFIG, ...toXRHandOverrides(liveTuneValues) }
    });
    const session = sceneCtx.renderer.xr.getSession();
    if (liveTuneValues.hz !== null) {
      applyXRTargetFrameRate(session, liveTuneValues.hz);
    }

    if (tuneParams.tuneEnabled) {
      if (!vrTuneUI) {
        const { VRTuneUI } = await import('./tune/vrTuneUI.js');
        if (mySeq !== xrSessionSeq || !sceneCtx.renderer.xr.isPresenting) {
          xrInput.dispose();
          return;
        }
        vrTuneUI = new VRTuneUI(sceneCtx.scene, {
          initialValues: liveTuneValues,
          onOptionChange: (key, value) => {
            if (key === 'pinchPair' && Array.isArray(value)) {
              liveTuneValues.pinchClose = value[0];
              liveTuneValues.pinchOpen = value[1];
            } else {
              liveTuneValues[key] = value;
            }
            xrInput.applyTuneConfig(toXRHandOverrides(liveTuneValues));
            labels.setXRLabelScale(liveTuneValues.label);
            hoverStabilizer.setXRMinAngleMultiplier(liveTuneValues.hover);
            sceneCtx.setFoveation(liveTuneValues.foveation);
            if (key === 'hz') {
              applyXRTargetFrameRate(sceneCtx.renderer.xr.getSession(), value);
            }
            console.info('[Aloft Tune] Güncellendi:', formatActiveTuneSummary(liveTuneValues), {
              key,
              value
            });
          }
        });
      }
      vrTuneUI.setSessionActive(true, liveTuneValues);
      xrInput.onTuneUiRayCheck = (ray) => vrTuneUI?.handleRaySelect(ray) || false;
    }

    xrInput.onBenchmarkUiRayCheck = (ray) => {
      const action = vrBenchUI?.hitTestRay(ray);
      if (action === 'start' && ab && !ab.running) {
        ab.start('xr');
        return true;
      }
      if (action === 'close') {
        vrBenchUI?.hideResult();
        return true;
      }
      return false;
    };

    inputMode = 'xr';
    activeInput = xrInput;
    bindInputCallbacks(activeInput);
    clearHoverState();
    audio.unlock({ notifyOnFail: true });
    startLoop();

    if (benchParams.autoBench && ab) {
      ab.start('xr');
    }
  };

  const handleXRSessionEnd = () => {
    xrSessionSeq += 1;

    const xrReportTs = autoBenchmark?.lastReport?.timestamp || null;
    const hadXRReport = Boolean(
      autoBenchmark?.lastReport &&
        autoBenchmark.lastReport.mode === 'xr' &&
        xrReportTs !== lastShownXRReportTs
    );
    autoBenchmark?.cancel();
    vrBenchUI?.setSessionActive(false);
    vrTuneUI?.setSessionActive(false);
    labels.clearAllXRLabels();
    activeInput?.dispose?.();
    activeInput = null;

    if (savedDesktopTransform) {
      rootGroup.position.copy(savedDesktopTransform.position);
      rootGroup.quaternion.copy(savedDesktopTransform.quaternion);
      rootGroup.scale.copy(savedDesktopTransform.scale);
      savedDesktopTransform = null;
    }

    sceneCtx.setXRMode(false);
    labels.setXRMode(false);
    hud.setHudHidden(false);

    inputMode = 'mouse';
    activeInput = createMouseAdapter();
    clearHoverState();
    frameCurrentLevel({ immediate: true });

    if (hadXRReport) {
      lastShownXRReportTs = xrReportTs;
      autoBenchmark.showDesktopResults();
    } else if (tuneParams.tuneEnabled && vrTuneUI) {
      vrTuneUI.showDesktopSummary(liveTuneValues, window.location.href);
    }
  };

  const setupWebXRIfSupported = async () => {
    if (!('xr' in navigator) || typeof navigator.xr?.isSessionSupported !== 'function') {
      return;
    }
    try {
      const supported = await navigator.xr.isSessionSupported('immersive-vr');
      if (!supported) return;
      const [{ VRButton }, xrMod] = await Promise.all([
        import('three/examples/jsm/webxr/VRButton.js'),
        import('./input/XRHandInput.js')
      ]);
      xrModuleRef = xrMod;
      vrButton = VRButton.createButton(sceneCtx.renderer, {
        optionalFeatures: ['hand-tracking']
      });
      vrButton.classList.add('vr-entry-btn');
      vrButton.addEventListener('click', () => audio.unlock({ notifyOnFail: true }));
      document.body.appendChild(vrButton);

      sceneCtx.renderer.xr.addEventListener('sessionstart', handleXRSessionStart);
      sceneCtx.renderer.xr.addEventListener('sessionend', handleXRSessionEnd);
    } catch {
      // XR desteklenmiyor veya erişim kapalı; masaüstü sessizce devam eder
    }
  };
  setupWebXRIfSupported();

  // Pencere boyutu
  const handleResize = () => {
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    sceneCtx.resize(width, height);
    labels.resize(width, height);
    hoverDebugOverlay?.resize(width, height);
  };
  window.addEventListener('resize', handleResize);
  const resizeObserver = new ResizeObserver(handleResize);
  resizeObserver.observe(container);

  // Ana animasyon döngüsü (çift-başlatma korumalı, sekme gizliyken durur)
  const clock = new THREE.Clock();
  let lastFrameWallMs = performance.now();
  let loopRunning = false;

  const stopLoop = () => {
    if (!loopRunning) return;
    loopRunning = false;
    sceneCtx.renderer.setAnimationLoop(null);
    publishLoopState();
  };

  const startLoop = () => {
    if (loopRunning) return;
    loopRunning = true;
    clock.getDelta();
    lastFrameWallMs = performance.now();
    sceneCtx.renderer.setAnimationLoop(animate);
    publishLoopState();
  };

  function animate(_time, xrFrame) {
    if (document.hidden && !sceneCtx.renderer.xr.isPresenting) {
      stopLoop();
      return;
    }
    frameCount += 1;
    if (window.__aloftLoopState) window.__aloftLoopState.frameCount = frameCount;

    const frameNowMs = performance.now();
    const frameWallDtMs = frameNowMs - lastFrameWallMs;
    lastFrameWallMs = frameNowMs;
    const dt = Math.min(clock.getDelta(), APP_CONFIG.maxFrameDtSec);
    const isBench = Boolean(perfBenchmark?.running);
    const isAutoBench = Boolean(autoBenchmark?.running);
    const jsT0 = isAutoBench ? performance.now() : 0;

    explodeController.update(dt);

    if (activeInput?.isXR) {
      activeInput.update(dt, xrFrame);
    }

    let hoveredId = null;
    let hoverNeighbors = [];
    if (lessonController?.isOpen || !activeInput || activeInput.isOverUI || activeInput.isDragging) {
      hoverStabilizer.reset();
      hoverDebugOverlay?.clear();
    } else if (activeInput.isXR) {
      const xrRay = activeInput.getActiveRay?.();
      if (xrRay) {
        const hit = resolveRaycastHit(xrRay, 'hover');
        const candidates = hoverStabilizer.projectXRCandidates(activePartIdSet, partNodes, xrRay);
        const hRes = hoverStabilizer.update({
          mode: 'xr',
          pointerActive: true,
          candidates,
          raycastHitId: hit.id,
          raycastHitDepth: hit.depth,
          nowMs: frameNowMs
        });
        hoveredId = hRes.hoveredId;
        hoverNeighbors = hRes.neighborIds;
      } else {
        const hRes = hoverStabilizer.update({
          mode: 'xr',
          pointerActive: false,
          candidates: [],
          raycastHitId: null,
          nowMs: frameNowMs
        });
        hoveredId = hRes.hoveredId;
        hoverNeighbors = hRes.neighborIds;
      }
      hoverDebugOverlay?.clear();
    } else {
      const mode = 'mouse';
      const ptrActive = Boolean(activeInput.isPointerActive);
      const hit = ptrActive
        ? resolveRaycastHit(activeInput.pointer, 'hover')
        : { id: null, depth: Infinity };
      const vw = container.clientWidth || window.innerWidth;
      const vh = container.clientHeight || window.innerHeight;
      const candidates = ptrActive
        ? hoverStabilizer.projectScreenCandidates(
            activePartIdSet,
            partNodes,
            sceneCtx.camera,
            activeInput.pointer,
            vw,
            vh
          )
        : [];
      const hRes = hoverStabilizer.update({
        mode,
        pointerActive: ptrActive,
        candidates,
        raycastHitId: hit.id,
        raycastHitDepth: hit.depth,
        nowMs: frameNowMs
      });
      hoveredId = hRes.hoveredId;
      hoverNeighbors = hRes.neighborIds;
      hoverDebugOverlay?.draw(hRes, ptrActive ? activeInput.pointer : null, ptrActive);
      if (treeHoveredId && partNodes.has(treeHoveredId)) {
        hoveredId = treeHoveredId;
      } else if (!hoveredId && focusedPartId && partNodes.has(focusedPartId)) {
        hoveredId = focusedPartId;
      }
    }

    explodeController.setHoverCalm(hoveredId, hoverNeighbors);

    if (hoveredId !== lastHoveredId && !lessonController?.isOpen) {
      lastHoveredId = hoveredId;
      emitSound('hover:part', { id: hoveredId });

      if (hoveredId) {
        if (!activeInput?.isXR) hud.dismissInvite();
        const partObj = partNodes.get(hoveredId);
        const partInfo = explodeController.getPartData(hoveredId);
        const hasChildren = explodeController.hasChildren(hoveredId);

        sceneCtx.setHoveredPart(partObj || null);
        labels.show(partInfo, partObj, hasChildren);
        partsDrawer?.setActivePart(
          focusedPartId || hoveredId,
          explodeController.getCurrentLevelId()
        );
        if (!activeInput?.isXR && !lessonController?.isOpen) {
          hud.updatePartLessonLink(activePartLessonMap[hoveredId] || null);
        } else {
          hud.updatePartLessonLink(null);
        }
        if (activeInput?.isXR) {
          activeInput.setHoverActive?.(true);
          activeInput.pulseHaptic?.(0.22, 22);
        } else {
          sceneCtx.renderer.domElement.style.cursor = hasChildren ? 'pointer' : 'default';
        }
      } else {
        sceneCtx.setHoveredPart(null);
        labels.hide();
        hud.updatePartLessonLink(null);
        if (activeInput?.isXR) {
          activeInput.setHoverActive?.(false);
        } else {
          sceneCtx.renderer.domElement.style.cursor = 'grab';
        }
      }
    }

    signalPathPlayer?.update(dt, partNodes);
    howItWorksPanel?.update(dt);
    animHooks?.update?.(dt);
    lessonController?.update(dt);
    sceneCtx.update(dt);
    const expMetrics = explodeController.getExpansionMetrics();
    sceneCtx.updateEnvironment(dt, {
      expansionRatio: expMetrics.ratio,
      maxRadius: expMetrics.maxRadius,
      avgElevation: expMetrics.avgElevation,
      modelWorldPos: rootGroup.position,
      modelScale: rootGroup.scale.x
    });

    const aT0 = isBench ? performance.now() : 0;
    const zoomTarget = activeInput?.isXR ? rootGroup.position : sceneCtx.controls.target;
    const camDist = sceneCtx.camera.position.distanceTo(zoomTarget);
    const distSpan = activeInput?.isXR
      ? 1.5
      : Math.max(0.01, sceneCtx.controls.maxDistance - sceneCtx.controls.minDistance);
    const minDist = activeInput?.isXR ? 0.25 : sceneCtx.controls.minDistance;
    audio.setZoomNormalized((camDist - minDist) / distSpan);
    const audioMs = isBench ? performance.now() - aT0 : 0;

    const rT0 = isBench ? performance.now() : 0;
    sceneCtx.render(
      {
        pointerNdc: activeInput?.pointer || null,
        active: Boolean(activeInput?.isPointerActive && !activeInput?.isXR),
        dragging: Boolean(activeInput?.isDragging)
      },
      dt
    );
    const renderMs = isBench ? performance.now() - rT0 : 0;

    labels.update(sceneCtx.camera, dt);

    if (isBench) {
      perfBenchmark.recordFrame(frameWallDtMs, renderMs, audioMs);
    }
    if (isAutoBench) {
      autoBenchmark.recordFrame(frameWallDtMs, performance.now() - jsT0);
    }
    if (vrTuneUI && activeInput?.isXR) {
      vrTuneUI.recordFrame(frameWallDtMs);
      vrTuneUI.update(
        dt,
        sceneCtx.camera,
        activeInput.getHandTrackingStatus?.(sceneCtx.camera.position),
        frameNowMs
      );
    }
  }

  const handleVisibilityChange = () => {
    if (document.hidden && !sceneCtx.renderer.xr.isPresenting) {
      stopLoop();
    } else {
      startLoop();
    }
  };
  document.addEventListener('visibilitychange', handleVisibilityChange);

  startLoop();
  hud.hideSplash();

  if (benchParams.autoBench && !sceneCtx.renderer.xr.isPresenting) {
    ensureAutoBenchmark().then((ab) => {
      ab?.startWithCountdown('desktop', APP_CONFIG.benchCountdownSec);
    });
  }

  window.addEventListener('beforeunload', () => {
    stopLoop();
    sceneCtx.renderer.xr.removeEventListener('sessionstart', handleXRSessionStart);
    sceneCtx.renderer.xr.removeEventListener('sessionend', handleXRSessionEnd);
    vrButton?.remove();
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.removeEventListener('resize', handleResize);
    window.removeEventListener('keydown', handleModeKeyDown);
    sceneCtx.renderer.domElement.removeEventListener('wheel', handleWheelSound);
    btnZoomIn?.removeEventListener('click', handleZoomIn);
    btnZoomOut?.removeEventListener('click', handleZoomOut);
    btnExplode?.removeEventListener('click', handleExplodeToggle);
    btnResetView?.removeEventListener('click', handleResetView);
    btnTabExplore?.removeEventListener('click', handleExploreTabClick);
    btnLessons?.removeEventListener('click', handleLessonsBtnClick);
    btnSignalPath?.removeEventListener('click', handleSignalPathClick);
    btnHowItWorks?.removeEventListener('click', handleHowItWorksClick);
    partLessonLinkEl?.removeEventListener('click', handlePartLessonLinkClick);
    resizeObserver.disconnect();
    signalPathPlayer?.dispose();
    howItWorksPanel?.dispose();
    partsDrawer?.dispose();
    lessonController?.dispose();
    perfBenchmark?.dispose();
    autoBenchmark?.dispose();
    vrBenchUI?.dispose();
    vrTuneUI?.dispose();
    audio.dispose();
    hud.dispose();
    activeInput?.dispose?.();
    hoverDebugOverlay?.dispose();
    labels.dispose();
    sceneCtx.dispose();
  });
}

init();
