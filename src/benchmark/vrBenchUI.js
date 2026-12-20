/**
 * Aloft — WebXR World-Space Benchmark Düğmesi, Durum Paneli ve QR Sonuç Paneli
 *
 * Referans 0.75 m mesafede başlık yazı yüksekliği >= 2.2 cm olacak şekilde ölçeklenir.
 */

import * as THREE from 'three';
import { generateQrMatrix } from './metrics.js';

const PANEL_REF_DIST_M = 0.75;
const RESULT_CANVAS_W = 1024;
const RESULT_CANVAS_H = 680;
const RESULT_PANEL_W_M = 0.76;
const RESULT_PANEL_H_M = 0.505;
const RESULT_TITLE_PX = 34; // 34 / 680 * 0.505 m ≈ 0.0252 m (~2.52 cm)

export function computeVRBenchPanelMetrics(distanceMeters = PANEL_REF_DIST_M) {
  const scale = THREE.MathUtils.clamp(distanceMeters / PANEL_REF_DIST_M, 0.85, 2.0);
  const panelW = RESULT_PANEL_W_M * scale;
  const panelH = RESULT_PANEL_H_M * scale;
  const titleHeightM = (RESULT_TITLE_PX / RESULT_CANVAS_H) * panelH;
  return { scale, panelW, panelH, titleHeightM };
}

function makeButtonMesh(label, actionName, w = 0.16, h = 0.055, bg = '#1e1e1c', fg = '#f8f7f3') {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 110;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(6, 6, 308, 98, 48);
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.font = '600 40px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 160, 56);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
  const geo = new THREE.PlaneGeometry(w, h);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.xrBenchAction = actionName;
  mesh.name = `__xr_bench_btn_${actionName}__`;
  return { mesh, tex, mat, geo };
}

export class VRBenchUI {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = '__xr_bench_ui__';
    this.group.visible = false;

    // 1. Model yanındaki küçük "Benchmark" düğmesi
    this._startBtn = makeButtonMesh('Benchmark', 'start', 0.17, 0.056, '#1e1e1c', '#f8f7f3');
    this._startBtn.mesh.position.set(0.32, 1.18, -0.68);
    this._startBtn.mesh.rotation.y = -0.22;
    this.group.add(this._startBtn.mesh);

    // 2. Test sırasındaki durum şeridi (faz adı + kalan süre + yönerge)
    this._statusCanvas = document.createElement('canvas');
    this._statusCanvas.width = 768;
    this._statusCanvas.height = 200;
    this._statusCtx = this._statusCanvas.getContext('2d');
    this._statusTex = new THREE.CanvasTexture(this._statusCanvas);
    this._statusTex.colorSpace = THREE.SRGBColorSpace;
    this._statusMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.56, 0.145),
      new THREE.MeshBasicMaterial({ map: this._statusTex, transparent: true, depthTest: false })
    );
    this._statusMesh.position.set(0, 1.48, -0.75);
    this._statusMesh.visible = false;
    this._statusMesh.renderOrder = 1000;
    this.group.add(this._statusMesh);

    // 3. Büyük okunaklı sonuç paneli (karne + faz tablosu + QR kod + "Kapat" düğmesi)
    this._resultCanvas = document.createElement('canvas');
    this._resultCanvas.width = RESULT_CANVAS_W;
    this._resultCanvas.height = RESULT_CANVAS_H;
    this._resultCtx = this._resultCanvas.getContext('2d');
    this._resultTex = new THREE.CanvasTexture(this._resultCanvas);
    this._resultTex.colorSpace = THREE.SRGBColorSpace;

    this._resultGroup = new THREE.Group();
    this._resultGroup.position.set(0, 1.24, -0.76);
    this._resultGroup.visible = false;

    this._resultMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(RESULT_PANEL_W_M, RESULT_PANEL_H_M),
      new THREE.MeshBasicMaterial({ map: this._resultTex, transparent: true, depthTest: false })
    );
    this._resultMesh.renderOrder = 1001;

    this._closeBtn = makeButtonMesh('Kapat', 'close', 0.17, 0.058, '#e63946', '#ffffff');
    this._closeBtn.mesh.position.set(0, -RESULT_PANEL_H_M * 0.5 - 0.05, 0.01);
    this._closeBtn.mesh.renderOrder = 1002;

    this._resultGroup.add(this._resultMesh, this._closeBtn.mesh);
    this.group.add(this._resultGroup);

    this.scene.add(this.group);
    this._raycaster = new THREE.Raycaster();
  }

  setSessionActive(active) {
    this.group.visible = Boolean(active);
    if (!active) {
      this._statusMesh.visible = false;
      this._resultGroup.visible = false;
      this._startBtn.mesh.visible = true;
    } else {
      this._startBtn.mesh.visible = true;
      this._statusMesh.visible = false;
      this._resultGroup.visible = false;
    }
  }

  showStatus(title, subtitle = '', progress = 0) {
    this._startBtn.mesh.visible = false;
    this._resultGroup.visible = false;
    this._statusMesh.visible = true;

    const ctx = this._statusCtx;
    if (!ctx) return;
    ctx.clearRect(0, 0, 768, 200);
    ctx.fillStyle = 'rgba(26, 26, 24, 0.90)';
    ctx.beginPath();
    ctx.roundRect(8, 8, 752, 184, 24);
    ctx.fill();

    ctx.fillStyle = '#f8f7f3';
    ctx.font = '600 32px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 384, 64, 700);

    if (subtitle) {
      ctx.fillStyle = 'rgba(248, 247, 243, 0.85)';
      ctx.font = '400 24px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(subtitle, 384, 114, 700);
    }

    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.beginPath();
    ctx.roundRect(64, 152, 640, 14, 7);
    ctx.fill();
    ctx.fillStyle = '#2ecc71';
    ctx.beginPath();
    ctx.roundRect(64, 152, Math.max(8, 640 * THREE.MathUtils.clamp(progress, 0, 1)), 14, 7);
    ctx.fill();

    this._statusTex.needsUpdate = true;
  }

  hideStatus() {
    this._statusMesh.visible = false;
    if (!this._resultGroup.visible) {
      this._startBtn.mesh.visible = true;
    }
  }

  showResult(report, reportCode = '') {
    this._startBtn.mesh.visible = false;
    this._statusMesh.visible = false;
    this._resultGroup.visible = true;

    const ctx = this._resultCtx;
    if (!ctx) return;
    const w = RESULT_CANVAS_W;
    const h = RESULT_CANVAS_H;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.strokeStyle = 'rgba(30, 30, 28, 0.2)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(10, 10, w - 20, h - 20, 26);
    ctx.fill();
    ctx.stroke();

    const ev = report.evaluation || {};
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#1e1e1c';
    ctx.font = `700 ${RESULT_TITLE_PX}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillText(
      `${ev.verdict || 'Benchmark'}  ·  Darboğaz: ${ev.dominantBottleneck || '—'}`,
      36,
      30,
      680
    );

    ctx.fillStyle = '#3f3f3b';
    ctx.font = '400 20px "Segoe UI", system-ui, sans-serif';
    const rec = ev.recommended || {};
    ctx.fillText(
      `Öneri: fov=${rec.foveation ?? '—'}, scale=${rec.scale ?? '—'}, ${rec.targetHz ?? '—'} Hz  (${rec.reason || ''})`,
      36,
      78,
      680
    );

    // Faz tablosu (sol)
    ctx.font = '600 18px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillStyle = '#5b5b54';
    ctx.fillText('FAZ                  FPS   %1D   p95ms  DÜŞ  DARBOĞAZ', 36, 122);
    ctx.fillStyle = '#1e1e1c';
    ctx.font = '400 17px ui-monospace, Menlo, Consolas, monospace';
    let y = 152;
    for (const p of (report.phases || []).slice(0, 11)) {
      const label = (p.shortLabel || p.id).slice(0, 18).padEnd(18, ' ');
      const line = p.skippedReason
        ? `${label}  ATLANDI`
        : `${label} ${String(p.fpsAvg).padStart(5)} ${String(p.fpsLow1Pct).padStart(5)} ${String(p.p95Ms).padStart(6)} ${String(p.droppedFrames).padStart(4)}  ${p.bottleneck}`;
      ctx.fillText(line, 36, y, 685);
      y += 28;
    }

    if (report.handPrecision) {
      const hp = report.handPrecision;
      ctx.fillStyle = '#1f5c7d';
      ctx.font = '600 18px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(
        `El Testi: Özel ${hp.custom.pinchCount}/5 (bırakma:${hp.custom.unintendedReleases}, ${hp.custom.holdJitterMm}mm) | Yerel ${hp.native.pinchCount}/5 | Kararlı ışın: ${hp.rays.moreStableRay}`,
        36,
        h - 140,
        940
      );
    }

    // QR kod (sağ üst)
    if (reportCode) {
      try {
        const qr = generateQrMatrix(reportCode);
        const qrSizePx = 230;
        const cell = qrSizePx / qr.size;
        const ox = w - qrSizePx - 42;
        const oy = 38;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ox - 10, oy - 10, qrSizePx + 20, qrSizePx + 20);
        ctx.fillStyle = '#111111';
        for (let r = 0; r < qr.size; r++) {
          for (let c = 0; c < qr.size; c++) {
            if (qr.isDark(r, c)) {
              ctx.fillRect(ox + c * cell, oy + r * cell, Math.ceil(cell), Math.ceil(cell));
            }
          }
        }
        ctx.fillStyle = '#4a4a45';
        ctx.font = '500 15px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Telefonla QR okutup kopyalayın', ox + qrSizePx / 2, oy + qrSizePx + 22);
      } catch {
        // QR sınırı aşılırsa sadece kısa metni göster
      }
    }

    // Alt satır rapor kodu (kısa önizleme)
    ctx.textAlign = 'left';
    ctx.fillStyle = '#5b5b54';
    ctx.font = '400 15px ui-monospace, Menlo, Consolas, monospace';
    const snippet = reportCode.length > 92 ? `${reportCode.slice(0, 92)}…` : reportCode;
    ctx.fillText(`Kod (${reportCode.length} krk): ${snippet}`, 36, h - 66, w - 72);

    this._resultTex.needsUpdate = true;
  }

  hideResult() {
    this._resultGroup.visible = false;
    this._startBtn.mesh.visible = true;
  }

  /**
   * Verilen XR ışınının VR "Benchmark" veya "Kapat" düğmesine çarpıp çarpmadığını kontrol eder.
   * @returns {'start' | 'close' | null}
   */
  hitTestRay(ray) {
    if (!this.group.visible || !ray) return null;
    const targets = [];
    if (this._startBtn.mesh.visible) targets.push(this._startBtn.mesh);
    if (this._resultGroup.visible && this._closeBtn.mesh.visible) targets.push(this._closeBtn.mesh);
    if (targets.length === 0) return null;

    this._raycaster.ray.copy(ray);
    const hits = this._raycaster.intersectObjects(targets, false);
    if (hits.length === 0) return null;
    return hits[0].object.userData.xrBenchAction || null;
  }

  dispose() {
    this.scene.remove(this.group);
    for (const btn of [this._startBtn, this._closeBtn]) {
      btn.tex?.dispose?.();
      btn.mat?.dispose?.();
      btn.geo?.dispose?.();
    }
    this._statusTex?.dispose?.();
    this._statusMesh?.geometry?.dispose?.();
    this._statusMesh?.material?.dispose?.();
    this._resultTex?.dispose?.();
    this._resultMesh?.geometry?.dispose?.();
    this._resultMesh?.material?.dispose?.();
  }
}
