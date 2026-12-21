/**
 * Elektronik M1 Widget: Direnç Türleri, Tolerans Bandı ve Potansiyometre (`passiveTolerance`)
 */

import { formatSI } from '../../calc/units.js';

const TYPES = [
  { key: 'carbon', label: 'Karbon film', tolPct: 5, rating: '0.25–0.5 W', note: 'Genel amaçlı, ekonomik; sıcaklık katsayısı daha yüksektir.' },
  { key: 'metal', label: 'Metal film', tolPct: 1, rating: '0.25–0.6 W', note: 'Düşük gürültü ve yüksek doğruluk; sensör bölücülerinde tercih edilir.' },
  { key: 'wire', label: 'Tel sarım', tolPct: 5, rating: '1–10+ W', note: 'Yüksek güç dağıtımı sağlar; sargı yapısı nedeniyle parazit endüktansı olabilir.' }
];

/**
 * Saf tolerans aralığı ve potansiyometre çıkışı hesabı (birim testlere açıktır).
 */
export function computeToleranceBand(nominalOhm, tolPct, wiperRatio = 0.5, vIn = 3.3) {
  const r = Math.max(1, Number(nominalOhm) || 1000);
  const tol = Math.max(0.1, Number(tolPct) || 5);
  const w = Math.max(0, Math.min(1, Number(wiperRatio) || 0));
  const minOhm = r * (1 - tol / 100);
  const maxOhm = r * (1 + tol / 100);
  return {
    nominalOhm: r,
    tolPct: tol,
    minOhm: Number(minOhm.toFixed(2)),
    maxOhm: Number(maxOhm.toFixed(2)),
    spanOhm: Number((maxOhm - minOhm).toFixed(2)),
    potOutV: Number((vIn * w).toFixed(3))
  };
}

export function mountPassiveToleranceWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  let typeKey = 'metal';
  let nominal = 10000;
  let wiper = 0.5;

  const typeRow = document.createElement('div');
  typeRow.className = 'lsn-widget-toggle-row';
  const typeBtns = TYPES.map((t) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lsn-chip-btn';
    b.textContent = `${t.label} (±%${t.tolPct})`;
    b.addEventListener('click', () => {
      typeKey = t.key;
      render();
    });
    typeRow.appendChild(b);
    return { t, b };
  });

  const ctrl = document.createElement('div');
  ctrl.className = 'lsn-widget-controls';
  const wIn = document.createElement('input');
  wIn.type = 'range';
  wIn.min = '0';
  wIn.max = '100';
  wIn.step = '5';
  wIn.value = '50';
  const wSp = document.createElement('span');
  const lbl = document.createElement('label');
  lbl.append('Potansiyometre konumu: ', wIn, wSp);
  ctrl.appendChild(lbl);

  const metrics = document.createElement('div');
  metrics.className = 'lsn-metric-grid';
  const bar = document.createElement('div');
  bar.style.cssText = 'position:relative;height:14px;border-radius:999px;background:rgba(30,30,28,0.08);overflow:hidden;';
  const band = document.createElement('div');
  band.style.cssText = 'position:absolute;top:0;bottom:0;background:rgba(44,100,130,0.45);';
  const centerTick = document.createElement('div');
  centerTick.style.cssText = 'position:absolute;left:50%;top:0;bottom:0;width:2px;background:#1e1e1c;';
  bar.append(band, centerTick);

  const note = document.createElement('p');
  note.className = 'lsn-widget-note';

  wrap.append(typeRow, bar, ctrl, metrics, note);
  container.appendChild(wrap);

  const render = () => {
    const tObj = TYPES.find((t) => t.key === typeKey) || TYPES[1];
    wiper = Number(wIn.value) / 100;
    wSp.textContent = `%${Math.round(wiper * 100)}`;
    const res = computeToleranceBand(nominal, tObj.tolPct, wiper, 3.3);
    typeBtns.forEach(({ t, b }) => b.classList.toggle('is-active', t.key === typeKey));

    const halfWidthPct = Math.min(48, tObj.tolPct * 4);
    band.style.left = `${50 - halfWidthPct}%`;
    band.style.width = `${halfWidthPct * 2}%`;

    metrics.innerHTML = `
      <div class="lsn-metric-box"><span class="lsn-metric-label">10 kΩ tolerans aralığı</span><span class="lsn-metric-val">${formatSI(res.minOhm, 'Ω')} – ${formatSI(res.maxOhm, 'Ω')}</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">Tipik güç sınıfı</span><span class="lsn-metric-val">${tObj.rating}</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">Pot çıkışı (3.3 V)</span><span class="lsn-metric-val">${res.potOutV.toFixed(2)} V</span></div>
    `;
    note.textContent = `${tObj.label}: ${tObj.note}`;
  };

  wIn.addEventListener('input', render);
  render();
}
