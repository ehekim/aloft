/**
 * Aloft — Okul Ayar Modu (`?tune=1`) World-Space VR Paneli ve Oturum Sonu QR/URL Özeti
 *
 * - Yalnızca `?tune=1` olduğunda `main.js` tarafından dinamik `import()` edilir.
 * - Panel kapalıyken çizim ve raycast yapmaz (maliyeti sıfıra yakındır).
 * - Sol el avucunu kameraya ~280 ms dönük tutunca açılır; `Kapat` düğmesi veya
 *   panel dışına pinch ile kapanır.
 * - Oturum sonunda masaüstünde aktif ayarların kısa URL'sini ve QR kodunu gösterir.
 */

import * as THREE from 'three';
import {
  TUNE_DEFAULTS,
  formatActiveTuneSummary,
  buildTuneUrl
} from '../config/tuneConfig.js';
import { generateQrMatrix } from '../benchmark/metrics.js';

const PANEL_W_PX = 960;
const PANEL_H_PX = 680;
const PANEL_W_M = 0.66;
const PANEL_H_M = 0.468;

const BADGE_W_PX = 768;
const BADGE_H_PX = 72;
const BADGE_W_M = 0.46;
const BADGE_H_M = 0.044;

const RING_SIZE = 120;
const PALM_OPEN_HOLD_MS = 280;
const PALM_CHECK_INTERVAL_MS = 100;
const TELEMETRY_REDRAW_MS = 250; // 4 Hz

const OPTION_ROWS = [
  {
    label: 'Işın',
    key: 'ray',
    options: [
      { label: 'target', value: 'target' },
      { label: 'tip', value: 'tip' }
    ]
  },
  {
    label: 'Pinch',
    key: 'pinch',
    options: [
      { label: 'native', value: 'native' },
      { label: 'metric', value: 'metric' }
    ]
  },
  {
    label: 'Pinch cm',
    key: 'pinchPair',
    options: [
      { label: '1.2 / 2.5', value: [1.2, 2.5] },
      { label: '1.5 / 3.0', value: [1.5, 3.0] },
      { label: '2.0 / 4.0', value: [2.0, 4.0] }
    ]
  },
  {
    label: 'Etiket',
    key: 'label',
    options: [
      { label: '0.8', value: 0.8 },
      { label: '1.0', value: 1.0 },
      { label: '1.25', value: 1.25 },
      { label: '1.5', value: 1.5 }
    ]
  },
  {
    label: 'Hover',
    key: 'hover',
    options: [
      { label: '1.0', value: 1.0 },
      { label: '1.5', value: 1.5 },
      { label: '2.0', value: 2.0 }
    ]
  },
  {
    label: 'Foveation',
    key: 'foveation',
    options: [
      { label: '0.0', value: 0 },
      { label: '0.5', value: 0.5 },
      { label: '1.0', value: 1 }
    ]
  },
  {
    label: 'Cooldown',
    key: 'cooldown',
    options: [
      { label: '0 ms', value: 0 },
      { label: '250 ms', value: 250 },
      { label: '500 ms', value: 500 }
    ]
  },
  {
    label: 'Hedef Hz',
    key: 'hz',
    options: [
      { label: 'Oto', value: null },
      { label: '72', value: 72 },
      { label: '90', value: 90 },
      { label: '120', value: 120 }
    ]
  },
  {
    label: 'Scale*',
    key: 'scale',
    options: [
      { label: '0.7', value: 0.7 },
      { label: '0.85', value: 0.85 },
      { label: '1.0', value: 1.0 }
    ]
  }
];

function buildButtonLayout() {
  const buttons = [];
  const startY = 170;
  const rowH = 50;
  const btnX0 = 216;
  const gap = 14;
  const areaW = PANEL_W_PX - btnX0 - 36;

  for (let r = 0; r < OPTION_ROWS.length; r++) {
    const row = OPTION_ROWS[r];
    const y = startY + r * rowH;
    const count = row.options.length;
    const btnW = Math.floor((areaW - gap * (count - 1)) / Math.max(1, count));
    for (let i = 0; i < count; i++) {
      const opt = row.options[i];
      buttons.push({
        x: btnX0 + i * (btnW + gap),
        y,
        w: btnW,
        h: 38,
        action: 'option',
        key: row.key,
        value: opt.value,
        label: opt.label
      });
    }
  }

  // Kapat düğmesi (sağ üst)
  buttons.push({
    x: PANEL_W_PX - 156,
    y: 26,
    w: 122,
    h: 44,
    action: 'close',
    key: null,
    value: null,
    label: 'Kapat'
  });

  return buttons;
}

function isOptionActive(values, btn) {
  if (btn.key === 'pinchPair') {
    return (
      Math.abs(Number(values.pinchClose) - btn.value[0]) < 1e-3 &&
      Math.abs(Number(values.pinchOpen) - btn.value[1]) < 1e-3
    );
  }
  return values[btn.key] === btn.value;
}

function makeCanvas(w, h) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return { width: w, height: h, getContext: () => null };
  }
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  if (typeof c.getContext !== 'function') {
    c.getContext = () => null;
  }
  return c;
}

export class VRTuneUI {
  /**
   * @param {THREE.Scene} scene
   * @param {object} [opts]
   * @param {object} [opts.initialValues]
   * @param {(key: string, value: any) => void} [opts.onOptionChange]
   */
  constructor(scene, { initialValues = TUNE_DEFAULTS, onOptionChange = null } = {}) {
    this.scene = scene;
    this.values = { ...TUNE_DEFAULTS, ...initialValues };
    this.onOptionChange = onOptionChange;
    this.isOpen = false;
    this._sessionActive = false;

    // 0-allocation kare süresi dairesel tamponu
    this._dtRing = new Float32Array(RING_SIZE);
    this._dtWrite = 0;
    this._dtCount = 0;
    this._scratchSort = new Float32Array(RING_SIZE);

    this._lastHandStatus = { leftFound: false, rightFound: false, leftPalmFacing: false };
    this._palmHoldMs = 0;
    this._lastPalmCheckMs = -Infinity;
    this._lastTelemetryDrawMs = -Infinity;
    this._palmArmed = true;

    this._buttons = buildButtonLayout();
    this._raycaster = new THREE.Raycaster();
    this._camPos = new THREE.Vector3();
    this._camFwd = new THREE.Vector3();

    this.group = new THREE.Group();
    this.group.name = '__xr_tune_ui__';
    this.group.visible = false;

    // A) Küçük "Ayarlar aktif" rozet şeridi
    this._badgeCanvas = makeCanvas(BADGE_W_PX, BADGE_H_PX);
    this._badgeCtx = this._badgeCanvas.getContext('2d');
    this._badgeTex = new THREE.CanvasTexture(this._badgeCanvas);
    this._badgeTex.colorSpace = THREE.SRGBColorSpace;
    this._badgeMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(BADGE_W_M, BADGE_H_M),
      new THREE.MeshBasicMaterial({ map: this._badgeTex, transparent: true, depthTest: false })
    );
    this._badgeMesh.position.set(0, 1.52, -0.78);
    this._badgeMesh.renderOrder = 999;
    this._badgeMesh.visible = false;
    this.group.add(this._badgeMesh);

    // B) World-space ayar paneli (başlangıçta kapalı)
    this._panelCanvas = makeCanvas(PANEL_W_PX, PANEL_H_PX);
    this._panelCtx = this._panelCanvas.getContext('2d');
    this._panelTex = new THREE.CanvasTexture(this._panelCanvas);
    this._panelTex.colorSpace = THREE.SRGBColorSpace;
    this._panelMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(PANEL_W_M, PANEL_H_M),
      new THREE.MeshBasicMaterial({ map: this._panelTex, transparent: true, depthTest: false })
    );
    this._panelMesh.name = '__xr_tune_panel__';
    this._panelMesh.renderOrder = 1003;
    this._panelMesh.visible = false;
    this.group.add(this._panelMesh);

    this.scene.add(this.group);
    this._modalEl = null;
    this._drawBadge();
  }

  setSessionActive(active, values = null) {
    this._sessionActive = Boolean(active);
    if (values) this.values = { ...TUNE_DEFAULTS, ...values };
    this.group.visible = this._sessionActive;
    this._badgeMesh.visible = this._sessionActive;
    this._palmHoldMs = 0;
    this._palmArmed = true;
    if (this._sessionActive) {
      this._drawBadge();
    } else {
      this.close();
    }
  }

  setValues(values = {}) {
    this.values = { ...TUNE_DEFAULTS, ...values };
    this._drawBadge();
    if (this.isOpen) this._drawPanel();
  }

  /**
   * Her XR karesinde yalnızca sabit boyutlu tampona yazar (0 heap allocation).
   */
  recordFrame(frameDtMs) {
    if (!Number.isFinite(frameDtMs) || frameDtMs <= 0 || frameDtMs > 500) return;
    this._dtRing[this._dtWrite] = frameDtMs;
    this._dtWrite = (this._dtWrite + 1) % RING_SIZE;
    if (this._dtCount < RING_SIZE) this._dtCount += 1;
  }

  _computeTelemetry() {
    const n = this._dtCount;
    if (n === 0) return { avgMs: 0, avgFps: 0, low1Fps: 0 };
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const v = this._dtRing[i];
      sum += v;
      this._scratchSort[i] = v;
    }
    const avgMs = sum / n;
    const avgFps = avgMs > 0 ? 1000 / avgMs : 0;
    const view = this._scratchSort.subarray(0, n);
    view.sort();
    const p99Idx = Math.min(n - 1, Math.max(0, Math.ceil(0.99 * n) - 1));
    const p99Ms = view[p99Idx];
    const low1Fps = p99Ms > 0 ? 1000 / p99Ms : 0;
    return { avgMs, avgFps, low1Fps };
  }

  open(camera = null, nowMs = performance.now()) {
    if (this.isOpen) return;
    this.isOpen = true;
    this._palmHoldMs = 0;
    this._palmArmed = false;

    if (camera) {
      camera.getWorldPosition(this._camPos);
      camera.getWorldDirection(this._camFwd);
      if (this._camFwd.lengthSq() < 1e-6) this._camFwd.set(0, 0, -1);
      this._panelMesh.position
        .copy(this._camPos)
        .addScaledVector(this._camFwd, 0.62);
      this._panelMesh.position.y -= 0.08;
      this._panelMesh.lookAt(this._camPos);
    } else {
      this._panelMesh.position.set(0, 1.24, -0.64);
      this._panelMesh.rotation.set(0, 0, 0);
    }

    this._panelMesh.visible = true;
    this._lastTelemetryDrawMs = nowMs;
    this._drawPanel();
  }

  close() {
    this.isOpen = false;
    this._panelMesh.visible = false;
    this._palmHoldMs = 0;
  }

  /**
   * Kapalıyken yalnızca ~100 ms aralıkla sol el avuç yönelimini kontrol eder.
   * Açıkken telemetriyi 4 Hz hızında günceller.
   */
  update(dtSec, camera, handStatus, nowMs = performance.now()) {
    if (!this._sessionActive) return;
    if (handStatus) this._lastHandStatus = handStatus;

    if (!this.isOpen) {
      if (!Number.isFinite(this._lastPalmCheckMs)) {
        this._lastPalmCheckMs = nowMs;
        return;
      }
      if (nowMs - this._lastPalmCheckMs < PALM_CHECK_INTERVAL_MS) return;
      const elapsed = Math.min(250, Math.max(0, nowMs - this._lastPalmCheckMs));
      this._lastPalmCheckMs = nowMs;

      if (this._lastHandStatus.leftPalmFacing) {
        if (this._palmArmed) {
          this._palmHoldMs += elapsed > 0 ? elapsed : Math.max(0, dtSec * 1000);
          if (this._palmHoldMs >= PALM_OPEN_HOLD_MS) {
            this.open(camera, nowMs);
          }
        }
      } else {
        this._palmHoldMs = 0;
        this._palmArmed = true;
      }
      return;
    }

    if (nowMs - this._lastTelemetryDrawMs >= TELEMETRY_REDRAW_MS) {
      this._lastTelemetryDrawMs = nowMs;
      this._drawPanel();
    }
  }

  /**
   * UV koordinatlarından panel üzerindeki düğmeyi bulur (birim testlere açıktır).
   */
  hitTestButtonAtUv(u, v) {
    if (!Number.isFinite(u) || !Number.isFinite(v)) return null;
    const px = u * PANEL_W_PX;
    const py = (1 - v) * PANEL_H_PX;
    for (const btn of this._buttons) {
      if (px >= btn.x && px <= btn.x + btn.w && py >= btn.y && py <= btn.y + btn.h) {
        return btn;
      }
    }
    return null;
  }

  /**
   * Kısa pinch ışınını panel üzerinde dener.
   * - Panel kapalıysa `false` döner (0 maliyet).
   * - Panel açıksa düğmeye tıklanırsa uygular (`true`), panel gövdesine tıklanırsa
   *   arkaya geçirmez (`true`), panel dışına pinch yapılırsa paneli kapatır (`true`).
   */
  handleRaySelect(ray) {
    if (!this.isOpen || !this._panelMesh.visible || !ray) return false;
    this._panelMesh.updateMatrixWorld(true);
    this._raycaster.ray.copy(ray);
    const hits = this._raycaster.intersectObject(this._panelMesh, false);

    if (hits.length === 0) {
      this.close();
      return true;
    }

    const uv = hits[0].uv;
    const btn = uv ? this.hitTestButtonAtUv(uv.x, uv.y) : null;
    if (!btn) return true;

    if (btn.action === 'close') {
      this.close();
      return true;
    }

    if (btn.key === 'pinchPair') {
      this.values.pinchClose = btn.value[0];
      this.values.pinchOpen = btn.value[1];
      this.onOptionChange?.('pinchPair', btn.value);
    } else if (btn.key) {
      this.values[btn.key] = btn.value;
      this.onOptionChange?.(btn.key, btn.value);
    }
    this._drawBadge();
    this._drawPanel();
    return true;
  }

  _drawBadge() {
    const ctx = this._badgeCtx;
    if (!ctx) return;
    ctx.clearRect(0, 0, BADGE_W_PX, BADGE_H_PX);
    ctx.fillStyle = 'rgba(26, 26, 24, 0.84)';
    ctx.beginPath();
    ctx.roundRect(4, 4, BADGE_W_PX - 8, BADGE_H_PX - 8, 32);
    ctx.fill();

    const summary = formatActiveTuneSummary(this.values);
    ctx.fillStyle = '#f8f7f3';
    ctx.font = '600 22px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`Ayarlar aktif · ${summary}`, BADGE_W_PX / 2, BADGE_H_PX / 2, BADGE_W_PX - 44);
    this._badgeTex.needsUpdate = true;
  }

  _drawPanel() {
    const ctx = this._panelCtx;
    if (!ctx) return;
    const w = PANEL_W_PX;
    const h = PANEL_H_PX;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(248, 247, 243, 0.96)';
    ctx.strokeStyle = 'rgba(30, 30, 28, 0.22)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(8, 8, w - 16, h - 16, 26);
    ctx.fill();
    ctx.stroke();

    // Başlık
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#1e1e1c';
    ctx.font = '700 30px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('Ayarlar aktif · Okul Ayar Modu', 34, 28);

    // Telemetri kutusu
    const tel = this._computeTelemetry();
    const hs = this._lastHandStatus;
    ctx.fillStyle = 'rgba(30, 30, 28, 0.06)';
    ctx.beginPath();
    ctx.roundRect(30, 82, w - 60, 72, 14);
    ctx.fill();

    ctx.fillStyle = '#1e1e1c';
    ctx.font = '600 20px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText(
      `FPS: ${tel.avgFps.toFixed(1)} ort · ${tel.low1Fps.toFixed(1)} %1d · Kare: ${tel.avgMs.toFixed(1)} ms`,
      48,
      94,
      w - 96
    );
    ctx.font = '500 18px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#3f3f3b';
    ctx.fillText(
      `El Takibi: Sol [${hs.leftFound ? 'Bulundu' : 'Yok'}] · Sağ [${hs.rightFound ? 'Bulundu' : 'Yok'}]   |   ${formatActiveTuneSummary(this.values)}`,
      48,
      124,
      w - 96
    );

    // Satır etiketleri
    ctx.font = '600 21px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#2d2d2a';
    ctx.textBaseline = 'middle';
    for (let r = 0; r < OPTION_ROWS.length; r++) {
      ctx.fillText(OPTION_ROWS[r].label, 34, 170 + r * 50 + 19);
    }

    // Düğmeler
    ctx.textAlign = 'center';
    for (const btn of this._buttons) {
      if (btn.action === 'close') {
        ctx.fillStyle = '#c83e37';
        ctx.beginPath();
        ctx.roundRect(btn.x, btn.y, btn.w, btn.h, 12);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '600 21px "Segoe UI", system-ui, sans-serif';
        ctx.fillText(btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 1);
        continue;
      }

      const active = isOptionActive(this.values, btn);
      ctx.fillStyle = active ? '#1e1e1c' : '#e7e4dc';
      ctx.beginPath();
      ctx.roundRect(btn.x, btn.y, btn.w, btn.h, 10);
      ctx.fill();

      ctx.fillStyle = active ? '#f8f7f3' : '#2d2d2a';
      ctx.font = active
        ? '600 19px "Segoe UI", system-ui, sans-serif'
        : '500 19px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 1, btn.w - 12);
    }

    // Alt not
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = '#5b5b54';
    ctx.font = '400 16px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(
      '* Scale bir sonraki oturumda geçerlidir. Dışarı pinch = kapat. Çıkışta URL ve QR gösterilir.',
      34,
      h - 24,
      w - 68
    );

    this._panelTex.needsUpdate = true;
  }

  /**
   * XR oturumu bitince masaüstünde aktif ayarların URL'sini ve QR kodunu gösterir.
   */
  showDesktopSummary(values = this.values, baseHref = window.location.href) {
    if (typeof document === 'undefined') return '';
    const url = buildTuneUrl(values, baseHref);

    if (!this._modalEl) {
      const modal = document.createElement('div');
      modal.className = 'perf-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-label', 'Okul ayar modu özeti');

      const card = document.createElement('div');
      card.className = 'perf-modal-card';

      const header = document.createElement('div');
      header.className = 'perf-modal-header';
      const title = document.createElement('h2');
      title.textContent = 'Ayarlar aktif — Paylaşım URL ve QR';
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'sp-action-btn';
      closeBtn.textContent = 'Kapat';
      closeBtn.addEventListener('click', () => {
        modal.hidden = true;
      });
      header.append(title, closeBtn);

      const summaryP = document.createElement('p');
      summaryP.className = 'perf-meta';

      const share = document.createElement('div');
      share.className = 'bench-share';
      const qrCanvas = document.createElement('canvas');
      qrCanvas.width = 180;
      qrCanvas.height = 180;

      const codeBox = document.createElement('div');
      codeBox.className = 'bench-code-box';
      const codeLabel = document.createElement('div');
      codeLabel.className = 'bench-code-label';
      codeLabel.textContent = 'Telefonla QR okutun veya bağlantıyı kopyalayın:';
      const ta = document.createElement('textarea');
      ta.readOnly = true;
      ta.rows = 4;
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'sp-action-btn sp-action-primary';
      copyBtn.textContent = 'URL Kopyala';
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard?.writeText?.(ta.value);
          copyBtn.textContent = 'Kopyalandı';
          setTimeout(() => {
            copyBtn.textContent = 'URL Kopyala';
          }, 1600);
        } catch {
          ta.select();
        }
      });
      codeBox.append(codeLabel, ta, copyBtn);
      share.append(qrCanvas, codeBox);

      card.append(header, summaryP, share);
      modal.appendChild(card);
      document.body.appendChild(modal);

      this._modalEl = modal;
      this._modalSummaryEl = summaryP;
      this._modalUrlEl = ta;
      this._modalQrEl = qrCanvas;
    }

    this._modalSummaryEl.textContent = `Aktif: ${formatActiveTuneSummary(values)}`;
    this._modalUrlEl.value = url;
    try {
      const qr = generateQrMatrix(url);
      const ctx = this._modalQrEl.getContext('2d');
      if (ctx) {
        const size = this._modalQrEl.width;
        const cell = size / qr.size;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = '#111111';
        for (let r = 0; r < qr.size; r++) {
          for (let c = 0; c < qr.size; c++) {
            if (qr.isDark(r, c)) {
              ctx.fillRect(c * cell, r * cell, Math.ceil(cell), Math.ceil(cell));
            }
          }
        }
      }
    } catch {
      // QR oluşturulamazsa metin kutusunda URL yine görünür
    }

    this._modalEl.hidden = false;
    return url;
  }

  dispose() {
    this.scene.remove(this.group);
    this._badgeTex?.dispose?.();
    this._badgeMesh?.geometry?.dispose?.();
    this._badgeMesh?.material?.dispose?.();
    this._panelTex?.dispose?.();
    this._panelMesh?.geometry?.dispose?.();
    this._panelMesh?.material?.dispose?.();
    if (this._modalEl?.parentNode) {
      this._modalEl.parentNode.removeChild(this._modalEl);
      this._modalEl = null;
    }
  }
}
