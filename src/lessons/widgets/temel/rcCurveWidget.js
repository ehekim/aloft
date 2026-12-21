/**
 * Temel Widget 8: RC Şarj / Deşarj Eğrisi ve Ters Polarite Hatası (`rcCurve`)
 */

import { formatSI } from '../../calc/units.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Saf RC üstel tepki hesabı (birim testlere açıktır).
 */
export function computeRcResponse(rOhm, cFarad, vSource, mode = 'charge') {
  const r = Math.max(1, Number(rOhm) || 1000);
  const c = Math.max(1e-9, Number(cFarad) || 1e-6);
  const vs = Math.max(0, Number(vSource) || 5);
  const tauS = r * c;
  const energyJ = 0.5 * c * vs * vs;
  const vAtTau = mode === 'discharge' ? vs * Math.exp(-1) : vs * (1 - Math.exp(-1));
  const vAt5Tau = mode === 'discharge' ? vs * Math.exp(-5) : vs * (1 - Math.exp(-5));
  const points = [];
  for (let i = 0; i <= 30; i++) {
    const k = (i / 30) * 5;
    const v = mode === 'discharge' ? vs * Math.exp(-k) : vs * (1 - Math.exp(-k));
    points.push({ tauMultiple: Number(k.toFixed(2)), voltageV: Number(v.toFixed(4)) });
  }
  return {
    tauS: Number(tauS.toFixed(6)),
    fiveTauS: Number((tauS * 5).toFixed(6)),
    energyJ: Number(energyJ.toFixed(6)),
    vAtTau: Number(vAtTau.toFixed(3)),
    vAt5Tau: Number(vAt5Tau.toFixed(3)),
    points
  };
}

export function mountRcCurveWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  let rK = 1;
  let cUf = 100;
  let mode = 'charge';
  let reversed = false;

  const ctrl = document.createElement('div');
  ctrl.className = 'lsn-widget-controls';

  const rIn = document.createElement('input');
  rIn.type = 'range';
  rIn.min = '0.5';
  rIn.max = '10';
  rIn.step = '0.5';
  rIn.value = String(rK);
  const rSp = document.createElement('span');

  const cIn = document.createElement('input');
  cIn.type = 'range';
  cIn.min = '10';
  cIn.max = '470';
  cIn.step = '10';
  cIn.value = String(cUf);
  const cSp = document.createElement('span');

  const lr = document.createElement('label');
  lr.append('R: ', rIn, rSp);
  const lc = document.createElement('label');
  lc.append('C: ', cIn, cSp);
  ctrl.append(lr, lc);

  const toggleRow = document.createElement('div');
  toggleRow.className = 'lsn-widget-toggle-row';
  const btnChg = document.createElement('button');
  btnChg.type = 'button';
  btnChg.className = 'lsn-chip-btn';
  btnChg.textContent = 'Şarj';
  const btnDis = document.createElement('button');
  btnDis.type = 'button';
  btnDis.className = 'lsn-chip-btn';
  btnDis.textContent = 'Deşarj';
  const btnRev = document.createElement('button');
  btnRev.type = 'button';
  btnRev.className = 'lsn-chip-btn is-danger';
  btnRev.textContent = 'Arıza: Elektrolitik ters polarite';
  toggleRow.append(btnChg, btnDis, btnRev);

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 420 140');

  const metrics = document.createElement('div');
  metrics.className = 'lsn-metric-grid';
  const banner = document.createElement('div');
  banner.className = 'lsn-fault-banner';

  wrap.append(ctrl, toggleRow, svg, metrics, banner);
  container.appendChild(wrap);

  const render = () => {
    rK = Number(rIn.value);
    cUf = Number(cIn.value);
    rSp.textContent = `${rK} kΩ`;
    cSp.textContent = `${cUf} µF`;

    btnChg.classList.toggle('is-active', mode === 'charge' && !reversed);
    btnDis.classList.toggle('is-active', mode === 'discharge' && !reversed);
    btnRev.classList.toggle('is-active', reversed);

    const res = computeRcResponse(rK * 1000, cUf * 1e-6, 5, mode);
    const padL = 36;
    const w = 364;
    const h = 96;
    const pathD = res.points
      .map((pt, i) => {
        const x = padL + (pt.tauMultiple / 5) * w;
        const y = 16 + h - (pt.voltageV / 5) * h;
        return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

    const tauX = padL + (1 / 5) * w;
    const tauY = 16 + h - (res.vAtTau / 5) * h;
    const curveColor = reversed ? '#a63d20' : '#2c6482';

    svg.innerHTML = `
      <rect x="4" y="4" width="412" height="132" rx="10" fill="#f7f5f0" stroke="rgba(30,30,28,0.08)"/>
      <line x1="${padL}" y1="16" x2="${padL}" y2="${16 + h}" stroke="#7f858a" stroke-width="1.2"/>
      <line x1="${padL}" y1="${16 + h}" x2="${padL + w}" y2="${16 + h}" stroke="#7f858a" stroke-width="1.2"/>
      <line x1="${tauX}" y1="16" x2="${tauX}" y2="${16 + h}" stroke="#c97a16" stroke-width="1" stroke-dasharray="4 3"/>
      <path d="${pathD}" fill="none" stroke="${curveColor}" stroke-width="2.5"/>
      <circle cx="${tauX}" cy="${tauY}" r="4" fill="#c97a16"/>
      <text x="12" y="22" font-size="10" fill="#55554f">5V</text>
      <text x="14" y="${16 + h}" font-size="10" fill="#55554f">0V</text>
      <text x="${tauX}" y="${16 + h + 14}" text-anchor="middle" font-size="10" fill="#8a5a0c">1τ</text>
      <text x="${padL + w - 10}" y="${16 + h + 14}" text-anchor="end" font-size="10" fill="#55554f">5τ (${formatSI(res.fiveTauS, 's')})</text>
    `;

    metrics.innerHTML = `
      <div class="lsn-metric-box"><span class="lsn-metric-label">Zaman sabiti τ</span><span class="lsn-metric-val">${formatSI(res.tauS, 's')}</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">1τ anında V_C</span><span class="lsn-metric-val">${res.vAtTau.toFixed(2)} V</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">Enerji (½CV²)</span><span class="lsn-metric-val">${formatSI(res.energyJ, 'J')}</span></div>
    `;

    if (reversed) {
      banner.className = 'lsn-fault-banner';
      banner.textContent =
        'Hata senaryosu: Kutuplu elektrolitik kapasitör ters bağlandı. Yalıtım oksit tabakası bozulur, sızıntı akımı büyür, gövde hızla ısınır ve şişip patlayabilir.';
    } else {
      banner.className = 'lsn-fault-banner is-safe';
      banner.textContent =
        mode === 'charge'
          ? 'Şarjda 1τ sonunda kapasitör gerilimin yaklaşık %63.2 düzeyine, 5τ sonunda yaklaşık %99.3 düzeyine ulaşır.'
          : 'Deşarjda 1τ sonunda kalan gerilim başlangıcın yaklaşık %36.8 düzeyine iner; 5τ sonunda pratik olarak boşalır.';
    }
  };

  rIn.addEventListener('input', render);
  cIn.addEventListener('input', render);
  btnChg.addEventListener('click', () => {
    mode = 'charge';
    reversed = false;
    render();
  });
  btnDis.addEventListener('click', () => {
    mode = 'discharge';
    reversed = false;
    render();
  });
  btnRev.addEventListener('click', () => {
    reversed = !reversed;
    render();
  });
  render();
}
