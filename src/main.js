import * as THREE from 'three';
import './style.css';
import partsData from './data/parts.json';
import { createScene, loadESP32Model } from './scene.js';
import { ExplodeController, ExplodeState } from './explode.js';
import { LabelManager } from './labels.js';
import { MouseInput } from './input/MouseInput.js';
import { HandInput } from './input/HandInput.js';
import { HAND_CONFIG } from './input/handConfig.js';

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
  const handleZoomIn = () => zoomCameraBy(0.8);
  const handleZoomOut = () => zoomCameraBy(1.25);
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

  // 1. Stüdyo sahnesini oluştur
  const sceneCtx = createScene(container);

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
    onStateChange: () => updateHUD(),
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

    pointerVec.set(pointer.x, pointer.y);
    raycaster.setFromCamera(pointerVec, sceneCtx.camera);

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
      explodeController.explode();
      frameCurrentLevel();
    };
    adapter.onCollapse = () => {
      explodeController.collapse();
      frameCurrentLevel();
    };
    adapter.onBack = () => {
      if (explodeController.exitSubLevel()) {
        frameCurrentLevel();
      }
    };
    adapter.onSelect = (pointer) => {
      const hitId = resolveRaycastPart(pointer, 'select');
      if (inputMode === 'hand' && hitId === null) {
        if (HAND_CONFIG.emptyPinchBack && explodeController.exitSubLevel()) {
          frameCurrentLevel();
        }
        return;
      }
      const action = explodeController.handleSelect(hitId);
      if (action !== 'none') {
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

  const switchToHandMode = async () => {
    if (isSwitchingInput || inputMode === 'hand') return;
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
      backButton: btnBack
    });

    try {
      await handInput.start();
      activeInput.dispose();
      inputMode = 'hand';
      activeInput = handInput;
      bindInputCallbacks(activeInput);
      clearHoverState();
      updateInputModeButton();
      showToast(`El takibi aktif (${handInput.delegate})`);
    } catch (error) {
      handInput.dispose();
      console.warn('[HandInput] Başlatılamadı:', error);
      inputMode = 'mouse';
      updateInputModeButton();
      showToast(error?.message || 'Kamera açılamadı — fare moduna dönüldü.');
    } finally {
      isSwitchingInput = false;
    }
  };

  const toggleInputMode = () => {
    if (isSwitchingInput) return;
    if (inputMode === 'mouse') {
      switchToHandMode();
    } else {
      switchToMouseMode('Fare moduna geçildi.');
    }
  };

  const handleModeKeyDown = (event) => {
    const tag = event.target?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || event.target?.isContentEditable) return;
    if (event.key === 'h' || event.key === 'H') {
      toggleInputMode();
    }
  };

  btnInputMode?.addEventListener('click', toggleInputMode);
  window.addEventListener('keydown', handleModeKeyDown);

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

  // 8. Ana animasyon döngüsü
  const clock = new THREE.Clock();

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);

    explodeController.update(dt);

    // Hover tespiti ve etiket kartı güncellemesi (sürükleme veya HUD buton üzerindeyken kapalı)
    let hoveredId = lastHoveredId;
    if (activeInput.isOverUI || activeInput.isDragging) {
      hoveredId = null;
    } else {
      hoveredId = activeInput.isPointerActive
        ? resolveRaycastPart(activeInput.pointer, 'hover')
        : null;
    }

    if (hoveredId !== lastHoveredId) {
      lastHoveredId = hoveredId;
      console.log('[Hover]', hoveredId);

      if (hoveredId) {
        const partObj = partNodes.get(hoveredId);
        const partInfo = explodeController.getPartData(hoveredId);
        const hasChildren = explodeController.hasChildren(hoveredId);

        sceneCtx.setHoveredPart(partObj || null);
        labels.show(partInfo, partObj, hasChildren);
        sceneCtx.renderer.domElement.style.cursor = hasChildren ? 'pointer' : 'default';
      } else {
        sceneCtx.setHoveredPart(null);
        labels.hide();
        sceneCtx.renderer.domElement.style.cursor = 'grab';
      }
    }

    sceneCtx.update(dt);
    sceneCtx.render();
    labels.update(sceneCtx.camera);
  }

  animate();

  // Sayfadan çıkarken kaynakları temizle
  window.addEventListener('beforeunload', () => {
    window.removeEventListener('resize', handleResize);
    window.removeEventListener('keydown', handleModeKeyDown);
    btnInputMode?.removeEventListener('click', toggleInputMode);
    btnZoomIn?.removeEventListener('click', handleZoomIn);
    btnZoomOut?.removeEventListener('click', handleZoomOut);
    resizeObserver.disconnect();
    activeInput.dispose();
    labels.dispose();
    sceneCtx.dispose();
  });
}

init();
