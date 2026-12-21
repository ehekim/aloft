/**
 * Aloft — İki Yollu Dersler Kontrolcüsü (Aloft Gerçekliği İçinde)
 *
 * Üç görünüm sunar:
 * - `hub`: İki büyük yol kartı ("Temel Elektrik" ve "Elektronik")
 * - `track`: Seçilen yolun aktif dersleri ve (varsa) tıklanamayan "Yakında" modülleri
 * - `lesson`: Aloft Gerçekliği içinde 4 bloklu / esnek bloklu ders oynatıcısı
 *
 * 3B render döngüsü sürekli çalışır. Soyut adımlarda ESP32 gizlenir, yalnızca
 * `kisa_ornekleme` adımlarında ilgili parça `LessonSceneBridge.enterSample()` ile gelir.
 */

import './lessons.css';
import termsData from './terimler.json';
import {
  getTracks,
  getTrackById,
  getTrackLessons,
  findLessonMeta,
  loadLessonWithTrack
} from './lessonLoader.js';
import {
  LESSONS_PROGRESS_KEY,
  loadProgress,
  saveProgress,
  getLessonProgress,
  markLessonStep
} from './progressStore.js';
import { LessonStage3D } from './stage3D.js';
import { LessonSceneBridge } from './sceneBridge.js';
import { VisualStage } from './visuals/engine.js';
import { createStepStore } from './stepStateStore.js';

export { LESSONS_PROGRESS_KEY };

const KEEP_LEFT_INTERACTIVE = new Set(['miniQuiz', 'calcPractice', 'wiringDiagram']);

const BLOCK_ORDER = ['sezgi', 'etkilesim_ariza', 'kisa_ornekleme', 'baglanti_semasi', 'kontrol'];
const BLOCK_LABELS = {
  sezgi: 'Sezgi',
  etkilesim_ariza: 'Etkileşim / Arıza',
  kisa_ornekleme: 'Örnekleme',
  baglanti_semasi: 'ESP32 bağlantısı',
  kontrol: 'Kontrol'
};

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
    onOpenDevice
  }) {
    this.sceneCtx = sceneCtx;
    this.frameCurrentLevel = frameCurrentLevel;
    this.onRequestResize = onRequestResize;
    this.onClose = onClose;
    this.onOpenDevice = onOpenDevice || null;

    this.stage3D = new LessonStage3D(scene);
    this.visualStage = new VisualStage();
    this.bridge = new LessonSceneBridge({
      scene,
      rootGroup,
      partNodes,
      explodeController,
      sceneCtx,
      frameCurrentLevel
    });

    this.tracks = getTracks();
    this.termsById = new Map();
    for (const t of termsData) this.termsById.set(t.id, t);

    this.progress = loadProgress();
    this.isOpen = false;
    this.view = 'hub'; // 'hub' | 'track' | 'lesson'
    this.activeTrackId = null;
    this.activeLessonMeta = null;
    this.activeLessonData = null;
    this.activeWidgets = null;
    this.activeVisuals = null;
    this.stepIdx = 0;
    this._sampleShowing = false;
    this._loadSeq = 0;
    this._activeWidgetCleanup = null;
    this._activeStepStore = null;
    this._activeStoreUnsub = null;
    this._syncedSummaryEl = null;
    this._prevDocumentTitle = typeof document !== 'undefined' ? document.title : 'Aloft';

    this._buildDom();
    this._publishLessonState();
  }

  setSceneTarget(target) {
    this.bridge?.setSceneTarget?.(target);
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
    this.backNavBtn = document.createElement('button');
    this.backNavBtn.type = 'button';
    this.backNavBtn.className = 'lsn-btn lsn-btn-nav';
    this.backNavBtn.hidden = true;
    this.backNavBtn.addEventListener('click', () => this._handleBackNav());

    const title = document.createElement('span');
    title.className = 'lessons-brand-title';
    title.textContent = 'Dersler';
    this.durationPillEl = document.createElement('span');
    this.durationPillEl.className = 'lessons-duration-pill';
    this.durationPillEl.textContent = '2 yol';
    this.modePillEl = document.createElement('span');
    this.modePillEl.className = 'lessons-mode-pill';
    this.modePillEl.textContent = 'Soyut 3B sahne';
    brand.append(this.backNavBtn, title, this.durationPillEl, this.modePillEl);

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

    // Blok adım göstergesi (sadece ders görünümünde)
    this.stepperEl = document.createElement('div');
    this.stepperEl.className = 'lessons-stepper';
    this.stepperEl.hidden = true;
    this._stepChips = {};

    // Sol yüzer ders paneli (sadece ders görünümünde)
    this.lessonPanelEl = document.createElement('div');
    this.lessonPanelEl.className = 'lessons-panel';
    this.lessonPanelEl.hidden = true;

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

    this.lessonPanelEl.append(this.progressTrackEl, this.bodyEl, footer);

    // Hub / Yol görünümü için geniş yüzer katman
    this.overviewEl = document.createElement('div');
    this.overviewEl.className = 'lessons-overview';
    this.overviewEl.hidden = true;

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
    popClose.setAttribute('aria-label', 'Kapat');
    popClose.addEventListener('click', () => {
      this.termPopEl.hidden = true;
    });
    popHead.append(this.termPopTitleEl, popClose);
    this.termPopBodyEl = document.createElement('div');
    this.termPopExampleEl = document.createElement('div');
    this.termPopExampleEl.className = 'lsn-term-pop-example';
    this.termPopDeeperEl = document.createElement('details');
    this.termPopDeeperEl.className = 'lsn-deeper';
    const popDeeperSum = document.createElement('summary');
    popDeeperSum.textContent = 'Daha derin';
    this.termPopDeeperBodyEl = document.createElement('p');
    this.termPopDeeperEl.append(popDeeperSum, this.termPopDeeperBodyEl);
    this.termPopEl.append(popHead, this.termPopBodyEl, this.termPopExampleEl, this.termPopDeeperEl);

    this.rootEl.append(topbar, this.stepperEl, this.lessonPanelEl, this.visualStage.rootEl, this.overviewEl);
    document.body.append(this.rootEl, this.termPopEl);

    this._onDocClick = (ev) => {
      if (this.termPopEl.hidden) return;
      if (!this.termPopEl.contains(ev.target) && !ev.target.classList?.contains('lsn-term')) {
        this.termPopEl.hidden = true;
      }
    };
    document.addEventListener('click', this._onDocClick);
  }

  _handleBackNav() {
    if (this.view === 'lesson') {
      this._showTrack(this.activeTrackId || this.activeLessonMeta?.track?.id || null);
    } else if (this.view === 'track') {
      this._showHub();
    }
  }

  _setTitle(text) {
    if (typeof document !== 'undefined') {
      document.title = text || 'Aloft';
    }
  }

  _publishStepState(summary = '') {
    const lesson = this.activeLessonData;
    const step = this.view === 'lesson' ? lesson?.adimlar?.[this.stepIdx] || null : null;
    const leftInteractiveControls = this.contentEl
      ? this.contentEl.querySelectorAll('input[type="range"], input[type="checkbox"]').length
      : 0;
    const visualControls = this.visualStage.rootEl
      ? this.visualStage.rootEl.querySelectorAll('[data-visual-control]').length
      : 0;
    window.__aloftStepState = {
      stepId: step?.id || null,
      visualId: this.visualStage.getActiveId(),
      mode: this.visualStage.getActiveMode?.() || 'svg',
      state: this._activeStepStore ? this._activeStepStore.get() : null,
      summary: summary || this.visualStage.getSummary?.() || '',
      leftInteractiveControls,
      visualControls,
      keptLeftWidget: step?.widget?.type && KEEP_LEFT_INTERACTIVE.has(step.widget.type)
        ? step.widget.type
        : null
    };
  }

  _publishLessonState() {
    const lesson = this.activeLessonData;
    const step = this.view === 'lesson' ? lesson?.adimlar?.[this.stepIdx] || null : null;
    const sample = this.bridge.getSampleState();
    window.__aloftLessonState = {
      open: this.isOpen,
      view: this.view,
      trackId: this.activeTrackId,
      lessonId: this.view === 'lesson' ? lesson?.id || this.activeLessonMeta?.lesson?.id || null : null,
      stepId: step?.id || null,
      blok: step?.blok || null,
      esp32Visible: sample.esp32Visible,
      stage3DActive: this.stage3D.isVisible() || this.visualStage.isActive(),
      visualActive: this.visualStage.isActive(),
      visualId: this.visualStage.getActiveId(),
      visualMode: this.visualStage.getActiveMode?.() || null,
      sampleActive: sample.sampleActive,
      sampledPartIds: sample.sampledPartIds
    };
    this._publishStepState();
  }

  _showCalmStage() {
    this._cleanupWidget();
    this.termPopEl.hidden = true;
    this._sampleShowing = false;
    this.bridge.hideBoard();
    this.stage3D.setScene(null);
    this.stage3D.setVisible(false);
    this.visualStage.hide();
  }

  _markProgress() {
    const lesson = this.activeLessonData;
    if (!lesson) return;
    const total = lesson.adimlar?.length || 0;
    markLessonStep(this.progress, lesson.id, this.stepIdx, total);
    if (this.activeTrackId) this.progress.lastTrackId = this.activeTrackId;
    saveProgress(this.progress);
  }

  _showHub() {
    this._loadSeq += 1;
    this.view = 'hub';
    this.activeTrackId = null;
    this.activeLessonMeta = null;
    this.activeLessonData = null;
    this.activeWidgets = null;
    this.activeVisuals = null;

    this.backNavBtn.hidden = true;
    this.stepperEl.hidden = true;
    this.lessonPanelEl.hidden = true;
    this.overviewEl.hidden = false;
    this.tabsEl.innerHTML = '';
    this.durationPillEl.textContent = `${this.tracks.length} öğrenme yolu`;
    this.modePillEl.textContent = 'Yol seçimi';
    this.modePillEl.classList.remove('is-sample');
    this._setTitle('Aloft · Dersler');

    this._showCalmStage();
    this._renderHub();
    this._publishLessonState();
  }

  _showTrack(trackId) {
    const track = getTrackById(trackId) || this.tracks[0];
    if (!track) {
      this._showHub();
      return;
    }
    this._loadSeq += 1;
    this.view = 'track';
    this.activeTrackId = track.id;
    this.activeLessonMeta = null;
    this.activeLessonData = null;
    this.activeWidgets = null;
    this.activeVisuals = null;
    this.progress.lastTrackId = track.id;
    saveProgress(this.progress);

    this.backNavBtn.hidden = false;
    this.backNavBtn.textContent = '← Tüm yollar';
    this.stepperEl.hidden = true;
    this.lessonPanelEl.hidden = true;
    this.overviewEl.hidden = false;
    this.tabsEl.innerHTML = '';

    const activeLessons = getTrackLessons(track.id);
    const doneCount = activeLessons.filter((l) => getLessonProgress(this.progress, l.id).bitti).length;
    this.durationPillEl.textContent = `${doneCount}/${activeLessons.length} tamamlandı`;
    this.modePillEl.textContent = track.baslik;
    this.modePillEl.classList.remove('is-sample');
    this._setTitle(`Aloft · ${track.baslik}`);

    this._showCalmStage();
    this._renderTrack(track);
    this._publishLessonState();
  }

  _renderHub() {
    this.overviewEl.innerHTML = '';
    const inner = document.createElement('div');
    inner.className = 'lsn-overview-inner';

    const header = document.createElement('header');
    header.className = 'lsn-overview-header';
    const h = document.createElement('h2');
    h.className = 'lsn-overview-title';
    h.textContent = 'Öğrenme yolunu seç';
    const p = document.createElement('p');
    p.className = 'lsn-overview-sub';
    p.textContent =
      'Önce Temel Elektrik ile sağlam bir zemin kurabilir veya doğrudan Elektronik yolundaki aktif ESP32 inceleme serisine geçebilirsin. Zorunlu kilit yoktur.';
    header.append(h, p);

    const grid = document.createElement('div');
    grid.className = 'lsn-track-grid';

    for (const track of this.tracks) {
      const lessons = getTrackLessons(track.id);
      const done = lessons.filter((l) => getLessonProgress(this.progress, l.id).bitti).length;
      const upcomingCount = (track.moduller || []).filter((m) => m.durum === 'yakinda').length;
      const totalMin = lessons.reduce((acc, l) => acc + (Number(l.sure_dk) || 15), 0);

      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'lsn-track-card';
      card.dataset.trackId = track.id;

      const top = document.createElement('div');
      top.className = 'lsn-track-card-top';
      const orderTag = document.createElement('span');
      orderTag.className = 'lsn-pill';
      orderTag.textContent = `Önerilen sıra ${track.onerilen_sira}`;
      const progTag = document.createElement('span');
      progTag.className = `lsn-pill${lessons.length > 0 && done === lessons.length ? ' is-done' : ''}`;
      progTag.textContent =
        lessons.length > 0 ? `${done}/${lessons.length} tamamlandı` : 'Hazırlanıyor';
      top.append(orderTag, progTag);

      const title = document.createElement('h3');
      title.className = 'lsn-track-card-title';
      title.textContent = track.baslik;

      const sub = document.createElement('p');
      sub.className = 'lsn-track-card-sub';
      sub.textContent = track.alt_baslik;

      const desc = document.createElement('p');
      desc.className = 'lsn-track-card-desc';
      desc.textContent = track.ozet;

      const foot = document.createElement('div');
      foot.className = 'lsn-track-card-foot';
      const meta = document.createElement('span');
      meta.className = 'lsn-track-card-meta';
      const parts = [`${lessons.length} aktif ders`, `~${totalMin} dk`];
      if (upcomingCount > 0) parts.push(`${upcomingCount} yakında`);
      meta.textContent = parts.join(' · ');

      const cta = document.createElement('span');
      cta.className = 'lsn-track-card-cta';
      cta.textContent = 'Yola gir →';
      foot.append(meta, cta);

      card.append(top, title, sub, desc, foot);
      card.addEventListener('click', () => this._showTrack(track.id));
      grid.appendChild(card);
    }

    inner.append(header, grid);
    this.overviewEl.appendChild(inner);
  }

  _buildLessonCard(lesson) {
    const prog = getLessonProgress(this.progress, lesson.id);
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `lsn-lesson-card${prog.bitti ? ' is-done' : ''}`;
    card.dataset.lessonId = lesson.id;

    const top = document.createElement('div');
    top.className = 'lsn-lesson-card-top';
    const code = document.createElement('span');
    code.className = 'lsn-lesson-code';
    code.textContent = lesson.kod || lesson.id.toUpperCase();

    const badges = document.createElement('div');
    badges.className = 'lsn-lesson-badges';
    const dur = document.createElement('span');
    dur.className = 'lsn-pill';
    dur.textContent = `~${lesson.sure_dk || 15} dk`;
    badges.appendChild(dur);
    if (prog.bitti) {
      const doneBadge = document.createElement('span');
      doneBadge.className = 'lsn-pill is-done';
      doneBadge.textContent = 'Tamamlandı';
      badges.appendChild(doneBadge);
    }
    top.append(code, badges);

    const title = document.createElement('h4');
    title.className = 'lsn-lesson-card-title';
    title.textContent = lesson.baslik;

    const desc = document.createElement('p');
    desc.className = 'lsn-lesson-card-desc';
    desc.textContent = lesson.ozet || lesson.alt_baslik || '';

    card.append(top, title, desc);

    const notes = [];
    if (lesson.onkosul) notes.push(`Önerilen önkoşul: ${lesson.onkosul}`);
    if (lesson.eslestirmeNotu) notes.push(lesson.eslestirmeNotu);
    if (notes.length > 0) {
      const meta = document.createElement('div');
      meta.className = 'lsn-lesson-card-meta';
      meta.textContent = notes.join(' · ');
      card.appendChild(meta);
    }

    card.addEventListener('click', () => this._selectLesson(lesson.id));
    return card;
  }

  _buildUpcomingCard(mod) {
    const card = document.createElement('div');
    card.className = 'lsn-module-card is-upcoming';
    card.setAttribute('aria-disabled', 'true');
    card.dataset.moduleId = mod.id;

    const top = document.createElement('div');
    top.className = 'lsn-lesson-card-top';
    const label = document.createElement('span');
    label.className = 'lsn-pill';
    label.textContent = mod.grup === 'ileride' ? 'İleride' : 'Yakında';
    top.appendChild(label);

    const title = document.createElement('h4');
    title.className = 'lsn-lesson-card-title';
    title.textContent = mod.baslik;

    const desc = document.createElement('p');
    desc.className = 'lsn-lesson-card-desc';
    desc.textContent = mod.alt_baslik || '';

    card.append(top, title, desc);
    if (mod.onkosul) {
      const meta = document.createElement('div');
      meta.className = 'lsn-lesson-card-meta';
      meta.textContent = `Önerilen önkoşul: ${mod.onkosul}`;
      card.appendChild(meta);
    }
    return card;
  }

  _renderTrack(track) {
    this.overviewEl.innerHTML = '';
    const inner = document.createElement('div');
    inner.className = 'lsn-overview-inner';

    const header = document.createElement('header');
    header.className = 'lsn-overview-header';
    const h = document.createElement('h2');
    h.className = 'lsn-overview-title';
    h.textContent = track.baslik;
    const p = document.createElement('p');
    p.className = 'lsn-overview-sub';
    p.textContent = track.ozet;
    header.append(h, p);
    inner.appendChild(header);

    const activeModules = (track.moduller || []).filter((m) => m.durum === 'aktif');
    const upcomingSiradaki = (track.moduller || []).filter(
      (m) => m.durum === 'yakinda' && m.grup !== 'ileride'
    );
    const upcomingIleride = (track.moduller || []).filter(
      (m) => m.durum === 'yakinda' && m.grup === 'ileride'
    );

    for (const mod of activeModules) {
      const sec = document.createElement('section');
      sec.className = 'lsn-module-section';
      const secHead = document.createElement('div');
      secHead.className = 'lsn-module-head';
      const sh = document.createElement('h3');
      sh.className = 'lsn-module-title';
      sh.textContent = mod.baslik;
      const sm = document.createElement('span');
      sm.className = 'lsn-module-note';
      sm.textContent = mod.onkosul
        ? `${mod.alt_baslik} · Önerilen önkoşul: ${mod.onkosul}`
        : mod.alt_baslik;
      secHead.append(sh, sm);
      sec.appendChild(secHead);

      if (mod.ozet || (Array.isArray(mod.capraz_baglantilar) && mod.capraz_baglantilar.length > 0)) {
        const modMeta = document.createElement('div');
        modMeta.className = 'lsn-module-summary';
        if (mod.ozet) {
          const mp = document.createElement('p');
          mp.className = 'lsn-module-summary-text';
          mp.textContent = mod.ozet;
          modMeta.appendChild(mp);
        }
        if (Array.isArray(mod.capraz_baglantilar) && mod.capraz_baglantilar.length > 0) {
          const linksRow = document.createElement('div');
          linksRow.className = 'lsn-crosslinks';
          const lbl = document.createElement('span');
          lbl.className = 'lsn-crosslinks-label';
          lbl.textContent = 'İlgili modüller:';
          linksRow.appendChild(lbl);
          for (const lk of mod.capraz_baglantilar) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'lsn-chip-btn';
            btn.textContent = lk.etiket;
            btn.addEventListener('click', () => this._selectLesson(lk.lessonId));
            linksRow.appendChild(btn);
          }
          modMeta.appendChild(linksRow);
        }
        sec.appendChild(modMeta);
      }

      const grid = document.createElement('div');
      grid.className = 'lsn-lesson-grid';
      for (const lesson of mod.dersler || []) {
        grid.appendChild(this._buildLessonCard(lesson));
      }
      sec.appendChild(grid);
      inner.appendChild(sec);
    }

    if (upcomingSiradaki.length > 0) {
      const sec = document.createElement('section');
      sec.className = 'lsn-module-section';
      const secHead = document.createElement('div');
      secHead.className = 'lsn-module-head';
      const sh = document.createElement('h3');
      sh.className = 'lsn-module-title';
      sh.textContent = 'Yakında eklenecek modüller';
      const sm = document.createElement('span');
      sm.className = 'lsn-module-note';
      sm.textContent = 'Planlanan sıra; içerikler sonraki turlarda hazırlanacak.';
      secHead.append(sh, sm);

      const grid = document.createElement('div');
      grid.className = 'lsn-lesson-grid';
      for (const mod of upcomingSiradaki) grid.appendChild(this._buildUpcomingCard(mod));
      sec.append(secHead, grid);
      inner.appendChild(sec);
    }

    if (upcomingIleride.length > 0) {
      const sec = document.createElement('section');
      sec.className = 'lsn-module-section';
      const secHead = document.createElement('div');
      secHead.className = 'lsn-module-head';
      const sh = document.createElement('h3');
      sh.className = 'lsn-module-title';
      sh.textContent = 'İleride planlanan modüller';
      const sm = document.createElement('span');
      sm.className = 'lsn-module-note';
      sm.textContent = 'İleri seviye başlıklar (henüz aktif değil).';
      secHead.append(sh, sm);

      const grid = document.createElement('div');
      grid.className = 'lsn-lesson-grid';
      for (const mod of upcomingIleride) grid.appendChild(this._buildUpcomingCard(mod));
      sec.append(secHead, grid);
      inner.appendChild(sec);
    }

    this.overviewEl.appendChild(inner);
  }

  async _selectLesson(lessonId, targetStepId = null) {
    const seq = ++this._loadSeq;
    const meta = findLessonMeta(lessonId);
    if (!meta) return;

    this.view = 'lesson';
    this.activeTrackId = meta.track.id;
    this.activeLessonMeta = meta;
    this.overviewEl.hidden = true;
    this.lessonPanelEl.hidden = false;
    this.stepperEl.hidden = false;
    this.backNavBtn.hidden = false;
    this.backNavBtn.textContent = '← Yola dön';

    this._renderTabs();
    this.contentEl.innerHTML = '<p class="lsn-prose">Ders yükleniyor...</p>';
    this.bridge.hideBoard();

    let loaded;
    try {
      loaded = await loadLessonWithTrack(lessonId);
    } catch (err) {
      if (seq !== this._loadSeq) return;
      const msg =
        err?.code === 'LESSON_PENDING'
          ? 'Bu dersin içeriği henüz hazırlanıyor.'
          : 'Ders içeriği yüklenemedi.';
      this.contentEl.innerHTML = `<p class="lsn-prose">${msg}</p>`;
      this._publishLessonState();
      return;
    }
    if (seq !== this._loadSeq || !this.isOpen) return;

    this.activeLessonMeta = loaded.meta;
    this.activeWidgets = loaded.bundle.widgets || null;
    this.activeVisuals = loaded.bundle.visuals || null;
    this.activeLessonData = loaded.data;

    let startIdx = 0;
    if (targetStepId && Array.isArray(loaded.data.adimlar)) {
      const found = loaded.data.adimlar.findIndex((s) => s.id === targetStepId);
      if (found >= 0) startIdx = found;
    }
    this.stepIdx = startIdx;
    this._sampleShowing = false;
    this._markProgress();
    this._applyStepScene();
    this._renderLesson();
  }

  async open({ lessonId = null, bridgeStepId = null, stepId = null, trackId = null } = {}) {
    if (!this.isOpen && typeof document !== 'undefined') {
      this._prevDocumentTitle = document.title || 'Aloft';
    }
    this.isOpen = true;
    this.rootEl.hidden = false;
    this.onRequestResize?.();

    if (lessonId) {
      await this._selectLesson(lessonId, stepId || bridgeStepId || null);
      return;
    }
    if (trackId) {
      this._showTrack(trackId);
      return;
    }
    this._showHub();
  }

  close() {
    if (!this.isOpen) return;
    this._loadSeq += 1;
    this.isOpen = false;
    this._cleanupWidget();
    this.termPopEl.hidden = true;
    this.rootEl.hidden = true;
    this.stage3D.setVisible(false);
    this.visualStage.hide();
    this.bridge.restoreFullBoard();
    this.frameCurrentLevel?.({ useDefaultAngle: true });
    this._setTitle(this._prevDocumentTitle || 'Aloft');
    this._publishLessonState();
    this.onRequestResize?.();
    this.onClose?.();
  }

  _updateSyncedSummaryUI(text) {
    if (!this._syncedSummaryEl) return;
    const raw = String(text || '').trim();
    const valEl = this._syncedSummaryEl.querySelector('.lsn-synced-value');
    const foldEl = this._syncedSummaryEl.querySelector('.lsn-detail-fold');
    const foldBody = this._syncedSummaryEl.querySelector('.lsn-detail-body');
    if (!raw) {
      if (valEl) valEl.textContent = 'Canlı değerler sağdaki görselle birlikte değişir.';
      if (foldEl) foldEl.hidden = true;
      return;
    }
    const parts = raw.split(/\s*·\s*/).filter(Boolean);
    const hasNum = (s) => /\d/.test(s);
    const mainParts = [];
    const extraParts = [];
    let numCount = 0;
    for (const part of parts) {
      const n = (part.match(/\d+(?:[.,]\d+)?/g) || []).length;
      if (n === 0 || numCount + n <= 2) {
        if (mainParts.length < 2 || (!hasNum(part) && mainParts.length < 3)) {
          mainParts.push(part);
          numCount += n;
        } else {
          extraParts.push(part);
        }
      } else {
        extraParts.push(part);
      }
    }
    if (mainParts.length === 0 && parts.length > 0) {
      mainParts.push(parts[0]);
      extraParts.push(...parts.slice(1));
    }
    if (valEl) valEl.textContent = mainParts.join(' · ');
    if (foldEl && foldBody) {
      foldEl.hidden = extraParts.length === 0;
      foldBody.textContent = extraParts.join(' · ');
    }
  }

  _mountVisualForStep(step) {
    this._activeStoreUnsub?.();
    this._activeStoreUnsub = null;
    this._activeStepStore = createStepStore(step.gorsel?.params || {});
    this.visualStage.mount(step.gorsel, step.gorsel_sartname, this.activeVisuals, {
      store: this._activeStepStore,
      onSummary: (summary) => {
        this._updateSyncedSummaryUI(summary);
        this._publishStepState(summary);
      }
    });
    this._activeStoreUnsub = this._activeStepStore.subscribe(() => {
      const s = this.visualStage.getSummary?.() || '';
      this._updateSyncedSummaryUI(s);
      this._publishStepState(s);
    });
  }

  _applyStepScene() {
    const step = this.activeLessonData?.adimlar?.[this.stepIdx];
    if (!step) return;

    if (step.blok === 'kisa_ornekleme' && step.ornekleme) {
      this._sampleShowing = true;
      this.stage3D.setVisible(false);
      this.visualStage.hide();
      this._activeStoreUnsub?.();
      this._activeStoreUnsub = null;
      this._activeStepStore = null;
      this.bridge.enterSample(step.ornekleme);
    } else {
      this._sampleShowing = false;
      this.bridge.hideBoard();
      this.stage3D.setScene(null);
      this.stage3D.setVisible(false);
      if (step.gorsel && this.activeVisuals?.[step.gorsel.id]) {
        this._mountVisualForStep(step);
      } else {
        this.visualStage.hide();
        this._activeStoreUnsub?.();
        this._activeStoreUnsub = null;
        this._activeStepStore = null;
      }
    }
    this._publishLessonState();
  }

  _toggleSampleView() {
    const step = this.activeLessonData?.adimlar?.[this.stepIdx];
    if (!step || step.blok !== 'kisa_ornekleme' || !step.ornekleme) return;

    if (this._sampleShowing) {
      this._sampleShowing = false;
      this.bridge.exitSample();
      this.stage3D.setScene(null);
      this.stage3D.setVisible(false);
      if (step.gorsel && this.activeVisuals?.[step.gorsel.id]) {
        this._mountVisualForStep(step);
      } else {
        this.visualStage.hide();
      }
    } else {
      this._sampleShowing = true;
      this.stage3D.setVisible(false);
      this.visualStage.hide();
      this.bridge.enterSample(step.ornekleme);
    }
    this._publishLessonState();
    this._renderLesson();
  }

  _prevStep() {
    if (!this.activeLessonData || !this.activeLessonMeta) return;
    if (this.stepIdx > 0) {
      this.stepIdx -= 1;
      this._applyStepScene();
      this._renderLesson();
    } else if (this.activeLessonMeta.indexInTrack > 0) {
      const prevLesson = this.activeLessonMeta.trackLessons[this.activeLessonMeta.indexInTrack - 1];
      this._selectLesson(prevLesson.id);
    }
  }

  _nextStep() {
    if (!this.activeLessonData || !this.activeLessonMeta) return;
    const steps = this.activeLessonData.adimlar || [];
    if (this.stepIdx + 1 < steps.length) {
      this.stepIdx += 1;
      this._markProgress();
      this._applyStepScene();
      this._renderLesson();
    } else if (this.activeLessonMeta.indexInTrack + 1 < this.activeLessonMeta.trackLessons.length) {
      const nextLesson = this.activeLessonMeta.trackLessons[this.activeLessonMeta.indexInTrack + 1];
      this._selectLesson(nextLesson.id);
    } else {
      this._showTrack(this.activeLessonMeta.track.id);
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
    if (termObj.derin) {
      this.termPopDeeperEl.hidden = false;
      this.termPopDeeperEl.open = false;
      this.termPopDeeperBodyEl.textContent = termObj.derin;
    } else {
      this.termPopDeeperEl.hidden = true;
    }
    this.termPopEl.hidden = false;

    const rect = anchorEl.getBoundingClientRect();
    const popW = 290;
    const left = Math.max(12, Math.min(window.innerWidth - popW - 12, rect.left));
    const top = Math.max(12, Math.min(window.innerHeight - 210, rect.bottom + 8));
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
    const meta = this.activeLessonMeta;
    if (!meta) return;
    for (const cat of meta.trackLessons) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `lsn-tab${cat.id === meta.lesson.id ? ' is-active' : ''}`;
      const prog = getLessonProgress(this.progress, cat.id);
      const dot = document.createElement('span');
      dot.className = `lsn-tab-dot${prog.bitti ? ' is-done' : ''}`;
      btn.append(dot, document.createTextNode(cat.kod || `Ders ${cat.no}`));
      btn.title = `${cat.baslik} (~${cat.sure_dk} dk)`;
      btn.addEventListener('click', () => this._selectLesson(cat.id));
      this.tabsEl.appendChild(btn);
    }
  }

  _renderStepper(steps, activeBlock) {
    const presentBlocks = BLOCK_ORDER.filter((bk) => steps.some((s) => s.blok === bk));
    this.stepperEl.innerHTML = '';
    this._stepChips = {};
    const activeBlockIdx = presentBlocks.indexOf(activeBlock);
    presentBlocks.forEach((bk, idx) => {
      if (idx > 0) {
        const sep = document.createElement('span');
        sep.textContent = '·';
        this.stepperEl.appendChild(sep);
      }
      const chip = document.createElement('span');
      chip.className = 'lsn-step-chip';
      chip.classList.toggle('is-active', idx === activeBlockIdx);
      chip.classList.toggle('is-done', idx < activeBlockIdx);
      chip.textContent = BLOCK_LABELS[bk];
      this._stepChips[bk] = chip;
      this.stepperEl.appendChild(chip);
    });
  }

  _renderLesson() {
    this._cleanupWidget();
    this.termPopEl.hidden = true;
    this._renderTabs();

    const lesson = this.activeLessonData;
    const metaInfo = this.activeLessonMeta;
    const steps = lesson?.adimlar || [];
    const step = steps[Math.min(this.stepIdx, Math.max(0, steps.length - 1))];
    if (!lesson || !step || !metaInfo) return;

    this.durationPillEl.textContent = `~${lesson.sure_dk || 15} dk`;
    const isSampleStep = step.blok === 'kisa_ornekleme';
    const isWiringStep = step.blok === 'baglanti_semasi';
    if (isSampleStep && this._sampleShowing) {
      this.modePillEl.textContent = 'Stüdyo örnekleme';
    } else if (isWiringStep) {
      this.modePillEl.textContent = 'Bağlantı şeması';
    } else {
      this.modePillEl.textContent = 'Etkileşimli görsel';
    }
    this.modePillEl.classList.toggle('is-sample', isSampleStep && this._sampleShowing);
    this.modePillEl.classList.toggle('is-wiring', isWiringStep);

    this._renderStepper(steps, step.blok);

    const pct = steps.length > 0 ? ((this.stepIdx + 1) / steps.length) * 100 : 0;
    this.progressFillEl.style.width = `${pct}%`;

    this.contentEl.innerHTML = '';
    this._syncedSummaryEl = null;

    const meta = document.createElement('div');
    meta.className = 'lsn-step-meta';
    const counter = document.createElement('span');
    const codeLabel = lesson.kod || metaInfo.lesson.kod || `Ders ${lesson.no}`;
    this._setTitle(`Aloft · ${codeLabel} — ${lesson.baslik}`);
    counter.textContent = `${codeLabel} · ${BLOCK_LABELS[step.blok] || ''} · ${this.stepIdx + 1}/${steps.length} (~${step.sure_dk || 1} dk)`;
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

    if (step.aklinda_kalsin) {
      const rem = document.createElement('div');
      rem.className = 'lsn-remember';
      const remLbl = document.createElement('strong');
      remLbl.textContent = 'Aklında kalsın: ';
      rem.append(remLbl, document.createTextNode(step.aklinda_kalsin));
      this.contentEl.appendChild(rem);
    }

    if (step.derin) {
      const details = document.createElement('details');
      details.className = 'lsn-deeper';
      const sum = document.createElement('summary');
      sum.textContent = 'Daha derin';
      const body = document.createElement('p');
      body.className = 'lsn-deeper-body';
      body.textContent = step.derin;
      details.append(sum, body);
      this.contentEl.appendChild(details);
    }

    if (this.stepIdx === 0 && lesson.onkosul_link?.lessonId) {
      const preRow = document.createElement('div');
      preRow.className = 'lsn-crosslinks';
      const lbl = document.createElement('span');
      lbl.className = 'lsn-crosslinks-label';
      lbl.textContent = 'Önerilen önkoşul:';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lsn-chip-btn';
      btn.textContent = lesson.onkosul_link.etiket;
      btn.addEventListener('click', () => this._selectLesson(lesson.onkosul_link.lessonId));
      preRow.append(lbl, btn);
      this.contentEl.appendChild(preRow);
    }

    if (
      this.onOpenDevice &&
      Array.isArray(lesson.cihazda_gor) &&
      lesson.cihazda_gor.length > 0 &&
      (this.stepIdx === 0 || this.stepIdx === steps.length - 1)
    ) {
      const devRow = document.createElement('div');
      devRow.className = 'lsn-crosslinks';
      const lbl = document.createElement('span');
      lbl.className = 'lsn-crosslinks-label';
      lbl.textContent = 'Gerçek bir cihazda gör:';
      devRow.appendChild(lbl);
      for (const item of lesson.cihazda_gor) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'lsn-chip-btn';
        btn.textContent = item.etiket;
        btn.addEventListener('click', () => {
          this.close();
          this.onOpenDevice(item.deviceId);
        });
        devRow.appendChild(btn);
      }
      this.contentEl.appendChild(devRow);
    }

    if (step.uyari) {
      const warn = document.createElement('div');
      warn.className = 'lsn-safety-box';
      warn.textContent = step.uyari;
      this.contentEl.appendChild(warn);
    }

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

    if (step.widget) {
      const keepLeft = KEEP_LEFT_INTERACTIVE.has(step.widget.type) || !this.visualStage.isActive();
      if (keepLeft && this.activeWidgets?.[step.widget.type]) {
        const slot = document.createElement('div');
        slot.className = 'lsn-widget-slot';
        this.contentEl.appendChild(slot);
        const cleanup = this.activeWidgets[step.widget.type](slot, step.widget, {
          bridge: isSampleStep && this._sampleShowing ? this.bridge : null,
          onStageParams: (params) => this.stage3D.updateParams(params)
        });
        if (typeof cleanup === 'function') this._activeWidgetCleanup = cleanup;
      } else if (!keepLeft) {
        const card = document.createElement('div');
        card.className = 'lsn-synced-summary';
        const lbl = document.createElement('div');
        lbl.className = 'lsn-synced-label';
        lbl.textContent = 'Canlı özet';
        const val = document.createElement('div');
        val.className = 'lsn-synced-value';
        const fold = document.createElement('details');
        fold.className = 'lsn-detail-fold';
        fold.hidden = true;
        const foldSum = document.createElement('summary');
        foldSum.textContent = 'Detay';
        const foldBody = document.createElement('div');
        foldBody.className = 'lsn-detail-body';
        fold.append(foldSum, foldBody);
        const hint = document.createElement('div');
        hint.className = 'lsn-synced-hint';
        hint.textContent = 'Ayarlar sağdaki görselin altındadır.';
        card.append(lbl, val, fold, hint);
        this.contentEl.appendChild(card);
        this._syncedSummaryEl = card;
        this._updateSyncedSummaryUI(this.visualStage.getSummary?.() || '');
      }
    }
    this._publishStepState();

    if (
      this.stepIdx === steps.length - 1 &&
      Array.isArray(lesson.daha_fazlasi) &&
      lesson.daha_fazlasi.length > 0
    ) {
      const moreRow = document.createElement('div');
      moreRow.className = 'lsn-crosslinks';
      const lbl = document.createElement('span');
      lbl.className = 'lsn-crosslinks-label';
      lbl.textContent = 'Daha fazlası:';
      moreRow.appendChild(lbl);
      for (const lk of lesson.daha_fazlasi) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'lsn-chip-btn';
        btn.textContent = lk.etiket;
        btn.addEventListener('click', () => this._selectLesson(lk.lessonId));
        moreRow.appendChild(btn);
      }
      this.contentEl.appendChild(moreRow);
    }

    const isFirstInTrack = metaInfo.indexInTrack === 0 && this.stepIdx === 0;
    this.prevBtn.disabled = isFirstInTrack;
    if (this.stepIdx > 0) {
      this.prevBtn.textContent = 'Önceki adım';
    } else if (metaInfo.indexInTrack > 0) {
      const prevCat = metaInfo.trackLessons[metaInfo.indexInTrack - 1];
      this.prevBtn.textContent = `← ${prevCat.kod || prevCat.id}`;
    } else {
      this.prevBtn.textContent = 'Önceki';
    }

    if (this.stepIdx + 1 < steps.length) {
      this.nextBtn.textContent = 'Sonraki adım';
    } else if (metaInfo.indexInTrack + 1 < metaInfo.trackLessons.length) {
      const nextCat = metaInfo.trackLessons[metaInfo.indexInTrack + 1];
      this.nextBtn.textContent = `${nextCat.kod || nextCat.id}'e geç →`;
    } else {
      this.nextBtn.textContent = 'Yola dön';
    }
    this.bodyEl.scrollTop = 0;
  }

  update(dt) {
    if (!this.isOpen) return;
    this.stage3D.update(dt);
    this.bridge.update(dt);
  }

  dispose() {
    this._activeStoreUnsub?.();
    this._activeStoreUnsub = null;
    this._cleanupWidget();
    document.removeEventListener('click', this._onDocClick);
    this.stage3D.dispose();
    this.visualStage.dispose();
    this.bridge.dispose();
    this.rootEl.remove();
    this.termPopEl.remove();
  }
}
