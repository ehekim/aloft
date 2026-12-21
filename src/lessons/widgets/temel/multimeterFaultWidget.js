/**
 * Temel Widget 2: Multimetre Bağlantı Hatası Simülatörü (`multimeterFault`)
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Saf multimetre bağlantı denetimi (birim testlere açıktır).
 * @param {'voltmeter'|'ammeter'} mode
 * @param {'parallel'|'series'} wiring
 * @param {number} [sourceV=9]
 * @param {number} [loadOhm=100]
 */
export function evaluateMultimeterWiring(mode, wiring, sourceV = 9, loadOhm = 100) {
  if (mode === 'voltmeter' && wiring === 'parallel') {
    return {
      status: 'ok',
      title: 'Doğru bağlantı: Voltmetre paralel',
      reading: `${sourceV.toFixed(1)} V`,
      meterCurrentA: sourceV / 10e6,
      detail: 'Voltmetrenin iç direnci çok yüksektir (tipik ~10 MΩ). Yük üzerinden akımı bozmadan gerilim farkını okur.'
    };
  }
  if (mode === 'ammeter' && wiring === 'series') {
    const iA = sourceV / loadOhm;
    return {
      status: 'ok',
      title: 'Doğru bağlantı: Ampermetre seri',
      reading: `${(iA * 1000).toFixed(1)} mA`,
      meterCurrentA: iA,
      detail: 'Ampermetrenin iç direnci çok düşüktür. Devre yolunun içine seri bağlandığında yük akımını neredeyse etkilemeden ölçer.'
    };
  }
  if (mode === 'ammeter' && wiring === 'parallel') {
    const surgeA = sourceV / 0.1;
    return {
      status: 'fault',
      title: 'Tehlikeli hata: Ampermetre paralel bağlandı',
      reading: `~${surgeA.toFixed(0)} A ani akım`,
      meterCurrentA: surgeA,
      detail: 'Ampermetre neredeyse kısa devre gibidir. Kaynağa veya yüke paralel bağlandığında çok büyük akım geçer ve cihaz sigortasını attırır.'
    };
  }
  return {
    status: 'warn',
    title: 'Yanlış bağlantı: Voltmetre seri bağlandı',
    reading: `~${sourceV.toFixed(1)} V (yük çalışmaz)`,
    meterCurrentA: sourceV / (10e6 + loadOhm),
    detail: 'Voltmetrenin çok yüksek iç direnci akımı neredeyse sıfıra indirir. Devre çalışmaz ve yük üzerindeki akım ölçülemez.'
  };
}

export function mountMultimeterFaultWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  let mode = 'voltmeter';
  let wiring = 'parallel';

  const modeRow = document.createElement('div');
  modeRow.className = 'lsn-widget-toggle-row';
  const btnV = document.createElement('button');
  btnV.type = 'button';
  btnV.className = 'lsn-chip-btn';
  btnV.textContent = 'Mod: Voltmetre (V)';
  const btnA = document.createElement('button');
  btnA.type = 'button';
  btnA.className = 'lsn-chip-btn';
  btnA.textContent = 'Mod: Ampermetre (A)';
  modeRow.append(btnV, btnA);

  const wireRow = document.createElement('div');
  wireRow.className = 'lsn-widget-toggle-row';
  const btnPar = document.createElement('button');
  btnPar.type = 'button';
  btnPar.className = 'lsn-chip-btn';
  btnPar.textContent = 'Bağlantı: Paralel';
  const btnSer = document.createElement('button');
  btnSer.type = 'button';
  btnSer.className = 'lsn-chip-btn';
  btnSer.textContent = 'Bağlantı: Seri';
  wireRow.append(btnPar, btnSer);

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 420 150');

  const banner = document.createElement('div');
  banner.className = 'lsn-fault-banner';

  wrap.append(modeRow, wireRow, svg, banner);
  container.appendChild(wrap);

  const draw = () => {
    const res = evaluateMultimeterWiring(mode, wiring, 9, 100);
    btnV.classList.toggle('is-active', mode === 'voltmeter');
    btnA.classList.toggle('is-active', mode === 'ammeter');
    btnPar.classList.toggle('is-active', wiring === 'parallel');
    btnSer.classList.toggle('is-active', wiring === 'series');
    btnPar.classList.toggle('is-danger', mode === 'ammeter' && wiring === 'parallel');

    const meterColor = res.status === 'fault' ? '#a63d20' : res.status === 'ok' ? '#226644' : '#8a5a0c';
    const meterLabel = mode === 'voltmeter' ? 'V' : 'A';
    const meterMarkup =
      wiring === 'parallel'
        ? `<line x1="250" y1="30" x2="340" y2="30" stroke="${meterColor}" stroke-width="2.5"/>
           <line x1="250" y1="120" x2="340" y2="120" stroke="${meterColor}" stroke-width="2.5"/>
           <line x1="340" y1="30" x2="340" y2="120" stroke="${meterColor}" stroke-width="2.5"/>
           <circle cx="340" cy="75" r="22" fill="#ffffff" stroke="${meterColor}" stroke-width="2.5"/>
           <text x="340" y="80" text-anchor="middle" font-size="14" font-weight="700" fill="${meterColor}">${meterLabel}</text>`
        : `<circle cx="150" cy="30" r="20" fill="#ffffff" stroke="${meterColor}" stroke-width="2.5"/>
           <text x="150" y="35" text-anchor="middle" font-size="14" font-weight="700" fill="${meterColor}">${meterLabel}</text>`;

    svg.innerHTML = `
      <rect x="4" y="4" width="412" height="142" rx="10" fill="#f7f5f0" stroke="rgba(30,30,28,0.08)"/>
      <polyline points="60,60 60,30 250,30 250,120 60,120 60,90" fill="none" stroke="#3c444c" stroke-width="2.5"/>
      <line x1="44" y1="60" x2="76" y2="60" stroke="#1e1e1c" stroke-width="3"/>
      <line x1="52" y1="90" x2="68" y2="90" stroke="#1e1e1c" stroke-width="3"/>
      <text x="26" y="79" font-size="11" fill="#44443f">9 V</text>
      <rect x="236" y="54" width="28" height="42" rx="4" fill="#e6ecf0" stroke="#2c6482" stroke-width="2"/>
      <text x="250" y="79" text-anchor="middle" font-size="10" font-weight="600" fill="#1f536e">100Ω</text>
      ${meterMarkup}
      <text x="200" y="138" text-anchor="middle" font-size="11" fill="${meterColor}">Okuma: ${res.reading}</text>
    `;

    banner.className = `lsn-fault-banner${res.status === 'ok' ? ' is-safe' : ''}`;
    banner.textContent = `${res.title}. ${res.detail}`;
  };

  btnV.addEventListener('click', () => {
    mode = 'voltmeter';
    draw();
  });
  btnA.addEventListener('click', () => {
    mode = 'ammeter';
    draw();
  });
  btnPar.addEventListener('click', () => {
    wiring = 'parallel';
    draw();
  });
  btnSer.addEventListener('click', () => {
    wiring = 'series';
    draw();
  });
  draw();
}
