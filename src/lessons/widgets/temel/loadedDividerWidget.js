/**
 * Temel Widget 6: Yük Etkili Gerilim Bölücü (`loadedDivider`)
 */

import { formatSI } from '../../calc/units.js';

/**
 * Saf yük etkili gerilim bölücü hesabı (birim testlere açıktır).
 */
export function computeLoadedDivider(vIn, r1Ohm, r2Ohm, rLoadOhm = null) {
  const vs = Math.max(0, Number(vIn) || 0);
  const r1 = Math.max(1, Number(r1Ohm) || 1);
  const r2 = Math.max(1, Number(r2Ohm) || 1);
  const vUnloaded = (vs * r2) / (r1 + r2);
  if (!rLoadOhm || !Number.isFinite(rLoadOhm) || rLoadOhm <= 0) {
    return { vUnloaded: Number(vUnloaded.toFixed(4)), vLoaded: Number(vUnloaded.toFixed(4)), dropPct: 0 };
  }
  const rEq = (r2 * rLoadOhm) / (r2 + rLoadOhm);
  const vLoaded = (vs * rEq) / (r1 + rEq);
  const dropPct = vUnloaded > 0 ? ((vUnloaded - vLoaded) / vUnloaded) * 100 : 0;
  return {
    vUnloaded: Number(vUnloaded.toFixed(4)),
    vLoaded: Number(vLoaded.toFixed(4)),
    rEqOhm: Number(rEq.toFixed(2)),
    dropPct: Number(dropPct.toFixed(1))
  };
}

export function mountLoadedDividerWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  let vIn = 10;
  let r1 = 10000;
  let r2 = 10000;
  let loadPreset = 'none';

  const row = document.createElement('div');
  row.className = 'lsn-widget-toggle-row';
  const presets = [
    { key: 'none', label: 'Yük yok (∞ Ω)', val: null },
    { key: 'light', label: 'Hafif yük (100 kΩ)', val: 100000 },
    { key: 'mid', label: 'Orta yük (10 kΩ)', val: 10000 },
    { key: 'heavy', label: 'Ağır yük (1 kΩ)', val: 1000 }
  ];
  const btns = presets.map((p) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `lsn-chip-btn${p.key === 'heavy' ? ' is-danger' : ''}`;
    b.textContent = p.label;
    b.addEventListener('click', () => {
      loadPreset = p.key;
      render();
    });
    row.appendChild(b);
    return { p, b };
  });

  const barArea = document.createElement('div');
  barArea.style.cssText = 'display:flex;flex-direction:column;gap:6px;';
  const barU = document.createElement('div');
  const barL = document.createElement('div');
  barArea.append(barU, barL);

  const metrics = document.createElement('div');
  metrics.className = 'lsn-metric-grid';
  const note = document.createElement('p');
  note.className = 'lsn-widget-note';

  wrap.append(row, barArea, metrics, note);
  container.appendChild(wrap);

  const makeBar = (lbl, val, max, color) => {
    const pct = Math.max(0, Math.min(100, (val / max) * 100));
    return `<div style="font-size:11.5px;color:#44443f;margin-bottom:2px;">${lbl}: <strong>${val.toFixed(2)} V</strong></div>
            <div style="height:12px;border-radius:999px;background:rgba(30,30,28,0.08);overflow:hidden;">
              <div style="height:100%;width:${pct}%;background:${color};transition:width 0.16s ease;"></div>
            </div>`;
  };

  const render = () => {
    const active = presets.find((p) => p.key === loadPreset) || presets[0];
    const res = computeLoadedDivider(vIn, r1, r2, active.val);
    btns.forEach(({ p, b }) => b.classList.toggle('is-active', p.key === loadPreset));

    barU.innerHTML = makeBar('Yüksüz hedef (10 kΩ / 10 kΩ)', res.vUnloaded, vIn, '#2c6482');
    barL.innerHTML = makeBar(
      `Yük bağlı çıkış (${active.val ? formatSI(active.val, 'Ω') : '∞'})`,
      res.vLoaded,
      vIn,
      res.dropPct > 20 ? '#a63d20' : '#2f855a'
    );

    metrics.innerHTML = `
      <div class="lsn-metric-box"><span class="lsn-metric-label">Yüksüz V_out</span><span class="lsn-metric-val">${res.vUnloaded.toFixed(2)} V</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">Yüklü V_out</span><span class="lsn-metric-val ${res.dropPct > 20 ? 'is-danger' : 'is-ok'}">${res.vLoaded.toFixed(2)} V</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">Çökme</span><span class="lsn-metric-val ${res.dropPct > 20 ? 'is-danger' : ''}">-%${res.dropPct}</span></div>
    `;

    note.textContent =
      res.dropPct > 20
        ? 'Ağır yük alt direnç R₂ ile paralel bağlandığında eşdeğer direnci küçültür ve çıkış gerilimini belirgin şekilde çökertir.'
        : 'Genel kural: bölücüden kararlı gerilim almak için yük direnci alt dirençten en az 10 kat büyük olmalıdır.';
  };
  render();
}
