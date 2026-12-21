/**
 * Elektronik M3 Widget: BJT / MOSFET Anahtar Devresi (`transistorSwitch`)
 */

import { formatSI } from '../../calc/units.js';

/**
 * Saf BJT taban direnci ve yük sürüş hesabı (birim testlere açıktır).
 */
export function computeBjtSwitch(vGpio, vSupply, loadCurrentMa, mode = 'bjt', beta = 20) {
  const vg = Math.max(1.8, Number(vGpio) || 3.3);
  const vs = Math.max(3.3, Number(vSupply) || 12);
  const iLoadA = Math.max(0.001, (Number(loadCurrentMa) || 100) / 1000);
  if (mode === 'direct') {
    const safeLimitMa = 12;
    return {
      mode,
      safe: loadCurrentMa <= safeLimitMa,
      gpioCurrentMa: Number(loadCurrentMa.toFixed(1)),
      resistorOhm: 0,
      lossW: Number((vs * iLoadA).toFixed(3)),
      message:
        loadCurrentMa > safeLimitMa
          ? `Tehlike: ${loadCurrentMa} mA doğrudan GPIO pinine bağlanamaz (güvenli sürekli öneri ~12 mA altı, üst sürücü sınırı 40 mA). Pin zarar görür.`
          : 'Çok küçük yükler (<=12 mA) uygun seri dirençle pinden sürülebilir.'
    };
  }
  if (mode === 'mosfet') {
    const rGate = 220;
    const rDsOn = 0.08;
    const lossW = iLoadA * iLoadA * rDsOn;
    return {
      mode,
      safe: true,
      gpioCurrentMa: 0.1,
      resistorOhm: rGate,
      lossW: Number(lossW.toFixed(4)),
      message: 'Logic-level MOSFET sürekli kapı akımı çekmez; 3.3 V ile tam iletime geçmesi için V_GS(th) değerinin yeterince düşük olması şarttır.'
    };
  }
  const iBaseA = iLoadA / Math.max(10, Number(beta) || 20);
  const vBe = 0.7;
  const rBase = (vg - vBe) / iBaseA;
  const lossW = 0.2 * iLoadA;
  return {
    mode,
    safe: iBaseA * 1000 <= 12,
    gpioCurrentMa: Number((iBaseA * 1000).toFixed(2)),
    resistorOhm: Number(rBase.toFixed(1)),
    lossW: Number(lossW.toFixed(4)),
    message: `NPN BJT doyma için zorlanmış beta≈${beta} ile tabandan yaklaşık ${(iBaseA * 1000).toFixed(1)} mA çekilir; pin rahat çalışır.`
  };
}

export function mountTransistorSwitchWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  let mode = 'bjt';
  let loadMa = 200;

  const toggleRow = document.createElement('div');
  toggleRow.className = 'lsn-widget-toggle-row';
  const modes = [
    { key: 'direct', label: 'Hata: Doğrudan GPIO', danger: true },
    { key: 'bjt', label: 'NPN BJT anahtar', danger: false },
    { key: 'mosfet', label: 'Logic-level MOSFET', danger: false }
  ];
  const btns = modes.map((m) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `lsn-chip-btn${m.danger ? ' is-danger' : ''}`;
    b.textContent = m.label;
    b.addEventListener('click', () => {
      mode = m.key;
      render();
    });
    toggleRow.appendChild(b);
    return { m, b };
  });

  const ctrl = document.createElement('div');
  ctrl.className = 'lsn-widget-controls';
  const lIn = document.createElement('input');
  lIn.type = 'range';
  lIn.min = '10';
  lIn.max = '500';
  lIn.step = '10';
  lIn.value = String(loadMa);
  const lSp = document.createElement('span');
  const lbl = document.createElement('label');
  lbl.append('Yük akımı: ', lIn, lSp);
  ctrl.appendChild(lbl);

  const metrics = document.createElement('div');
  metrics.className = 'lsn-metric-grid';
  const banner = document.createElement('div');
  banner.className = 'lsn-fault-banner';

  wrap.append(toggleRow, ctrl, metrics, banner);
  container.appendChild(wrap);

  const render = () => {
    loadMa = Number(lIn.value);
    lSp.textContent = `${loadMa} mA`;
    btns.forEach(({ m, b }) => b.classList.toggle('is-active', m.key === mode));
    const res = computeBjtSwitch(3.3, 12, loadMa, mode, 20);

    metrics.innerHTML = `
      <div class="lsn-metric-box"><span class="lsn-metric-label">GPIO akımı</span><span class="lsn-metric-val ${res.safe ? 'is-ok' : 'is-danger'}">${res.gpioCurrentMa} mA</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">${mode === 'mosfet' ? 'Kapı R_G' : mode === 'bjt' ? 'Taban R_B' : 'Sürücü'}</span><span class="lsn-metric-val">${res.resistorOhm > 0 ? formatSI(res.resistorOhm, 'Ω') : 'Yok'}</span></div>
      <div class="lsn-metric-box"><span class="lsn-metric-label">Anahtar kaybı</span><span class="lsn-metric-val">${formatSI(res.lossW, 'W')}</span></div>
    `;
    banner.className = `lsn-fault-banner${res.safe ? ' is-safe' : ''}`;
    banner.textContent = res.message;
  };

  lIn.addEventListener('input', render);
  render();
}
