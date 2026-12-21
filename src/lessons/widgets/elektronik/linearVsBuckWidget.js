/**
 * Elektronik M4 Widget: Lineer Regülatör vs Buck Dönüştürücü (`linearVsBuck`)
 */

import { formatSI } from '../../calc/units.js';

/**
 * Saf lineer vs buck ısı ve verim karşılaştırması (birim testlere açıktır).
 */
export function compareLinearVsBuck(vIn, vOut, iOutMa, buckEff = 0.88) {
  const vin = Math.max(3.4, Number(vIn) || 12);
  const vout = Math.max(1.2, Math.min(vin - 0.1, Number(vOut) || 3.3));
  const iOut = Math.max(0.01, (Number(iOutMa) || 500) / 1000);
  const pOut = vout * iOut;

  const linHeatW = (vin - vout) * iOut;
  const linInW = vin * iOut;
  const linEffPct = (pOut / linInW) * 100;

  const eta = Math.max(0.5, Math.min(0.97, Number(buckEff) || 0.88));
  const buckInW = pOut / eta;
  const buckHeatW = buckInW - pOut;
  const buckInMa = (buckInW / vin) * 1000;

  return {
    pOutW: Number(pOut.toFixed(3)),
    linear: {
      heatW: Number(linHeatW.toFixed(3)),
      effPct: Number(linEffPct.toFixed(1)),
      iInMa: Number((iOut * 1000).toFixed(1))
    },
    buck: {
      heatW: Number(buckHeatW.toFixed(3)),
      effPct: Number((eta * 100).toFixed(1)),
      iInMa: Number(buckInMa.toFixed(1))
    }
  };
}

export function mountLinearVsBuckWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  let vIn = 12;
  let iMa = 500;

  const ctrl = document.createElement('div');
  ctrl.className = 'lsn-widget-controls';

  const vInEl = document.createElement('input');
  vInEl.type = 'range';
  vInEl.min = '5';
  vInEl.max = '24';
  vInEl.step = '0.5';
  vInEl.value = String(vIn);
  const vSp = document.createElement('span');

  const iEl = document.createElement('input');
  iEl.type = 'range';
  iEl.min = '100';
  iEl.max = '1000';
  iEl.step = '50';
  iEl.value = String(iMa);
  const iSp = document.createElement('span');

  const l1 = document.createElement('label');
  l1.append('V_in: ', vInEl, vSp);
  const l2 = document.createElement('label');
  l2.append('I_yük: ', iEl, iSp);
  ctrl.append(l1, l2);

  const bars = document.createElement('div');
  bars.style.cssText = 'display:flex;flex-direction:column;gap:8px;';

  const metrics = document.createElement('div');
  metrics.className = 'lsn-metric-grid';
  const note = document.createElement('p');
  note.className = 'lsn-widget-note';

  wrap.append(ctrl, bars, metrics, note);
  container.appendChild(wrap);

  const render = () => {
    vIn = Number(vInEl.value);
    iMa = Number(iEl.value);
    vSp.textContent = `${vIn.toFixed(1)} V`;
    iSp.textContent = `${iMa} mA`;
    const r = compareLinearVsBuck(vIn, 3.3, iMa, 0.88);
    const maxHeat = Math.max(1, r.linear.heatW, r.buck.heatW);

    const barRow = (title, valW, eff, color) => {
      const pct = Math.min(100, (valW / maxHeat) * 100);
      return `<div>
        <div style="font-size:11.5px;color:#44443f;margin-bottom:2px;">${title}: <strong>${formatSI(valW, 'W')}</strong> ısı · Verim <strong>%${eff}</strong></div>
        <div style="height:12px;border-radius:999px;background:rgba(30,30,28,0.08);overflow:hidden;">
          <div style="height:100%;width:${pct}%;background:${color};transition:width 0.14s ease;"></div>
        </div>
      </div>`;
    };

    bars.innerHTML =
      barRow('Doğrusal regülatör (3.3 V çıkış)', r.linear.heatW, r.linear.effPct, '#a63d20') +
      barRow('Buck dönüştürücü (ör. %88 verim)', r.buck.heatW, r.buck.effPct, '#2f855a');

    metrics.innerHTML = `
      <div class="lsn-metric-box"><span class="lsn-metric-label">Çıkış gücü</span><span class="lsn-metric-val">${formatSI(r.pOutW, 'W')}</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">Lineer I_in</span><span class="lsn-metric-val">${r.linear.iInMa} mA</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">Buck I_in</span><span class="lsn-metric-val is-ok">${r.buck.iInMa} mA</span></div>
    `;

    note.textContent =
      r.linear.heatW > 1.0
        ? `Doğrusal regülatörde ${formatSI(r.linear.heatW, 'W')} ısı oluşuyor; küçük SMD kılıflarda aşırı ısınmayı önlemek için buck dönüştürücü tercih edilir.`
        : 'Giriş-çıkış farkı ve akım düşükken doğrusal regülatör sade ve sessiz bir çözümdür.';
  };

  vInEl.addEventListener('input', render);
  iEl.addEventListener('input', render);
  render();
}
