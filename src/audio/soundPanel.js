/**
 * Anatome — Canlı ses ayar paneli (T tuşu ile açılır/kapanır).
 *
 * - Her efekt için "▶ Çal" önizleme butonu ve Ses/Perde/Sönüm/Parlaklık sürgüleri
 * - Müzik filtre aralıkları, reverb boyutu/miktarı ve ducking parametreleri
 * - Canlı master tepe seviye göstergesi + clipping uyarısı (yalnızca açıkken rAF çalışır)
 * - Ayarları JSON olarak kopyalama ve varsayılanlara sıfırlama
 */

import { EFFECT_META } from './soundConfig.js';

function createSliderRow({ label, min, max, step, value, format, onInput }) {
  const row = document.createElement('label');
  row.className = 'sp-row';

  const nameEl = document.createElement('span');
  nameEl.className = 'sp-label';
  nameEl.textContent = label;

  const input = document.createElement('input');
  input.type = 'range';
  input.className = 'sp-range';
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(value);

  const valEl = document.createElement('span');
  valEl.className = 'sp-val';
  valEl.textContent = format ? format(value) : String(value);

  input.addEventListener('input', () => {
    const num = Number(input.value);
    valEl.textContent = format ? format(num) : String(num);
    onInput(num);
  });

  row.append(nameEl, input, valEl);
  return {
    el: row,
    setValue(v) {
      input.value = String(v);
      valEl.textContent = format ? format(v) : String(v);
    },
  };
}

export class SoundPanel {
  /**
   * @param {object} opts
   * @param {object} opts.config
   * @param {import('./audioEngine.js').AudioEngine} opts.engine
   * @param {import('./sfx.js').SoundEffects} opts.sfx
   * @param {(config: object, rebuildIr?: boolean) => void} opts.onChange
   * @param {() => object} opts.onReset
   * @param {() => Promise<boolean>} opts.onUnlock
   */
  constructor({ config, engine, sfx, onChange, onReset, onUnlock }) {
    this.config = config;
    this.engine = engine;
    this.sfx = sfx;
    this.onChange = onChange;
    this.onReset = onReset;
    this.onUnlock = onUnlock;

    this.isOpen = false;
    this._rafId = null;
    this._clipUntilMs = 0;
    this._controls = [];

    this._buildDOM();
    document.body.appendChild(this.root);
  }

  _buildDOM() {
    const root = document.createElement('aside');
    root.className = 'sound-panel';
    root.setAttribute('aria-label', 'Ses ayar paneli');
    root.hidden = true;

    // Başlık
    const header = document.createElement('div');
    header.className = 'sp-header';
    const title = document.createElement('div');
    title.className = 'sp-title';
    title.textContent = 'Ses Ayarları (T)';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'sp-icon-btn';
    closeBtn.textContent = '×';
    closeBtn.title = 'Kapat (T)';
    closeBtn.addEventListener('click', () => this.close());
    header.append(title, closeBtn);

    // Canlı master tepe göstergesi
    const meterWrap = document.createElement('div');
    meterWrap.className = 'sp-meter';

    const meterTop = document.createElement('div');
    meterTop.className = 'sp-meter-top';
    const meterTitle = document.createElement('span');
    meterTitle.textContent = 'Master Tepe';
    this._meterDbEl = document.createElement('span');
    this._meterDbEl.className = 'sp-meter-db';
    this._meterDbEl.textContent = '-60.0 dB';
    this._clipBadgeEl = document.createElement('span');
    this._clipBadgeEl.className = 'sp-clip';
    this._clipBadgeEl.textContent = 'CLIP';
    meterTop.append(meterTitle, this._meterDbEl, this._clipBadgeEl);

    const meterTrack = document.createElement('div');
    meterTrack.className = 'sp-meter-track';
    this._meterFillEl = document.createElement('div');
    this._meterFillEl.className = 'sp-meter-fill';
    this._meterHoldEl = document.createElement('div');
    this._meterHoldEl.className = 'sp-meter-hold';
    meterTrack.append(this._meterFillEl, this._meterHoldEl);
    meterWrap.append(meterTop, meterTrack);

    // Kaydırılabilir gövde
    this._bodyEl = document.createElement('div');
    this._bodyEl.className = 'sp-body';

    // Alt aksiyonlar
    const footer = document.createElement('div');
    footer.className = 'sp-footer';

    this._copyBtn = document.createElement('button');
    this._copyBtn.type = 'button';
    this._copyBtn.className = 'sp-action-btn sp-action-primary';
    this._copyBtn.textContent = 'Ayarları JSON Kopyala';
    this._copyBtn.addEventListener('click', () => this._copyJson());

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'sp-action-btn';
    resetBtn.textContent = 'Sıfırla';
    resetBtn.addEventListener('click', () => {
      this.config = this.onReset();
      this._renderBody();
    });

    footer.append(this._copyBtn, resetBtn);

    root.append(header, meterWrap, this._bodyEl, footer);
    this.root = root;

    this._renderBody();
  }

  _section(title) {
    const sec = document.createElement('section');
    sec.className = 'sp-section';
    const h = document.createElement('h3');
    h.className = 'sp-section-title';
    h.textContent = title;
    sec.appendChild(h);
    return sec;
  }

  _renderBody() {
    this._bodyEl.innerHTML = '';
    this._controls = [];
    const cfg = this.config;

    const notify = (rebuildIr = false) => this.onChange(cfg, rebuildIr);

    // 1. Genel Seviyeler
    const secGlobal = this._section('Genel Seviyeler');
    secGlobal.append(
      createSliderRow({
        label: 'Master',
        min: 0,
        max: 1.2,
        step: 0.01,
        value: cfg.masterGain,
        format: (v) => v.toFixed(2),
        onInput: (v) => {
          cfg.masterGain = v;
          notify();
        },
      }).el,
      createSliderRow({
        label: 'Müzik',
        min: 0,
        max: 1.0,
        step: 0.01,
        value: cfg.musicGain,
        format: (v) => v.toFixed(2),
        onInput: (v) => {
          cfg.musicGain = v;
          notify();
        },
      }).el,
      createSliderRow({
        label: 'Efektler',
        min: 0,
        max: 1.4,
        step: 0.01,
        value: cfg.sfxGain,
        format: (v) => v.toFixed(2),
        onInput: (v) => {
          cfg.sfxGain = v;
          notify();
        },
      }).el
    );
    this._bodyEl.appendChild(secGlobal);

    // 2. Müzik Filtre & Nefes
    const secMusic = this._section('Müzik Filtre & Sahne Tepkisi');
    const rndRow = document.createElement('label');
    rndRow.className = 'sp-check-row';
    const rndInput = document.createElement('input');
    rndInput.type = 'checkbox';
    rndInput.checked = Boolean(cfg.music.randomStart);
    rndInput.addEventListener('change', () => {
      cfg.music.randomStart = rndInput.checked;
      notify();
    });
    const rndSpan = document.createElement('span');
    rndSpan.textContent = 'Rastgele başlangıç ofseti';
    rndRow.append(rndInput, rndSpan);

    secMusic.append(
      rndRow,
      createSliderRow({
        label: 'Kapalı LPF',
        min: 400,
        max: 6000,
        step: 50,
        value: cfg.music.collapsedCutoffHz,
        format: (v) => `${Math.round(v)} Hz`,
        onInput: (v) => {
          cfg.music.collapsedCutoffHz = v;
          notify();
        },
      }).el,
      createSliderRow({
        label: 'Açık LPF',
        min: 2000,
        max: 16000,
        step: 100,
        value: cfg.music.explodedCutoffHz,
        format: (v) => `${Math.round(v)} Hz`,
        onInput: (v) => {
          cfg.music.explodedCutoffHz = v;
          notify();
        },
      }).el,
      createSliderRow({
        label: 'Kapalı Rev',
        min: 0,
        max: 0.9,
        step: 0.01,
        value: cfg.music.collapsedReverbSend,
        format: (v) => v.toFixed(2),
        onInput: (v) => {
          cfg.music.collapsedReverbSend = v;
          notify();
        },
      }).el,
      createSliderRow({
        label: 'Açık Rev',
        min: 0,
        max: 0.9,
        step: 0.01,
        value: cfg.music.explodedReverbSend,
        format: (v) => v.toFixed(2),
        onInput: (v) => {
          cfg.music.explodedReverbSend = v;
          notify();
        },
      }).el,
      createSliderRow({
        label: 'Geçiş',
        min: 0.3,
        max: 4.0,
        step: 0.1,
        value: cfg.music.transitionSec,
        format: (v) => `${v.toFixed(1)} s`,
        onInput: (v) => {
          cfg.music.transitionSec = v;
          notify();
        },
      }).el
    );
    this._bodyEl.appendChild(secMusic);

    // 3. Reverb & Ducking
    const secRev = this._section('Reverb & Ducking');
    secRev.append(
      createSliderRow({
        label: 'Rev Boyut',
        min: 0.8,
        max: 7.0,
        step: 0.1,
        value: cfg.reverb.decaySec,
        format: (v) => `${v.toFixed(1)} s`,
        onInput: (v) => {
          cfg.reverb.decaySec = v;
          notify(true);
        },
      }).el,
      createSliderRow({
        label: 'Rev Damping',
        min: 800,
        max: 10000,
        step: 100,
        value: cfg.reverb.dampingHz,
        format: (v) => `${Math.round(v)} Hz`,
        onInput: (v) => {
          cfg.reverb.dampingHz = v;
          notify(true);
        },
      }).el,
      createSliderRow({
        label: 'Rev Dönüş',
        min: 0,
        max: 1.0,
        step: 0.01,
        value: cfg.reverb.returnGain,
        format: (v) => v.toFixed(2),
        onInput: (v) => {
          cfg.reverb.returnGain = v;
          notify();
        },
      }).el,
      createSliderRow({
        label: 'SFX Rev',
        min: 0,
        max: 0.8,
        step: 0.01,
        value: cfg.reverb.sfxSend,
        format: (v) => v.toFixed(2),
        onInput: (v) => {
          cfg.reverb.sfxSend = v;
          notify();
        },
      }).el,
      createSliderRow({
        label: 'Ducking',
        min: 0,
        max: 9,
        step: 0.5,
        value: cfg.ducking.amountDb,
        format: (v) => `-${v.toFixed(1)} dB`,
        onInput: (v) => {
          cfg.ducking.amountDb = v;
          notify();
        },
      }).el,
      createSliderRow({
        label: 'Duck Atk',
        min: 0.03,
        max: 0.5,
        step: 0.01,
        value: cfg.ducking.attackSec,
        format: (v) => `${Math.round(v * 1000)} ms`,
        onInput: (v) => {
          cfg.ducking.attackSec = v;
          notify();
        },
      }).el,
      createSliderRow({
        label: 'Duck Rel',
        min: 0.15,
        max: 1.5,
        step: 0.05,
        value: cfg.ducking.releaseSec,
        format: (v) => `${Math.round(v * 1000)} ms`,
        onInput: (v) => {
          cfg.ducking.releaseSec = v;
          notify();
        },
      }).el
    );
    this._bodyEl.appendChild(secRev);

    // 4. Efekt Ayarları (13 efekt)
    const secFx = this._section('Mekanik Efektler');
    for (const [fxKey, meta] of Object.entries(EFFECT_META)) {
      const fx = cfg.effects[fxKey];
      if (!fx) continue;

      const card = document.createElement('div');
      card.className = 'sp-fx-card';

      const head = document.createElement('div');
      head.className = 'sp-fx-head';

      const fxName = document.createElement('span');
      fxName.className = 'sp-fx-name';
      fxName.textContent = meta.label;

      const playBtn = document.createElement('button');
      playBtn.type = 'button';
      playBtn.className = 'sp-play-btn';
      playBtn.textContent = '▶ Çal';
      playBtn.addEventListener('click', async () => {
        await this.onUnlock?.();
        this.sfx.preview(fxKey);
      });

      head.append(fxName, playBtn);
      card.append(
        head,
        createSliderRow({
          label: 'Ses',
          min: 0,
          max: 1.0,
          step: 0.01,
          value: fx.gain,
          format: (v) => v.toFixed(2),
          onInput: (v) => {
            fx.gain = v;
            notify();
          },
        }).el,
        createSliderRow({
          label: 'Perde',
          min: 0.5,
          max: 1.8,
          step: 0.02,
          value: fx.pitch,
          format: (v) => `${v.toFixed(2)}×`,
          onInput: (v) => {
            fx.pitch = v;
            notify();
          },
        }).el,
        createSliderRow({
          label: 'Sönüm',
          min: 0.3,
          max: 2.0,
          step: 0.05,
          value: fx.decay,
          format: (v) => `${v.toFixed(2)}×`,
          onInput: (v) => {
            fx.decay = v;
            notify();
          },
        }).el,
        createSliderRow({
          label: 'Parlaklık',
          min: 0.4,
          max: 2.0,
          step: 0.05,
          value: fx.brightness,
          format: (v) => `${v.toFixed(2)}×`,
          onInput: (v) => {
            fx.brightness = v;
            notify();
          },
        }).el
      );

      secFx.appendChild(card);
    }
    this._bodyEl.appendChild(secFx);
  }

  async _copyJson() {
    const json = JSON.stringify(this.config, null, 2);
    let copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(json);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      const ta = document.createElement('textarea');
      ta.value = json;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        copied = document.execCommand('copy');
      } catch {
        copied = false;
      }
      ta.remove();
    }

    this._copyBtn.textContent = copied ? '✓ Kopyalandı!' : 'Kopyalanamadı';
    setTimeout(() => {
      if (this._copyBtn) {
        this._copyBtn.textContent = 'Ayarları JSON Kopyala';
      }
    }, 1800);
  }

  _startMeter() {
    if (this._rafId !== null) return;
    const tick = () => {
      if (!this.isOpen) {
        this._rafId = null;
        return;
      }
      const { db, holdDb, clipping } = this.engine.getPeakMeter();
      const pct = Math.max(0, Math.min(100, ((db + 60) / 60) * 100));
      const holdPct = Math.max(0, Math.min(100, ((holdDb + 60) / 60) * 100));
      this._meterFillEl.style.width = `${pct.toFixed(1)}%`;
      this._meterHoldEl.style.left = `${holdPct.toFixed(1)}%`;
      this._meterDbEl.textContent = `${db.toFixed(1)} dB`;

      const now = performance.now();
      if (clipping) {
        this._clipUntilMs = now + 900;
      }
      this._clipBadgeEl.classList.toggle('is-clip', now < this._clipUntilMs);

      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);
  }

  _stopMeter() {
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  syncConfig(config) {
    this.config = config;
    this._renderBody();
  }

  open() {
    if (this.isOpen) return;
    this.isOpen = true;
    this.root.hidden = false;
    this._startMeter();
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.hidden = true;
    this._stopMeter();
  }

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }

  dispose() {
    this._stopMeter();
    this.root?.remove();
  }
}
