import * as THREE from 'three';
import './style.css';
import partsData from './data/parts.json';
import { createScene, loadESP32Model } from './scene.js';
import { ExplodeController, ExplodeState } from './explode.js';
import { LabelManager } from './labels.js';
import { MouseInput } from './input/MouseInput.js';
import { HandInput } from './input/HandInput.js';
import { HAND_CONFIG } from './input/handConfig.js';
import { XRHandInput, XR_HAND_CONFIG } from './input/XRHandInput.js';
import { VRButton } from 'three/examples/jsm/webxr/VRButton.js';
import { PerfBenchmark } from './perfBenchmark.js';
import { parseBenchmarkUrlParams } from './benchmark/metrics.js';
import { VRBenchUI } from './benchmark/vrBenchUI.js';
import { AutoBenchmark } from './benchmark/autoBenchmark.js';
import { emitSound } from './audio/events.js';
import {
  ATTRIBUTION_TEXT,
  loadSoundConfig,
  saveSoundConfig,
  resetSoundConfig
} from './audio/soundConfig.js';
import { AudioEngine } from './audio/audioEngine.js';
import { AmbientMusic } from './audio/music.js';
import { SoundEffects } from './audio/sfx.js';
import { SoundPanel } from './audio/soundPanel.js';

const STATE_LABELS_TR = {
  [ExplodeState.COLLAPSED]: 'Toplanmış',
  [ExplodeState.EXPLODING]: 'Patlatılıyor',
  [ExplodeState.EXPLODED]: 'Patlatılmış',
  [ExplodeState.COLLAPSING]: 'Toplanıyor'
};

async function init() {
  const container = document.getElementById('app');
  const breadcrumbEl = document.getElementById('breadcrumb');
  const stateBadgeEl = document.getElementById('state-badge');
  const btnExplode = document.getElementById('btn-explode');
  const btnCollapse = document.getElementById('btn-collapse');
  const btnBack = document.getElementById('btn-back');
  const btnZoomIn = document.getElementById('btn-zoom-in');
  const btnZoomOut = document.getElementById('btn-zoom-out');
  const btnInputMode = document.getElementById('btn-input-mode');
  const toastEl = document.getElementById('toast');
  const btnAudioUnlock = document.getElementById('btn-audio-unlock');
  const btnSound = document.getElementById('btn-sound');
  const soundPopover = document.getElementById('sound-popover');
  const btnSoundMute = document.getElementById('btn-sound-mute');
  const popMusicGain = document.getElementById('pop-music-gain');
  const popMusicVal = document.getElementById('pop-music-val');
  const popSfxGain = document.getElementById('pop-sfx-gain');
  const popSfxVal = document.getElementById('pop-sfx-val');
  const btnOpenSoundPanel = document.getElementById('btn-open-sound-panel');
  const btnCredits = document.getElementById('btn-credits');
  const creditsPopover = document.getElementById('credits-popover');
  const creditsTextEl = document.getElementById('credits-text');

  if (creditsTextEl) {
    creditsTextEl.textContent = ATTRIBUTION_TEXT;
  }

  // Ses sistemi (Web Audio API — streaming müzik + mekanik efektler)
  let soundConfig = loadSoundConfig();
  const audioEngine = new AudioEngine(soundConfig);
  const ambientMusic = new AmbientMusic(audioEngine, soundConfig);
  const soundEffects = new SoundEffects(audioEngine, soundConfig);
  soundEffects.bind();

  const syncSoundUI = () => {
    const running = audioEngine.isRunning();
    if (btnAudioUnlock) {
      btnAudioUnlock.hidden = running;
    }
    if (btnSound) {
      btnSound.textContent = soundConfig.muted ? '🔇' : '🔊';
      btnSound.classList.toggle('is-active', Boolean(soundConfig.muted));
    }
    if (btnSoundMute) {
      btnSoundMute.textContent = soundConfig.muted ? 'Sesi aç (M)' : 'Sessize al (M)';
      btnSoundMute.classList.toggle('is-muted', Boolean(soundConfig.muted));
    }
    if (popMusicGain && popMusicVal) {
      popMusicGain.value = String(soundConfig.musicGain);
      popMusicVal.textContent = `${Math.round(soundConfig.musicGain * 100)}%`;
    }
    if (popSfxGain && popSfxVal) {
      popSfxGain.value = String(soundConfig.sfxGain);
      popSfxVal.textContent = `${Math.round(soundConfig.sfxGain * 100)}%`;
    }
  };

  const applySoundConfig = (nextConfig, rebuildIr = false) => {
    soundConfig = nextConfig;
    audioEngine.applyConfig(soundConfig, rebuildIr);
    ambientMusic.applyConfig(soundConfig);
    soundEffects.applyConfig(soundConfig);
    saveSoundConfig(soundConfig);
    syncSoundUI();
  };

  const unlockAudio = async () => {
    const ok = await audioEngine.resume();
    if (ok && !soundConfig.muted) {
      await ambientMusic.start();
    }
    syncSoundUI();
    return ok;
  };

  const soundPanel = new SoundPanel({
    config: soundConfig,
    engine: audioEngine,
    sfx: soundEffects,
    onChange: (cfg, rebuildIr) => applySoundConfig(cfg, rebuildIr),
    onReset: () => {
      const fresh = resetSoundConfig();
      applySoundConfig(fresh, true);
      return fresh;
    },
    onUnlock: unlockAudio
  });

  audioEngine.onStateChange(() => syncSoundUI());
  syncSoundUI();

  // Launcher autoplay flag'i varsa etkileşimsiz başlat; yoksa kullanıcı ilk dokunuşta açar
  unlockAudio().catch(() => {});

  const toggleMute = () => {
    soundConfig.muted = !soundConfig.muted;
    applySoundConfig(soundConfig, false);
    if (!soundConfig.muted) {
      unlockAudio();
      showToast('Ses açıldı');
    } else {
      showToast('Ses kapatıldı');
    }
  };

  const handleFirstGesture = () => {
    if (!audioEngine.isRunning()) {
      unlockAudio();
    }
  };
  window.addEventListener('pointerdown', handleFirstGesture, { passive: true });
  btnAudioUnlock?.addEventListener('click', () => {
    unlockAudio().then(() => emitSound('ui:click', { id: 'audio-unlock' }));
  });

  const handleSoundBtnClick = (e) => {
    e.stopPropagation();
    unlockAudio();
    emitSound('ui:click', { id: 'sound-btn' });
    if (creditsPopover) creditsPopover.hidden = true;
    if (soundPopover) soundPopover.hidden = !soundPopover.hidden;
  };
  const handleCreditsBtnClick = (e) => {
    e.stopPropagation();
    emitSound('ui:click', { id: 'credits-btn' });
    if (soundPopover) soundPopover.hidden = true;
    if (creditsPopover) creditsPopover.hidden = !creditsPopover.hidden;
  };
  const handleOutsidePopoverClick = (e) => {
    if (soundPopover && !soundPopover.hidden && !soundPopover.contains(e.target) && e.target !== btnSound) {
      soundPopover.hidden = true;
    }
    if (creditsPopover && !creditsPopover.hidden && !creditsPopover.contains(e.target) && e.target !== btnCredits) {
      creditsPopover.hidden = true;
    }
  };
  const handlePopMusicInput = () => {
    soundConfig.musicGain = Number(popMusicGain.value);
    applySoundConfig(soundConfig, false);
    soundPanel.syncConfig(soundConfig);
  };
  const handlePopSfxInput = () => {
    soundConfig.sfxGain = Number(popSfxGain.value);
    applySoundConfig(soundConfig, false);
    soundPanel.syncConfig(soundConfig);
  };
  const handlePopMuteClick = () => {
    toggleMute();
    emitSound('ui:click', { id: 'mute' });
  };
  const handleOpenPanelClick = () => {
    if (soundPopover) soundPopover.hidden = true;
    unlockAudio();
    soundPanel.open();
    emitSound('ui:click', { id: 'open-sound-panel' });
  };

  btnSound?.addEventListener('click', handleSoundBtnClick);
  btnCredits?.addEventListener('click', handleCreditsBtnClick);
  window.addEventListener('click', handleOutsidePopoverClick);
  popMusicGain?.addEventListener('input', handlePopMusicInput);
  popSfxGain?.addEventListener('input', handlePopSfxInput);
  btnSoundMute?.addEventListener('click', handlePopMuteClick);
  btnOpenSoundPanel?.addEventListener('click', handleOpenPanelClick);

  // HUD + / - yakınlaştırma butonları (fare tekerleğini bozmaz)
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
    zoomCameraBy(0.8);
  };
  const handleZoomOut = () => {
    emitSound('ui:click', { id: 'zoom-out' });
    emitSound('zoom:delta', { hiz: 0.45 });
    zoomCameraBy(1.25);
  };
  btnZoomIn?.addEventListener('click', handleZoomIn);
  btnZoomOut?.addEventListener('click', handleZoomOut);

  let toastTimer = null;
  const showToast = (message, durationMs = 3200) => {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.hidden = false;
    requestAnimationFrame(() => toastEl.classList.add('is-visible'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('is-visible');
      setTimeout(() => {
        if (!toastEl.classList.contains('is-visible')) {
          toastEl.hidden = true;
        }
      }, 240);
    }, durationMs);
  };

  // URL parametreleri: ?bench=1 ve ?scale=0.7|0.85|1.0
  const benchParams = parseBenchmarkUrlParams(window.location.search);

  // 1. Stüdyo sahnesini oluştur (oturum öncesi framebuffer scale uygulanır)
  const sceneCtx = createScene(container, { framebufferScale: benchParams.framebufferScale });

  const handleWheelSound = (event) => {
    const speed = Math.min(1, Math.abs(event.deltaY) / 180);
    if (speed > 0.01) {
      emitSound('zoom:delta', { hiz: speed });
    }
  };
  sceneCtx.renderer.domElement.addEventListener('wheel', handleWheelSound, { passive: true });

  // 2. ESP32 modelini yükle
  // Gerçek .glb modeli hazır olduğunda şu satırı kullanın:
  // const { rootGroup, partNodes } = await loadESP32Model(partsData, { glbUrl: '/models/esp32-devkit.glb' });
  const { rootGroup, partNodes } = await loadESP32Model(partsData);
  sceneCtx.scene.add(rootGroup);

  // 3. CSS2D hover bilgi kartı yöneticisi
  const labels = new LabelManager(container, sceneCtx.scene);

  // 4. Patlatma durum makinesi
  let explodeController;

  const updateHUD = () => {
    const levelStack = explodeController.getLevelStack();
    const state = explodeController.getCurrentState();

    // Durum rozeti
    stateBadgeEl.textContent = STATE_LABELS_TR[state] || state;

    // Patlat / Topla buton durumları
    const isExplodedOrGoing = state === ExplodeState.EXPLODED || state === ExplodeState.EXPLODING;
    const isCollapsedOrGoing = state === ExplodeState.COLLAPSED || state === ExplodeState.COLLAPSING;
    btnExplode.disabled = isExplodedOrGoing;
    btnCollapse.disabled = isCollapsedOrGoing;
    btnExplode.classList.toggle('is-active', isExplodedOrGoing);
    btnCollapse.classList.toggle('is-active', isCollapsedOrGoing);

    // Geri butonu görünürlüğü
    btnBack.hidden = levelStack.length <= 1;

    // Breadcrumb yolu
    breadcrumbEl.innerHTML = '';
    levelStack.forEach((levelId, idx) => {
      if (idx > 0) {
        const sep = document.createElement('span');
        sep.className = 'breadcrumb-sep';
        sep.textContent = '›';
        breadcrumbEl.appendChild(sep);
      }

      const data = explodeController.getPartData(levelId);
      const itemBtn = document.createElement('button');
      itemBtn.type = 'button';
      itemBtn.className = 'breadcrumb-item';
      itemBtn.textContent = data ? data.ad : levelId;

      if (idx === levelStack.length - 1) {
        itemBtn.classList.add('is-current');
        itemBtn.disabled = true;
      } else {
        itemBtn.addEventListener('click', () => {
          explodeController.jumpToLevel(levelId);
          frameCurrentLevel();
        });
      }

      breadcrumbEl.appendChild(itemBtn);
    });
  };

  /**
   * Aktif seviyenin hedef bounding box'ını (toplanmış veya patlatılmış)
   * ekranın ~%60'ını kaplayacak şekilde kadraja alır.
   */
  const frameCurrentLevel = ({ immediate = false, useDefaultAngle = false } = {}) => {
    if (sceneCtx.renderer.xr.isPresenting) return;
    const currentId = explodeController.getCurrentLevelId();
    const isExpanded = explodeController.isLevelExpanded(currentId);
    const box = explodeController.getTargetBoundingBox(currentId, isExpanded);
    sceneCtx.frameBoundingBox(box, { fillRatio: 0.6, immediate, useDefaultAngle });

    // Parçaların içine girmeyi önleyen modele göre zoom alt sınırı
    if (!box.isEmpty()) {
      const sphere = box.getBoundingSphere(new THREE.Sphere());
      sceneCtx.controls.minDistance = Math.max(sphere.radius * 0.85, 0.95);
    }
  };

  let lastHoveredId = null;

  explodeController = new ExplodeController(partsData, partNodes, {
    onStateChange: (state) => {
      updateHUD();
      ambientMusic.setSceneState(state);
    },
    onLevelChange: () => {
      lastHoveredId = null;
      labels.hide();
      sceneCtx.setHoveredPart(null);
      updateHUD();
    }
  });

  // Açılışta COLLAPSED modeli hafif yukarıdan 3/4 açıyla ekrana sığdır (~%60)
  frameCurrentLevel({ immediate: true, useDefaultAngle: true });
  updateHUD();

  // 5. Raycaster ile parça çözümleme
  const raycaster = new THREE.Raycaster();
  const pointerVec = new THREE.Vector2();
  const allPartIds = explodeController.getAllPartIds();

  /**
   * Verilen NDC pointer koordinatında en yakın çarpmayı (intersects[0]) alır,
   * çarpılan mesh'ten yukarı parent zincirini yürüyerek parts.json id'siyle eşleşen
   * aktif seviye parça id'sini döndürür.
   * @param {{ x: number, y: number }} pointer
   * @param {'hover' | 'select'} [mode='hover']
   * @returns {string | null}
   */
  function resolveRaycastPart(pointer, mode = 'hover') {
    sceneCtx.scene.updateMatrixWorld(true);
    sceneCtx.camera.updateMatrixWorld();

    if (pointer instanceof THREE.Ray) {
      raycaster.ray.copy(pointer);
    } else {
      pointerVec.set(pointer.x, pointer.y);
      raycaster.setFromCamera(pointerVec, sceneCtx.camera);
    }

    const intersects = raycaster.intersectObjects([rootGroup], true);
    if (intersects.length === 0) return null;

    const closest = intersects[0];
    const activeIdSet = new Set(explodeController.getActivePartIds());
    const currentLevelId = explodeController.getCurrentLevelId();
    const isSubLevel = explodeController.getLevelStack().length > 1;

    // En yakın çarpılan mesh'ten yukarı doğru parent zincirinde parts.json id'si ara
    let cur = closest.object;
    while (cur) {
      if (cur.name && allPartIds.has(cur.name)) {
        if (activeIdSet.has(cur.name)) {
          return cur.name;
        }
        if (mode === 'select' && isSubLevel && cur.name === currentLevelId) {
          return currentLevelId;
        }
        // Üst seviyedeyken alt parçaya çarpıldıysa (örn. shield_can -> main_module)
        // parent zincirini yürümeye devam edip aktif kapsayıcıyı kontrol et.
        // Alt seviyedeyken aktif olmayan üst/kardeş parçaya çarpıldıysa null dönecek.
      }
      cur = cur.parent;
    }

    return null;
  }

  // 6. Ayrıştırılmış girdi katmanı (MouseInput ve HandInput aynı arayüzü uygular)
  const bindInputCallbacks = (adapter) => {
    adapter.onExplode = () => {
      emitSound('ui:click', { id: 'explode' });
      explodeController.explode();
      frameCurrentLevel();
    };
    adapter.onCollapse = () => {
      emitSound('ui:click', { id: 'collapse' });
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
      const hitId = resolveRaycastPart(pointer, 'select');
      if ((inputMode === 'hand' || inputMode === 'xr') && hitId === null) {
        if ((inputMode === 'xr' || HAND_CONFIG.emptyPinchBack) && explodeController.exitSubLevel()) {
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

  let inputMode = 'mouse';
  let isSwitchingInput = false;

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

  const updateInputModeButton = () => {
    if (!btnInputMode) return;
    if (inputMode === 'hand') {
      btnInputMode.textContent = 'Fare Modu (H)';
      btnInputMode.classList.add('is-active');
    } else {
      btnInputMode.textContent = 'El Takibi (H)';
      btnInputMode.classList.remove('is-active');
    }
    btnInputMode.disabled = false;
  };

  const clearHoverState = () => {
    lastHoveredId = null;
    sceneCtx.setHoveredPart(null);
    labels.hide();
    sceneCtx.renderer.domElement.style.cursor = 'grab';
  };

  const switchToMouseMode = (toastMessage = null) => {
    sceneCtx.setHandModeQuality(false);
    if (inputMode === 'mouse') {
      updateInputModeButton();
      if (toastMessage) showToast(toastMessage);
      return;
    }
    activeInput.dispose();
    inputMode = 'mouse';
    activeInput = createMouseAdapter();
    clearHoverState();
    updateInputModeButton();
    if (toastMessage) showToast(toastMessage);
  };

  let perfBenchmark = null;

  const switchToHandMode = async ({ rethrow = false } = {}) => {
    if (inputMode === 'hand') return true;
    if (isSwitchingInput) return false;
    isSwitchingInput = true;
    if (btnInputMode) {
      btnInputMode.disabled = true;
      btnInputMode.textContent = 'Başlatılıyor...';
    }

    const handInput = new HandInput(sceneCtx.renderer.domElement, {
      controls: sceneCtx.controls,
      getExplodeState: () => explodeController.getCurrentState(),
      explodeButton: btnExplode,
      collapseButton: btnCollapse,
      backButton: btnBack,
      onPerfSample: (sample) => perfBenchmark?.recordHandSample(sample)
    });

    try {
      await handInput.start();
      activeInput.dispose();
      inputMode = 'hand';
      activeInput = handInput;
      bindInputCallbacks(activeInput);
      sceneCtx.setHandModeQuality(true);
      clearHoverState();
      updateInputModeButton();
      showToast(`El takibi aktif (${handInput.delegate}/${handInput.executionMode})`);
      return true;
    } catch (error) {
      handInput.dispose();
      console.warn('[HandInput] Başlatılamadı:', error);
      inputMode = 'mouse';
      sceneCtx.setHandModeQuality(false);
      updateInputModeButton();
      showToast(error?.message || 'Kamera açılamadı — fare moduna dönüldü.');
      if (rethrow) throw error;
      return false;
    } finally {
      isSwitchingInput = false;
    }
  };

  perfBenchmark = new PerfBenchmark({
    getInputMode: () => inputMode,
    ensureHandMode: () => switchToHandMode({ rethrow: true }),
    switchToMouseMode: () => switchToMouseMode(),
    getActiveHandInput: () => (inputMode === 'hand' ? activeInput : null),
    setBenchmarkQuality: (override) => sceneCtx.setBenchmarkQuality(override),
    getGpuInfo: () => sceneCtx.getGpuInfo()
  });

  const toggleInputMode = () => {
    if (isSwitchingInput) return;
    if (inputMode === 'mouse') {
      switchToHandMode();
    } else {
      switchToMouseMode('Fare moduna geçildi.');
    }
  };

  const vrBenchUI = new VRBenchUI(sceneCtx.scene);
  const autoBenchmark = new AutoBenchmark({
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

  const handleModeKeyDown = (event) => {
    const tag = event.target?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || event.target?.isContentEditable) return;
    handleFirstGesture();
    if (event.key === 'h' || event.key === 'H') {
      toggleInputMode();
    } else if (event.key === 'm' || event.key === 'M') {
      toggleMute();
    } else if (event.key === 't' || event.key === 'T') {
      soundPanel.toggle();
    } else if (event.key === 'b' || event.key === 'B') {
      if (!autoBenchmark.running && inputMode !== 'xr') {
        autoBenchmark.start('desktop');
      }
    } else if (event.key === 'p' || event.key === 'P') {
      if (!perfBenchmark.running) perfBenchmark.start();
    } else if (event.key === 'Escape') {
      if (autoBenchmark.running) autoBenchmark.cancel();
      else if (perfBenchmark.running) perfBenchmark.cancel();
    }
  };

  btnInputMode?.addEventListener('click', () => {
    unlockAudio().then(() => emitSound('ui:click', { id: 'input-mode' }));
    toggleInputMode();
  });
  window.addEventListener('keydown', handleModeKeyDown);

  // WebXR (Meta Quest 3) oturum butonu ve yaşam döngüsü
  const hudRootEl = document.querySelector('.hud');
  const vrButton = VRButton.createButton(sceneCtx.renderer, {
    optionalFeatures: ['hand-tracking']
  });
  vrButton.classList.add('vr-entry-btn');
  vrButton.addEventListener('click', () => {
    unlockAudio();
  });
  document.body.appendChild(vrButton);

  let savedDesktopTransform = null;
  let preXRInputMode = 'mouse';

  const handleXRSessionStart = () => {
    if (perfBenchmark.running) perfBenchmark.cancel();
    soundPanel.close();
    if (soundPopover) soundPopover.hidden = true;
    if (creditsPopover) creditsPopover.hidden = true;
    if (hudRootEl) hudRootEl.hidden = true;

    preXRInputMode = inputMode;
    activeInput.dispose();

    // Masaüstü dönüşümünü sakla ve modeli ~35 cm masa üstü ölçeğinde ~70 cm öne yerleştir
    savedDesktopTransform = {
      position: rootGroup.position.clone(),
      quaternion: rootGroup.quaternion.clone(),
      scale: rootGroup.scale.clone()
    };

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

    const xrInput = new XRHandInput(sceneCtx.renderer, sceneCtx.scene, {
      modelRoot: rootGroup,
      baseScale
    });
    xrInput.onBenchmarkUiRayCheck = (ray) => {
      const action = vrBenchUI.hitTestRay(ray);
      if (action === 'start' && !autoBenchmark.running) {
        autoBenchmark.start('xr');
        return true;
      }
      if (action === 'close') {
        vrBenchUI.hideResult();
        return true;
      }
      return false;
    };
    inputMode = 'xr';
    activeInput = xrInput;
    bindInputCallbacks(activeInput);
    clearHoverState();
    unlockAudio();
    vrBenchUI.setSessionActive(true);
    sceneCtx.renderer.setAnimationLoop(animate);
    if (benchParams.autoBench) {
      autoBenchmark.start('xr');
    }
  };

  const handleXRSessionEnd = () => {
    const hadXRReport = Boolean(autoBenchmark.lastReport && autoBenchmark.lastReport.mode === 'xr');
    if (autoBenchmark.running) autoBenchmark.cancel();
    vrBenchUI.setSessionActive(false);
    labels.clearAllXRLabels();
    activeInput.dispose();

    if (savedDesktopTransform) {
      rootGroup.position.copy(savedDesktopTransform.position);
      rootGroup.quaternion.copy(savedDesktopTransform.quaternion);
      rootGroup.scale.copy(savedDesktopTransform.scale);
      savedDesktopTransform = null;
    }

    sceneCtx.setXRMode(false);
    labels.setXRMode(false);
    if (hudRootEl) hudRootEl.hidden = false;

    inputMode = 'mouse';
    activeInput = createMouseAdapter();
    clearHoverState();
    updateInputModeButton();
    frameCurrentLevel({ immediate: true });
    if (hadXRReport) {
      autoBenchmark.showDesktopResults();
    } else if (preXRInputMode === 'hand') {
      showToast('VR oturumu kapandı — fare moduna dönüldü.');
    }
  };

  sceneCtx.renderer.xr.addEventListener('sessionstart', handleXRSessionStart);
  sceneCtx.renderer.xr.addEventListener('sessionend', handleXRSessionEnd);

  // 7. Pencere ve kapsayıcı boyutu güncellemesi
  const handleResize = () => {
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    sceneCtx.resize(width, height);
    labels.resize(width, height);
  };
  window.addEventListener('resize', handleResize);
  const resizeObserver = new ResizeObserver(handleResize);
  resizeObserver.observe(container);

  // 8. Ana animasyon döngüsü (WebXR için setAnimationLoop; sekme gizliyken durur)
  const clock = new THREE.Clock();
  let lastFrameWallMs = performance.now();

  function animate(_time, xrFrame) {
    if (document.hidden && !sceneCtx.renderer.xr.isPresenting) {
      sceneCtx.renderer.setAnimationLoop(null);
      return;
    }
    const frameNowMs = performance.now();
    const frameWallDtMs = frameNowMs - lastFrameWallMs;
    lastFrameWallMs = frameNowMs;
    const dt = Math.min(clock.getDelta(), 0.05);
    const isBench = perfBenchmark.running;
    const isAutoBench = autoBenchmark.running;
    const jsT0 = isAutoBench ? performance.now() : 0;

    explodeController.update(dt);

    if (activeInput.isXR) {
      activeInput.update(dt, xrFrame);
    }

    // Hover tespiti ve etiket kartı güncellemesi (sürükleme veya HUD buton üzerindeyken kapalı)
    let hoveredId = lastHoveredId;
    if (activeInput.isOverUI || activeInput.isDragging) {
      hoveredId = null;
    } else if (activeInput.isXR) {
      const xrRay = activeInput.getActiveRay?.();
      hoveredId = xrRay ? resolveRaycastPart(xrRay, 'hover') : null;
    } else {
      hoveredId = activeInput.isPointerActive
        ? resolveRaycastPart(activeInput.pointer, 'hover')
        : null;
    }

    if (hoveredId !== lastHoveredId) {
      lastHoveredId = hoveredId;
      console.log('[Hover]', hoveredId);
      emitSound('hover:part', { id: hoveredId });

      if (hoveredId) {
        const partObj = partNodes.get(hoveredId);
        const partInfo = explodeController.getPartData(hoveredId);
        const hasChildren = explodeController.hasChildren(hoveredId);

        sceneCtx.setHoveredPart(partObj || null);
        labels.show(partInfo, partObj, hasChildren);
        if (activeInput.isXR) {
          activeInput.pulseHaptic?.(0.22, 22);
        } else {
          sceneCtx.renderer.domElement.style.cursor = hasChildren ? 'pointer' : 'default';
        }
      } else {
        sceneCtx.setHoveredPart(null);
        labels.hide();
        if (!activeInput.isXR) {
          sceneCtx.renderer.domElement.style.cursor = 'grab';
        }
      }
    }

    sceneCtx.update(dt);

    const aT0 = isBench ? performance.now() : 0;
    const camDist = sceneCtx.camera.position.distanceTo(sceneCtx.controls.target);
    const distSpan = Math.max(0.01, sceneCtx.controls.maxDistance - sceneCtx.controls.minDistance);
    ambientMusic.setZoomNormalized((camDist - sceneCtx.controls.minDistance) / distSpan);
    const audioMs = isBench ? performance.now() - aT0 : 0;

    const rT0 = isBench ? performance.now() : 0;
    sceneCtx.render();
    const renderMs = isBench ? performance.now() - rT0 : 0;

    labels.update(sceneCtx.camera);

    if (isBench) {
      perfBenchmark.recordFrame(frameWallDtMs, renderMs, audioMs);
    }
    if (isAutoBench) {
      autoBenchmark.recordFrame(frameWallDtMs, performance.now() - jsT0);
    }
  }

  const handleVisibilityChange = () => {
    if (document.hidden && !sceneCtx.renderer.xr.isPresenting) {
      sceneCtx.renderer.setAnimationLoop(null);
    } else {
      clock.getDelta();
      lastFrameWallMs = performance.now();
      sceneCtx.renderer.setAnimationLoop(animate);
    }
  };
  document.addEventListener('visibilitychange', handleVisibilityChange);

  sceneCtx.renderer.setAnimationLoop(animate);

  // Masaüstünde ?bench=1 ise geri sayımla otomatik benchmark başlat
  if (benchParams.autoBench && !sceneCtx.renderer.xr.isPresenting) {
    autoBenchmark.startWithCountdown('desktop', 3);
  }

  // Sayfadan çıkarken kaynakları temizle
  window.addEventListener('beforeunload', () => {
    sceneCtx.renderer.setAnimationLoop(null);
    autoBenchmark.dispose();
    vrBenchUI.dispose();
    sceneCtx.renderer.xr.removeEventListener('sessionstart', handleXRSessionStart);
    sceneCtx.renderer.xr.removeEventListener('sessionend', handleXRSessionEnd);
    vrButton?.remove();
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.removeEventListener('resize', handleResize);
    window.removeEventListener('keydown', handleModeKeyDown);
    window.removeEventListener('pointerdown', handleFirstGesture);
    window.removeEventListener('click', handleOutsidePopoverClick);
    sceneCtx.renderer.domElement.removeEventListener('wheel', handleWheelSound);
    btnZoomIn?.removeEventListener('click', handleZoomIn);
    btnZoomOut?.removeEventListener('click', handleZoomOut);
    btnSound?.removeEventListener('click', handleSoundBtnClick);
    btnCredits?.removeEventListener('click', handleCreditsBtnClick);
    popMusicGain?.removeEventListener('input', handlePopMusicInput);
    popSfxGain?.removeEventListener('input', handlePopSfxInput);
    btnSoundMute?.removeEventListener('click', handlePopMuteClick);
    btnOpenSoundPanel?.removeEventListener('click', handleOpenPanelClick);
    resizeObserver.disconnect();
    perfBenchmark.dispose();
    soundPanel.dispose();
    soundEffects.dispose();
    ambientMusic.dispose();
    audioEngine.dispose();
    activeInput.dispose();
    labels.dispose();
    sceneCtx.dispose();
  });
}

init();
