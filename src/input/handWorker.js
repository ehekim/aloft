/**
 * MediaPipe HandLandmarker Module Web Worker
 *
 * `ImageBitmap` transferi ile tespit işini ana thread dışına taşır;
 * GPU delegate için Worker içinde `OffscreenCanvas` (MediaPipe dahili) kullanır,
 * GPU başarısız olursa otomatik CPU delegate'e düşer.
 *
 * Module worker'larda `importScripts` bulunmadığı için MediaPipe'ın WASM yükleyicisini
 * ES modül sürümüne (`vision_wasm_module_internal.js`) yönlendiren ince bir shim eklenir.
 */
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

if (typeof self.importScripts !== 'function') {
  self.importScripts = () => {
    throw new TypeError('Module worker ortamında importScripts desteklenmez.');
  };
}

self.import = async (url) => {
  const esmUrl = String(url).replace('vision_wasm_internal.js', 'vision_wasm_module_internal.js');
  const mod = await import(/* @vite-ignore */ esmUrl);
  self.ModuleFactory = mod.default;
};

let handLandmarker = null;
let lastTimestampMs = 0;

async function initLandmarker(config) {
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

  // GPU delegate dene (Worker içinde OffscreenCanvas destekliyse WebGL kullanır)
  const hasOffscreenCanvas = typeof OffscreenCanvas !== 'undefined';
  if (hasOffscreenCanvas) {
    try {
      handLandmarker = await HandLandmarker.createFromOptions(vision, makeOptions('GPU'));
      return 'GPU';
    } catch (gpuError) {
      console.warn('[handWorker] GPU delegate başarısız, CPU moduna düşülüyor:', gpuError);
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
      const delegate = await initLandmarker(msg.config);
      self.postMessage({ type: 'ready', delegate });
    } catch (error) {
      self.postMessage({
        type: 'error',
        message: error?.message || String(error)
      });
    }
    return;
  }

  if (msg.type === 'frame') {
    const { bitmap, timestampMs, videoTimeMs, frameCaptureMs } = msg;
    if (!handLandmarker || !bitmap) {
      bitmap?.close?.();
      return;
    }

    const safeTs = Math.max(timestampMs, lastTimestampMs + 1);
    lastTimestampMs = safeTs;

    try {
      const t0 = performance.now();
      const result = handLandmarker.detectForVideo(bitmap, safeTs);
      const detectMs = performance.now() - t0;

      self.postMessage({
        type: 'result',
        landmarks: result?.landmarks || [],
        worldLandmarks: result?.worldLandmarks || [],
        handednesses: result?.handednesses || [],
        detectMs,
        videoTimeMs,
        frameCaptureMs
      });
    } catch (error) {
      self.postMessage({
        type: 'frame-error',
        message: error?.message || String(error)
      });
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
        // Kapatma sırasında hata olursa sessizce geç
      }
      handLandmarker = null;
    }
  }
});
