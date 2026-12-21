/**
 * Elektronik M5 Widget 4: Gürültü ve Hareketli Ortalama (`noiseAverage`)
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

const BASE_NOISY = [
  50, 56, 44, 52, 61, 46, 49, 55, 42, 58, 51, 47, 63, 45, 53, 57, 43, 50, 60, 48,
  54, 46, 58, 52, 45, 59, 51, 44, 56, 50
];

/**
 * Saf hareketli ortalama filtresi (birim testlere açıktır).
 */
export function computeMovingAverage(samples, windowSize = 4) {
  const arr = Array.isArray(samples) ? samples : [];
  const win = Math.max(1, Math.min(arr.length || 1, Math.round(Number(windowSize) || 1)));
  return arr.map((_, idx) => {
    const start = Math.max(0, idx - win + 1);
    let sum = 0;
    for (let j = start; j <= idx; j++) sum += arr[j];
    return Number((sum / (idx - start + 1)).toFixed(2));
  });
}

export function mountNoiseAverageWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  let winSize = 4;

  const row = document.createElement('div');
  row.className = 'lsn-widget-toggle-row';
  const opts = [1, 4, 8, 12];
  const btns = opts.map((n) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lsn-chip-btn';
    b.textContent = n === 1 ? 'Ham (N=1)' : `Ortalama (N=${n})`;
    b.addEventListener('click', () => {
      winSize = n;
      render();
    });
    row.appendChild(b);
    return { n, b };
  });

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 420 116');

  const note = document.createElement('p');
  note.className = 'lsn-widget-note';

  wrap.append(row, svg, note);
  container.appendChild(wrap);

  const render = () => {
    btns.forEach(({ n, b }) => b.classList.toggle('is-active', n === winSize));
    const smooth = computeMovingAverage(BASE_NOISY, winSize);
    const toPath = (arr) =>
      arr
        .map((v, i) => {
          const x = 18 + (i / (arr.length - 1)) * 384;
          const y = 96 - ((v - 38) / 28) * 74;
          return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ');

    const std = (arr) => {
      const m = arr.reduce((a, b) => a + b, 0) / arr.length;
      return Math.sqrt(arr.reduce((a, b) => a + (b - m) * (b - m), 0) / arr.length);
    };

    svg.innerHTML = `
      <rect x="4" y="4" width="412" height="108" rx="10" fill="#f7f5f0" stroke="rgba(30,30,28,0.08)"/>
      <path d="${toPath(BASE_NOISY)}" fill="none" stroke="rgba(184,92,56,0.42)" stroke-width="1.6"/>
      <path d="${toPath(smooth)}" fill="none" stroke="#2c6482" stroke-width="2.4"/>
      <text x="16" y="18" font-size="9" fill="#a63d20">Turuncu: Ham gürültülü veri</text>
      <text x="160" y="18" font-size="9" fill="#2c6482">Mavi: Hareketli ortalama (N=${winSize})</text>
    `;

    note.textContent = `Standart sapma: ham ${std(BASE_NOISY).toFixed(1)} → süzülmüş ${std(smooth).toFixed(1)}. Pencere büyüdükçe gürültü azalır ama ani değişime tepki biraz gecikir.`;
  };
  render();
}
