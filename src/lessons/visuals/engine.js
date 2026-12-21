/**
 * Aloft — Ders Görselleri Motoru (src/lessons/visuals/engine.js)
 *
 * Tek paylaşımlı requestAnimationFrame döngüsü, sekme gizliyken ve görünmezken
 * sıfır CPU, `prefers-reduced-motion` için adım adım statik kare desteği ve
 * kare süresi telemetrisi (`window.__aloftVisualPerf`).
 */

const STATIC_FRAMES = [0, 0.33, 0.66];

function detectReducedMotion() {
  try {
    return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

export class VisualLoop {
  constructor() {
    this._rafId = 0;
    this._lastTs = 0;
    this._activeTick = null;
    this._activeId = null;
    this._hidden = typeof document !== 'undefined' ? Boolean(document.hidden) : false;
    this._inView = true;
    this._reducedMotion = detectReducedMotion();
    this._frameCount = 0;
    this._avgFrameMs = 0;
    this._lastFrameMs = 0;
    this._elapsed = 0;

    this._onVisibility = () => {
      this._hidden = Boolean(document.hidden);
      this._syncState();
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this._onVisibility);
    }
    this._publishPerf('idle');
  }

  isReducedMotion() {
    return this._reducedMotion;
  }

  setInView(inView) {
    this._inView = Boolean(inView);
    this._syncState();
  }

  start(id, tickFn) {
    this._activeId = id || null;
    this._activeTick = typeof tickFn === 'function' ? tickFn : null;
    this._elapsed = 0;
    this._frameCount = 0;
    this._avgFrameMs = 0;
    this._lastFrameMs = 0;
    this._syncState();
  }

  renderStatic(timeSec) {
    if (!this._activeTick) return;
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    this._activeTick(timeSec, 0);
    const dtMs = typeof performance !== 'undefined' ? performance.now() - t0 : 0;
    this._lastFrameMs = Number(dtMs.toFixed(3));
    this._publishPerf(this._reducedMotion ? 'reduced_motion' : 'static');
  }

  stop() {
    if (this._rafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this._rafId);
    }
    this._rafId = 0;
    this._lastTs = 0;
    this._activeTick = null;
    this._activeId = null;
    this._publishPerf('stopped');
  }

  _syncState() {
    if (!this._activeTick) {
      this._cancelRaf();
      this._publishPerf('idle');
      return;
    }
    if (this._reducedMotion) {
      this._cancelRaf();
      this._publishPerf('reduced_motion');
      return;
    }
    if (this._hidden) {
      this._cancelRaf();
      this._publishPerf('tab_hidden');
      return;
    }
    if (!this._inView) {
      this._cancelRaf();
      this._publishPerf('offscreen');
      return;
    }
    if (!this._rafId && typeof requestAnimationFrame === 'function') {
      this._lastTs = 0;
      this._rafId = requestAnimationFrame((ts) => this._step(ts));
      this._publishPerf('running');
    }
  }

  _cancelRaf() {
    if (this._rafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this._rafId);
    }
    this._rafId = 0;
    this._lastTs = 0;
  }

  _step(ts) {
    this._rafId = 0;
    if (!this._activeTick || this._hidden || !this._inView || this._reducedMotion) {
      this._publishPerf(
        this._hidden ? 'tab_hidden' : !this._inView ? 'offscreen' : 'stopped'
      );
      return;
    }
    const rawDt = this._lastTs > 0 ? (ts - this._lastTs) / 1000 : 0.016;
    this._lastTs = ts;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this._elapsed += dt;

    const t0 = performance.now();
    this._activeTick(this._elapsed, dt);
    const frameMs = performance.now() - t0;

    this._frameCount += 1;
    this._lastFrameMs = Number(frameMs.toFixed(3));
    const alpha = this._frameCount < 10 ? 1 / this._frameCount : 0.12;
    this._avgFrameMs = Number(
      (this._avgFrameMs + (frameMs - this._avgFrameMs) * alpha).toFixed(3)
    );
    this._publishPerf('running');

    this._rafId = requestAnimationFrame((nextTs) => this._step(nextTs));
  }

  _publishPerf(reason) {
    if (typeof window === 'undefined') return;
    window.__aloftVisualPerf = {
      activeId: this._activeId,
      running: Boolean(this._rafId),
      pausedReason: this._rafId ? null : reason,
      frameCount: this._frameCount,
      lastFrameMs: this._lastFrameMs,
      avgFrameMs: this._avgFrameMs,
      reducedMotion: this._reducedMotion
    };
  }

  dispose() {
    this.stop();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this._onVisibility);
    }
  }
}

export class VisualStage {
  constructor() {
    this.loop = new VisualLoop();
    this._activeId = null;
    this._cleanup = null;
    this._staticIdx = 0;
    this._io = null;

    this.rootEl = document.createElement('section');
    this.rootEl.className = 'lessons-visual-stage';
    this.rootEl.hidden = true;
    this.rootEl.setAttribute('aria-label', 'Konu görseli ve animasyonu');

    this._cardEl = document.createElement('div');
    this._cardEl.className = 'lv-card';

    this._headEl = document.createElement('div');
    this._headEl.className = 'lv-head';

    this._titleWrapEl = document.createElement('div');
    this._titleWrapEl.className = 'lv-title-wrap';
    this._titleEl = document.createElement('h3');
    this._titleEl.className = 'lv-title';
    this._badgeEl = document.createElement('span');
    this._badgeEl.className = 'lv-badge';
    this._badgeEl.textContent = 'Temsili';
    this._badgeEl.hidden = true;
    this._titleWrapEl.append(this._titleEl, this._badgeEl);

    this._headRightEl = document.createElement('div');
    this._headRightEl.className = 'lv-head-right';
    this._frameBtn = document.createElement('button');
    this._frameBtn.type = 'button';
    this._frameBtn.className = 'lv-frame-btn';
    this._frameBtn.hidden = true;
    this._frameBtn.addEventListener('click', () => this._advanceStaticFrame());
    this._headRightEl.append(this._frameBtn);

    this._headEl.append(this._titleWrapEl, this._headRightEl);

    this._canvasEl = document.createElement('div');
    this._canvasEl.className = 'lv-canvas';

    this._controlsEl = document.createElement('div');
    this._controlsEl.className = 'lv-controls';

    this._captionEl = document.createElement('div');
    this._captionEl.className = 'lv-caption';

    this._cardEl.append(this._headEl, this._canvasEl, this._controlsEl, this._captionEl);
    this.rootEl.append(this._cardEl);

    if (typeof IntersectionObserver !== 'undefined') {
      this._io = new IntersectionObserver(
        (entries) => {
          const visible = entries.some((e) => e.isIntersecting);
          this.loop.setInView(visible);
        },
        { threshold: 0.05 }
      );
      this._io.observe(this.rootEl);
    }
  }

  _advanceStaticFrame() {
    this._staticIdx = (this._staticIdx + 1) % STATIC_FRAMES.length;
    this._updateFrameBtn();
    this.loop.renderStatic(STATIC_FRAMES[this._staticIdx]);
  }

  _updateFrameBtn() {
    this._frameBtn.textContent = `Kare ${this._staticIdx + 1}/${STATIC_FRAMES.length} · Sonraki kare`;
  }

  isActive() {
    return !this.rootEl.hidden && Boolean(this._activeId);
  }

  getActiveId() {
    return this.isActive() ? this._activeId : null;
  }

  mount(visualDef, spec, registry) {
    this._unmountInner();
    if (!visualDef || !visualDef.id) {
      this.hide();
      return false;
    }
    const factory = registry?.[visualDef.id];
    if (typeof factory !== 'function') {
      this.hide();
      return false;
    }

    this._activeId = visualDef.id;
    this._staticIdx = 0;
    this._titleEl.textContent = visualDef.baslik || spec?.cizilen || visualDef.id;
    this._badgeEl.hidden = visualDef.temsili === false;
    this._captionEl.textContent = spec?.senkron_cumle || '';
    this._captionEl.hidden = !spec?.senkron_cumle;

    this._canvasEl.innerHTML = '';
    this._controlsEl.innerHTML = '';

    this.rootEl.hidden = false;
    this.rootEl.dataset.visualId = visualDef.id;

    let instance;
    try {
      instance = factory({
        canvasEl: this._canvasEl,
        controlsEl: this._controlsEl,
        params: visualDef.params || {},
        spec: spec || {},
        reducedMotion: this.loop.isReducedMotion(),
        requestRedraw: () => {
          if (this.loop.isReducedMotion()) {
            this.loop.renderStatic(STATIC_FRAMES[this._staticIdx]);
          }
        }
      });
    } catch (err) {
      this._canvasEl.textContent = `Görsel yüklenemedi: ${visualDef.id}`;
      console.error('[Aloft Visual]', visualDef.id, err);
      return false;
    }

    this._controlsEl.hidden = this._controlsEl.childElementCount === 0;
    this._cleanup = typeof instance?.dispose === 'function' ? instance.dispose : null;

    if (this.loop.isReducedMotion()) {
      this._frameBtn.hidden = false;
      this._updateFrameBtn();
    } else {
      this._frameBtn.hidden = true;
    }

    if (typeof instance?.tick === 'function') {
      this.loop.start(visualDef.id, instance.tick);
      if (this.loop.isReducedMotion()) {
        this.loop.renderStatic(STATIC_FRAMES[0]);
      } else {
        // İlk kareyi senkron çiz
        instance.tick(0, 0);
      }
    } else {
      this.loop.start(visualDef.id, null);
    }

    return true;
  }

  hide() {
    this._unmountInner();
    this.rootEl.hidden = true;
    delete this.rootEl.dataset.visualId;
  }

  _unmountInner() {
    this.loop.stop();
    if (this._cleanup) {
      try {
        this._cleanup();
      } catch {
        // Sessiz temizlik
      }
      this._cleanup = null;
    }
    this._activeId = null;
    this._canvasEl.innerHTML = '';
    this._controlsEl.innerHTML = '';
  }

  dispose() {
    this.hide();
    this._io?.disconnect();
    this._io = null;
    this.loop.dispose();
    this.rootEl.remove();
  }
}
