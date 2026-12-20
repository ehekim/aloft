/**
 * Widget 9: Kablosuz iletişim (taşıyıcı dalga + veri + modüle edilmiş dalga).
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

export function mountWirelessWaveWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  let showModulated = true;
  const bits = [1, 0, 1, 1, 0, 0, 1, 0];

  const controls = document.createElement('div');
  controls.className = 'lsn-widget-controls';
  const btnMod = document.createElement('button');
  btnMod.type = 'button';
  btnMod.className = 'lsn-btn lsn-btn-primary';
  btnMod.textContent = 'Modüle Dalga (Veri + Taşıyıcı)';
  const btnCar = document.createElement('button');
  btnCar.type = 'button';
  btnCar.className = 'lsn-btn';
  btnCar.textContent = 'Sadece Taşıyıcı Dalga';
  controls.append(btnMod, btnCar);

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 560 150');

  const note = document.createElement('p');
  note.className = 'lsn-widget-note';

  const draw = () => {
    btnMod.classList.toggle('lsn-btn-primary', showModulated);
    btnCar.classList.toggle('lsn-btn-primary', !showModulated);
    svg.innerHTML = '';

    // Üstte dijital veri sinyali
    let dataD = '';
    const x0 = 24;
    const bitW = 64;
    bits.forEach((b, i) => {
      const sx = x0 + i * bitW;
      const ex = sx + bitW;
      const y = b === 1 ? 20 : 46;
      dataD += `${dataD ? `L ${sx} ${y}` : `M ${sx} ${y}`} L ${ex} ${y} `;
    });
    const dataPath = document.createElementNS(SVG_NS, 'path');
    dataPath.setAttribute('d', dataD);
    dataPath.setAttribute('fill', 'none');
    dataPath.setAttribute('stroke', '#2f855a');
    dataPath.setAttribute('stroke-width', '2');
    svg.appendChild(dataPath);

    // Altta taşıyıcı / modüle edilmiş dalga
    let waveD = '';
    const totalW = bits.length * bitW;
    for (let px = 0; px <= totalW; px += 2) {
      const bitIdx = Math.min(bits.length - 1, Math.floor(px / bitW));
      const bit = bits[bitIdx];
      const freq = showModulated ? (bit === 1 ? 0.24 : 0.11) : 0.18;
      const amp = showModulated ? (bit === 1 ? 30 : 14) : 24;
      const y = 104 + Math.sin(px * freq) * amp;
      waveD += `${px === 0 ? 'M' : 'L'} ${x0 + px} ${y.toFixed(1)} `;
    }
    const wavePath = document.createElementNS(SVG_NS, 'path');
    wavePath.setAttribute('d', waveD);
    wavePath.setAttribute('fill', 'none');
    wavePath.setAttribute('stroke', '#2c6482');
    wavePath.setAttribute('stroke-width', '2.2');
    svg.appendChild(wavePath);

    note.textContent = showModulated
      ? 'Modülasyon sayesinde 1 ve 0 verisi taşıyıcı dalganın genlik veya frekans değişimine bindirilerek havadan gönderilir.'
      : 'Tek başına taşıyıcı dalga düzenli tekrar eder ve bilgi taşımaz; üzerine veri eklendiğinde anlam kazanır.';
  };

  btnMod.addEventListener('click', () => {
    showModulated = true;
    draw();
  });
  btnCar.addEventListener('click', () => {
    showModulated = false;
    draw();
  });

  draw();
  wrap.append(controls, svg, note);
  container.appendChild(wrap);
  return () => wrap.remove();
}
