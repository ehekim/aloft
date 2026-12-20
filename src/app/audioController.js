/**
 * Aloft — Ses ve Hakkında/Atıflar HUD Kontrolcüsü
 *
 * `SoundPanel` yalnızca `?debug=1` olduğunda dinamik import edilir.
 */

import { emitSound } from '../audio/events.js';
import {
  ATTRIBUTION_TEXT,
  loadSoundConfig,
  saveSoundConfig,
  resetSoundConfig
} from '../audio/soundConfig.js';
import { AudioEngine } from '../audio/audioEngine.js';
import { AmbientMusic } from '../audio/music.js';
import { SoundEffects } from '../audio/sfx.js';

export function createAudioController({ debugEnabled = false, showToast = () => {} } = {}) {
  const btnAudioUnlock = document.getElementById('btn-audio-unlock');
  const btnSound = document.getElementById('btn-sound');
  const soundPopover = document.getElementById('sound-popover');
  const btnSoundMute = document.getElementById('btn-sound-mute');
  const popMusicGain = document.getElementById('pop-music-gain');
  const popMusicVal = document.getElementById('pop-music-val');
  const popSfxGain = document.getElementById('pop-sfx-gain');
  const popSfxVal = document.getElementById('pop-sfx-val');
  const btnOpenSoundPanel = document.getElementById('btn-open-sound-panel');
  const btnCredits = document.getElementById('btn-credits');
  const creditsPopover = document.getElementById('credits-popover');
  const creditsTextEl = document.getElementById('credits-text');

  if (creditsTextEl) {
    creditsTextEl.textContent = ATTRIBUTION_TEXT;
  }
  if (btnOpenSoundPanel) {
    btnOpenSoundPanel.hidden = !debugEnabled;
  }
  if (btnSound && debugEnabled) {
    btnSound.title = 'Ses (M: Sessiz · T: Ayarlar)';
  }

  let soundConfig = loadSoundConfig();
  const audioEngine = new AudioEngine(soundConfig);
  const ambientMusic = new AmbientMusic(audioEngine, soundConfig);
  const soundEffects = new SoundEffects(audioEngine, soundConfig);
  soundEffects.bind();

  let soundPanel = null;
  let audioWarned = false;

  const syncUI = () => {
    const running = audioEngine.isRunning();
    if (btnAudioUnlock) btnAudioUnlock.hidden = running;
    if (btnSound) {
      btnSound.textContent = soundConfig.muted ? '🔇' : '🔊';
      btnSound.classList.toggle('is-active', Boolean(soundConfig.muted));
    }
    if (btnSoundMute) {
      btnSoundMute.textContent = soundConfig.muted ? 'Sesi aç (M)' : 'Sessize al (M)';
      btnSoundMute.classList.toggle('is-muted', Boolean(soundConfig.muted));
    }
    if (popMusicGain && popMusicVal) {
      popMusicGain.value = String(soundConfig.musicGain);
      popMusicVal.textContent = `${Math.round(soundConfig.musicGain * 100)}%`;
    }
    if (popSfxGain && popSfxVal) {
      popSfxGain.value = String(soundConfig.sfxGain);
      popSfxVal.textContent = `${Math.round(soundConfig.sfxGain * 100)}%`;
    }
  };

  const applyConfig = (nextConfig, rebuildIr = false) => {
    soundConfig = nextConfig;
    audioEngine.applyConfig(soundConfig, rebuildIr);
    ambientMusic.applyConfig(soundConfig);
    soundEffects.applyConfig(soundConfig);
    saveSoundConfig(soundConfig);
    syncUI();
  };

  const unlock = async ({ notifyOnFail = false } = {}) => {
    try {
      const ok = await audioEngine.resume();
      if (ok && !soundConfig.muted) {
        await ambientMusic.start();
      } else if (!ok && notifyOnFail && !audioWarned) {
        audioWarned = true;
        showToast('Ses başlatılamadı; görsel mod devam ediyor.');
      }
      syncUI();
      return ok;
    } catch {
      if (notifyOnFail && !audioWarned) {
        audioWarned = true;
        showToast('Ses başlatılamadı; görsel mod devam ediyor.');
      }
      syncUI();
      return false;
    }
  };

  const ensureSoundPanel = async () => {
    if (!debugEnabled) return null;
    if (soundPanel) return soundPanel;
    const { SoundPanel } = await import('../audio/soundPanel.js');
    soundPanel = new SoundPanel({
      config: soundConfig,
      engine: audioEngine,
      sfx: soundEffects,
      onChange: (cfg, rebuildIr) => applyConfig(cfg, rebuildIr),
      onReset: () => {
        const fresh = resetSoundConfig();
        applyConfig(fresh, true);
        return fresh;
      },
      onUnlock: () => unlock({ notifyOnFail: true })
    });
    return soundPanel;
  };

  const toggleSoundPanel = async () => {
    const panel = await ensureSoundPanel();
    panel?.toggle();
  };

  const closePopovers = () => {
    if (soundPopover) soundPopover.hidden = true;
    if (creditsPopover) creditsPopover.hidden = true;
    soundPanel?.close();
  };

  const toggleMute = () => {
    soundConfig.muted = !soundConfig.muted;
    applyConfig(soundConfig, false);
    if (!soundConfig.muted) {
      unlock({ notifyOnFail: true });
      showToast('Ses açıldı');
    } else {
      showToast('Ses kapatıldı');
    }
  };

  const handleFirstGesture = () => {
    if (!audioEngine.isRunning()) {
      unlock();
    }
  };

  const handleUnlockClick = () => {
    unlock({ notifyOnFail: true }).then(() => emitSound('ui:click', { id: 'audio-unlock' }));
  };

  const helpPopover = document.getElementById('help-popover');
  const btnHelp = document.getElementById('btn-help');

  const handleSoundBtnClick = (e) => {
    e.stopPropagation();
    unlock();
    emitSound('ui:click', { id: 'sound-btn' });
    if (creditsPopover) creditsPopover.hidden = true;
    if (helpPopover) helpPopover.hidden = true;
    btnHelp?.setAttribute('aria-expanded', 'false');
    if (soundPopover) soundPopover.hidden = !soundPopover.hidden;
  };

  const handleCreditsBtnClick = (e) => {
    e.stopPropagation();
    emitSound('ui:click', { id: 'credits-btn' });
    if (soundPopover) soundPopover.hidden = true;
    if (helpPopover) helpPopover.hidden = true;
    btnHelp?.setAttribute('aria-expanded', 'false');
    if (creditsPopover) creditsPopover.hidden = !creditsPopover.hidden;
  };

  const handleOutsideClick = (e) => {
    if (
      soundPopover &&
      !soundPopover.hidden &&
      !soundPopover.contains(e.target) &&
      e.target !== btnSound
    ) {
      soundPopover.hidden = true;
    }
    if (
      creditsPopover &&
      !creditsPopover.hidden &&
      !creditsPopover.contains(e.target) &&
      e.target !== btnCredits
    ) {
      creditsPopover.hidden = true;
    }
  };

  const handlePopMusicInput = () => {
    soundConfig.musicGain = Number(popMusicGain.value);
    applyConfig(soundConfig, false);
    soundPanel?.syncConfig(soundConfig);
  };

  const handlePopSfxInput = () => {
    soundConfig.sfxGain = Number(popSfxGain.value);
    applyConfig(soundConfig, false);
    soundPanel?.syncConfig(soundConfig);
  };

  const handlePopMuteClick = () => {
    toggleMute();
    emitSound('ui:click', { id: 'mute' });
  };

  const handleOpenPanelClick = async () => {
    if (soundPopover) soundPopover.hidden = true;
    await unlock();
    const panel = await ensureSoundPanel();
    panel?.open();
    emitSound('ui:click', { id: 'open-sound-panel' });
  };

  const unsubState = audioEngine.onStateChange(() => syncUI());
  syncUI();
  unlock().catch(() => {});

  window.addEventListener('pointerdown', handleFirstGesture, { passive: true });
  window.addEventListener('click', handleOutsideClick);
  btnAudioUnlock?.addEventListener('click', handleUnlockClick);
  btnSound?.addEventListener('click', handleSoundBtnClick);
  btnCredits?.addEventListener('click', handleCreditsBtnClick);
  popMusicGain?.addEventListener('input', handlePopMusicInput);
  popSfxGain?.addEventListener('input', handlePopSfxInput);
  btnSoundMute?.addEventListener('click', handlePopMuteClick);
  btnOpenSoundPanel?.addEventListener('click', handleOpenPanelClick);

  const dispose = () => {
    unsubState();
    window.removeEventListener('pointerdown', handleFirstGesture);
    window.removeEventListener('click', handleOutsideClick);
    btnAudioUnlock?.removeEventListener('click', handleUnlockClick);
    btnSound?.removeEventListener('click', handleSoundBtnClick);
    btnCredits?.removeEventListener('click', handleCreditsBtnClick);
    popMusicGain?.removeEventListener('input', handlePopMusicInput);
    popSfxGain?.removeEventListener('input', handlePopSfxInput);
    btnSoundMute?.removeEventListener('click', handlePopMuteClick);
    btnOpenSoundPanel?.removeEventListener('click', handleOpenPanelClick);
    soundPanel?.dispose();
    soundEffects.dispose();
    ambientMusic.dispose();
    audioEngine.dispose();
  };

  return {
    unlock,
    handleFirstGesture,
    toggleMute,
    toggleSoundPanel,
    closePopovers,
    setSceneState: (state) => ambientMusic.setSceneState(state),
    setZoomNormalized: (t) => ambientMusic.setZoomNormalized(t),
    dispose
  };
}
