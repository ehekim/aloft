/**
 * Temel Widget 4: Güç ve Isınma Çubuğu (`powerHeat`)
 */

import { formatSI } from '../../calc/units.js';

/**
 * Saf direnç güç ve ısınma hesabı (birim testlere açıktır).
 */
export function evaluateResistorPower(voltageV, resistanceOhm, ratingW = 0.25) {
  const v = Math.max(0, Number(voltageV) || 0);
  const r = Math.max(1, Number(resistanceOhm) || 1);
  const cap = Math.max(0.05, Number(ratingW) || 0.25);
  const currentA = v / r;
  const powerW = currentA * currentA * r;
  const ratioPct = (powerW / cap) * 100;
  let status = 'ok';
  let label = 'Güvenli aralık';
  if (ratioPct > 100) {
    status = 'over';
    label = 'Aşırı ısınma riski';
  } else if (ratioPct > 70) {
    status = 'warn';
    label = 'Sınıra yakın (bir üst watt değeri önerilir)';
  }
  return {
    currentA: Number(currentA.toFixed(6)),
    powerW: Number(powerW.toFixed(5)),
    ratioPct: Number(ratioPct.toFixed(1)),
    ratingW: cap,
    status,
    label
  };
}

export function mountPowerHeatWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  let v = 9;
  let r = 220;
  let rating = 0.25;

  const ctrl = document.createElement('div');
  ctrl.className = 'lsn-widget-controls';

  const vIn = document.createElement('input');
  vIn.type = 'range';
  vIn.min = '3';
  vIn.max = '15';
  vIn.step = '0.5';
  vIn.value = String(v);
  const vSpan = document.createElement('span');

  const rIn = document.createElement('input');
  rIn.type = 'range';
  rIn.min = '47';
  rIn.max = '1000';
  rIn.step = '1';
  rIn.value = String(r);
  const rSpan = document.createElement('span');

  const l1 = document.createElement('label');
  l1.append('V: ', vIn, vSpan);
  const l2 = document.createElement('label');
  l2.append('R: ', rIn, rSpan);
  ctrl.append(l1, l2);

  const ratRow = document.createElement('div');
  ratRow.className = 'lsn-widget-toggle-row';
  const ratings = [0.25, 0.5, 1.0];
  const ratBtns = ratings.map((w) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lsn-chip-btn';
    b.textContent = `${w} W kılıf`;
    b.addEventListener('click', () => {
      rating = w;
      render();
    });
    ratRow.appendChild(b);
    return { w, b };
  });

  const barWrap = document.createElement('div');
  barWrap.style.cssText = 'height:14px;border-radius:999px;background:rgba(30,30,28,0.08);overflow:hidden;';
  const barFill = document.createElement('div');
  barFill.style.cssText = 'height:100%;transition:width 0.15s ease,background 0.15s ease;';
  barWrap.appendChild(barFill);

  const metrics = document.createElement('div');
  metrics.className = 'lsn-metric-grid';
  const banner = document.createElement('div');
  banner.className = 'lsn-fault-banner';

  wrap.append(ctrl, ratRow, barWrap, metrics, banner);
  container.appendChild(wrap);

  const render = () => {
    v = Number(vIn.value);
    r = Number(rIn.value);
    vSpan.textContent = `${v.toFixed(1)} V`;
    rSpan.textContent = `${r} Ω`;
    const res = evaluateResistorPower(v, r, rating);

    for (const item of ratBtns) {
      item.b.classList.toggle('is-active', item.w === rating);
    }

    const wPct = Math.min(100, res.ratioPct);
    barFill.style.width = `${wPct}%`;
    barFill.style.background =
      res.status === 'over' ? '#a63d20' : res.status === 'warn' ? '#c97a16' : '#2f855a';

    metrics.innerHTML = `
      <div class="lsn-metric-box"><span class="lsn-metric-label">Akım (I)</span><span class="lsn-metric-val">${formatSI(res.currentA, 'A')}</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">Güç (I²R)</span><span class="lsn-metric-val ${res.status === 'over' ? 'is-danger' : ''}">${formatSI(res.powerW, 'W')}</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">Kapasite oranı</span><span class="lsn-metric-val ${res.status === 'over' ? 'is-danger' : 'is-ok'}">%${res.ratioPct}</span></div>
    `;

    banner.className = `lsn-fault-banner${res.status === 'ok' ? ' is-safe' : ''}`;
    banner.textContent =
      res.status === 'over'
        ? `${res.label}: ${rating} W direnç sınırı aştı. Daha büyük watt kılıfı (ör. 0.5 W veya 1 W) ya da daha yüksek direnç seç.`
        : res.status === 'warn'
          ? `${res.label}. Tasarımda genelde en az %50 güvenlik payı bırakılır.`
          : `${res.label}: ${rating} W direnç bu güçte serin ve güvenli çalışır.`;
  };

  vIn.addEventListener('input', render);
  rIn.addEventListener('input', render);
  render();
}
