/**
 * Temel Widget 1: SI Önek Dönüştürücü (`siPrefix`)
 */

const PREFIX_SCALE = {
  p: 1e-12,
  n: 1e-9,
  'µ': 1e-6,
  m: 1e-3,
  '': 1,
  k: 1e3,
  M: 1e6
};

/**
 * Saf SI önek dönüşümü (birim testlere açıktır).
 */
export function convertSiPrefix(value, fromPrefix, toPrefix) {
  const num = Number(value) || 0;
  const f = PREFIX_SCALE[fromPrefix] ?? 1;
  const t = PREFIX_SCALE[toPrefix] ?? 1;
  const siValue = num * f;
  const result = siValue / t;
  return {
    value: num,
    fromPrefix,
    toPrefix,
    siValue,
    result,
    factor: f / t
  };
}

export function mountSiPrefixWidget(container) {
  const wrap = document.createElement('div');
  wrap.className = 'lsn-widget';

  let val = 4.7;
  let fromP = 'k';
  let toP = '';
  let unit = 'Ω';

  const row = document.createElement('div');
  row.className = 'lsn-widget-controls';

  const numIn = document.createElement('input');
  numIn.type = 'number';
  numIn.step = 'any';
  numIn.value = String(val);
  numIn.className = 'lsn-calc-input';
  numIn.style.maxWidth = '96px';

  const makeSel = (opts, selected) => {
    const sel = document.createElement('select');
    sel.className = 'lsn-widget-select';
    for (const [v, lbl] of opts) {
      const o = document.createElement('option');
      o.value = v;
      o.textContent = lbl;
      if (v === selected) o.selected = true;
      sel.appendChild(o);
    }
    return sel;
  };

  const prefixOpts = [
    ['p', 'p (10⁻¹²)'],
    ['n', 'n (10⁻⁹)'],
    ['µ', 'µ (10⁻⁶)'],
    ['m', 'm (10⁻³)'],
    ['', 'temel (1)'],
    ['k', 'k (10³)'],
    ['M', 'M (10⁶)']
  ];
  const fromSel = makeSel(prefixOpts, fromP);
  const toSel = makeSel(prefixOpts, toP);
  const unitSel = makeSel(
    [
      ['Ω', 'Ω'],
      ['A', 'A'],
      ['V', 'V'],
      ['F', 'F'],
      ['W', 'W'],
      ['Hz', 'Hz']
    ],
    unit
  );

  const arrow = document.createElement('span');
  arrow.textContent = '→';
  row.append(numIn, fromSel, unitSel, arrow, toSel);

  const outGrid = document.createElement('div');
  outGrid.className = 'lsn-metric-grid';

  const note = document.createElement('p');
  note.className = 'lsn-widget-note';

  wrap.append(row, outGrid, note);
  container.appendChild(wrap);

  const fmtNum = (n) => {
    if (n === 0) return '0';
    const abs = Math.abs(n);
    if (abs >= 1e6 || abs < 1e-4) return n.toExponential(3);
    return Number(n.toPrecision(6)).toString();
  };

  const update = () => {
    val = Number(numIn.value) || 0;
    fromP = fromSel.value;
    toP = toSel.value;
    unit = unitSel.value;
    const res = convertSiPrefix(val, fromP, toP);

    outGrid.innerHTML = '';
    const addBox = (lbl, txt) => {
      const b = document.createElement('div');
      b.className = 'lsn-metric-box';
      const l = document.createElement('span');
      l.className = 'lsn-metric-label';
      l.textContent = lbl;
      const v = document.createElement('span');
      v.className = 'lsn-metric-val';
      v.textContent = txt;
      b.append(l, v);
      outGrid.appendChild(b);
    };
    addBox('Sonuç', `${fmtNum(res.result)} ${toP}${unit}`);
    addBox('Temel birim', `${fmtNum(res.siValue)} ${unit}`);
    addBox('Çarpan', `×${fmtNum(res.factor)}`);
    note.textContent = `Pratik ipucu: ${fromP || 'temel'}${unit} → ${toP || 'temel'}${unit} geçişinde sayı ×${fmtNum(res.factor)} ile ölçeklenir. Küçük m (milli) ile büyük M (mega) farklıdır.`;
  };

  [numIn, fromSel, toSel, unitSel].forEach((el) => el.addEventListener('input', update));
  update();
}
