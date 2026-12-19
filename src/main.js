import * as THREE from 'three';
import './style.css';
import partsData from './data/parts.json';
import { createScene, loadESP32Model } from './scene.js';
import { ExplodeController, ExplodeState } from './explode.js';
import { LabelManager } from './labels.js';
import { MouseInput } from './input/MouseInput.js';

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

  // 6. Ayrıştırılmış girdi katmanı (ileride HandInput / XRInput aynı arayüzü uygular)
  const input = new MouseInput(sceneCtx.renderer.domElement, {
    explodeButton: btnExplode,
    collapseButton: btnCollapse,
    backButton: btnBack
  });

  input.onExplode = () => {
    explodeController.explode();
    frameCurrentLevel();
  };
  input.onCollapse = () => {
    explodeController.collapse();
    frameCurrentLevel();
  };
  input.onBack = () => {
    if (explodeController.exitSubLevel()) {
      frameCurrentLevel();
    }
  };
  input.onSelect = (pointer) => {
    const hitId = resolveRaycastPart(pointer, 'select');
    const action = explodeController.handleSelect(hitId);
    if (action !== 'none') {
      frameCurrentLevel();
    }
  };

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

    // Hover tespiti ve etiket kartı güncellemesi (sürükleme sırasında güncelleme yapma)
    let hoveredId = lastHoveredId;
    if (!input.isDragging) {
      hoveredId = input.isPointerActive ? resolveRaycastPart(input.pointer, 'hover') : null;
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
    resizeObserver.disconnect();
    input.dispose();
    labels.dispose();
    sceneCtx.dispose();
  });
}

init();
