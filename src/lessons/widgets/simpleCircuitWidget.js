/**
 * Widget 3: Basit devre (pil, anahtar, direnç, LED).
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

export function mountSimpleCircuitWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  let closed = false;
  let resistorOhm = 330;

  const controls = document.createElement('div');
  controls.className = 'lsn-widget-controls';

  const btnSwitch = document.createElement('button');
  btnSwitch.type = 'button';
  btnSwitch.className = 'lsn-btn lsn-btn-primary';

  const rLabel = document.createElement('label');
  const rSelect = document.createElement('select');
  for (const val of [100, 330, 1000, 4700]) {
    const opt = document.createElement('option');
    opt.value = String(val);
    opt.textContent = `${val} ohm`;
    if (val === resistorOhm) opt.selected = true;
    rSelect.appendChild(opt);
  }
  rLabel.append('Direnç: ', rSelect);
  controls.append(btnSwitch, rLabel);

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 560 170');

  // Kapalı çerçeve kablo
  const wire = document.createElementNS(SVG_NS, 'path');
  wire.setAttribute('d', 'M 80 44 L 200 44 M 260 44 L 460 44 L 460 132 L 80 132 Z');
  wire.setAttribute('fill', 'none');
  wire.setAttribute('stroke', '#4b5563');
  wire.setAttribute('stroke-width', '3');
  svg.appendChild(wire);

  // Pil
  const bat = document.createElementNS(SVG_NS, 'rect');
  bat.setAttribute('x', '54');
  bat.setAttribute('y', '64');
  bat.setAttribute('width', '52');
  bat.setAttribute('height', '48');
  bat.setAttribute('rx', '6');
  bat.setAttribute('fill', '#e9e4da');
  bat.setAttribute('stroke', '#33332f');
  bat.setAttribute('stroke-width', '2');
  const batTxt = document.createElementNS(SVG_NS, 'text');
  batTxt.setAttribute('x', '80');
  batTxt.setAttribute('y', '93');
  batTxt.setAttribute('text-anchor', 'middle');
  batTxt.setAttribute('font-size', '12');
  batTxt.setAttribute('fill', '#1e1e1c');
  batTxt.textContent = '5 V';
  svg.append(bat, batTxt);

  // Anahtar kolu
  const swArm = document.createElementNS(SVG_NS, 'line');
  swArm.setAttribute('x1', '200');
  swArm.setAttribute('y1', '44');
  swArm.setAttribute('stroke', '#2c6482');
  swArm.setAttribute('stroke-width', '3.5');
  swArm.setAttribute('stroke-linecap', 'round');
  svg.appendChild(swArm);

  // Direnç
  const resRect = document.createElementNS(SVG_NS, 'rect');
  resRect.setAttribute('x', '310');
  resRect.setAttribute('y', '32');
  resRect.setAttribute('width', '74');
  resRect.setAttribute('height', '24');
  resRect.setAttribute('rx', '4');
  resRect.setAttribute('fill', '#d6c3a5');
  resRect.setAttribute('stroke', '#6e583b');
  resRect.setAttribute('stroke-width', '1.8');
  const resTxt = document.createElementNS(SVG_NS, 'text');
  resTxt.setAttribute('x', '347');
  resTxt.setAttribute('y', '48');
  resTxt.setAttribute('text-anchor', 'middle');
  resTxt.setAttribute('font-size', '11');
  resTxt.setAttribute('fill', '#1e1e1c');
  svg.append(resRect, resTxt);

  // LED
  const ledGlow = document.createElementNS(SVG_NS, 'circle');
  ledGlow.setAttribute('cx', '460');
  ledGlow.setAttribute('cy', '88');
  ledGlow.setAttribute('r', '28');
  ledGlow.setAttribute('fill', '#3b82f6');
  ledGlow.setAttribute('opacity', '0');

  const ledDot = document.createElementNS(SVG_NS, 'circle');
  ledDot.setAttribute('cx', '460');
  ledDot.setAttribute('cy', '88');
  ledDot.setAttribute('r', '15');
  ledDot.setAttribute('fill', '#9aa4b0');
  ledDot.setAttribute('stroke', '#2c3e50');
  ledDot.setAttribute('stroke-width', '2');
  svg.append(ledGlow, ledDot);

  const note = document.createElement('p');
  note.className = 'lsn-widget-note';

  const update = () => {
    btnSwitch.textContent = closed ? 'Anahtarı Aç' : 'Anahtarı Kapat';
    swArm.setAttribute('x2', '260');
    swArm.setAttribute('y2', closed ? '44' : '22');
    resTxt.textContent = `${resistorOhm} Ω`;

    if (!closed) {
      ledGlow.setAttribute('opacity', '0');
      ledDot.setAttribute('fill', '#9aa4b0');
      note.textContent = 'Anahtar açık olduğu için kapalı bir devre yok. Akım dolaşamaz ve LED sönük kalır.';
      return;
    }

    const currentMa = ((5.0 - 2.0) / resistorOhm) * 1000;
    const brightness = Math.max(0.08, Math.min(1, currentMa / 15));
    ledGlow.setAttribute('opacity', String((brightness * 0.42).toFixed(2)));
    ledDot.setAttribute('fill', currentMa > 25 ? '#b85c38' : '#3b82f6');
    if (currentMa > 25) {
      note.textContent = `Yaklaşık ${currentMa.toFixed(1)} mA akım geçiyor. Direnç çok küçük olduğu için LED aşırı zorlanabilir.`;
    } else if (currentMa < 2) {
      note.textContent = `Yaklaşık ${currentMa.toFixed(2)} mA akım geçiyor. Direnç büyük olduğu için LED oldukça sönük yanar.`;
    } else {
      note.textContent = `Yaklaşık ${currentMa.toFixed(1)} mA akım geçiyor. Direnç akımı güvenli aralıkta tutarak LED'in sağlıklı parlamasını sağlar.`;
    }
  };

  btnSwitch.addEventListener('click', () => {
    closed = !closed;
    update();
  });
  rSelect.addEventListener('change', () => {
    resistorOhm = Number(rSelect.value);
    update();
  });

  update();
  wrap.append(controls, svg, note);
  container.appendChild(wrap);
  return () => wrap.remove();
}
