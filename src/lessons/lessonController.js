/**
 * Aloft — Dersler Kontrolcüsü (İki Bölümlü Öğrenme Akışı)
 *
 * 1) Konu: 3B sahne gizli ve render döngüsü askıda.
 * 2) Kartta Bul: Ekran bölünür, 3B sahne uyanır, kamera ilgili parçaya odaklanır.
 */

import './lessons.css';
import lessonsData from './lessons.json';
import termsData from './terimler.json';
import { LessonSceneBridge } from './sceneBridge.js';

export const LESSONS_PROGRESS_KEY = 'aloft.lessonsProgress.v1';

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
  /**
   * @param {object} opts
   */
  constructor({
    scene,
    partNodes,
    explodeController,
    sceneCtx,
    frameCurrentLevel,
    setSceneSuspended,
    onRequestResize,
    onClose,
    widgetRegistry = null
  }) {
    this.bridge = new LessonSceneBridge({
      scene,
      partNodes,
      explodeController,
      sceneCtx,
      frameCurrentLevel
    });
    this.setSceneSuspended = setSceneSuspended;
    this.onRequestResize = onRequestResize;
    this.onClose = onClose;
    this.widgetRegistry = widgetRegistry;

    this.lessons = lessonsData.dersler || [];
    this.termsById = new Map();
    for (const t of termsData) this.termsById.set(t.id, t);

    this.progress = loadProgress();
    this.isOpen = false;
    this.activeLessonIdx = 0;
    this.mode = 'konu'; // 'konu' | 'kopru'
    this.stepIdx = 0;
    this._activeWidgetCleanup = null;

    this._buildDom();
  }

  setWidgetRegistry(registry) {
    this.widgetRegistry = registry;
    if (this.isOpen) this._render();
  }

  _buildDom() {
    this.rootEl = document.createElement('section');
    this.rootEl.className = 'lessons-root';
    this.rootEl.hidden = true;
    this.rootEl.setAttribute('aria-label', 'Aloft Dersler');

    const topbar = document.createElement('div');
    topbar.className = 'lessons-topbar';

    const brand = document.createElement('div');
    brand.className = 'lessons-brand';
    const title = document.createElement('span');
    title.className = 'lessons-brand-title';
    title.textContent = 'Dersler';
    this.modePillEl = document.createElement('span');
    this.modePillEl.className = 'lessons-mode-pill';
    brand.append(title, this.modePillEl);

    const topActions = document.createElement('div');
    topActions.className = 'lessons-topbar-actions';
    this.toggleModeBtn = document.createElement('button');
    this.toggleModeBtn.type = 'button';
    this.toggleModeBtn.className = 'lsn-btn lsn-btn-bridge';
    this.toggleModeBtn.addEventListener('click', () => {
      if (this.mode === 'konu') this.enterBridge(0);
      else this.enterTopic(0);
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'lsn-btn';
    closeBtn.textContent = 'Sahneye dön';
    closeBtn.addEventListener('click', () => this.close());
    topActions.append(this.toggleModeBtn, closeBtn);
    topbar.append(brand, topActions);

    this.tabsEl = document.createElement('nav');
    this.tabsEl.className = 'lessons-tabs';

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
    this.prevBtn.textContent = 'Önceki adım';
    this.prevBtn.addEventListener('click', () => this._prevStep());
    leftGrp.appendChild(this.prevBtn);

    const rightGrp = document.createElement('div');
    rightGrp.className = 'lsn-footer-group';
    this.nextBtn = document.createElement('button');
    this.nextBtn.type = 'button';
    this.nextBtn.className = 'lsn-btn lsn-btn-primary';
    this.nextBtn.textContent = 'Sonraki adım';
    this.nextBtn.addEventListener('click', () => this._nextStep());
    rightGrp.appendChild(this.nextBtn);
    footer.append(leftGrp, rightGrp);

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

    this.rootEl.append(topbar, this.tabsEl, this.progressTrackEl, this.bodyEl, footer);
    document.body.append(this.rootEl, this.termPopEl);

    this._onDocClick = (ev) => {
      if (this.termPopEl.hidden) return;
      if (!this.termPopEl.contains(ev.target) && !ev.target.classList?.contains('lsn-term')) {
        this.termPopEl.hidden = true;
      }
    };
    document.addEventListener('click', this._onDocClick);
  }

  _getCurrentLesson() {
    return this.lessons[this.activeLessonIdx] || this.lessons[0];
  }

  _getStepsForMode(lesson = this._getCurrentLesson(), mode = this.mode) {
    if (!lesson) return [];
    return mode === 'kopru' ? lesson.karta_bagla_adimlari || [] : lesson.konu_adimlari || [];
  }

  _markProgress() {
    const lesson = this._getCurrentLesson();
    if (!lesson) return;
    if (!this.progress[lesson.id]) {
      this.progress[lesson.id] = { konuMax: 0, kopruMax: 0, konuBitti: false, kopruBitti: false };
    }
    const p = this.progress[lesson.id];
    const steps = this._getStepsForMode(lesson, this.mode);
    if (this.mode === 'konu') {
      p.konuMax = Math.max(p.konuMax || 0, this.stepIdx + 1);
      if (this.stepIdx + 1 >= steps.length) p.konuBitti = true;
    } else {
      p.kopruMax = Math.max(p.kopruMax || 0, this.stepIdx + 1);
      if (this.stepIdx + 1 >= steps.length) p.kopruBitti = true;
    }
    saveProgress(this.progress);
  }

  open({ lessonId = null, mode = 'konu', bridgeStepId = null } = {}) {
    if (lessonId) {
      const idx = this.lessons.findIndex((l) => l.id === lessonId);
      if (idx >= 0) this.activeLessonIdx = idx;
    }
    this.isOpen = true;
    this.rootEl.hidden = false;

    if (mode === 'kopru') {
      const lesson = this._getCurrentLesson();
      let targetStep = 0;
      if (bridgeStepId && Array.isArray(lesson.karta_bagla_adimlari)) {
        const found = lesson.karta_bagla_adimlari.findIndex((s) => s.id === bridgeStepId);
        if (found >= 0) targetStep = found;
      }
      this.enterBridge(targetStep);
    } else {
      this.enterTopic(0);
    }
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this._cleanupWidget();
    this.termPopEl.hidden = true;
    this.rootEl.hidden = true;
    this.rootEl.classList.remove('is-bridge');
    this.bridge.clearPath();
    this.bridge.highlight(null);
    this.setSceneSuspended?.(false);
    this.onRequestResize?.();
    this.onClose?.();
  }

  enterTopic(stepIdx = 0) {
    this.mode = 'konu';
    this.stepIdx = Math.max(0, stepIdx);
    this.rootEl.classList.remove('is-bridge');
    this.bridge.clearPath();
    this.bridge.highlight(null);
    this.setSceneSuspended?.(true);
    this._markProgress();
    this._render();
  }

  enterBridge(stepIdx = 0) {
    this.mode = 'kopru';
    this.stepIdx = Math.max(0, stepIdx);
    this.rootEl.classList.add('is-bridge');
    this.setSceneSuspended?.(false);
    this.onRequestResize?.();
    this._markProgress();
    this._render();
  }

  _prevStep() {
    if (this.stepIdx > 0) {
      this.stepIdx -= 1;
      this._render();
    } else if (this.mode === 'kopru') {
      const lesson = this._getCurrentLesson();
      const kSteps = lesson.konu_adimlari || [];
      this.enterTopic(Math.max(0, kSteps.length - 1));
    }
  }

  _nextStep() {
    const lesson = this._getCurrentLesson();
    const steps = this._getStepsForMode(lesson, this.mode);
    if (this.stepIdx + 1 < steps.length) {
      this.stepIdx += 1;
      this._markProgress();
      this._render();
    } else if (this.mode === 'konu') {
      this.enterBridge(0);
    } else if (this.activeLessonIdx + 1 < this.lessons.length) {
      this.activeLessonIdx += 1;
      this.enterTopic(0);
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
    this.termPopTitleEl.textContent = termObj.terim;
    this.termPopBodyEl.textContent = termObj.kisa;
    this.termPopExampleEl.textContent = termObj.ornek ? `Örnek: ${termObj.ornek}` : '';
    this.termPopEl.hidden = false;

    const rect = anchorEl.getBoundingClientRect();
    const popW = 300;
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
        const re = new RegExp(`(^|[\\s.,;:(])(${escapeRegExp(term.terim)})`, 'i');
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
    this.lessons.forEach((lesson, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `lsn-tab${idx === this.activeLessonIdx ? ' is-active' : ''}`;
      const prog = this.progress[lesson.id];
      const dot = document.createElement('span');
      dot.className = `lsn-tab-dot${prog?.konuBitti && prog?.kopruBitti ? ' is-done' : ''}`;
      btn.append(dot, document.createTextNode(`Ders ${lesson.no}: ${lesson.baslik}`));
      btn.addEventListener('click', () => {
        this.activeLessonIdx = idx;
        this.enterTopic(0);
      });
      this.tabsEl.appendChild(btn);
    });
  }

  _render() {
    this._cleanupWidget();
    this.termPopEl.hidden = true;
    this._renderTabs();

    const lesson = this._getCurrentLesson();
    const steps = this._getStepsForMode(lesson, this.mode);
    const step = steps[Math.min(this.stepIdx, Math.max(0, steps.length - 1))];
    if (!step) return;

    this.modePillEl.textContent = this.mode === 'konu' ? 'Konu (3B kapalı)' : 'Kartta bul (3B açık)';
    this.toggleModeBtn.textContent = this.mode === 'konu' ? 'Kartta göster' : 'Konuya dön';

    const pct = steps.length > 0 ? ((this.stepIdx + 1) / steps.length) * 100 : 0;
    this.progressFillEl.style.width = `${pct}%`;

    this.contentEl.innerHTML = '';

    const meta = document.createElement('div');
    meta.className = 'lsn-step-meta';
    const counter = document.createElement('span');
    counter.textContent = `Ders ${lesson.no} · ${this.mode === 'konu' ? 'Konu' : 'Kartta bul'} ${this.stepIdx + 1} / ${steps.length}`;
    meta.appendChild(counter);
    if (step.temsili) {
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

    if (step.widget && this.widgetRegistry?.[step.widget.type]) {
      const slot = document.createElement('div');
      slot.className = 'lsn-widget-slot';
      this.contentEl.appendChild(slot);
      const cleanup = this.widgetRegistry[step.widget.type](slot, step.widget, {
        bridge: this.mode === 'kopru' ? this.bridge : null
      });
      if (typeof cleanup === 'function') this._activeWidgetCleanup = cleanup;
    }

    if (this.mode === 'kopru' && Array.isArray(step.komutlar)) {
      this.bridge.runCommands(step.komutlar);
    }

    this.prevBtn.disabled = this.mode === 'konu' && this.stepIdx === 0;
    if (this.stepIdx + 1 < steps.length) {
      this.nextBtn.textContent = 'Sonraki adım';
    } else if (this.mode === 'konu') {
      this.nextBtn.textContent = 'Kartta göster';
    } else if (this.activeLessonIdx + 1 < this.lessons.length) {
      this.nextBtn.textContent = `Ders ${this.lessons[this.activeLessonIdx + 1].no}'e geç`;
    } else {
      this.nextBtn.textContent = 'Sahneye dön';
    }
    this.bodyEl.scrollTop = 0;
  }

  update(dt) {
    if (this.isOpen && this.mode === 'kopru') {
      this.bridge.update(dt);
    }
  }

  dispose() {
    this._cleanupWidget();
    document.removeEventListener('click', this._onDocClick);
    this.bridge.dispose();
    this.rootEl.remove();
    this.termPopEl.remove();
  }
}
