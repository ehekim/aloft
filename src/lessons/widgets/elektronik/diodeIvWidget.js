/**
 * Elektronik M2 Widget: Diyot I-V Eğrisi ve LED Direnç Hesaplayıcı (`diodeIv`)
 */

import { formatSI } from '../../calc/units.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Saf LED seri direnç ve güç hesabı (birim testlere açıktır).
 */
export function computeLedResistor(vSupply, vForward, targetCurrentMa) {
  const vs = Math.max(0.1, Number(vSupply) || 5);
  const vf = Math.max(0.1, Number(vForward) || 2);
  const iMa = Math.max(0.5, Number(targetCurrentMa) || 10);
  const vRes = vs - vf;
  if (vRes <= 0) {
    return {
      ok: false,
      vRes: 0,
      resistanceOhm: 0,
      resistorPowerW: 0,
      ledPowerW: 0
    };
  }
  const iA = iMa / 1000;
  const rOhm = vRes / iA;
  return {
    ok: true,
    vRes: Number(vRes.toFixed(3)),
    resistanceOhm: Number(rOhm.toFixed(2)),
    resistorPowerW: Number((vRes * iA).toFixed(5)),
    ledPowerW: Number((vf * iA).toFixed(5))
  };
}

/**
 * Basitleştirilmiş diyot/Zener I-V eğrisi noktası (mA).
 */
export function computeDiodeIvPoint(voltageV, vForward = 0.7, vZener = 5.1) {
  const v = Number(voltageV) || 0;
  if (v >= 0) {
    const excess = v - vForward;
    if (excess <= -0.15) return 0;
    const iMa = Math.min(40, Math.exp((v - vForward) * 14) * 10);
    return Number(iMa.toFixed(2));
  }
  if (v <= -vZener) {
    const iMa = Math.max(-40, -Math.exp((-v - vZener) * 10) * 8);
    return Number(iMa.toFixed(2));
  }
  return -0.01;
}

export function mountDiodeIvWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  let vS = 5;
  let vF = 2.0;
  let iMa = 15;
  let reversed = false;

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

  const cVs = mk('V_s: ', 3.3, 12, 0.1, vS);
  const cVf = mk('V_f: ', 1.8, 3.4, 0.2, vF);
  const cI = mk('I: ', 5, 25, 1, iMa);

  const toggleRow = document.createElement('div');
  toggleRow.className = 'lsn-widget-toggle-row';
  const btnFwd = document.createElement('button');
  btnFwd.type = 'button';
  btnFwd.className = 'lsn-chip-btn';
  btnFwd.textContent = 'Doğru polarite';
  const btnRev = document.createElement('button');
  btnRev.type = 'button';
  btnRev.className = 'lsn-chip-btn is-danger';
  btnRev.textContent = 'Hata: LED ters bağlı';
  toggleRow.append(btnFwd, btnRev);

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 420 132');

  const metrics = document.createElement('div');
  metrics.className = 'lsn-metric-grid';
  const banner = document.createElement('div');
  banner.className = 'lsn-fault-banner';

  wrap.append(ctrl, toggleRow, svg, metrics, banner);
  container.appendChild(wrap);

  const render = () => {
    vS = Number(cVs.inp.value);
    vF = Number(cVf.inp.value);
    iMa = Number(cI.inp.value);
    cVs.sp.textContent = `${vS.toFixed(1)} V`;
    cVf.sp.textContent = `${vF.toFixed(1)} V`;
    cI.sp.textContent = `${iMa} mA`;
    btnFwd.classList.toggle('is-active', !reversed);
    btnRev.classList.toggle('is-active', reversed);

    const calc = computeLedResistor(vS, vF, iMa);

    // I-V eğrisi çizimi (-6 V .. +3.6 V)
    const ox = 250;
    const oy = 76;
    const xScale = 36;
    const yScale = 1.45;
    let dPath = '';
    for (let i = 0; i <= 64; i++) {
      const v = -6 + (i / 64) * (3.6 + 6);
      const curr = computeDiodeIvPoint(v, vF, 5.1);
      const x = ox + v * xScale;
      const y = oy - curr * yScale;
      dPath += `${i === 0 ? 'M' : 'L'}${Math.max(16, Math.min(404, x)).toFixed(1)},${Math.max(12, Math.min(120, y)).toFixed(1)} `;
    }

    svg.innerHTML = `
      <rect x="4" y="4" width="412" height="124" rx="10" fill="#f7f5f0" stroke="rgba(30,30,28,0.08)"/>
      <line x1="16" y1="${oy}" x2="404" y2="${oy}" stroke="#8a8f94" stroke-width="1"/>
      <line x1="${ox}" y1="12" x2="${ox}" y2="120" stroke="#8a8f94" stroke-width="1"/>
      <path d="${dPath}" fill="none" stroke="${reversed ? '#a63d20' : '#2c6482'}" stroke-width="2.4"/>
      <text x="26" y="24" font-size="9.5" fill="#7c4a0d">Zener kırılması (-5.1 V)</text>
      <text x="394" y="24" text-anchor="end" font-size="9.5" fill="#2c6482">İleri bölge (V_f ≈ ${vF.toFixed(1)} V)</text>
      <text x="394" y="${oy + 12}" text-anchor="end" font-size="9" fill="#55554f">+V</text>
      <text x="20" y="${oy + 12}" font-size="9" fill="#55554f">-V</text>
    `;

    if (reversed) {
      metrics.innerHTML = `
        <div class="lsn-metric-box"><span class="lsn-metric-label">Durum</span><span class="lsn-metric-val is-danger">Işık yok</span></div>
        <div class="lsn-metric-box"><span class="lsn-metric-label">Akım</span><span class="lsn-metric-val">~0 mA</span></div>
      `;
      banner.className = 'lsn-fault-banner';
      banner.textContent = 'Ters polarite: Diyot ters yönde akımı engeller. Yüksek ters gerilime zorlanırsa LED hasar görebilir.';
    } else if (!calc.ok) {
      metrics.innerHTML = `
        <div class="lsn-metric-box"><span class="lsn-metric-label">Durum</span><span class="lsn-metric-val is-danger">V_s yetersiz</span></div>
      `;
      banner.className = 'lsn-fault-banner';
      banner.textContent = `Kaynak gerilimi (${vS.toFixed(1)} V), LED ileri geriliminden (${vF.toFixed(1)} V) düşük olduğu için LED iletime geçemez.`;
    } else {
      metrics.innerHTML = `
        <div class="lsn-metric-box"><span class="lsn-metric-label">Gerekli R</span><span class="lsn-metric-val is-ok">${formatSI(calc.resistanceOhm, 'Ω')}</span></div>
        <div class="lsn-metric-box"><span class="lsn-metric-label">Direnç gücü</span><span class="lsn-metric-val">${formatSI(calc.resistorPowerW, 'W')}</span></div>
        <div class="lsn-metric-box"><span class="lsn-metric-label">LED gücü</span><span class="lsn-metric-val">${formatSI(calc.ledPowerW, 'W')}</span></div>
      `;
      banner.className = 'lsn-fault-banner is-safe';
      banner.textContent = `R = (${vS.toFixed(1)} − ${vF.toFixed(1)}) / ${iMa} mA = ${formatSI(calc.resistanceOhm, 'Ω')}. Pratikte en yakın standart üst değer (ör. E12/E24) seçilir.`;
    }
  };

  [cVs.inp, cVf.inp, cI.inp].forEach((el) => el.addEventListener('input', render));
  btnFwd.addEventListener('click', () => {
    reversed = false;
    render();
  });
  btnRev.addEventListener('click', () => {
    reversed = true;
    render();
  });
  render();
}
