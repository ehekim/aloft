/**
 * Temel Widget 5: KCL / KVL Etkileşimli Düğüm ve Çevre Devresi (`kclKvl`)
 */

import { formatSI } from '../../calc/units.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Saf paralel iki kollu KCL/KVL çözücü (birim testlere açıktır).
 */
export function solveKclKvlCircuit(vSource, rSeries, rBranch1, rBranch2) {
  const vs = Math.max(0, Number(vSource) || 0);
  const rs = Math.max(1, Number(rSeries) || 1);
  const r1 = Math.max(1, Number(rBranch1) || 1);
  const r2 = Math.max(1, Number(rBranch2) || 1);

  const rPar = (r1 * r2) / (r1 + r2);
  const rTotal = rs + rPar;
  const iTotal = vs / rTotal;
  const vSeries = iTotal * rs;
  const vNode = vs - vSeries;
  const i1 = vNode / r1;
  const i2 = vNode / r2;

  return {
    vNode: Number(vNode.toFixed(4)),
    vSeries: Number(vSeries.toFixed(4)),
    iTotal: Number(iTotal.toFixed(6)),
    i1: Number(i1.toFixed(6)),
    i2: Number(i2.toFixed(6)),
    kclDiff: Number(Math.abs(iTotal - (i1 + i2)).toFixed(9)),
    kvlDiff: Number(Math.abs(vs - (vSeries + vNode)).toFixed(6))
  };
}

export function mountKclKvlWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  let vIn = 12;
  let r1 = 220;
  let r2 = 440;

  const ctrl = document.createElement('div');
  ctrl.className = 'lsn-widget-controls';

  const mk = (label, min, max, step, val) => {
    const inp = document.createElement('input');
    inp.type = 'range';
    inp.min = String(min);
    inp.max = String(max);
    inp.step = String(step);
    inp.value = String(val);
    const sp = document.createElement('span');
    const lbl = document.createElement('label');
    lbl.append(label, inp, sp);
    ctrl.appendChild(lbl);
    return { inp, sp };
  };

  const cV = mk('V: ', 5, 15, 1, vIn);
  const cR1 = mk('R₁: ', 100, 1000, 20, r1);
  const cR2 = mk('R₂: ', 100, 1000, 20, r2);

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 420 148');

  const metrics = document.createElement('div');
  metrics.className = 'lsn-metric-grid';

  wrap.append(ctrl, svg, metrics);
  container.appendChild(wrap);

  const render = () => {
    vIn = Number(cV.inp.value);
    r1 = Number(cR1.inp.value);
    r2 = Number(cR2.inp.value);
    cV.sp.textContent = `${vIn} V`;
    cR1.sp.textContent = `${r1} Ω`;
    cR2.sp.textContent = `${r2} Ω`;

    const s = solveKclKvlCircuit(vIn, 100, r1, r2);

    svg.innerHTML = `
      <rect x="4" y="4" width="412" height="140" rx="10" fill="#f7f5f0" stroke="rgba(30,30,28,0.08)"/>
      <polyline points="56,62 56,30 340,30 340,120 56,120 56,88" fill="none" stroke="#3c444c" stroke-width="2.2"/>
      <line x1="252" y1="30" x2="252" y2="120" stroke="#3c444c" stroke-width="2.2"/>
      <circle cx="252" cy="30" r="5" fill="#2c6482"/>
      <rect x="115" y="20" width="60" height="20" rx="4" fill="#e6ecf0" stroke="#2c6482" stroke-width="1.6"/>
      <text x="145" y="34" text-anchor="middle" font-size="10" fill="#1f536e">100Ω</text>
      <rect x="237" y="54" width="30" height="38" rx="4" fill="#e6ecf0" stroke="#2c6482" stroke-width="1.6"/>
      <text x="252" y="77" text-anchor="middle" font-size="9.5" fill="#1f536e">R₁</text>
      <rect x="325" y="54" width="30" height="38" rx="4" fill="#e6ecf0" stroke="#2c6482" stroke-width="1.6"/>
      <text x="340" y="77" text-anchor="middle" font-size="9.5" fill="#1f536e">R₂</text>
      <text x="28" y="79" font-size="11" font-weight="600" fill="#1e1e1c">${vIn}V</text>
      <text x="214" y="20" text-anchor="middle" font-size="10.5" fill="#2c6482">I = ${formatSI(s.iTotal, 'A')}</text>
      <text x="252" y="135" text-anchor="middle" font-size="10" fill="#226644">I₁=${formatSI(s.i1, 'A')}</text>
      <text x="340" y="135" text-anchor="middle" font-size="10" fill="#226644">I₂=${formatSI(s.i2, 'A')}</text>
      <text x="145" y="56" text-anchor="middle" font-size="10" fill="#7c4a0d">V_s=${s.vSeries.toFixed(1)}V</text>
      <text x="296" y="45" text-anchor="middle" font-size="10" font-weight="600" fill="#1f536e">V_d=${s.vNode.toFixed(1)}V</text>
    `;

    metrics.innerHTML = `
      <div class="lsn-metric-box"><span class="lsn-metric-label">KCL: I₁ + I₂</span><span class="lsn-metric-val is-ok">${formatSI(s.i1 + s.i2, 'A')}</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">Giren (I)</span><span class="lsn-metric-val">${formatSI(s.iTotal, 'A')}</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">KVL: V_s + V_d</span><span class="lsn-metric-val is-ok">${(s.vSeries + s.vNode).toFixed(2)} V</span></div>
    `;
  };

  [cV.inp, cR1.inp, cR2.inp].forEach((el) => el.addEventListener('input', render));
  render();
}
