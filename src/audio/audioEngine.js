/**
 * Aloft — Merkezi Web Audio motoru.
 *
 * Tek AudioContext üzerinde:
 *  - masterGain -> DynamicsCompressorNode (yumuşak limiter) -> AnalyserNode -> destination
 *  - musicBus -> duckGain -> masterGain
 *  - sfxBus -> masterGain
 *  - musicReverbSend / sfxReverbSend -> ConvolverNode (~4 sn sönümlü stereo IR) -> reverbReturn -> masterGain
 *  - Tek bir önceden üretilmiş beyaz gürültü AudioBuffer'ı (her seste yeniden üretilmez)
 */

export class AudioEngine {
  /**
   * @param {object} config - soundConfig nesnesi
   */
  constructor(config) {
    this.config = config;
    this.ctx = null;
    this.initialized = false;
    this.disposed = false;

    this.masterGain = null;
    this.limiter = null;
    this.analyser = null;
    this.musicBus = null;
    this.duckGain = null;
    this.sfxBus = null;
    this.musicReverbSend = null;
    this.sfxReverbSend = null;
    this.convolver = null;
    this.reverbReturn = null;
    this.noiseBuffer = null;

    this._meterSamples = null;
    this._lastReverbKey = '';
    this._peakHold = 0;
    this._peakHoldAt = 0;
    this._stateListeners = new Set();
    this._lastDuckAt = 0;
  }

  /**
   * AudioContext durum değişimini dinler.
   * @param {(state: string) => void} fn
   * @returns {() => void}
   */
  onStateChange(fn) {
    this._stateListeners.add(fn);
    return () => this._stateListeners.delete(fn);
  }

  _notifyState() {
    const state = this.getState();
    for (const fn of this._stateListeners) {
      try {
        fn(state);
      } catch {
        // Listener hatası motoru durdurmasın
      }
    }
  }

  getState() {
    return this.ctx ? this.ctx.state : 'uninitialized';
  }

  isRunning() {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  /**
   * Ses grafiğini kurar (idempotent).
   * @returns {boolean}
   */
  init() {
    if (this.initialized || this.disposed) return this.initialized;
    const AudioCtx =
      typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;
    if (!AudioCtx) return false;

    try {
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });
    } catch {
      return false;
    }

    const ctx = this.ctx;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.config.muted ? 0 : this.config.masterGain;

    // Yumuşak limiter
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -6;
    this.limiter.knee.value = 6;
    this.limiter.ratio.value = 12;
    this.limiter.attack.value = 0.003;
    this.limiter.release.value = 0.15;

    // Tepe seviye göstergesi için hafif AnalyserNode
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.smoothingTimeConstant = 0;
    this._meterSamples = new Float32Array(this.analyser.fftSize);

    // Veri yolları
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.config.musicGain;

    this.duckGain = ctx.createGain();
    this.duckGain.gain.value = 1.0;

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = this.config.sfxGain;

    // Ortak reverb send
    this.musicReverbSend = ctx.createGain();
    this.musicReverbSend.gain.value = this.config.music.collapsedReverbSend;

    this.sfxReverbSend = ctx.createGain();
    this.sfxReverbSend.gain.value = this.config.reverb.sfxSend;

    this.convolver = ctx.createConvolver();
    this.convolver.normalize = true;

    this.reverbReturn = ctx.createGain();
    this.reverbReturn.gain.value = this.config.reverb.returnGain;

    // Bağlantılar
    this.musicBus.connect(this.duckGain);
    this.duckGain.connect(this.masterGain);

    this.sfxBus.connect(this.masterGain);

    this.musicReverbSend.connect(this.convolver);
    this.sfxReverbSend.connect(this.convolver);
    this.convolver.connect(this.reverbReturn);
    this.reverbReturn.connect(this.masterGain);

    this.masterGain.connect(this.limiter);
    this.limiter.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    // Paylaşımlı beyaz gürültü tamponu (1 saniye)
    this.noiseBuffer = this._createNoiseBuffer(1.0);

    // Stereo sönümlü impulse response (~4 sn)
    this.rebuildReverb(true);

    ctx.addEventListener('statechange', () => this._notifyState());

    this.initialized = true;
    this._notifyState();
    return true;
  }

  /**
   * Kullanıcı etkileşiminde AudioContext'i başlatır / devam ettirir.
   * @returns {Promise<boolean>}
   */
  async resume() {
    if (this.disposed) return false;
    if (!this.initialized && !this.init()) return false;
    if (!this.ctx) return false;
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        return false;
      }
    }
    this._notifyState();
    return this.ctx.state === 'running';
  }

  _createNoiseBuffer(durationSec) {
    const ctx = this.ctx;
    const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /**
   * Yüksek frekansları yumuşatılmış, stereo sönümlü gürültü IR'ı üretir.
   * @param {boolean} [force]
   */
  rebuildReverb(force = false) {
    if (!this.ctx || !this.convolver) return;
    const decaySec = Math.max(0.5, Math.min(8.0, Number(this.config.reverb.decaySec) || 4.0));
    const dampingHz = Math.max(600, Math.min(14000, Number(this.config.reverb.dampingHz) || 3200));
    const key = `${decaySec.toFixed(2)}:${Math.round(dampingHz)}`;
    if (!force && key === this._lastReverbKey) return;
    this._lastReverbKey = key;

    const sampleRate = this.ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * decaySec));
    const ir = this.ctx.createBuffer(2, length, sampleRate);

    // Basit tek kutuplu alçak geçiren katsayısı (yüksek frekans yumuşatma)
    const lpAlpha = 1 - Math.exp((-2 * Math.PI * dampingHz) / sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const out = ir.getChannelData(ch);
      let prev = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        // Doğal üstel sönüm + çok kısa başlangıç yumuşaması (pre-delay hissi)
        const fadeIn = i < 64 ? i / 64 : 1;
        const env = fadeIn * Math.pow(1 - t, 2.8) * Math.exp(-t * 3.0);
        const white = Math.random() * 2 - 1;
        // Sönüm ilerledikçe yüksek frekanslar daha da yumuşasın
        const dynAlpha = lpAlpha * (1 - 0.65 * t);
        prev += dynAlpha * (white - prev);
        out[i] = prev * env;
      }
    }

    this.convolver.buffer = ir;
  }

  /**
   * Yapılandırma değiştiğinde ses seviyelerini ve reverb'i uygular.
   * @param {object} config
   * @param {boolean} [rebuildIr]
   */
  applyConfig(config, rebuildIr = false) {
    this.config = config;
    if (!this.initialized || !this.ctx) return;

    const now = this.ctx.currentTime;
    const targetMaster = config.muted ? 0 : Math.max(0, Math.min(1.5, config.masterGain));
    this.masterGain.gain.setTargetAtTime(targetMaster, now, 0.04);
    this.musicBus.gain.setTargetAtTime(Math.max(0, Math.min(1.2, config.musicGain)), now, 0.05);
    this.sfxBus.gain.setTargetAtTime(Math.max(0, Math.min(1.5, config.sfxGain)), now, 0.04);
    this.reverbReturn.gain.setTargetAtTime(
      Math.max(0, Math.min(1.2, config.reverb.returnGain)),
      now,
      0.08
    );
    this.sfxReverbSend.gain.setTargetAtTime(
      Math.max(0, Math.min(1.0, config.reverb.sfxSend)),
      now,
      0.08
    );

    if (rebuildIr) {
      this.rebuildReverb(false);
    }
  }

  /**
   * Efekt tetiklendiğinde müziği kısa süre aşağı çeker (ducking).
   */
  duck() {
    if (!this.initialized || !this.ctx || !this.duckGain) return;
    const amountDb = Number(this.config.ducking?.amountDb) || 0;
    if (amountDb <= 0.05) return;

    const now = this.ctx.currentTime;
    // Çok sık duck planlamayı engelle
    if (now - this._lastDuckAt < 0.06) return;
    this._lastDuckAt = now;

    const attack = Math.max(0.02, Number(this.config.ducking.attackSec) || 0.15);
    const release = Math.max(0.08, Number(this.config.ducking.releaseSec) || 0.6);
    const targetLinear = Math.pow(10, -Math.min(12, amountDb) / 20);

    const param = this.duckGain.gain;
    param.cancelScheduledValues(now);
    param.setTargetAtTime(targetLinear, now, attack / 3);
    param.setTargetAtTime(1.0, now + attack, release / 3);
  }

  /**
   * Canlı master tepe seviyesini okur (yalnızca ayar paneli açıkken çağrılmalı).
   * @returns {{ peak: number, db: number, holdDb: number, clipping: boolean }}
   */
  getPeakMeter() {
    if (!this.analyser || !this._meterSamples || !this.isRunning()) {
      return { peak: 0, db: -60, holdDb: -60, clipping: false };
    }
    this.analyser.getFloatTimeDomainData(this._meterSamples);
    let peak = 0;
    const buf = this._meterSamples;
    for (let i = 0; i < buf.length; i++) {
      const a = Math.abs(buf[i]);
      if (a > peak) peak = a;
    }

    const now = performance.now();
    if (peak >= this._peakHold || now - this._peakHoldAt > 1200) {
      this._peakHold = peak;
      this._peakHoldAt = now;
    } else {
      this._peakHold = Math.max(peak, this._peakHold * 0.96);
    }

    const db = peak > 1e-5 ? Math.max(-60, 20 * Math.log10(peak)) : -60;
    const holdDb = this._peakHold > 1e-5 ? Math.max(-60, 20 * Math.log10(this._peakHold)) : -60;
    const clipping = peak >= 0.98;
    return { peak, db, holdDb, clipping };
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this._stateListeners.clear();
    try {
      this.masterGain?.disconnect();
      this.limiter?.disconnect();
      this.analyser?.disconnect();
      this.musicBus?.disconnect();
      this.duckGain?.disconnect();
      this.sfxBus?.disconnect();
      this.musicReverbSend?.disconnect();
      this.sfxReverbSend?.disconnect();
      this.convolver?.disconnect();
      this.reverbReturn?.disconnect();
    } catch {
      // Yok say
    }
    if (this.ctx) {
      try {
        this.ctx.close();
      } catch {
        // Yok say
      }
      this.ctx = null;
    }
    this.initialized = false;
  }
}
