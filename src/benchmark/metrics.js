/**
 * Aloft — Otomatik Benchmark Metrik Çekirdeği, Rapor Kodu ve QR Üretici
 *
 * Tüm fonksiyonlar saftır ve hem tarayıcıda hem Node.js (IWER) ortamında çalışır.
 */

import qrcode from 'qrcode-generator';

export const BENCH_HISTORY_KEY = 'aloft.benchHistory.v1';
const MAX_HISTORY_ENTRIES = 8;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function percentile(values, p) {
  if (!values || values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

function avg(values) {
  if (!values || values.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < values.length; i++) sum += values[i];
  return sum / values.length;
}

function round(v, d = 2) {
  if (!Number.isFinite(v)) return 0;
  const f = 10 ** d;
  return Math.round(v * f) / f;
}

/**
 * URL sorgu dizgesinden `?bench=1` ve `?scale=0.7|0.85|1.0` değerlerini okur.
 */
export function parseBenchmarkUrlParams(search = '') {
  const params = new URLSearchParams(search || '');
  const benchRaw = params.get('bench');
  const autoBench = benchRaw === '1' || benchRaw === 'true';

  const scaleRaw = params.get('scale');
  let framebufferScale = 0.85;
  let scaleExplicit = false;
  if (scaleRaw !== null && scaleRaw !== '') {
    const parsed = Number(scaleRaw);
    if (Number.isFinite(parsed)) {
      framebufferScale = round(clamp(parsed, 0.4, 1.25), 2);
      scaleExplicit = true;
    }
  }

  return { autoBench, framebufferScale, scaleExplicit };
}

/**
 * Bir fazın ham kare örneklerinden performans ve CPU/GPU darboğaz metriklerini çıkarır.
 */
export function computePhaseMetrics(samples, targetHz = 72) {
  const frameDts = samples?.frameDts || [];
  const jsTimes = samples?.jsTimes || [];
  const targetMs = 1000 / Math.max(1, targetHz);

  const avgMs = avg(frameDts);
  const p50Ms = percentile(frameDts, 50);
  const p95Ms = percentile(frameDts, 95);
  const p99Ms = percentile(frameDts, 99);
  const maxMs = frameDts.length > 0 ? Math.max(...frameDts) : 0;

  const totalSec = frameDts.reduce((a, b) => a + b, 0) / 1000;
  const fpsAvg = totalSec > 0 ? frameDts.length / totalSec : 0;

  // %1 düşük FPS: en yavaş %1 karenin ortalama süresinden hesaplanır
  let fpsLow1Pct = 0;
  if (frameDts.length > 0) {
    const sortedDesc = [...frameDts].sort((a, b) => b - a);
    const slowCount = Math.max(1, Math.ceil(sortedDesc.length * 0.01));
    const slowAvgMs = avg(sortedDesc.slice(0, slowCount));
    fpsLow1Pct = slowAvgMs > 0 ? 1000 / slowAvgMs : 0;
  }

  let droppedFrames = 0;
  let jankCount = 0;
  for (let i = 0; i < frameDts.length; i++) {
    const dt = frameDts[i];
    if (dt > targetMs * 1.5) droppedFrames += 1;
    if (dt > targetMs * 2.0 || (i > 0 && dt > frameDts[i - 1] * 1.5 && dt > targetMs * 1.25)) {
      jankCount += 1;
    }
  }

  const jsAvgMs = avg(jsTimes);
  const jsP95Ms = percentile(jsTimes, 95);

  // CPU/GPU ayrımı: JS tarafı (update + render çağrısı) vs gerçek kare aralığı
  let bottleneck = 'Dengeli';
  if (frameDts.length > 0) {
    const overBudget = p95Ms > targetMs * 1.08;
    const jsRatio = avgMs > 0 ? jsAvgMs / avgMs : 0;
    if (overBudget) {
      if (jsAvgMs >= targetMs * 0.65 || jsRatio >= 0.62) {
        bottleneck = 'CPU-sınırlı';
      } else if (jsRatio <= 0.42) {
        bottleneck = 'GPU-sınırlı';
      } else {
        bottleneck = 'Karma (CPU+GPU)';
      }
    } else if (jsAvgMs >= targetMs * 0.65) {
      bottleneck = 'CPU-ağırlıklı';
    } else if (jsRatio <= 0.35 && avgMs > 6) {
      bottleneck = 'GPU-ağırlıklı';
    }
  }

  const info = samples?.rendererInfo || {};
  return {
    frames: frameDts.length,
    targetHz,
    avgMs: round(avgMs, 2),
    p50Ms: round(p50Ms, 2),
    p95Ms: round(p95Ms, 2),
    p99Ms: round(p99Ms, 2),
    maxMs: round(maxMs, 2),
    fpsAvg: round(fpsAvg, 1),
    fpsLow1Pct: round(fpsLow1Pct, 1),
    droppedFrames,
    jankCount,
    jsAvgMs: round(jsAvgMs, 2),
    jsP95Ms: round(jsP95Ms, 2),
    bottleneck,
    calls: Number(info.calls || 0),
    triangles: Number(info.triangles || 0),
    geometries: Number(info.geometries || 0),
    textures: Number(info.textures || 0),
    jsHeapMB: Number.isFinite(samples?.jsHeapMB) ? round(samples.jsHeapMB, 1) : null,
    longTasks: Number(samples?.longTasks || 0)
  };
}

/**
 * Birim vektör dizisinden ardışık açısal titremeyi (RMS derece) hesaplar.
 */
function computeRayJitterDeg(dirs) {
  if (!dirs || dirs.length < 2) return 0;
  let sumSq = 0;
  let count = 0;
  for (let i = 1; i < dirs.length; i++) {
    const a = dirs[i - 1];
    const b = dirs[i];
    const dot = clamp(a.x * b.x + a.y * b.y + a.z * b.z, -1, 1);
    const deg = (Math.acos(dot) * 180) / Math.PI;
    sumSq += deg * deg;
    count += 1;
  }
  return count > 0 ? Math.sqrt(sumSq / count) : 0;
}

function stdDev(values) {
  if (!values || values.length < 2) return 0;
  const m = avg(values);
  let sumSq = 0;
  for (let i = 0; i < values.length; i++) {
    const d = values[i] - m;
    sumSq += d * d;
  }
  return Math.sqrt(sumSq / values.length);
}

/**
 * 15 saniyelik XR el hassasiyet testini (özel 1.5/3 cm vs yerel selectstart/end
 * ve işaret ucu ışını vs targetRaySpace titremesi) analiz eder.
 */
export function analyzeHandPrecision(record = {}) {
  const targetPinches = Number(record.targetPinches ?? 5);
  const customTapCount = Number(record.customTapCount ?? 0);
  const nativeTapCount = Number(record.nativeTapCount ?? 0);
  const customHoldDrops = Number(record.customHoldDrops ?? 0);
  const nativeHoldDrops = Number(record.nativeHoldDrops ?? 0);
  const holdDistsMm = (record.holdDistancesMeters || []).map((m) => m * 1000);
  const customLatencies = record.customLatenciesMs || [];
  const nativeLatencies = record.nativeLatenciesMs || [];

  const indexJitterDeg = computeRayJitterDeg(record.indexRayDirs);
  const targetJitterDeg = computeRayJitterDeg(record.targetRayDirs);

  let moreStableRay = 'Eşit';
  if (indexJitterDeg > 0 && targetJitterDeg > 0) {
    moreStableRay = indexJitterDeg < targetJitterDeg ? 'indexTipRay' : 'targetRaySpace';
  } else if (indexJitterDeg > 0) {
    moreStableRay = 'indexTipRay';
  } else if (targetJitterDeg > 0) {
    moreStableRay = 'targetRaySpace';
  }

  return {
    targetPinches,
    custom: {
      pinchCount: customTapCount,
      missedCount: Math.max(0, targetPinches - customTapCount),
      unintendedReleases: customHoldDrops,
      holdJitterMm: round(stdDev(holdDistsMm), 2),
      avgLatencyMs: round(avg(customLatencies), 1)
    },
    native: {
      pinchCount: nativeTapCount,
      missedCount: Math.max(0, targetPinches - nativeTapCount),
      unintendedReleases: nativeHoldDrops,
      avgLatencyMs: round(avg(nativeLatencies), 1)
    },
    rays: {
      indexTipJitterDeg: round(indexJitterDeg, 3),
      targetRayJitterDeg: round(targetJitterDeg, 3),
      moreStableRay
    }
  };
}

/**
 * Rapor ve geçmiş oturumlardan tek satır karne, baskın darboğaz ve öneri üretir.
 */
export function evaluateBenchmarkReport(report, history = []) {
  const isXR = report?.mode === 'xr';
  const targetHz = isXR ? 72 : 60;
  const activePhases = (report?.phases || []).filter((p) => !p.skippedReason && p.frames > 0);

  if (activePhases.length === 0) {
    return {
      verdict: `${targetHz} fps ölçülemedi`,
      grade: 'unknown',
      dominantBottleneck: 'Bilinmiyor',
      recommended: {
        foveation: isXR ? 1.0 : null,
        scale: report?.system?.framebufferScale ?? null,
        targetHz,
        reason: 'Geçerli ölçüm fazı yok.'
      }
    };
  }

  const minLow1 = Math.min(...activePhases.map((p) => p.fpsLow1Pct || p.fpsAvg));
  const avgAllFps = avg(activePhases.map((p) => p.fpsAvg));
  const totalDropped = activePhases.reduce((a, p) => a + (p.droppedFrames || 0), 0);
  const totalFrames = activePhases.reduce((a, p) => a + (p.frames || 0), 0);
  const droppedRatio = totalFrames > 0 ? totalDropped / totalFrames : 0;

  let grade = 'weak';
  let verdict = `${targetHz} fps zayıf`;
  if (avgAllFps >= targetHz * 0.96 && minLow1 >= targetHz * 0.85 && droppedRatio <= 0.02) {
    grade = 'stable';
    verdict = `${targetHz} fps stabil`;
  } else if (avgAllFps >= targetHz * 0.82 && droppedRatio <= 0.12) {
    grade = 'borderline';
    verdict = `${targetHz} fps sınırda`;
  }

  // Baskın darboğazı tespit et
  const find = (id) => activePhases.find((p) => p.id === id);
  const idle = find('xr_idle') || find('dt_idle');
  const labelsPhase = find('xr_labels');
  const handsPhase = find('xr_hands') || find('dt_hand');

  let dominantBottleneck = 'Dengeli';
  const worstPhase = [...activePhases].sort((a, b) => b.p95Ms - a.p95Ms)[0];
  if (labelsPhase && idle && labelsPhase.avgMs - idle.avgMs > 3.0) {
    dominantBottleneck = 'Etiketler';
  } else if (handsPhase && idle && handsPhase.avgMs - idle.avgMs > 3.0) {
    dominantBottleneck = 'Eller';
  } else if (worstPhase && worstPhase.bottleneck.includes('GPU')) {
    dominantBottleneck = 'GPU';
  } else if (worstPhase && worstPhase.bottleneck.includes('CPU')) {
    dominantBottleneck = 'CPU';
  }

  // Önerilen ayar kombinasyonu
  let recFoveation = isXR ? 1.0 : null;
  let recScale = report?.system?.framebufferScale ?? (isXR ? 0.85 : 1.0);
  let recHz = targetHz;
  const reasons = [];

  if (isXR) {
    const fovPhases = activePhases.filter((p) => p.id.startsWith('xr_fov_'));
    if (fovPhases.length > 0) {
      const bestFov = [...fovPhases].sort((a, b) => b.fpsLow1Pct - a.fpsLow1Pct || a.p95Ms - b.p95Ms)[0];
      const fVal = Number(bestFov.id.replace('xr_fov_', ''));
      if (Number.isFinite(fVal)) {
        recFoveation = fVal;
        reasons.push(`En iyi p95/1% düşük FPS foveation=${fVal} fazında`);
      }
    }

    const hz90 = find('xr_hz_90');
    const hz72 = find('xr_hz_72');
    if (hz90 && hz90.fpsAvg >= 86 && hz90.droppedFrames <= Math.max(2, hz90.frames * 0.02)) {
      recHz = 90;
      reasons.push('90 Hz stabil çalıştı');
    } else if (hz72) {
      recHz = 72;
      reasons.push('72 Hz daha tutarlı');
    }

    const xrHistory = [
      ...history.filter((h) => h.mode === 'xr' && Number.isFinite(h.framebufferScale)),
      { mode: 'xr', framebufferScale: recScale, grade, avgFps: avgAllFps }
    ];
    if (grade !== 'stable' && dominantBottleneck === 'GPU') {
      const lowerScale = xrHistory.find((h) => h.framebufferScale <= 0.72 && h.grade === 'stable');
      recScale = lowerScale ? lowerScale.framebufferScale : Math.min(recScale, 0.7);
      reasons.push('GPU yükü için scale düşürülmesi önerildi');
    } else if (grade === 'stable' && recScale < 0.85) {
      reasons.push('Kayıp yok; 0.85 scale denenebilir');
    }
  } else {
    const dpr075 = find('dt_dpr_075');
    const dpr1 = find('dt_dpr_1');
    if (grade !== 'stable' && dpr075 && dpr1 && dpr075.fpsAvg > dpr1.fpsAvg + 6) {
      recScale = 0.75;
      reasons.push('pixelRatio 0.75 anlamlı FPS artışı sağladı');
    } else {
      recScale = 1.0;
      reasons.push('pixelRatio 1.0 öneriliyor');
    }
  }

  return {
    verdict,
    grade,
    dominantBottleneck,
    recommended: {
      foveation: recFoveation,
      scale: recScale,
      targetHz: recHz,
      reason: reasons.length > 0 ? reasons.join('; ') : `${dominantBottleneck} odaklı varsayılan profil.`
    }
  };
}

/**
 * QR koda sığacak kısa özet JSON nesnesi üretir.
 */
export function buildCompactReport(report) {
  return {
    v: 1,
    m: report.mode === 'xr' ? 'xr' : 'dt',
    t: Math.floor(Date.now() / 1000),
    s: report.system?.framebufferScale ?? 1,
    f: report.evaluation?.verdict ?? '',
    b: report.evaluation?.dominantBottleneck ?? '',
    r: report.evaluation?.recommended ?? null,
    p: (report.phases || []).map((p) => [
      p.id,
      p.skippedReason ? -1 : p.fpsAvg,
      p.skippedReason ? -1 : p.fpsLow1Pct,
      p.skippedReason ? -1 : p.p95Ms,
      p.droppedFrames || 0
    ]),
    h: report.handPrecision
      ? {
          c: [
            report.handPrecision.custom.pinchCount,
            report.handPrecision.custom.unintendedReleases,
            report.handPrecision.custom.holdJitterMm
          ],
          n: [
            report.handPrecision.native.pinchCount,
            report.handPrecision.native.unintendedReleases
          ],
          ray: report.handPrecision.rays.moreStableRay
        }
      : null
  };
}

function bytesToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url) {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  if (typeof atob === 'function') {
    const bin = atob(padded);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(padded, 'base64'));
}

/**
 * Raporun kısa JSON'unu `deflate-raw` (CompressionStream varsa) + `base64url` kodlar.
 */
export async function encodeReportCode(report) {
  const compact = buildCompactReport(report);
  const rawBytes = new TextEncoder().encode(JSON.stringify(compact));

  if (typeof CompressionStream !== 'undefined') {
    try {
      const cs = new CompressionStream('deflate-raw');
      const writer = cs.writable.getWriter();
      writer.write(rawBytes);
      writer.close();
      const buf = await new Response(cs.readable).arrayBuffer();
      return `AL1.${bytesToBase64Url(new Uint8Array(buf))}`;
    } catch {
      // Fallback: sıkıştırmasız base64url
    }
  }
  return `AL0.${bytesToBase64Url(rawBytes)}`;
}

/**
 * `encodeReportCode` çıktısını tekrar JSON nesnesine çözer.
 */
export async function decodeReportCode(code) {
  if (typeof code !== 'string') throw new Error('Geçersiz rapor kodu');
  if (code.startsWith('AL1.')) {
    const bytes = base64UrlToBytes(code.slice(4));
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Bu ortamda DecompressionStream yok');
    }
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    writer.write(bytes);
    writer.close();
    const buf = await new Response(ds.readable).arrayBuffer();
    return JSON.parse(new TextDecoder().decode(buf));
  }
  if (code.startsWith('AL0.')) {
    const bytes = base64UrlToBytes(code.slice(4));
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  throw new Error('Bilinmeyen rapor kodu öneki');
}

/**
 * `qrcode-generator` kullanarak QR modül matrisi üretir.
 */
export function generateQrMatrix(text) {
  const qr = qrcode(0, 'L');
  qr.addData(String(text || ''));
  qr.make();
  const size = qr.getModuleCount();
  return {
    size,
    isDark: (r, c) => qr.isDark(r, c)
  };
}

export function loadBenchHistory() {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(BENCH_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveBenchHistory(report) {
  try {
    if (typeof localStorage === 'undefined') return false;
    const prev = loadBenchHistory();
    const entry = {
      timestamp: report.timestamp,
      mode: report.mode,
      framebufferScale: report.system?.framebufferScale ?? null,
      verdict: report.evaluation?.verdict ?? '',
      grade: report.evaluation?.grade ?? 'unknown',
      dominantBottleneck: report.evaluation?.dominantBottleneck ?? '',
      avgFps: round(
        avg(
          (report.phases || [])
            .filter((p) => !p.skippedReason && p.frames > 0)
            .map((p) => p.fpsAvg)
        ),
        1
      ),
      worstP95Ms: round(
        Math.max(
          0,
          ...(report.phases || [])
            .filter((p) => !p.skippedReason && p.frames > 0)
            .map((p) => p.p95Ms)
        ),
        1
      )
    };
    const next = [...prev, entry].slice(-MAX_HISTORY_ENTRIES);
    localStorage.setItem(BENCH_HISTORY_KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}
