/**
 * Aloft — Dersler Kontrolcüsü (Aloft Gerçekliği İçinde 15 dk Örnekleme Akışı)
 *
 * 3B render döngüsü sürekli çalışır.
 * - Soyut bloklarda (`sezgi`, `etkilesim_ariza`, `kontrol`) ESP32 gizlenir,
 *   kavramlar `LessonStage3D` ile stüdyoda gösterilir.
 * - `kisa_ornekleme` adımlarında yalnızca belirtilen parça veya mini grup
 *   `LessonSceneBridge.enterSample()` ile yumuşakça sahneye gelir.
 */

import './lessons.css';
import termsData from './terimler.json';
import { getLessonCatalog, loadLesson } from './lessonLoader.js';
import { LessonStage3D } from './stage3D.js';
import { LessonSceneBridge } from './sceneBridge.js';

export const LESSONS_PROGRESS_KEY = 'aloft.lessonsProgress.v1';

const BLOCK_ORDER = ['sezgi', 'etkilesim_ariza', 'kisa_ornekleme', 'kontrol'];
const BLOCK_LABELS = {
  sezgi: 'Sezgi',
  etkilesim_ariza: 'Etkileşim / Arıza',
  kisa_ornekleme: 'Örnekleme',
  kontrol: 'Kontrol'
};

function loadProgress() {
  try {
    const raw = localStorage.getItem(LESSONS_PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveProgress(progress) {
  try {
    localStorage.setItem(LESSONS_PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // localStorage kapalıysa sessizce devam et
  }
}

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export class LessonController {
  constructor({
    scene,
    rootGroup,
    partNodes,
    explodeController,
    sceneCtx,
    frameCurrentLevel,
    onRequestResize,
    onClose,
    widgetRegistry = null
  }) {
    this.sceneCtx = sceneCtx;
    this.frameCurrentLevel = frameCurrentLevel;
    this.onRequestResize = onRequestResize;
    this.onClose = onClose;
    this.widgetRegistry = widgetRegistry;

    this.stage3D = new LessonStage3D(scene);
    this.bridge = new LessonSceneBridge({
      scene,
      rootGroup,
      partNodes,
      explodeController,
      sceneCtx,
      frameCurrentLevel
    });

    this.catalog = getLessonCatalog();
    this.termsById = new Map();
    for (const t of termsData) this.termsById.set(t.id, t);

    this.progress = loadProgress();
    this.isOpen = false;
    this.activeLessonIdx = 0;
    this.activeLessonData = null;
    this.stepIdx = 0;
    this._sampleShowing = false;
    this._loadSeq = 0;
    this._activeWidgetCleanup = null;

    this._buildDom();
    this._publishLessonState();
  }

  setWidgetRegistry(registry) {
    this.widgetRegistry = registry;
    if (this.isOpen && this.activeLessonData) this._render();
  }

  _buildDom() {
    this.rootEl = document.createElement('section');
    this.rootEl.className = 'lessons-root';
    this.rootEl.hidden = true;
    this.rootEl.setAttribute('aria-label', 'Aloft Dersler');

    // Üst yüzer çubuk
    const topbar = document.createElement('div');
    topbar.className = 'lessons-topbar';

    const brand = document.createElement('div');
    brand.className = 'lessons-brand';
    const title = document.createElement('span');
    title.className = 'lessons-brand-title';
    title.textContent = 'Dersler';
    this.durationPillEl = document.createElement('span');
    this.durationPillEl.className = 'lessons-duration-pill';
    this.durationPillEl.textContent = '~15 dk';
    this.modePillEl = document.createElement('span');
    this.modePillEl.className = 'lessons-mode-pill';
    brand.append(title, this.durationPillEl, this.modePillEl);

    this.tabsEl = document.createElement('nav');
    this.tabsEl.className = 'lessons-tabs';

    const topActions = document.createElement('div');
    topActions.className = 'lessons-topbar-actions';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'lsn-btn';
    closeBtn.textContent = '← Keşfet · Sahneye dön';
    closeBtn.addEventListener('click', () => this.close());
    topActions.appendChild(closeBtn);
    topbar.append(brand, this.tabsEl, topActions);

    // 4 blokluk göstergesi
    this.stepperEl = document.createElement('div');
    this.stepperEl.className = 'lessons-stepper';
    this._stepChips = {};
    BLOCK_ORDER.forEach((bk, idx) => {
      if (idx > 0) {
        const sep = document.createElement('span');
        sep.textContent = '·';
        this.stepperEl.appendChild(sep);
      }
      const chip = document.createElement('span');
      chip.className = 'lsn-step-chip';
      chip.textContent = BLOCK_LABELS[bk];
      this._stepChips[bk] = chip;
      this.stepperEl.appendChild(chip);
    });

    // Sol yüzer panel
    const panel = document.createElement('div');
    panel.className = 'lessons-panel';

    this.progressTrackEl = document.createElement('div');
    this.progressTrackEl.className = 'lsn-progress-track';
    this.progressFillEl = document.createElement('div');
    this.progressFillEl.className = 'lsn-progress-fill';
    this.progressTrackEl.appendChild(this.progressFillEl);

    this.bodyEl = document.createElement('div');
    this.bodyEl.className = 'lessons-body';
    this.contentEl = document.createElement('div');
    this.contentEl.className = 'lessons-content';
    this.bodyEl.appendChild(this.contentEl);

    const footer = document.createElement('div');
    footer.className = 'lessons-footer';
    const leftGrp = document.createElement('div');
    leftGrp.className = 'lsn-footer-group';
    this.prevBtn = document.createElement('button');
    this.prevBtn.type = 'button';
    this.prevBtn.className = 'lsn-btn';
    this.prevBtn.textContent = 'Önceki';
    this.prevBtn.addEventListener('click', () => this._prevStep());
    leftGrp.appendChild(this.prevBtn);

    const rightGrp = document.createElement('div');
    rightGrp.className = 'lsn-footer-group';
    this.nextBtn = document.createElement('button');
    this.nextBtn.type = 'button';
    this.nextBtn.className = 'lsn-btn lsn-btn-primary';
    this.nextBtn.textContent = 'Sonraki';
    this.nextBtn.addEventListener('click', () => this._nextStep());
    rightGrp.appendChild(this.nextBtn);
    footer.append(leftGrp, rightGrp);

    panel.append(this.progressTrackEl, this.bodyEl, footer);

    // Sözlük balonu
    this.termPopEl = document.createElement('div');
    this.termPopEl.className = 'lsn-term-popover';
    this.termPopEl.hidden = true;
    const popHead = document.createElement('div');
    popHead.className = 'lsn-term-pop-head';
    this.termPopTitleEl = document.createElement('span');
    const popClose = document.createElement('button');
    popClose.type = 'button';
    popClose.className = 'lsn-term-pop-close';
    popClose.textContent = '×';
    popClose.addEventListener('click', () => {
      this.termPopEl.hidden = true;
    });
    popHead.append(this.termPopTitleEl, popClose);
    this.termPopBodyEl = document.createElement('div');
    this.termPopExampleEl = document.createElement('div');
    this.termPopExampleEl.className = 'lsn-term-pop-example';
    this.termPopEl.append(popHead, this.termPopBodyEl, this.termPopExampleEl);

    this.rootEl.append(topbar, this.stepperEl, panel);
    document.body.append(this.rootEl, this.termPopEl);

    this._onDocClick = (ev) => {
      if (this.termPopEl.hidden) return;
      if (!this.termPopEl.contains(ev.target) && !ev.target.classList?.contains('lsn-term')) {
        this.termPopEl.hidden = true;
      }
    };
    document.addEventListener('click', this._onDocClick);
  }

  _publishLessonState() {
    const lesson = this.activeLessonData;
    const step = lesson?.adimlar?.[this.stepIdx] || null;
    const sample = this.bridge.getSampleState();
    window.__aloftLessonState = {
      open: this.isOpen,
      lessonId: lesson?.id || this.catalog[this.activeLessonIdx]?.id || null,
      stepId: step?.id || null,
      blok: step?.blok || null,
      esp32Visible: sample.esp32Visible,
      stage3DActive: this.stage3D.isVisible(),
      sampleActive: sample.sampleActive,
      sampledPartIds: sample.sampledPartIds
    };
  }

  _markProgress() {
    const lesson = this.activeLessonData;
    if (!lesson) return;
    if (!this.progress[lesson.id]) {
      this.progress[lesson.id] = { maxStep: 0, bitti: false };
    }
    const p = this.progress[lesson.id];
    const total = lesson.adimlar?.length || 0;
    p.maxStep = Math.max(p.maxStep || 0, this.stepIdx + 1);
    if (this.stepIdx + 1 >= total && total > 0) p.bitti = true;
    saveProgress(this.progress);
  }

  async _selectLesson(idx, targetStepId = null) {
    const seq = ++this._loadSeq;
    const safeIdx = Math.max(0, Math.min(this.catalog.length - 1, idx));
    this.activeLessonIdx = safeIdx;
    const cat = this.catalog[safeIdx];
    if (!cat) return;

    this._renderTabs();
    this.contentEl.innerHTML = '<p class="lsn-prose">Ders yükleniyor...</p>';
    this.bridge.hideBoard();

    let data;
    try {
      data = await loadLesson(cat.id);
    } catch {
      if (seq !== this._loadSeq) return;
      this.contentEl.innerHTML = '<p class="lsn-prose">Ders içeriği yüklenemedi.</p>';
      return;
    }
    if (seq !== this._loadSeq || !this.isOpen) return;

    this.activeLessonData = data;
    let startIdx = 0;
    if (targetStepId && Array.isArray(data.adimlar)) {
      const found = data.adimlar.findIndex((s) => s.id === targetStepId);
      if (found >= 0) startIdx = found;
    }
    this.stepIdx = startIdx;
    this._sampleShowing = false;
    this._markProgress();
    this._applyStepScene();
    this._render();
  }

  async open({ lessonId = null, bridgeStepId = null, stepId = null } = {}) {
    let idx = this.activeLessonIdx;
    if (lessonId) {
      const found = this.catalog.findIndex((l) => l.id === lessonId);
      if (found >= 0) idx = found;
    }
    this.isOpen = true;
    this.rootEl.hidden = false;
    this.onRequestResize?.();
    await this._selectLesson(idx, stepId || bridgeStepId || null);
  }

  close() {
    if (!this.isOpen) return;
    this._loadSeq += 1;
    this.isOpen = false;
    this._cleanupWidget();
    this.termPopEl.hidden = true;
    this.rootEl.hidden = true;
    this.stage3D.setVisible(false);
    this.bridge.restoreFullBoard();
    this.frameCurrentLevel?.({ useDefaultAngle: true });
    this._publishLessonState();
    this.onRequestResize?.();
    this.onClose?.();
  }

  _applyStepScene() {
    const step = this.activeLessonData?.adimlar?.[this.stepIdx];
    if (!step) return;

    if (step.blok === 'kisa_ornekleme' && step.ornekleme) {
      this._sampleShowing = true;
      this.stage3D.setVisible(false);
      this.bridge.enterSample(step.ornekleme);
    } else {
      this._sampleShowing = false;
      this.bridge.hideBoard();
      const sCfg = step.stage3d || { kind: 'quizCalm' };
      this.stage3D.setScene(sCfg.kind, sCfg);
      this.stage3D.setVisible(true);
      const box = this.stage3D.getBoundingBox();
      this.sceneCtx.frameBoundingBox(box, { fillRatio: 0.48, useDefaultAngle: true });
    }
    this._publishLessonState();
  }

  _toggleSampleView() {
    const step = this.activeLessonData?.adimlar?.[this.stepIdx];
    if (!step || step.blok !== 'kisa_ornekleme' || !step.ornekleme) return;

    if (this._sampleShowing) {
      this._sampleShowing = false;
      this.bridge.exitSample();
      this.stage3D.setScene('quizCalm', {});
      this.stage3D.setVisible(true);
      this.sceneCtx.frameBoundingBox(this.stage3D.getBoundingBox(), {
        fillRatio: 0.48,
        useDefaultAngle: true
      });
    } else {
      this._sampleShowing = true;
      this.stage3D.setVisible(false);
      this.bridge.enterSample(step.ornekleme);
    }
    this._publishLessonState();
    this._render();
  }

  _prevStep() {
    if (!this.activeLessonData) return;
    if (this.stepIdx > 0) {
      this.stepIdx -= 1;
      this._applyStepScene();
      this._render();
    } else if (this.activeLessonIdx > 0) {
      this._selectLesson(this.activeLessonIdx - 1);
    }
  }

  _nextStep() {
    const steps = this.activeLessonData?.adimlar || [];
    if (this.stepIdx + 1 < steps.length) {
      this.stepIdx += 1;
      this._markProgress();
      this._applyStepScene();
      this._render();
    } else if (this.activeLessonIdx + 1 < this.catalog.length) {
      this._selectLesson(this.activeLessonIdx + 1);
    } else {
      this.close();
    }
  }

  _cleanupWidget() {
    if (typeof this._activeWidgetCleanup === 'function') {
      try {
        this._activeWidgetCleanup();
      } catch {
        // Sessiz temizlik
      }
    }
    this._activeWidgetCleanup = null;
  }

  _showTermPopover(termObj, anchorEl) {
    if (!termObj || !anchorEl) return;
    const showEn =
      termObj.en && !String(termObj.terim).toLowerCase().includes(String(termObj.en).toLowerCase());
    this.termPopTitleEl.textContent = showEn ? `${termObj.terim} (${termObj.en})` : termObj.terim;
    this.termPopBodyEl.textContent = termObj.kisa;
    this.termPopExampleEl.textContent = termObj.ornek ? `Örnek: ${termObj.ornek}` : '';
    this.termPopEl.hidden = false;

    const rect = anchorEl.getBoundingClientRect();
    const popW = 290;
    const left = Math.max(12, Math.min(window.innerWidth - popW - 12, rect.left));
    const top = Math.max(12, Math.min(window.innerHeight - 160, rect.bottom + 8));
    this.termPopEl.style.left = `${left}px`;
    this.termPopEl.style.top = `${top}px`;
  }

  _renderTextWithGlossary(text, allowedTermIds = []) {
    const p = document.createElement('p');
    p.className = 'lsn-prose';
    const terms = allowedTermIds
      .map((id) => this.termsById.get(id))
      .filter(Boolean)
      .sort((a, b) => b.terim.length - a.terim.length);

    if (terms.length === 0) {
      p.textContent = text;
      return p;
    }

    const usedIds = new Set();
    let remaining = String(text || '');
    while (remaining.length > 0) {
      let bestMatch = null;
      let bestTerm = null;
      for (const term of terms) {
        if (usedIds.has(term.id)) continue;
        const base = term.terim.replace(/\s*\([^)]*\)\s*/g, '').trim();
        const pattern =
          base && base !== term.terim
            ? `(?:${escapeRegExp(term.terim)}|${escapeRegExp(base)})`
            : escapeRegExp(term.terim);
        const re = new RegExp(`(^|[\\s.,;:(])(${pattern})`, 'i');
        const m = re.exec(remaining);
        if (m) {
          const matchStart = m.index + m[1].length;
          if (!bestMatch || matchStart < bestMatch.start) {
            bestMatch = { start: matchStart, len: m[2].length, matchedText: m[2] };
            bestTerm = term;
          }
        }
      }
      if (!bestMatch || !bestTerm) {
        p.append(document.createTextNode(remaining));
        break;
      }
      if (bestMatch.start > 0) {
        p.append(document.createTextNode(remaining.slice(0, bestMatch.start)));
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lsn-term';
      btn.textContent = bestMatch.matchedText;
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this._showTermPopover(bestTerm, btn);
      });
      p.appendChild(btn);
      usedIds.add(bestTerm.id);
      remaining = remaining.slice(bestMatch.start + bestMatch.len);
    }
    return p;
  }

  _renderTabs() {
    this.tabsEl.innerHTML = '';
    this.catalog.forEach((cat, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `lsn-tab${idx === this.activeLessonIdx ? ' is-active' : ''}`;
      const prog = this.progress[cat.id];
      const dot = document.createElement('span');
      dot.className = `lsn-tab-dot${prog?.bitti ? ' is-done' : ''}`;
      btn.append(dot, document.createTextNode(`Ders ${cat.no}`));
      btn.title = `${cat.baslik} (~${cat.sure_dk} dk)`;
      btn.addEventListener('click', () => this._selectLesson(idx));
      this.tabsEl.appendChild(btn);
    });
  }

  _render() {
    this._cleanupWidget();
    this.termPopEl.hidden = true;
    this._renderTabs();

    const lesson = this.activeLessonData;
    const steps = lesson?.adimlar || [];
    const step = steps[Math.min(this.stepIdx, Math.max(0, steps.length - 1))];
    if (!lesson || !step) return;

    this.durationPillEl.textContent = `~${lesson.sure_dk || 15} dk`;
    const isSampleStep = step.blok === 'kisa_ornekleme';
    this.modePillEl.textContent =
      isSampleStep && this._sampleShowing ? 'Stüdyo örnekleme' : 'Soyut 3B sahne';
    this.modePillEl.classList.toggle('is-sample', isSampleStep && this._sampleShowing);

    const activeBlockIdx = BLOCK_ORDER.indexOf(step.blok);
    BLOCK_ORDER.forEach((bk, idx) => {
      const chip = this._stepChips[bk];
      chip.classList.toggle('is-active', idx === activeBlockIdx);
      chip.classList.toggle('is-done', idx < activeBlockIdx);
    });

    const pct = steps.length > 0 ? ((this.stepIdx + 1) / steps.length) * 100 : 0;
    this.progressFillEl.style.width = `${pct}%`;

    this.contentEl.innerHTML = '';

    const meta = document.createElement('div');
    meta.className = 'lsn-step-meta';
    const counter = document.createElement('span');
    counter.textContent = `Ders ${lesson.no} · ${BLOCK_LABELS[step.blok] || ''} · ${this.stepIdx + 1}/${steps.length} (~${step.sure_dk || 1} dk)`;
    meta.appendChild(counter);
    if (step.temsili || step.ornekleme?.temsili) {
      const badge = document.createElement('span');
      badge.className = 'lsn-symbolic-badge';
      badge.textContent = 'Temsili / sembolik';
      meta.appendChild(badge);
    }

    const heading = document.createElement('h2');
    heading.className = 'lsn-title';
    heading.textContent = step.baslik;

    const prose = this._renderTextWithGlossary(step.metin, step.terimler || []);
    this.contentEl.append(meta, heading, prose);

    if (isSampleStep && step.ornekleme) {
      const bar = document.createElement('div');
      bar.className = 'lsn-sample-bar';
      const label = document.createElement('span');
      label.textContent = this._sampleShowing
        ? 'Örnek parça canlı 3B stüdyoda.'
        : 'Şu an soyut grafik gösteriliyor.';
      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'lsn-btn lsn-btn-sample';
      toggleBtn.textContent = this._sampleShowing ? 'Soyut grafiğe dön' : 'Örneği sahnede gör';
      toggleBtn.addEventListener('click', () => this._toggleSampleView());
      bar.append(label, toggleBtn);
      this.contentEl.appendChild(bar);
    }

    if (step.widget && this.widgetRegistry?.[step.widget.type]) {
      const slot = document.createElement('div');
      slot.className = 'lsn-widget-slot';
      this.contentEl.appendChild(slot);
      const cleanup = this.widgetRegistry[step.widget.type](slot, step.widget, {
        bridge: isSampleStep && this._sampleShowing ? this.bridge : null,
        onStageParams: (params) => this.stage3D.updateParams(params)
      });
      if (typeof cleanup === 'function') this._activeWidgetCleanup = cleanup;
    }

    this.prevBtn.disabled = this.activeLessonIdx === 0 && this.stepIdx === 0;
    if (this.stepIdx + 1 < steps.length) {
      this.nextBtn.textContent = 'Sonraki adım';
    } else if (this.activeLessonIdx + 1 < this.catalog.length) {
      this.nextBtn.textContent = `Ders ${this.catalog[this.activeLessonIdx + 1].no}'e geç`;
    } else {
      this.nextBtn.textContent = 'Sahneye dön';
    }
    this.bodyEl.scrollTop = 0;
  }

  update(dt) {
    if (!this.isOpen) return;
    this.stage3D.update(dt);
    this.bridge.update(dt);
  }

  dispose() {
    this._cleanupWidget();
    document.removeEventListener('click', this._onDocClick);
    this.stage3D.dispose();
    this.bridge.dispose();
    this.rootEl.remove();
    this.termPopEl.remove();
  }
}
