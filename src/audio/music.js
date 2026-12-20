/**
 * Aloft — Streaming tabanlı ambient müzik kontrolcüsü.
 *
 * ÖNEMLİ: 1 saatlik (~57 MB) Ogg Vorbis dosyası ASLA decodeAudioData ile
 * belleğe yüklenmez. HTMLAudioElement + MediaElementAudioSourceNode ile
 * HTTP Range üzerinden akıtılır (streaming).
 */

export class AmbientMusic {
  /**
   * @param {import('./audioEngine.js').AudioEngine} engine
   * @param {object} config
   */
  constructor(engine, config) {
    this.engine = engine;
    this.config = config;

    this.audioEl = null;
    this.mediaSource = null;
    this.lowpass = null;
    this.fadeGain = null;

    this._connected = false;
    this._started = false;
    this._offsetApplied = false;
    this._sceneState = 'COLLAPSED';
    this._zoomNorm = 0.5;
    this._lastCutoff = -1;
    this._lastReverb = -1;
    this._disposed = false;
    this._hasError = false;
    this._fadeOutTimer = null;
  }

  /**
   * HTMLAudioElement ve Web Audio zincirini hazırlar (idempotent).
   * AudioEngine init edilmiş olmalıdır.
   */
  _ensureNodes() {
    if (this._connected || this._disposed || !this.engine.initialized || !this.engine.ctx) {
      return this._connected;
    }

    const ctx = this.engine.ctx;
    const url = this.config.music?.url || './audio/ambient.ogg';

    const el = new Audio();
    el.src = url;
    el.loop = true;
    el.preload = 'metadata';
    el.crossOrigin = 'anonymous';
    el.volume = 1.0;

    el.addEventListener('error', () => {
      if (!this._hasError) {
        this._hasError = true;
        console.warn('[Aloft Audio] Müzik dosyası yüklenemedi:', url);
      }
    });

    el.addEventListener(
      'loadedmetadata',
      () => {
        if (this._offsetApplied || !this.config.music?.randomStart) return;
        const dur = el.duration;
        if (Number.isFinite(dur) && dur > 10) {
          this._offsetApplied = true;
          try {
            el.currentTime = Math.random() * Math.max(1, dur - 8);
          } catch {
            // Range desteklenmeyen ortamda 0'dan başla
          }
        }
      },
      { once: true }
    );

    try {
      this.mediaSource = ctx.createMediaElementSource(el);
    } catch (err) {
      console.warn('[Aloft Audio] MediaElementAudioSourceNode oluşturulamadı:', err);
      return false;
    }

    this.lowpass = ctx.createBiquadFilter();
    this.lowpass.type = 'lowpass';
    this.lowpass.Q.value = 0.65;
    this.lowpass.frequency.value = this.config.music.collapsedCutoffHz;

    this.fadeGain = ctx.createGain();
    this.fadeGain.gain.value = 0.0001;

    // mediaSource -> lowpass -> fadeGain -> musicBus (ve ortak reverb send)
    this.mediaSource.connect(this.lowpass);
    this.lowpass.connect(this.fadeGain);
    this.fadeGain.connect(this.engine.musicBus);
    this.fadeGain.connect(this.engine.musicReverbSend);

    this.audioEl = el;
    this._connected = true;
    this._applySceneTarget(true);
    return true;
  }

  /**
   * Müziği başlatır (sessizdeyse yalnızca hazırlar, açılınca fade-in yapar).
   */
  async start() {
    if (this._disposed || !this._ensureNodes()) return false;
    if (this.config.muted) return false;
    if (this._fadeOutTimer) {
      clearTimeout(this._fadeOutTimer);
      this._fadeOutTimer = null;
    }

    const ctx = this.engine.ctx;
    const now = ctx.currentTime;
    const fadeIn = Math.max(0.2, Number(this.config.music.fadeInSec) || 4.0);

    try {
      if (this.audioEl.paused) {
        await this.audioEl.play();
      }
      if (!this._started) {
        this._started = true;
        this.fadeGain.gain.cancelScheduledValues(now);
        this.fadeGain.gain.setValueAtTime(0.0001, now);
        this.fadeGain.gain.exponentialRampToValueAtTime(1.0, now + fadeIn);
      } else {
        this.fadeGain.gain.cancelScheduledValues(now);
        this.fadeGain.gain.setTargetAtTime(1.0, now, Math.min(0.35, fadeIn / 4));
      }
      return true;
    } catch {
      // Otomatik oynatma henüz engelliyse sessizce geç; ilk etkileşimde tekrar denenir
      return false;
    }
  }

  /**
   * Mute durumunu yumuşak fade-out / fade-in ile uygular.
   * @param {boolean} muted
   */
  setMuted(muted) {
    if (!this._connected || !this.engine.ctx || !this.fadeGain || !this.audioEl) return;
    const now = this.engine.ctx.currentTime;
    if (this._fadeOutTimer) {
      clearTimeout(this._fadeOutTimer);
      this._fadeOutTimer = null;
    }

    if (muted) {
      const fadeOut = Math.max(0.08, Number(this.config.music.fadeOutSec) || 0.45);
      this.fadeGain.gain.cancelScheduledValues(now);
      this.fadeGain.gain.setTargetAtTime(0.0001, now, fadeOut / 3);
      this._fadeOutTimer = setTimeout(
        () => {
          try {
            if (this.config.muted && this.audioEl && !this.audioEl.paused) {
              this.audioEl.pause();
            }
          } catch {
            // Yok say
          }
        },
        Math.round(fadeOut * 1000) + 120
      );
    } else if (this.engine.isRunning()) {
      this.start();
    }
  }

  /**
   * Patlatma durumuna göre filtre ve reverb hedefini günceller (müzik "nefes alır").
   * @param {'COLLAPSED'|'EXPLODING'|'EXPLODED'|'COLLAPSING'} state
   */
  setSceneState(state) {
    this._sceneState = state;
    this._applySceneTarget(false);
  }

  /**
   * Normalize kamera mesafesini (0=yakın, 1=uzak) filtre ve reverb'e hafifçe yansıtır.
   * @param {number} norm
   */
  setZoomNormalized(norm) {
    const clamped = Math.max(0, Math.min(1, Number(norm) || 0));
    if (Math.abs(clamped - this._zoomNorm) < 0.02) return;
    this._zoomNorm = clamped;
    this._applySceneTarget(false);
  }

  _applySceneTarget(immediate) {
    if (!this._connected || !this.engine.ctx || !this.lowpass || !this.engine.musicReverbSend) {
      return;
    }

    const m = this.config.music;
    const isOpen = this._sceneState === 'EXPLODED' || this._sceneState === 'EXPLODING';
    const baseCutoff = isOpen ? m.explodedCutoffHz : m.collapsedCutoffHz;
    const baseReverb = isOpen ? m.explodedReverbSend : m.collapsedReverbSend;

    // Yakınlaşınca hafif daha net/kuru, uzaklaşınca hafif daha geniş/reverb'lü
    const zoomOffset = (this._zoomNorm - 0.5) * 2; // -1..+1
    const targetCutoff = Math.max(
      300,
      Math.min(18000, baseCutoff + zoomOffset * (Number(m.zoomCutoffOffsetHz) || 0))
    );
    const targetReverb = Math.max(
      0,
      Math.min(1, baseReverb + zoomOffset * (Number(m.zoomReverbOffset) || 0))
    );

    if (
      !immediate &&
      Math.abs(targetCutoff - this._lastCutoff) < 25 &&
      Math.abs(targetReverb - this._lastReverb) < 0.008
    ) {
      return;
    }

    this._lastCutoff = targetCutoff;
    this._lastReverb = targetReverb;

    const now = this.engine.ctx.currentTime;
    const tc = immediate ? 0.02 : Math.max(0.15, (Number(m.transitionSec) || 1.7) / 3.2);

    this.lowpass.frequency.setTargetAtTime(targetCutoff, now, tc);
    this.engine.musicReverbSend.gain.setTargetAtTime(targetReverb, now, tc);
  }

  applyConfig(config) {
    this.config = config;
    this._applySceneTarget(false);
    this.setMuted(Boolean(config.muted));
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    if (this._fadeOutTimer) {
      clearTimeout(this._fadeOutTimer);
      this._fadeOutTimer = null;
    }
    try {
      this.audioEl?.pause();
      if (this.audioEl) this.audioEl.src = '';
    } catch {
      // Yok say
    }
    try {
      this.mediaSource?.disconnect();
      this.lowpass?.disconnect();
      this.fadeGain?.disconnect();
    } catch {
      // Yok say
    }
    this.audioEl = null;
    this.mediaSource = null;
    this.lowpass = null;
    this.fadeGain = null;
    this._connected = false;
  }
}
