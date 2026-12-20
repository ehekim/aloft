/**
 * Aloft — Prosedürel mekanik ses efektleri (Web Audio API).
 *
 * Karakter: temiz, kısa, yumuşak ve hissedilen mekanik doku
 * (sessiz anahtar, MagSafe oturması, hassas işlenmiş metal, TE düğmeleri).
 *
 * Her ses 3 katmandan oluşur:
 *  1) Transient: 1–3 ms bandpass'lı gürültü patlaması ("tik")
 *  2) Gövde: 30–80 ms hafif perde düşüşlü sinüs/üçgen ("tok")
 *  3) Metal halka: 2–3 harmonik olmayan kısmi ton, hızlı sönüm
 *
 * Tüm gürültü kaynakları engine.noiseBuffer'ı yeniden kullanır.
 * Eşzamanlı ses sayısı config.maxConcurrentVoices (varsayılan 6) ile sınırlıdır.
 */

import { onSound } from './events.js';
import { MATERIAL_PROFILES, PART_MATERIAL_MAP, PART_SIZE_PITCH } from './soundConfig.js';

const NOW_MS = () =>
  typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function screenXToPan(ekranX) {
  if (!Number.isFinite(ekranX)) return 0;
  return clamp((ekranX - 0.5) * 1.5, -0.85, 0.85);
}

export class SoundEffects {
  /**
   * @param {import('./audioEngine.js').AudioEngine} engine
   * @param {object} config
   */
  constructor(engine, config) {
    this.engine = engine;
    this.config = config;

    this._voiceEndTimes = [];
    this._unsubs = [];
    this._lastHoverAt = -Infinity;
    this._lastHoverId = null;
    this._lastZoomAt = -Infinity;
    this._lastHoldTickAt = -Infinity;
    this._lastHoldProgress = 0;
    this._lastHoldJest = '';
    this._pinRakeFiredForWave = new Set();
    this._lastSceneState = 'COLLAPSED';
    this._disposed = false;
  }

  /**
   * Olay veri yoluna bağlanır (idempotent).
   */
  bind() {
    if (this._unsubs.length > 0 || this._disposed) return;

    this._unsubs.push(
      onSound('hover:part', (d) => this.playHover(d?.id)),
      onSound('select', (d) => this.playSelect(d?.id)),
      onSound('back', () => this.playBack()),
      onSound('state', (d) => this.onSceneState(d?.state)),
      onSound('part:detach', (d) => this.playPartDetach(d?.id, d?.ekranX)),
      onSound('part:snap', (d) => this.playPartSnap(d?.id, d?.ekranX)),
      onSound('zoom:delta', (d) => this.playZoomDelta(d?.hiz ?? d?.speed ?? 0)),
      onSound('grab:start', (d) => this.playGrab(true, d?.eller ?? 1)),
      onSound('grab:end', (d) => this.playGrab(false, d?.eller ?? 1)),
      onSound('hand:found', () => this.playHandFound()),
      onSound('hand:lost', () => this.playHandLost()),
      onSound('hold:progress', (d) => this.playHoldProgress(d?.jest, d?.progress)),
      onSound('ui:click', () => this.playUiClick())
    );
  }

  applyConfig(config) {
    this.config = config;
  }

  _canPlay() {
    return (
      !this._disposed &&
      !this.config.muted &&
      this.engine.initialized &&
      this.engine.isRunning() &&
      this.engine.ctx &&
      this.engine.sfxBus
    );
  }

  _pruneVoices(now) {
    this._voiceEndTimes = this._voiceEndTimes.filter((t) => t > now);
  }

  getActiveVoiceCount() {
    const now = this.engine?.ctx ? this.engine.ctx.currentTime : 0;
    this._pruneVoices(now);
    return this._voiceEndTimes.length;
  }

  /**
   * Eşzamanlı ses sınırını kontrol eder ve slot ayırır.
   * @param {number} durationSec
   * @param {boolean} [priority=false]
   * @returns {boolean}
   */
  _reserveVoice(durationSec, priority = false) {
    const ctx = this.engine.ctx;
    const now = ctx.currentTime;
    const maxVoices = Math.max(1, Number(this.config.maxConcurrentVoices) || 6);
    this._pruneVoices(now);

    if (this._voiceEndTimes.length >= maxVoices) {
      if (!priority) return false;
      // Öncelikli seslerde en erken bitecek slotu bırak
      this._voiceEndTimes.sort((a, b) => a - b);
      this._voiceEndTimes.shift();
    }
    this._voiceEndTimes.push(now + Math.max(0.01, durationSec));
    return true;
  }

  _jitter() {
    const raw = Number(this.config.pitchJitter);
    const j = Math.max(0, Math.min(0.15, Number.isFinite(raw) ? raw : 0.03));
    return 1 + (Math.random() * 2 - 1) * j;
  }

  _getFx(name) {
    return (
      this.config.effects?.[name] || {
        gain: 0.25,
        pitch: 1.0,
        decay: 1.0,
        brightness: 1.0
      }
    );
  }

  _makeOutputBus(pan = 0, reverbMix = 1.0) {
    const ctx = this.engine.ctx;
    const gain = ctx.createGain();
    let tail = gain;

    if (typeof ctx.createStereoPanner === 'function' && Math.abs(pan) > 0.01) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = clamp(pan, -1, 1);
      gain.connect(panner);
      tail = panner;
    }

    tail.connect(this.engine.sfxBus);
    if (this.engine.sfxReverbSend && reverbMix > 0.01) {
      if (Math.abs(reverbMix - 1.0) > 0.05) {
        const revGain = ctx.createGain();
        revGain.gain.value = reverbMix;
        tail.connect(revGain);
        revGain.connect(this.engine.sfxReverbSend);
      } else {
        tail.connect(this.engine.sfxReverbSend);
      }
    }
    return gain;
  }

  /**
   * 3 katmanlı mekanik ses üretici.
   * @param {object} opts
   */
  _play3Layer({
    material = 'plastik',
    fxName = 'uiClick',
    startTime = null,
    pan = 0,
    gainScale = 1.0,
    pitchScale = 1.0,
    decayScale = 1.0,
    brightnessScale = 1.0,
    bodyFreqOverride = null,
    bodyEndFreqOverride = null,
    reverbMix = 1.0,
    priority = false,
    skipDuck = false
  }) {
    if (!this._canPlay()) return false;

    const profile = MATERIAL_PROFILES[material] || MATERIAL_PROFILES.plastik;
    const fx = this._getFx(fxName);
    const ctx = this.engine.ctx;
    const t0 = startTime !== null ? startTime : ctx.currentTime;

    const totalGain = clamp(fx.gain * gainScale, 0, 1.0);
    if (totalGain <= 0.002) return false;

    const pitch = clamp(fx.pitch * pitchScale * this._jitter(), 0.35, 3.0);
    const decay = clamp(fx.decay * decayScale, 0.25, 3.0);
    const bright = clamp(fx.brightness * brightnessScale, 0.35, 2.5);

    const estDuration = Math.max(
      profile.bodyDur * decay,
      profile.ringDur * decay,
      profile.doubleTransient ? (profile.doubleGapSec || 0.019) + 0.025 : 0.025
    );
    if (!this._reserveVoice(estDuration, priority)) return false;

    if (!skipDuck) {
      this.engine.duck();
    }

    const out = this._makeOutputBus(pan, reverbMix);
    out.gain.value = totalGain;

    // Katman 1: Transient (1–3 ms bandpass'lı gürültü patlaması)
    const playTransient = (offset, gMul, fMul) => {
      if (!this.engine.noiseBuffer) return;
      const src = ctx.createBufferSource();
      src.buffer = this.engine.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = clamp(profile.transientFreq * bright * fMul, 280, 14000);
      bp.Q.value = profile.transientQ;

      const tg = ctx.createGain();
      const dur = clamp(profile.transientDur * (0.7 + 0.3 * decay), 0.001, 0.008);
      const tStart = t0 + offset;
      tg.gain.setValueAtTime(0.0001, tStart);
      tg.gain.linearRampToValueAtTime(profile.transientGain * gMul, tStart + 0.0004);
      tg.gain.exponentialRampToValueAtTime(0.0001, tStart + dur);

      src.connect(bp);
      bp.connect(tg);
      tg.connect(out);

      const offsetSec = Math.random() * 0.5;
      src.start(tStart, offsetSec, dur + 0.004);
    };

    playTransient(0, 1.0, 1.0);
    if (profile.doubleTransient) {
      playTransient(profile.doubleGapSec || 0.019, 0.62, 0.88);
    }

    // Katman 2: Gövde (30–80 ms hafif perde düşüşlü sinüs/üçgen)
    if (profile.bodyGain > 0.01) {
      const osc = ctx.createOscillator();
      osc.type = profile.bodyType || 'sine';
      const fStart = clamp((bodyFreqOverride ?? profile.bodyFreq) * pitch, 45, 2200);
      const fEnd = clamp((bodyEndFreqOverride ?? profile.bodyEndFreq) * pitch, 38, 1800);
      const bodyDur = clamp(profile.bodyDur * decay, 0.012, 0.25);

      osc.frequency.setValueAtTime(fStart, t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(32, fEnd), t0 + bodyDur);

      const bg = ctx.createGain();
      bg.gain.setValueAtTime(0.0001, t0);
      bg.gain.linearRampToValueAtTime(profile.bodyGain, t0 + 0.002);
      bg.gain.exponentialRampToValueAtTime(0.0001, t0 + bodyDur);

      osc.connect(bg);
      bg.connect(out);
      osc.start(t0);
      osc.stop(t0 + bodyDur + 0.01);
    }

    // Katman 3: Metal halka (2–3 harmonik olmayan kısmi ton)
    if (profile.ringGain > 0.01 && Array.isArray(profile.ringFreqs)) {
      const ringDur = clamp(profile.ringDur * decay, 0.012, 0.3);
      const perPartialGain =
        (profile.ringGain / profile.ringFreqs.length) * clamp(bright, 0.6, 1.5);
      for (let i = 0; i < profile.ringFreqs.length; i++) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(
          clamp(profile.ringFreqs[i] * pitch * (0.98 + 0.04 * (i / 3)), 180, 12000),
          t0
        );
        const rg = ctx.createGain();
        rg.gain.setValueAtTime(0.0001, t0);
        rg.gain.linearRampToValueAtTime(perPartialGain, t0 + 0.0012);
        rg.gain.exponentialRampToValueAtTime(0.0001, t0 + ringDur * (1 - i * 0.14));

        osc.connect(rg);
        rg.connect(out);
        osc.start(t0);
        osc.stop(t0 + ringDur + 0.01);
      }
    }

    return true;
  }

  /**
   * 600 ms bandpass'lı hava swell'i (patlatma sırasında).
   */
  _playAirSwell(fxName = 'explodeUnlock') {
    if (!this._canPlay() || !this.engine.noiseBuffer) return false;
    const fx = this._getFx(fxName);
    const ctx = this.engine.ctx;
    const now = ctx.currentTime;
    const dur = clamp(0.6 * fx.decay, 0.2, 1.2);
    if (!this._reserveVoice(dur, true)) return false;

    const src = ctx.createBufferSource();
    src.buffer = this.engine.noiseBuffer;
    src.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.4;
    const bright = clamp(fx.brightness, 0.4, 2.0);
    bp.frequency.setValueAtTime(280 * bright, now);
    bp.frequency.exponentialRampToValueAtTime(2200 * bright, now + dur * 0.55);
    bp.frequency.exponentialRampToValueAtTime(640 * bright, now + dur);

    const g = ctx.createGain();
    const peak = clamp(fx.gain * 0.36, 0, 0.28);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peak, now + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    const out = this._makeOutputBus(0, 1.2);
    out.gain.value = 1.0;

    src.connect(bp);
    bp.connect(g);
    g.connect(out);
    src.start(now, Math.random() * 0.4);
    src.stop(now + dur + 0.02);
    return true;
  }

  playHover(id) {
    if (!id) {
      this._lastHoverId = null;
      return false;
    }
    const now = NOW_MS();
    // Aynı parçada tekrar çalma ve en fazla 60 ms'de bir detent tıkı
    if (id === this._lastHoverId || now - this._lastHoverAt < 60) return false;
    this._lastHoverId = id;
    this._lastHoverAt = now;

    const material = PART_MATERIAL_MAP[id] || 'plastik';
    return this._play3Layer({
      material,
      fxName: 'hover',
      gainScale: 0.72,
      decayScale: 0.58,
      reverbMix: 0.25,
      skipDuck: true
    });
  }

  playSelect(id) {
    if (!this._canPlay()) return false;
    const ctx = this.engine.ctx;
    const now = ctx.currentTime;
    const material = PART_MATERIAL_MAP[id] || 'shield_can';

    // Kilitlenme "klik-klak": 70 ms arayla iki tık, 220 Hz gövde
    const first = this._play3Layer({
      material,
      fxName: 'select',
      startTime: now,
      gainScale: 0.85,
      bodyFreqOverride: 245,
      bodyEndFreqOverride: 180,
      reverbMix: 0.55,
      priority: true
    });
    this._play3Layer({
      material: 'metal_pin',
      fxName: 'select',
      startTime: now + 0.07,
      gainScale: 1.0,
      bodyFreqOverride: 220,
      bodyEndFreqOverride: 132,
      decayScale: 1.05,
      reverbMix: 0.7,
      priority: true,
      skipDuck: true
    });
    return first;
  }

  playBack() {
    return this._play3Layer({
      material: 'plastik',
      fxName: 'back',
      bodyFreqOverride: 195,
      bodyEndFreqOverride: 130,
      decayScale: 0.8,
      reverbMix: 0.45,
      priority: true
    });
  }

  onSceneState(state) {
    if (!state || state === this._lastSceneState) return;
    this._lastSceneState = state;

    if (state === 'EXPLODING') {
      this._pinRakeFiredForWave.clear();
      this.playExplodeUnlock();
    } else if (state === 'COLLAPSED') {
      // Tüm parçalar yerine oturduktan sonra yumuşak bir kapanış "tok"u
      this._play3Layer({
        material: 'pcb',
        fxName: 'partSnap',
        gainScale: 0.92,
        bodyFreqOverride: 112,
        bodyEndFreqOverride: 68,
        decayScale: 1.35,
        reverbMix: 0.8,
        priority: true
      });
    } else if (state === 'EXPLODED') {
      this._pinRakeFiredForWave.clear();
    }
  }

  playExplodeUnlock() {
    const ok = this._play3Layer({
      material: 'usb_shell',
      fxName: 'explodeUnlock',
      bodyFreqOverride: 210,
      bodyEndFreqOverride: 118,
      reverbMix: 0.7,
      priority: true
    });
    this._playAirSwell('explodeUnlock');
    return ok;
  }

  playPartDetach(id, ekranX = 0.5) {
    if (id === 'pin_header_left' || id === 'pin_header_right') {
      if (this._pinRakeFiredForWave.has(id)) return false;
      this._pinRakeFiredForWave.add(id);
      return this.playPinRake(id === 'pin_header_left' ? -1 : 1);
    }

    const material = PART_MATERIAL_MAP[id] || 'plastik';
    const sizePitch = PART_SIZE_PITCH[id] || 1.0;
    return this._play3Layer({
      material,
      fxName: 'partDetach',
      pan: screenXToPan(ekranX),
      pitchScale: sizePitch,
      reverbMix: 0.65
    });
  }

  /**
   * 30 ayrı pin sesi yerine 8–12 hızlı tikle tarak gibi stereo süpürme.
   * @param {number} direction -1 (sol→sağ) veya 1 (sağ→sol)
   */
  playPinRake(direction = -1) {
    if (!this._canPlay()) return false;
    const ctx = this.engine.ctx;
    const now = ctx.currentTime;
    const count = 10;
    const stepSec = 0.022;

    // Tüm tarak için tek eşzamanlı slot rezerve et
    if (!this._reserveVoice(count * stepSec + 0.04, true)) return false;

    const fx = this._getFx('pinRake');
    this.engine.duck();

    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const pan = direction < 0 ? -0.75 + t * 1.15 : 0.75 - t * 1.15;
      const pitchScale = 0.92 + t * 0.28;
      // _play3Layer yerine slotu aşmamak için doğrudan katman üret
      this._playRakeTick(now + i * stepSec, pan, fx, pitchScale, 0.7 + 0.3 * Math.sin(t * Math.PI));
    }
    return true;
  }

  _playRakeTick(tStart, pan, fx, pitchScale, gainScale) {
    const ctx = this.engine.ctx;
    const profile = MATERIAL_PROFILES.metal_pin;
    const out = this._makeOutputBus(pan, 0.45);
    out.gain.value = clamp(fx.gain * gainScale * 0.65, 0, 0.65);

    if (this.engine.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.engine.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = clamp(profile.transientFreq * fx.brightness * pitchScale, 1200, 12000);
      bp.Q.value = 3.2;

      const tg = ctx.createGain();
      const dur = 0.0022;
      tg.gain.setValueAtTime(0.0001, tStart);
      tg.gain.linearRampToValueAtTime(0.85, tStart + 0.0004);
      tg.gain.exponentialRampToValueAtTime(0.0001, tStart + dur);

      src.connect(bp);
      bp.connect(tg);
      tg.connect(out);
      src.start(tStart, Math.random() * 0.4, dur + 0.003);
    }

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const f = clamp(2400 * fx.pitch * pitchScale * this._jitter(), 800, 9000);
    osc.frequency.setValueAtTime(f, tStart);
    const rg = ctx.createGain();
    const rDur = clamp(0.022 * fx.decay, 0.01, 0.06);
    rg.gain.setValueAtTime(0.0001, tStart);
    rg.gain.linearRampToValueAtTime(0.18, tStart + 0.001);
    rg.gain.exponentialRampToValueAtTime(0.0001, tStart + rDur);

    osc.connect(rg);
    rg.connect(out);
    osc.start(tStart);
    osc.stop(tStart + rDur + 0.005);
  }

  playPartSnap(id, ekranX = 0.5) {
    const material = PART_MATERIAL_MAP[id] || 'pcb';
    const sizePitch = PART_SIZE_PITCH[id] || 1.0;
    // Manyetik oturma: 90–140 Hz yumuşak tok, parça boyutuna göre perde
    const bodyFreq = clamp(102 * sizePitch, 90, 140);
    return this._play3Layer({
      material,
      fxName: 'partSnap',
      pan: screenXToPan(ekranX),
      bodyFreqOverride: bodyFreq,
      bodyEndFreqOverride: bodyFreq * 0.68,
      decayScale: 1.0,
      reverbMix: 0.5
    });
  }

  playZoomDelta(speed = 0) {
    const abs = Math.abs(Number(speed) || 0);
    if (abs < 0.01) return false;
    const now = NOW_MS();
    const minInterval = clamp(145 - abs * 85, 55, 145);
    if (now - this._lastZoomAt < minInterval) return false;
    this._lastZoomAt = now;

    const pitchScale = 0.94 + clamp(abs, 0, 1) * 0.22;
    return this._play3Layer({
      material: 'metal_pin',
      fxName: 'zoomTick',
      pitchScale,
      gainScale: 0.6 + clamp(abs, 0, 1) * 0.35,
      decayScale: 0.45,
      reverbMix: 0.15,
      skipDuck: true
    });
  }

  playGrab(isStart, handCount = 1) {
    if (!this._canPlay()) return false;
    const ctx = this.engine.ctx;
    const now = ctx.currentTime;
    const first = this._play3Layer({
      material: isStart ? 'usb_shell' : 'plastik',
      fxName: 'grab',
      startTime: now,
      bodyFreqOverride: isStart ? 235 : 165,
      bodyEndFreqOverride: isStart ? 155 : 110,
      decayScale: 0.72,
      reverbMix: 0.35
    });
    if (handCount >= 2) {
      // İki el zoom kilidinde çift tık
      this._play3Layer({
        material: 'metal_pin',
        fxName: 'grab',
        startTime: now + 0.055,
        bodyFreqOverride: isStart ? 310 : 195,
        bodyEndFreqOverride: isStart ? 210 : 130,
        decayScale: 0.65,
        reverbMix: 0.45,
        skipDuck: true
      });
    }
    return first;
  }

  playHoldProgress(jest, progress) {
    const p = Number(progress);
    if (!Number.isFinite(p) || p <= 0) {
      this._lastHoldProgress = 0;
      this._lastHoldJest = '';
      return false;
    }
    if (p >= 1) {
      if (this._lastHoldProgress < 1) {
        this._lastHoldProgress = 1;
        return this._play3Layer({
          material: 'buton',
          fxName: 'holdTick',
          gainScale: 1.4,
          pitchScale: 1.22,
          decayScale: 1.0,
          reverbMix: 0.5,
          priority: true
        });
      }
      return false;
    }

    const now = NOW_MS();
    // İlerleme 0 -> 1 yaklaştıkça çıtırtı sıklaşır (kurma mekanizması)
    const intervalMs = clamp(180 - p * 125, 50, 180);
    if (jest === this._lastHoldJest && now - this._lastHoldTickAt < intervalMs) {
      return false;
    }
    this._lastHoldJest = jest || '';
    this._lastHoldTickAt = now;
    this._lastHoldProgress = p;

    return this._play3Layer({
      material: 'metal_pin',
      fxName: 'holdTick',
      pitchScale: 0.85 + p * 0.45,
      gainScale: 0.58 + p * 0.42,
      decayScale: 0.42,
      reverbMix: 0.15,
      skipDuck: true
    });
  }

  playHandFound() {
    if (!this._canPlay()) return false;
    const ctx = this.engine.ctx;
    const now = ctx.currentTime;
    const ok = this._play3Layer({
      material: 'led',
      fxName: 'handFound',
      startTime: now,
      bodyFreqOverride: 320,
      bodyEndFreqOverride: 360,
      decayScale: 0.7,
      reverbMix: 0.35,
      skipDuck: true
    });
    this._play3Layer({
      material: 'led',
      fxName: 'handFound',
      startTime: now + 0.065,
      bodyFreqOverride: 440,
      bodyEndFreqOverride: 510,
      decayScale: 0.85,
      reverbMix: 0.45,
      skipDuck: true
    });
    return ok;
  }

  playHandLost() {
    if (!this._canPlay()) return false;
    const ctx = this.engine.ctx;
    const now = ctx.currentTime;
    const ok = this._play3Layer({
      material: 'plastik',
      fxName: 'handLost',
      startTime: now,
      bodyFreqOverride: 280,
      bodyEndFreqOverride: 220,
      decayScale: 0.7,
      reverbMix: 0.3,
      skipDuck: true
    });
    this._play3Layer({
      material: 'plastik',
      fxName: 'handLost',
      startTime: now + 0.07,
      bodyFreqOverride: 195,
      bodyEndFreqOverride: 140,
      decayScale: 0.8,
      reverbMix: 0.35,
      skipDuck: true
    });
    return ok;
  }

  playUiClick() {
    return this._play3Layer({
      material: 'buton',
      fxName: 'uiClick',
      decayScale: 0.72,
      reverbMix: 0.25,
      skipDuck: true
    });
  }

  /**
   * Ayar panelindeki "▶ Çal" butonları için tek efekt önizleme.
   * @param {string} effectName
   */
  preview(effectName) {
    switch (effectName) {
      case 'hover':
        this._lastHoverId = null;
        this._lastHoverAt = -Infinity;
        return this.playHover('shield_can');
      case 'select':
        return this.playSelect('main_module');
      case 'back':
        return this.playBack();
      case 'explodeUnlock':
        return this.playExplodeUnlock();
      case 'partDetach':
        return this.playPartDetach('shield_can', 0.5);
      case 'pinRake':
        return this.playPinRake(-1);
      case 'partSnap':
        return this.playPartSnap('pcb_board', 0.5);
      case 'zoomTick':
        this._lastZoomAt = -Infinity;
        return this.playZoomDelta(0.5);
      case 'grab':
        return this.playGrab(true, 1);
      case 'holdTick':
        this._lastHoldTickAt = -Infinity;
        return this.playHoldProgress('preview', 0.7);
      case 'handFound':
        return this.playHandFound();
      case 'handLost':
        return this.playHandLost();
      case 'uiClick':
      default:
        return this.playUiClick();
    }
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    for (const unsub of this._unsubs) {
      try {
        unsub();
      } catch {
        // Yok say
      }
    }
    this._unsubs = [];
    this._voiceEndTimes = [];
  }
}
