/**
 * Elektronik M5 Widget 2: Sensör Gerilim Bölücü Eğrisi (`sensorDivider`)
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Saf NTC / LDR gerilim bölücü eğrisi (birim testlere açıktır).
 */
export function computeSensorDividerCurve(sensorType = 'ntc', valueParam = 25, vIn = 3.3, rFixed = 10000) {
  let rSensor;
  if (sensorType === 'ldr') {
    // Işık arttıkça (10..1000 lux) direnç logaritmik azalır (örnek model)
    const lux = Math.max(1, Number(valueParam) || 100);
    rSensor = Math.max(300, Math.min(200000, 120000 / Math.pow(lux, 0.72)));
  } else {
    // NTC 10k @ 25°C, B=3950 yaklaşık Steinhart-Beta modeli
    const tC = Number(valueParam);
    const tK = (Number.isFinite(tC) ? tC : 25) + 273.15;
    rSensor = 10000 * Math.exp(3950 * (1 / tK - 1 / 298.15));
  }
  const vOut = (vIn * rSensor) / (rFixed + rSensor);
  return {
    sensorType,
    rSensorOhm: Number(rSensor.toFixed(1)),
    vOut: Number(vOut.toFixed(3))
  };
}

export function mountSensorDividerWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  let type = 'ntc';
  let param = 25;

  const row = document.createElement('div');
  row.className = 'lsn-widget-toggle-row';
  const btnNtc = document.createElement('button');
  btnNtc.type = 'button';
  btnNtc.className = 'lsn-chip-btn';
  btnNtc.textContent = 'NTC termistör (0–80 °C)';
  const btnLdr = document.createElement('button');
  btnLdr.type = 'button';
  btnLdr.className = 'lsn-chip-btn';
  btnLdr.textContent = 'LDR foto direnç (10–1000 lx)';
  row.append(btnNtc, btnLdr);

  const ctrl = document.createElement('div');
  ctrl.className = 'lsn-widget-controls';
  const pEl = document.createElement('input');
  pEl.type = 'range';
  const pSp = document.createElement('span');
  const lbl = document.createElement('label');
  const lblTxt = document.createElement('span');
  lbl.append(lblTxt, pEl, pSp);
  ctrl.appendChild(lbl);

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 420 120');

  const metrics = document.createElement('div');
  metrics.className = 'lsn-metric-grid';

  wrap.append(row, ctrl, svg, metrics);
  container.appendChild(wrap);

  const setupRange = () => {
    if (type === 'ntc') {
      lblTxt.textContent = 'Sıcaklık: ';
      pEl.min = '0';
      pEl.max = '80';
      pEl.step = '1';
      param = 25;
      pEl.value = '25';
    } else {
      lblTxt.textContent = 'Aydınlık: ';
      pEl.min = '10';
      pEl.max = '1000';
      pEl.step = '10';
      param = 200;
      pEl.value = '200';
    }
  };

  const render = () => {
    param = Number(pEl.value);
    pSp.textContent = type === 'ntc' ? `${param} °C` : `${param} lx`;
    btnNtc.classList.toggle('is-active', type === 'ntc');
    btnLdr.classList.toggle('is-active', type === 'ldr');

    const cur = computeSensorDividerCurve(type, param, 3.3, 10000);
    const minP = type === 'ntc' ? 0 : 10;
    const maxP = type === 'ntc' ? 80 : 1000;
    const padL = 28;
    const w = 368;
    const h = 86;

    let d = '';
    for (let i = 0; i <= 40; i++) {
      const val = minP + (i / 40) * (maxP - minP);
      const pt = computeSensorDividerCurve(type, val, 3.3, 10000);
      const x = padL + (i / 40) * w;
      const y = 16 + h - (pt.vOut / 3.3) * h;
      d += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)} `;
    }
    const cx = padL + ((param - minP) / (maxP - minP)) * w;
    const cy = 16 + h - (cur.vOut / 3.3) * h;

    svg.innerHTML = `
      <rect x="4" y="4" width="412" height="112" rx="10" fill="#f7f5f0" stroke="rgba(30,30,28,0.08)"/>
      <line x1="${padL}" y1="${16 + h}" x2="${padL + w}" y2="${16 + h}" stroke="#7f858a" stroke-width="1"/>
      <path d="${d}" fill="none" stroke="#2c6482" stroke-width="2.3"/>
      <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4.5" fill="#2f855a"/>
      <text x="10" y="22" font-size="9" fill="#55554f">3.3V</text>
      <text x="12" y="${16 + h}" font-size="9" fill="#55554f">0V</text>
      <text x="${padL + w}" y="${16 + h + 12}" text-anchor="end" font-size="9" fill="#55554f">Doğrusal olmayan bölücü yanıtı</text>
    `;

    metrics.innerHTML = `
      <div class="lsn-metric-box"><span class="lsn-metric-label">Sensör direnci</span><span class="lsn-metric-val">${(cur.rSensorOhm / 1000).toFixed(2)} kΩ</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">Bölücü çıkışı</span><span class="lsn-metric-val is-ok">${cur.vOut.toFixed(2)} V</span></div>
    `;
  };

  btnNtc.addEventListener('click', () => {
    type = 'ntc';
    setupRange();
    render();
  });
  btnLdr.addEventListener('click', () => {
    type = 'ldr';
    setupRange();
    render();
  });
  pEl.addEventListener('input', render);
  setupRange();
  render();
}
