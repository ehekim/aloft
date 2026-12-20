/**
 * Aloft — Uygulama İçi Otomatik Benchmark (Masaüstü + Meta Quest 3 WebXR)
 *
 * - Başlatma: `?bench=1` (masaüstünde 3 sn geri sayım, XR'da VRButton sonrası otomatik),
 *   masaüstünde `B` tuşu, XR'da model yanındaki world-space "Benchmark" düğmesi.
 * - Benchmark boyunca adaptif kalite ve otomatik pinch kalibrasyonu devre dışıdır;
 *   bitince (veya iptalde) tüm ayarlar eski haline döner.
 * - Sonuç: karne + darboğaz + önerilen ayar + faz tablosu + QR kod + base64url rapor kodu
 *   + localStorage geçmiş karşılaştırması + masaüstünde JSON kopyala/indir + opsiyonel
 *   VITE_BENCH_ENDPOINT POST.
 */

import {
  computePhaseMetrics,
  analyzeHandPrecision,
  evaluateBenchmarkReport,
  encodeReportCode,
  generateQrMatrix,
  loadBenchHistory,
  saveBenchHistory
} from './metrics.js';

function getDefaultTimings() {
  return {
    stdDurationMs: 10000,
    stdWarmupMs: 2000,
    fovDurationMs: 6000,
    fovWarmupMs: 1500,
    precisionDurationMs: 15000
  };
}

export class AutoBenchmark {
  /**
   * @param {object} opts
   */
  constructor({
    sceneCtx,
    explodeController,
    labels,
    vrBenchUI = null,
    getInputMode,
    getActiveInput,
    ensureHandMode,
    switchToMouseMode,
    getXRSession,
    getActiveLabelEntries,
    timings = null,
    endpoint = null,
    enableDom = true
  }) {
    this.sceneCtx = sceneCtx;
    this.explodeController = explodeController;
    this.labels = labels;
    this.vrBenchUI = vrBenchUI;
    this.getInputMode = getInputMode;
    this.getActiveInput = getActiveInput;
    this.ensureHandMode = ensureHandMode;
    this.switchToMouseMode = switchToMouseMode;
    this.getXRSession = getXRSession;
    this.getActiveLabelEntries = getActiveLabelEntries;
    this.timings = { ...getDefaultTimings(), ...(timings || {}) };
    this.endpoint =
      endpoint ??
      (typeof import.meta !== 'undefined' ? import.meta.env?.VITE_BENCH_ENDPOINT : '') ??
      '';

    this.running = false;
    this.mode = 'desktop';
    this._cancelled = false;
    this._countdownTimer = null;
    this._currentPhase = null;
    this._phaseStartMs = 0;
    this._warmupMs = 0;
    this._samples = null;
    this._precisionActive = false;
    this._precisionPhase = 'tap';
    this._precisionRecord = null;
    this._lastCustomPinch = false;
    this._lastNativeSelect = false;
    this._nativeSelectUnsub = null;
    this._longTaskObserver = null;
    this.lastReport = null;
    this.lastReportCode = '';

    this._hasDom =
      enableDom && typeof document !== 'undefined' && typeof document.createElement === 'function';
    if (this._hasDom) {
      this._buildDesktopUI();
    }
  }

  _buildDesktopUI() {
    this._bannerEl = document.createElement('div');
    this._bannerEl.className = 'perf-banner';
    this._bannerEl.hidden = true;

    const top = document.createElement('div');
    top.className = 'perf-banner-top';
    this._bannerTextEl = document.createElement('span');
    this._bannerTextEl.textContent = 'Otomatik Benchmark hazırlanıyor...';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'perf-banner-cancel';
    cancelBtn.textContent = 'İptal (Esc)';
    cancelBtn.addEventListener('click', () => this.cancel());
    top.append(this._bannerTextEl, cancelBtn);

    const track = document.createElement('div');
    track.className = 'perf-banner-track';
    this._bannerFillEl = document.createElement('div');
    this._bannerFillEl.className = 'perf-banner-fill';
    track.appendChild(this._bannerFillEl);

    this._bannerEl.append(top, track);
    document.body.appendChild(this._bannerEl);

    // Tam sonuç modalı
    this._modalEl = document.createElement('div');
    this._modalEl.className = 'perf-modal';
    this._modalEl.hidden = true;

    const card = document.createElement('div');
    card.className = 'perf-card bench-card';

    const head = document.createElement('div');
    head.className = 'perf-card-head';
    const title = document.createElement('h2');
    title.textContent = 'Aloft — Otomatik Benchmark Raporu';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'sp-icon-btn';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => {
      this._modalEl.hidden = true;
    });
    head.append(title, closeBtn);

    this._verdictEl = document.createElement('div');
    this._verdictEl.className = 'bench-verdict';

    this._bodyEl = document.createElement('div');
    this._bodyEl.className = 'bench-body';

    const footer = document.createElement('div');
    footer.className = 'perf-footer';

    this._copyBtn = document.createElement('button');
    this._copyBtn.type = 'button';
    this._copyBtn.className = 'sp-action-btn sp-action-primary';
    this._copyBtn.textContent = 'JSON Kopyala';
    this._copyBtn.addEventListener('click', () =>
      this._copyText(JSON.stringify(this.lastReport, null, 2), this._copyBtn, 'JSON Kopyala')
    );

    this._dlBtn = document.createElement('button');
    this._dlBtn.type = 'button';
    this._dlBtn.className = 'sp-action-btn';
    this._dlBtn.textContent = 'JSON İndir';
    this._dlBtn.addEventListener('click', () => this._downloadJson());

    this._copyCodeBtn = document.createElement('button');
    this._copyCodeBtn.type = 'button';
    this._copyCodeBtn.className = 'sp-action-btn';
    this._copyCodeBtn.textContent = 'Rapor Kodu Kopyala';
    this._copyCodeBtn.addEventListener('click', () =>
      this._copyText(this.lastReportCode, this._copyCodeBtn, 'Rapor Kodu Kopyala')
    );

    footer.append(this._copyBtn, this._dlBtn, this._copyCodeBtn);
    card.append(head, this._verdictEl, this._bodyEl, footer);
    this._modalEl.appendChild(card);
    document.body.appendChild(this._modalEl);
  }

  startWithCountdown(mode = 'desktop', seconds = 3) {
    if (this.running || this._countdownTimer) return;
    let left = seconds;
    if (this._hasDom) {
      this._bannerEl.hidden = false;
      this._bannerTextEl.textContent = `Otomatik benchmark ${left} sn içinde başlıyor...`;
      this._bannerFillEl.style.width = '0%';
    }
    this._cancelled = false;
    this._countdownTimer = setInterval(() => {
      if (this._cancelled) {
        clearInterval(this._countdownTimer);
        this._countdownTimer = null;
        if (this._hasDom) this._bannerEl.hidden = true;
        return;
      }
      left -= 1;
      if (left <= 0) {
        clearInterval(this._countdownTimer);
        this._countdownTimer = null;
        this.start(mode);
      } else if (this._hasDom) {
        this._bannerTextEl.textContent = `Otomatik benchmark ${left} sn içinde başlıyor...`;
      }
    }, 1000);
  }

  cancel() {
    this._cancelled = true;
    if (this._countdownTimer) {
      clearInterval(this._countdownTimer);
      this._countdownTimer = null;
      if (this._hasDom) this._bannerEl.hidden = true;
    }
  }

  _startLongTasks() {
    this._stopLongTasks();
    try {
      if (typeof PerformanceObserver !== 'undefined') {
        this._longTaskObserver = new PerformanceObserver((list) => {
          if (!this.running || !this._samples) return;
          if (performance.now() - this._phaseStartMs < this._warmupMs) return;
          this._samples.longTasks += list.getEntries().length;
        });
        this._longTaskObserver.observe({ type: 'longtask', buffered: false });
      }
    } catch {
      this._longTaskObserver = null;
    }
  }

  _stopLongTasks() {
    if (this._longTaskObserver) {
      try {
        this._longTaskObserver.disconnect();
      } catch {
        // Yok say
      }
      this._longTaskObserver = null;
    }
  }

  _emptySamples() {
    return {
      frameDts: [],
      jsTimes: [],
      longTasks: 0,
      rendererInfo: this.sceneCtx?.getRendererStats?.() || {},
      jsHeapMB:
        typeof performance !== 'undefined' && performance.memory
          ? performance.memory.usedJSHeapSize / (1024 * 1024)
          : null
    };
  }

  recordFrame(frameDtMs, jsFrameMs) {
    if (!this.running) return;
    const now = performance.now();

    if (this._precisionActive && this._precisionRecord) {
      this._recordPrecisionFrame(now);
      return;
    }

    if (!this._samples) return;
    if (now - this._phaseStartMs < this._warmupMs) return;

    if (frameDtMs > 0 && frameDtMs < 500) {
      this._samples.frameDts.push(frameDtMs);
      this._samples.jsTimes.push(Math.max(0, jsFrameMs));
      this._samples.rendererInfo =
        this.sceneCtx?.getRendererStats?.() || this._samples.rendererInfo;
    }
  }

  _recordPrecisionFrame(now) {
    const input = this.getActiveInput?.();
    if (!input?.getPrecisionFrameSample) return;
    const sample = input.getPrecisionFrameSample();
    const rec = this._precisionRecord;

    if (sample.indexRay?.direction) {
      const d = sample.indexRay.direction;
      rec.indexRayDirs.push({ x: d.x, y: d.y, z: d.z });
    }
    if (sample.targetRay?.direction) {
      const d = sample.targetRay.direction;
      rec.targetRayDirs.push({ x: d.x, y: d.y, z: d.z });
    }

    if (this._precisionPhase === 'tap') {
      if (!this._lastCustomPinch && sample.customPinching) {
        rec.customTapCount += 1;
        rec.customLatenciesMs.push(Math.max(0, now - (rec.lastCueMs || now)));
        rec.lastCueMs = now;
      }
    } else {
      if (Number.isFinite(sample.pinchDistMeters)) {
        rec.holdDistancesMeters.push(sample.pinchDistMeters);
      }
      if (this._lastCustomPinch && !sample.customPinching) {
        rec.customHoldDrops += 1;
      }
    }
    this._lastCustomPinch = Boolean(sample.customPinching);
  }

  _onNativeSelect(type) {
    if (!this._precisionActive || !this._precisionRecord) return;
    const rec = this._precisionRecord;
    const now = performance.now();
    if (type === 'selectstart') {
      if (this._precisionPhase === 'tap') {
        rec.nativeTapCount += 1;
        rec.nativeLatenciesMs.push(Math.max(0, now - (rec.lastNativeCueMs || now)));
        rec.lastNativeCueMs = now;
      }
      this._lastNativeSelect = true;
    } else if (type === 'selectend') {
      if (this._precisionPhase === 'hold' && this._lastNativeSelect) {
        rec.nativeHoldDrops += 1;
      }
      this._lastNativeSelect = false;
    }
  }

  _waitWithProgress(durationMs, label, subtitleFn = null) {
    return new Promise((resolve) => {
      const start = performance.now();
      const step = () => {
        if (this._cancelled) return resolve();
        const elapsed = performance.now() - start;
        const remainingSec = Math.max(0, (durationMs - elapsed) / 1000);
        const progress = Math.min(1, elapsed / Math.max(1, durationMs));
        const sub = subtitleFn
          ? subtitleFn(elapsed, remainingSec)
          : `Kalan: ${remainingSec.toFixed(1)} sn`;
        if (this.mode === 'xr') {
          this.vrBenchUI?.showStatus(label, sub, progress);
        } else if (this._hasDom) {
          this._bannerTextEl.textContent = `${label} · ${sub}`;
          this._bannerFillEl.style.width = `${(progress * 100).toFixed(1)}%`;
        }
        if (elapsed >= durationMs) return resolve();
        setTimeout(step, Math.min(120, Math.max(16, durationMs - elapsed)));
      };
      step();
    });
  }

  _buildSystemInfo(mode, session) {
    const gpu = this.sceneCtx?.getGpuInfo?.() || { renderer: 'Bilinmiyor', vendor: 'Bilinmiyor' };
    const supportedRates = session?.supportedFrameRates
      ? Array.from(session.supportedFrameRates)
      : null;
    return {
      mode,
      gpuRenderer: gpu.renderer,
      gpuVendor: gpu.vendor,
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'Node',
      hardwareConcurrency:
        typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || null : null,
      devicePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
      xrSessionMode: mode === 'xr' ? 'immersive-vr' : null,
      framebufferScale: mode === 'xr' ? (this.sceneCtx?.framebufferScale ?? 0.85) : 1.0,
      foveation: mode === 'xr' ? (this.sceneCtx?.getFoveation?.() ?? null) : null,
      envVariant: this.sceneCtx?.getEnvVariant?.() ?? 'b',
      frameRate: session?.frameRate ?? null,
      supportedFrameRates: supportedRates
    };
  }

  async start(mode = this.getInputMode?.() === 'xr' ? 'xr' : 'desktop') {
    if (this.running) return null;
    this.running = true;
    this.mode = mode;
    this._cancelled = false;
    if (this._hasDom) {
      this._modalEl.hidden = true;
      if (mode === 'desktop') this._bannerEl.hidden = false;
    }

    const session = mode === 'xr' ? this.getXRSession?.() : null;
    const prevExploded = this.explodeController.isLevelExpanded();
    const prevFoveation = this.sceneCtx?.getFoveation?.() ?? 1.0;
    const prevEnvVariant = this.sceneCtx?.getEnvVariant?.() ?? 'b';
    const prevFrameRate = session?.frameRate ?? 72;
    const prevInputMode = this.getInputMode?.() || 'mouse';
    const prevActiveInput = this.getActiveInput?.();
    const prevHandsVisible = prevActiveInput?.isHandsVisible?.() ?? true;
    const prevAutoCalib = prevActiveInput?.config?.pinchAutoCalibrateOnFirstHand;

    if (prevActiveInput?.config) {
      prevActiveInput.config.pinchAutoCalibrateOnFirstHand = false;
    }
    this._startLongTasks();

    const phases = [];
    let handPrecision = null;

    try {
      if (mode === 'xr') {
        const xrInput = this.getActiveInput?.();
        if (xrInput) {
          xrInput.onNativeSelectEvent = (type) => this._onNativeSelect(type);
        }

        const runXRPhase = async (
          id,
          label,
          shortLabel,
          durationMs,
          warmupMs,
          targetHz,
          setupFn
        ) => {
          if (this._cancelled) return;
          await setupFn?.();
          this._warmupMs = warmupMs;
          this._samples = this._emptySamples();
          this._phaseStartMs = performance.now();
          await this._waitWithProgress(durationMs, label);
          if (!this._cancelled) {
            phases.push({
              id,
              label,
              shortLabel,
              ...computePhaseMetrics(this._samples, targetHz)
            });
          }
          this._samples = null;
        };

        // 1. Sakin, eller gizli
        await runXRPhase(
          'xr_idle',
          '1. Sahne sakin (eller gizli)',
          'Sakin',
          this.timings.stdDurationMs,
          this.timings.stdWarmupMs,
          72,
          () => {
            this.labels?.clearAllXRLabels?.();
            this.explodeController.collapse();
            xrInput?.setHandsVisible?.(false);
          }
        );

        // 2. Patlamış + süzülme
        await runXRPhase(
          'xr_exploded',
          '2. Patlamış + süzülme',
          'Patlamış',
          this.timings.stdDurationMs,
          this.timings.stdWarmupMs,
          72,
          () => {
            this.labels?.clearAllXRLabels?.();
            this.explodeController.explode();
            xrInput?.setHandsVisible?.(false);
          }
        );

        // 3. Patlamış + tüm etiketler world-space
        await runXRPhase(
          'xr_labels',
          '3. Patlamış + tüm etiketler',
          'Etiketler',
          this.timings.stdDurationMs,
          this.timings.stdWarmupMs,
          72,
          () => {
            this.explodeController.explode();
            xrInput?.setHandsVisible?.(false);
            const entries = this.getActiveLabelEntries?.() || [];
            this.labels?.showAllXRLabels?.(entries, this.sceneCtx?.camera);
          }
        );

        // 4. Eller aktif
        await runXRPhase(
          'xr_hands',
          '4. İki el + eklem küreleri',
          'Eller',
          this.timings.stdDurationMs,
          this.timings.stdWarmupMs,
          72,
          () => {
            this.labels?.clearAllXRLabels?.();
            this.explodeController.explode();
            xrInput?.setHandsVisible?.(true);
          }
        );

        // 5. Foveation karşılaştırma: 0, 0.5, 1.0 (her biri 6 sn)
        for (const fov of [0, 0.5, 1.0]) {
          await runXRPhase(
            `xr_fov_${fov}`,
            `5. Foveation ${fov}`,
            `Fov ${fov}`,
            this.timings.fovDurationMs,
            this.timings.fovWarmupMs,
            72,
            () => {
              this.sceneCtx?.setFoveation?.(fov);
            }
          );
        }
        this.sceneCtx?.setFoveation?.(prevFoveation);

        // 6. Hedef kare hızı: 72 / 90 Hz
        const supported = session?.supportedFrameRates
          ? Array.from(session.supportedFrameRates)
          : [];
        for (const hz of [72, 90]) {
          if (this._cancelled) break;
          if (
            !session ||
            typeof session.updateTargetFrameRate !== 'function' ||
            !supported.includes(hz)
          ) {
            phases.push({
              id: `xr_hz_${hz}`,
              label: `6. Hedef ${hz} Hz`,
              shortLabel: `${hz} Hz`,
              frames: 0,
              skippedReason:
                supported.length === 0 ? 'supportedFrameRates yok' : `${hz} Hz desteklenmiyor`
            });
            continue;
          }
          await runXRPhase(
            `xr_hz_${hz}`,
            `6. Hedef ${hz} Hz`,
            `${hz} Hz`,
            this.timings.stdDurationMs,
            this.timings.stdWarmupMs,
            hz,
            async () => {
              try {
                await session.updateTargetFrameRate(hz);
              } catch {
                // runtime reddettiyse mevcut hızda ölç
              }
            }
          );
        }

        // 6.5 Ortam derinliği karşılaştırma: env a / b / c
        for (const variant of ['a', 'b', 'c']) {
          await runXRPhase(
            `xr_env_${variant}`,
            `Ortam varyantı (${variant})`,
            `Env ${variant.toUpperCase()}`,
            this.timings.fovDurationMs,
            this.timings.fovWarmupMs,
            72,
            () => {
              this.labels?.clearAllXRLabels?.();
              this.explodeController.explode();
              this.sceneCtx?.setEnvVariant?.(variant);
            }
          );
        }
        this.sceneCtx?.setEnvVariant?.(prevEnvVariant);

        // 7. El hassasiyet testi (15 sn: 7.5s tap + 7.5s tutma)
        if (!this._cancelled && xrInput) {
          this._precisionRecord = {
            targetPinches: 5,
            customTapCount: 0,
            nativeTapCount: 0,
            customHoldDrops: 0,
            nativeHoldDrops: 0,
            holdDistancesMeters: [],
            customLatenciesMs: [],
            nativeLatenciesMs: [],
            indexRayDirs: [],
            targetRayDirs: [],
            lastCueMs: performance.now(),
            lastNativeCueMs: performance.now()
          };
          this._precisionActive = true;
          this._lastCustomPinch = false;
          this._lastNativeSelect = false;
          const half = this.timings.precisionDurationMs * 0.5;

          this._precisionPhase = 'tap';
          await this._waitWithProgress(
            half,
            '7. El Testi (1/2): 5 kez pinch yap',
            (_e, rem) =>
              `Özel: ${this._precisionRecord.customTapCount}/5 · Yerel: ${this._precisionRecord.nativeTapCount}/5 · ${rem.toFixed(1)}s`
          );

          this._precisionPhase = 'hold';
          await this._waitWithProgress(
            half,
            "7. El Testi (2/2): Pinch'i 5 sn tut",
            (_e, rem) =>
              `Bırakma (Özel/Yerel): ${this._precisionRecord.customHoldDrops}/${this._precisionRecord.nativeHoldDrops} · ${rem.toFixed(1)}s`
          );

          this._precisionActive = false;
          handPrecision = analyzeHandPrecision(this._precisionRecord);
        }

        if (xrInput) xrInput.onNativeSelectEvent = null;
      } else {
        // MASAÜSTÜ FAZLARI
        const runDTPhase = async (id, label, shortLabel, setupFn) => {
          if (this._cancelled) return null;
          const setupOk = (await setupFn?.()) !== false;
          if (!setupOk) {
            phases.push({
              id,
              label,
              shortLabel,
              frames: 0,
              skippedReason: 'Kamera yok / izin verilmedi'
            });
            return false;
          }
          this._warmupMs = this.timings.stdWarmupMs;
          this._samples = this._emptySamples();
          this._phaseStartMs = performance.now();
          await this._waitWithProgress(this.timings.stdDurationMs, label);
          if (!this._cancelled) {
            phases.push({ id, label, shortLabel, ...computePhaseMetrics(this._samples, 60) });
          }
          this._samples = null;
          return true;
        };

        await runDTPhase('dt_idle', '1. Sahne sakin', 'Sakin', () => {
          this.switchToMouseMode?.();
          this.sceneCtx?.setBenchmarkQuality?.({
            postProcessing: true,
            gtao: true,
            bloom: true,
            pixelRatioCap: 2,
            shadowMapSize: 2048
          });
          this.explodeController.collapse();
        });

        await runDTPhase('dt_exploded', '2. Patlamış + süzülme', 'Patlamış', () => {
          this.explodeController.explode();
        });

        let camOk = false;
        await runDTPhase('dt_hand', '3. El takibi açık (PP açık)', 'El+PP', async () => {
          try {
            camOk = Boolean(await this.ensureHandMode?.());
            this.sceneCtx?.setBenchmarkQuality?.({
              postProcessing: true,
              gtao: true,
              bloom: true,
              pixelRatioCap: 2,
              shadowMapSize: 2048
            });
            return camOk;
          } catch {
            return false;
          }
        });

        await runDTPhase('dt_hand_nopp', '4. El takibi + PP kapalı', 'El PP Yok', () => {
          if (!camOk) return false;
          this.sceneCtx?.setBenchmarkQuality?.({
            postProcessing: false,
            gtao: false,
            bloom: false,
            pixelRatioCap: 2,
            shadowMapSize: 2048
          });
          return true;
        });

        await runDTPhase('dt_dpr_1', '5. pixelRatio 1.0', 'DPR 1.0', () => {
          this.sceneCtx?.setBenchmarkQuality?.({
            postProcessing: false,
            gtao: false,
            bloom: false,
            pixelRatio: 1.0,
            shadowMapSize: 2048
          });
        });

        await runDTPhase('dt_dpr_075', '6. pixelRatio 0.75', 'DPR 0.75', () => {
          this.sceneCtx?.setBenchmarkQuality?.({
            postProcessing: false,
            gtao: false,
            bloom: false,
            pixelRatio: 0.75,
            shadowMapSize: 2048
          });
        });

        // 7. Ortam derinliği karşılaştırma (sabit kaliteyle a/b/c kare süresi maliyeti)
        for (const variant of ['a', 'b', 'c']) {
          if (this._cancelled) break;
          this.switchToMouseMode?.();
          this.explodeController.explode();
          this.sceneCtx?.setBenchmarkQuality?.({
            postProcessing: true,
            gtao: true,
            bloom: true,
            pixelRatioCap: 2,
            shadowMapSize: 2048
          });
          this.sceneCtx?.setEnvVariant?.(variant);
          this._warmupMs = this.timings.fovWarmupMs;
          this._samples = this._emptySamples();
          this._phaseStartMs = performance.now();
          await this._waitWithProgress(
            this.timings.fovDurationMs,
            `7. Ortam varyantı (${variant})`
          );
          if (!this._cancelled) {
            phases.push({
              id: `dt_env_${variant}`,
              label: `7. Ortam varyantı (${variant})`,
              shortLabel: `Env ${variant.toUpperCase()}`,
              ...computePhaseMetrics(this._samples, 60)
            });
          }
          this._samples = null;
        }
        this.sceneCtx?.setEnvVariant?.(prevEnvVariant);
      }

      if (this._cancelled) return null;

      const history = loadBenchHistory();
      const report = {
        timestamp: new Date().toISOString(),
        mode,
        system: this._buildSystemInfo(mode, session),
        phases,
        handPrecision,
        evaluation: null
      };
      report.evaluation = evaluateBenchmarkReport(report, history);
      const reportCode = await encodeReportCode(report);
      saveBenchHistory(report);
      const updatedHistory = loadBenchHistory();
      report.historyCount = updatedHistory.length;

      this.lastReport = report;
      this.lastReportCode = reportCode;

      if (this.endpoint) {
        this._postReport(report, reportCode);
      }

      if (mode === 'xr') {
        this.vrBenchUI?.showResult(report, reportCode);
      } else if (this._hasDom) {
        this.showDesktopResults(report, reportCode, updatedHistory);
      }

      return { report, reportCode };
    } finally {
      this._stopLongTasks();
      this._precisionActive = false;
      this._samples = null;
      this.running = false;
      this.labels?.clearAllXRLabels?.();
      if (this._hasDom) this._bannerEl.hidden = true;
      if (mode === 'xr') this.vrBenchUI?.hideStatus();

      // Tüm ayarları eski haline döndür
      if (prevExploded) this.explodeController.explode();
      else this.explodeController.collapse();
      this.sceneCtx?.setFoveation?.(prevFoveation);
      this.sceneCtx?.setEnvVariant?.(prevEnvVariant);
      if (session && typeof session.updateTargetFrameRate === 'function' && prevFrameRate) {
        session.updateTargetFrameRate(prevFrameRate).catch(() => {});
      }
      this.sceneCtx?.setBenchmarkQuality?.(null);

      if (mode === 'xr') {
        const xrInput = this.getActiveInput?.();
        xrInput?.setHandsVisible?.(prevHandsVisible);
        if (xrInput) xrInput.onNativeSelectEvent = null;
      } else {
        if (prevInputMode === 'hand') {
          await this.ensureHandMode?.().catch(() => {});
        } else {
          this.switchToMouseMode?.();
        }
      }

      if (prevActiveInput?.config && typeof prevAutoCalib === 'boolean') {
        prevActiveInput.config.pinchAutoCalibrateOnFirstHand = prevAutoCalib;
      }
    }
  }

  async _postReport(report, reportCode) {
    try {
      await fetch(this.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reportCode, report })
      });
    } catch (err) {
      console.warn('[AutoBenchmark] VITE_BENCH_ENDPOINT POST başarısız:', err);
    }
  }

  showDesktopResults(
    report = this.lastReport,
    reportCode = this.lastReportCode,
    history = loadBenchHistory()
  ) {
    if (!this._hasDom || !report) return;
    const ev = report.evaluation || {};
    const rec = ev.recommended || {};
    this._verdictEl.innerHTML =
      `<div class="bench-verdict-main">${ev.verdict || '—'} · Baskın darboğaz: <b>${ev.dominantBottleneck || '—'}</b></div>` +
      `<div class="bench-verdict-rec">Önerilen ayar: foveation=${rec.foveation ?? '—'}, scale=${rec.scale ?? '—'}, hedef=${rec.targetHz ?? '—'} Hz — ${rec.reason || ''}</div>`;

    const phaseRows = (report.phases || [])
      .map((p) => {
        if (p.skippedReason) {
          return `<tr><td>${p.label}</td><td colspan="9" class="perf-skip">Atlandı: ${p.skippedReason}</td></tr>`;
        }
        return `<tr>
          <td>${p.label}</td>
          <td>${p.fpsAvg}</td>
          <td>${p.fpsLow1Pct}</td>
          <td>${p.avgMs}/${p.p50Ms}/${p.p95Ms}/${p.p99Ms}/${p.maxMs}</td>
          <td>${p.droppedFrames}/${p.jankCount}</td>
          <td>${p.jsAvgMs}</td>
          <td>${p.bottleneck}</td>
          <td>${p.calls}/${p.triangles}</td>
          <td>${p.longTasks}</td>
        </tr>`;
      })
      .join('');

    const sys = report.system || {};
    const envCostHtml = ev.envCost
      ? `<div class="bench-section"><h3>Ortam Derinliği Maliyeti (a/b/c)</h3>
          <p>env=a: ${ev.envCost.envAMs} ms · env=b: ${ev.envCost.envBMs} ms (Δ ${ev.envCost.bDeltaMs >= 0 ? '+' : ''}${ev.envCost.bDeltaMs} ms) · env=c: ${ev.envCost.envCMs} ms (Δ ${ev.envCost.cDeltaMs >= 0 ? '+' : ''}${ev.envCost.cDeltaMs} ms)</p>
        </div>`
      : '';
    const precisionHtml = report.handPrecision
      ? `<div class="bench-section"><h3>El Hassasiyet Testi (15 sn)</h3>
          <p>Özel (1.5/3 cm): ${report.handPrecision.custom.pinchCount}/5 (kaçırılan ${report.handPrecision.custom.missedCount}, bırakma ${report.handPrecision.custom.unintendedReleases}, titreme ${report.handPrecision.custom.holdJitterMm} mm, ort. aralık ${report.handPrecision.custom.pinchIntervalMs ?? report.handPrecision.custom.avgLatencyMs} ms)</p>
          <p>Yerel XR select: ${report.handPrecision.native.pinchCount}/5 (kaçırılan ${report.handPrecision.native.missedCount}, bırakma ${report.handPrecision.native.unintendedReleases}, ort. aralık ${report.handPrecision.native.pinchIntervalMs ?? report.handPrecision.native.avgLatencyMs} ms)</p>
          <p>Işın kararlılığı: indexTip=${report.handPrecision.rays.indexTipJitterDeg}° · targetRay=${report.handPrecision.rays.targetRayJitterDeg}° → <b>${report.handPrecision.rays.moreStableRay}</b></p>
        </div>`
      : '';

    const histRows = (history || [])
      .slice(-6)
      .reverse()
      .map(
        (h) => `<tr>
          <td>${(h.timestamp || '').slice(11, 19)}</td>
          <td>${h.mode}</td>
          <td>${h.framebufferScale ?? '—'}</td>
          <td>${h.verdict}</td>
          <td>${h.avgFps}</td>
          <td>${h.worstP95Ms} ms</td>
          <td>${h.dominantBottleneck}</td>
        </tr>`
      )
      .join('');

    this._bodyEl.innerHTML = `
      <div class="perf-meta">
        <div><b>GPU:</b> ${sys.gpuRenderer} · <b>DPR:</b> ${sys.devicePixelRatio} · <b>CPU:</b> ${sys.hardwareConcurrency ?? '—'} · <b>Ortam:</b> ?env=${sys.envVariant ?? 'b'}</div>
        <div><b>XR Scale:</b> ${sys.framebufferScale ?? '—'} · <b>Foveation:</b> ${sys.foveation ?? '—'} · <b>Hz:</b> ${sys.frameRate ?? '—'} (desteklenen: ${sys.supportedFrameRates ? sys.supportedFrameRates.join(', ') : '—'})</div>
      </div>
      <div class="perf-table-wrap">
        <table class="perf-table">
          <thead>
            <tr>
              <th>Faz</th><th>FPS</th><th>%1 Düşük</th><th>ort/p50/p95/p99/max (ms)</th>
              <th>Düş/Jank</th><th>JS ms</th><th>Ayrım</th><th>Draw/Tri</th><th>Long</th>
            </tr>
          </thead>
          <tbody>${phaseRows}</tbody>
        </table>
      </div>
      ${envCostHtml}
      ${precisionHtml}
      <div class="bench-share">
        <canvas id="bench-qr-canvas" width="160" height="160"></canvas>
        <div class="bench-code-box">
          <div class="bench-code-label">Sıkıştırılmış Rapor Kodu (${reportCode.length} karakter)</div>
          <textarea readonly rows="4">${reportCode}</textarea>
        </div>
      </div>
      ${
        histRows
          ? `<div class="bench-section"><h3>Geçmiş Oturumlar (Scale Karşılaştırma)</h3>
        <table class="perf-table"><thead><tr><th>Saat</th><th>Mod</th><th>Scale</th><th>Karne</th><th>Ort FPS</th><th>En Kötü p95</th><th>Darboğaz</th></tr></thead><tbody>${histRows}</tbody></table></div>`
          : ''
      }
    `;

    const qrCanvas = this._bodyEl.querySelector('#bench-qr-canvas');
    if (qrCanvas && reportCode) {
      try {
        const qr = generateQrMatrix(reportCode);
        const ctx = qrCanvas.getContext('2d');
        const cell = qrCanvas.width / qr.size;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, qrCanvas.width, qrCanvas.height);
        ctx.fillStyle = '#111111';
        for (let r = 0; r < qr.size; r++) {
          for (let c = 0; c < qr.size; c++) {
            if (qr.isDark(r, c)) {
              ctx.fillRect(c * cell, r * cell, Math.ceil(cell), Math.ceil(cell));
            }
          }
        }
      } catch {
        // QR sığmazsa metin kutusu yine mevcut
      }
    }

    this._modalEl.hidden = false;
  }

  async _copyText(text, btn, defaultLabel) {
    let ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text || '');
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) {
      const ta = document.createElement('textarea');
      ta.value = text || '';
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
    btn.textContent = ok ? '✓ Kopyalandı!' : 'Kopyalanamadı';
    setTimeout(() => {
      btn.textContent = defaultLabel;
    }, 1800);
  }

  _downloadJson() {
    if (!this.lastReport) return;
    const blob = new Blob([JSON.stringify(this.lastReport, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aloft-bench-${this.mode}-${Date.now()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  dispose() {
    this.cancel();
    this._stopLongTasks();
    this._bannerEl?.remove();
    this._modalEl?.remove();
  }
}
