/**
 * Aloft — Ana Giriş ve Sahne Orkestrasyonu
 *
 * Ağır modüller ihtiyaç anında dinamik import edilir:
 *  - MediaPipe / HandInput: yalnızca el modu açıldığında
 *  - XRHandInput / VRButton: yalnızca WebXR destekleniyorsa
 *  - AutoBenchmark / VRBenchUI: yalnızca ?bench=1, B tuşu veya XR oturumunda
 *  - PerfBenchmark / SoundPanel: yalnızca ?debug=1 ile
 */

import * as THREE from 'three';
import './style.css';
import partsData from './data/parts.json';
import { createScene, loadESP32Model } from './scene.js';
import { ExplodeController } from './explode.js';
import { LabelManager } from './labels.js';
import { MouseInput } from './input/MouseInput.js';
import { HoverStabilizer, HoverDebugOverlay } from './hover/hoverStabilizer.js';
import { emitSound } from './audio/events.js';
import {
  APP_CONFIG,
  HOVER_CONFIG,
  isDebugEnabled,
  parseBenchmarkUrlParams,
  parseEnvVariant
} from './config/appConfig.js';
import { createHudController } from './app/hudController.js';
import { createAudioController } from './app/audioController.js';
import { PART_LESSON_MAP } from './config/partLessonMap.js';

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
  const hud = createHudController({ debugEnabled });
  const container = document.getElementById('app');

  if (!isWebGLAvailable()) {
    hud.showFatalError(
      'Tarayıcınızda WebGL kullanılamıyor. Donanım hızlandırmayı açıp sayfayı yenileyin.'
    );
    return;
  }

  hud.setSplashProgress(20);

  let sceneCtx;
  try {
    sceneCtx = createScene(container, {
      framebufferScale: benchParams.framebufferScale,
      envVariant
    });
  } catch {
    hud.showFatalError('3B sahne başlatılamadı. Lütfen tarayıcınızı güncelleyip tekrar deneyin.');
    return;
  }

  const audio = createAudioController({ debugEnabled, showToast: hud.showToast });
  hud.setSplashProgress(50);

  const handleWheelSound = (event) => {
    const speed = Math.min(1, Math.abs(event.deltaY) / APP_CONFIG.wheelSpeedNormPx);
    if (speed > 0.01) emitSound('zoom:delta', { hiz: speed });
  };
  sceneCtx.renderer.domElement.addEventListener('wheel', handleWheelSound, { passive: true });

  const { rootGroup, partNodes } = await loadESP32Model(partsData);
  sceneCtx.scene.add(rootGroup);
  hud.setSplashProgress(85);

  const labels = new LabelManager(container, sceneCtx.scene);
  const hoverStabilizer = new HoverStabilizer(HOVER_CONFIG);
  const hoverDebugOverlay = debugEnabled ? new HoverDebugOverlay(container) : null;
  const {
    btnExplode,
    btnCollapse,
    btnBack,
    btnZoomIn,
    btnZoomOut,
    btnInputMode,
    btnLessons,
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

  let explodeController;
  let lastHoveredId = null;

  const refreshHUD = () =>
    hud.updateExplodeHUD(explodeController, (levelId) => {
      explodeController.jumpToLevel(levelId);
      frameCurrentLevel();
    });

  const frameCurrentLevel = ({ immediate = false, useDefaultAngle = false } = {}) => {
    if (sceneCtx.renderer.xr.isPresenting) return;
    const currentId = explodeController.getCurrentLevelId();
    const isExpanded = explodeController.isLevelExpanded(currentId);
    const box = explodeController.getTargetBoundingBox(currentId, isExpanded);
    sceneCtx.frameBoundingBox(box, {
      fillRatio: APP_CONFIG.frameFillRatio,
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

  explodeController = new ExplodeController(partsData, partNodes, {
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
  refreshActivePartIds();

  frameCurrentLevel({ immediate: true, useDefaultAngle: true });
  refreshHUD();

  // Raycast çözümleme
  const raycaster = new THREE.Raycaster();
  const pointerVec = new THREE.Vector2();
  const allPartIds = explodeController.getAllPartIds();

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
  let isSwitchingInput = false;
  let handSwitchSeq = 0;
  let xrSessionSeq = 0;
  let emptyPinchBackEnabled = true;

  const handleExplodeBtnSound = () => emitSound('ui:click', { id: 'explode' });
  const handleCollapseBtnSound = () => emitSound('ui:click', { id: 'collapse' });
  btnExplode?.addEventListener('click', handleExplodeBtnSound);
  btnCollapse?.addEventListener('click', handleCollapseBtnSound);

  const bindInputCallbacks = (adapter) => {
    adapter.onExplode = () => {
      explodeController.explode();
      frameCurrentLevel();
    };
    adapter.onCollapse = () => {
      explodeController.collapse();
      frameCurrentLevel();
    };
    adapter.onBack = () => {
      if (explodeController.exitSubLevel()) {
        emitSound('back');
        frameCurrentLevel();
      }
    };
    adapter.onSelect = (pointer) => {
      const hitId =
        lastHoveredId && activePartIdSet.has(lastHoveredId)
          ? lastHoveredId
          : resolveRaycastHit(pointer, 'select').id;
      if ((inputMode === 'hand' || inputMode === 'xr') && hitId === null) {
        if ((inputMode === 'xr' || emptyPinchBackEnabled) && explodeController.exitSubLevel()) {
          emitSound('back');
          frameCurrentLevel();
        }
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
      explodeButton: btnExplode,
      collapseButton: btnCollapse,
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

  const switchToMouseMode = (toastMessage = null) => {
    sceneCtx.setHandModeQuality(false);
    if (inputMode === 'mouse') {
      hud.updateInputModeButton('mouse');
      if (toastMessage) hud.showToast(toastMessage);
      return;
    }
    activeInput?.dispose?.();
    inputMode = 'mouse';
    activeInput = createMouseAdapter();
    clearHoverState();
    hud.updateInputModeButton('mouse');
    if (toastMessage) hud.showToast(toastMessage);
  };

  // Lazy-loaded modüller
  let perfBenchmark = null;
  let autoBenchmark = null;
  let vrBenchUI = null;
  let vrButton = null;
  let lessonController = null;
  let suspendedByLessons = false;
  let frameCount = 0;

  const publishLoopState = () => {
    window.__aloftLoopState = {
      running: loopRunning,
      suspendedByLessons,
      frameCount
    };
  };

  const setSceneSuspended = (suspended) => {
    if (sceneCtx.renderer.xr.isPresenting) return;
    suspendedByLessons = Boolean(suspended);
    if (suspendedByLessons) {
      stopLoop();
      if (container) container.style.visibility = 'hidden';
      hud.updatePartLessonLink(null);
    } else {
      if (container) container.style.visibility = '';
      startLoop();
    }
    publishLoopState();
  };

  const ensureLessonController = async () => {
    if (lessonController) return lessonController;
    const [{ LessonController }, widgetsMod] = await Promise.all([
      import('./lessons/lessonController.js'),
      import('./lessons/widgets/index.js').catch(() => ({ LESSON_WIDGETS: null }))
    ]);
    lessonController = new LessonController({
      scene: sceneCtx.scene,
      partNodes,
      explodeController,
      sceneCtx,
      frameCurrentLevel,
      setSceneSuspended,
      onRequestResize: () => handleResize(),
      onClose: () => {
        if (!sceneCtx.renderer.xr.isPresenting) {
          hud.setHudHidden(false);
        }
      },
      widgetRegistry: widgetsMod?.LESSON_WIDGETS || null
    });
    return lessonController;
  };

  const openLessons = async (opts = {}) => {
    if (sceneCtx.renderer.xr.isPresenting) return;
    audio.handleFirstGesture();
    audio.closePopovers();
    hud.updatePartLessonLink(null);
    const lc = await ensureLessonController();
    hud.setHudHidden(true);
    lc.open(opts);
  };

  const handleLessonsBtnClick = () => {
    openLessons({ mode: 'konu' });
  };

  const handlePartLessonLinkClick = () => {
    const lessonId = partLessonLinkEl?.dataset?.lessonId;
    const bridgeStepId = partLessonLinkEl?.dataset?.bridgeStepId || null;
    if (!lessonId) return;
    openLessons({ lessonId, mode: 'kopru', bridgeStepId });
  };

  btnLessons?.addEventListener('click', handleLessonsBtnClick);
  partLessonLinkEl?.addEventListener('click', handlePartLessonLinkClick);

  const ensurePerfBenchmark = async () => {
    if (!debugEnabled) return null;
    if (perfBenchmark) return perfBenchmark;
    const { PerfBenchmark } = await import('./perfBenchmark.js');
    perfBenchmark = new PerfBenchmark({
      getInputMode: () => inputMode,
      ensureHandMode: () => switchToHandMode({ rethrow: true }),
      switchToMouseMode: () => switchToMouseMode(),
      getActiveHandInput: () => (inputMode === 'hand' ? activeInput : null),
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
        ensureHandMode: () => switchToHandMode({ rethrow: true }),
        switchToMouseMode: () => switchToMouseMode(),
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

  const switchToHandMode = async ({ rethrow = false } = {}) => {
    if (inputMode === 'hand') return true;
    if (inputMode === 'xr' || sceneCtx.renderer.xr.isPresenting) return false;
    if (isSwitchingInput) return false;
    isSwitchingInput = true;
    const mySeq = ++handSwitchSeq;
    hud.setInputModeBusy();

    let handInput = null;
    try {
      const [{ HandInput }, { HAND_CONFIG }] = await Promise.all([
        import('./input/HandInput.js'),
        import('./input/handConfig.js')
      ]);
      if (mySeq !== handSwitchSeq || inputMode === 'xr' || sceneCtx.renderer.xr.isPresenting) {
        return false;
      }
      emptyPinchBackEnabled = Boolean(HAND_CONFIG.emptyPinchBack);

      handInput = new HandInput(sceneCtx.renderer.domElement, {
        controls: sceneCtx.controls,
        getExplodeState: () => explodeController.getCurrentState(),
        explodeButton: btnExplode,
        collapseButton: btnCollapse,
        backButton: btnBack,
        debugEnabled,
        onPerfSample: (sample) => perfBenchmark?.recordHandSample(sample)
      });

      await handInput.start();
      if (mySeq !== handSwitchSeq || inputMode === 'xr' || sceneCtx.renderer.xr.isPresenting) {
        handInput.dispose();
        handInput = null;
        return false;
      }
      activeInput?.dispose?.();
      inputMode = 'hand';
      activeInput = handInput;
      bindInputCallbacks(activeInput);
      sceneCtx.setHandModeQuality(true);
      clearHoverState();
      hud.updateInputModeButton('hand');
      hud.showToast(`El takibi aktif (${handInput.delegate}/${handInput.executionMode})`);
      return true;
    } catch (error) {
      handInput?.dispose();
      if (mySeq !== handSwitchSeq || inputMode === 'xr' || sceneCtx.renderer.xr.isPresenting) {
        return false;
      }
      inputMode = 'mouse';
      sceneCtx.setHandModeQuality(false);
      hud.updateInputModeButton('mouse');
      hud.showToast(error?.message || 'MediaPipe veya kamera yüklenemedi — fare moduna dönüldü.');
      if (rethrow) throw error;
      return false;
    } finally {
      if (mySeq === handSwitchSeq) {
        isSwitchingInput = false;
      }
    }
  };

  const toggleInputMode = () => {
    if (isSwitchingInput) return;
    if (inputMode === 'mouse') switchToHandMode();
    else switchToMouseMode('Fare moduna geçildi.');
  };

  const handleModeBtnClick = () => {
    audio.unlock().then(() => emitSound('ui:click', { id: 'input-mode' }));
    toggleInputMode();
  };

  const handleModeKeyDown = async (event) => {
    const tag = event.target?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || event.target?.isContentEditable) return;
    audio.handleFirstGesture();

    if (event.key === 'h' || event.key === 'H') {
      toggleInputMode();
    } else if (event.key === 'm' || event.key === 'M') {
      audio.toggleMute();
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

  btnInputMode?.addEventListener('click', handleModeBtnClick);
  window.addEventListener('keydown', handleModeKeyDown);

  // WebXR desteği varsa VRButton ve XR modüllerini dinamik yükle
  let savedDesktopTransform = null;
  let preXRInputMode = 'mouse';
  let xrModuleRef = null;
  let lastShownXRReportTs = null;

  const handleXRSessionStart = async () => {
    const mySeq = ++xrSessionSeq;
    handSwitchSeq += 1;
    isSwitchingInput = false;

    // Geri sayım aşamasında running henüz false olabileceğinden koşulsuz iptal et
    lessonController?.close();
    autoBenchmark?.cancel();
    if (perfBenchmark?.running) perfBenchmark.cancel();
    audio.closePopovers();
    hud.setHudHidden(true);

    preXRInputMode = inputMode;
    sceneCtx.setHandModeQuality(false);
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
      baseScale
    });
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
    handSwitchSeq += 1;
    isSwitchingInput = false;

    const xrReportTs = autoBenchmark?.lastReport?.timestamp || null;
    const hadXRReport = Boolean(
      autoBenchmark?.lastReport &&
        autoBenchmark.lastReport.mode === 'xr' &&
        xrReportTs !== lastShownXRReportTs
    );
    autoBenchmark?.cancel();
    vrBenchUI?.setSessionActive(false);
    labels.clearAllXRLabels();
    activeInput?.dispose?.();
    activeInput = null;

    if (savedDesktopTransform) {
      rootGroup.position.copy(savedDesktopTransform.position);
      rootGroup.quaternion.copy(savedDesktopTransform.quaternion);
      rootGroup.scale.copy(savedDesktopTransform.scale);
      savedDesktopTransform = null;
    }

    sceneCtx.setHandModeQuality(false);
    sceneCtx.setXRMode(false);
    labels.setXRMode(false);
    hud.setHudHidden(false);

    inputMode = 'mouse';
    activeInput = createMouseAdapter();
    clearHoverState();
    hud.updateInputModeButton('mouse');
    frameCurrentLevel({ immediate: true });

    if (hadXRReport) {
      lastShownXRReportTs = xrReportTs;
      autoBenchmark.showDesktopResults();
    } else if (preXRInputMode === 'hand') {
      hud.showToast('VR oturumu kapandı — fare moduna dönüldü.');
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
    if (suspendedByLessons && !sceneCtx.renderer.xr.isPresenting) return;
    loopRunning = true;
    clock.getDelta();
    lastFrameWallMs = performance.now();
    sceneCtx.renderer.setAnimationLoop(animate);
    publishLoopState();
  };

  function animate(_time, xrFrame) {
    if (
      (document.hidden || suspendedByLessons) &&
      !sceneCtx.renderer.xr.isPresenting
    ) {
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
    if (!activeInput || activeInput.isOverUI || activeInput.isDragging) {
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
      const mode = inputMode === 'hand' ? 'hand' : 'mouse';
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
    }

    explodeController.setHoverCalm(hoveredId, hoverNeighbors);

    if (hoveredId !== lastHoveredId) {
      lastHoveredId = hoveredId;
      emitSound('hover:part', { id: hoveredId });

      if (hoveredId) {
        const partObj = partNodes.get(hoveredId);
        const partInfo = explodeController.getPartData(hoveredId);
        const hasChildren = explodeController.hasChildren(hoveredId);

        sceneCtx.setHoveredPart(partObj || null);
        labels.show(partInfo, partObj, hasChildren);
        if (!activeInput?.isXR && !lessonController?.isOpen) {
          hud.updatePartLessonLink(PART_LESSON_MAP[hoveredId] || null);
        } else {
          hud.updatePartLessonLink(null);
        }
        if (activeInput?.isXR) {
          activeInput.pulseHaptic?.(0.22, 22);
        } else {
          sceneCtx.renderer.domElement.style.cursor = hasChildren ? 'pointer' : 'default';
        }
      } else {
        sceneCtx.setHoveredPart(null);
        labels.hide();
        hud.updatePartLessonLink(null);
        if (!activeInput?.isXR) {
          sceneCtx.renderer.domElement.style.cursor = 'grab';
        }
      }
    }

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
    btnExplode?.removeEventListener('click', handleExplodeBtnSound);
    btnCollapse?.removeEventListener('click', handleCollapseBtnSound);
    btnInputMode?.removeEventListener('click', handleModeBtnClick);
    btnLessons?.removeEventListener('click', handleLessonsBtnClick);
    partLessonLinkEl?.removeEventListener('click', handlePartLessonLinkClick);
    resizeObserver.disconnect();
    lessonController?.dispose();
    perfBenchmark?.dispose();
    autoBenchmark?.dispose();
    vrBenchUI?.dispose();
    audio.dispose();
    hud.dispose();
    activeInput?.dispose?.();
    hoverDebugOverlay?.dispose();
    labels.dispose();
    sceneCtx.dispose();
  });
}

init();
