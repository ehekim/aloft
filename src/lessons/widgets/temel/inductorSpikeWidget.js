/**
 * Temel Widget 9: Bobin Akımı ve Gerilim Sıçraması / Flyback Diyotu (`inductorSpike`)
 */

import { formatSI } from '../../calc/units.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Saf bobin anahtarlama sıçrama hesabı (birim testlere açıktır).
 */
export function computeInductorSpike(lHenry, currentA, cutTimeS, hasFlyback = false, supplyV = 12) {
  const l = Math.max(1e-6, Number(lHenry) || 0.02);
  const i = Math.max(0.01, Number(currentA) || 0.5);
  const dt = Math.max(1e-6, Number(cutTimeS) || 100e-6);
  const rawSpikeV = (l * i) / dt;
  const clampedV = hasFlyback ? supplyV + 0.7 : rawSpikeV;
  const energyJ = 0.5 * l * i * i;
  return {
    rawSpikeV: Number(rawSpikeV.toFixed(1)),
    peakVoltageV: Number(clampedV.toFixed(1)),
    energyJ: Number(energyJ.toFixed(6)),
    safe: hasFlyback || rawSpikeV < 40
  };
}

export function mountInductorSpikeWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  let lMh = 20;
  let iA = 0.8;
  let hasFlyback = false;

  const ctrl = document.createElement('div');
  ctrl.className = 'lsn-widget-controls';

  const lIn = document.createElement('input');
  lIn.type = 'range';
  lIn.min = '5';
  lIn.max = '100';
  lIn.step = '5';
  lIn.value = String(lMh);
  const lSp = document.createElement('span');

  const iIn = document.createElement('input');
  iIn.type = 'range';
  iIn.min = '0.2';
  iIn.max = '2';
  iIn.step = '0.1';
  iIn.value = String(iA);
  const iSp = document.createElement('span');

  const ll = document.createElement('label');
  ll.append('L: ', lIn, lSp);
  const li = document.createElement('label');
  li.append('I: ', iIn, iSp);
  ctrl.append(ll, li);

  const toggleRow = document.createElement('div');
  toggleRow.className = 'lsn-widget-toggle-row';
  const btnNo = document.createElement('button');
  btnNo.type = 'button';
  btnNo.className = 'lsn-chip-btn is-danger';
  btnNo.textContent = 'Flyback diyotu: Yok';
  const btnYes = document.createElement('button');
  btnYes.type = 'button';
  btnYes.className = 'lsn-chip-btn';
  btnYes.textContent = 'Flyback diyotu: Takılı';
  toggleRow.append(btnNo, btnYes);

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 420 132');

  const metrics = document.createElement('div');
  metrics.className = 'lsn-metric-grid';
  const banner = document.createElement('div');
  banner.className = 'lsn-fault-banner';

  wrap.append(ctrl, toggleRow, svg, metrics, banner);
  container.appendChild(wrap);

  const render = () => {
    lMh = Number(lIn.value);
    iA = Number(iIn.value);
    lSp.textContent = `${lMh} mH`;
    iSp.textContent = `${iA.toFixed(1)} A`;
    btnNo.classList.toggle('is-active', !hasFlyback);
    btnYes.classList.toggle('is-active', hasFlyback);

    const res = computeInductorSpike(lMh * 1e-3, iA, 100e-6, hasFlyback, 12);
    const maxScale = Math.max(250, res.rawSpikeV * 1.1);
    const spikePx = Math.min(92, (res.peakVoltageV / maxScale) * 92);
    const color = hasFlyback ? '#2f855a' : '#a63d20';

    svg.innerHTML = `
      <rect x="4" y="4" width="412" height="124" rx="10" fill="#f7f5f0" stroke="rgba(30,30,28,0.08)"/>
      <line x1="28" y1="106" x2="394" y2="106" stroke="#7f858a" stroke-width="1.2"/>
      <polyline points="28,96 150,96 154,${(96 - spikePx).toFixed(1)} 164,96 394,96" fill="none" stroke="${color}" stroke-width="2.5"/>
      <text x="154" y="${Math.max(18, 90 - spikePx).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="600" fill="${color}">${res.peakVoltageV.toFixed(0)} V tepe</text>
      <text x="154" y="119" text-anchor="middle" font-size="10" fill="#55554f">Anahtar açılma anı (Δt = 100 µs)</text>
    `;

    metrics.innerHTML = `
      <div class="lsn-metric-box"><span class="lsn-metric-label">Oluşan tepe</span><span class="lsn-metric-val ${hasFlyback ? 'is-ok' : 'is-danger'}">${res.peakVoltageV.toFixed(1)} V</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">Korumasız</span><span class="lsn-metric-val">${res.rawSpikeV.toFixed(0)} V</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">Enerji (½LI²)</span><span class="lsn-metric-val">${formatSI(res.energyJ, 'J')}</span></div>
    `;

    banner.className = `lsn-fault-banner${hasFlyback ? ' is-safe' : ''}`;
    banner.textContent = hasFlyback
      ? 'Flyback diyotu bobindeki manyetik enerjiyi kapalı bir döngüden güvenli şekilde sönümleyerek gerilim sıçramasını ~12.7 V seviyesinde sınırlar.'
      : 'Koruma yoksa bobin akımı aniden kesildiğinde yüksek ters gerilim oluşur; anahtar kontağında kıvılcım ve sürücü transistörde bozulma görülür.';
  };

  lIn.addEventListener('input', render);
  iIn.addEventListener('input', render);
  btnNo.addEventListener('click', () => {
    hasFlyback = false;
    render();
  });
  btnYes.addEventListener('click', () => {
    hasFlyback = true;
    render();
  });
  render();
}
