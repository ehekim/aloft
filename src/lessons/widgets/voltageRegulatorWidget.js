/**
 * Widget 7: Doğrusal gerilim düşürme (giriş / çıkış / akım / ısı çubuğu).
 */

/**
 * Saf doğrusal regülatör güç ve ısı hesabı (birim testlere açıktır).
 * @param {number} vinV
 * @param {number} voutV
 * @param {number} currentMa
 */
export function computeLinearRegulator(vinV, voutV, currentMa) {
  const vin = Math.max(0, Number(vinV) || 0);
  const vout = Math.max(0, Number(voutV) || 0);
  const iA = Math.max(0, Number(currentMa) || 0) / 1000;
  const dropoutV = Math.max(0, vin - vout);
  const heatW = dropoutV * iA;
  const loadW = vout * iA;
  const totalW = vin * iA;
  const efficiencyPct = totalW > 0 ? (loadW / totalW) * 100 : 0;
  return {
    vinV: vin,
    voutV: vout,
    currentMa: Number((iA * 1000).toFixed(1)),
    dropV: Number(dropoutV.toFixed(2)),
    heatW: Number(heatW.toFixed(3)),
    efficiencyPct: Number(efficiencyPct.toFixed(1))
  };
}

export function mountVoltageRegulatorWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  let vin = 5.0;
  let vout = 3.3;
  let currentMa = 250;

  const controls = document.createElement('div');
  controls.className = 'lsn-widget-controls';

  const makeSlider = (label, min, max, step, val, onInput) => {
    const lbl = document.createElement('label');
    const inp = document.createElement('input');
    inp.type = 'range';
    inp.min = String(min);
    inp.max = String(max);
    inp.step = String(step);
    inp.value = String(val);
    const span = document.createElement('span');
    inp.addEventListener('input', () => onInput(Number(inp.value)));
    lbl.append(label, inp, span);
    return { lbl, span };
  };

  const sIn = makeSlider('Giriş: ', 3.5, 12, 0.1, vin, (v) => {
    vin = v;
    sync();
  });
  const sCur = makeSlider('Akım: ', 20, 800, 10, currentMa, (v) => {
    currentMa = v;
    sync();
  });
  controls.append(sIn.lbl, sCur.lbl);

  const barWrap = document.createElement('div');
  barWrap.style.display = 'flex';
  barWrap.style.flexDirection = 'column';
  barWrap.style.gap = '6px';

  const barLabel = document.createElement('div');
  barLabel.style.fontSize = '12.5px';
  barLabel.style.color = '#33332f';

  const track = document.createElement('div');
  track.style.height = '14px';
  track.style.borderRadius = '999px';
  track.style.background = 'rgba(30,30,28,0.08)';
  track.style.overflow = 'hidden';

  const fill = document.createElement('div');
  fill.style.height = '100%';
  fill.style.transition = 'width 0.15s ease, background 0.15s ease';
  track.appendChild(fill);
  barWrap.append(barLabel, track);

  const note = document.createElement('p');
  note.className = 'lsn-widget-note';

  const sync = () => {
    const res = computeLinearRegulator(vin, vout, currentMa);
    sIn.span.textContent = `${res.vinV.toFixed(1)} V`;
    sCur.span.textContent = `${res.currentMa} mA`;
    const heatPct = Math.min(100, (res.heatW / 2.5) * 100);
    fill.style.width = `${heatPct.toFixed(1)}%`;
    fill.style.background = res.heatW > 1.2 ? '#b85c38' : res.heatW > 0.5 ? '#c48a2c' : '#2f855a';
    barLabel.textContent = `Çıkış: ${vout.toFixed(1)} V · Düşüş: ${res.dropV.toFixed(2)} V · Isı kaybı: ${res.heatW.toFixed(2)} W · Verim: %${res.efficiencyPct.toFixed(1)}`;
    note.textContent =
      res.heatW > 1.2
        ? 'Isı kaybı oldukça yükseldi. Giriş gerilimi büyüdükçe doğrusal regülatör aradaki farkı ısıya çevirir ve soğutma gerektirir.'
        : 'Doğrusal regülatör giriş ve çıkış arasındaki farkı sessizce ısıya dönüştürerek çıkış gerilimini sabit tutar.';
  };

  sync();
  wrap.append(controls, barWrap, note);
  container.appendChild(wrap);
  return () => wrap.remove();
}
