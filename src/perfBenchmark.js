/**
 * Aloft — Yerleşik Masaüstü Performans Testi (P tuşu)
 *
 * Sırayla 5 konfigürasyonu (~2.85 sn/adım, ilk 350 ms ısınma hariç) dener:
 *  (a) Tüm efektler açık
 *  (b) Post-processing kapalı
 *  (c) pixelRatio 1.0
 *  (d) pixelRatio 0.75
 *  (e) Gölge çözünürlüğü yarıya (1024)
 */

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const PHASE_DURATION_MS = 2850;
const PHASE_WARMUP_MS = 350;

export const BENCHMARK_PHASES = [
  {
    id: 'a',
    label: '(a) Tüm efektler',
    quality: {
      postProcessing: true,
      gtao: true,
      bloom: true,
      pixelRatioCap: 2,
      shadowMapSize: 2048
    }
  },
  {
    id: 'b',
    label: '(b) PP kapalı',
    quality: {
      postProcessing: false,
      gtao: false,
      bloom: false,
      pixelRatioCap: 2,
      shadowMapSize: 2048
    }
  },
  {
    id: 'c',
    label: '(c) pixelRatio 1.0',
    quality: {
      postProcessing: false,
      gtao: false,
      bloom: false,
      pixelRatio: 1.0,
      shadowMapSize: 2048
    }
  },
  {
    id: 'd',
    label: '(d) pixelRatio 0.75',
    quality: {
      postProcessing: false,
      gtao: false,
      bloom: false,
      pixelRatio: 0.75,
      shadowMapSize: 2048
    }
  },
  {
    id: 'e',
    label: '(e) Gölge 1024',
    quality: {
      postProcessing: false,
      gtao: false,
      bloom: false,
      pixelRatio: 1.0,
      shadowMapSize: 1024
    }
  }
];

function percentile(values, p) {
  if (!values || values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

function avg(values) {
  if (!values || values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/**
 * Tek bir test adımının ham ölçümlerinden özet satır üretir (saf fonksiyon, birim testlere açık).
 */
export function summarizePhaseSamples(phase, samples) {
  const frameDts = samples.frameDts || [];
  const instFps = frameDts.filter((d) => d > 0).map((d) => 1000 / d);
  const totalSec = frameDts.reduce((a, b) => a + b, 0) / 1000;
  const fpsAvg = totalSec > 0 ? frameDts.length / totalSec : 0;
  const fpsP5 = percentile(instFps, 5);
  const frameTimeP95Ms = percentile(frameDts, 95);

  const rendererMs = avg(samples.rendererMs);
  const skeletonMs = avg(samples.skeletonMs);
  const handProcessMs = avg(samples.handProcessMs);
  const audioMs = avg(samples.audioMs);
  const detectAvgMs = avg(samples.detectMs);
  const cameraFps = samples.camFpsSamples?.length ? avg(samples.camFpsSamples) : 0;

  const breakdown = [
    { key: 'renderer/composer', val: rendererMs },
    { key: 'iskelet', val: skeletonMs },
    { key: 'el işleme', val: handProcessMs },
    { key: 'ses', val: audioMs }
  ];
  breakdown.sort((a, b) => b.val - a.val);
  const dominant = breakdown[0].val > 0.001 ? breakdown[0].key : '—';

  return {
    id: phase.id,
    label: phase.label,
    frames: frameDts.length,
    fpsAvg: Number(fpsAvg.toFixed(1)),
    fpsP5: Number(fpsP5.toFixed(1)),
    frameTimeP95Ms: Number(frameTimeP95Ms.toFixed(1)),
    detectAvgMs: Number(detectAvgMs.toFixed(1)),
    cameraFps: Number(cameraFps.toFixed(1)),
    longTasks: Number(samples.longTasks || 0),
    rendererMs: Number(rendererMs.toFixed(2)),
    skeletonMs: Number(skeletonMs.toFixed(2)),
    handProcessMs: Number(handProcessMs.toFixed(2)),
    audioMs: Number(audioMs.toFixed(2)),
    dominant,
    skippedReason: samples.skippedReason || null
  };
}

export class PerfBenchmark {
  /**
   * @param {object} opts
   * @param {(override: object | null) => void} opts.setBenchmarkQuality
   * @param {() => { renderer: string, vendor: string }} opts.getGpuInfo
   */
  constructor({ setBenchmarkQuality, getGpuInfo }) {
    this.setBenchmarkQuality = setBenchmarkQuality;
    this.getGpuInfo = getGpuInfo;

    this.running = false;
    this._cancelled = false;
    this._phaseIndex = -1;
    this._phaseStartMs = 0;
    this._currentSamples = null;
    this._results = [];
    this._lastReport = null;
    this._longTaskObserver = null;

    this._buildUI();
  }

  _buildUI() {
    // Çalışırken üstte küçük ilerleme şeridi
    this._bannerEl = document.createElement('div');
    this._bannerEl.className = 'perf-banner';
    this._bannerEl.hidden = true;

    this._bannerTextEl = document.createElement('span');
    this._bannerTextEl.textContent = 'Performans testi hazırlanıyor...';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'perf-banner-cancel';
    cancelBtn.textContent = 'İptal (Esc)';
    cancelBtn.addEventListener('click', () => this.cancel());

    const track = document.createElement('div');
    track.className = 'perf-banner-track';
    this._bannerFillEl = document.createElement('div');
    this._bannerFillEl.className = 'perf-banner-fill';
    track.appendChild(this._bannerFillEl);

    const topRow = document.createElement('div');
    topRow.className = 'perf-banner-top';
    topRow.append(this._bannerTextEl, cancelBtn);
    this._bannerEl.append(topRow, track);
    document.body.appendChild(this._bannerEl);

    // Sonuç tablosu modalı
    this._modalEl = document.createElement('div');
    this._modalEl.className = 'perf-modal';
    this._modalEl.hidden = true;

    const card = document.createElement('div');
    card.className = 'perf-card';

    const head = document.createElement('div');
    head.className = 'perf-card-head';
    const title = document.createElement('h2');
    title.textContent = 'Performans Testi Sonuçları (20 sn)';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'sp-icon-btn';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => {
      this._modalEl.hidden = true;
    });
    head.append(title, closeBtn);

    this._metaEl = document.createElement('div');
    this._metaEl.className = 'perf-meta';

    this._tableWrapEl = document.createElement('div');
    this._tableWrapEl.className = 'perf-table-wrap';

    const footer = document.createElement('div');
    footer.className = 'perf-footer';

    this._copyBtn = document.createElement('button');
    this._copyBtn.type = 'button';
    this._copyBtn.className = 'sp-action-btn sp-action-primary';
    this._copyBtn.textContent = 'JSON Kopyala';
    this._copyBtn.addEventListener('click', () => this._copyJson());

    const rerunBtn = document.createElement('button');
    rerunBtn.type = 'button';
    rerunBtn.className = 'sp-action-btn';
    rerunBtn.textContent = 'Tekrar Çalıştır (P)';
    rerunBtn.addEventListener('click', () => {
      this._modalEl.hidden = true;
      this.start();
    });

    footer.append(this._copyBtn, rerunBtn);
    card.append(head, this._metaEl, this._tableWrapEl, footer);
    this._modalEl.appendChild(card);
    document.body.appendChild(this._modalEl);
  }

  _startLongTaskObserver() {
    this._stopLongTaskObserver();
    try {
      if (typeof PerformanceObserver !== 'undefined') {
        this._longTaskObserver = new PerformanceObserver((list) => {
          if (!this.running || !this._currentSamples) return;
          const now = performance.now();
          if (now - this._phaseStartMs < PHASE_WARMUP_MS) return;
          this._currentSamples.longTasks += list.getEntries().length;
        });
        this._longTaskObserver.observe({ type: 'longtask', buffered: false });
      }
    } catch {
      this._longTaskObserver = null;
    }
  }

  _stopLongTaskObserver() {
    if (this._longTaskObserver) {
      try {
        this._longTaskObserver.disconnect();
      } catch {
        // Yok say
      }
      this._longTaskObserver = null;
    }
  }

  _newEmptySamples() {
    return {
      frameDts: [],
      rendererMs: [],
      skeletonMs: [],
      handProcessMs: [],
      audioMs: [],
      detectMs: [],
      camFpsSamples: [],
      longTasks: 0,
      skippedReason: null
    };
  }

  recordFrame(dtMs, rendererMs, audioMs) {
    if (!this.running || !this._currentSamples) return;
    const now = performance.now();
    if (now - this._phaseStartMs < PHASE_WARMUP_MS) return;
    if (dtMs > 0 && dtMs < 500) {
      this._currentSamples.frameDts.push(dtMs);
      this._currentSamples.rendererMs.push(rendererMs);
      this._currentSamples.audioMs.push(audioMs);
    }
  }

  recordHandSample({ detectMs, camFps, processMs, skeletonMs }) {
    if (!this.running || !this._currentSamples) return;
    const now = performance.now();
    if (now - this._phaseStartMs < PHASE_WARMUP_MS) return;
    if (Number.isFinite(detectMs)) this._currentSamples.detectMs.push(detectMs);
    if (Number.isFinite(camFps)) this._currentSamples.camFpsSamples.push(camFps);
    if (Number.isFinite(processMs)) this._currentSamples.handProcessMs.push(processMs);
    if (Number.isFinite(skeletonMs) && skeletonMs > 0)
      this._currentSamples.skeletonMs.push(skeletonMs);
  }

  _wait(ms) {
    return new Promise((resolve) => {
      const end = performance.now() + ms;
      const tick = () => {
        if (this._cancelled) return resolve();
        const remaining = end - performance.now();
        if (remaining <= 0) return resolve();
        setTimeout(tick, Math.min(100, remaining));
      };
      tick();
    });
  }

  async start() {
    if (this.running) return;
    this.running = true;
    this._cancelled = false;
    this._results = [];
    this._modalEl.hidden = true;
    this._bannerEl.hidden = false;

    this._startLongTaskObserver();

    try {
      for (let i = 0; i < BENCHMARK_PHASES.length; i++) {
        if (this._cancelled) break;
        const phase = BENCHMARK_PHASES[i];
        this._phaseIndex = i;
        this._bannerTextEl.textContent = `Test ${i + 1}/${BENCHMARK_PHASES.length}: ${phase.label}`;
        this._bannerFillEl.style.width = `${((i / BENCHMARK_PHASES.length) * 100).toFixed(1)}%`;

        this.setBenchmarkQuality(phase.quality);

        this._currentSamples = this._newEmptySamples();
        this._phaseStartMs = performance.now();

        await this._wait(PHASE_DURATION_MS);

        if (!this._cancelled) {
          this._results.push(summarizePhaseSamples(phase, this._currentSamples));
        }
      }

      if (!this._cancelled) {
        this._bannerFillEl.style.width = '100%';
        const gpu = this.getGpuInfo();
        this._lastReport = {
          timestamp: new Date().toISOString(),
          system: {
            gpuRenderer: gpu.renderer,
            gpuVendor: gpu.vendor,
            devicePixelRatio: window.devicePixelRatio || 1,
            screen: `${window.screen.width}x${window.screen.height}`,
            viewport: `${window.innerWidth}x${window.innerHeight}`,
            hardwareConcurrency: navigator.hardwareConcurrency || null,
            userAgent: navigator.userAgent
          },
          phases: this._results
        };
        this._renderResults(this._lastReport);
        this._modalEl.hidden = false;
      }
    } finally {
      this._stopLongTaskObserver();
      this._currentSamples = null;
      this.running = false;
      this._bannerEl.hidden = true;
      this.setBenchmarkQuality(null);
    }
  }

  cancel() {
    if (!this.running) return;
    this._cancelled = true;
    this._bannerTextEl.textContent = 'Test iptal ediliyor...';
  }

  _renderResults(report) {
    const sys = report.system;
    this._metaEl.innerHTML =
      `<div><b>GPU:</b> ${escapeHtml(sys.gpuRenderer)}</div>` +
      `<div><b>DPR:</b> ${escapeHtml(sys.devicePixelRatio)} · <b>Ekran:</b> ${escapeHtml(sys.screen)} (viewport ${escapeHtml(sys.viewport)}) · <b>CPU Çekirdek:</b> ${escapeHtml(sys.hardwareConcurrency ?? '—')}</div>`;

    const rows = report.phases
      .map((r) => {
        if (r.skippedReason) {
          return `<tr><td>${escapeHtml(r.label)}</td><td colspan="9" class="perf-skip">Atlandı: ${escapeHtml(r.skippedReason)}</td></tr>`;
        }
        return `<tr>
          <td>${escapeHtml(r.label)}</td>
          <td>${escapeHtml(r.fpsAvg)}</td>
          <td>${escapeHtml(r.fpsP5)}</td>
          <td>${escapeHtml(r.frameTimeP95Ms)}</td>
          <td>${escapeHtml(r.detectAvgMs)}</td>
          <td>${escapeHtml(r.cameraFps)}</td>
          <td>${escapeHtml(r.longTasks)}</td>
          <td class="perf-num">${escapeHtml(r.rendererMs)} / ${escapeHtml(r.skeletonMs)} / ${escapeHtml(r.handProcessMs)} / ${escapeHtml(r.audioMs)}</td>
          <td class="perf-dom">${escapeHtml(r.dominant)}</td>
        </tr>`;
      })
      .join('');

    this._tableWrapEl.innerHTML = `<table class="perf-table">
      <thead>
        <tr>
          <th>Konfigürasyon</th>
          <th>FPS ort</th>
          <th>FPS p5</th>
          <th>Kare p95 (ms)</th>
          <th>Tespit (ms)</th>
          <th>Kam FPS</th>
          <th>Long Task</th>
          <th>Kırılım ms (Rend/İsk/El/Ses)</th>
          <th>Baskın</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>`;
  }

  async _copyJson() {
    if (!this._lastReport) return;
    const json = JSON.stringify(this._lastReport, null, 2);
    let ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(json);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) {
      const ta = document.createElement('textarea');
      ta.value = json;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      ta.remove();
    }
    this._copyBtn.textContent = ok ? '✓ Kopyalandı!' : 'Kopyalanamadı';
    setTimeout(() => {
      if (this._copyBtn) this._copyBtn.textContent = 'JSON Kopyala';
    }, 1800);
  }

  dispose() {
    this._cancelled = true;
    this._stopLongTaskObserver();
    this._bannerEl?.remove();
    this._modalEl?.remove();
  }
}
