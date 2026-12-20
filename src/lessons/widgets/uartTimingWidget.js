/**
 * Widget 8: UART zaman diyagramı (start, 8 data bit LSB-first, stop, baud hızı).
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Saf UART 8N1 çerçeve kodlayıcı (birim testlere açıktır).
 * @param {string} ch
 * @param {number} baud
 */
export function encodeUartFrame(ch = 'A', baud = 115200) {
  const safeChar = String(ch || 'A').slice(0, 1) || 'A';
  const code = safeChar.charCodeAt(0) & 0xff;
  const safeBaud = Math.max(300, Number(baud) || 115200);
  const dataBits = [];
  for (let i = 0; i < 8; i++) {
    dataBits.push((code >> i) & 1); // LSB-first
  }
  const frameBits = [0, ...dataBits, 1]; // start(0), 8 data, stop(1)
  const bitDurationUs = 1_000_000 / safeBaud;
  return {
    char: safeChar,
    ascii: code,
    baud: safeBaud,
    startBit: 0,
    dataBits,
    stopBit: 1,
    frameBits,
    bitDurationUs: Number(bitDurationUs.toFixed(2)),
    frameDurationUs: Number((bitDurationUs * 10).toFixed(2))
  };
}

export function mountUartTimingWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  let selectedChar = 'A';
  let baud = 115200;

  const controls = document.createElement('div');
  controls.className = 'lsn-widget-controls';

  const cLabel = document.createElement('label');
  const cInput = document.createElement('input');
  cInput.type = 'text';
  cInput.maxLength = 1;
  cInput.value = selectedChar;
  cInput.style.width = '40px';
  cInput.style.textAlign = 'center';
  cInput.style.padding = '3px 6px';
  cInput.style.borderRadius = '6px';
  cInput.style.border = '1px solid rgba(30,30,28,0.2)';
  cLabel.append('Karakter: ', cInput);

  const bLabel = document.createElement('label');
  const bSelect = document.createElement('select');
  for (const val of [9600, 57600, 115200]) {
    const opt = document.createElement('option');
    opt.value = String(val);
    opt.textContent = `${val} baud`;
    if (val === baud) opt.selected = true;
    bSelect.appendChild(opt);
  }
  bLabel.append('Hız: ', bSelect);
  controls.append(cLabel, bLabel);

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 560 130');

  const note = document.createElement('p');
  note.className = 'lsn-widget-note';

  const draw = () => {
    const frame = encodeUartFrame(selectedChar, baud);
    svg.innerHTML = '';

    const labels = ['Start', 'b0', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'Stop'];
    const x0 = 32;
    const cellW = 49;
    const yHigh = 28;
    const yLow = 84;

    let d = '';
    frame.frameBits.forEach((bit, idx) => {
      const sx = x0 + idx * cellW;
      const ex = sx + cellW;
      const y = bit === 1 ? yHigh : yLow;
      d += `${d ? `L ${sx} ${y}` : `M ${sx} ${y}`} L ${ex} ${y} `;

      const grid = document.createElementNS(SVG_NS, 'line');
      grid.setAttribute('x1', String(sx));
      grid.setAttribute('x2', String(sx));
      grid.setAttribute('y1', '18');
      grid.setAttribute('y2', '96');
      grid.setAttribute('stroke', 'rgba(30,30,28,0.12)');
      grid.setAttribute('stroke-dasharray', '3 3');
      svg.appendChild(grid);

      const bitTxt = document.createElementNS(SVG_NS, 'text');
      bitTxt.setAttribute('x', String(sx + cellW / 2));
      bitTxt.setAttribute('y', String(bit === 1 ? 22 : 98));
      bitTxt.setAttribute('text-anchor', 'middle');
      bitTxt.setAttribute('font-size', '11');
      bitTxt.setAttribute('font-weight', '600');
      bitTxt.setAttribute('fill', idx === 0 ? '#b85c38' : idx === 9 ? '#2f855a' : '#2c6482');
      bitTxt.textContent = String(bit);
      svg.appendChild(bitTxt);

      const lbl = document.createElementNS(SVG_NS, 'text');
      lbl.setAttribute('x', String(sx + cellW / 2));
      lbl.setAttribute('y', '118');
      lbl.setAttribute('text-anchor', 'middle');
      lbl.setAttribute('font-size', '10');
      lbl.setAttribute('fill', '#66665f');
      lbl.textContent = labels[idx];
      svg.appendChild(lbl);
    });

    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', '#1e1e1c');
    path.setAttribute('stroke-width', '2.5');
    svg.appendChild(path);

    note.textContent = `'${frame.char}' (ASCII ${frame.ascii}) karakteri: başlangıç biti (0), 8 veri biti (en düşük anlamlıdan başlayarak ${frame.dataBits.join('')}) ve bitiş biti (1). ${frame.baud} baud hızında her bit ${frame.bitDurationUs} µs sürer.`;
  };

  cInput.addEventListener('input', () => {
    if (cInput.value.length > 0) {
      selectedChar = cInput.value;
      draw();
    }
  });
  bSelect.addEventListener('change', () => {
    baud = Number(bSelect.value);
    draw();
  });

  draw();
  wrap.append(controls, svg, note);
  container.appendChild(wrap);
  return () => wrap.remove();
}
