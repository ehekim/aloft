/**
 * Elektronik M6 Widget 2: PWM Duty Cycle ve Ortalama Gerilim (`pwmDuty`)
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Saf PWM ortalama gerilim hesabı (birim testlere açıktır).
 */
export function computePwmAverage(vSupply, dutyPct) {
  const vs = Math.max(0, Number(vSupply) || 0);
  const d = Math.max(0, Math.min(100, Number(dutyPct) || 0));
  const vAvg = vs * (d / 100);
  return {
    vSupply: vs,
    dutyPct: d,
    vAvg: Number(vAvg.toFixed(3))
  };
}

export function mountPwmDutyWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  let duty = 50;
  const vSupply = 12;

  const ctrl = document.createElement('div');
  ctrl.className = 'lsn-widget-controls';
  const dEl = document.createElement('input');
  dEl.type = 'range';
  dEl.min = '0';
  dEl.max = '100';
  dEl.step = '5';
  dEl.value = String(duty);
  const dSp = document.createElement('span');
  const lbl = document.createElement('label');
  lbl.append('Duty oranı: ', dEl, dSp);
  ctrl.appendChild(lbl);

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 420 108');

  const metrics = document.createElement('div');
  metrics.className = 'lsn-metric-grid';

  wrap.append(ctrl, svg, metrics);
  container.appendChild(wrap);

  const render = () => {
    duty = Number(dEl.value);
    dSp.textContent = `%${duty}`;
    const r = computePwmAverage(vSupply, duty);
    const cycles = 4;
    const x0 = 20;
    const cw = 380 / cycles;
    const yHi = 24;
    const yLo = 86;
    const yAvg = yLo - (duty / 100) * (yLo - yHi);

    let pts = '';
    for (let i = 0; i < cycles; i++) {
      const sx = x0 + i * cw;
      const hiW = (duty / 100) * cw;
      if (duty === 0) {
        pts += `${sx},${yLo} ${sx + cw},${yLo} `;
      } else if (duty === 100) {
        pts += `${sx},${yHi} ${sx + cw},${yHi} `;
      } else {
        pts += `${sx},${yLo} ${sx},${yHi} ${sx + hiW},${yHi} ${sx + hiW},${yLo} ${sx + cw},${yLo} `;
      }
    }

    svg.innerHTML = `
      <rect x="4" y="4" width="412" height="100" rx="10" fill="#f7f5f0" stroke="rgba(30,30,28,0.08)"/>
      <polyline points="${pts.trim()}" fill="none" stroke="#2c6482" stroke-width="2.2"/>
      <line x1="20" y1="${yAvg.toFixed(1)}" x2="400" y2="${yAvg.toFixed(1)}" stroke="#c97a16" stroke-width="1.6" stroke-dasharray="5 3"/>
      <text x="396" y="${Math.max(18, yAvg - 4).toFixed(1)}" text-anchor="end" font-size="9.5" fill="#8a5a0c">V_ort = ${r.vAvg.toFixed(1)} V</text>
    `;

    metrics.innerHTML = `
      <div class="lsn-metric-box"><span class="lsn-metric-label">Besleme</span><span class="lsn-metric-val">${vSupply} V</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">Duty</span><span class="lsn-metric-val">%${r.dutyPct}</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">Ortalama V</span><span class="lsn-metric-val is-ok">${r.vAvg.toFixed(2)} V</span></div>
    `;
  };

  dEl.addEventListener('input', render);
  render();
}
