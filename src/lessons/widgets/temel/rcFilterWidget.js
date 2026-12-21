/**
 * Temel Widget 11: RC Alçak Geçiren Süzgeç Frekans Yanıtı (`rcFilter`)
 */

import { formatSI } from '../../calc/units.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Saf RC alçak geçiren süzgeç hesabı (birim testlere açıktır).
 */
export function computeRcLowPass(rOhm, cFarad, freqHz) {
  const r = Math.max(1, Number(rOhm) || 1000);
  const c = Math.max(1e-12, Number(cFarad) || 1e-7);
  const f = Math.max(0.1, Number(freqHz) || 1);
  const fc = 1 / (2 * Math.PI * r * c);
  const ratio = f / fc;
  const gain = 1 / Math.sqrt(1 + ratio * ratio);
  const gainDb = 20 * Math.log10(gain);
  const phaseDeg = (-Math.atan(ratio) * 180) / Math.PI;
  const xc = 1 / (2 * Math.PI * f * c);
  const impedance = Math.sqrt(r * r + xc * xc);
  return {
    fcHz: Number(fc.toFixed(2)),
    gain: Number(gain.toFixed(4)),
    gainDb: Number(gainDb.toFixed(2)),
    phaseDeg: Number(phaseDeg.toFixed(1)),
    xcOhm: Number(xc.toFixed(2)),
    impedanceOhm: Number(impedance.toFixed(2))
  };
}

export function mountRcFilterWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  let rK = 1;
  let cNf = 100;
  let freqLog = 3.0; // 10^3 = 1000 Hz

  const ctrl = document.createElement('div');
  ctrl.className = 'lsn-widget-controls';

  const rIn = document.createElement('input');
  rIn.type = 'range';
  rIn.min = '0.5';
  rIn.max = '10';
  rIn.step = '0.5';
  rIn.value = String(rK);
  const rSp = document.createElement('span');

  const fIn = document.createElement('input');
  fIn.type = 'range';
  fIn.min = '1';
  fIn.max = '5';
  fIn.step = '0.05';
  fIn.value = String(freqLog);
  const fSp = document.createElement('span');

  const lr = document.createElement('label');
  lr.append('R: ', rIn, rSp);
  const lf = document.createElement('label');
  lf.append('Sinyal f: ', fIn, fSp);
  ctrl.append(lr, lf);

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 420 138');

  const metrics = document.createElement('div');
  metrics.className = 'lsn-metric-grid';

  wrap.append(ctrl, svg, metrics);
  container.appendChild(wrap);

  const render = () => {
    rK = Number(rIn.value);
    freqLog = Number(fIn.value);
    const freqHz = Math.pow(10, freqLog);
    rSp.textContent = `${rK} kΩ`;
    fSp.textContent = formatSI(freqHz, 'Hz');

    const res = computeRcLowPass(rK * 1000, cNf * 1e-9, freqHz);
    const padL = 36;
    const w = 364;
    const h = 92;

    let pathD = '';
    for (let i = 0; i <= 60; i++) {
      const logF = 1 + (i / 60) * 4;
      const pt = computeRcLowPass(rK * 1000, cNf * 1e-9, Math.pow(10, logF));
      const x = padL + (i / 60) * w;
      const y = 16 + Math.min(h, Math.max(0, (-pt.gainDb / 40) * h));
      pathD += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)} `;
    }

    const fcLog = Math.log10(Math.max(10, Math.min(100000, res.fcHz)));
    const fcX = padL + ((fcLog - 1) / 4) * w;
    const curX = padL + ((freqLog - 1) / 4) * w;
    const curY = 16 + Math.min(h, Math.max(0, (-res.gainDb / 40) * h));

    svg.innerHTML = `
      <rect x="4" y="4" width="412" height="130" rx="10" fill="#f7f5f0" stroke="rgba(30,30,28,0.08)"/>
      <line x1="${padL}" y1="16" x2="${padL}" y2="${16 + h}" stroke="#7f858a" stroke-width="1.2"/>
      <line x1="${padL}" y1="${16 + h}" x2="${padL + w}" y2="${16 + h}" stroke="#7f858a" stroke-width="1.2"/>
      <line x1="${fcX.toFixed(1)}" y1="16" x2="${fcX.toFixed(1)}" y2="${16 + h}" stroke="#c97a16" stroke-width="1" stroke-dasharray="4 3"/>
      <path d="${pathD}" fill="none" stroke="#2c6482" stroke-width="2.4"/>
      <circle cx="${curX.toFixed(1)}" cy="${curY.toFixed(1)}" r="4.5" fill="#a63d20"/>
      <text x="10" y="21" font-size="9.5" fill="#55554f">0 dB</text>
      <text x="6" y="${16 + h}" font-size="9.5" fill="#55554f">-40 dB</text>
      <text x="${fcX.toFixed(1)}" y="${16 + h + 14}" text-anchor="middle" font-size="9.5" fill="#8a5a0c">f_c ${formatSI(res.fcHz, 'Hz')}</text>
      <text x="${padL + w}" y="${16 + h + 14}" text-anchor="end" font-size="9.5" fill="#55554f">100 kHz</text>
    `;

    metrics.innerHTML = `
      <div class="lsn-metric-box"><span class="lsn-metric-label">Kesim f_c</span><span class="lsn-metric-val">${formatSI(res.fcHz, 'Hz')}</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">Kazanç</span><span class="lsn-metric-val">${res.gainDb} dB (%${Math.round(res.gain * 100)})</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">Empedans Z</span><span class="lsn-metric-val">${formatSI(res.impedanceOhm, 'Ω')}</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">Faz</span><span class="lsn-metric-val">${res.phaseDeg}°</span></div>
    `;
  };

  rIn.addEventListener('input', render);
  fIn.addEventListener('input', render);
  render();
}
