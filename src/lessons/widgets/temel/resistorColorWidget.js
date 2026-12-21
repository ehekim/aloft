/**
 * Temel Widget 3: 4 Bantlı Direnç Renk Kodu + Seri/Paralel Hesap (`resistorColor`)
 */

import { formatSI } from '../../calc/units.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

const DIGIT_BANDS = [
  { key: 'siyah', name: 'Siyah', val: 0, hex: '#1f1f1d' },
  { key: 'kahve', name: 'Kahverengi', val: 1, hex: '#6f4222' },
  { key: 'kirmizi', name: 'Kırmızı', val: 2, hex: '#b83227' },
  { key: 'turuncu', name: 'Turuncu', val: 3, hex: '#d97706' },
  { key: 'sari', name: 'Sarı', val: 4, hex: '#d9b526' },
  { key: 'yesil', name: 'Yeşil', val: 5, hex: '#2f855a' },
  { key: 'mavi', name: 'Mavi', val: 6, hex: '#2c6482' },
  { key: 'mor', name: 'Mor', val: 7, hex: '#6b46c1' },
  { key: 'gri', name: 'Gri', val: 8, hex: '#718096' },
  { key: 'beyaz', name: 'Beyaz', val: 9, hex: '#f0eee8' }
];

const MULT_BANDS = [
  { key: 'siyah', name: 'Siyah (×1)', mult: 1, hex: '#1f1f1d' },
  { key: 'kahve', name: 'Kahverengi (×10)', mult: 10, hex: '#6f4222' },
  { key: 'kirmizi', name: 'Kırmızı (×100)', mult: 100, hex: '#b83227' },
  { key: 'turuncu', name: 'Turuncu (×1k)', mult: 1000, hex: '#d97706' },
  { key: 'sari', name: 'Sarı (×10k)', mult: 10000, hex: '#d9b526' },
  { key: 'yesil', name: 'Yeşil (×100k)', mult: 100000, hex: '#2f855a' },
  { key: 'altin', name: 'Altın (×0.1)', mult: 0.1, hex: '#c59b27' }
];

const TOL_BANDS = [
  { key: 'altin', name: 'Altın (±%5)', tolPct: 5, hex: '#c59b27' },
  { key: 'gumus', name: 'Gümüş (±%10)', tolPct: 10, hex: '#9aa0a6' },
  { key: 'kahve', name: 'Kahverengi (±%1)', tolPct: 1, hex: '#6f4222' }
];

/**
 * Saf 4 bantlı renk kodu çözücüsü (birim testlere açıktır).
 */
export function decodeResistorBands(d1Key, d2Key, multKey, tolKey = 'altin') {
  const b1 = DIGIT_BANDS.find((b) => b.key === d1Key) || DIGIT_BANDS[1];
  const b2 = DIGIT_BANDS.find((b) => b.key === d2Key) || DIGIT_BANDS[0];
  const m = MULT_BANDS.find((b) => b.key === multKey) || MULT_BANDS[2];
  const t = TOL_BANDS.find((b) => b.key === tolKey) || TOL_BANDS[0];
  const resistanceOhm = (b1.val * 10 + b2.val) * m.mult;
  return {
    resistanceOhm: Number(resistanceOhm.toFixed(4)),
    tolerancePct: t.tolPct,
    minOhm: Number((resistanceOhm * (1 - t.tolPct / 100)).toFixed(4)),
    maxOhm: Number((resistanceOhm * (1 + t.tolPct / 100)).toFixed(4)),
    colors: [b1.hex, b2.hex, m.hex, t.hex]
  };
}

/**
 * Saf seri/paralel direnç eşdeğeri (birim testlere açıktır).
 */
export function combineResistors(r1Ohm, r2Ohm, mode = 'series') {
  const r1 = Math.max(0.01, Number(r1Ohm) || 1);
  const r2 = Math.max(0.01, Number(r2Ohm) || 1);
  if (mode === 'parallel') {
    return Number(((r1 * r2) / (r1 + r2)).toFixed(4));
  }
  return Number((r1 + r2).toFixed(4));
}

export function mountResistorColorWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  const makeSel = (items, selectedKey) => {
    const sel = document.createElement('select');
    sel.className = 'lsn-widget-select';
    for (const item of items) {
      const o = document.createElement('option');
      o.value = item.key;
      o.textContent = item.name;
      if (item.key === selectedKey) o.selected = true;
      sel.appendChild(o);
    }
    return sel;
  };

  const s1 = makeSel(DIGIT_BANDS.slice(1), 'sari');
  const s2 = makeSel(DIGIT_BANDS, 'mor');
  const sm = makeSel(MULT_BANDS, 'kirmizi');
  const st = makeSel(TOL_BANDS, 'altin');

  const row = document.createElement('div');
  row.className = 'lsn-widget-controls';
  row.append(s1, s2, sm, st);

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 380 86');

  const pairRow = document.createElement('div');
  pairRow.className = 'lsn-widget-toggle-row';
  let pairMode = 'series';
  const btnSer = document.createElement('button');
  btnSer.type = 'button';
  btnSer.className = 'lsn-chip-btn is-active';
  btnSer.textContent = 'İki eşdeğer: Seri';
  const btnPar = document.createElement('button');
  btnPar.type = 'button';
  btnPar.className = 'lsn-chip-btn';
  btnPar.textContent = 'İki eşdeğer: Paralel';
  pairRow.append(btnSer, btnPar);

  const metrics = document.createElement('div');
  metrics.className = 'lsn-metric-grid';

  wrap.append(row, svg, pairRow, metrics);
  container.appendChild(wrap);

  const render = () => {
    const d = decodeResistorBands(s1.value, s2.value, sm.value, st.value);
    const pairVal = combineResistors(d.resistanceOhm, 1000, pairMode);

    svg.innerHTML = `
      <line x1="20" y1="43" x2="360" y2="43" stroke="#7f858a" stroke-width="6" stroke-linecap="round"/>
      <rect x="85" y="18" width="210" height="50" rx="18" fill="#e8dcc0" stroke="#9b8c6b" stroke-width="2"/>
      <rect x="115" y="18" width="18" height="50" fill="${d.colors[0]}"/>
      <rect x="155" y="18" width="18" height="50" fill="${d.colors[1]}"/>
      <rect x="195" y="18" width="18" height="50" fill="${d.colors[2]}"/>
      <rect x="250" y="18" width="18" height="50" fill="${d.colors[3]}"/>
    `;

    btnSer.classList.toggle('is-active', pairMode === 'series');
    btnPar.classList.toggle('is-active', pairMode === 'parallel');

    metrics.innerHTML = '';
    const box = (lbl, val) => {
      const el = document.createElement('div');
      el.className = 'lsn-metric-box';
      el.innerHTML = `<span class="lsn-metric-label">${lbl}</span><span class="lsn-metric-val">${val}</span>`;
      metrics.appendChild(el);
    };
    box('Değer', `${formatSI(d.resistanceOhm, 'Ω')} ±%${d.tolerancePct}`);
    box('Aralık', `${formatSI(d.minOhm, 'Ω')} – ${formatSI(d.maxOhm, 'Ω')}`);
    box(`1 kΩ ile (${pairMode === 'series' ? 'seri' : 'paralel'})`, formatSI(pairVal, 'Ω'));
  };

  [s1, s2, sm, st].forEach((el) => el.addEventListener('change', render));
  btnSer.addEventListener('click', () => {
    pairMode = 'series';
    render();
  });
  btnPar.addEventListener('click', () => {
    pairMode = 'parallel';
    render();
  });
  render();
}
