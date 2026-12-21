/**
 * Elektronik M5 Widget 3: Ultrasonik TRIG/ECHO Zamanlama (`ultrasonicTiming`)
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Saf ultrasonik süre -> mesafe hesabı (birim testlere açıktır).
 */
export function computeUltrasonicDistance(echoUs, speedMps = 343) {
  const tUs = Math.max(0, Number(echoUs) || 0);
  const v = Math.max(300, Number(speedMps) || 343);
  const distM = ((tUs * 1e-6) * v) / 2;
  const distCm = distM * 100;
  return {
    echoUs: tUs,
    distanceM: Number(distM.toFixed(4)),
    distanceCm: Number(distCm.toFixed(2)),
    inRange: distCm >= 2 && distCm <= 400
  };
}

export function mountUltrasonicTimingWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  let echoUs = 2900;

  const ctrl = document.createElement('div');
  ctrl.className = 'lsn-widget-controls';
  const tEl = document.createElement('input');
  tEl.type = 'range';
  tEl.min = '120';
  tEl.max = '24000';
  tEl.step = '60';
  tEl.value = String(echoUs);
  const tSp = document.createElement('span');
  const lbl = document.createElement('label');
  lbl.append('ECHO süresi: ', tEl, tSp);
  ctrl.appendChild(lbl);

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 420 112');

  const metrics = document.createElement('div');
  metrics.className = 'lsn-metric-grid';

  wrap.append(ctrl, svg, metrics);
  container.appendChild(wrap);

  const render = () => {
    echoUs = Number(tEl.value);
    tSp.textContent = `${echoUs} µs`;
    const r = computeUltrasonicDistance(echoUs, 343);
    const barW = Math.min(280, Math.max(12, (echoUs / 24000) * 280));

    svg.innerHTML = `
      <rect x="4" y="4" width="412" height="104" rx="10" fill="#f7f5f0" stroke="rgba(30,30,28,0.08)"/>
      <text x="16" y="34" font-size="10" fill="#2c6482">TRIG</text>
      <polyline points="56,38 64,38 64,22 76,22 76,38 394,38" fill="none" stroke="#2c6482" stroke-width="2"/>
      <text x="80" y="20" font-size="8.5" fill="#2c6482">10 µs</text>
      <text x="16" y="76" font-size="10" fill="#2f855a">ECHO</text>
      <polyline points="56,80 96,80 96,60 ${(96 + barW).toFixed(1)},60 ${(96 + barW).toFixed(1)},80 394,80" fill="none" stroke="#2f855a" stroke-width="2.2"/>
      <text x="${(96 + barW / 2).toFixed(1)}" y="54" text-anchor="middle" font-size="9" fill="#226644">${echoUs} µs</text>
      <text x="210" y="99" text-anchor="middle" font-size="9" fill="#55554f">Ölçümler arası en az ~60 ms bekleme yankı çakışmasını önler.</text>
    `;

    metrics.innerHTML = `
      <div class="lsn-metric-box"><span class="lsn-metric-label">Mesafe (cm)</span><span class="lsn-metric-val ${r.inRange ? 'is-ok' : 'is-danger'}">${r.distanceCm.toFixed(1)} cm</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">Mesafe (m)</span><span class="lsn-metric-val">${r.distanceM.toFixed(3)} m</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">Nominal aralık</span><span class="lsn-metric-val">${r.inRange ? '2–400 cm içi' : 'Sınır dışı'}</span></div>
    `;
  };

  tEl.addEventListener('input', render);
  render();
}
