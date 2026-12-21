/**
 * Elektronik M5 Widget 1: ADC Kuantalama ve Bit Çözünürlüğü (`adcQuant`)
 */

import { formatSI } from '../../calc/units.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Saf ADC kuantalama hesabı (birim testlere açıktır).
 */
export function computeAdcQuantization(vInput, vRef = 3.3, bits = 12) {
  const vr = Math.max(0.5, Number(vRef) || 3.3);
  const b = Math.max(4, Math.min(16, Math.round(Number(bits) || 12)));
  const vin = Math.max(0, Math.min(vr, Number(vInput) || 0));
  const levels = Math.pow(2, b);
  const lsbV = vr / levels;
  const code = Math.min(levels - 1, Math.floor(vin / lsbV));
  const vQuant = code * lsbV;
  const errorMv = (vin - vQuant) * 1000;
  return {
    bits: b,
    levels,
    lsbV: Number(lsbV.toFixed(6)),
    lsbMv: Number((lsbV * 1000).toFixed(3)),
    code,
    vQuant: Number(vQuant.toFixed(4)),
    errorMv: Number(errorMv.toFixed(2))
  };
}

export function mountAdcQuantWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  let bits = 12;
  let vIn = 1.65;

  const bitRow = document.createElement('div');
  bitRow.className = 'lsn-widget-toggle-row';
  const bitOpts = [4, 8, 10, 12];
  const bitBtns = bitOpts.map((b) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'lsn-chip-btn';
    btn.textContent = `${b}-bit`;
    btn.addEventListener('click', () => {
      bits = b;
      render();
    });
    bitRow.appendChild(btn);
    return { b, btn };
  });

  const ctrl = document.createElement('div');
  ctrl.className = 'lsn-widget-controls';
  const vEl = document.createElement('input');
  vEl.type = 'range';
  vEl.min = '0';
  vEl.max = '3.3';
  vEl.step = '0.01';
  vEl.value = String(vIn);
  const vSp = document.createElement('span');
  const lbl = document.createElement('label');
  lbl.append('Giriş V_in: ', vEl, vSp);
  ctrl.appendChild(lbl);

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 420 120');

  const metrics = document.createElement('div');
  metrics.className = 'lsn-metric-grid';

  wrap.append(bitRow, ctrl, svg, metrics);
  container.appendChild(wrap);

  const render = () => {
    vIn = Number(vEl.value);
    vSp.textContent = `${vIn.toFixed(2)} V`;
    bitBtns.forEach(({ b, btn }) => btn.classList.toggle('is-active', b === bits));
    const q = computeAdcQuantization(vIn, 3.3, bits);

    // Merdiven eğrisi önizlemesi (görsel netlik için en fazla 16 kademe çizilir)
    const drawSteps = Math.min(q.levels, 16);
    const padL = 24;
    const w = 372;
    const h = 88;
    let stairD = `M${padL},${16 + h}`;
    for (let i = 0; i < drawSteps; i++) {
      const x1 = padL + (i / drawSteps) * w;
      const x2 = padL + ((i + 1) / drawSteps) * w;
      const y = 16 + h - ((i + 0.5) / drawSteps) * h;
      stairD += ` L${x1.toFixed(1)},${y.toFixed(1)} L${x2.toFixed(1)},${y.toFixed(1)}`;
    }
    const mx = padL + (vIn / 3.3) * w;
    const my = 16 + h - (vIn / 3.3) * h;

    svg.innerHTML = `
      <rect x="4" y="4" width="412" height="112" rx="10" fill="#f7f5f0" stroke="rgba(30,30,28,0.08)"/>
      <line x1="${padL}" y1="${16 + h}" x2="${padL + w}" y2="16" stroke="#8a8f94" stroke-width="1" stroke-dasharray="4 3"/>
      <path d="${stairD}" fill="none" stroke="#2c6482" stroke-width="2"/>
      <circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="4.5" fill="#a63d20"/>
      <text x="${padL + 6}" y="26" font-size="9.5" fill="#55554f">Analog (kesikli) vs Kuantalanmış basamak (${q.bits}-bit)</text>
    `;

    metrics.innerHTML = `
      <div class="lsn-metric-box"><span class="lsn-metric-label">Kademe</span><span class="lsn-metric-val">${q.levels}</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">V / LSB</span><span class="lsn-metric-val">${formatSI(q.lsbV, 'V')}</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">Sayısal kod</span><span class="lsn-metric-val">${q.code}</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">Hata</span><span class="lsn-metric-val">${q.errorMv.toFixed(1)} mV</span></div>
    `;
  };

  vEl.addEventListener('input', render);
  render();
}
