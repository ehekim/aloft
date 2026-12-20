/**
 * Widget 2: Su borusu benzetmesi ve Ohm kanunu kaydırıcıları.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Saf Ohm kanunu hesabı (birim testlere açıktır).
 * @param {number} voltageV
 * @param {number} resistanceOhm
 */
export function computeOhm(voltageV, resistanceOhm) {
  const v = Math.max(0, Number(voltageV) || 0);
  const r = Math.max(0.001, Number(resistanceOhm) || 1);
  const currentA = v / r;
  const currentMa = currentA * 1000;
  const powerW = v * currentA;
  return {
    voltageV: v,
    resistanceOhm: r,
    currentA: Number(currentA.toFixed(6)),
    currentMa: Number(currentMa.toFixed(2)),
    powerW: Number(powerW.toFixed(4))
  };
}

export function mountWaterOhmWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  let voltage = 5.0;
  let resistance = 330;

  const controls = document.createElement('div');
  controls.className = 'lsn-widget-controls';

  const vLabel = document.createElement('label');
  const vInput = document.createElement('input');
  vInput.type = 'range';
  vInput.min = '1';
  vInput.max = '12';
  vInput.step = '0.5';
  vInput.value = String(voltage);
  const vVal = document.createElement('span');
  vLabel.append('Gerilim (basınç): ', vInput, vVal);

  const rLabel = document.createElement('label');
  const rInput = document.createElement('input');
  rInput.type = 'range';
  rInput.min = '100';
  rInput.max = '2000';
  rInput.step = '10';
  rInput.value = String(resistance);
  const rVal = document.createElement('span');
  rLabel.append('Direnç (darlık): ', rInput, rVal);

  controls.append(vLabel, rLabel);

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 560 150');

  const tank = document.createElementNS(SVG_NS, 'rect');
  tank.setAttribute('x', '28');
  tank.setAttribute('y', '28');
  tank.setAttribute('width', '88');
  tank.setAttribute('height', '96');
  tank.setAttribute('rx', '8');
  tank.setAttribute('fill', '#e7eef3');
  tank.setAttribute('stroke', '#2c6482');
  tank.setAttribute('stroke-width', '2');

  const waterLevel = document.createElementNS(SVG_NS, 'rect');
  waterLevel.setAttribute('x', '30');
  waterLevel.setAttribute('width', '84');
  waterLevel.setAttribute('rx', '4');
  waterLevel.setAttribute('fill', 'rgba(44, 100, 130, 0.45)');

  const pipeLeft = document.createElementNS(SVG_NS, 'rect');
  pipeLeft.setAttribute('x', '116');
  pipeLeft.setAttribute('y', '60');
  pipeLeft.setAttribute('width', '104');
  pipeLeft.setAttribute('height', '44');
  pipeLeft.setAttribute('fill', '#dde6ec');
  pipeLeft.setAttribute('stroke', '#2c6482');
  pipeLeft.setAttribute('stroke-width', '1.5');

  const choke = document.createElementNS(SVG_NS, 'rect');
  choke.setAttribute('x', '220');
  choke.setAttribute('width', '120');
  choke.setAttribute('rx', '4');
  choke.setAttribute('fill', '#b7cfd9');
  choke.setAttribute('stroke', '#2c6482');
  choke.setAttribute('stroke-width', '1.5');

  const pipeRight = document.createElementNS(SVG_NS, 'rect');
  pipeRight.setAttribute('x', '340');
  pipeRight.setAttribute('y', '60');
  pipeRight.setAttribute('width', '186');
  pipeRight.setAttribute('height', '44');
  pipeRight.setAttribute('fill', '#dde6ec');
  pipeRight.setAttribute('stroke', '#2c6482');
  pipeRight.setAttribute('stroke-width', '1.5');

  const readout = document.createElementNS(SVG_NS, 'text');
  readout.setAttribute('x', '432');
  readout.setAttribute('y', '87');
  readout.setAttribute('text-anchor', 'middle');
  readout.setAttribute('font-size', '14');
  readout.setAttribute('font-weight', '600');
  readout.setAttribute('fill', '#1e1e1c');

  const lblTank = document.createElementNS(SVG_NS, 'text');
  lblTank.setAttribute('x', '72');
  lblTank.setAttribute('y', '142');
  lblTank.setAttribute('text-anchor', 'middle');
  lblTank.setAttribute('font-size', '11');
  lblTank.setAttribute('fill', '#55554f');
  lblTank.textContent = 'Su Deposu (V)';

  const lblChoke = document.createElementNS(SVG_NS, 'text');
  lblChoke.setAttribute('x', '280');
  lblChoke.setAttribute('y', '142');
  lblChoke.setAttribute('text-anchor', 'middle');
  lblChoke.setAttribute('font-size', '11');
  lblChoke.setAttribute('fill', '#55554f');
  lblChoke.textContent = 'Daralma (R)';

  const lblFlow = document.createElementNS(SVG_NS, 'text');
  lblFlow.setAttribute('x', '432');
  lblFlow.setAttribute('y', '142');
  lblFlow.setAttribute('text-anchor', 'middle');
  lblFlow.setAttribute('font-size', '11');
  lblFlow.setAttribute('fill', '#55554f');
  lblFlow.textContent = 'Debi (I = V / R)';

  svg.append(tank, waterLevel, pipeLeft, choke, pipeRight, readout, lblTank, lblChoke, lblFlow);

  const note = document.createElement('p');
  note.className = 'lsn-widget-note';

  const update = () => {
    const res = computeOhm(voltage, resistance);
    vVal.textContent = `${res.voltageV.toFixed(1)} V`;
    rVal.textContent = `${res.resistanceOhm} ohm`;

    const levelH = Math.max(12, Math.min(88, (res.voltageV / 12) * 88));
    waterLevel.setAttribute('y', String(122 - levelH));
    waterLevel.setAttribute('height', String(levelH));

    const opening = Math.max(8, Math.min(44, 48 - (res.resistanceOhm / 2000) * 38));
    choke.setAttribute('y', String(82 - opening / 2));
    choke.setAttribute('height', String(opening));

    readout.textContent = `${res.currentMa.toFixed(1)} mA`;
    note.textContent = `Ohm kanunu: I = V / R = ${res.voltageV.toFixed(1)} / ${res.resistanceOhm} = ${res.currentMa.toFixed(2)} mA. Basıncı artırır ya da boruyu genişletirsen akış hızlanır.`;
  };

  vInput.addEventListener('input', () => {
    voltage = Number(vInput.value);
    update();
  });
  rInput.addEventListener('input', () => {
    resistance = Number(rInput.value);
    update();
  });

  update();
  wrap.append(controls, svg, note);
  container.appendChild(wrap);

  return () => wrap.remove();
}
