import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { QUALITY_CONFIG, FpsQualityMonitor } from './quality.js';
import { EnvironmentManager } from './environment.js';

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
  const origMaterials = new Set();
  const clonedSet = new Set();

  root.traverse((obj) => {
    if (!obj.isMesh) return;

    obj.castShadow = !obj.userData.noShadowCaster;
    obj.receiveShadow = true;

    const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
    const clonedMaterials = materials.map((mat) => {
      if (!mat) return mat;
      origMaterials.add(mat);
      const uniqueMat = mat.clone();
      clonedSet.add(uniqueMat);
      if ('emissive' in uniqueMat && uniqueMat.emissive) {
        uniqueMat.userData._origEmissive = uniqueMat.emissive.clone();
        uniqueMat.userData._origEmissiveIntensity =
          typeof uniqueMat.emissiveIntensity === 'number' ? uniqueMat.emissiveIntensity : 0;
      }
      return uniqueMat;
    });

    obj.material = Array.isArray(obj.material) ? clonedMaterials : clonedMaterials[0];
  });

  // Artık hiçbir mesh'in kullanmadığı orijinal materyalleri temizle (dokular klonlarda paylaşılır)
  for (const orig of origMaterials) {
    if (!clonedSet.has(orig)) orig.dispose?.();
  }
}

/* -------------------------------------------------------------------------- */
/* Prosedürel Stüdyo Dokuları (serigrafi, bakır izler, fırçalı metal)         */
/* -------------------------------------------------------------------------- */

function createPCBSilkscreenTexture(maxAnisotropy = 8) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 2048;
  const ctx = canvas.getContext('2d');

  // Mat siyah soldermask zemin
  ctx.fillStyle = '#15181c';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // İnce koyu bakır izler (soldermask altında hafif kabartı hissi)
  ctx.strokeStyle = 'rgba(42, 54, 62, 0.72)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  const tracePaths = [
    [
      [512, 920],
      [512, 1340]
    ],
    [
      [470, 920],
      [470, 1120],
      [320, 1260],
      [320, 1400]
    ],
    [
      [554, 920],
      [554, 1120],
      [700, 1260],
      [700, 1400]
    ],
    [
      [260, 1080],
      [430, 1080],
      [460, 1110]
    ],
    [
      [760, 1080],
      [594, 1080],
      [564, 1110]
    ],
    [
      [200, 560],
      [120, 620],
      [120, 1450]
    ],
    [
      [824, 560],
      [904, 620],
      [904, 1450]
    ]
  ];
  for (const path of tracePaths) {
    ctx.beginPath();
    ctx.moveTo(path[0][0], path[0][1]);
    for (let i = 1; i < path.length; i++) {
      ctx.lineTo(path[i][0], path[i][1]);
    }
    ctx.stroke();
  }

  // Serigrafi ince çerçeve
  ctx.strokeStyle = 'rgba(235, 236, 232, 0.42)';
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, 976, 2000);

  // Ana modül yerleşim çizgisi
  ctx.strokeStyle = 'rgba(240, 240, 236, 0.78)';
  ctx.lineWidth = 4;
  ctx.strokeRect(184, 58, 656, 948);

  // Bileşen serigrafi çerçeveleri
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(236, 236, 232, 0.55)';
  ctx.strokeRect(410, 1320, 204, 204); // CP2102
  ctx.strokeRect(190, 1610, 190, 145); // AMS1117
  ctx.strokeRect(365, 1845, 294, 175); // Micro-USB
  ctx.strokeRect(205, 1850, 120, 95); // EN
  ctx.strokeRect(699, 1850, 120, 95); // BOOT

  // Küçük smd ped/via noktaları
  ctx.fillStyle = 'rgba(182, 190, 198, 0.42)';
  for (let i = 0; i < 18; i++) {
    const vx = 210 + (i % 6) * 118;
    const vy = 1110 + Math.floor(i / 6) * 95;
    ctx.beginPath();
    ctx.arc(vx, vy, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Başlık ve etiket yazıları
  ctx.fillStyle = '#f2f2ee';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 42px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('ESP32', 512, 1130);
  ctx.font = '600 22px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = 'rgba(242, 242, 238, 0.85)';
  ctx.fillText('DEVKIT V1', 512, 1176);

  ctx.font = 'bold 20px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('EN', 265, 1825);
  ctx.fillText('BOOT', 759, 1825);
  ctx.font = '600 16px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('PWR', 682, 1626);
  ctx.fillText('D2', 760, 1626);
  ctx.fillText('AMS1117', 285, 1588);
  ctx.fillText('CP2102', 512, 1298);

  // Sol ve sağ 15 pinli GPIO etiketleri
  const leftLabels = [
    'EN',
    'VP',
    'VN',
    'D34',
    'D35',
    'D32',
    'D33',
    'D25',
    'D26',
    'D27',
    'D14',
    'D12',
    'D13',
    'GND',
    'VIN'
  ];
  const rightLabels = [
    'D23',
    'D22',
    'TX0',
    'RX0',
    'D21',
    'D19',
    'D18',
    'D5',
    'TX2',
    'RX2',
    'D4',
    'D2',
    'D15',
    'GND',
    '3V3'
  ];

  // Z=0.25, 15 pin, aralık 0.254 => PCB boyu 5.5
  const pcbDepth = 5.5;
  const headerZCenter = 0.25;
  const spacing = 0.254;
  const startZ = -((leftLabels.length - 1) * spacing) / 2;

  ctx.font = 'bold 20px ui-monospace, Menlo, Consolas, monospace';
  for (let i = 0; i < leftLabels.length; i++) {
    const worldZ = headerZCenter + startZ + i * spacing;
    const py = ((worldZ + pcbDepth / 2) / pcbDepth) * canvas.height;

    // Altın halka (pin delik göstergesi)
    ctx.strokeStyle = '#d8b24c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(80, py, 16, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(944, py, 16, 0, Math.PI * 2);
    ctx.stroke();

    // Beyaz pin yazıları
    ctx.fillStyle = '#f2f2ee';
    ctx.textAlign = 'left';
    ctx.fillText(leftLabels[i], 108, py);
    ctx.textAlign = 'right';
    ctx.fillText(rightLabels[i], 916, py);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

function createBrushedMetalRoughnessTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#4c4c4c';
  ctx.fillRect(0, 0, 512, 512);

  // Yatay fırçalanmış alüminyum çizgileri
  for (let y = 0; y < 512; y++) {
    const shade = 62 + Math.floor(Math.sin(y * 0.7) * 14 + ((y * 37) % 19) - 9);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(0, y, 512, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createShieldStampTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, 512, 512);

  ctx.strokeStyle = 'rgba(72, 78, 86, 0.55)';
  ctx.lineWidth = 4;
  // Basit Wi-Fi sembolü
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(256, 178, 22 + i * 20, Math.PI * 1.22, Math.PI * 1.78);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(72, 78, 86, 0.65)';
  ctx.beginPath();
  ctx.arc(256, 188, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(58, 64, 72, 0.72)';
  ctx.font = 'bold 38px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('ESP-WROOM-32', 256, 260);
  ctx.font = '500 20px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillStyle = 'rgba(72, 78, 86, 0.55)';
  ctx.fillText('2.4 GHz Wi-Fi / BLE', 256, 304);
  ctx.font = '500 15px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText('FCC ID: 2AC7Z-ESPWROOM32', 256, 352);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Stüdyo sahnesini, ışıklandırmayı, görünmez gölge yakalayıcıyı,
 * OrbitControls'ü, yumuşak kamera geçişlerini, hover vurgusunu ve
 * otomatik FPS korumalı post-processing (GTAO + Bloom) hattını kurar.
 * @param {HTMLElement} container
 */
export function createScene(container, { framebufferScale = 0.85, envVariant = 'b' } = {}) {
  const width = container.clientWidth || window.innerWidth;
  const height = container.clientHeight || window.innerHeight;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#F2F0EB');

  let lastWidth = width;
  let lastHeight = height;
  let currentPixelRatio = Math.min(window.devicePixelRatio || 1, QUALITY_CONFIG.maxPixelRatio);
  let currentFoveation = 1.0;

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(currentPixelRatio);
  renderer.setSize(width, height);
  // Gerçek gölge yok: modelin altında EnvironmentManager'ın yumuşak radyal temas gölgesi kullanılır
  renderer.shadowMap.enabled = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  // WebXR (Meta Quest 3) kurulumu: local-floor, foveation ve oturum öncesi framebuffer ölçeği
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local-floor');
  if (typeof renderer.xr.setFoveation === 'function') {
    renderer.xr.setFoveation(currentFoveation);
  }
  if (typeof renderer.xr.setFramebufferScaleFactor === 'function') {
    renderer.xr.setFramebufferScaleFactor(framebufferScale);
  }
  container.appendChild(renderer.domElement);

  // Stüdyo çevre yansıması (RoomEnvironment korunuyor)
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
  roomEnv.dispose();
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.55;
  pmremGenerator.dispose();

  // Stüdyo ürün fotoğrafı 3 nokta ışık dengesi (Key / Fill / Rim + Hemisphere)
  const hemiLight = new THREE.HemisphereLight(0xffffff, 0xe6e1d7, 0.65);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfffaf0, 1.45);
  keyLight.position.set(4.8, 7.6, 5.2);
  keyLight.castShadow = false;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xf0f4fa, 0.55);
  fillLight.position.set(-5.2, 3.6, 4.0);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0xeef5ff, 0.85);
  rimLight.position.set(-4.5, 4.8, -5.0);
  scene.add(rimLight);

  // Kamera ve kontroller (far=140, ufuksuz zemin ve gradyan kubbesi için)
  const camera = new THREE.PerspectiveCamera(38, width / height, 0.05, 140);
  camera.position.copy(DEFAULT_CAMERA_POS);

  // Ortam derinliği (ufuksuz zemin + sis + radyal temas gölgesi + ışık gradyanı + toz + varyant halkaları)
  const environment = new EnvironmentManager(scene, camera, { variant: envVariant });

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

  // --- Post-Processing (src/quality.js bayrakları + adaptif histerezis) ---
  const qualityMonitor = new FpsQualityMonitor(QUALITY_CONFIG);
  let composer = null;
  let gtaoPass = null;
  let bloomPass = null;

  if (QUALITY_CONFIG.postProcessing) {
    composer = new EffectComposer(renderer);
    composer.setPixelRatio(currentPixelRatio);
    composer.setSize(width, height);

    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    gtaoPass = new GTAOPass(scene, camera, width, height);
    gtaoPass.output = GTAOPass.OUTPUT.Default;
    gtaoPass.updateGtaoMaterial({
      radius: 0.35,
      distanceExponent: 1.0,
      thickness: 0.6,
      scale: 1.0,
      samples: 8,
      distanceFallOff: 1.0,
      screenSpaceRadius: false
    });
    gtaoPass.blendIntensity = 0.36;
    gtaoPass.enabled = qualityMonitor.state.gtao;
    composer.addPass(gtaoPass);

    bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.15, 0.35, 0.92);
    bloomPass.enabled = qualityMonitor.state.bloom;
    composer.addPass(bloomPass);

    const outputPass = new OutputPass();
    composer.addPass(outputPass);
  }

  function applyQuality(qState) {
    if (!qState) return;
    if (gtaoPass) gtaoPass.enabled = qState.gtao;
    if (bloomPass) bloomPass.enabled = qState.bloom;

    const dpr = window.devicePixelRatio || 1;
    const targetPr =
      typeof qState.pixelRatioExact === 'number'
        ? qState.pixelRatioExact
        : Math.min(dpr, qState.pixelRatioCap);

    if (Math.abs(currentPixelRatio - targetPr) > 0.005) {
      currentPixelRatio = targetPr;
      renderer.setPixelRatio(currentPixelRatio);
      renderer.setSize(lastWidth, lastHeight);
      if (composer) {
        composer.setPixelRatio(currentPixelRatio);
        composer.setSize(lastWidth, lastHeight);
      }
      if (gtaoPass) gtaoPass.setSize(lastWidth, lastHeight);
      if (bloomPass) bloomPass.setSize(lastWidth, lastHeight);
    }

    const isLowQ = qState.tier >= 2 || qState.pixelRatioCap <= 1.0 || Boolean(qState.handMode);
    environment.setLowQuality(isLowQ);
  }

  let xrModeActive = false;

  function setXRMode(active) {
    xrModeActive = Boolean(active);
    environment.setXRMode(xrModeActive);
    if (xrModeActive) {
      cameraTransition = null;
      controls.enabled = false;
      // XR'da yansıma ve gerçek gölge tamamen kapalı
      scene.environment = null;
      hemiLight.intensity = 0.95;
      renderer.shadowMap.enabled = false;
      keyLight.castShadow = false;
      applyQuality(qualityMonitor.setXRMode(true));
    } else {
      scene.environment = envTarget.texture;
      hemiLight.intensity = 0.65;
      applyQuality(qualityMonitor.setXRMode(false));
      controls.enabled = true;
    }
  }

  function setHandModeQuality(active) {
    applyQuality(qualityMonitor.setHandMode(active));
  }

  function setBenchmarkQuality(override) {
    applyQuality(qualityMonitor.setBenchmarkOverride(override));
  }

  function getGpuInfo() {
    let rendererName = 'Bilinmiyor';
    let vendorName = 'Bilinmiyor';
    try {
      const gl = renderer.getContext();
      if (gl) {
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        if (ext) {
          rendererName = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || rendererName;
          vendorName = gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) || vendorName;
        } else {
          rendererName = gl.getParameter(gl.RENDERER) || rendererName;
          vendorName = gl.getParameter(gl.VENDOR) || vendorName;
        }
      }
    } catch {
      // Debug extension erişilemiyor
    }
    return { renderer: String(rendererName), vendor: String(vendorName) };
  }

  applyQuality(qualityMonitor.state);

  // Kamera geçiş durumu
  let cameraTransition = null;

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

  function setHoveredPart(partObject) {
    if (currentHoveredObject === partObject) return;
    currentHoveredObject = partObject;
    if (partObject) {
      registerObjectMaterials(partObject);
    }
  }

  function frameBoundingBox(
    box,
    { fillRatio = 0.6, immediate = false, useDefaultAngle = false } = {}
  ) {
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

    const worldUp = new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(worldUp, dir);
    if (right.lengthSq() < 0.0001) {
      right.set(1, 0, 0);
    } else {
      right.normalize();
    }
    const camUp = new THREE.Vector3().crossVectors(dir, right).normalize();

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

  function focusOnObject(object3D, fillRatio = 0.6) {
    if (!object3D) return;
    object3D.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(object3D);
    frameBoundingBox(box, { fillRatio });
  }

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
    lastWidth = newWidth;
    lastHeight = newHeight;
    camera.aspect = newWidth / newHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(newWidth, newHeight);
    if (composer) {
      composer.setSize(newWidth, newHeight);
    }
    if (gtaoPass) {
      gtaoPass.setSize(newWidth, newHeight);
    }
    if (bloomPass) {
      bloomPass.setSize(newWidth, newHeight);
    }
  }

  const _targetColor = new THREE.Color();
  const _highlightedMeshes = new Set();

  function update(dt) {
    // 1. Kamera geçiş animasyonu (XR modunda kamera headset tarafından yönetilir)
    if (!xrModeActive) {
      if (cameraTransition) {
        cameraTransition.elapsed += dt;
        const rawT = Math.min(cameraTransition.elapsed / cameraTransition.duration, 1);
        const eased = easeOutCubic(rawT);

        camera.position.lerpVectors(cameraTransition.startPos, cameraTransition.endPos, eased);
        controls.target.lerpVectors(
          cameraTransition.startTarget,
          cameraTransition.endTarget,
          eased
        );
        camera.lookAt(controls.target);

        if (rawT >= 1) {
          cameraTransition = null;
          controls.enabled = true;
        }
      } else {
        controls.enabled = true;
      }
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

    // 3. Adaptif FPS kalite koruması (histerezisli kademeli düşürme/yükseltme)
    applyQuality(qualityMonitor.tick(dt));

    if (!xrModeActive) {
      controls.update();
    }
  }

  function updateEnvironment(dt, ctx = {}) {
    environment.update(dt, { ...ctx, pixelRatio: currentPixelRatio });
  }

  function render(parallaxCtx = null, dt = 0) {
    if (renderer.xr.isPresenting || xrModeActive) {
      renderer.render(scene, camera);
      return;
    }
    environment.beginParallax(controls, dt, parallaxCtx || {});
    try {
      if (composer && qualityMonitor.state.postProcessing) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
    } finally {
      environment.endParallax(controls);
    }
  }

  function dispose() {
    controls.removeEventListener('start', cancelTransition);
    renderer.domElement.removeEventListener('pointerdown', cancelTransition);
    renderer.domElement.removeEventListener('wheel', cancelTransition);
    controls.dispose();
    environment.dispose();
    gtaoPass?.dispose?.();
    bloomPass?.dispose?.();
    composer?.dispose?.();
    const disposedGeos = new Set();
    const disposedMats = new Set();
    const disposedTex = new Set();
    scene.traverse((obj) => {
      if (obj.geometry && !disposedGeos.has(obj.geometry)) {
        disposedGeos.add(obj.geometry);
        obj.geometry.dispose?.();
      }
      const mats = obj.material
        ? Array.isArray(obj.material)
          ? obj.material
          : [obj.material]
        : [];
      for (const m of mats) {
        if (!m || disposedMats.has(m)) continue;
        disposedMats.add(m);
        for (const val of Object.values(m)) {
          if (val && val.isTexture && !disposedTex.has(val)) {
            disposedTex.add(val);
            val.dispose?.();
          }
        }
        m.dispose?.();
      }
    });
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
    environment,
    getEnvVariant: () => environment.getVariant(),
    setEnvVariant: (v) => environment.setVariant(v),
    updateEnvironment,
    frameBoundingBox,
    focusOnObject,
    resetCamera,
    setHoveredPart,
    isDescendantOf,
    setHandModeQuality,
    setBenchmarkQuality,
    setXRMode,
    framebufferScale,
    getFoveation: () => currentFoveation,
    setFoveation: (val) => {
      const clamped = THREE.MathUtils.clamp(Number(val) || 0, 0, 1);
      currentFoveation = clamped;
      if (typeof renderer.xr.setFoveation === 'function') {
        renderer.xr.setFoveation(clamped);
      }
      return currentFoveation;
    },
    getRendererStats: () => ({
      calls: renderer.info.render?.calls || 0,
      triangles: renderer.info.render?.triangles || 0,
      geometries: renderer.info.memory?.geometries || 0,
      textures: renderer.info.memory?.textures || 0
    }),
    getGpuInfo,
    getQualityState: () => qualityMonitor.getEffectiveState(),
    resize,
    update,
    render,
    dispose
  };
}

/* -------------------------------------------------------------------------- */
/* Placeholder ESP32 DevKit V1 Model Üretici (Pahlı Geometri + PBR + Serigrafi)*/
/* -------------------------------------------------------------------------- */

function makeMesh(geometry, materialParams, name = '', physical = false) {
  const mat = physical
    ? new THREE.MeshPhysicalMaterial(materialParams)
    : new THREE.MeshStandardMaterial(materialParams);
  const mesh = new THREE.Mesh(geometry, mat);
  if (name) mesh.name = name;
  return mesh;
}

function rbox(w, h, d, radius = 0.015, segments = 3) {
  const r = Math.min(radius, Math.min(w, h, d) * 0.42);
  return new RoundedBoxGeometry(w, h, d, segments, r);
}

/**
 * İleride gerçek `.glb` dosyası olmadığında kullanılan pahlı, PBR malzemeli
 * ve prosedürel serigrafili ESP32 DevKit V1 modelini oluşturur.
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

  const rootGroup = new THREE.Group();
  rootGroup.name = partsData.id || 'esp32_devkit';
  partNodes.set(rootGroup.name, rootGroup);

  // Prosedürel dokular
  const pcbSilkscreen = createPCBSilkscreenTexture(8);
  const brushedRoughness = createBrushedMetalRoughnessTexture();
  const shieldStamp = createShieldStampTexture();

  // Gerçekçi ESP32 DevKit PBR malzeme paleti
  const pcbMat = {
    color: 0x16191d,
    roughness: 0.7,
    metalness: 0.06,
    clearcoat: 0.06,
    clearcoatRoughness: 0.65
  };
  const goldMat = { color: 0xe2ba52, roughness: 0.17, metalness: 0.94 };
  const steelMat = { color: 0xcfd4da, roughness: 0.2, metalness: 0.92 };
  const silverLeadMat = { color: 0xd8dce1, roughness: 0.22, metalness: 0.9 };
  const brushedCanMat = {
    color: 0xc8cdd4,
    roughness: 0.34,
    metalness: 0.88,
    roughnessMap: brushedRoughness
  };
  const icEpoxyMat = {
    color: 0x17191d,
    roughness: 0.42,
    metalness: 0.08,
    clearcoat: 0.24,
    clearcoatRoughness: 0.32
  };
  const glossyPlasticMat = {
    color: 0x181b1f,
    roughness: 0.36,
    metalness: 0.04,
    clearcoat: 0.3,
    clearcoatRoughness: 0.28
  };

  // 1. Taşıyıcı PCB (28 mm x 1.6 mm x 55 mm -> pahlı + serigrafi üst yüzey)
  const pcbGroup = registerGroup('pcb_board', rootGroup, [0, 0, 0]);
  const pcbMesh = makeMesh(rbox(2.8, 0.16, 5.5, 0.035, 3), pcbMat, 'pcb_substrate', true);
  pcbGroup.add(pcbMesh);

  // Üst serigrafi katmanı (GPIO etiketleri, "ESP32", "DEVKIT V1", izler)
  const silkPlane = makeMesh(
    new THREE.PlaneGeometry(2.74, 5.44),
    {
      map: pcbSilkscreen,
      roughness: 0.72,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    },
    'pcb_silkscreen'
  );
  silkPlane.rotation.x = -Math.PI / 2;
  silkPlane.position.y = 0.0808;
  pcbGroup.add(silkPlane);

  // Köşe montaj delik halkaları (yüksek segmentli silindir)
  const padGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.164, 32);
  const holeGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.172, 32);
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
    rbox(1.8, 0.08, 2.55, 0.015, 2),
    { color: 0x1e242a, roughness: 0.68, metalness: 0.08 },
    'module_substrate'
  );
  modBase.position.set(0, 0.04, 0);
  mainModule.add(modBase);

  // 2a. PCB Anten
  const antennaGroup = registerGroup('pcb_antenna', mainModule, [0, 0.085, -0.96]);
  const antSub = makeMesh(rbox(1.8, 0.03, 0.62, 0.008, 2), {
    color: 0x1b2026,
    roughness: 0.72,
    metalness: 0.06
  });
  antennaGroup.add(antSub);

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
    const bar = makeMesh(rbox(tw, th, td, 0.003, 1), goldMat);
    bar.position.set(tx, ty, tz);
    antennaGroup.add(bar);
  }

  // 2b. ESP32-D0WDQ6 SoC
  const socGroup = registerGroup('esp32_soc', mainModule, [0.0, 0.12, 0.28]);
  const socBody = makeMesh(rbox(0.56, 0.08, 0.56, 0.012, 2), icEpoxyMat, '', true);
  const socMark = makeMesh(new THREE.BoxGeometry(0.32, 0.008, 0.32), {
    color: 0x383d46,
    roughness: 0.72,
    metalness: 0.08
  });
  socMark.position.set(0, 0.044, 0);
  socGroup.add(socBody, socMark);

  // 2c. SPI Flash Bellek (4 MB)
  const flashGroup = registerGroup('flash_chip', mainModule, [-0.46, 0.12, -0.22]);
  const flashBody = makeMesh(rbox(0.4, 0.09, 0.34, 0.012, 2), icEpoxyMat, '', true);
  flashGroup.add(flashBody);
  for (const side of [-1, 1]) {
    const leadStrip = makeMesh(rbox(0.36, 0.025, 0.05, 0.006, 1), silverLeadMat);
    leadStrip.position.set(0, -0.028, side * 0.185);
    flashGroup.add(leadStrip);
  }

  // 2d. 40 MHz Kristal Osilatör
  const crystalGroup = registerGroup('crystal_40mhz', mainModule, [0.48, 0.12, -0.2]);
  const crystalBody = makeMesh(rbox(0.28, 0.08, 0.22, 0.014, 2), steelMat, '', true);
  crystalGroup.add(crystalBody);

  // 2e. İçi boş 5 duvarlı fırçalı metal EMI Koruma Kapağı (Shield Can)
  const shieldGroup = registerGroup('shield_can', mainModule, [0, 0.08, 0.28]);
  const canW = 1.64;
  const canD = 1.78;
  const canH = 0.3;
  const wallT = 0.042;

  const canTop = makeMesh(rbox(canW, wallT, canD, 0.014, 2), brushedCanMat, '', true);
  canTop.position.set(0, canH, 0);
  const canFront = makeMesh(rbox(canW, canH, wallT, 0.008, 2), brushedCanMat, '', true);
  canFront.position.set(0, canH / 2, canD / 2 - wallT / 2);
  const canBack = makeMesh(rbox(canW, canH, wallT, 0.008, 2), brushedCanMat, '', true);
  canBack.position.set(0, canH / 2, -canD / 2 + wallT / 2);
  const canLeft = makeMesh(rbox(wallT, canH, canD - wallT * 2, 0.008, 2), brushedCanMat, '', true);
  canLeft.position.set(-canW / 2 + wallT / 2, canH / 2, 0);
  const canRight = makeMesh(rbox(wallT, canH, canD - wallT * 2, 0.008, 2), brushedCanMat, '', true);
  canRight.position.set(canW / 2 - wallT / 2, canH / 2, 0);

  // Üst lazer baskı (ESP-WROOM-32 + Wi-Fi ikonu)
  const stampPlane = makeMesh(new THREE.PlaneGeometry(1.42, 1.42), {
    map: shieldStamp,
    transparent: true,
    roughness: 0.55,
    metalness: 0.25,
    polygonOffset: true,
    polygonOffsetFactor: -1
  });
  stampPlane.rotation.x = -Math.PI / 2;
  stampPlane.position.set(0, canH + wallT / 2 + 0.002, 0);
  stampPlane.userData.noShadowCaster = true;
  shieldGroup.add(canTop, canFront, canBack, canLeft, canRight, stampPlane);

  // 3. USB-UART Köprü Çipi (CP2102)
  const uartGroup = registerGroup('usb_uart', rootGroup, [0, 0.125, 1.08]);
  const uartRim = makeMesh(rbox(0.56, 0.025, 0.56, 0.006, 1), silverLeadMat);
  uartRim.position.set(0, -0.032, 0);
  const uartBody = makeMesh(rbox(0.5, 0.09, 0.5, 0.012, 2), icEpoxyMat, '', true);
  uartGroup.add(uartRim, uartBody);

  // 4. 3.3V Voltaj Regülatörü (AMS1117 — SOT-223)
  const regGroup = registerGroup('voltage_regulator', rootGroup, [-0.68, 0.145, 1.82]);
  const regBody = makeMesh(rbox(0.52, 0.13, 0.36, 0.016, 2), icEpoxyMat, '', true);
  const regTab = makeMesh(rbox(0.28, 0.04, 0.18, 0.008, 2), steelMat);
  regTab.position.set(0, -0.045, -0.22);
  regGroup.add(regBody, regTab);
  for (const lx of [-0.17, 0, 0.17]) {
    const leg = makeMesh(rbox(0.06, 0.035, 0.14, 0.006, 1), silverLeadMat);
    leg.position.set(lx, -0.045, 0.21);
    regGroup.add(leg);
  }

  // 5. Micro-USB Portu (kılıf + kontak dili alt parçaları)
  const usbPort = registerGroup('usb_port', rootGroup, [0, 0.22, 2.52]);

  const usbShell = registerGroup('usb_shell', usbPort, [0, 0, 0]);
  const shW = 0.76;
  const shH = 0.28;
  const shD = 0.56;
  const shT = 0.038;

  const shTop = makeMesh(rbox(shW, shT, shD, 0.01, 2), steelMat, '', true);
  shTop.position.set(0, shH / 2 - shT / 2, 0);
  const shBottom = makeMesh(rbox(shW, shT, shD, 0.01, 2), steelMat, '', true);
  shBottom.position.set(0, -shH / 2 + shT / 2, 0);
  const shLeft = makeMesh(rbox(shT, shH - shT * 2, shD, 0.008, 2), steelMat, '', true);
  shLeft.position.set(-shW / 2 + shT / 2, 0, 0);
  const shRight = makeMesh(rbox(shT, shH - shT * 2, shD, 0.008, 2), steelMat, '', true);
  shRight.position.set(shW / 2 - shT / 2, 0, 0);
  const shBack = makeMesh(rbox(shW - shT * 2, shH - shT * 2, shT, 0.008, 2), steelMat, '', true);
  shBack.position.set(0, 0, -shD / 2 + shT / 2);
  usbShell.add(shTop, shBottom, shLeft, shRight, shBack);

  const usbTongue = registerGroup('usb_tongue', usbPort, [0, 0, 0]);
  const tongueBody = makeMesh(rbox(0.46, 0.055, 0.42, 0.01, 2), glossyPlasticMat, '', true);
  tongueBody.position.set(0, 0, 0.01);
  usbTongue.add(tongueBody);
  for (let i = -2; i <= 2; i++) {
    const contact = makeMesh(rbox(0.042, 0.014, 0.34, 0.003, 1), goldMat);
    contact.position.set(i * 0.08, 0.032, 0.03);
    usbTongue.add(contact);
  }

  // 6 & 7. BOOT ve EN Butonları (hafif parlak plastik başlık, 28 segment)
  const buildButton = (id, xPos) => {
    const btnGroup = registerGroup(id, rootGroup, [xPos, 0.135, 2.36]);
    const base = makeMesh(
      rbox(0.32, 0.09, 0.24, 0.014, 2),
      { color: 0xe6e5df, roughness: 0.4, metalness: 0.04, clearcoat: 0.18 },
      '',
      true
    );
    const cap = makeMesh(
      new THREE.CylinderGeometry(0.075, 0.078, 0.08, 28),
      glossyPlasticMat,
      '',
      true
    );
    cap.position.set(0, 0.065, 0);
    btnGroup.add(base, cap);
  };
  buildButton('boot_button', 0.68);
  buildButton('en_button', -0.68);

  // 8. Durum LED'leri (PWR ve GPIO2 ayrı alt node'lar + ince bloom alacak dengeli emissive)
  const ledGroup = registerGroup('status_led', rootGroup, [0.58, 0.115, 1.52]);
  const ledBaseGeo = rbox(0.16, 0.05, 0.1, 0.008, 2);
  const ledLensGeo = rbox(0.1, 0.04, 0.085, 0.008, 2);

  const pwrLedGroup = registerGroup('pwr_led', ledGroup, [-0.11, 0, 0]);
  const pwrBase = makeMesh(ledBaseGeo, { color: 0xf4f3ee, roughness: 0.45, metalness: 0.04 });
  const pwrLens = makeMesh(
    ledLensGeo,
    {
      color: 0xff3b47,
      emissive: 0xff2a38,
      emissiveIntensity: 1.35,
      roughness: 0.18,
      metalness: 0.02,
      clearcoat: 0.65
    },
    '',
    true
  );
  pwrLens.position.set(0, 0.035, 0);
  pwrLedGroup.add(pwrBase, pwrLens);

  const gpio2LedGroup = registerGroup('gpio2_led', ledGroup, [0.11, 0, 0]);
  const gpioBase = makeMesh(ledBaseGeo, { color: 0xf4f3ee, roughness: 0.45, metalness: 0.04 });
  const gpioLens = makeMesh(
    ledLensGeo,
    {
      color: 0x3b82f6,
      emissive: 0x2563eb,
      emissiveIntensity: 1.2,
      roughness: 0.18,
      metalness: 0.02,
      clearcoat: 0.65
    },
    '',
    true
  );
  gpioLens.position.set(0, 0.035, 0);
  gpio2LedGroup.add(gpioBase, gpioLens);

  // 8b. Temsili SMD pasif ve koruma elemanları (sembolik grup düğümü)
  const passiveGroup = registerGroup('passive_smd', rootGroup, [0, 0.105, 1.56]);
  const smdResMat = { color: 0x2b313a, roughness: 0.55, metalness: 0.15 };
  const smdCapMat = { color: 0xb88b5a, roughness: 0.42, metalness: 0.1 };
  const smdDiodeMat = { color: 0x1d2024, roughness: 0.38, metalness: 0.12 };
  const smdTransMat = { color: 0x17191d, roughness: 0.42, metalness: 0.12 };

  // 2x SOT-23 otomatik programlama transistörü (sembolik)
  const sotGeo = rbox(0.14, 0.055, 0.09, 0.008, 1);
  for (const [tx, tz] of [
    [-0.52, -0.34],
    [-0.52, -0.14]
  ]) {
    const tr = makeMesh(sotGeo, smdTransMat);
    tr.position.set(tx, 0.005, tz);
    passiveGroup.add(tr);
  }
  // 3x dekuplaj kapasitörü (sembolik)
  const capGeo = rbox(0.12, 0.045, 0.07, 0.006, 1);
  for (const [cx, cz] of [
    [-0.68, -0.1],
    [-0.24, 0.28],
    [0.32, -0.45]
  ]) {
    const cap = makeMesh(capGeo, smdCapMat);
    cap.position.set(cx, 0, cz);
    passiveGroup.add(cap);
  }
  // 3x direnç (sembolik)
  const resGeo = rbox(0.11, 0.04, 0.06, 0.005, 1);
  for (const [rx, rz] of [
    [0.48, 0.22],
    [0.68, 0.22],
    [0.48, -0.26]
  ]) {
    const res = makeMesh(resGeo, smdResMat);
    res.position.set(rx, 0, rz);
    passiveGroup.add(res);
  }
  // 1x Schottky koruma diyotu (USB yakını, sembolik)
  const diodeMesh = makeMesh(rbox(0.19, 0.06, 0.11, 0.008, 1), smdDiodeMat);
  diodeMesh.position.set(0.32, 0.006, 0.62);
  passiveGroup.add(diodeMesh);

  // 9 & 10. Sol ve Sağ 15 Pinli Header Satırları (pahlı plastik + 16 segment altın pinler)
  const buildPinHeader = (id, xPos) => {
    const headerGroup = registerGroup(id, rootGroup, [xPos, -0.02, 0.25]);
    const plasticRail = makeMesh(rbox(0.24, 0.24, 3.82, 0.02, 2), glossyPlasticMat, '', true);
    plasticRail.position.set(0, -0.18, 0);
    headerGroup.add(plasticRail);

    const pinGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.66, 16);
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
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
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
