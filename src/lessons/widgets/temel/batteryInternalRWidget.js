/**
 * Temel Widget 7: Pil İç Direnci ve Gerilim Çökmesi (`batteryInternalR`)
 */

import { formatSI } from '../../calc/units.js';

/**
 * Saf pil iç direnci hesabı (birim testlere açıktır).
 */
export function computeBatterySag(emfV, rInternalOhm, loadOhm) {
  const e = Math.max(0.1, Number(emfV) || 1.5);
  const ri = Math.max(0, Number(rInternalOhm) || 0);
  const rl = Math.max(0.1, Number(loadOhm) || 10);
  const currentA = e / (ri + rl);
  const dropIntV = currentA * ri;
  const vTerminal = e - dropIntV;
  const pLoadW = currentA * vTerminal;
  const pLossW = currentA * dropIntV;
  const efficiencyPct = (vTerminal / e) * 100;
  return {
    currentA: Number(currentA.toFixed(4)),
    dropIntV: Number(dropIntV.toFixed(3)),
    vTerminal: Number(vTerminal.toFixed(3)),
    pLoadW: Number(pLoadW.toFixed(3)),
    pLossW: Number(pLossW.toFixed(3)),
    efficiencyPct: Number(efficiencyPct.toFixed(1))
  };
}

export function mountBatteryInternalRWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  let emf = 9;
  let ri = 1.5;
  let rl = 12;

  const ctrl = document.createElement('div');
  ctrl.className = 'lsn-widget-controls';

  const mk = (lbl, min, max, step, val) => {
    const inp = document.createElement('input');
    inp.type = 'range';
    inp.min = String(min);
    inp.max = String(max);
    inp.step = String(step);
    inp.value = String(val);
    const sp = document.createElement('span');
    const l = document.createElement('label');
    l.append(lbl, inp, sp);
    ctrl.appendChild(l);
    return { inp, sp };
  };

  const cRi = mk('r_iç: ', 0.2, 6, 0.2, ri);
  const cRl = mk('Yük R_L: ', 2, 100, 1, rl);

  const bar = document.createElement('div');
  bar.style.cssText = 'height:14px;border-radius:999px;background:rgba(30,30,28,0.08);overflow:hidden;display:flex;';
  const segLoad = document.createElement('div');
  segLoad.style.cssText = 'height:100%;background:#2f855a;transition:width 0.14s ease;';
  const segLoss = document.createElement('div');
  segLoss.style.cssText = 'height:100%;background:#a63d20;transition:width 0.14s ease;';
  bar.append(segLoad, segLoss);

  const metrics = document.createElement('div');
  metrics.className = 'lsn-metric-grid';
  const note = document.createElement('p');
  note.className = 'lsn-widget-note';

  wrap.append(ctrl, bar, metrics, note);
  container.appendChild(wrap);

  const render = () => {
    ri = Number(cRi.inp.value);
    rl = Number(cRl.inp.value);
    cRi.sp.textContent = `${ri.toFixed(1)} Ω`;
    cRl.sp.textContent = `${rl} Ω`;
    const res = computeBatterySag(emf, ri, rl);

    segLoad.style.width = `${res.efficiencyPct}%`;
    segLoss.style.width = `${Math.max(0, 100 - res.efficiencyPct)}%`;

    metrics.innerHTML = `
      <div class="lsn-metric-box"><span class="lsn-metric-label">Kutup gerilimi</span><span class="lsn-metric-val ${res.vTerminal < 6.5 ? 'is-danger' : 'is-ok'}">${res.vTerminal.toFixed(2)} V</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">İç düşüm (I·r)</span><span class="lsn-metric-val is-danger">${res.dropIntV.toFixed(2)} V</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">Akım</span><span class="lsn-metric-val">${formatSI(res.currentA, 'A')}</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">Verim</span><span class="lsn-metric-val">%${res.efficiencyPct}</span></div>
    `;
    note.textContent =
      `Boşta ${emf} V ölçülen pil, yük altında ${res.dropIntV.toFixed(2)} V içeride kaybetti (yeşil: yüke giden, kırmızı: pil içinde ısıya dönen kısım).`;
  };

  cRi.inp.addEventListener('input', render);
  cRl.inp.addEventListener('input', render);
  render();
}
