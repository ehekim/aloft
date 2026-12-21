/**
 * Elektronik M6 Widget 3: Standart 50 Hz Servo Darbe Kontrolü (`servoPulse`)
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Saf servo darbe genişliği -> açı hesabı (birim testlere açıktır).
 */
export function computeServoAngle(pulseMs, periodMs = 20) {
  const p = Math.max(1.0, Math.min(2.0, Number(pulseMs) || 1.5));
  const per = Math.max(5, Number(periodMs) || 20);
  const angleDeg = ((p - 1.0) / 1.0) * 180;
  const dutyPct = (p / per) * 100;
  return {
    pulseMs: Number(p.toFixed(2)),
    periodMs: per,
    angleDeg: Number(angleDeg.toFixed(1)),
    dutyPct: Number(dutyPct.toFixed(2))
  };
}

export function mountServoPulseWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  let pulseMs = 1.5;

  const ctrl = document.createElement('div');
  ctrl.className = 'lsn-widget-controls';
  const pEl = document.createElement('input');
  pEl.type = 'range';
  pEl.min = '1.0';
  pEl.max = '2.0';
  pEl.step = '0.05';
  pEl.value = String(pulseMs);
  const pSp = document.createElement('span');
  const lbl = document.createElement('label');
  lbl.append('Darbe genişliği: ', pEl, pSp);
  ctrl.appendChild(lbl);

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 420 116');

  const metrics = document.createElement('div');
  metrics.className = 'lsn-metric-grid';

  wrap.append(ctrl, svg, metrics);
  container.appendChild(wrap);

  const render = () => {
    pulseMs = Number(pEl.value);
    pSp.textContent = `${pulseMs.toFixed(2)} ms`;
    const r = computeServoAngle(pulseMs, 20);
    const rad = ((180 - r.angleDeg) * Math.PI) / 180;
    const cx = 328;
    const cy = 78;
    const armX = cx + Math.cos(rad) * 44;
    const armY = cy - Math.sin(rad) * 44;
    const hiW = (r.pulseMs / 20) * 200;

    svg.innerHTML = `
      <rect x="4" y="4" width="412" height="108" rx="10" fill="#f7f5f0" stroke="rgba(30,30,28,0.08)"/>
      <polyline points="20,82 28,82 28,36 ${(28 + hiW).toFixed(1)},36 ${(28 + hiW).toFixed(1)},82 228,82" fill="none" stroke="#2c6482" stroke-width="2.4"/>
      <text x="124" y="98" text-anchor="middle" font-size="9" fill="#55554f">Periyot: 20 ms (50 Hz) · Darbe: ${r.pulseMs.toFixed(2)} ms</text>
      <path d="M284,78 A44,44 0 0,1 372,78" fill="none" stroke="#b8bec6" stroke-width="2" stroke-dasharray="3 3"/>
      <line x1="${cx}" y1="${cy}" x2="${armX.toFixed(1)}" y2="${armY.toFixed(1)}" stroke="#2f855a" stroke-width="5" stroke-linecap="round"/>
      <circle cx="${cx}" cy="${cy}" r="7" fill="#1e1e1c"/>
      <text x="${cx}" y="98" text-anchor="middle" font-size="9.5" font-weight="600" fill="#226644">≈ ${r.angleDeg.toFixed(0)}°</text>
    `;

    metrics.innerHTML = `
      <div class="lsn-metric-box"><span class="lsn-metric-label">Tahmini açı</span><span class="lsn-metric-val is-ok">${r.angleDeg.toFixed(0)}°</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">Duty (50 Hz)</span><span class="lsn-metric-val">%${r.dutyPct}</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">Tipik aralık</span><span class="lsn-metric-val">1.0–2.0 ms</span></div>
    `;
  };

  pEl.addEventListener('input', render);
  render();
}
