/**
 * Aloft — HUD, Toast Bildirimleri, Yardım, İlk Ziyaret Daveti ve Açılış Ekranı Yöneticisi
 */

import { ExplodeState } from '../explode.js';
import { APP_CONFIG } from '../config/appConfig.js';

const ONBOARDING_KEY = 'aloft.onboardingSeen.v1';

const STATE_LABELS_TR = {
  [ExplodeState.COLLAPSED]: 'Toplanmış',
  [ExplodeState.EXPLODING]: 'Patlatılıyor',
  [ExplodeState.EXPLODED]: 'Patlatılmış',
  [ExplodeState.COLLAPSING]: 'Toplanıyor'
};

function hasSeenOnboarding() {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(ONBOARDING_KEY) === '1';
  } catch {
    return false;
  }
}

function markOnboardingSeen() {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ONBOARDING_KEY, '1');
    }
  } catch {
    // localStorage kapalıysa sessizce devam et
  }
}

function formatBreadcrumbLabel(partId, data, rootShortName = null) {
  if (rootShortName && data && !data._parentId && data.id === partId) {
    return rootShortName;
  }
  if (partId === 'esp32_devkit') return 'ESP32';
  return data ? data.ad : partId;
}

export function createHudController({ debugEnabled = false } = {}) {
  const hudRootEl = document.querySelector('.hud');
  const breadcrumbEl = document.getElementById('breadcrumb');
  const stateBadgeEl = document.getElementById('state-badge');
  const btnTabExplore = document.getElementById('btn-tab-explore');
  const btnLessons = document.getElementById('btn-lessons');
  const btnDevicePicker = document.getElementById('btn-device-picker');
  const devicePopoverEl = document.getElementById('device-popover');
  const btnHowItWorks = document.getElementById('btn-how-it-works');
  const btnSignalPath = document.getElementById('btn-signal-path');
  const btnPartsToggle = document.getElementById('btn-parts-toggle');
  const btnPartsClose = document.getElementById('btn-parts-close');
  const partsDrawerEl = document.getElementById('parts-drawer');
  const partsTreeEl = document.getElementById('parts-tree');
  const partsCountEl = document.getElementById('parts-count');
  const btnExplode = document.getElementById('btn-explode');
  const btnResetView = document.getElementById('btn-reset-view');
  const btnBack = document.getElementById('btn-back');
  const btnZoomIn = document.getElementById('btn-zoom-in');
  const btnZoomOut = document.getElementById('btn-zoom-out');
  const btnHelp = document.getElementById('btn-help');
  const helpPopoverEl = document.getElementById('help-popover');
  const helpDebugRowEl = document.getElementById('help-debug-row');
  const soundPopoverEl = document.getElementById('sound-popover');
  const creditsPopoverEl = document.getElementById('credits-popover');
  const inviteEl = document.getElementById('first-visit-invite');
  const partLessonLinkEl = document.getElementById('part-lesson-link');
  const toastEl = document.getElementById('toast');
  const splashEl = document.getElementById('splash-screen');
  const splashBarEl = document.getElementById('splash-bar');

  if (helpDebugRowEl && debugEnabled) {
    helpDebugRowEl.hidden = false;
  }

  let inviteDismissed = hasSeenOnboarding();
  if (inviteEl && !inviteDismissed) {
    inviteEl.hidden = false;
  }

  const dismissInvite = () => {
    if (inviteDismissed) return;
    inviteDismissed = true;
    markOnboardingSeen();
    if (inviteEl) inviteEl.hidden = true;
  };

  const setHelpOpen = (open) => {
    if (!helpPopoverEl) return;
    const next = Boolean(open);
    helpPopoverEl.hidden = !next;
    btnHelp?.setAttribute('aria-expanded', next ? 'true' : 'false');
    if (next) {
      if (soundPopoverEl) soundPopoverEl.hidden = true;
      if (creditsPopoverEl) creditsPopoverEl.hidden = true;
    }
  };

  const handleHelpClick = (e) => {
    e.stopPropagation();
    dismissInvite();
    setHelpOpen(Boolean(helpPopoverEl?.hidden));
  };

  const setDevicePopoverOpen = (open) => {
    if (!devicePopoverEl) return;
    const next = Boolean(open);
    devicePopoverEl.hidden = !next;
    btnDevicePicker?.setAttribute('aria-expanded', next ? 'true' : 'false');
    if (next) {
      setHelpOpen(false);
      if (soundPopoverEl) soundPopoverEl.hidden = true;
      if (creditsPopoverEl) creditsPopoverEl.hidden = true;
    }
  };

  const handleDevicePickerClick = (e) => {
    e.stopPropagation();
    dismissInvite();
    setDevicePopoverOpen(Boolean(devicePopoverEl?.hidden));
  };

  const handleOutsideClick = (e) => {
    if (
      helpPopoverEl &&
      !helpPopoverEl.hidden &&
      !helpPopoverEl.contains(e.target) &&
      e.target !== btnHelp
    ) {
      setHelpOpen(false);
    }
    if (
      devicePopoverEl &&
      !devicePopoverEl.hidden &&
      !devicePopoverEl.contains(e.target) &&
      e.target !== btnDevicePicker
    ) {
      setDevicePopoverOpen(false);
    }
  };

  btnHelp?.addEventListener('click', handleHelpClick);
  btnDevicePicker?.addEventListener('click', handleDevicePickerClick);
  window.addEventListener('click', handleOutsideClick);

  const hasOpenPopover = () =>
    Boolean(
      (helpPopoverEl && !helpPopoverEl.hidden) ||
        (devicePopoverEl && !devicePopoverEl.hidden) ||
        (soundPopoverEl && !soundPopoverEl.hidden) ||
        (creditsPopoverEl && !creditsPopoverEl.hidden)
    );

  const closeAllPopovers = () => {
    setHelpOpen(false);
    setDevicePopoverOpen(false);
    if (soundPopoverEl) soundPopoverEl.hidden = true;
    if (creditsPopoverEl) creditsPopoverEl.hidden = true;
  };

  const renderDevicePicker = (catalog = [], activeDeviceId = 'esp32', onSelect = null) => {
    if (btnDevicePicker) {
      const entry = catalog.find((d) => d.id === activeDeviceId) || catalog[0];
      btnDevicePicker.textContent = `Cihaz: ${entry ? entry.kisaAd : activeDeviceId} ▾`;
    }
    if (!devicePopoverEl) return;
    devicePopoverEl.innerHTML = '';
    for (const entry of catalog) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `device-card-btn${entry.id === activeDeviceId ? ' is-active' : ''}`;
      b.dataset.deviceId = entry.id;
      const t = document.createElement('span');
      t.className = 'device-card-title';
      t.textContent = entry.ad;
      const sub = document.createElement('span');
      sub.className = 'device-card-sub';
      sub.textContent = entry.altBaslik;
      b.append(t, sub);
      b.addEventListener('click', () => {
        setDevicePopoverOpen(false);
        onSelect?.(entry.id);
      });
      devicePopoverEl.appendChild(b);
    }
  };

  const setActiveTab = (tab) => {
    const isLessons = tab === 'lessons';
    btnTabExplore?.setAttribute('aria-selected', isLessons ? 'false' : 'true');
    btnTabExplore?.classList.toggle('is-active', !isLessons);
    btnLessons?.setAttribute('aria-selected', isLessons ? 'true' : 'false');
    btnLessons?.classList.toggle('is-active', isLessons);
  };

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

  const updateExplodeHUD = (
    explodeController,
    onJumpLevel,
    {
      focusedPartId = null,
      onClearFocus = null,
      devicePrefix = [],
      onJumpDevice = null,
      rootShortName = null
    } = {}
  ) => {
    if (!explodeController) return;
    const levelStack = explodeController.getLevelStack();
    const state = explodeController.getCurrentState();

    if (stateBadgeEl) {
      stateBadgeEl.textContent = STATE_LABELS_TR[state] || state;
    }

    const isExplodedOrGoing = state === ExplodeState.EXPLODED || state === ExplodeState.EXPLODING;
    if (btnExplode) {
      btnExplode.disabled = false;
      btnExplode.textContent = isExplodedOrGoing ? 'Topla' : 'Patlat';
      btnExplode.setAttribute('aria-pressed', isExplodedOrGoing ? 'true' : 'false');
      btnExplode.classList.toggle('is-active', isExplodedOrGoing);
    }

    const hasValidFocus =
      Boolean(focusedPartId) && focusedPartId !== levelStack[levelStack.length - 1];
    if (btnBack) {
      btnBack.hidden = levelStack.length <= 1 && !hasValidFocus && devicePrefix.length === 0;
    }

    if (!breadcrumbEl) return;
    breadcrumbEl.innerHTML = '';

    devicePrefix.forEach((pref, pIdx) => {
      if (pIdx > 0) {
        const sep = document.createElement('span');
        sep.className = 'breadcrumb-sep';
        sep.setAttribute('aria-hidden', 'true');
        sep.textContent = '›';
        breadcrumbEl.appendChild(sep);
      }
      const pBtn = document.createElement('button');
      pBtn.type = 'button';
      pBtn.className = 'breadcrumb-item';
      pBtn.textContent = pref.label;
      if (pref.returnable !== false) {
        pBtn.addEventListener('click', () => onJumpDevice?.(pref));
      } else {
        pBtn.disabled = true;
      }
      breadcrumbEl.appendChild(pBtn);
      const sepEnd = document.createElement('span');
      sepEnd.className = 'breadcrumb-sep';
      sepEnd.setAttribute('aria-hidden', 'true');
      sepEnd.textContent = '›';
      breadcrumbEl.appendChild(sepEnd);
    });

    const fullPath = hasValidFocus ? [...levelStack, focusedPartId] : levelStack;
    fullPath.forEach((partId, idx) => {
      if (idx > 0) {
        const sep = document.createElement('span');
        sep.className = 'breadcrumb-sep';
        sep.setAttribute('aria-hidden', 'true');
        sep.textContent = '›';
        breadcrumbEl.appendChild(sep);
      }

      const data = explodeController.getPartData(partId);
      const itemBtn = document.createElement('button');
      itemBtn.type = 'button';
      itemBtn.className = 'breadcrumb-item';
      itemBtn.textContent =
        idx === 0 && rootShortName ? rootShortName : formatBreadcrumbLabel(partId, data, rootShortName);

      const isLast = idx === fullPath.length - 1;
      if (isLast) {
        itemBtn.classList.add('is-current');
        itemBtn.setAttribute('aria-current', 'location');
        itemBtn.disabled = true;
      } else {
        itemBtn.addEventListener('click', () => {
          if (hasValidFocus && idx === levelStack.length - 1) {
            onClearFocus?.();
          } else {
            onJumpLevel?.(partId);
          }
        });
      }

      breadcrumbEl.appendChild(itemBtn);
    });
  };

  const setHudHidden = (hidden) => {
    if (hudRootEl) hudRootEl.hidden = Boolean(hidden);
  };

  const dispose = () => {
    btnHelp?.removeEventListener('click', handleHelpClick);
    btnDevicePicker?.removeEventListener('click', handleDevicePickerClick);
    window.removeEventListener('click', handleOutsideClick);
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
    const label = entry.label
      ? entry.label
      : `Bu parça Ders ${entry.lessonNo}'te anlatılıyor (${entry.title})`;
    partLessonLinkEl.textContent = label;
    partLessonLinkEl.dataset.lessonId = entry.lessonId;
    partLessonLinkEl.dataset.bridgeStepId = entry.bridgeStepId || '';
    partLessonLinkEl.hidden = false;
  };

  return {
    elements: {
      btnTabExplore,
      btnLessons,
      btnDevicePicker,
      devicePopoverEl,
      btnHowItWorks,
      btnSignalPath,
      btnPartsToggle,
      btnPartsClose,
      partsDrawerEl,
      partsTreeEl,
      partsCountEl,
      btnExplode,
      btnResetView,
      btnBack,
      btnZoomIn,
      btnZoomOut,
      partLessonLinkEl
    },
    showToast,
    setSplashProgress,
    hideSplash,
    showFatalError,
    updateExplodeHUD,
    setHudHidden,
    setActiveTab,
    renderDevicePicker,
    dismissInvite,
    hasOpenPopover,
    closeAllPopovers,
    updatePartLessonLink,
    dispose
  };
}
