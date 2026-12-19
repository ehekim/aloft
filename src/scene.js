import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const DEFAULT_VIEW_DIR = new THREE.Vector3(0.58, 0.52, 0.63).normalize();
const DEFAULT_CAMERA_POS = DEFAULT_VIEW_DIR.clone().multiplyScalar(8.5);
const DEFAULT_CAMERA_TARGET = new THREE.Vector3(0, 0, 0);
const HOVER_EMISSIVE_COLOR = new THREE.Color(0x3b7ea1);
const HOVER_EMISSIVE_INTENSITY = 0.26;
const CAMERA_TRANSITION_DURATION = 0.75;

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Parça ağacındaki tüm geçerli id'leri düz bir Set içinde toplar.
 * @param {object} node
 * @param {Set<string>} [result]
 * @returns {Set<string>}
 */
function collectPartIds(node, result = new Set()) {
  if (!node) return result;
  if (node.id) result.add(node.id);
  if (Array.isArray(node.cocuklar)) {
    for (const child of node.cocuklar) {
      collectPartIds(child, result);
    }
  }
  return result;
}

/**
 * Bir düğüm altındaki tüm mesh'leri gölge ve bağımsız emissive vurgusu için hazırlar.
 * @param {THREE.Object3D} root
 */
function prepareMeshesForHighlightAndShadow(root) {
  root.traverse((obj) => {
    if (!obj.isMesh) return;

    obj.castShadow = true;
    obj.receiveShadow = true;

    const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
    const clonedMaterials = materials.map((mat) => {
      if (!mat) return mat;
      const uniqueMat = mat.clone();
      if ('emissive' in uniqueMat && uniqueMat.emissive) {
        uniqueMat.userData._origEmissive = uniqueMat.emissive.clone();
        uniqueMat.userData._origEmissiveIntensity =
          typeof uniqueMat.emissiveIntensity === 'number' ? uniqueMat.emissiveIntensity : 0;
      }
      return uniqueMat;
    });

    obj.material = Array.isArray(obj.material) ? clonedMaterials : clonedMaterials[0];
  });
}

/**
 * Stüdyo sahnesini, ışıklandırmayı, görünmez gölge yakalayıcıyı,
 * OrbitControls'ü, yumuşak kamera geçişlerini ve hover vurgusunu kurar.
 * @param {HTMLElement} container
 */
export function createScene(container) {
  const width = container.clientWidth || window.innerWidth;
  const height = container.clientHeight || window.innerHeight;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#F2F0EB');

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  container.appendChild(renderer.domElement);

  // Stüdyo çevre yansıması (metal yüzeyler için yumuşak yansıma)
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.45;
  pmremGenerator.dispose();

  // Stüdyo ışıklandırması
  const hemiLight = new THREE.HemisphereLight(0xffffff, 0xe8e4dc, 0.85);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfffcf5, 1.35);
  keyLight.position.set(4.5, 7.5, 5.0);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.left = -4.2;
  keyLight.shadow.camera.right = 4.2;
  keyLight.shadow.camera.top = 4.2;
  keyLight.shadow.camera.bottom = -4.2;
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 20;
  keyLight.shadow.radius = 5;
  keyLight.shadow.bias = -0.0004;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xeef4ff, 0.5);
  rimLight.position.set(-5, 4, -4.5);
  scene.add(rimLight);

  // Görünür zemin yok; sadece yumuşak gölge yakalayan şeffaf düzlem
  const shadowGeo = new THREE.PlaneGeometry(16, 16);
  const shadowMat = new THREE.ShadowMaterial({ opacity: 0.13, transparent: true });
  const shadowCatcher = new THREE.Mesh(shadowGeo, shadowMat);
  shadowCatcher.rotation.x = -Math.PI / 2;
  shadowCatcher.position.y = -1.05;
  shadowCatcher.receiveShadow = true;
  shadowCatcher.name = '__shadow_catcher__';
  scene.add(shadowCatcher);

  // Kamera ve kontroller
  const camera = new THREE.PerspectiveCamera(38, width / height, 0.05, 100);
  camera.position.copy(DEFAULT_CAMERA_POS);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enabled = true;
  controls.enableRotate = true;
  controls.enableZoom = true;
  controls.enablePan = true;
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.rotateSpeed = 0.9;
  controls.zoomSpeed = 1.0;
  controls.panSpeed = 0.8;
  controls.minDistance = 0.8;
  controls.maxDistance = 35;
  controls.maxPolarAngle = Math.PI * 0.88;
  controls.target.copy(DEFAULT_CAMERA_TARGET);
  controls.update();

  // Kamera geçiş durumu
  let cameraTransition = null;

  // Kullanıcı döndürmeye veya tekerleğe dokunduğunda otomatik geçişi hemen iptal et
  const cancelTransition = () => {
    cameraTransition = null;
    controls.enabled = true;
  };
  controls.addEventListener('start', cancelTransition);
  renderer.domElement.addEventListener('pointerdown', cancelTransition, { passive: true });
  renderer.domElement.addEventListener('wheel', cancelTransition, { passive: true });

  // Hover vurgulama takibi
  let currentHoveredObject = null;
  const activeMaterials = new Set();

  function registerObjectMaterials(object3D) {
    if (!object3D) return;
    object3D.traverse((child) => {
      if (!child.isMesh) return;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const mat of mats) {
        if (mat && 'emissive' in mat && mat.emissive && mat.userData._origEmissive) {
          activeMaterials.add(mat);
        }
      }
    });
  }

  function isDescendantOf(mesh, root) {
    let cur = mesh;
    while (cur) {
      if (cur === root) return true;
      cur = cur.parent;
    }
    return false;
  }

  /**
   * Hover edilen parçayı yumuşak emissive vurgusu için işaretler.
   * @param {THREE.Object3D | null} partObject
   */
  function setHoveredPart(partObject) {
    if (currentHoveredObject === partObject) return;
    currentHoveredObject = partObject;
    if (partObject) {
      registerObjectMaterials(partObject);
    }
  }

  /**
   * Verilen dünya koordinatı bounding box'ını ekranda ~%fillRatio oranında sığdıracak
   * şekilde kamerayı konumlandırır (anında veya yumuşak geçişle).
   * @param {THREE.Box3} box
   * @param {Object} [options]
   * @param {number} [options.fillRatio=0.6]
   * @param {boolean} [options.immediate=false]
   * @param {boolean} [options.useDefaultAngle=false]
   */
  function frameBoundingBox(box, { fillRatio = 0.6, immediate = false, useDefaultAngle = false } = {}) {
    if (!box || box.isEmpty()) return;

    const center = box.getCenter(new THREE.Vector3());

    let dir;
    if (useDefaultAngle) {
      dir = DEFAULT_VIEW_DIR.clone();
    } else {
      dir = camera.position.clone().sub(controls.target);
      if (dir.lengthSq() < 0.0001) {
        dir.copy(DEFAULT_VIEW_DIR);
      }
      dir.normalize();
      dir.y = Math.max(dir.y, 0.34);
      dir.normalize();
    }

    // Kamera eksen tabanı
    const worldUp = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(worldUp, dir);
    if (right.lengthSq() < 0.0001) {
      right.set(1, 0, 0);
    } else {
      right.normalize();
    }
    const camUp = new THREE.Vector3().crossVectors(dir, right).normalize();

    // Box3'ün 8 köşesini kamera eksenlerine izdüşür
    let halfW = 0;
    let halfH = 0;
    let halfD = 0;
    const corner = new THREE.Vector3();
    const xs = [box.min.x, box.max.x];
    const ys = [box.min.y, box.max.y];
    const zs = [box.min.z, box.max.z];

    for (const x of xs) {
      for (const y of ys) {
        for (const z of zs) {
          corner.set(x - center.x, y - center.y, z - center.z);
          halfW = Math.max(halfW, Math.abs(corner.dot(right)));
          halfH = Math.max(halfH, Math.abs(corner.dot(camUp)));
          halfD = Math.max(halfD, Math.abs(corner.dot(dir)));
        }
      }
    }

    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
    const distV = halfH / (fillRatio * Math.tan(vFov / 2)) + halfD * 0.5;
    const distH = halfW / (fillRatio * Math.tan(hFov / 2)) + halfD * 0.5;
    const distance = Math.max(distV, distH, 1.5);

    controls.maxDistance = Math.max(35, distance * 2.5);
    controls.minDistance = Math.min(0.8, distance * 0.2);

    const endPos = center.clone().addScaledVector(dir, distance);

    if (immediate) {
      cameraTransition = null;
      camera.position.copy(endPos);
      controls.target.copy(center);
      controls.enabled = true;
      camera.lookAt(center);
      controls.update();
      camera.updateMatrixWorld();
      return;
    }

    cameraTransition = {
      elapsed: 0,
      duration: CAMERA_TRANSITION_DURATION,
      startPos: camera.position.clone(),
      endPos,
      startTarget: controls.target.clone(),
      endTarget: center
    };
  }

  /**
   * Hedef nesnenin bounding box'ına göre kamerayı yumuşakça odaklar.
   * @param {THREE.Object3D} object3D
   * @param {number} [fillRatio=0.6]
   */
  function focusOnObject(object3D, fillRatio = 0.6) {
    if (!object3D) return;
    object3D.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(object3D);
    frameBoundingBox(box, { fillRatio });
  }

  /**
   * Kamerayı varsayılan stüdyo açısına yumuşakça döndürür.
   */
  function resetCamera() {
    cameraTransition = {
      elapsed: 0,
      duration: CAMERA_TRANSITION_DURATION,
      startPos: camera.position.clone(),
      endPos: DEFAULT_CAMERA_POS.clone(),
      startTarget: controls.target.clone(),
      endTarget: DEFAULT_CAMERA_TARGET.clone()
    };
  }

  function resize(newWidth, newHeight) {
    if (newWidth <= 0 || newHeight <= 0) return;
    camera.aspect = newWidth / newHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(newWidth, newHeight);
  }

  // Hover emissive geçişlerini güncelle
  const _targetColor = new THREE.Color();
  const _highlightedMeshes = new Set();

  function update(dt) {
    // 1. Kamera geçiş animasyonu
    if (cameraTransition) {
      cameraTransition.elapsed += dt;
      const rawT = Math.min(cameraTransition.elapsed / cameraTransition.duration, 1);
      const eased = easeOutCubic(rawT);

      camera.position.lerpVectors(cameraTransition.startPos, cameraTransition.endPos, eased);
      controls.target.lerpVectors(cameraTransition.startTarget, cameraTransition.endTarget, eased);
      camera.lookAt(controls.target);

      if (rawT >= 1) {
        cameraTransition = null;
        controls.enabled = true;
      }
    } else {
      controls.enabled = true;
    }

    // 2. Yumuşak emissive hover vurgusu
    if (activeMaterials.size > 0) {
      _highlightedMeshes.clear();
      if (currentHoveredObject) {
        currentHoveredObject.traverse((child) => {
          if (!child.isMesh) return;
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          for (const mat of mats) {
            if (mat && activeMaterials.has(mat)) {
              _highlightedMeshes.add(mat);
            }
          }
        });
      }

      const lerpFactor = 1 - Math.exp(-12 * dt);

      for (const mat of activeMaterials) {
        const origColor = mat.userData._origEmissive;
        const origIntensity = mat.userData._origEmissiveIntensity;
        const isHighlighted = _highlightedMeshes.has(mat);

        const targetIntensity = isHighlighted
          ? Math.max(origIntensity + HOVER_EMISSIVE_INTENSITY, HOVER_EMISSIVE_INTENSITY)
          : origIntensity;

        _targetColor.copy(isHighlighted ? HOVER_EMISSIVE_COLOR : origColor);
        mat.emissive.lerp(_targetColor, lerpFactor);
        mat.emissiveIntensity += (targetIntensity - mat.emissiveIntensity) * lerpFactor;

        // Vurgu tamamen söndüğünde takip kümesinden çıkar (gereksiz hesaplama önlenir)
        const dr = mat.emissive.r - origColor.r;
        const dg = mat.emissive.g - origColor.g;
        const db = mat.emissive.b - origColor.b;
        const colorDistSq = dr * dr + dg * dg + db * db;

        if (
          !isHighlighted &&
          Math.abs(mat.emissiveIntensity - origIntensity) < 0.002 &&
          colorDistSq < 0.0001
        ) {
          mat.emissive.copy(origColor);
          mat.emissiveIntensity = origIntensity;
          activeMaterials.delete(mat);
        }
      }
    }

    controls.update();
  }

  function render() {
    renderer.render(scene, camera);
  }

  function dispose() {
    controls.removeEventListener('start', cancelTransition);
    renderer.domElement.removeEventListener('pointerdown', cancelTransition);
    renderer.domElement.removeEventListener('wheel', cancelTransition);
    controls.dispose();
    shadowGeo.dispose();
    shadowMat.dispose();
    envTarget.dispose();
    renderer.dispose();
    if (renderer.domElement.parentNode === container) {
      container.removeChild(renderer.domElement);
    }
  }

  return {
    scene,
    camera,
    renderer,
    controls,
    frameBoundingBox,
    focusOnObject,
    resetCamera,
    setHoveredPart,
    isDescendantOf,
    resize,
    update,
    render,
    dispose
  };
}

/* -------------------------------------------------------------------------- */
/* Placeholder ESP32 DevKit V1 Model Üretici (1 birim = 10 mm)                */
/* -------------------------------------------------------------------------- */

function makeMesh(geometry, materialParams, name = '') {
  const mat = new THREE.MeshStandardMaterial(materialParams);
  const mesh = new THREE.Mesh(geometry, mat);
  if (name) mesh.name = name;
  return mesh;
}

/**
 * İleride gerçek `.glb` dosyası olmadığında kullanılan sade, orantılı
 * placeholder ESP32 DevKit geometrilerini oluşturur.
 * @param {object} partsData
 * @returns {{ rootGroup: THREE.Group, partNodes: Map<string, THREE.Object3D> }}
 */
function buildPlaceholderESP32(partsData) {
  /** @type {Map<string, THREE.Object3D>} */
  const partNodes = new Map();

  const registerGroup = (id, parentGroup, pos = [0, 0, 0]) => {
    const group = new THREE.Group();
    group.name = id;
    group.position.set(pos[0], pos[1], pos[2]);
    parentGroup.add(group);
    partNodes.set(id, group);
    return group;
  };

  // Kök grup: esp32_devkit
  const rootGroup = new THREE.Group();
  rootGroup.name = partsData.id || 'esp32_devkit';
  partNodes.set(rootGroup.name, rootGroup);

  // Ortak renk/yüzey paleti (her mesh kendi clone'unu alır)
  const pcbMat = { color: 0x1e2228, roughness: 0.72, metalness: 0.08 };
  const goldMat = { color: 0xd2b055, roughness: 0.28, metalness: 0.85 };
  const icMat = { color: 0x191c21, roughness: 0.62, metalness: 0.1 };
  const steelMat = { color: 0xc2c8cf, roughness: 0.28, metalness: 0.82 };
  const silverLeadMat = { color: 0xd0d4d9, roughness: 0.3, metalness: 0.85 };

  // 1. Taşıyıcı PCB (28 mm x 1.6 mm x 55 mm -> 2.8 x 0.16 x 5.5)
  const pcbGroup = registerGroup('pcb_board', rootGroup, [0, 0, 0]);
  const pcbMesh = makeMesh(new THREE.BoxGeometry(2.8, 0.16, 5.5), pcbMat, 'pcb_substrate');
  pcbGroup.add(pcbMesh);

  // Köşe montaj delik halkaları (altın ped)
  const padGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.166, 18);
  const holeGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.172, 16);
  const corners = [
    [-1.18, 0, -2.53],
    [1.18, 0, -2.53],
    [-1.18, 0, 2.53],
    [1.18, 0, 2.53]
  ];
  for (const [cx, cy, cz] of corners) {
    const pad = makeMesh(padGeo, goldMat);
    pad.position.set(cx, cy, cz);
    const hole = makeMesh(holeGeo, { color: 0xdedad2, roughness: 0.9, metalness: 0.0 });
    hole.position.set(cx, cy, cz);
    pcbGroup.add(pad, hole);
  }

  // 2. ESP-WROOM-32 Ana Modül (ve alt parçaları)
  const mainModule = registerGroup('main_module', rootGroup, [0, 0.08, -1.35]);
  const modBase = makeMesh(
    new THREE.BoxGeometry(1.8, 0.08, 2.55),
    { color: 0x252b33, roughness: 0.68, metalness: 0.1 },
    'module_substrate'
  );
  modBase.position.set(0, 0.04, 0);
  mainModule.add(modBase);

  // 2a. PCB Anten (modül üst kenarında meander izler)
  const antennaGroup = registerGroup('pcb_antenna', mainModule, [0, 0.085, -0.96]);
  const antSub = makeMesh(new THREE.BoxGeometry(1.8, 0.03, 0.62), {
    color: 0x21272e,
    roughness: 0.72,
    metalness: 0.08
  });
  antennaGroup.add(antSub);

  // Meander mikroşerit bakır/altın çizgileri
  const tracePositions = [
    [-0.64, 0.02, 0.02, 0.055, 0.012, 0.44],
    [-0.48, 0.02, -0.18, 0.36, 0.012, 0.055],
    [-0.32, 0.02, 0.02, 0.055, 0.012, 0.44],
    [-0.16, 0.02, 0.22, 0.36, 0.012, 0.055],
    [0.0, 0.02, 0.02, 0.055, 0.012, 0.44],
    [0.16, 0.02, -0.18, 0.36, 0.012, 0.055],
    [0.32, 0.02, 0.02, 0.055, 0.012, 0.44],
    [0.48, 0.02, 0.22, 0.36, 0.012, 0.055],
    [0.64, 0.02, 0.02, 0.055, 0.012, 0.44]
  ];
  for (const [tx, ty, tz, tw, th, td] of tracePositions) {
    const bar = makeMesh(new THREE.BoxGeometry(tw, th, td), {
      color: 0xc9a24d,
      roughness: 0.28,
      metalness: 0.85
    });
    bar.position.set(tx, ty, tz);
    antennaGroup.add(bar);
  }

  // 2b. ESP32-D0WDQ6 SoC
  const socGroup = registerGroup('esp32_soc', mainModule, [0.0, 0.12, 0.28]);
  const socBody = makeMesh(new THREE.BoxGeometry(0.56, 0.08, 0.56), {
    color: 0x181a1e,
    roughness: 0.56,
    metalness: 0.12
  });
  const socMark = makeMesh(new THREE.BoxGeometry(0.32, 0.008, 0.32), {
    color: 0x2f333a,
    roughness: 0.78,
    metalness: 0.05
  });
  socMark.position.set(0, 0.044, 0);
  socGroup.add(socBody, socMark);

  // 2c. SPI Flash Bellek (4 MB)
  const flashGroup = registerGroup('flash_chip', mainModule, [-0.46, 0.12, -0.22]);
  const flashBody = makeMesh(new THREE.BoxGeometry(0.4, 0.09, 0.34), {
    color: 0x1d2026,
    roughness: 0.58,
    metalness: 0.1
  });
  flashGroup.add(flashBody);
  for (const side of [-1, 1]) {
    const leadStrip = makeMesh(new THREE.BoxGeometry(0.36, 0.025, 0.05), silverLeadMat);
    leadStrip.position.set(0, -0.028, side * 0.185);
    flashGroup.add(leadStrip);
  }

  // 2d. 40 MHz Kristal Osilatör
  const crystalGroup = registerGroup('crystal_40mhz', mainModule, [0.48, 0.12, -0.2]);
  const crystalBody = makeMesh(new THREE.BoxGeometry(0.28, 0.08, 0.22), {
    color: 0xc8cdd3,
    roughness: 0.24,
    metalness: 0.85
  });
  crystalGroup.add(crystalBody);

  // 2e. İçi boş 5 duvarlı EMI Koruma Kapağı (Shield Can)
  const shieldGroup = registerGroup('shield_can', mainModule, [0, 0.08, 0.28]);
  const canMat = { color: 0xbfc5cc, roughness: 0.3, metalness: 0.78 };
  const canW = 1.64;
  const canD = 1.78;
  const canH = 0.3;
  const wallT = 0.04;

  const canTop = makeMesh(new THREE.BoxGeometry(canW, wallT, canD), canMat);
  canTop.position.set(0, canH, 0);
  const canFront = makeMesh(new THREE.BoxGeometry(canW, canH, wallT), canMat);
  canFront.position.set(0, canH / 2, canD / 2 - wallT / 2);
  const canBack = makeMesh(new THREE.BoxGeometry(canW, canH, wallT), canMat);
  canBack.position.set(0, canH / 2, -canD / 2 + wallT / 2);
  const canLeft = makeMesh(new THREE.BoxGeometry(wallT, canH, canD - wallT * 2), canMat);
  canLeft.position.set(-canW / 2 + wallT / 2, canH / 2, 0);
  const canRight = makeMesh(new THREE.BoxGeometry(wallT, canH, canD - wallT * 2), canMat);
  canRight.position.set(canW / 2 - wallT / 2, canH / 2, 0);
  // Üst yüzde zarif baskı efekti (ince koyu çizgi)
  const canStamp = makeMesh(new THREE.BoxGeometry(0.76, 0.008, 0.22), {
    color: 0x9aa2ab,
    roughness: 0.45,
    metalness: 0.4
  });
  canStamp.position.set(0, canH + wallT / 2 + 0.004, 0);
  shieldGroup.add(canTop, canFront, canBack, canLeft, canRight, canStamp);

  // 3. USB-UART Köprü Çipi (CP2102)
  const uartGroup = registerGroup('usb_uart', rootGroup, [0, 0.125, 1.08]);
  const uartRim = makeMesh(new THREE.BoxGeometry(0.56, 0.025, 0.56), silverLeadMat);
  uartRim.position.set(0, -0.032, 0);
  const uartBody = makeMesh(new THREE.BoxGeometry(0.5, 0.09, 0.5), icMat);
  uartGroup.add(uartRim, uartBody);

  // 4. 3.3V Voltaj Regülatörü (AMS1117 — SOT-223)
  const regGroup = registerGroup('voltage_regulator', rootGroup, [-0.68, 0.145, 1.82]);
  const regBody = makeMesh(new THREE.BoxGeometry(0.52, 0.13, 0.36), icMat);
  const regTab = makeMesh(new THREE.BoxGeometry(0.28, 0.04, 0.18), {
    color: 0xc7ccd1,
    roughness: 0.26,
    metalness: 0.85
  });
  regTab.position.set(0, -0.045, -0.22);
  regGroup.add(regBody, regTab);
  for (const lx of [-0.17, 0, 0.17]) {
    const leg = makeMesh(new THREE.BoxGeometry(0.06, 0.035, 0.14), silverLeadMat);
    leg.position.set(lx, -0.045, 0.21);
    regGroup.add(leg);
  }

  // 5. Micro-USB Portu (kılıf + kontak dili alt parçaları)
  const usbPort = registerGroup('usb_port', rootGroup, [0, 0.22, 2.52]);

  // 5a. Dış metal kılıf (4 duvarlı içi boş yapı)
  const usbShell = registerGroup('usb_shell', usbPort, [0, 0, 0]);
  const shW = 0.76;
  const shH = 0.28;
  const shD = 0.56;
  const shT = 0.038;

  const shTop = makeMesh(new THREE.BoxGeometry(shW, shT, shD), steelMat);
  shTop.position.set(0, shH / 2 - shT / 2, 0);
  const shBottom = makeMesh(new THREE.BoxGeometry(shW, shT, shD), steelMat);
  shBottom.position.set(0, -shH / 2 + shT / 2, 0);
  const shLeft = makeMesh(new THREE.BoxGeometry(shT, shH - shT * 2, shD), steelMat);
  shLeft.position.set(-shW / 2 + shT / 2, 0, 0);
  const shRight = makeMesh(new THREE.BoxGeometry(shT, shH - shT * 2, shD), steelMat);
  shRight.position.set(shW / 2 - shT / 2, 0, 0);
  const shBack = makeMesh(new THREE.BoxGeometry(shW - shT * 2, shH - shT * 2, shT), steelMat);
  shBack.position.set(0, 0, -shD / 2 + shT / 2);
  usbShell.add(shTop, shBottom, shLeft, shRight, shBack);

  // 5b. İç kontak dili ve 5 altın pin
  const usbTongue = registerGroup('usb_tongue', usbPort, [0, 0, 0]);
  const tongueBody = makeMesh(new THREE.BoxGeometry(0.46, 0.055, 0.42), {
    color: 0x22252a,
    roughness: 0.65,
    metalness: 0.08
  });
  tongueBody.position.set(0, 0, 0.01);
  usbTongue.add(tongueBody);
  for (let i = -2; i <= 2; i++) {
    const contact = makeMesh(new THREE.BoxGeometry(0.042, 0.014, 0.34), {
      color: 0xd4af37,
      roughness: 0.25,
      metalness: 0.9
    });
    contact.position.set(i * 0.08, 0.032, 0.03);
    usbTongue.add(contact);
  }

  // 6. BOOT Butonu (sağ ön)
  const bootGroup = registerGroup('boot_button', rootGroup, [0.68, 0.135, 2.36]);
  const bootBase = makeMesh(new THREE.BoxGeometry(0.32, 0.09, 0.24), {
    color: 0xdcdcd6,
    roughness: 0.55,
    metalness: 0.08
  });
  const bootCap = makeMesh(new THREE.CylinderGeometry(0.075, 0.075, 0.08, 16), {
    color: 0x2a2d32,
    roughness: 0.48,
    metalness: 0.1
  });
  bootCap.position.set(0, 0.065, 0);
  bootGroup.add(bootBase, bootCap);

  // 7. EN (Reset) Butonu (sol ön)
  const enGroup = registerGroup('en_button', rootGroup, [-0.68, 0.135, 2.36]);
  const enBase = makeMesh(new THREE.BoxGeometry(0.32, 0.09, 0.24), {
    color: 0xdcdcd6,
    roughness: 0.55,
    metalness: 0.08
  });
  const enCap = makeMesh(new THREE.CylinderGeometry(0.075, 0.075, 0.08, 16), {
    color: 0x2a2d32,
    roughness: 0.48,
    metalness: 0.1
  });
  enCap.position.set(0, 0.065, 0);
  enGroup.add(enBase, enCap);

  // 8. Durum LED'leri (PWR kırmızı + GPIO2 mavi)
  const ledGroup = registerGroup('status_led', rootGroup, [0.58, 0.115, 1.52]);
  const ledBaseGeo = new THREE.BoxGeometry(0.16, 0.05, 0.1);
  const ledLensGeo = new THREE.BoxGeometry(0.1, 0.04, 0.085);

  const pwrBase = makeMesh(ledBaseGeo, { color: 0xf4f3ee, roughness: 0.5, metalness: 0.05 });
  pwrBase.position.set(-0.11, 0, 0);
  const pwrLens = makeMesh(ledLensGeo, {
    color: 0xe63946,
    emissive: 0xe63946,
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.05
  });
  pwrLens.position.set(-0.11, 0.035, 0);

  const gpioBase = makeMesh(ledBaseGeo, { color: 0xf4f3ee, roughness: 0.5, metalness: 0.05 });
  gpioBase.position.set(0.11, 0, 0);
  const gpioLens = makeMesh(ledLensGeo, {
    color: 0x2563eb,
    emissive: 0x2563eb,
    emissiveIntensity: 0.35,
    roughness: 0.25,
    metalness: 0.05
  });
  gpioLens.position.set(0.11, 0.035, 0);
  ledGroup.add(pwrBase, pwrLens, gpioBase, gpioLens);

  // 9 & 10. Sol ve Sağ 15 Pinli Header Satırları
  const buildPinHeader = (id, xPos) => {
    const headerGroup = registerGroup(id, rootGroup, [xPos, -0.02, 0.25]);
    const plasticRail = makeMesh(new THREE.BoxGeometry(0.24, 0.24, 3.82), {
      color: 0x1b1d20,
      roughness: 0.68,
      metalness: 0.08
    });
    plasticRail.position.set(0, -0.18, 0);
    headerGroup.add(plasticRail);

    const pinGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.66, 8);
    const pinCount = 15;
    const spacing = 0.254;
    const startZ = -((pinCount - 1) * spacing) / 2;

    for (let i = 0; i < pinCount; i++) {
      const pin = makeMesh(pinGeo, goldMat);
      pin.position.set(0, -0.19, startZ + i * spacing);
      headerGroup.add(pin);
    }
  };

  buildPinHeader('pin_header_left', -1.18);
  buildPinHeader('pin_header_right', 1.18);

  prepareMeshesForHighlightAndShadow(rootGroup);

  return { rootGroup, partNodes };
}

/**
 * ESP32 DevKit modelini yükler.
 *
 * `glbUrl` verilirse `GLTFLoader` ile gerçek `.glb` dosyasını yükler ve node isimlerini
 * `parts.json` içindeki `id` değerleriyle eşleştirir. Dosya verilmezse veya yükleme
 * başarısız olursa placeholder geometriye düşer.
 *
 * @param {object} partsData - `src/data/parts.json` içeriği
 * @param {Object} [options]
 * @param {string | null} [options.glbUrl=null] - Opsiyonel `.glb` dosya yolu
 * @returns {Promise<{ rootGroup: THREE.Object3D, partNodes: Map<string, THREE.Object3D> }>}
 */
export async function loadESP32Model(partsData, { glbUrl = null } = {}) {
  if (!glbUrl) {
    return buildPlaceholderESP32(partsData);
  }

  const validIds = collectPartIds(partsData);
  const loader = new GLTFLoader();

  try {
    const gltf = await loader.loadAsync(glbUrl);
    /** @type {Map<string, THREE.Object3D>} */
    const partNodes = new Map();

    gltf.scene.traverse((node) => {
      if (node.name && validIds.has(node.name)) {
        partNodes.set(node.name, node);
      }
    });

    if (!partNodes.has(partsData.id)) {
      gltf.scene.name = partsData.id;
      partNodes.set(partsData.id, gltf.scene);
    }

    prepareMeshesForHighlightAndShadow(gltf.scene);
    return { rootGroup: gltf.scene, partNodes };
  } catch (error) {
    console.warn(`GLB yüklenemedi (${glbUrl}), placeholder model kullanılıyor:`, error);
    return buildPlaceholderESP32(partsData);
  }
}
