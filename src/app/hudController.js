/**
 * Aloft — HUD, Toast Bildirimleri ve Açılış Ekranı Yöneticisi
 */

import { ExplodeState } from '../explode.js';
import { APP_CONFIG } from '../config/appConfig.js';

const STATE_LABELS_TR = {
  [ExplodeState.COLLAPSED]: 'Toplanmış',
  [ExplodeState.EXPLODING]: 'Patlatılıyor',
  [ExplodeState.EXPLODED]: 'Patlatılmış',
  [ExplodeState.COLLAPSING]: 'Toplanıyor'
};

export function createHudController({ debugEnabled = false } = {}) {
  const hudRootEl = document.querySelector('.hud');
  const breadcrumbEl = document.getElementById('breadcrumb');
  const stateBadgeEl = document.getElementById('state-badge');
  const btnExplode = document.getElementById('btn-explode');
  const btnCollapse = document.getElementById('btn-collapse');
  const btnBack = document.getElementById('btn-back');
  const btnZoomIn = document.getElementById('btn-zoom-in');
  const btnZoomOut = document.getElementById('btn-zoom-out');
  const btnLessons = document.getElementById('btn-lessons');
  const partLessonLinkEl = document.getElementById('part-lesson-link');
  const toastEl = document.getElementById('toast');
  const hudHintEl = document.getElementById('hud-hint');
  const splashEl = document.getElementById('splash-screen');
  const splashBarEl = document.getElementById('splash-bar');

  if (hudHintEl && debugEnabled) {
    hudHintEl.textContent =
      'Sürükle: Döndür · +−: Yakınlaş · E/C: Patlat/Topla · Esc: Geri · M: Sessiz · B: Bench · T/P: Debug';
  }

  let toastTimer = null;
  let toastHideTimer = null;

  const showToast = (message, durationMs = APP_CONFIG.toastDurationMs) => {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.hidden = false;
    requestAnimationFrame(() => toastEl.classList.add('is-visible'));
    clearTimeout(toastTimer);
    clearTimeout(toastHideTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('is-visible');
      toastHideTimer = setTimeout(() => {
        if (!toastEl.classList.contains('is-visible')) {
          toastEl.hidden = true;
        }
      }, APP_CONFIG.toastFadeMs);
    }, durationMs);
  };

  const setSplashProgress = (pct) => {
    if (splashBarEl) {
      splashBarEl.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    }
  };

  const hideSplash = () => {
    if (!splashEl) return;
    setSplashProgress(100);
    splashEl.classList.add('is-done');
    setTimeout(() => {
      splashEl.hidden = true;
    }, APP_CONFIG.splashFadeMs + 40);
  };

  const showFatalError = (message) => {
    if (splashEl) splashEl.hidden = true;
    const errBox = document.createElement('div');
    errBox.className = 'fatal-fallback';
    const card = document.createElement('div');
    card.className = 'fatal-card';
    const heading = document.createElement('h2');
    heading.textContent = 'Aloft';
    const para = document.createElement('p');
    para.textContent = message;
    card.append(heading, para);
    errBox.appendChild(card);
    document.body.appendChild(errBox);
  };

  const updateExplodeHUD = (explodeController, onJumpLevel) => {
    if (!explodeController) return;
    const levelStack = explodeController.getLevelStack();
    const state = explodeController.getCurrentState();

    if (stateBadgeEl) {
      stateBadgeEl.textContent = STATE_LABELS_TR[state] || state;
    }

    const isExplodedOrGoing = state === ExplodeState.EXPLODED || state === ExplodeState.EXPLODING;
    const isCollapsedOrGoing =
      state === ExplodeState.COLLAPSED || state === ExplodeState.COLLAPSING;
    if (btnExplode) {
      btnExplode.disabled = isExplodedOrGoing;
      btnExplode.classList.toggle('is-active', isExplodedOrGoing);
    }
    if (btnCollapse) {
      btnCollapse.disabled = isCollapsedOrGoing;
      btnCollapse.classList.toggle('is-active', isCollapsedOrGoing);
    }
    if (btnBack) {
      btnBack.hidden = levelStack.length <= 1;
    }

    if (!breadcrumbEl) return;
    breadcrumbEl.innerHTML = '';
    levelStack.forEach((levelId, idx) => {
      if (idx > 0) {
        const sep = document.createElement('span');
        sep.className = 'breadcrumb-sep';
        sep.textContent = '›';
        breadcrumbEl.appendChild(sep);
      }

      const data = explodeController.getPartData(levelId);
      const itemBtn = document.createElement('button');
      itemBtn.type = 'button';
      itemBtn.className = 'breadcrumb-item';
      itemBtn.textContent = data ? data.ad : levelId;

      if (idx === levelStack.length - 1) {
        itemBtn.classList.add('is-current');
        itemBtn.disabled = true;
      } else {
        itemBtn.addEventListener('click', () => onJumpLevel?.(levelId));
      }

      breadcrumbEl.appendChild(itemBtn);
    });
  };

  const setHudHidden = (hidden) => {
    if (hudRootEl) hudRootEl.hidden = Boolean(hidden);
  };

  const dispose = () => {
    clearTimeout(toastTimer);
    clearTimeout(toastHideTimer);
  };

  const updatePartLessonLink = (entry) => {
    if (!partLessonLinkEl) return;
    if (!entry) {
      partLessonLinkEl.hidden = true;
      partLessonLinkEl.dataset.lessonId = '';
      partLessonLinkEl.dataset.bridgeStepId = '';
      return;
    }
    partLessonLinkEl.textContent = `Bu parça Ders ${entry.lessonNo}'te anlatılıyor (${entry.title})`;
    partLessonLinkEl.dataset.lessonId = entry.lessonId;
    partLessonLinkEl.dataset.bridgeStepId = entry.bridgeStepId || '';
    partLessonLinkEl.hidden = false;
  };

  return {
    elements: {
      btnExplode,
      btnCollapse,
      btnBack,
      btnZoomIn,
      btnZoomOut,
      btnLessons,
      partLessonLinkEl
    },
    showToast,
    setSplashProgress,
    hideSplash,
    showFatalError,
    updateExplodeHUD,
    setHudHidden,
    updatePartLessonLink,
    dispose
  };
}
