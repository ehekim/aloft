/**
 * Widget 5: Kare dalga / saat sinyali animasyonu ve frekans kontrolü.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export function mountSquareWaveWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  let cycles = 4;
  let playing = !prefersReducedMotion();

  const controls = document.createElement('div');
  controls.className = 'lsn-widget-controls';

  const lbl = document.createElement('label');
  const range = document.createElement('input');
  range.type = 'range';
  range.min = '2';
  range.max = '10';
  range.step = '1';
  range.value = String(cycles);
  const valEl = document.createElement('span');
  lbl.append('Frekans (tempo): ', range, valEl);

  const btnPlay = document.createElement('button');
  btnPlay.type = 'button';
  btnPlay.className = 'lsn-btn';
  controls.append(lbl, btnPlay);

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 560 120');

  const baseLine = document.createElementNS(SVG_NS, 'line');
  baseLine.setAttribute('x1', '20');
  baseLine.setAttribute('x2', '540');
  baseLine.setAttribute('y1', '90');
  baseLine.setAttribute('y2', '90');
  baseLine.setAttribute('stroke', 'rgba(30,30,28,0.18)');
  svg.appendChild(baseLine);

  const wave = document.createElementNS(SVG_NS, 'path');
  wave.setAttribute('fill', 'none');
  wave.setAttribute('stroke', '#2c6482');
  wave.setAttribute('stroke-width', '2.5');
  svg.appendChild(wave);

  const note = document.createElement('p');
  note.className = 'lsn-widget-note';

  let phase = 0;
  let rafId = null;
  let lastT = performance.now();

  const renderWave = () => {
    const startX = 24;
    const width = 512;
    const highY = 26;
    const lowY = 90;
    const stepW = width / cycles;
    let d = '';
    for (let i = -1; i <= cycles + 1; i++) {
      const x0 = startX + (i + phase) * stepW;
      const xMid = x0 + stepW * 0.5;
      const x1 = x0 + stepW;
      d += `${d ? 'L' : 'M'} ${x0.toFixed(1)} ${lowY} L ${x0.toFixed(1)} ${highY} L ${xMid.toFixed(1)} ${highY} L ${xMid.toFixed(1)} ${lowY} L ${x1.toFixed(1)} ${lowY} `;
    }
    wave.setAttribute('d', d);
    valEl.textContent = `${cycles}x`;
    btnPlay.textContent = playing ? 'Duraklat' : 'Oynat';
    note.textContent = 'Saat sinyali bir orkestra şefi gibidir. Her yükselen kenar, işlemciye bir sonraki adımı atması için düzenli tempo verir.';
  };

  range.addEventListener('input', () => {
    cycles = Number(range.value);
    renderWave();
  });
  btnPlay.addEventListener('click', () => {
    playing = !playing;
    renderWave();
  });

  renderWave();
  wrap.append(controls, svg, note);
  container.appendChild(wrap);

  const tick = (now) => {
    const dt = Math.min((now - lastT) / 1000, 0.05);
    lastT = now;
    if (playing) {
      phase = (phase + dt * 0.35 * (cycles / 4)) % 1;
      renderWave();
    }
    rafId = requestAnimationFrame(tick);
  };
  if (!prefersReducedMotion()) {
    rafId = requestAnimationFrame(tick);
  }

  return () => {
    if (rafId !== null) cancelAnimationFrame(rafId);
    wrap.remove();
  };
}
