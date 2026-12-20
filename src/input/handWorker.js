/**
 * Aloft — Hafif MediaPipe HandLandmarker Module Web Worker
 *
 * Yalnızca yerel `wasmPath` ve `modelPath` dosyalarını kullanır (CDN yok).
 * `createImageBitmap` transferiyle tespit işini ana thread dışında çalıştırır.
 * GPU delegate başarısız olursa sessizce CPU delegate'e düşer (yalnızca debug modda loglar).
 */
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

if (typeof self.importScripts !== 'function') {
  self.importScripts = () => {
    throw new TypeError('Module worker ortamında importScripts desteklenmez.');
  };
}

// MediaPipe WASM yükleyicisini yerel ES modül sürümüne yönlendir
self.import = async (url) => {
  const esmUrl = String(url).replace('vision_wasm_internal.js', 'vision_wasm_module_internal.js');
  const mod = await import(/* @vite-ignore */ esmUrl);
  self.ModuleFactory = mod.default;
};

let handLandmarker = null;
let lastTimestampMs = 0;
let debugMode = false;

async function initLandmarker(config) {
  debugMode = Boolean(config.debug);
  const vision = await FilesetResolver.forVisionTasks(config.wasmPath);
  const makeOptions = (delegate) => ({
    baseOptions: {
      modelAssetPath: config.modelPath,
      delegate
    },
    runningMode: 'VIDEO',
    numHands: config.numHands,
    minHandDetectionConfidence: config.minHandDetectionConfidence,
    minHandPresenceConfidence: config.minHandPresenceConfidence,
    minTrackingConfidence: config.minTrackingConfidence
  });

  if (typeof OffscreenCanvas !== 'undefined') {
    try {
      handLandmarker = await HandLandmarker.createFromOptions(vision, makeOptions('GPU'));
      return 'GPU';
    } catch (gpuError) {
      if (debugMode) {
        console.warn('[handWorker] GPU delegate başarısız, CPU kullanılıyor:', gpuError);
      }
    }
  }

  handLandmarker = await HandLandmarker.createFromOptions(vision, makeOptions('CPU'));
  return 'CPU';
}

self.addEventListener('message', async (event) => {
  const msg = event.data;
  if (!msg || !msg.type) return;

  if (msg.type === 'init') {
    try {
      const delegate = await initLandmarker(msg.config || {});
      self.postMessage({ type: 'ready', delegate });
    } catch (error) {
      self.postMessage({ type: 'error', message: error?.message || String(error) });
    }
    return;
  }

  if (msg.type === 'frame') {
    const { bitmap, timestampMs, frameId } = msg;
    if (!handLandmarker || !bitmap) {
      bitmap?.close?.();
      return;
    }

    const safeTs = Math.max(Number(timestampMs) || 0, lastTimestampMs + 1);
    lastTimestampMs = safeTs;

    try {
      const t0 = performance.now();
      const result = handLandmarker.detectForVideo(bitmap, safeTs);
      const detectMs = performance.now() - t0;
      self.postMessage({
        type: 'result',
        landmarks: result?.landmarks || [],
        handednesses: result?.handednesses || [],
        detectMs,
        frameId
      });
    } catch (error) {
      if (debugMode) {
        self.postMessage({ type: 'frame-error', message: error?.message || String(error) });
      }
    } finally {
      bitmap.close();
    }
    return;
  }

  if (msg.type === 'dispose') {
    if (handLandmarker) {
      try {
        handLandmarker.close();
      } catch {
        // Kapatma hatası yok sayılır
      }
      handLandmarker = null;
    }
  }
});
