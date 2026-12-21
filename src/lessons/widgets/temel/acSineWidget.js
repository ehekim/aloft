/**
 * Temel Widget 10: AC Sinüs (Tepe, RMS ve Faz Farkı) (`acSine`)
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Saf sinüs metrikleri (birim testlere açıktır).
 */
export function computeAcSineMetrics(vPeak, freqHz, phaseDeg = 0) {
  const vp = Math.max(0.1, Number(vPeak) || 1);
  const f = Math.max(1, Number(freqHz) || 50);
  const vRms = vp / Math.SQRT2;
  const vPeakToPeak = vp * 2;
  const periodMs = 1000 / f;
  return {
    vPeak: Number(vp.toFixed(2)),
    vRms: Number(vRms.toFixed(2)),
    vPeakToPeak: Number(vPeakToPeak.toFixed(2)),
    freqHz: f,
    periodMs: Number(periodMs.toFixed(2)),
    phaseDeg: Number(phaseDeg) || 0
  };
}

export function mountAcSineWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  let vPeak = 17;
  let freq = 50;
  let phaseDeg = 90;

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

  const cV = mk('V_p: ', 5, 325, 1, vPeak);
  const cP = mk('Faz: ', -90, 90, 15, phaseDeg);
  const cF = mk('f: ', 25, 200, 25, freq);

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 420 136');

  const metrics = document.createElement('div');
  metrics.className = 'lsn-metric-grid';

  wrap.append(ctrl, svg, metrics);
  container.appendChild(wrap);

  const render = () => {
    vPeak = Number(cV.inp.value);
    phaseDeg = Number(cP.inp.value);
    freq = Number(cF.inp.value);
    cV.sp.textContent = `${vPeak} V`;
    cP.sp.textContent = `${phaseDeg}°`;
    cF.sp.textContent = `${freq} Hz`;

    const m = computeAcSineMetrics(vPeak, freq, phaseDeg);
    const midY = 68;
    const amp = 44;
    const rmsY = midY - amp / Math.SQRT2;
    const cycles = Math.max(1, Math.min(3, freq / 50));
    const phiRad = (phaseDeg * Math.PI) / 180;

    let dV = '';
    let dI = '';
    for (let i = 0; i <= 90; i++) {
      const u = i / 90;
      const x = 22 + u * 376;
      const ang = u * Math.PI * 2 * cycles;
      const yV = midY - Math.sin(ang) * amp;
      const yI = midY - Math.sin(ang + phiRad) * (amp * 0.72);
      dV += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${yV.toFixed(1)} `;
      dI += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${yI.toFixed(1)} `;
    }

    svg.innerHTML = `
      <rect x="4" y="4" width="412" height="128" rx="10" fill="#f7f5f0" stroke="rgba(30,30,28,0.08)"/>
      <line x1="22" y1="${midY}" x2="398" y2="${midY}" stroke="#8a8f94" stroke-width="1"/>
      <line x1="22" y1="${rmsY.toFixed(1)}" x2="398" y2="${rmsY.toFixed(1)}" stroke="#c97a16" stroke-width="1" stroke-dasharray="4 3"/>
      <path d="${dV}" fill="none" stroke="#2c6482" stroke-width="2.4"/>
      <path d="${dI}" fill="none" stroke="#2f855a" stroke-width="1.8" stroke-dasharray="5 3"/>
      <text x="394" y="${(rmsY - 4).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#8a5a0c">RMS (${m.vRms} V)</text>
      <text x="26" y="122" font-size="9.5" fill="#2c6482">Mavi: Gerilim (V)</text>
      <text x="130" y="122" font-size="9.5" fill="#2f855a">Yeşil kesikli: Akım (I, faz ${phaseDeg}°)</text>
    `;

    metrics.innerHTML = `
      <div class="lsn-metric-box"><span class="lsn-metric-label">RMS (V_p/√2)</span><span class="lsn-metric-val">${m.vRms} V</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">Tepeden tepeye</span><span class="lsn-metric-val">${m.vPeakToPeak} V</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">Periyot (1/f)</span><span class="lsn-metric-val">${m.periodMs} ms</span></div>
    `;
  };

  [cV.inp, cP.inp, cF.inp].forEach((el) => el.addEventListener('input', render));
  render();
}
