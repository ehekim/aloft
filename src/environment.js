/**
 * Aloft — Ortam Derinliği Modülü (Kırık Beyaz Stüdyo Paleti: #F2F0EB)
 *
 * Varyantlar (`?env=a|b|c`, varsayılan: `b`):
 *  - a: ufuksuz zemin + aynı renkte mesafe sisi + radyal temas gölgesi + dithering'li ışık gradyanı
 *  - b: a + yavaş süzülen toz zerrecikleri (~150; düşük kalitede 75)
 *  - c: b + zeminde mesafeyle kaybolan çok silik halkalar (opaklık <= 0.06)
 *
 * Gerçek gölge ve XR yansıması kullanılmaz.
 */

import * as THREE from 'three';
import { ENV_CONFIG } from './config/appConfig.js';

export const ENV_VARIANTS = Object.freeze(['a', 'b', 'c']);

const DESKTOP_GROUND_Y = -1.05;
const XR_GROUND_Y = 0;

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createContactShadowTexture() {
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, size, size);
      const grad = ctx.createRadialGradient(
        size / 2,
        size / 2,
        size * 0.04,
        size / 2,
        size / 2,
        size * 0.49
      );
      grad.addColorStop(0.0, 'rgba(34, 32, 28, 0.34)');
      grad.addColorStop(0.32, 'rgba(38, 35, 30, 0.22)');
      grad.addColorStop(0.65, 'rgba(42, 39, 34, 0.08)');
      grad.addColorStop(1.0, 'rgba(42, 39, 34, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  // Node.js birim test ortamı için 1x1 yedek doku
  const data = new Uint8Array([34, 32, 28, 86]);
  const fallback = new THREE.DataTexture(data, 1, 1);
  fallback.needsUpdate = true;
  return fallback;
}

export class EnvironmentManager {
  /**
   * @param {THREE.Scene} scene
   * @param {THREE.PerspectiveCamera} camera
   * @param {{ variant?: 'a' | 'b' | 'c', config?: typeof ENV_CONFIG }} [opts]
   */
  constructor(scene, camera, { variant = ENV_CONFIG.defaultVariant, config = ENV_CONFIG } = {}) {
    this.scene = scene;
    this.camera = camera;
    this.config = config;

    this.variant = ENV_VARIANTS.includes(variant) ? variant : config.defaultVariant;
    this.xrMode = false;
    this.lowQuality = false;
    this._time = 0;

    // Masaüstü fare parallax'ı durumu
    this._parallaxYaw = 0;
    this._parallaxPitch = 0;
    this._savedCamPos = new THREE.Vector3();
    this._parallaxOffset = new THREE.Vector3();
    this._parallaxQuat = new THREE.Quaternion();
    this._parallaxAxisX = new THREE.Vector3();
    this._parallaxUp = new THREE.Vector3(0, 1, 0);
    this._parallaxApplied = false;

    const bgHex = config.bgColorHex || '#F2F0EB';
    this._bgColor = new THREE.Color(bgHex);
    this._zenithColor = new THREE.Color(config.zenithColorHex || '#E3E5E7');

    // Arka plan ve mesafe sisi rengi bire bir aynı -> ufuk dikişi görünmez
    this.scene.background = this._bgColor.clone();
    this._fog = new THREE.Fog(this._bgColor.clone(), config.desktopFogNear, config.desktopFogFar);
    this.scene.fog = this._fog;

    this.group = new THREE.Group();
    this.group.name = '__aloft_environment__';
    this.scene.add(this.group);

    this._buildSkyGradient();
    this._buildGround();
    this._buildContactShadow();
    this._buildRings();
    this._buildDustParticles();

    this._applyVisibility();
  }

  _buildSkyGradient() {
    this._skyGeo = new THREE.SphereGeometry(75, 32, 20);
    this._skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uHorizonColor: { value: this._bgColor.clone() },
        uZenithColor: { value: this._zenithColor.clone() },
        uDitherStrength: { value: Number(this.config.ditherStrength ?? 1.5 / 255) }
      },
      vertexShader: /* glsl */ `
        varying vec3 vLocalDir;
        void main() {
          vLocalDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uHorizonColor;
        uniform vec3 uZenithColor;
        uniform float uDitherStrength;
        varying vec3 vLocalDir;

        float interleavedGradientNoise(vec2 p) {
          return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
        }

        void main() {
          float h = clamp(vLocalDir.y, 0.0, 1.0);
          float blend = pow(smoothstep(0.0, 0.92, h), 1.35);
          vec3 col = mix(uHorizonColor, uZenithColor, blend);
          float noise = (interleavedGradientNoise(gl_FragCoord.xy) - 0.5) * uDitherStrength;
          col = max(col + vec3(noise), vec3(0.0));
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      toneMapped: false
    });
    this._skyMesh = new THREE.Mesh(this._skyGeo, this._skyMat);
    this._skyMesh.name = '__env_sky_gradient__';
    this._skyMesh.renderOrder = -40;
    this._skyMesh.frustumCulled = false;
    this.group.add(this._skyMesh);
  }

  _buildGround() {
    this._groundGeo = new THREE.CircleGeometry(90, 48);
    this._groundMat = new THREE.MeshBasicMaterial({
      color: this._bgColor.clone(),
      fog: true,
      depthWrite: true,
      toneMapped: false
    });
    this._groundMesh = new THREE.Mesh(this._groundGeo, this._groundMat);
    this._groundMesh.name = '__env_ground__';
    this._groundMesh.rotation.x = -Math.PI / 2;
    this._groundMesh.position.y = DESKTOP_GROUND_Y;
    this._groundMesh.renderOrder = -30;
    this._groundMesh.receiveShadow = false;
    this._groundMesh.castShadow = false;
    this.group.add(this._groundMesh);
  }

  _buildContactShadow() {
    this._shadowTex = createContactShadowTexture();
    this._shadowGeo = new THREE.PlaneGeometry(1, 1);
    this._shadowMat = new THREE.MeshBasicMaterial({
      map: this._shadowTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      fog: true,
      toneMapped: false
    });
    this._shadowMesh = new THREE.Mesh(this._shadowGeo, this._shadowMat);
    this._shadowMesh.name = '__env_contact_shadow__';
    this._shadowMesh.rotation.x = -Math.PI / 2;
    this._shadowMesh.position.set(0, DESKTOP_GROUND_Y + 0.004, 0);
    this._shadowMesh.scale.set(5.4, 7.2, 1);
    this._shadowMesh.renderOrder = -20;
    this.group.add(this._shadowMesh);
    this._currentShadowScaleX = 5.4;
    this._currentShadowScaleZ = 7.2;
    this._currentShadowOpacity = 0.72;
  }

  _buildRings() {
    this._ringsGeo = new THREE.PlaneGeometry(36, 36);
    this._ringsMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color('#2c2a26') },
        uMaxOpacity: { value: Math.min(0.06, Number(this.config.ringMaxOpacity ?? 0.055)) },
        uRingSpacing: { value: 2.2 },
        uFadeRadius: { value: 14.0 }
      },
      vertexShader: /* glsl */ `
        varying vec2 vLocalPos;
        void main() {
          vLocalPos = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uMaxOpacity;
        uniform float uRingSpacing;
        uniform float uFadeRadius;
        varying vec2 vLocalPos;

        void main() {
          float r = length(vLocalPos);
          float phase = abs(fract(r / uRingSpacing) - 0.5);
          float line = 1.0 - smoothstep(0.0, 0.022, phase);
          float innerFade = smoothstep(1.2, 3.0, r);
          float outerFade = 1.0 - smoothstep(uFadeRadius * 0.45, uFadeRadius, r);
          float alpha = line * innerFade * outerFade * uMaxOpacity;
          if (alpha < 0.002) discard;
          gl_FragColor = vec4(uColor, alpha);
          #include <colorspace_fragment>
        }
      `,
      transparent: true,
      depthWrite: false,
      fog: true,
      toneMapped: false
    });
    this._ringsMesh = new THREE.Mesh(this._ringsGeo, this._ringsMat);
    this._ringsMesh.name = '__env_rings__';
    this._ringsMesh.rotation.x = -Math.PI / 2;
    this._ringsMesh.position.y = DESKTOP_GROUND_Y + 0.002;
    this._ringsMesh.renderOrder = -25;
    this.group.add(this._ringsMesh);
  }

  _buildDustParticles() {
    const count = Number(this.config.dustCountFull ?? 150);
    const rng = seededRandom(20261220);

    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    const radialNorms = new Float32Array(count);
    const angles = new Float32Array(count);
    const heights = new Float32Array(count);
    const sizes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      // Dağılım shader'da uMinDist..uMaxDist ile hem masaüstü (1-30m) hem XR (1-15m) ölçeklenir
      const rn = Math.pow(rng(), 0.72);
      const ang = rng() * Math.PI * 2;
      const h = (rng() - 0.35) * 1.0;

      positions[i * 3] = 0;
      positions[i * 3 + 1] = 0;
      positions[i * 3 + 2] = 0;

      seeds[i] = rng() * 100.0;
      radialNorms[i] = rn;
      angles[i] = ang;
      heights[i] = h;
      sizes[i] = 1.6 + rng() * 2.2;
    }

    this._dustGeo = new THREE.BufferGeometry();
    this._dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this._dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    this._dustGeo.setAttribute('aRadialNorm', new THREE.BufferAttribute(radialNorms, 1));
    this._dustGeo.setAttribute('aAngle', new THREE.BufferAttribute(angles, 1));
    this._dustGeo.setAttribute('aHeight', new THREE.BufferAttribute(heights, 1));
    this._dustGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    this._dustGeo.setDrawRange(0, count);

    this._dustMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uMinDist: { value: Number(this.config.dustDesktopMinM ?? 1) },
        uMaxDist: { value: Number(this.config.dustDesktopMaxM ?? 30) },
        uHeightSpan: { value: 9.0 },
        uBaseY: { value: 1.5 },
        uColor: { value: new THREE.Color('#6f6c66') },
        uOpacity: { value: 0.22 },
        uPixelRatio: { value: 1.0 }
      },
      vertexShader: /* glsl */ `
        attribute float aSeed;
        attribute float aRadialNorm;
        attribute float aAngle;
        attribute float aHeight;
        attribute float aSize;

        uniform float uTime;
        uniform float uMinDist;
        uniform float uMaxDist;
        uniform float uHeightSpan;
        uniform float uBaseY;
        uniform float uPixelRatio;

        varying float vAlpha;

        void main() {
          float dist = mix(uMinDist, uMaxDist, aRadialNorm);
          float driftA = aAngle + uTime * 0.012 * (0.6 + fract(aSeed));
          vec3 worldPos = vec3(
            cos(driftA) * dist + sin(uTime * 0.19 + aSeed) * 0.35,
            uBaseY + aHeight * uHeightSpan + sin(uTime * 0.24 + aSeed * 1.7) * 0.28,
            sin(driftA) * dist + cos(uTime * 0.17 + aSeed * 0.8) * 0.35
          );

          vec4 mvPos = modelViewMatrix * vec4(worldPos, 1.0);
          float camDist = max(0.25, -mvPos.z);

          float nearFade = smoothstep(uMinDist * 0.6, uMinDist + 1.2, camDist);
          float farFade = 1.0 - smoothstep(uMaxDist * 0.35, uMaxDist, camDist);
          vAlpha = nearFade * farFade * (0.55 + 0.45 * sin(uTime * 0.4 + aSeed * 2.1));

          gl_PointSize = clamp(aSize * uPixelRatio * (10.0 / max(camDist, 1.2)), 1.5, 9.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vAlpha;

        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float soft = 1.0 - smoothstep(0.08, 0.5, d);
          float alpha = soft * soft * vAlpha * uOpacity;
          if (alpha < 0.004) discard;
          gl_FragColor = vec4(uColor, alpha);
          #include <colorspace_fragment>
        }
      `,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      toneMapped: false
    });

    this._dustPoints = new THREE.Points(this._dustGeo, this._dustMat);
    this._dustPoints.name = '__env_dust_particles__';
    this._dustPoints.renderOrder = -10;
    this._dustPoints.frustumCulled = false;
    this.group.add(this._dustPoints);
  }

  _applyVisibility() {
    const showDust = this.variant === 'b' || this.variant === 'c';
    const showRings = this.variant === 'c';
    if (this._dustPoints) this._dustPoints.visible = showDust;
    if (this._ringsMesh) this._ringsMesh.visible = showRings;

    const fullCount = Number(this.config.dustCountFull ?? 150);
    const lowCount = Number(this.config.dustCountLow ?? Math.floor(fullCount / 2));
    this._dustGeo?.setDrawRange(0, this.lowQuality ? lowCount : fullCount);

    if (this.xrMode) {
      this._fog.near = this.config.xrFogNear;
      this._fog.far = this.config.xrFogFar;
      this._groundMesh.position.y = XR_GROUND_Y;
      this._ringsMesh.position.y = XR_GROUND_Y + 0.002;
      this._dustMat.uniforms.uMinDist.value = this.config.dustXrMinM;
      this._dustMat.uniforms.uMaxDist.value = this.config.dustXrMaxM;
      this._dustMat.uniforms.uHeightSpan.value = 3.2;
      this._dustMat.uniforms.uBaseY.value = 1.25;
      this._ringsMat.uniforms.uRingSpacing.value = 0.75;
      this._ringsMat.uniforms.uFadeRadius.value = 6.0;
    } else {
      this._fog.near = this.config.desktopFogNear;
      this._fog.far = this.config.desktopFogFar;
      this._groundMesh.position.y = DESKTOP_GROUND_Y;
      this._ringsMesh.position.y = DESKTOP_GROUND_Y + 0.002;
      this._dustMat.uniforms.uMinDist.value = this.config.dustDesktopMinM;
      this._dustMat.uniforms.uMaxDist.value = this.config.dustDesktopMaxM;
      this._dustMat.uniforms.uHeightSpan.value = 9.0;
      this._dustMat.uniforms.uBaseY.value = 1.5;
      this._ringsMat.uniforms.uRingSpacing.value = 2.2;
      this._ringsMat.uniforms.uFadeRadius.value = 14.0;
    }
  }

  setVariant(variant) {
    if (!ENV_VARIANTS.includes(variant)) return this.variant;
    this.variant = variant;
    this._applyVisibility();
    return this.variant;
  }

  getVariant() {
    return this.variant;
  }

  setXRMode(active) {
    const next = Boolean(active);
    if (this.xrMode === next) return;
    this.xrMode = next;
    this._parallaxYaw = 0;
    this._parallaxPitch = 0;
    this._applyVisibility();
  }

  setLowQuality(low) {
    const next = Boolean(low);
    if (this.lowQuality === next) return;
    this.lowQuality = next;
    this._applyVisibility();
  }

  getActiveDustCount() {
    return this._dustGeo?.drawRange?.count ?? 0;
  }

  /**
   * Her karede gradyan kubbesini kameraya hizalar, toz zamanını ilerletir ve
   * temas gölgesini modelin patlama durumuna/yüksekliğine göre yayar.
   */
  update(
    dt,
    {
      expansionRatio = 0,
      maxRadius = 2.5,
      avgElevation = 0,
      modelWorldPos = null,
      modelScale = 1,
      pixelRatio = 1
    } = {}
  ) {
    const safeDt = Math.min(Math.max(dt || 0, 0), 0.1);
    this._time += safeDt;

    if (this._skyMesh && this.camera) {
      this._skyMesh.position.copy(this.camera.position);
    }

    if (this._dustMat) {
      this._dustMat.uniforms.uTime.value = this._time;
      this._dustMat.uniforms.uPixelRatio.value = Math.min(pixelRatio || 1, 2);
    }

    // Temas gölgesi blob: patlayınca yayılır ve saydamlaşır
    const scaleFactor = Number.isFinite(modelScale) && modelScale > 0 ? modelScale : 1;
    const baseGroundY = this.xrMode ? XR_GROUND_Y : DESKTOP_GROUND_Y;
    const posX = modelWorldPos ? modelWorldPos.x : 0;
    const posZ = modelWorldPos ? modelWorldPos.z : 0;
    this._shadowMesh.position.set(posX, baseGroundY + 0.004, posZ);

    const spread = THREE.MathUtils.clamp(expansionRatio, 0, 1);
    const radiusTerm = Math.max(0, maxRadius - 1.5);
    const elevTerm = Math.max(0, avgElevation);

    const targetSX = (5.4 + spread * 2.2 + radiusTerm * 0.9 + elevTerm * 0.8) * scaleFactor;
    const targetSZ = (7.2 + spread * 2.2 + radiusTerm * 0.85 + elevTerm * 0.8) * scaleFactor;
    const targetOpacity = THREE.MathUtils.clamp(0.74 - spread * 0.34 - elevTerm * 0.14, 0.2, 0.78);

    const lerp = 1 - Math.exp(-7 * safeDt);
    this._currentShadowScaleX += (targetSX - this._currentShadowScaleX) * lerp;
    this._currentShadowScaleZ += (targetSZ - this._currentShadowScaleZ) * lerp;
    this._currentShadowOpacity += (targetOpacity - this._currentShadowOpacity) * lerp;

    this._shadowMesh.scale.set(this._currentShadowScaleX, this._currentShadowScaleZ, 1);
    this._shadowMat.opacity = this._currentShadowOpacity;
  }

  /**
   * Masaüstü render öncesinde hafif fare parallax'ını (±1.5°) uygular.
   * XR modunda hiçbir değişiklik yapmaz.
   */
  beginParallax(controls, dt, { pointerNdc = null, active = false, dragging = false } = {}) {
    this._parallaxApplied = false;
    if (this.xrMode || !controls || !this.camera) return;

    const maxRad = THREE.MathUtils.degToRad(Number(this.config.parallaxMaxDeg ?? 1.5));
    const usePtr = active && !dragging && pointerNdc;
    const targetYaw = usePtr ? THREE.MathUtils.clamp(-pointerNdc.x, -1, 1) * maxRad : 0;
    const targetPitch = usePtr ? THREE.MathUtils.clamp(pointerNdc.y, -1, 1) * maxRad : 0;

    const smoothHz = Number(this.config.parallaxSmoothHz ?? 5);
    const alpha = 1 - Math.exp(-smoothHz * Math.min(Math.max(dt || 0, 0), 0.05));
    this._parallaxYaw += (targetYaw - this._parallaxYaw) * alpha;
    this._parallaxPitch += (targetPitch - this._parallaxPitch) * alpha;

    if (Math.abs(this._parallaxYaw) < 1e-5 && Math.abs(this._parallaxPitch) < 1e-5) return;

    this._savedCamPos.copy(this.camera.position);
    this._parallaxOffset.copy(this.camera.position).sub(controls.target);
    if (this._parallaxOffset.lengthSq() < 1e-5) return;

    this._parallaxQuat.setFromAxisAngle(this._parallaxUp, this._parallaxYaw);
    this._parallaxOffset.applyQuaternion(this._parallaxQuat);

    this._parallaxAxisX.setFromMatrixColumn(this.camera.matrixWorld, 0).normalize();
    this._parallaxQuat.setFromAxisAngle(this._parallaxAxisX, this._parallaxPitch);
    this._parallaxOffset.applyQuaternion(this._parallaxQuat);

    this.camera.position.copy(controls.target).add(this._parallaxOffset);
    this.camera.lookAt(controls.target);
    this._parallaxApplied = true;
  }

  /**
   * Render sonrasında parallax ofsetini geri alır; OrbitControls kayma yaşamaz.
   */
  endParallax(controls) {
    if (!this._parallaxApplied || !controls || !this.camera) return;
    this.camera.position.copy(this._savedCamPos);
    this.camera.lookAt(controls.target);
    this._parallaxApplied = false;
  }

  dispose() {
    this.scene.remove(this.group);
    this.scene.fog = null;
    this._skyGeo?.dispose();
    this._skyMat?.dispose();
    this._groundGeo?.dispose();
    this._groundMat?.dispose();
    this._shadowGeo?.dispose();
    this._shadowMat?.dispose();
    this._shadowTex?.dispose();
    this._ringsGeo?.dispose();
    this._ringsMat?.dispose();
    this._dustGeo?.dispose();
    this._dustMat?.dispose();
  }
}
